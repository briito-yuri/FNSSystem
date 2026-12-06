package br.gov.fnsrepasses;

import br.gov.fnsrepasses.banco.SqliteRepositorio;
import br.gov.fnsrepasses.anual.ImportadorAnualFns;
import br.gov.fnsrepasses.cgu.ImportadorTransferenciasCgu;
import br.gov.fnsrepasses.fonte.FonteConsultaDetalhada;
import br.gov.fnsrepasses.modelo.TipoConsulta;

import java.nio.file.Path;
import java.time.Duration;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CountDownLatch;
import java.util.stream.Collectors;

public final class Aplicacao {
    private Aplicacao() {
    }

    public static void main(String[] argumentos) {
        try {
            if (executar(argumentos) != 0) {
                System.exit(1);
            }
        } catch (Exception e) {
            System.err.println("FNS Repasses: " + e.getMessage());
            System.exit(1);
        }
    }

    static int executar(String[] argumentos) throws Exception {
        String comando = argumentos.length == 0 ? "servir" : argumentos[0];
        if (comando.equals("--ajuda") || comando.equals("--help")) {
            System.out.println("""
                    Uso:
                      java -jar fns-repasses.jar servir [--banco caminho] [--porta 8765] [--intervalo-minutos 1440]
                                                        [--origem-permitida http://localhost:5173[,...]]
                      java -jar fns-repasses.jar atualizar [--banco caminho] [--de AAAA|AAAA-MM] [--ate AAAA|AAAA-MM]
                                                          [--tipo-consulta 2|3]
                      java -jar fns-repasses.jar importar-anual --arquivo caminho.csv|xlsx --ano AAAA [--banco caminho]
                      java -jar fns-repasses.jar importar-cgu-mensal --arquivo caminho.zip --mes AAAA-MM [--banco caminho]
                      java -jar fns-repasses.jar atualizar-cgu-mensal --de AAAA-MM --ate AAAA-MM [--banco caminho]
                    Use --intervalo-minutos 0 para iniciar a API com o agendamento desligado.
                    Use --origem-permitida para liberar CORS a um front-end local (localhost ou 127.0.0.1).
                    Sem --tipo-consulta, a atualização abrange as duas modalidades.
                    """);
            return 0;
        }
        if (comando.equals("importar-anual")) {
            Map<String, String> parametros = opcoes(argumentos,
                    Set.of("--banco", "--arquivo", "--ano"));
            Path banco = Path.of(parametros.getOrDefault("--banco", "dados/fns-repasses.sqlite"))
                    .toAbsolutePath().normalize();
            var repositorio = new SqliteRepositorio(banco);
            repositorio.inicializar();
            long id = new ImportadorAnualFns(repositorio).importar(
                    Path.of(obrigatorio(parametros, "--arquivo")),
                    Integer.parseInt(obrigatorio(parametros, "--ano")));
            System.out.println("Fonte anual importada com identificador " + id);
            return 0;
        }
        if (comando.equals("importar-cgu-mensal")) {
            Map<String, String> parametros = opcoes(argumentos,
                    Set.of("--banco", "--arquivo", "--mes"));
            Path banco = Path.of(parametros.getOrDefault("--banco", "dados/fns-repasses.sqlite"))
                    .toAbsolutePath().normalize();
            var repositorio = new SqliteRepositorio(banco);
            repositorio.inicializar();
            long id = new ImportadorTransferenciasCgu(repositorio).importar(
                    Path.of(obrigatorio(parametros, "--arquivo")),
                    java.time.YearMonth.parse(obrigatorio(parametros, "--mes")));
            System.out.println("Fonte mensal CGU importada com identificador " + id);
            return 0;
        }
        if (comando.equals("atualizar-cgu-mensal")) {
            Map<String, String> parametros = opcoes(argumentos,
                    Set.of("--banco", "--de", "--ate", "--diretorio"));
            Path banco = Path.of(parametros.getOrDefault("--banco", "dados/fns-repasses.sqlite"))
                    .toAbsolutePath().normalize();
            Path downloads = Path.of(parametros.getOrDefault("--diretorio", "dados/fontes/alternativas"))
                    .toAbsolutePath().normalize();
            var repositorio = new SqliteRepositorio(banco);
            repositorio.inicializar();
            atualizarCguMensal(parametros, new ImportadorTransferenciasCgu(repositorio), downloads);
            return 0;
        }
        Map<String, String> opcoes = switch (comando) {
            case "servir" -> opcoes(argumentos, Set.of("--banco", "--porta", "--intervalo-minutos", "--origem-permitida"));
            case "atualizar" -> opcoes(argumentos, Set.of("--banco", "--de", "--ate", "--tipo-consulta"));
            default -> throw new IllegalArgumentException("Comando desconhecido. Consulte --ajuda");
        };
        Path banco = Path.of(opcoes.getOrDefault("--banco", "dados/fns-repasses.sqlite")).toAbsolutePath().normalize();
        var repositorio = new SqliteRepositorio(banco);
        repositorio.inicializar();
        try (var atualizador = new Atualizador(FonteConsultaDetalhada::new, repositorio, banco)) {
            return comando.equals("servir")
                    ? servir(opcoes, repositorio, atualizador)
                    : atualizar(opcoes, atualizador);
        }
    }

    private static String obrigatorio(Map<String, String> parametros, String chave) {
        String valor = parametros.get(chave);
        if (valor == null || valor.isBlank()) throw new IllegalArgumentException("Informe " + chave);
        return valor;
    }

    private static void atualizarCguMensal(Map<String, String> parametros,
                                           ImportadorTransferenciasCgu importador, Path downloads)
            throws Exception {
        var de = java.time.YearMonth.parse(obrigatorio(parametros, "--de"));
        var ate = java.time.YearMonth.parse(obrigatorio(parametros, "--ate"));
        if (de.isAfter(ate)) throw new IllegalArgumentException("--de deve ser anterior ou igual a --ate");
        long quantidade = java.time.temporal.ChronoUnit.MONTHS.between(de, ate) + 1;
        long atual = 0;
        for (var mes = de; !mes.isAfter(ate); mes = mes.plusMonths(1)) {
            atual++;
            long id = importador.baixarEImportar(mes, downloads);
            System.out.printf("%s: fonte CGU importada (id %d, %d/%d)%n", mes, id, atual, quantidade);
            if (!mes.equals(ate)) Thread.sleep(500);
        }
    }

    private static int servir(Map<String, String> opcoes, SqliteRepositorio repositorio,
                              Atualizador atualizador) throws Exception {
        int porta = Integer.parseInt(opcoes.getOrDefault("--porta", "8765"));
        long minutos = Long.parseLong(opcoes.getOrDefault("--intervalo-minutos", "1440"));
        if (porta < 0 || porta > 65535 || minutos < 0 || minutos > Integer.MAX_VALUE) {
            throw new IllegalArgumentException("Porta ou intervalo de atualização fora do intervalo permitido");
        }
        Set<String> origensPermitidas = opcoes.containsKey("--origem-permitida")
                ? Arrays.stream(opcoes.get("--origem-permitida").split(","))
                        .map(String::strip)
                        .filter(s -> !s.isEmpty())
                        .collect(Collectors.toUnmodifiableSet())
                : Set.of();
        try (var servidor = new ServidorLocal(porta, repositorio, atualizador, origensPermitidas)) {
            int portaLocal = servidor.iniciar();
            System.out.println("API FNS Repasses em http://127.0.0.1:" + portaLocal + "/api/saude");
            atualizador.agendar(Duration.ofMinutes(minutos));
            var fim = new CountDownLatch(1);
            Runtime.getRuntime().addShutdownHook(new Thread(() -> {
                atualizador.close();
                fim.countDown();
            }));
            fim.await();
        }
        return 0;
    }

    private static int atualizar(Map<String, String> opcoes, Atualizador atualizador) throws InterruptedException {
        var de = Intervalo.inicio(opcoes.get("--de"));
        var ate = Intervalo.fim(opcoes.get("--ate"), atualizador.mesAtual());
        List<Integer> modalidades = opcoes.containsKey("--tipo-consulta")
                ? List.of(TipoConsulta.deId(Integer.parseInt(opcoes.get("--tipo-consulta"))).id()) : TipoConsulta.ids();
        atualizador.iniciar(atualizador.periodos(de, ate), modalidades, "MANUAL");
        String ultimoPeriodo = null;
        Integer ultimaModalidade = null;
        Atualizador.Situacao situacao = atualizador.situacao();
        while (situacao.estado().equals("EM_ANDAMENTO")) {
            if (situacao.periodoEmConsulta() != null
                    && (!situacao.periodoEmConsulta().equals(ultimoPeriodo)
                        || !situacao.tipoConsultaEmConsulta().equals(ultimaModalidade))) {
                ultimoPeriodo = situacao.periodoEmConsulta();
                ultimaModalidade = situacao.tipoConsultaEmConsulta();
                System.out.printf("Consultando %s em %s (%d/%d)%n", TipoConsulta.deId(ultimaModalidade).nome(), ultimoPeriodo,
                        situacao.periodosConsultados() + 1, situacao.periodosSolicitados());
            }
            Thread.sleep(250);
            situacao = atualizador.situacao();
        }
        System.out.printf("%d de %d períodos atualizados, %d repasses gravados.%n",
                situacao.periodosConsultados(), situacao.periodosSolicitados(), situacao.registrosGravados());
        if (situacao.mensagem() != null) {
            System.err.println(situacao.mensagem());
        }
        return situacao.estado().equals("CONCLUIDA") ? 0 : 1;
    }

    private static Map<String, String> opcoes(String[] argumentos, Set<String> permitidas) {
        Map<String, String> resultado = new HashMap<>();
        for (int indice = 1; indice < argumentos.length; indice += 2) {
            String opcao = argumentos[indice];
            if (!permitidas.contains(opcao) || indice + 1 == argumentos.length
                    || argumentos[indice + 1].startsWith("--")
                    || resultado.putIfAbsent(opcao, argumentos[indice + 1]) != null) {
                throw new IllegalArgumentException("Opção inválida ou falta um valor: " + opcao);
            }
        }
        return resultado;
    }
}
