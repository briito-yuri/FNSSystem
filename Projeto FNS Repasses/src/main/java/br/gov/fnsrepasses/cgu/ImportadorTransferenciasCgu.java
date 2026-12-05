package br.gov.fnsrepasses.cgu;

import br.gov.fnsrepasses.banco.SqliteRepositorio;
import org.apache.commons.csv.CSVFormat;
import org.apache.commons.csv.CSVParser;
import org.apache.commons.csv.CSVRecord;

import java.io.IOException;
import java.io.InputStreamReader;
import java.math.BigDecimal;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.Charset;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.security.MessageDigest;
import java.sql.SQLException;
import java.time.Duration;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;

/** Imports CGU's monthly transfer extract into a source-specific SQLite table. */
public final class ImportadorTransferenciasCgu {
    private static final Charset CSV_CHARSET = Charset.forName("windows-1252");
    private static final String UG_FNS = "257001";
    private static final URI URL_DOWNLOADS = URI.create(
            "https://portaldatransparencia.gov.br/download-de-dados/transferencias/");
    private final SqliteRepositorio repositorio;
    private final HttpClient http;
    private final URI urlDownloads;

    public ImportadorTransferenciasCgu(SqliteRepositorio repositorio) {
        this(repositorio, HttpClient.newBuilder().followRedirects(HttpClient.Redirect.NORMAL)
                .connectTimeout(Duration.ofSeconds(20)).build(), URL_DOWNLOADS);
    }

    public ImportadorTransferenciasCgu(SqliteRepositorio repositorio, HttpClient http, URI urlDownloads) {
        this.repositorio = repositorio;
        this.http = http;
        this.urlDownloads = urlDownloads;
    }

    public long baixarEImportar(YearMonth periodo, Path diretorio) throws IOException, SQLException, InterruptedException {
        String anoMes = periodo.format(java.time.format.DateTimeFormatter.ofPattern("yyyyMM", Locale.ROOT));
        Path zip = diretorio.resolve(anoMes + "_Transferencias.zip");
        Files.createDirectories(diretorio);
        Path temporario = zip.resolveSibling(zip.getFileName() + ".part");
        URI uri = urlDownloads.resolve(anoMes);
        var requisicao = HttpRequest.newBuilder(uri).timeout(Duration.ofMinutes(5))
                .header("User-Agent", "FNSSystem/1.0 (monthly public data import)").GET().build();
        HttpResponse<java.io.InputStream> resposta = http.send(requisicao, HttpResponse.BodyHandlers.ofInputStream());
        try (var corpo = resposta.body()) {
            if (resposta.statusCode() != 200) {
                throw new IOException("Download mensal CGU retornou HTTP " + resposta.statusCode() + " para " + uri);
            }
            try (var saida = Files.newOutputStream(temporario)) {
                corpo.transferTo(saida);
            }
        } catch (IOException | RuntimeException falha) {
            Files.deleteIfExists(temporario);
            throw falha;
        }
        try {
            Files.move(temporario, zip, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
        } catch (java.nio.file.AtomicMoveNotSupportedException e) {
            Files.move(temporario, zip, StandardCopyOption.REPLACE_EXISTING);
        }
        return importar(zip, periodo);
    }

    public long importar(Path arquivo, YearMonth periodo) throws IOException, SQLException {
        String periodoTexto = periodo.toString();
        String anoMes = periodo.format(java.time.format.DateTimeFormatter.ofPattern("yyyyMM", Locale.ROOT));
        String url = urlDownloads.resolve(anoMes).toString();
        var registros = new ArrayList<SqliteRepositorio.TransferenciaCguMensal>();
        try (ZipFile zip = new ZipFile(arquivo.toFile(), CSV_CHARSET)) {
            ZipEntry csv = zip.stream().filter(e -> !e.isDirectory() && e.getName().toLowerCase(Locale.ROOT).endsWith(".csv"))
                    .findFirst().orElseThrow(() -> new IOException("O ZIP da CGU não contém CSV"));
            try (var leitor = new InputStreamReader(zip.getInputStream(csv), CSV_CHARSET);
                 CSVParser parser = CSVParser.parse(leitor, CSVFormat.DEFAULT.builder()
                         .setDelimiter(';').setQuote('"').setHeader().setSkipHeaderRecord(true).build())) {
                validarCabecalho(parser.getHeaderMap());
                for (CSVRecord r : parser) {
                    String referencia = campo(r, "ANO / MÊS");
                    if (!referencia.equals(anoMes)) {
                        throw new IOException("Arquivo CGU contém mês diferente do informado: " + referencia);
                    }
                    if (!campo(r, "UF").equals("AL") || !campo(r, "CÓDIGO UNIDADE GESTORA").equals(UG_FNS)) continue;
                    registros.add(new SqliteRepositorio.TransferenciaCguMensal(Math.toIntExact(r.getRecordNumber()),
                            campo(r, "TIPO TRANSFERÊNCIA"), campo(r, "TIPO FAVORECIDO"), campo(r, "UF"),
                            opcional(r, "CÓDIGO MUNICÍPIO SIAFI"), opcional(r, "NOME MUNICÍPIO"),
                            campo(r, "CÓDIGO ÓRGÃO SIAFI"), campo(r, "NOME ÓRGÃO"),
                            campo(r, "CÓDIGO UNIDADE GESTORA"), campo(r, "NOME UNIDADE GESTORA"),
                            opcional(r, "NOME FUNÇÃO"), opcional(r, "NOME SUBFUNÇÃO"), opcional(r, "NOME PROGRAMA"),
                            opcional(r, "AÇÃO"), opcional(r, "NOME AÇÃO"),
                            opcional(r, "CÓDIGO MODALIDADE APLICAÇÃO DESPESA"),
                            opcional(r, "NOME MODALIDADE APLICAÇÃO DESPESA"),
                            opcional(r, "CÓDIGO FAVORECIDO"), campo(r, "NOME FAVORECIDO"),
                            centavos(campo(r, "VALOR TRANSFERIDO")), r.toMap()));
                }
            }
        }
        if (registros.isEmpty()) {
            throw new IOException("O arquivo não contém linhas do FNS (UG 257001) para Alagoas no mês informado");
        }
        return repositorio.importarCguMensal(periodoTexto, csvNome(arquivo), url,
                sha256(arquivo), List.copyOf(registros));
    }

    private static String csvNome(Path zip) {
        return zip.getFileName().toString().replaceFirst("(?i)\\.zip$", ".csv");
    }

    private static void validarCabecalho(Map<String, Integer> colunas) throws IOException {
        List<String> requeridas = List.of("ANO / MÊS", "TIPO TRANSFERÊNCIA", "TIPO FAVORECIDO", "UF",
                "CÓDIGO MUNICÍPIO SIAFI", "NOME MUNICÍPIO", "CÓDIGO ÓRGÃO SIAFI", "NOME ÓRGÃO",
                "CÓDIGO UNIDADE GESTORA", "NOME UNIDADE GESTORA", "NOME FUNÇÃO", "NOME SUBFUNÇÃO",
                "NOME PROGRAMA", "AÇÃO", "NOME AÇÃO", "CÓDIGO MODALIDADE APLICAÇÃO DESPESA",
                "NOME MODALIDADE APLICAÇÃO DESPESA", "CÓDIGO FAVORECIDO", "NOME FAVORECIDO", "VALOR TRANSFERIDO");
        if (!colunas.keySet().containsAll(requeridas)) {
            throw new IOException("Cabeçalho do arquivo não corresponde ao dicionário de Transferências da CGU");
        }
    }

    private static String campo(CSVRecord r, String nome) throws IOException {
        try { return r.get(nome).strip(); }
        catch (IllegalArgumentException e) { throw new IOException("Campo ausente no arquivo CGU: " + nome, e); }
    }

    private static String opcional(CSVRecord r, String nome) throws IOException {
        String valor = campo(r, nome);
        return valor.isBlank() || valor.equals("-1") ? null : valor;
    }

    private static long centavos(String valor) throws IOException {
        try {
            return new BigDecimal(valor.replace(".", "").replace(',', '.')).movePointRight(2).longValueExact();
        } catch (ArithmeticException | NumberFormatException e) {
            throw new IOException("Valor inválido no arquivo CGU: " + valor, e);
        }
    }

    private static String sha256(Path arquivo) throws IOException {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            try (var entrada = Files.newInputStream(arquivo)) {
                byte[] buffer = new byte[64 * 1024];
                int lidos;
                while ((lidos = entrada.read(buffer)) != -1) digest.update(buffer, 0, lidos);
            }
            return HexFormat.of().formatHex(digest.digest());
        } catch (Exception e) {
            throw new IOException("Não foi possível calcular SHA-256 do ZIP CGU", e);
        }
    }
}
