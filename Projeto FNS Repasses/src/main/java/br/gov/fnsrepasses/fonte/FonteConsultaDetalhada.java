package br.gov.fnsrepasses.fonte;

import br.gov.fnsrepasses.modelo.MunicipiosAlagoas;
import br.gov.fnsrepasses.modelo.MunicipiosAlagoas.Municipio;
import br.gov.fnsrepasses.modelo.Particao;
import br.gov.fnsrepasses.modelo.Repasse;
import br.gov.fnsrepasses.modelo.TipoConsulta;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.io.IOException;
import java.math.BigDecimal;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.DateTimeException;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.time.format.ResolverStyle;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

public final class FonteConsultaDetalhada implements FonteRepasses {
    public static final String FONTE = "FNS — Consulta Detalhada";
    private static final URI ENDERECO = URI.create("https://consultafns.saude.gov.br/recursos/consulta-detalhada/");
    private static final String CNPJ_FUNDO_ESTADUAL_AL = "11659171000143";
    private static final Pattern PONTUACAO_DOCUMENTO = Pattern.compile("[^A-Za-z0-9]");
    private static final int ITENS_POR_PAGINA = 500;
    private static final int LIMITE_PAGINA_UNICA = 3_000;
    private static final int REQUISICOES_SIMULTANEAS = 3;
    private static final int TENTATIVAS = 3;
    private static final Pattern ESPACOS = Pattern.compile("[\\p{Z}\\s]+");
    private static final DateTimeFormatter DATA_FNS = DateTimeFormatter.ofPattern("dd/MM/uuuu")
            .withResolverStyle(ResolverStyle.STRICT);
    private static final ObjectMapper JSON = new ObjectMapper()
            .enable(DeserializationFeature.USE_BIG_DECIMAL_FOR_FLOATS);
    private static final Map<String, String> BLOCOS = Map.of(
            "10", "Manutenção das Ações e Serviços Públicos de Saúde",
            "11", "Estruturação da Rede de Serviços Públicos de Saúde"
    );

    private final HttpClient cliente;
    private final URI endereco;
    private final Set<Integer> anosParaBuscarEmConjunto;
    private AnoDaConsulta consultaEmMemoria;
    private Map<Integer, Particao> particoesEmMemoria = Map.of();

    public FonteConsultaDetalhada() {
        this(List.of());
    }

    public FonteConsultaDetalhada(List<YearMonth> periodos) {
        this(HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build(), ENDERECO, periodos);
    }

    public FonteConsultaDetalhada(HttpClient cliente, URI endereco, List<YearMonth> periodos) {
        this.cliente = cliente;
        this.endereco = endereco;
        var mesesPorAno = new HashMap<Integer, Set<Integer>>();
        for (YearMonth periodo : periodos) {
            mesesPorAno.computeIfAbsent(periodo.getYear(), ano -> new HashSet<>()).add(periodo.getMonthValue());
        }
        anosParaBuscarEmConjunto = new HashSet<>();
        mesesPorAno.forEach((ano, meses) -> {
            if (meses.size() > 1) {
                anosParaBuscarEmConjunto.add(ano);
            }
        });
    }

    @Override
    public synchronized Particao buscar(YearMonth periodo, int tipoConsulta) throws IOException, InterruptedException {
        TipoConsulta modalidade = TipoConsulta.deId(tipoConsulta);
        int ano = periodo.getYear();
        int mes = periodo.getMonthValue();
        if (!anosParaBuscarEmConjunto.contains(ano)) {
            return capturar(ano, mes, modalidade).get(mes);
        }
        // Uma consulta sem mês traz o ano inteiro daquele tipo de consulta.
        var consulta = new AnoDaConsulta(ano, modalidade);
        if (!consulta.equals(consultaEmMemoria)) {
            particoesEmMemoria = capturar(ano, null, modalidade);
            consultaEmMemoria = consulta;
        }
        return particoesEmMemoria.get(mes);
    }

    private Map<Integer, Particao> capturar(int ano, Integer mes, TipoConsulta modalidade)
            throws IOException, InterruptedException {
        Map<String, String> parametros = new LinkedHashMap<>();
        parametros.put("ano", Integer.toString(ano));
        parametros.put("mes", mes == null ? "" : mes.toString());
        parametros.put("tipoConsulta", Integer.toString(modalidade.id()));
        parametros.put("estado", "AL");

        var entidades = new LinkedHashMap<String, Entidade>();
        for (JsonNode item : listar("entidades", parametros)) {
            Entidade entidade = lerEntidade(item, modalidade);
            String chave = entidade.codigoFNS() + ":" + entidade.documento();
            if (entidades.putIfAbsent(chave, entidade) != null) {
                throw new IOException("O FNS repetiu uma entidade durante a paginação");
            }
        }

        var pagamentos = new ArrayList<Pagamento>();
        var executor = Executors.newFixedThreadPool(REQUISICOES_SIMULTANEAS);
        try {
            var resultados = new ArrayList<Future<List<Pagamento>>>();
            for (Entidade entidade : entidades.values()) {
                resultados.add(executor.submit(() -> capturarPagamentos(ano, mes, modalidade, parametros, entidade)));
            }
            for (Future<List<Pagamento>> resultado : resultados) {
                pagamentos.addAll(aguardar(resultado));
            }
        } finally {
            executor.shutdownNow();
        }

        var ocorrenciasMunicipais = new HashMap<IdentidadeMunicipal, Integer>();
        for (Pagamento pagamento : pagamentos) {
            if (pagamento.identidadeMunicipal() != null && !pagamento.doFundoEstadual()) {
                ocorrenciasMunicipais.merge(pagamento.identidadeMunicipal(), 1, Integer::sum);
            }
        }
        var pagamentosPorMes = new HashMap<Integer, List<Repasse>>();
        for (Pagamento pagamento : pagamentos) {
            IdentidadeMunicipal identidade = pagamento.identidadeMunicipal();
            int ocorrencias = ocorrenciasMunicipais.getOrDefault(identidade, 0);
            if (pagamento.doFundoEstadual() && ocorrencias > 0) {
                ocorrenciasMunicipais.put(identidade, ocorrencias - 1);
                continue;
            }
            pagamentosPorMes.computeIfAbsent(pagamento.mes(), chave -> new ArrayList<>()).add(pagamento.repasse());
        }

        var particoes = new HashMap<Integer, Particao>();
        int primeiro = mes == null ? 1 : mes;
        int ultimo = mes == null ? 12 : mes;
        for (int numero = primeiro; numero <= ultimo; numero++) {
            List<Repasse> pagamentosDoMes = pagamentosPorMes.getOrDefault(numero, List.of());
            particoes.put(numero, new Particao(ano, numero, modalidade.id(), FONTE, pagamentosDoMes));
        }
        return particoes;
    }

    private List<Pagamento> capturarPagamentos(int ano, Integer mes, TipoConsulta modalidade,
                                               Map<String, String> parametros, Entidade entidade)
            throws IOException, InterruptedException {
        var filtros = new LinkedHashMap<>(parametros);
        filtros.put("municipio", entidade.codigoFNS());
        filtros.put("cpfCnpjUg", entidade.documento());
        for (String campo : List.of("blocos", "componentes", "acoes", "repasse", "dataInicialOb", "dataFinalOb")) {
            filtros.put(campo, "");
        }
        try {
            var pagamentos = new ArrayList<Pagamento>();
            for (JsonNode item : listar("detalhe-pagamento", filtros)) {
                pagamentos.add(lerPagamento(item, entidade, ano, mes, modalidade));
            }
            return pagamentos;
        } catch (IOException e) {
            throw new IOException("FNS, " + entidade.municipio().nome() + " — " + e.getMessage(), e);
        }
    }

    private static List<Pagamento> aguardar(Future<List<Pagamento>> resultado) throws IOException, InterruptedException {
        try {
            return resultado.get();
        } catch (ExecutionException e) {
            Throwable causa = e.getCause();
            if (causa instanceof IOException falha) {
                throw falha;
            }
            if (causa instanceof InterruptedException interrupcao) {
                throw interrupcao;
            }
            throw new IOException("Falha ao processar os pagamentos do FNS", causa);
        }
    }

    private List<JsonNode> listar(String recurso, Map<String, String> parametros) throws IOException, InterruptedException {
        var filtros = new LinkedHashMap<>(parametros);
        filtros.put("count", Integer.toString(ITENS_POR_PAGINA));
        filtros.put("page", "1");
        Pagina pagina = lerPrimeiraPagina(recurso, filtros);
        if (pagina.totalPaginas() > 1) {
            if (pagina.total() > LIMITE_PAGINA_UNICA) {
                throw new IOException("A consulta de " + recurso + " do FNS excede o limite para uma página segura; selecione um mês por vez");
            }
            // As consultas paginadas do FNS podem repetir linhas de uma página e omitir outras.
            filtros.put("count", Integer.toString(pagina.total()));
            Pagina completa = lerPrimeiraPagina(recurso, filtros);
            if (pagina.total() != completa.total()) {
                throw new IOException("O total informado pelo FNS mudou durante a consulta de " + recurso);
            }
            pagina = completa;
        }
        if (pagina.totalPaginas() > 1 || pagina.dados().size() != pagina.total()) {
            throw new IOException("A consulta de " + recurso + " do FNS retornou uma lista incompleta");
        }
        var itens = new ArrayList<JsonNode>(pagina.total());
        pagina.dados().forEach(itens::add);
        return itens;
    }

    private Pagina lerPrimeiraPagina(String recurso, Map<String, String> filtros) throws IOException, InterruptedException {
        JsonNode resultado = consultar(recurso, filtros).path("resultado");
        int total = resultado.path("total").asInt(-1);
        int totalPaginas = resultado.path("totalPaginas").asInt(-1);
        JsonNode dados = resultado.path("dados");
        if (resultado.path("pagina").asInt(-1) != 0 || total < 0 || totalPaginas < 0 || !dados.isArray()
                || dados.size() > total || (total > 0 && (dados.isEmpty() || totalPaginas == 0 || totalPaginas > total))) {
            throw new IOException("Paginação inválida do FNS em " + recurso);
        }
        return new Pagina(total, totalPaginas, dados);
    }

    private JsonNode consultar(String recurso, Map<String, String> filtros) throws IOException, InterruptedException {
        String consulta = filtros.entrySet().stream()
                .map(campo -> codificar(campo.getKey()) + "=" + codificar(campo.getValue()))
                .collect(Collectors.joining("&"));
        var pedido = HttpRequest.newBuilder(endereco.resolve(recurso + "?" + consulta))
                .timeout(Duration.ofSeconds(15))
                .header("Accept", "application/json")
                .header("User-Agent", "FNSRepasses/1.0")
                .GET().build();

        for (int tentativa = 1; tentativa <= TENTATIVAS; tentativa++) {
            HttpResponse<byte[]> resposta;
            try {
                resposta = cliente.send(pedido, HttpResponse.BodyHandlers.ofByteArray());
            } catch (IOException e) {
                if (tentativa == TENTATIVAS) {
                    throw new IOException("Conexão com o FNS falhou em " + recurso, e);
                }
                Thread.sleep(2_000L * tentativa);
                continue;
            }

            int status = resposta.statusCode();
            if (status == 200) {
                JsonNode conteudo = JSON.readTree(resposta.body());
                if (conteudo == null || !conteudo.isObject()) {
                    throw new IOException("O FNS devolveu uma resposta sem o resultado de " + recurso);
                }
                return conteudo;
            }
            if (tentativa == TENTATIVAS || (status != 429 && (status < 500 || status > 599))) {
                throw erroHttp(status, recurso);
            }

            long espera = resposta.headers().firstValue("Retry-After")
                    .map(FonteConsultaDetalhada::segundosDeEspera)
                    .orElse(2L * tentativa);
            if (espera > 30) {
                throw erroHttp(status, recurso);
            }
            Thread.sleep(1_000L * espera);
        }
        throw new IllegalStateException("Número de tentativas da consulta inválido");
    }

    private static Long segundosDeEspera(String valor) {
        try {
            return Math.max(0L, Long.parseLong(valor));
        } catch (NumberFormatException e) {
            try {
                Instant instante = ZonedDateTime.parse(valor, DateTimeFormatter.RFC_1123_DATE_TIME).toInstant();
                return Math.max(0L, Duration.between(Instant.now(), instante).toSeconds());
            } catch (DateTimeParseException formatoInvalido) {
                return null;
            }
        }
    }

    private static IOException erroHttp(int status, String recurso) {
        return new IOException("O FNS respondeu HTTP " + status + " em " + recurso);
    }

    private static String codificar(String valor) {
        return URLEncoder.encode(valor, StandardCharsets.UTF_8);
    }

    private static Entidade lerEntidade(JsonNode item, TipoConsulta modalidade) throws IOException {
        validarUf(item);
        String codigoFNS = texto(item, "codigoMunicipioIBGE");
        String esfera = texto(item, "esferaAdministrativa");
        String documento = obrigatorio(item, "cpfCnpj");
        if (esfera.isEmpty() && item.path("federal").isBoolean() && !item.path("federal").asBoolean()
                && item.path("esferaEstadual").isBoolean() && !item.path("esferaEstadual").asBoolean()
                && "PREFEITO(A)".equals(MunicipiosAlagoas.normalizar(texto(item, "tipoDirigente")))
                && codigoFNS.matches("[0-9]{6,7}") && MunicipiosAlagoas.procurar(codigoFNS).isPresent()
                && !CNPJ_FUNDO_ESTADUAL_AL.equals(PONTUACAO_DOCUMENTO.matcher(documento).replaceAll(""))) {
            // Respostas históricas podem omitir a esfera para titulares do município.
            esfera = "MUNICIPAL";
        }
        if (esfera.isEmpty()) {
            throw new IOException("Campo obrigatório ausente na resposta do FNS: esferaAdministrativa");
        }
        boolean esferaEstadual = item.path("esferaEstadual").asBoolean()
                || "ESTADUAL".equals(MunicipiosAlagoas.normalizar(esfera));
        Municipio municipio;
        if (CNPJ_FUNDO_ESTADUAL_AL.equals(documento) || (modalidade == TipoConsulta.FUNDO_A_FUNDO && esferaEstadual)) {
            municipio = MunicipiosAlagoas.FUNDO_ESTADUAL;
        } else {
            String referencia = codigoFNS.isEmpty() ? texto(item, "municipio") : codigoFNS;
            municipio = MunicipiosAlagoas.procurar(referencia)
                    .orElseThrow(() -> new IOException("Município desconhecido do FNS: " + referencia));
        }
        return new Entidade(municipio, codigoFNS, documento, texto(item, "razaoSocial"), esfera);
    }

    private static Pagamento lerPagamento(JsonNode item, Entidade entidade, int ano, Integer mes,
                                            TipoConsulta modalidade) throws IOException {
        validarUf(item);
        JsonNode id = item.path("id");
        YearMonth dataPagamento;
        try {
            dataPagamento = YearMonth.of(Integer.parseInt(obrigatorio(item, "anoPagamento")),
                    Integer.parseInt(obrigatorio(item, "mesPagamento")));
        } catch (DateTimeException | NumberFormatException e) {
            throw new IOException("Data de pagamento inválida no registro do FNS", e);
        }
        if (dataPagamento.getYear() != ano || (mes != null && dataPagamento.getMonthValue() != mes)) {
            throw new IOException("O FNS devolveu um pagamento fora do mês ou ano consultado");
        }
        String indicadorEsperado = modalidade == TipoConsulta.FUNDO_A_FUNDO ? "S" : "N";
        if (!indicadorEsperado.equals(obrigatorio(id, "indicadorFundoAFundo"))) {
            throw new IOException("O FNS devolveu um pagamento fora do tipo de consulta solicitado");
        }

        String codigoBloco = texto(item, "codigoBloco");
        String bloco = BLOCOS.getOrDefault(codigoBloco, texto(item, "nomeBloco"));
        if (bloco.isEmpty()) {
            bloco = "Sem bloco informado pelo FNS";
        }
        String tipoRepasse = obrigatorio(item, "tipoRepasse").toUpperCase(Locale.ROOT);
        if ("ACAO JUDICIAL".equals(MunicipiosAlagoas.normalizar(tipoRepasse))) {
            tipoRepasse = "AÇÃO JUDICIAL";
        }
        Long liquido = centavos(item, "valorLiquido");
        if (liquido == null) {
            throw new IOException("Pagamento do FNS sem valor líquido");
        }
        Repasse repasse = new Repasse(entidade.municipio().codigo(), entidade.municipio().nome(), bloco, tipoRepasse,
                centavos(item, "valorTotal"), centavos(item, "valorDescontoTotal"), liquido,
                detalhes(item, id, entidade, codigoBloco));
        IdentidadeMunicipal identidadeMunicipal = null;
        if (modalidade == TipoConsulta.FUNDO_A_FUNDO && "MUNICIPAL".equals(texto(id, "esferaAdministrativa"))
                && "S".equals(texto(item, "tipoRepasseEstado"))) {
            // O FNS pode repetir uma parcela municipal na consulta do Fundo Estadual da mesma cidade.
            ObjectNode dados = item.deepCopy();
            dados.remove(List.of("valorTotalGeral", "valorDescontoTotalGeral", "valorLiquidoGeral"));
            identidadeMunicipal = new IdentidadeMunicipal(entidade.codigoFNS(), dados);
        }
        return new Pagamento(dataPagamento.getMonthValue(), repasse, identidadeMunicipal);
    }

    private static Map<String, String> detalhes(JsonNode item, JsonNode id, Entidade entidade, String codigoBloco)
            throws IOException {
        var detalhes = new LinkedHashMap<String, String>();
        incluir(detalhes, "codigoBloco", codigoBloco);
        String documento = PONTUACAO_DOCUMENTO.matcher(entidade.documento()).replaceAll("");
        detalhes.put("cnpjOuCpfEntidade", documento);
        incluir(detalhes, "entidade", entidade.razaoSocial());
        incluir(detalhes, "banco", texto(item, "codigoBanco"));
        incluir(detalhes, "agencia", texto(item, "codigoAgencia"));
        incluir(detalhes, "conta", texto(item, "contaCorrente"));
        detalhes.put("esferaAdministrativa", entidade.esfera());
        incluir(detalhes, "tipoRepasseEstado", texto(item, "tipoRepasseEstado"));
        incluir(detalhes, "componente", texto(item, "nomeComponente"));
        incluir(detalhes, "acao", texto(id.path("programaFundo"), "descricao"));
        incluir(detalhes, "codigoAcao", texto(id.path("programaFundo"), "id"));
        incluir(detalhes, "competenciaParcela", texto(item, "competencia"));
        incluir(detalhes, "mesCompetencia", texto(id, "mes"));
        incluir(detalhes, "anoCompetencia", texto(id, "ano"));
        incluir(detalhes, "numeroOrdemBancaria", texto(item, "numeroDocumentoSiafi"));
        incluir(detalhes, "dataOrdemBancaria", dataOrdemBancaria(item));
        incluir(detalhes, "tipoDocumentoPagamento", texto(item, "tipoDocumentoPagamento"));
        incluir(detalhes, "processo", texto(id, "processo"));
        incluir(detalhes, "portaria", texto(item, "nuPortaria"));
        incluir(detalhes, "proposta", texto(id.path("processoEntidadePrograma").path("projeto"), "numeroSubprojeto"));
        incluir(detalhes, "motivoRejeicao", texto(item, "motivoRejeicao"));
        return detalhes;
    }

    private static void incluir(Map<String, String> detalhes, String nome, String valor) {
        if (!valor.isEmpty()) {
            detalhes.put(nome, valor);
        }
    }

    private static String dataOrdemBancaria(JsonNode item) throws IOException {
        String valor = texto(item, "dataCriacaoSiafi");
        if (valor.isEmpty()) {
            return valor;
        }
        try {
            return LocalDate.parse(valor, DATA_FNS).toString();
        } catch (DateTimeParseException e) {
            throw new IOException("Data da ordem bancária inválida na resposta do FNS", e);
        }
    }

    private static Long centavos(JsonNode item, String campo) throws IOException {
        JsonNode valor = item.path(campo);
        if (valor.isMissingNode() || valor.isNull()) {
            return null;
        }
        if (!valor.isNumber()) {
            throw new IOException("Valor monetário inválido na resposta do FNS: " + campo);
        }
        try {
            BigDecimal reais = valor.decimalValue();
            return reais.movePointRight(2).longValueExact();
        } catch (ArithmeticException e) {
            throw new IOException("Valor monetário fora da precisão de centavos no FNS: " + campo, e);
        }
    }

    private static void validarUf(JsonNode item) throws IOException {
        if (!"AL".equals(obrigatorio(item, "uf"))) {
            throw new IOException("A resposta do FNS contém um registro de outra unidade da federação");
        }
    }

    private static String obrigatorio(JsonNode item, String campo) throws IOException {
        String valor = texto(item, campo);
        if (valor.isEmpty()) {
            throw new IOException("Campo obrigatório ausente na resposta do FNS: " + campo);
        }
        return valor;
    }

    private static String texto(JsonNode item, String campo) {
        return ESPACOS.matcher(item.path(campo).asText("")).replaceAll(" ").strip();
    }

    private record AnoDaConsulta(int ano, TipoConsulta modalidade) {
    }

    private record Entidade(Municipio municipio, String codigoFNS, String documento, String razaoSocial, String esfera) {
    }

    private record Pagina(int total, int totalPaginas, JsonNode dados) {
    }

    private record IdentidadeMunicipal(String codigoFNS, JsonNode dados) {
    }

    private record Pagamento(int mes, Repasse repasse, IdentidadeMunicipal identidadeMunicipal) {
        boolean doFundoEstadual() {
            return MunicipiosAlagoas.FUNDO_ESTADUAL.codigo().equals(repasse.codigoMunicipio());
        }
    }
}
