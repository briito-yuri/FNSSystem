package br.gov.fnsrepasses.anual;

import br.gov.fnsrepasses.banco.SqliteRepositorio;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.DriverManager;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class ImportadorAnualFnsTest {
    @TempDir
    Path diretorio;

    @Test
    void importaSomenteAlagoasMantemOrigemEAnoEPermaneceSeparadoDaBaseMensal() throws Exception {
        Path banco = diretorio.resolve("fns.sqlite");
        Path csv = diretorio.resolve("repasse.csv");
        Files.writeString(csv, """
                \"BLOCO\",\"GRUPO\",\"ESTRATÉGIA\",\"UF\",\"MUNICIPIO\",\"CO_MUNICIPIO_IBGE\",\"QT_POPULACAO\",\"NU_ANO_REFERENCIA_IBGE\",\"CNPJ\",\"ENTIDADE\",\"BANCO\",\"AGENCIA\",\"CONTA\",\"TP_REPASSE\",\"TP_REPASSE_ESTADO\",\"ST_FAF\",\"ST_HU\",\"DT_ULTIMA_LIBERACAO\",\"VL_BRUTO\",\"VL_LIQUIDO\",\"VL_SALDO_CONTA\",\"DT_SALDO_CONTA\"
                \"Manutenção\",\"Atenção básica\",\"Piso\",\"AL\",\"Água Branca\",\"270010\",\"20000\",\"2020\",\"12345678000199\",\"Fundo Municipal de Saúde\",\"001\",\"1234\",\"56789-0\",\"Municipal\",\"\",\"Sim\",\"Não\",\"31/12/2020\",\"1234.56\",\"1200.00\",\"-\",\"-\"
                \"Manutenção\",\"Atenção básica\",\"Piso\",\"PE\",\"Cidade fora do recorte\",\"260010\",\"10000\",\"2020\",\"12345678000199\",\"Outro fundo\",\"001\",\"1234\",\"56789-0\",\"Municipal\",\"\",\"Sim\",\"Não\",\"31/12/2020\",\"999.00\",\"999.00\",\"0.00\",\"31/12/2020\"
                """, StandardCharsets.ISO_8859_1);

        var repositorio = new SqliteRepositorio(banco);
        repositorio.inicializar();
        var importador = new ImportadorAnualFns(repositorio);

        long fonteId = importador.importar(csv, 2020);
        assertEquals(fonteId, importador.importar(csv, 2020), "reimportar o mesmo arquivo deve ser idempotente");
        var registros = repositorio.consultarAnual(2020, null, null);
        assertEquals(1, registros.size(), "o recorte anual deve manter somente Alagoas");
        var registro = registros.get(0);
        assertEquals("270010", registro.municipioCodigo());
        assertEquals("Água Branca", registro.municipioNome());
        assertEquals(123_456L, registro.brutoCentavos());
        assertEquals(120_000L, registro.liquidoCentavos());
        assertNull(registro.saldoCentavos(), "traço representa valor não informado");

        try (var conexao = DriverManager.getConnection("jdbc:sqlite:" + banco);
             var consulta = conexao.createStatement()) {
            try (var rs = consulta.executeQuery("SELECT periodo_referencia, nome_arquivo, quantidade_alagoas FROM fonte_anual")) {
                rs.next();
                assertEquals(2020, rs.getInt(1));
                assertEquals("repasse.csv", rs.getString(2));
                assertEquals(1, rs.getInt(3));
            }
            try (var rs = consulta.executeQuery("SELECT count(*) FROM repasse")) {
                rs.next();
                assertEquals(0, rs.getInt(1), "a carga anual não pode criar pagamentos mensais");
            }
            try (var rs = consulta.executeQuery("SELECT count(*) FROM fonte_anual")) {
                rs.next();
                assertEquals(1, rs.getInt(1), "reimportação idêntica não deve duplicar a fonte");
            }
        }
    }
}
