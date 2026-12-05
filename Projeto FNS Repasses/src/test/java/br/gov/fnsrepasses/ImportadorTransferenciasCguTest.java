package br.gov.fnsrepasses;

import br.gov.fnsrepasses.banco.SqliteRepositorio;
import br.gov.fnsrepasses.cgu.ImportadorTransferenciasCgu;
import br.gov.fnsrepasses.modelo.Particao;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.OutputStreamWriter;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.Charset;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.DriverManager;
import java.time.Duration;
import java.time.YearMonth;
import java.util.List;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ImportadorTransferenciasCguTest {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final Charset CSV_CHARSET = Charset.forName("windows-1252");
    private static final List<String> COLUNAS = List.of(
            "ANO / MÊS", "TIPO TRANSFERÊNCIA", "TIPO FAVORECIDO", "UF", "CÓDIGO MUNICÍPIO SIAFI",
            "NOME MUNICÍPIO", "CÓDIGO ÓRGÃO SIAFI", "NOME ÓRGÃO", "CÓDIGO UNIDADE GESTORA",
            "NOME UNIDADE GESTORA", "CÓDIGO FUNÇÃO", "NOME FUNÇÃO", "CÓDIGO SUBFUNÇÃO", "NOME SUBFUNÇÃO",
            "CÓDIGO PROGRAMA", "NOME PROGRAMA", "AÇÃO", "NOME AÇÃO", "LINGUAGEM CIDADÃ",
            "CÓDIGO GRUPO DESPESA", "NOME GRUPO DESPESA", "CÓDIGO MODALIDADE APLICAÇÃO DESPESA",
            "NOME MODALIDADE APLICAÇÃO DESPESA", "CÓDIGO ELEMENTO DESPESA", "NOME ELEMENTO DESPESA",
            "CÓDIGO PLANO ORÇAMENTÁRIO", "NOME PLANO ORÇAMENTÁRIO", "CÓDIGO SUBTÍTULO", "NOME SUBTÍTULO",
            "CÓDIGO LOCALIZADOR", "NOME LOCALIZADOR", "SIGLA LOCALIZADOR",
            "DESCRIÇÃO COMPLEMENTAR LOCALIZADOR", "CÓDIGO FAVORECIDO", "NOME FAVORECIDO", "VALOR TRANSFERIDO");

    @TempDir
    Path diretorio;

    @Test
    void importaAmostraMensalDaCguSeparadaEExpõeConsultaLocalNaApi() throws Exception {
        Path banco = diretorio.resolve("cgu.sqlite");
        Path zip = diretorio.resolve("202507_Transferencias.zip");
        escreverZip(zip);
        var repositorio = new SqliteRepositorio(banco);
        repositorio.inicializar();
        var importador = new ImportadorTransferenciasCgu(repositorio);
        long fonteId = importador.importar(zip, YearMonth.of(2025, 7));
        assertEquals(fonteId, importador.importar(zip, YearMonth.of(2025, 7)));

        try (var conexao = DriverManager.getConnection("jdbc:sqlite:" + banco);
             var consulta = conexao.createStatement()) {
            try (var rs = consulta.executeQuery("SELECT count(*), sum(valor_centavos) FROM transferencia_cgu_mensal")) {
                rs.next(); assertEquals(2, rs.getInt(1)); assertEquals(125_456L, rs.getLong(2));
            }
            try (var rs = consulta.executeQuery("SELECT count(*) FROM repasse")) {
                rs.next(); assertEquals(0, rs.getInt(1), "fonte alternativa não deve contaminar pagamentos FNS");
            }
            try (var rs = consulta.executeQuery("SELECT count(*) FROM fonte_cgu_mensal")) {
                rs.next(); assertEquals(1, rs.getInt(1), "arquivo repetido não duplica a fonte");
            }
        }

        try (var atualizador = new Atualizador(meses -> (mes, tipo) ->
                new Particao(mes.getYear(), mes.getMonthValue(), tipo, "fonte simulada", List.of()), repositorio, banco);
             var servidor = new ServidorLocal(0, repositorio, atualizador)) {
            int porta = servidor.iniciar();
            var resposta = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build().send(
                    HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + porta
                            + "/api/transferencias-cgu?mes=2025-07&municipio=AGUA+BRANCA")).timeout(Duration.ofSeconds(5)).GET().build(),
                    HttpResponse.BodyHandlers.ofString());
            assertEquals(200, resposta.statusCode(), resposta.body());
            JsonNode corpo = JSON.readTree(resposta.body());
            assertEquals("2025-07", corpo.path("periodoReferencia").asText());
            assertEquals(1, corpo.path("total").asInt());
            assertEquals(123_456, corpo.path("valorCentavos").asInt());
            assertEquals("257001", corpo.path("itens").get(0).path("ugCodigo").asText());
            assertEquals("FUNDO MUNICIPAL DE SAUDE DE AGUA BRANCA",
                    corpo.path("itens").get(0).path("favorecidoNome").asText());
            assertTrue(corpo.path("itens").get(0).path("dadosFonte").has("NOME AÇÃO"));
            var estadual = HttpClient.newHttpClient().send(
                    HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + porta
                            + "/api/transferencias-cgu?mes=2025-07&municipio=AL")).GET().build(),
                    HttpResponse.BodyHandlers.ofString());
            JsonNode fundo = JSON.readTree(estadual.body());
            assertEquals(1, fundo.path("total").asInt());
            assertEquals("FUNDO ESTADUAL DE SAUDE", fundo.path("itens").get(0).path("favorecidoNome").asText());
        }
    }

    @Test
    void baixaZipMensalDoEndpointEImportaComRetryIdempotente() throws Exception {
        Path zipOrigem = diretorio.resolve("origem.zip");
        Path banco = diretorio.resolve("download.sqlite");
        Path diretorioDownloads = diretorio.resolve("downloads");
        escreverZip(zipOrigem);
        byte[] conteudo = Files.readAllBytes(zipOrigem);
        var servidor = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        servidor.createContext("/transferencias/202507", troca -> {
            troca.getResponseHeaders().set("Content-Type", "application/x-zip-compressed");
            troca.sendResponseHeaders(200, conteudo.length);
            try (var corpo = troca.getResponseBody()) { corpo.write(conteudo); }
        });
        servidor.start();
        try {
            var repositorio = new SqliteRepositorio(banco);
            repositorio.inicializar();
            var base = URI.create("http://127.0.0.1:" + servidor.getAddress().getPort() + "/transferencias/");
            var importador = new ImportadorTransferenciasCgu(repositorio, HttpClient.newHttpClient(), base);
            long fonte = importador.baixarEImportar(YearMonth.of(2025, 7), diretorioDownloads);
            long fonteRepetida = importador.baixarEImportar(YearMonth.of(2025, 7), diretorioDownloads);
            assertEquals(fonte, fonteRepetida);
            assertTrue(Files.exists(diretorioDownloads.resolve("202507_Transferencias.zip")));
            try (var conexao = DriverManager.getConnection("jdbc:sqlite:" + banco);
                 var consulta = conexao.createStatement();
                 var rs = consulta.executeQuery("SELECT count(*), sum(valor_centavos) FROM transferencia_cgu_mensal")) {
                rs.next(); assertEquals(2, rs.getInt(1)); assertEquals(125_456L, rs.getLong(2));
            }
        } finally {
            servidor.stop(0);
        }
    }

    private void escreverZip(Path zip) throws Exception {
        try (var saida = new ZipOutputStream(Files.newOutputStream(zip));
             var escritor = new OutputStreamWriter(saida, CSV_CHARSET)) {
            saida.putNextEntry(new ZipEntry("202507_Transferencias.csv"));
            escritor.write(csv(COLUNAS) + "\r\n");
            escritor.write(csv(registro("AL", "2701", "AGUA BRANCA", "257001", "11502413000190",
                    "FUNDO MUNICIPAL DE SAUDE DE AGUA BRANCA", "1234,56")) + "\r\n");
            escritor.write(csv(registro("AL", "", "", "257001", "12345678000199",
                    "FUNDO ESTADUAL DE SAUDE", "20,00")) + "\r\n");
            escritor.write(csv(registro("AL", "2701", "AGUA BRANCA", "250107", "11502413000190",
                    "Fora da UG FNS", "999,00")) + "\r\n");
            escritor.write(csv(registro("PE", "260010", "CIDADE PE", "257001", "12345678000199",
                    "Fora de Alagoas", "999,00")) + "\r\n");
            escritor.flush();
            saida.closeEntry();
        }
    }

    private static List<String> registro(String uf, String codigoMunicipio, String municipio, String ug,
                                         String documento, String favorecido, String valor) {
        var linha = new java.util.ArrayList<String>(java.util.Collections.nCopies(COLUNAS.size(), ""));
        set(linha, "ANO / MÊS", "202507"); set(linha, "TIPO TRANSFERÊNCIA", "Legais, Voluntárias e Específicas");
        set(linha, "TIPO FAVORECIDO", "Administração Pública"); set(linha, "UF", uf);
        set(linha, "CÓDIGO MUNICÍPIO SIAFI", codigoMunicipio); set(linha, "NOME MUNICÍPIO", municipio);
        set(linha, "CÓDIGO ÓRGÃO SIAFI", "36000"); set(linha, "NOME ÓRGÃO", "Ministério da Saúde - Unidades com vínculo direto");
        set(linha, "CÓDIGO UNIDADE GESTORA", ug); set(linha, "NOME UNIDADE GESTORA", "DIRETORIA EXECUTIVA DO FUNDO NAC. DE SAUDE");
        set(linha, "NOME FUNÇÃO", "Saúde"); set(linha, "NOME PROGRAMA", "Programa teste");
        set(linha, "AÇÃO", "00UW"); set(linha, "NOME AÇÃO", "Ação de teste");
        set(linha, "CÓDIGO MODALIDADE APLICAÇÃO DESPESA", "41");
        set(linha, "NOME MODALIDADE APLICAÇÃO DESPESA", "Transferências a Municípios - Fundo a Fundo");
        set(linha, "CÓDIGO FAVORECIDO", documento); set(linha, "NOME FAVORECIDO", favorecido);
        set(linha, "VALOR TRANSFERIDO", valor);
        return linha;
    }

    private static void set(List<String> linha, String coluna, String valor) {
        linha.set(COLUNAS.indexOf(coluna), valor);
    }

    private static String csv(List<String> valores) {
        return valores.stream().map(v -> "\"" + v.replace("\"", "\"\"") + "\"")
                .collect(java.util.stream.Collectors.joining(";"));
    }
}
