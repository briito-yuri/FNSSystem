package br.gov.fnsrepasses.anual;

import br.gov.fnsrepasses.banco.SqliteRepositorio;
import org.apache.commons.csv.CSVFormat;
import org.apache.commons.csv.CSVParser;
import org.apache.poi.ss.usermodel.DataFormatter;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.WorkbookFactory;
import org.apache.poi.util.IOUtils;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.math.BigDecimal;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.sql.SQLException;
import java.text.Normalizer;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

public final class ImportadorAnualFns {
    private static final DateTimeFormatter DATA = new java.time.format.DateTimeFormatterBuilder()
            .appendPattern("d/M/uuuu").toFormatter(Locale.ROOT);
    private static final Pattern NAO_ALFANUMERICO = Pattern.compile("[^A-Z0-9]");
    private static final List<String> COLUNAS = List.of(
            "BLOCO", "GRUPO", "ESTRATÉGIA", "UF", "MUNICIPIO", "CO_MUNICIPIO_IBGE",
            "QT_POPULACAO", "NU_ANO_REFERENCIA_IBGE", "CNPJ", "ENTIDADE", "BANCO",
            "AGENCIA", "CONTA", "TP_REPASSE", "TP_REPASSE_ESTADO", "ST_FAF", "ST_HU",
            "DT_ULTIMA_LIBERACAO", "VL_BRUTO", "VL_LIQUIDO", "VL_SALDO_CONTA", "DT_SALDO_CONTA");
    private final SqliteRepositorio repositorio;

    public ImportadorAnualFns(SqliteRepositorio repositorio) {
        this.repositorio = repositorio;
    }

    public long importar(Path arquivo, int ano) throws IOException, SQLException {
        List<List<String>> linhas = arquivo.getFileName().toString().toLowerCase(Locale.ROOT).endsWith(".xlsx")
                ? lerXlsx(arquivo) : lerCsv(arquivo);
        var registros = new ArrayList<SqliteRepositorio.RepasseAnual>();
        int numeroLinha = 0;
        for (List<String> linha : linhas) {
            numeroLinha++;
            if (linha.size() < COLUNAS.size() || !"AL".equalsIgnoreCase(valor(linha, 3))) {
                continue;
            }
            String codigo = valor(linha, 5).replaceAll("\\D", "");
            if (codigo.length() != 6) {
                throw new IOException("Código IBGE inválido na linha " + numeroLinha);
            }
            registros.add(new SqliteRepositorio.RepasseAnual(numeroLinha, codigo, valor(linha, 4), valor(linha, 3),
                    valor(linha, 0), valor(linha, 1), valor(linha, 2), valor(linha, 8), valor(linha, 9),
                    valor(linha, 10), valor(linha, 11), valor(linha, 12), valor(linha, 13), valor(linha, 14),
                    valor(linha, 15), valor(linha, 16), data(valor(linha, 17)), centavos(valor(linha, 18)),
                    centavos(valor(linha, 19)), centavosOpcional(valor(linha, 20)), data(valor(linha, 21))));
        }
        if (registros.isEmpty()) {
            throw new IOException("O arquivo não contém linhas de Alagoas com o formato anual esperado");
        }
        return repositorio.importarAnual("REPASSE FAF COM POPULAÇÃO", ano,
                arquivo.getFileName().toString(), sha256(arquivo), registros);
    }

    private static List<List<String>> lerCsv(Path arquivo) throws IOException {
        String cabecalho;
        Charset charset = StandardCharsets.ISO_8859_1;
        try (var leitor = new BufferedReader(new InputStreamReader(Files.newInputStream(arquivo), charset))) {
            cabecalho = leitor.readLine();
        }
        if (cabecalho == null) {
            throw new IOException("Arquivo CSV vazio");
        }
        String[] nomes = cabecalho.replace("\"", "").split(",", -1);
        if (nomes.length < COLUNAS.size()) {
            throw new IOException("Cabeçalho CSV não corresponde ao leiaute anual do FNS");
        }
        try (var leitor = new BufferedReader(new InputStreamReader(Files.newInputStream(arquivo), charset))) {
            leitor.readLine();
            try (CSVParser parser = CSVParser.parse(leitor, CSVFormat.DEFAULT.builder().setSkipHeaderRecord(false).build())) {
                var linhas = new ArrayList<List<String>>();
                for (var registro : parser) {
                    linhas.add(registro.toList());
                }
                return linhas;
            }
        }
    }

    private static List<List<String>> lerXlsx(Path arquivo) throws IOException {
        IOUtils.setByteArrayMaxOverride(250_000_000);
        try (var entrada = Files.newInputStream(arquivo); var workbook = WorkbookFactory.create(entrada)) {
            var formatter = new DataFormatter(Locale.forLanguageTag("pt-BR"));
            var sheet = workbook.getSheetAt(0);
            int cabecalho = -1;
            for (int i = 0; i <= Math.min(sheet.getLastRowNum(), 30); i++) {
                Row row = sheet.getRow(i);
                if (row != null && texto(formatter, row.getCell(0)).equalsIgnoreCase("BLOCO")) {
                    cabecalho = i;
                    break;
                }
            }
            if (cabecalho < 0) {
                throw new IOException("Não encontrei o cabeçalho BLOCO no XLSX do FNS");
            }
            var linhas = new ArrayList<List<String>>();
            for (int i = cabecalho + 1; i <= sheet.getLastRowNum(); i++) {
                Row row = sheet.getRow(i);
                if (row == null) continue;
                var valores = new ArrayList<String>(COLUNAS.size());
                for (int coluna = 0; coluna < COLUNAS.size(); coluna++) {
                    valores.add(texto(formatter, row.getCell(coluna)));
                }
                linhas.add(valores);
            }
            return linhas;
        } catch (RuntimeException e) {
            throw new IOException("Não foi possível ler a planilha anual XLSX: " + e.getMessage(), e);
        }
    }

    private static String texto(DataFormatter formatter, org.apache.poi.ss.usermodel.Cell cell) {
        return cell == null ? "" : formatter.formatCellValue(cell).strip();
    }

    private static String valor(List<String> linha, int coluna) {
        return coluna < linha.size() ? linha.get(coluna).replace("\"", "").strip() : "";
    }

    private static Long centavosOpcional(String valor) throws IOException {
        return valor.isBlank() || valor.equals("-") ? null : centavos(valor);
    }

    private static long centavos(String valor) throws IOException {
        String limpo = valor.replace("R$", "").replace(" ", "").strip();
        if (limpo.isBlank()) throw new IOException("Valor monetário vazio no arquivo anual");
        try {
            BigDecimal numero = limpo.contains(",")
                    ? new BigDecimal(limpo.replace(".", "").replace(',', '.')) : new BigDecimal(limpo);
            return numero.movePointRight(2).longValueExact();
        } catch (ArithmeticException | NumberFormatException e) {
            throw new IOException("Valor monetário inválido no arquivo anual: " + valor, e);
        }
    }

    private static String data(String valor) throws IOException {
        if (valor.isBlank() || valor.equals("-")) return null;
        try {
            return LocalDate.parse(valor, DATA).toString();
        } catch (DateTimeParseException e) {
            throw new IOException("Data inválida no arquivo anual: " + valor, e);
        }
    }

    private static String sha256(Path arquivo) throws IOException {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(Files.readAllBytes(arquivo)));
        } catch (Exception e) {
            throw new IOException("Não foi possível calcular o SHA-256 do arquivo", e);
        }
    }

    private static String normalizar(String valor) {
        return NAO_ALFANUMERICO.matcher(Normalizer.normalize(valor, Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "").toUpperCase(Locale.ROOT)).replaceAll("");
    }
}
