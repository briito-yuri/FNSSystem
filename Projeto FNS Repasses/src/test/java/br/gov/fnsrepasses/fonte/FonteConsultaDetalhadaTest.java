package br.gov.fnsrepasses.fonte;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.time.YearMonth;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class FonteConsultaDetalhadaTest {
    @ParameterizedTest
    @ValueSource(strings = {"270010", "2700102"})
    void completaEsferaMunicipalComCodigoIbgeDeSeisOuSeteDigitos(String codigoIbge) throws Exception {
        var portalSimulado = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        portalSimulado.createContext("/entidades", troca -> responder(troca, """
                {"uf":"AL", "municipio":"ÁGUA BRANCA", "cpfCnpj":"12345678901",
                 "razaoSocial":"PESSOA SIMULADA", "codigoMunicipioIBGE":"%s",
                 "esferaAdministrativa":"", "federal":false, "esferaEstadual":false,
                 "tipoDirigente":"Prefeito(a)"}
                """.formatted(codigoIbge)));
        portalSimulado.createContext("/detalhe-pagamento", troca -> responder(troca, """
                {"uf":"AL", "anoPagamento":2018, "mesPagamento":1,
                 "id":{"indicadorFundoAFundo":"N"}, "codigoBloco":"0", "nomeBloco":"",
                 "tipoRepasse":"OUTROS", "valorLiquido":10.00, "valorTotal":10.00,
                 "valorDescontoTotal":0, "codigoBanco":"001", "codigoAgencia":"0001",
                 "contaCorrente":"123456", "numeroDocumentoSiafi":"OB-1"}
                """));
        portalSimulado.start();
        try {
            var endereco = URI.create("http://127.0.0.1:" + portalSimulado.getAddress().getPort() + "/");
            var fonte = new FonteConsultaDetalhada(HttpClient.newHttpClient(), endereco, List.of());
            var parcela = fonte.buscar(YearMonth.of(2018, 1), 3);
            assertEquals(1, parcela.repasses().size());
            var repasse = parcela.repasses().get(0);
            assertEquals("Água Branca", repasse.municipio());
            assertEquals("MUNICIPAL", repasse.detalhes().get("esferaAdministrativa"));
            assertEquals("12345678901", repasse.detalhes().get("cnpjOuCpfEntidade"));
        } finally {
            portalSimulado.stop(0);
        }
    }

    @ParameterizedTest
    @CsvSource({
            "AL, 12345678901",
            "ÁGUA BRANCA, 12345678901",
            "270010, 11659171000143",
            "2700102, 11.659.171/0001-43"
    })
    void rejeitaEsferaVaziaComIdentificacaoNaoMunicipal(String codigo, String documento) throws Exception {
        var portalSimulado = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        portalSimulado.createContext("/entidades", troca -> responder(troca, """
                {"uf":"AL", "cpfCnpj":"%s", "codigoMunicipioIBGE":"%s",
                 "esferaAdministrativa":"", "federal":false, "esferaEstadual":false,
                 "tipoDirigente":"Prefeito(a)"}
                """.formatted(documento, codigo)));
        portalSimulado.start();
        try {
            var endereco = URI.create("http://127.0.0.1:" + portalSimulado.getAddress().getPort() + "/");
            var fonte = new FonteConsultaDetalhada(HttpClient.newHttpClient(), endereco, List.of());
            var erro = assertThrows(IOException.class, () -> fonte.buscar(YearMonth.of(2018, 1), 3));
            assertEquals("Campo obrigatório ausente na resposta do FNS: esferaAdministrativa", erro.getMessage());
        } finally {
            portalSimulado.stop(0);
        }
    }

    @Test
    void preservaDadosPublicosDePessoaFisicaEJuridicaEClassificacaoHistorica() throws Exception {
        var portalSimulado = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        portalSimulado.createContext("/entidades", FonteConsultaDetalhadaTest::listarEntidades);
        portalSimulado.createContext("/detalhe-pagamento", FonteConsultaDetalhadaTest::listarPagamentos);
        portalSimulado.start();
        try {
            var endereco = URI.create("http://127.0.0.1:" + portalSimulado.getAddress().getPort() + "/");
            var fonte = new FonteConsultaDetalhada(HttpClient.newHttpClient(), endereco, List.of());
            var legado = fonte.buscar(YearMonth.of(2004, 1), 3);
            assertEquals(3, legado.tipoConsulta());
            assertEquals(1, legado.repasses().size());
            var antigo = legado.repasses().get(0);
            assertEquals("MÉDIA E ALTA COMPLEXIDADE AMBULATORIAL E HOSPITALAR", antigo.bloco());
            assertEquals("OUTROS", antigo.tipoRepasse());
            assertEquals(1234, antigo.liquidoCentavos());
            assertEquals("2", antigo.detalhes().get("codigoBloco"));
            assertEquals("00000000000", antigo.detalhes().get("cnpjOuCpfEntidade"));
            assertEquals("PESSOA SIMULADA", antigo.detalhes().get("entidade"));
            assertEquals("000", antigo.detalhes().get("banco"));
            assertEquals("0000", antigo.detalhes().get("agencia"));
            assertEquals("00000000", antigo.detalhes().get("conta"));

            var recente = fonte.buscar(YearMonth.of(2026, 12), 2).repasses().get(0);
            assertEquals("Estruturação da Rede de Serviços Públicos de Saúde", recente.bloco());
            assertEquals("11", recente.detalhes().get("codigoBloco"));
            assertEquals("ENTIDADE SIMULADA", recente.detalhes().get("entidade"));
            assertEquals("00000000000000", recente.detalhes().get("cnpjOuCpfEntidade"));
        } finally {
            portalSimulado.stop(0);
        }
    }

    @Test
    void prefereEntidadeMunicipalSomenteQuandoAsParcelasCoincidem() throws Exception {
        var portal = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        portal.createContext("/entidades", troca -> responderPagina(troca, """
                {"uf":"AL", "cpfCnpj":"11659171000143", "codigoMunicipioIBGE":"270430",
                 "esferaAdministrativa":"ESTADUAL", "esferaEstadual":true},
                {"uf":"AL", "cpfCnpj":"00000000000000", "codigoMunicipioIBGE":"270430",
                 "esferaAdministrativa":"MUNICIPAL"}
                """, 2, 1));
        portal.createContext("/detalhe-pagamento", troca -> {
            if (troca.getRequestURI().getQuery().contains("cpfCnpjUg=11659171000143")) {
                String sobreposta = pagamentoFaf("MUNICIPAL", "M", 100);
                String semContraparte = pagamentoFaf("MUNICIPAL", "X", 100);
                String estadual = pagamentoFaf("ESTADUAL", "E", 100);
                responderPagina(troca, String.join(",", sobreposta, sobreposta, semContraparte, estadual), 4, 1);
            } else {
                responder(troca, pagamentoFaf("MUNICIPAL", "M", 10));
            }
        });
        portal.start();
        try {
            var endereco = URI.create("http://127.0.0.1:" + portal.getAddress().getPort() + "/");
            var fonte = new FonteConsultaDetalhada(HttpClient.newHttpClient(), endereco, List.of());
            var repasses = fonte.buscar(YearMonth.of(2004, 1), 2).repasses();
            assertEquals(4, repasses.size());
            assertEquals(List.of("M"), repasses.stream().filter(r -> r.codigoMunicipio().equals("2704302"))
                    .map(r -> r.detalhes().get("numeroOrdemBancaria")).toList());
            assertEquals(List.of("M", "X", "E"), repasses.stream().filter(r -> r.codigoMunicipio().equals("AL"))
                    .map(r -> r.detalhes().get("numeroOrdemBancaria")).toList());
        } finally {
            portal.stop(0);
        }
    }

    @Test
    void substituiPaginacaoInstavelPorUmaPaginaCompleta() throws Exception {
        var portal = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        var consultas = new CopyOnWriteArrayList<String>();
        portal.createContext("/entidades", FonteConsultaDetalhadaTest::listarEntidades);
        portal.createContext("/detalhe-pagamento", troca -> {
            String query = troca.getRequestURI().getQuery();
            consultas.add(query);
            String comum = pagamentoFaf("MUNICIPAL", "M", 5_010);
            String primeira = String.join(",", Collections.nCopies(500, comum));
            if (query.contains("count=501")) {
                responderPagina(troca, primeira + "," + pagamentoFaf("MUNICIPAL", "X", 5_010), 501, 1);
            } else {
                responderPagina(troca, primeira, 501, 2);
            }
        });
        portal.start();
        try {
            var endereco = URI.create("http://127.0.0.1:" + portal.getAddress().getPort() + "/");
            var fonte = new FonteConsultaDetalhada(HttpClient.newHttpClient(), endereco, List.of());
            var repasses = fonte.buscar(YearMonth.of(2004, 1), 2).repasses();
            assertEquals(501, repasses.size());
            assertEquals("X", repasses.get(500).detalhes().get("numeroOrdemBancaria"));
            assertEquals(2, consultas.size());
            assertTrue(consultas.get(0).contains("count=500&page=1"));
            assertTrue(consultas.get(1).contains("count=501&page=1"));
        } finally {
            portal.stop(0);
        }
    }

    @Test
    void rejeitaConsultaQueExcedeUmaPaginaSegura() throws Exception {
        var portal = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        portal.createContext("/entidades", FonteConsultaDetalhadaTest::listarEntidades);
        portal.createContext("/detalhe-pagamento", troca ->
                responderPagina(troca, pagamentoFaf("MUNICIPAL", "M", 30_010), 3_001, 7));
        portal.start();
        try {
            var endereco = URI.create("http://127.0.0.1:" + portal.getAddress().getPort() + "/");
            var fonte = new FonteConsultaDetalhada(HttpClient.newHttpClient(), endereco, List.of());
            var erro = assertThrows(IOException.class, () -> fonte.buscar(YearMonth.of(2004, 1), 2));
            assertTrue(erro.getMessage().contains("excede o limite para uma página segura"));
        } finally {
            portal.stop(0);
        }
    }

    private static String pagamentoFaf(String esfera, String ordem, int totalConsulta) {
        return """
                {"uf":"AL", "anoPagamento":2004, "mesPagamento":1,
                 "id":{"indicadorFundoAFundo":"S", "esferaAdministrativa":"%s"},
                 "tipoRepasse":"ESTADUAL", "tipoRepasseEstado":"S", "codigoBloco":"0",
                 "valorLiquido":10.00, "valorTotal":10.00, "valorDescontoTotal":0,
                 "valorLiquidoGeral":%d, "numeroDocumentoSiafi":"%s"}
                """.formatted(esfera, totalConsulta, ordem);
    }

    private static void listarEntidades(HttpExchange troca) throws IOException {
        if (troca.getRequestURI().getQuery().contains("tipoConsulta=3")) {
            responder(troca, """
                    {"uf":"AL", "cpfCnpj":"00000000000", "codigoMunicipioIBGE":"270010",
                     "esferaAdministrativa":"PRIVADA", "razaoSocial":"PESSOA SIMULADA"}
                    """);
        } else {
            responder(troca, """
                    {"uf":"AL", "cpfCnpj":"00000000000000", "codigoMunicipioIBGE":"270010",
                     "esferaAdministrativa":"MUNICIPAL", "razaoSocial":"ENTIDADE SIMULADA"}
                    """);
        }
    }

    private static void listarPagamentos(HttpExchange troca) throws IOException {
        if (troca.getRequestURI().getQuery().contains("tipoConsulta=3")) {
            responder(troca, """
                    {"uf":"AL", "anoPagamento":2004, "mesPagamento":1, "id":{"indicadorFundoAFundo":"N"},
                     "codigoBloco":2, "nomeBloco":"MÉDIA E ALTA COMPLEXIDADE AMBULATORIAL E HOSPITALAR",
                     "tipoRepasse":"OUTROS", "valorLiquido":12.34, "valorTotal":12.34, "valorDescontoTotal":0,
                     "codigoBanco":"000", "codigoAgencia":"0000", "contaCorrente":"00000000",
                     "numeroDocumentoSiafi":"OB-PF-1"}
                    """);
        } else {
            responder(troca, """
                    {"uf":"AL", "anoPagamento":2026, "mesPagamento":12, "id":{"indicadorFundoAFundo":"S"},
                    "codigoBloco":11, "nomeBloco":"Estruturação da Rede de Serviços Públicos de Saúde",
                     "tipoRepasse":"MUNICIPAL", "valorLiquido":23.45, "valorTotal":23.45, "valorDescontoTotal":0,
                     "numeroDocumentoSiafi":"OB-PJ-1"}
                    """);
        }
    }

    private static void responder(HttpExchange troca, String dado) throws IOException {
        responderPagina(troca, dado, 1, 1);
    }

    private static void responderPagina(HttpExchange troca, String dados, int total, int paginas) throws IOException {
        String json = """
                {"resultado":{"dados":[%s],"pagina":0,"total":%d,"totalPaginas":%d}}
                """.formatted(dados, total, paginas);
        byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
        try {
            troca.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8");
            troca.sendResponseHeaders(200, bytes.length);
            troca.getResponseBody().write(bytes);
        } finally {
            troca.close();
        }
    }
}
