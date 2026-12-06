package br.gov.fnsrepasses;

import br.gov.fnsrepasses.banco.FiltroConsulta;
import br.gov.fnsrepasses.banco.SqliteRepositorio;
import br.gov.fnsrepasses.modelo.MunicipiosAlagoas;
import br.gov.fnsrepasses.modelo.TipoConsulta;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.sql.SQLException;
import java.time.DateTimeException;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.logging.Level;
import java.util.logging.Logger;

final class ServidorLocal implements AutoCloseable {
    private static final Logger LOG = Logger.getLogger(ServidorLocal.class.getName());
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final Set<String> CAMPOS_REPETIVEIS = Set.of("tipoConsulta", "bloco", "tipoRepasse");
    private static final Set<String> FILTROS =
            Set.of("ano", "mes", "de", "ate", "municipio", "tipoConsulta", "bloco", "tipoRepasse");
    private static final Set<String> FILTROS_PAGINADOS =
            Set.of("ano", "mes", "de", "ate", "municipio", "tipoConsulta", "bloco", "tipoRepasse", "limite", "deslocamento");

    private final HttpServer servidor;
    private final ExecutorService executor = Executors.newFixedThreadPool(4);
    private final SqliteRepositorio repositorio;
    private final Atualizador atualizador;
    private final Set<String> hosts;

    ServidorLocal(int porta, SqliteRepositorio repositorio, Atualizador atualizador) throws IOException {
        this.repositorio = repositorio;
        this.atualizador = atualizador;
        servidor = HttpServer.create(new InetSocketAddress("127.0.0.1", porta), 32);
        int portaLocal = servidor.getAddress().getPort();
        hosts = portaLocal == 80
                ? Set.of("127.0.0.1", "localhost", "127.0.0.1:80", "localhost:80")
                : Set.of("127.0.0.1:" + portaLocal, "localhost:" + portaLocal);
        servidor.setExecutor(executor);
        servidor.createContext("/", this::atender);
    }

    int iniciar() {
        servidor.start();
        return servidor.getAddress().getPort();
    }

    private void atender(HttpExchange troca) throws IOException {
        try {
            String host = troca.getRequestHeaders().getFirst("Host");
            String origem = troca.getRequestHeaders().getFirst("Origin");
            if (host == null || !hosts.contains(host)
                    || (origem != null && !semPortaHttpPadrao(origem).equals("http://" + semPortaHttpPadrao(host)))) {
                responder(troca, 403, Map.of("erro", "Acesso disponível pela origem local da API"));
                return;
            }
            String rota = troca.getRequestURI().getPath();
            String metodo = troca.getRequestMethod();
            if (!metodo.equals("GET") && !(rota.equals("/api/atualizacoes") && metodo.equals("POST"))) {
                troca.getResponseHeaders().set("Allow", rota.equals("/api/atualizacoes") ? "GET, POST" : "GET");
                responder(troca, 405, Map.of("erro", "Método indisponível nesta rota"));
                return;
            }
            Parametros parametros = parametros(troca.getRequestURI().getRawQuery());
            switch (rota) {
                case "/", "/index.html" -> responderHtml(troca);
                case "/api/saude" -> responder(troca, 200, Map.of("estado", "ok"));
                case "/api/repasses" -> {
                    parametros.validar(FILTROS_PAGINADOS);
                    int limite = Integer.parseInt(parametros.unico("limite", "100"));
                    long deslocamento = Long.parseLong(parametros.unico("deslocamento", "0"));
                    if (limite < 1 || limite > 500 || deslocamento < 0) {
                        throw new IllegalArgumentException("Use limite de 1 a 500 e deslocamento a partir de zero");
                    }
                    responder(troca, 200, repositorio.consultar(filtro(parametros), limite, deslocamento));
                }
                case "/api/resumo" -> {
                    parametros.validar(FILTROS);
                    responder(troca, 200, repositorio.resumir(filtro(parametros)));
                }
                case "/api/totais" -> {
                    parametros.validar(FILTROS);
                    responder(troca, 200, repositorio.totalizar(filtro(parametros)));
                }
                case "/api/cobertura" -> responder(troca, 200, repositorio.cobertura());
                case "/api/cobertura/recorte" -> {
                    parametros.validar(FILTROS);
                    responder(troca, 200, coberturaRecorte(filtro(parametros)));
                }
                case "/api/repasses-anuais" -> {
                    parametros.validar(Set.of("ano", "municipio", "bloco"));
                    int ano = Integer.parseInt(parametros.unico("ano", ""));
                    responder(troca, 200, repositorio.consultarAnual(
                            ano, parametros.unico("municipio", null), parametros.unico("bloco", null)));
                }
                case "/api/transferencias-cgu" -> {
                    parametros.validar(Set.of("mes", "municipio", "limite", "deslocamento"));
                    int limite = Integer.parseInt(parametros.unico("limite", "100"));
                    int deslocamento = Integer.parseInt(parametros.unico("deslocamento", "0"));
                    responder(troca, 200, repositorio.consultarCguMensal(
                            parametros.unico("mes", ""), parametros.unico("municipio", null), limite, deslocamento));
                }
                case "/api/opcoes" -> {
                    parametros.validar(FILTROS);
                    var opcoesBanco = repositorio.opcoes(filtro(parametros));
                    var modalidades = Arrays.stream(TipoConsulta.values())
                            .map(tipo -> Map.of("id", tipo.id(), "nome", tipo.nome())).toList();
                    responder(troca, 200, Map.of("municipios", MunicipiosAlagoas.listar(),
                            "fundoEstadual", MunicipiosAlagoas.FUNDO_ESTADUAL,
                            "blocos", opcoesBanco.blocos(), "tiposRepasse", opcoesBanco.tiposRepasse(),
                            "tiposConsulta", modalidades));
                }
                case "/api/atualizacoes" -> {
                    if (metodo.equals("POST")) {
                        atualizar(troca, parametros);
                    } else {
                        responder(troca, 200, atualizador.situacao());
                    }
                }
                default -> responder(troca, 404, Map.of("erro", "Rota desconhecida"));
            }
        } catch (NumberFormatException | DateTimeException erro) {
            responder(troca, 400, Map.of("erro", "Número ou data do filtro inválido"));
        } catch (IllegalArgumentException erro) {
            responder(troca, 400, Map.of("erro", erro.getMessage()));
        } catch (SQLException erro) {
            LOG.log(Level.WARNING, "Falha na consulta do banco local", erro);
            responder(troca, 500, Map.of("erro", "Falha na consulta do banco local"));
        } finally {
            troca.close();
        }
    }

    private CoberturaRecorte coberturaRecorte(FiltroConsulta filtro) throws SQLException {
        List<Integer> modalidades = filtro.tiposConsulta().isEmpty() ? TipoConsulta.ids() : filtro.tiposConsulta();
        Map<Competencia, SqliteRepositorio.Cobertura> importadas = new HashMap<>();
        for (SqliteRepositorio.Cobertura item : repositorio.cobertura()) {
            if (modalidades.contains(item.tipoConsulta())) {
                importadas.put(new Competencia(item.ano(), item.mes(), item.tipoConsulta()), item);
            }
        }

        YearMonth de = filtro.de();
        YearMonth ate = filtro.ate();
        YearMonth ultimoMesDoAno = null;
        if (filtro.ano() != null) {
            YearMonth primeiroMesDoAno = YearMonth.of(filtro.ano(), filtro.mes() == null ? 1 : filtro.mes());
            ultimoMesDoAno = YearMonth.of(filtro.ano(), filtro.mes() == null ? 12 : filtro.mes());
            if (de == null || de.isBefore(primeiroMesDoAno)) {
                de = primeiroMesDoAno;
            }
        }
        if (ate == null) {
            YearMonth atual = atualizador.mesAtual();
            ate = de != null && de.isAfter(atual) ? de : atual;
        }
        if (ultimoMesDoAno != null && ultimoMesDoAno.isBefore(ate)) {
            ate = ultimoMesDoAno;
        }
        if (de == null) {
            YearMonth fim = ate;
            de = importadas.keySet().stream().map(item -> YearMonth.of(item.ano(), item.mes()))
                    .filter(mes -> !mes.isAfter(fim)).min(Comparator.naturalOrder())
                    .orElse(fim.isBefore(Atualizador.INICIO_PADRAO) ? fim : Atualizador.INICIO_PADRAO);
        }

        List<Competencia> faltantes = new ArrayList<>();
        List<SqliteRepositorio.Cobertura> cobertos = new ArrayList<>();
        for (YearMonth mes = de; !mes.isAfter(ate); mes = mes.plusMonths(1)) {
            if (filtro.mes() != null && filtro.mes() != mes.getMonthValue()) {
                continue;
            }
            for (int modalidade : modalidades) {
                var chave = new Competencia(mes.getYear(), mes.getMonthValue(), modalidade);
                var item = importadas.get(chave);
                if (item == null) {
                    faltantes.add(chave);
                } else {
                    cobertos.add(item);
                }
            }
        }
        return new CoberturaRecorte(de.toString(), ate.toString(), faltantes, cobertos);
    }

    private void atualizar(HttpExchange troca, Parametros parametros) throws IOException {
        parametros.validar(Set.of("de", "ate", "tipoConsulta"));
        var de = Intervalo.inicio(parametros.unico("de", null));
        var ate = Intervalo.fim(parametros.unico("ate", null), atualizador.mesAtual());
        List<Integer> modalidades = parametros.tiposConsulta();
        if (modalidades.isEmpty()) {
            modalidades = TipoConsulta.ids();
        }
        if (atualizador.iniciar(atualizador.periodos(de, ate), modalidades, "MANUAL")) {
            troca.getResponseHeaders().set("Location", "/api/atualizacoes");
            responder(troca, 202, atualizador.situacao());
        } else {
            responder(troca, 409, atualizador.situacao());
        }
    }

    private FiltroConsulta filtro(Parametros parametros) {
        String municipio = parametros.unico("municipio", null);
        if (municipio != null) {
            municipio = MunicipiosAlagoas.procurar(municipio)
                    .map(MunicipiosAlagoas.Municipio::codigo).orElse(municipio);
        }
        return new FiltroConsulta(parametros.inteiro("ano"), parametros.inteiro("mes"),
                Intervalo.inicio(parametros.unico("de", null)),
                Intervalo.fim(parametros.unico("ate", null), atualizador.mesAtual()), municipio,
                parametros.tiposConsulta(), parametros.lista("bloco"), parametros.lista("tipoRepasse"));
    }

    private static Parametros parametros(String consulta) {
        Map<String, List<String>> resultado = new HashMap<>();
        if (consulta == null || consulta.isEmpty()) {
            return new Parametros(resultado);
        }
        for (String parametro : consulta.split("&")) {
            String[] partes = parametro.split("=", 2);
            String chave = URLDecoder.decode(partes[0], StandardCharsets.UTF_8);
            String valor = partes.length == 2 ? URLDecoder.decode(partes[1], StandardCharsets.UTF_8).strip() : "";
            List<String> valores = resultado.computeIfAbsent(chave, nome -> new ArrayList<>());
            if (valor.isEmpty() || (!valores.isEmpty() && !CAMPOS_REPETIVEIS.contains(chave))) {
                throw new IllegalArgumentException("Parâmetro vazio ou repetido: " + chave);
            }
            valores.add(valor);
        }
        return new Parametros(resultado);
    }

    private static String semPortaHttpPadrao(String endereco) {
        return endereco.endsWith(":80") ? endereco.substring(0, endereco.length() - 3) : endereco;
    }

    private record Competencia(int ano, int mes, int tipoConsulta) {}

    private record CoberturaRecorte(String de, String ate, List<Competencia> faltantes,
                                   List<SqliteRepositorio.Cobertura> cobertos) {}

    private record Parametros(Map<String, List<String>> valores) {
        void validar(Set<String> permitidos) {
            if (!permitidos.containsAll(valores.keySet())) {
                throw new IllegalArgumentException("Parâmetro desconhecido");
            }
        }

        List<String> lista(String chave) {
            return valores.getOrDefault(chave, List.of());
        }

        String unico(String chave, String padrao) {
            return lista(chave).stream().findFirst().orElse(padrao);
        }

        Integer inteiro(String chave) {
            String valor = unico(chave, null);
            return valor == null ? null : Integer.valueOf(valor);
        }

        List<Integer> tiposConsulta() {
            return lista("tipoConsulta").stream().mapToInt(Integer::parseInt)
                    .mapToObj(TipoConsulta::deId).map(TipoConsulta::id).distinct().toList();
        }
    }

    private static void responder(HttpExchange troca, int status, Object objeto) throws IOException {
        byte[] bytes = JSON.writeValueAsBytes(objeto);
        troca.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8");
        troca.getResponseHeaders().set("Cache-Control", "no-store");
        troca.getResponseHeaders().set("X-Content-Type-Options", "nosniff");
        troca.sendResponseHeaders(status, bytes.length);
        troca.getResponseBody().write(bytes);
    }

    private static void responderHtml(HttpExchange troca) throws IOException {
        try (var pagina = ServidorLocal.class.getResourceAsStream("/web/index.html")) {
            if (pagina == null) {
                responder(troca, 404, Map.of("erro", "Interface não encontrada"));
                return;
            }
            byte[] conteudo = pagina.readAllBytes();
            troca.getResponseHeaders().set("Content-Type", "text/html; charset=utf-8");
            troca.getResponseHeaders().set("Cache-Control", "no-store");
            troca.getResponseHeaders().set("X-Content-Type-Options", "nosniff");
            troca.getResponseHeaders().set("Content-Security-Policy", "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:");
            troca.sendResponseHeaders(200, conteudo.length);
            troca.getResponseBody().write(conteudo);
        }
    }

    @Override
    public void close() {
        servidor.stop(0);
        executor.shutdownNow();
    }
}
