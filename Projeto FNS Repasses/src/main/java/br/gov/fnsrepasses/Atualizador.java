package br.gov.fnsrepasses;

import br.gov.fnsrepasses.banco.SqliteRepositorio;
import br.gov.fnsrepasses.fonte.FonteRepasses;
import br.gov.fnsrepasses.modelo.Particao;
import br.gov.fnsrepasses.modelo.TipoConsulta;

import java.io.IOException;
import java.nio.channels.FileChannel;
import java.nio.channels.OverlappingFileLockException;
import java.nio.file.Path;
import java.sql.SQLException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.function.Function;
import java.util.logging.Level;
import java.util.logging.Logger;
import java.util.stream.Collectors;

import static java.nio.file.StandardOpenOption.CREATE;
import static java.nio.file.StandardOpenOption.WRITE;

final class Atualizador implements AutoCloseable {
    static final YearMonth INICIO_PADRAO = YearMonth.of(2020, 1);
    static final ZoneId FUSO = ZoneId.of("America/Maceio");
    private static final Logger LOG = Logger.getLogger(Atualizador.class.getName());

    record Situacao(String estado, String origem, String inicio, String fim,
                    int periodosConsultados, int periodosSolicitados, long registrosGravados,
                    String periodoEmConsulta, String mensagem, Integer tipoConsultaEmConsulta) {
    }

    private record Periodo(int tipoConsulta, YearMonth mes) {}

    private final Function<List<YearMonth>, FonteRepasses> abrirFonte;
    private final SqliteRepositorio repositorio;
    private final Path arquivoTrava;
    private final Clock relogio;
    private final ScheduledExecutorService agendador = Executors.newSingleThreadScheduledExecutor();
    private final ScheduledExecutorService executor = Executors.newSingleThreadScheduledExecutor();
    private volatile Situacao situacao = new Situacao("OCIOSO", null, null, null, 0, 0, 0, null, null, null);

    Atualizador(Function<List<YearMonth>, FonteRepasses> abrirFonte, SqliteRepositorio repositorio, Path banco) {
        this(abrirFonte, repositorio, banco, Clock.system(FUSO));
    }

    Atualizador(Function<List<YearMonth>, FonteRepasses> abrirFonte, SqliteRepositorio repositorio,
                Path banco, Clock relogio) {
        this.abrirFonte = abrirFonte;
        this.repositorio = repositorio;
        this.arquivoTrava = banco.resolveSibling(banco.getFileName() + ".atualizacao.lock");
        this.relogio = relogio;
    }

    Situacao situacao() {
        return situacao;
    }

    YearMonth mesAtual() {
        return YearMonth.now(relogio);
    }

    List<YearMonth> periodos(YearMonth de, YearMonth ate) {
        YearMonth mesAtual = mesAtual();
        if (de == null) {
            de = INICIO_PADRAO.isAfter(mesAtual) ? mesAtual : INICIO_PADRAO;
        }
        if (ate == null) {
            ate = mesAtual;
        }
        if (de.getYear() < 1 || ate.isAfter(mesAtual) || de.isAfter(ate)) {
            throw new IllegalArgumentException("Informe um intervalo em ordem crescente, com limite em " + mesAtual);
        }
        var meses = new ArrayList<YearMonth>();
        for (YearMonth mes = de; !mes.isAfter(ate); mes = mes.plusMonths(1)) {
            meses.add(mes);
        }
        return List.copyOf(meses);
    }

    boolean iniciar(List<YearMonth> meses, List<Integer> tiposConsulta, String origem) {
        List<Periodo> periodos = tiposConsulta.stream().distinct()
                .flatMap(tipo -> meses.stream().map(mes -> new Periodo(TipoConsulta.deId(tipo).id(), mes)))
                .toList();
        return iniciar(periodos, origem);
    }

    private synchronized boolean iniciar(List<Periodo> periodos, String origem) {
        if (executor.isShutdown() || situacao.estado().equals("EM_ANDAMENTO")) {
            return false;
        }
        String inicio = relogio.instant().toString();
        situacao = new Situacao("EM_ANDAMENTO", origem, inicio, null, 0, periodos.size(), 0, null, null, null);
        executor.execute(() -> atualizar(periodos, origem, inicio));
        return true;
    }

    void agendar(Duration intervalo) {
        if (!intervalo.isZero()) {
            agendador.scheduleWithFixedDelay(
                    () -> verificarAtualizacaoAutomatica(intervalo), 1,
                    Math.min(intervalo.toSeconds(), 300), TimeUnit.SECONDS);
        }
    }

    private void verificarAtualizacaoAutomatica(Duration intervalo) {
        if (situacao.estado().equals("EM_ANDAMENTO")) {
            return;
        }
        try {
            YearMonth atual = mesAtual();
            var cobertura = new HashMap<Periodo, Instant>();
            for (SqliteRepositorio.Cobertura mes : repositorio.cobertura()) {
                var periodo = new Periodo(mes.tipoConsulta(), YearMonth.of(mes.ano(), mes.mes()));
                cobertura.put(periodo, Instant.parse(mes.atualizadaEm()));
            }
            Instant agora = relogio.instant();
            Duration atrasoAposFalha = intervalo.compareTo(Duration.ofHours(1)) < 0
                    ? intervalo : Duration.ofHours(1);
            if (situacao.estado().equals("FALHOU")
                    && Instant.parse(situacao.fim()).plus(atrasoAposFalha).isAfter(agora)) {
                return;
            }
            YearMonth inicioJanela = atual.minusMonths(2);
            Instant limite = agora.minus(intervalo);
            List<YearMonth> meses = periodos(null, atual).stream().sorted(Comparator.reverseOrder()).toList();
            List<Periodo> pendentes = TipoConsulta.ids().stream()
                    .flatMap(tipo -> meses.stream().map(mes -> new Periodo(tipo, mes)))
                    .filter(periodo -> !cobertura.containsKey(periodo)
                            || (!periodo.mes().isBefore(inicioJanela) && !cobertura.get(periodo).isAfter(limite)))
                    .toList();
            if (!pendentes.isEmpty()) {
                iniciar(pendentes, "AUTOMATICA");
            }
        } catch (SQLException | RuntimeException e) {
            LOG.log(Level.WARNING, "Falha ao verificar a atualização automática", e);
        }
    }

    private void atualizar(List<Periodo> periodos, String origem, String inicio) {
        int consultados = 0;
        long gravados = 0;
        Periodo periodoCorrente = null;
        try (var canal = FileChannel.open(arquivoTrava, CREATE, WRITE);
             var trava = canal.tryLock()) {
            if (trava == null) {
                throw new IOException("Já existe uma atualização neste banco");
            }
            var porModalidade = periodos.stream().collect(Collectors.groupingBy(
                    Periodo::tipoConsulta, LinkedHashMap::new, Collectors.mapping(Periodo::mes, Collectors.toList())));
            for (var modalidade : porModalidade.entrySet()) {
                int tipoConsulta = modalidade.getKey();
                FonteRepasses fonte = abrirFonte.apply(modalidade.getValue());
                for (YearMonth mes : modalidade.getValue()) {
                    periodoCorrente = new Periodo(tipoConsulta, mes);
                    situacao = new Situacao("EM_ANDAMENTO", origem, inicio, null, consultados,
                            periodos.size(), gravados, mes.toString(), null, tipoConsulta);
                    Particao particao = fonte.buscar(mes, tipoConsulta);
                    if (particao.ano() != mes.getYear() || particao.mes() != mes.getMonthValue()
                            || particao.tipoConsulta() != tipoConsulta) {
                        throw new IOException("A fonte retornou um período ou uma modalidade diferente do solicitado");
                    }
                    repositorio.substituir(List.of(particao));
                    gravados += particao.repasses().size();
                    consultados++;
                }
            }
            situacao = new Situacao("CONCLUIDA", origem, inicio, relogio.instant().toString(),
                    consultados, periodos.size(), gravados, null, null, null);
        } catch (OverlappingFileLockException e) {
            falhar(origem, inicio, periodos.size(), consultados, gravados, periodoCorrente,
                    new IOException("Já existe uma atualização neste banco", e));
        } catch (IOException | SQLException | RuntimeException e) {
            falhar(origem, inicio, periodos.size(), consultados, gravados, periodoCorrente, e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            falhar(origem, inicio, periodos.size(), consultados, gravados, periodoCorrente, e);
        }
    }

    private void falhar(String origem, String inicio, int total, int consultados, long gravados,
                        Periodo periodo, Exception erro) {
        String mensagem = erro instanceof InterruptedException ? "Atualização interrompida" : erro.getMessage();
        if (mensagem == null || mensagem.isBlank()) {
            mensagem = erro.getClass().getSimpleName();
        }
        situacao = new Situacao("FALHOU", origem, inicio, relogio.instant().toString(),
                consultados, total, gravados, periodo == null ? null : periodo.mes().toString(), mensagem,
                periodo == null ? null : periodo.tipoConsulta());
        LOG.log(Level.WARNING, "Falha ao atualizar os repasses do FNS", erro);
    }

    @Override
    public synchronized void close() {
        agendador.shutdownNow();
        executor.shutdownNow();
    }
}
