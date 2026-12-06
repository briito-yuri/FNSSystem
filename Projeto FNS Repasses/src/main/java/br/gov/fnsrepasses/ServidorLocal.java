package br.gov.fnsrepasses;

import br.gov.fnsrepasses.banco.FiltroConsulta;
import br.gov.fnsrepasses.banco.SqliteRepositorio;
import br.gov.fnsrepasses.modelo.MunicipiosAlagoas;
import br.gov.fnsrepasses.modelo.TipoConsulta;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.io.BufferedWriter;
import java.io.IOException;
import java.io.OutputStreamWriter;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.sql.SQLException;
import java.time.DateTimeException;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.stream.Stream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.logging.Level;
import java.util.logging.Logger;
import java.util.regex.Pattern;

final class ServidorLocal implements AutoCloseable {
    private static final Logger LOG = Logger.getLogger(ServidorLocal.class.getName());
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final Pattern ORIGEM_LOCAL =
            Pattern.compile("^http://(localhost|127\\.0\\.0\\.1)(:[0-9]{1,5})?$");
    private static final Set<String> CAMPOS_REPETIVEIS = Set.of(
            "tipoConsulta", "bloco", "tipoRepasse",
            "componente", "grupo", "acao", "documento", "cpfCnpj",
            "esfera", "processo", "proposta", "portaria", "ordemBancaria");
    private static final Set<String> FILTROS = Set.of(
            "ano", "mes", "de", "ate", "municipio", "tipoConsulta", "bloco", "tipoRepasse", "busca",
            "componente", "grupo", "acao", "documento", "cpfCnpj", "entidade", "esfera",
            "processo", "proposta", "portaria", "ordemBancaria", "dataObDe", "dataObAte");
    private static final Set<String> FILTROS_EXPORTACAO = uniao(FILTROS, Set.of("ordenarPor", "direcao"));
    private static final Set<String> FILTROS_PAGINADOS = uniao(FILTROS_EXPORTACAO, Set.of("limite", "deslocamento"));
    private static final Set<String> CHAVES_LADO =
            Set.of("anoA", "mesA", "deA", "ateA", "municipioA", "anoB", "mesB", "deB", "ateB", "municipioB");
    private static final Set<String> FILTROS_COMPARACAO = uniao(FILTROS, CHAVES_LADO);

    private static Set<String> uniao(Set<String> a, Set<String> b) {
        Set<String> combinado = new HashSet<>(a);
        combinado.addAll(b);
        return Set.copyOf(combinado);
    }

    private final HttpServer servidor;
    private final ExecutorService executor = Executors.newFixedThreadPool(4);
    private final SqliteRepositorio repositorio;
    private final Atualizador atualizador;
    private final Set<String> hosts;
    private final Set<String> origensPermitidas;

    ServidorLocal(int porta, SqliteRepositorio repositorio, Atualizador atualizador) throws IOException {
        this(porta, repositorio, atualizador, Set.of());
    }

    ServidorLocal(int porta, SqliteRepositorio repositorio, Atualizador atualizador,
                  Set<String> origensPermitidas) throws IOException {
        this.repositorio = repositorio;
        this.atualizador = atualizador;
        this.origensPermitidas = validarOrigens(origensPermitidas);
        servidor = HttpServer.create(new InetSocketAddress("127.0.0.1", porta), 32);
        int portaLocal = servidor.getAddress().getPort();
        hosts = portaLocal == 80
                ? Set.of("127.0.0.1", "localhost", "127.0.0.1:80", "localhost:80")
                : Set.of("127.0.0.1:" + portaLocal, "localhost:" + portaLocal);
        servidor.setExecutor(executor);
        servidor.createContext("/", this::atender);
    }

    private static Set<String> validarOrigens(Set<String> origens) {
        if (origens == null || origens.isEmpty()) {
            return Set.of();
        }
        Set<String> normalizadas = new HashSet<>();
        for (String origem : origens) {
            String limpa = origem == null ? "" : origem.strip();
            if (!ORIGEM_LOCAL.matcher(limpa).matches()) {
                throw new IllegalArgumentException(
                        "Origem permitida inválida (use apenas http://localhost[:porta] ou http://127.0.0.1[:porta]): "
                                + limpa);
            }
            normalizadas.add(semPortaHttpPadrao(limpa));
        }
        return Set.copyOf(normalizadas);
    }

    int iniciar() {
        servidor.start();
        return servidor.getAddress().getPort();
    }

    private void atender(HttpExchange troca) throws IOException {
        try {
            String host = troca.getRequestHeaders().getFirst("Host");
            String origem = troca.getRequestHeaders().getFirst("Origin");
            boolean mesmaOrigem = origem != null && host != null
                    && semPortaHttpPadrao(origem).equals("http://" + semPortaHttpPadrao(host));
            boolean origemAutorizada = origem != null && origensPermitidas.contains(semPortaHttpPadrao(origem));
            if (host == null || !hosts.contains(host)
                    || (origem != null && !mesmaOrigem && !origemAutorizada)) {
                responder(troca, 403, Map.of("erro", "Acesso disponível pela origem local da API"));
                return;
            }
            if (origemAutorizada) {
                troca.getResponseHeaders().set("Access-Control-Allow-Origin", origem);
                troca.getResponseHeaders().set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
                troca.getResponseHeaders().set("Access-Control-Allow-Headers", "Content-Type");
                troca.getResponseHeaders().set("Access-Control-Expose-Headers", "Content-Disposition, Location");
                troca.getResponseHeaders().set("Vary", "Origin");
            }
            String rota = troca.getRequestURI().getPath();
            String metodo = troca.getRequestMethod();
            if (metodo.equals("OPTIONS")) {
                troca.getResponseHeaders().set("Cache-Control", "no-store");
                troca.sendResponseHeaders(204, -1);
                return;
            }
            if (!metodo.equals("GET") && !(rota.equals("/api/atualizacoes") && metodo.equals("POST"))) {
                troca.getResponseHeaders().set("Allow", rota.equals("/api/atualizacoes") ? "GET, POST" : "GET");
                responder(troca, 405, Map.of("erro", "Método indisponível nesta rota"));
                return;
            }
            Parametros parametros = parametros(troca.getRequestURI().getRawQuery());
            if (rota.startsWith("/api/repasses/") && !rota.equals("/api/repasses/exportar.csv")) {
                parametros.validar(Set.of());
                String idTexto = rota.substring("/api/repasses/".length());
                if (idTexto.isEmpty() || idTexto.contains("/")) {
                    responder(troca, 404, Map.of("erro", "Rota desconhecida"));
                    return;
                }
                long id = Long.parseLong(idTexto);
                var encontrado = repositorio.buscarPorId(id);
                if (encontrado.isEmpty()) {
                    responder(troca, 404, Map.of("erro", "Lançamento não encontrado"));
                } else {
                    responder(troca, 200, encontrado.get());
                }
                return;
            }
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
                    responder(troca, 200, repositorio.consultar(
                            filtro(parametros), limite, deslocamento,
                            parametros.unico("ordenarPor", null), parametros.unico("direcao", null)));
                }
                case "/api/repasses/exportar.csv" -> {
                    parametros.validar(FILTROS_EXPORTACAO);
                    responderCsv(troca, filtro(parametros),
                            parametros.unico("ordenarPor", null), parametros.unico("direcao", null));
                }
                case "/api/resumo" -> {
                    parametros.validar(FILTROS);
                    responder(troca, 200, repositorio.resumir(filtro(parametros)));
                }
                case "/api/resumo/municipios" -> {
                    parametros.validar(FILTROS);
                    responder(troca, 200, repositorio.resumirPorMunicipio(filtro(parametros)));
                }
                case "/api/totais" -> {
                    parametros.validar(FILTROS);
                    responder(troca, 200, repositorio.totalizar(filtro(parametros)));
                }
                case "/api/comparacao" -> {
                    parametros.validar(FILTROS_COMPARACAO);
                    responder(troca, 200, comparar(parametros));
                }
                case "/api/cobertura" -> {
                    parametros.validar(Set.of());
                    responder(troca, 200, repositorio.cobertura());
                }
                case "/api/cobertura/recorte" -> {
                    parametros.validar(FILTROS);
                    responder(troca, 200, coberturaRecorte(filtro(parametros)));
                }
                case "/api/fontes" -> {
                    parametros.validar(Set.of());
                    responder(troca, 200, repositorio.inventarioFontes());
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
                    responder(troca, 200, Map.of(
                            "municipios", MunicipiosAlagoas.listar(),
                            "fundoEstadual", MunicipiosAlagoas.FUNDO_ESTADUAL,
                            "blocos", opcoesBanco.blocos(),
                            "tiposRepasse", opcoesBanco.tiposRepasse(),
                            "tiposConsulta", modalidades,
                            "componentes", opcoesBanco.componentes(),
                            "acoes", opcoesBanco.acoes(),
                            "esferas", opcoesBanco.esferas()));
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
        return filtroComSufixo(parametros, "");
    }

    private FiltroConsulta filtroComSufixo(Parametros parametros, String sufixo) {
        String municipio = parametros.unico("municipio" + sufixo, parametros.unico("municipio", null));
        if (municipio != null) {
            municipio = MunicipiosAlagoas.procurar(municipio)
                    .map(MunicipiosAlagoas.Municipio::codigo).orElse(municipio);
        }
        boolean periodoProprio = !sufixo.isEmpty()
                && (parametros.valores().containsKey("ano" + sufixo)
                    || parametros.valores().containsKey("mes" + sufixo)
                    || parametros.valores().containsKey("de" + sufixo)
                    || parametros.valores().containsKey("ate" + sufixo));
        String sufixoPeriodo = periodoProprio ? sufixo : "";
        Integer ano = parametros.inteiro("ano" + sufixoPeriodo);
        Integer mes = parametros.inteiro("mes" + sufixoPeriodo);
        String deTexto = parametros.unico("de" + sufixoPeriodo, null);
        String ateTexto = parametros.unico("ate" + sufixoPeriodo, null);
        List<String> componentes = Stream.concat(
                parametros.lista("componente").stream(),
                parametros.lista("grupo").stream()).toList();
        List<String> documentos = Stream.concat(
                parametros.lista("documento").stream(),
                parametros.lista("cpfCnpj").stream()).toList();
        String dataObDeTexto = parametros.unico("dataObDe", null);
        String dataObAteTexto = parametros.unico("dataObAte", null);
        return new FiltroConsulta(ano, mes,
                Intervalo.inicio(deTexto),
                Intervalo.fim(ateTexto, atualizador.mesAtual()), municipio,
                parametros.tiposConsulta(), parametros.lista("bloco"), parametros.lista("tipoRepasse"),
                parametros.unico("busca", null),
                componentes, parametros.lista("acao"),
                documentos, parametros.unico("entidade", null), parametros.lista("esfera"),
                parametros.lista("processo"), parametros.lista("proposta"),
                parametros.lista("portaria"), parametros.lista("ordemBancaria"),
                dataObDeTexto == null ? null : LocalDate.parse(dataObDeTexto),
                dataObAteTexto == null ? null : LocalDate.parse(dataObAteTexto));
    }

    private Comparacao comparar(Parametros parametros) throws SQLException {
        boolean informouLado = parametros.valores().keySet().stream().anyMatch(CHAVES_LADO::contains);
        if (!informouLado) {
            throw new IllegalArgumentException(
                    "Informe ao menos um filtro de comparação para o lado A ou B (ex.: deA/ateA e deB/ateB, ou municipioA e municipioB)");
        }
        FiltroConsulta filtroA = filtroComSufixo(parametros, "A");
        FiltroConsulta filtroB = filtroComSufixo(parametros, "B");
        LadoComparacao ladoA = new LadoComparacao(
                repositorio.totalizar(filtroA),
                coberturaRecorte(filtroA),
                repositorio.resumir(filtroA));
        LadoComparacao ladoB = new LadoComparacao(
                repositorio.totalizar(filtroB),
                coberturaRecorte(filtroB),
                repositorio.resumir(filtroB));
        long diffQuantidade = ladoB.totais().quantidade() - ladoA.totais().quantidade();
        Long diffBruto = ladoA.totais().brutoCentavos() != null && ladoB.totais().brutoCentavos() != null
                ? ladoB.totais().brutoCentavos() - ladoA.totais().brutoCentavos() : null;
        Long diffDesconto = ladoA.totais().descontoCentavos() != null && ladoB.totais().descontoCentavos() != null
                ? ladoB.totais().descontoCentavos() - ladoA.totais().descontoCentavos() : null;
        long diffLiquido = ladoB.totais().liquidoCentavos() - ladoA.totais().liquidoCentavos();
        BigDecimal variacaoLiquido = ladoA.totais().liquidoCentavos() == 0
                ? null
                : BigDecimal.valueOf(diffLiquido)
                        .multiply(BigDecimal.valueOf(100))
                        .divide(BigDecimal.valueOf(ladoA.totais().liquidoCentavos()), 2, RoundingMode.HALF_UP);
        return new Comparacao(ladoA, ladoB,
                new DiferencaComparacao(diffQuantidade, diffBruto, diffDesconto, diffLiquido, variacaoLiquido));
    }

    private void responderCsv(HttpExchange troca, FiltroConsulta filtro,
                              String ordenarPor, String direcao) throws IOException, SQLException {
        SqliteRepositorio.validarOrdenacao(ordenarPor, direcao);
        troca.getResponseHeaders().set("Content-Type", "text/csv; charset=utf-8");
        troca.getResponseHeaders().set("Content-Disposition", "attachment; filename=\"fns-repasses.csv\"");
        troca.getResponseHeaders().set("Cache-Control", "no-store");
        troca.getResponseHeaders().set("X-Content-Type-Options", "nosniff");
        troca.sendResponseHeaders(200, 0);
        try (var escritor = new BufferedWriter(new OutputStreamWriter(troca.getResponseBody(), StandardCharsets.UTF_8))) {
            escritor.write('\uFEFF');
            escritor.write("id,ano,mes,tipo_consulta,modalidade,codigo_municipio,municipio,bloco,tipo_repasse,"
                    + "entidade,documento_entidade,esfera_administrativa,numero_ordem_bancaria,data_ordem_bancaria,"
                    + "acao,componente,competencia_parcela,processo,"
                    + "valor_bruto_reais,valor_desconto_reais,valor_liquido_reais,"
                    + "bruto_centavos,desconto_centavos,liquido_centavos\r\n");
            repositorio.exportarRepasses(filtro, ordenarPor, direcao, linha -> {
                var r = linha.repasse();
                var d = r.detalhes();
                String modalidade = TipoConsulta.deId(linha.tipoConsulta()).nome();
                String[] campos = {
                        String.valueOf(linha.id()),
                        String.valueOf(linha.ano()),
                        String.valueOf(linha.mes()),
                        String.valueOf(linha.tipoConsulta()),
                        modalidade,
                        r.codigoMunicipio(),
                        r.municipio(),
                        r.bloco(),
                        r.tipoRepasse(),
                        d.getOrDefault("entidade", ""),
                        d.getOrDefault("cnpjOuCpfEntidade", ""),
                        d.getOrDefault("esferaAdministrativa", ""),
                        d.getOrDefault("numeroOrdemBancaria", ""),
                        d.getOrDefault("dataOrdemBancaria", ""),
                        d.getOrDefault("acao", ""),
                        d.getOrDefault("componente", ""),
                        d.getOrDefault("competenciaParcela", ""),
                        d.getOrDefault("processo", ""),
                        centavosParaReais(r.brutoCentavos()),
                        centavosParaReais(r.descontoCentavos()),
                        centavosParaReais(r.liquidoCentavos()),
                        r.brutoCentavos() == null ? "" : String.valueOf(r.brutoCentavos()),
                        r.descontoCentavos() == null ? "" : String.valueOf(r.descontoCentavos()),
                        String.valueOf(r.liquidoCentavos())
                };
                for (int i = 0; i < campos.length; i++) {
                    if (i > 0) {
                        escritor.write(',');
                    }
                    boolean numerico = i <= 3 || i >= 18;
                    escritor.write(escaparCsv(campos[i], numerico));
                }
                escritor.write("\r\n");
            });
            escritor.flush();
        }
    }

    private static String centavosParaReais(Long centavos) {
        if (centavos == null) {
            return "";
        }
        return BigDecimal.valueOf(centavos, 2).toPlainString();
    }

    private static String escaparCsv(String valor, boolean numerico) {
        if (valor == null || valor.isEmpty()) {
            return "";
        }
        String texto = valor;
        if (!numerico) {
            char primeiro = texto.charAt(0);
            if (primeiro == '=' || primeiro == '+' || primeiro == '-' || primeiro == '@'
                    || primeiro == '\t' || primeiro == '\r') {
                texto = "'" + texto;
            }
        }
        if (texto.indexOf(',') >= 0 || texto.indexOf('"') >= 0
                || texto.indexOf('\n') >= 0 || texto.indexOf('\r') >= 0) {
            return "\"" + texto.replace("\"", "\"\"") + "\"";
        }
        return texto;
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

    private record LadoComparacao(SqliteRepositorio.Totais totais, CoberturaRecorte cobertura,
                                  List<SqliteRepositorio.Resumo> resumo) {}

    private record DiferencaComparacao(long quantidade, Long brutoCentavos, Long descontoCentavos,
                                       long liquidoCentavos, BigDecimal variacaoPercentualLiquido) {}

    private record Comparacao(LadoComparacao ladoA, LadoComparacao ladoB, DiferencaComparacao diferenca) {}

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
