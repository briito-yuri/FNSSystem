package br.gov.fnsrepasses.banco;

import br.gov.fnsrepasses.modelo.Particao;
import br.gov.fnsrepasses.modelo.Repasse;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.text.Normalizer;
import java.time.Instant;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.regex.Pattern;

public final class SqliteRepositorio {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final TypeReference<Map<String, String>> TIPO_DETALHES = new TypeReference<>() {};
    private static final Pattern MARCAS_DIACRITICAS = Pattern.compile("\\p{M}+");
    private static final Pattern ESPACOS = Pattern.compile("[\\p{Z}\\s]+");
    private static final Pattern CODIGO_IBGE = Pattern.compile("[0-9]{6,7}");
    private static final int VERSAO_ESQUEMA = 2;
    private static final String CRIAR_COBERTURA = """
            CREATE TABLE IF NOT EXISTS cobertura (
                tipo_consulta INTEGER NOT NULL CHECK (tipo_consulta IN (2, 3)),
                ano INTEGER NOT NULL CHECK (ano BETWEEN 1 AND 9999),
                mes INTEGER NOT NULL CHECK (mes BETWEEN 1 AND 12),
                fonte TEXT NOT NULL CHECK (length(trim(fonte)) > 0),
                quantidade INTEGER NOT NULL CHECK (quantidade >= 0),
                atualizada_em TEXT NOT NULL,
                PRIMARY KEY (tipo_consulta, ano, mes)
            ) STRICT
            """;
    private static final String CRIAR_REPASSES = """
            CREATE TABLE IF NOT EXISTS repasse (
                id INTEGER PRIMARY KEY,
                tipo_consulta INTEGER NOT NULL,
                ano INTEGER NOT NULL,
                mes INTEGER NOT NULL,
                codigo_municipio TEXT NOT NULL CHECK (length(codigo_municipio) > 0),
                municipio TEXT NOT NULL CHECK (length(municipio) > 0),
                municipio_chave TEXT NOT NULL CHECK (length(municipio_chave) > 0),
                bloco TEXT NOT NULL CHECK (length(bloco) > 0),
                bloco_chave TEXT NOT NULL CHECK (length(bloco_chave) > 0),
                tipo_repasse TEXT NOT NULL CHECK (length(tipo_repasse) > 0),
                tipo_chave TEXT NOT NULL CHECK (length(tipo_chave) > 0),
                bruto_centavos INTEGER,
                desconto_centavos INTEGER,
                liquido_centavos INTEGER NOT NULL,
                detalhes TEXT NOT NULL,
                FOREIGN KEY (tipo_consulta, ano, mes)
                    REFERENCES cobertura (tipo_consulta, ano, mes) ON DELETE CASCADE
            ) STRICT
            """;
    private static final String INSERIR_COBERTURA = """
            INSERT INTO cobertura (tipo_consulta, ano, mes, fonte, quantidade, atualizada_em)
            VALUES (?, ?, ?, ?, ?, ?)
            """;
    private static final String INSERIR_REPASSE = """
            INSERT INTO repasse (
                tipo_consulta, ano, mes, codigo_municipio, municipio, municipio_chave, bloco, bloco_chave,
                tipo_repasse, tipo_chave, bruto_centavos, desconto_centavos, liquido_centavos, detalhes
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """;
    private static final String CALCULAR_TOTAIS = """
            count(*) AS quantidade,
            CASE WHEN count(bruto_centavos) = count(*) THEN coalesce(sum(bruto_centavos), 0) END AS bruto_centavos,
            CASE WHEN count(desconto_centavos) = count(*) THEN coalesce(sum(desconto_centavos), 0) END AS desconto_centavos,
            coalesce(sum(liquido_centavos), 0) AS liquido_centavos
            """;

    private final Path arquivo;

    public SqliteRepositorio(Path arquivo) {
        this.arquivo = Objects.requireNonNull(arquivo).toAbsolutePath().normalize();
    }

    public void inicializar() throws IOException, SQLException {
        if (arquivo.getParent() != null) {
            Files.createDirectories(arquivo.getParent());
        }
        try (Connection conexao = conectar()) {
            try (Statement comando = conexao.createStatement()) {
                comando.execute("PRAGMA journal_mode = WAL");
                conexao.setAutoCommit(false);
                int versao;
                try (ResultSet resultado = comando.executeQuery("PRAGMA user_version")) {
                    resultado.next();
                    versao = resultado.getInt(1);
                }
                switch (versao) {
                    case 0 -> criarEsquema(comando);
                    case 1 -> migrarFundoAFundo(comando);
                    case VERSAO_ESQUEMA -> { }
                    default -> throw new SQLException("Versão de esquema SQLite incompatível: " + versao);
                }
                conexao.commit();
            } catch (SQLException falha) {
                reverter(conexao, falha);
                throw falha;
            }
        }
    }

    private static void criarEsquema(Statement comando) throws SQLException {
        comando.execute(CRIAR_COBERTURA);
        comando.execute(CRIAR_REPASSES);
        criarIndices(comando);
        comando.execute("PRAGMA user_version = " + VERSAO_ESQUEMA);
    }

    private static void criarIndices(Statement comando) throws SQLException {
        comando.execute("CREATE INDEX IF NOT EXISTS repasse_periodo ON repasse (ano DESC, mes DESC, tipo_consulta)");
        comando.execute("CREATE INDEX IF NOT EXISTS repasse_modalidade ON repasse (tipo_consulta, ano, mes)");
        comando.execute("CREATE INDEX IF NOT EXISTS repasse_municipio ON repasse (municipio_chave)");
        comando.execute("CREATE INDEX IF NOT EXISTS repasse_codigo_municipio ON repasse (codigo_municipio)");
        comando.execute("CREATE INDEX IF NOT EXISTS repasse_ibge_base ON repasse (substr(codigo_municipio, 1, 6))");
    }

    private static void migrarFundoAFundo(Statement comando) throws SQLException {
        comando.execute("ALTER TABLE repasse RENAME TO repasse_v1");
        comando.execute("ALTER TABLE cobertura RENAME TO cobertura_v1");
        comando.execute(CRIAR_COBERTURA);
        comando.execute(CRIAR_REPASSES);
        comando.execute("""
                INSERT INTO cobertura (tipo_consulta, ano, mes, fonte, quantidade, atualizada_em)
                SELECT 2, ano, mes, fonte, quantidade, atualizada_em FROM cobertura_v1
                """);
        comando.execute("""
                INSERT INTO repasse (id, tipo_consulta, ano, mes, codigo_municipio, municipio, municipio_chave,
                    bloco, bloco_chave, tipo_repasse, tipo_chave, bruto_centavos, desconto_centavos, liquido_centavos, detalhes)
                SELECT id, 2, ano, mes, codigo_municipio, municipio, municipio_chave,
                    bloco, bloco_chave, tipo_repasse, tipo_chave, bruto_centavos, desconto_centavos, liquido_centavos, detalhes
                FROM repasse_v1
                """);
        comando.execute("DROP TABLE repasse_v1");
        comando.execute("DROP TABLE cobertura_v1");
        criarIndices(comando);
        comando.execute("PRAGMA user_version = " + VERSAO_ESQUEMA);
    }

    public void substituir(List<Particao> particoes) throws SQLException {
        List<Particao> lote = List.copyOf(particoes);
        Set<Periodo> periodos = new HashSet<>();
        for (Particao particao : lote) {
            var periodo = new Periodo(particao.tipoConsulta(), YearMonth.of(particao.ano(), particao.mes()));
            if (!periodos.add(periodo)) {
                throw new IllegalArgumentException("O lote contém períodos repetidos na mesma modalidade.");
            }
        }

        try (Connection conexao = conectar()) {
            conexao.setAutoCommit(false);
            String atualizadaEm = Instant.now().toString();
            String apagarPeriodo = "DELETE FROM cobertura WHERE tipo_consulta = ? AND ano = ? AND mes = ?";
            try (PreparedStatement apagar = conexao.prepareStatement(apagarPeriodo);
                 PreparedStatement inserirCobertura = conexao.prepareStatement(INSERIR_COBERTURA);
                 PreparedStatement inserirRepasse = conexao.prepareStatement(INSERIR_REPASSE)) {
                for (Particao particao : lote) {
                    apagar.setInt(1, particao.tipoConsulta());
                    apagar.setInt(2, particao.ano());
                    apagar.setInt(3, particao.mes());
                    apagar.executeUpdate();

                    inserirCobertura.setInt(1, particao.tipoConsulta());
                    inserirCobertura.setInt(2, particao.ano());
                    inserirCobertura.setInt(3, particao.mes());
                    inserirCobertura.setString(4, particao.fonte());
                    inserirCobertura.setInt(5, particao.repasses().size());
                    inserirCobertura.setString(6, atualizadaEm);
                    inserirCobertura.executeUpdate();

                    for (Repasse repasse : particao.repasses()) {
                        preencherRepasse(inserirRepasse, particao, repasse);
                        inserirRepasse.addBatch();
                    }
                    inserirRepasse.executeBatch();
                }
                conexao.commit();
            } catch (SQLException | RuntimeException falha) {
                reverter(conexao, falha);
                throw falha;
            }
        }
    }

    public Pagina consultar(FiltroConsulta filtro, int limite, long deslocamento) throws SQLException {
        if (limite <= 0 || deslocamento < 0) {
            throw new IllegalArgumentException("O limite deve ser positivo e o deslocamento não pode ser negativo.");
        }

        Condicoes condicoes = condicoes(filtro);
        try (Connection conexao = conectar()) {
            conexao.setAutoCommit(false);
            long total;
            try (PreparedStatement consulta = conexao.prepareStatement("SELECT count(*) FROM repasse" + condicoes.sql())) {
                condicoes.aplicar(consulta);
                try (ResultSet resultado = consulta.executeQuery()) {
                    resultado.next();
                    total = resultado.getLong(1);
                }
            }

            List<LinhaRepasse> itens = new ArrayList<>();
            if (deslocamento < total) {
                String sql = """
                        SELECT ano, mes, tipo_consulta, codigo_municipio, municipio, bloco, tipo_repasse,
                               bruto_centavos, desconto_centavos, liquido_centavos, detalhes
                        FROM repasse
                        """ + condicoes.sql() + " ORDER BY ano DESC, mes DESC, tipo_consulta, id LIMIT ? OFFSET ?";
                try (PreparedStatement consulta = conexao.prepareStatement(sql)) {
                    int indiceLimite = condicoes.aplicar(consulta);
                    consulta.setInt(indiceLimite, limite);
                    consulta.setLong(indiceLimite + 1, deslocamento);
                    try (ResultSet resultado = consulta.executeQuery()) {
                        while (resultado.next()) {
                            itens.add(lerRepasse(resultado));
                        }
                    }
                }
            }
            conexao.commit();
            return new Pagina(List.copyOf(itens), total, limite, deslocamento);
        }
    }

    public List<Resumo> resumir(FiltroConsulta filtro) throws SQLException {
        Condicoes condicoes = condicoes(filtro);
        String sql = """
                SELECT ano, mes, tipo_consulta, min(bloco) AS bloco, min(tipo_repasse) AS tipo_repasse,
                """ + CALCULAR_TOTAIS + " FROM repasse" + condicoes.sql()
                + " GROUP BY ano, mes, tipo_consulta, bloco_chave, tipo_chave"
                + " ORDER BY ano DESC, mes DESC, tipo_consulta, bloco_chave, tipo_chave";

        List<Resumo> itens = new ArrayList<>();
        try (Connection conexao = conectar(); PreparedStatement consulta = conexao.prepareStatement(sql)) {
            condicoes.aplicar(consulta);
            try (ResultSet resultado = consulta.executeQuery()) {
                while (resultado.next()) {
                    itens.add(new Resumo(resultado.getInt("ano"), resultado.getInt("mes"),
                            resultado.getInt("tipo_consulta"), resultado.getString("bloco"),
                            resultado.getString("tipo_repasse"),
                            resultado.getLong("quantidade"), lerCentavosOpcionais(resultado, "bruto_centavos"),
                            lerCentavosOpcionais(resultado, "desconto_centavos"), resultado.getLong("liquido_centavos")));
                }
            }
        }
        return List.copyOf(itens);
    }

    public Totais totalizar(FiltroConsulta filtro) throws SQLException {
        Condicoes condicoes = condicoes(filtro);
        String sql = "SELECT " + CALCULAR_TOTAIS + " FROM repasse" + condicoes.sql();
        try (Connection conexao = conectar(); PreparedStatement consulta = conexao.prepareStatement(sql)) {
            condicoes.aplicar(consulta);
            try (ResultSet resultado = consulta.executeQuery()) {
                resultado.next();
                return new Totais(resultado.getLong("quantidade"), lerCentavosOpcionais(resultado, "bruto_centavos"),
                        lerCentavosOpcionais(resultado, "desconto_centavos"), resultado.getLong("liquido_centavos"));
            }
        }
    }

    public List<Cobertura> cobertura() throws SQLException {
        List<Cobertura> itens = new ArrayList<>();
        String sql = """
                SELECT ano, mes, tipo_consulta, fonte, quantidade, atualizada_em
                FROM cobertura ORDER BY ano, mes, tipo_consulta
                """;
        try (Connection conexao = conectar(); Statement consulta = conexao.createStatement();
             ResultSet resultado = consulta.executeQuery(sql)) {
            while (resultado.next()) {
                itens.add(new Cobertura(resultado.getInt("ano"), resultado.getInt("mes"),
                        resultado.getInt("tipo_consulta"), resultado.getString("fonte"), resultado.getLong("quantidade"),
                        resultado.getString("atualizada_em")));
            }
        }
        return List.copyOf(itens);
    }

    public Opcoes opcoes() throws SQLException {
        return opcoes(new FiltroConsulta(null, null, null, null, null));
    }

    public Opcoes opcoes(FiltroConsulta filtro) throws SQLException {
        Condicoes condicoes = condicoes(filtro);
        try (Connection conexao = conectar()) {
            conexao.setAutoCommit(false);
            List<Municipio> municipios = new ArrayList<>();
            String sql = """
                    SELECT min(codigo_municipio) AS codigo, min(municipio) AS nome
                    FROM repasse
                    """ + condicoes.sql() + " GROUP BY municipio_chave ORDER BY municipio_chave";
            try (PreparedStatement consulta = conexao.prepareStatement(sql)) {
                condicoes.aplicar(consulta);
                try (ResultSet resultado = consulta.executeQuery()) {
                    while (resultado.next()) {
                        municipios.add(new Municipio(resultado.getString("codigo"), resultado.getString("nome")));
                    }
                }
            }
            List<String> blocos = lerOpcoes(conexao, condicoes, "bloco", "bloco_chave");
            List<String> tiposRepasse = lerOpcoes(conexao, condicoes, "tipo_repasse", "tipo_chave");
            conexao.commit();
            return new Opcoes(List.copyOf(municipios), blocos, tiposRepasse);
        }
    }

    private Connection conectar() throws SQLException {
        Connection conexao = DriverManager.getConnection("jdbc:sqlite:" + arquivo.toUri().toASCIIString());
        try (Statement comando = conexao.createStatement()) {
            comando.execute("PRAGMA busy_timeout = 5000");
            comando.execute("PRAGMA foreign_keys = ON");
            return conexao;
        } catch (SQLException falha) {
            try {
                conexao.close();
            } catch (SQLException fechamento) {
                falha.addSuppressed(fechamento);
            }
            throw falha;
        }
    }

    private static void reverter(Connection conexao, Exception falha) {
        try {
            if (!conexao.getAutoCommit()) {
                conexao.rollback();
            }
        } catch (SQLException reversao) {
            falha.addSuppressed(reversao);
        }
    }

    private static void preencherRepasse(PreparedStatement inserir, Particao particao, Repasse repasse)
            throws SQLException {
        inserir.setInt(1, particao.tipoConsulta());
        inserir.setInt(2, particao.ano());
        inserir.setInt(3, particao.mes());
        inserir.setString(4, repasse.codigoMunicipio());
        inserir.setString(5, repasse.municipio());
        inserir.setString(6, chave(repasse.municipio()));
        inserir.setString(7, repasse.bloco());
        inserir.setString(8, chave(repasse.bloco()));
        inserir.setString(9, repasse.tipoRepasse());
        inserir.setString(10, chave(repasse.tipoRepasse()));
        inserir.setObject(11, repasse.brutoCentavos());
        inserir.setObject(12, repasse.descontoCentavos());
        inserir.setLong(13, repasse.liquidoCentavos());
        try {
            inserir.setString(14, JSON.writeValueAsString(repasse.detalhes()));
        } catch (JsonProcessingException falha) {
            throw new SQLException("Não foi possível gravar os detalhes de um repasse.", falha);
        }
    }

    private static LinhaRepasse lerRepasse(ResultSet resultado) throws SQLException {
        try {
            Repasse repasse = new Repasse(resultado.getString("codigo_municipio"), resultado.getString("municipio"),
                    resultado.getString("bloco"), resultado.getString("tipo_repasse"),
                    lerCentavosOpcionais(resultado, "bruto_centavos"), lerCentavosOpcionais(resultado, "desconto_centavos"),
                    resultado.getLong("liquido_centavos"), JSON.readValue(resultado.getString("detalhes"), TIPO_DETALHES));
            return new LinhaRepasse(resultado.getInt("ano"), resultado.getInt("mes"),
                    resultado.getInt("tipo_consulta"), repasse);
        } catch (JsonProcessingException falha) {
            throw new SQLException("Não foi possível ler os detalhes de um repasse.", falha);
        }
    }

    private static Long lerCentavosOpcionais(ResultSet resultado, String coluna) throws SQLException {
        long centavos = resultado.getLong(coluna);
        return resultado.wasNull() ? null : centavos;
    }

    private static List<String> lerOpcoes(Connection conexao, Condicoes condicoes, String coluna, String chave)
            throws SQLException {
        List<String> opcoes = new ArrayList<>();
        String sql = "SELECT min(" + coluna + ") FROM repasse" + condicoes.sql()
                + " GROUP BY " + chave + " ORDER BY " + chave;
        try (PreparedStatement consulta = conexao.prepareStatement(sql)) {
            condicoes.aplicar(consulta);
            try (ResultSet resultado = consulta.executeQuery()) {
                while (resultado.next()) {
                    opcoes.add(resultado.getString(1));
                }
            }
        }
        return List.copyOf(opcoes);
    }

    private static String chave(String texto) {
        if (texto == null || texto.isBlank()) {
            return null;
        }
        String semAcentos = MARCAS_DIACRITICAS.matcher(Normalizer.normalize(texto, Normalizer.Form.NFD)).replaceAll("");
        String normalizado = ESPACOS.matcher(semAcentos).replaceAll(" ").strip();
        return normalizado.isEmpty() ? null : normalizado.toUpperCase(Locale.ROOT);
    }

    private static Condicoes condicoes(FiltroConsulta filtro) {
        List<String> termos = new ArrayList<>();
        List<Object> parametros = new ArrayList<>();
        igualdade(termos, parametros, "ano", filtro.ano());
        igualdade(termos, parametros, "mes", filtro.mes());
        limitePeriodo(termos, parametros, ">=", filtro.de());
        limitePeriodo(termos, parametros, "<=", filtro.ate());
        String municipio = chave(filtro.municipio());
        if ("AL".equals(municipio)) {
            igualdade(termos, parametros, "codigo_municipio", municipio);
        } else if (municipio != null && CODIGO_IBGE.matcher(municipio).matches()) {
            if (municipio.length() == 6) {
                igualdade(termos, parametros, "substr(codigo_municipio, 1, 6)", municipio);
            } else {
                termos.add("(codigo_municipio = ? OR codigo_municipio = ?)");
                parametros.add(municipio);
                parametros.add(municipio.substring(0, 6));
            }
        } else {
            igualdade(termos, parametros, "municipio_chave", municipio);
        }
        correspondencias(termos, parametros, "tipo_consulta", filtro.tiposConsulta());
        correspondencias(termos, parametros, "bloco_chave", chaves(filtro.blocos()));
        correspondencias(termos, parametros, "tipo_chave", chaves(filtro.tiposRepasse()));
        return new Condicoes(termos.isEmpty() ? "" : " WHERE " + String.join(" AND ", termos), parametros);
    }

    private static void igualdade(List<String> termos, List<Object> parametros, String coluna, Object valor) {
        if (valor != null) {
            termos.add(coluna + " = ?");
            parametros.add(valor);
        }
    }

    private static List<String> chaves(List<String> valores) {
        return valores.stream().map(SqliteRepositorio::chave).filter(Objects::nonNull).distinct().toList();
    }

    private static void limitePeriodo(List<String> termos, List<Object> parametros, String operador, YearMonth limite) {
        if (limite != null) {
            termos.add("(ano, mes) " + operador + " (?, ?)");
            parametros.add(limite.getYear());
            parametros.add(limite.getMonthValue());
        }
    }

    private static void correspondencias(List<String> termos, List<Object> parametros, String coluna, List<?> valores) {
        if (!valores.isEmpty()) {
            termos.add(coluna + " IN (" + String.join(", ", Collections.nCopies(valores.size(), "?")) + ")");
            parametros.addAll(valores);
        }
    }

    private record Periodo(int tipoConsulta, YearMonth mes) {}

    private record Condicoes(String sql, List<Object> parametros) {
        int aplicar(PreparedStatement consulta) throws SQLException {
            int indice = 1;
            for (Object parametro : parametros) {
                consulta.setObject(indice++, parametro);
            }
            return indice;
        }
    }

    public record Pagina(List<LinhaRepasse> itens, long total, int limite, long deslocamento) {}

    public record LinhaRepasse(int ano, int mes, int tipoConsulta, Repasse repasse) {}

    public record Resumo(int ano, int mes, int tipoConsulta, String bloco, String tipoRepasse, long quantidade,
                         Long brutoCentavos, Long descontoCentavos, long liquidoCentavos) {}

    public record Totais(long quantidade, Long brutoCentavos, Long descontoCentavos, long liquidoCentavos) {}

    public record Cobertura(int ano, int mes, int tipoConsulta, String fonte, long quantidade, String atualizadaEm) {}

    public record Opcoes(List<Municipio> municipios, List<String> blocos, List<String> tiposRepasse) {}

    public record Municipio(String codigo, String nome) {}
}
