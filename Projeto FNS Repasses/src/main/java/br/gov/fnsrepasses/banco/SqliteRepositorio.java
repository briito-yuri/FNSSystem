package br.gov.fnsrepasses.banco;

import br.gov.fnsrepasses.modelo.Particao;
import br.gov.fnsrepasses.modelo.Repasse;
import br.gov.fnsrepasses.modelo.TipoConsulta;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;

import org.sqlite.Function;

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
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;

public final class SqliteRepositorio {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final TypeReference<Map<String, String>> TIPO_DETALHES = new TypeReference<>() {};
    private static final Pattern MARCAS_DIACRITICAS = Pattern.compile("\\p{M}+");
    private static final Pattern ESPACOS = Pattern.compile("[\\p{Z}\\s]+");
    private static final Pattern CODIGO_IBGE = Pattern.compile("[0-9]{6,7}");
    private static final Pattern NAO_DIGITOS = Pattern.compile("[^0-9]+");
    private static final int VERSAO_ESQUEMA = 5;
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
    private static final String CRIAR_FONTES_ANUAIS = """
            CREATE TABLE IF NOT EXISTS fonte_anual (
                fonte_id INTEGER PRIMARY KEY,
                nome_fonte TEXT NOT NULL,
                periodo_referencia INTEGER NOT NULL CHECK (periodo_referencia BETWEEN 1 AND 9999),
                nome_arquivo TEXT NOT NULL,
                sha256 TEXT NOT NULL,
                importada_em TEXT NOT NULL,
                quantidade_alagoas INTEGER NOT NULL CHECK (quantidade_alagoas >= 0),
                UNIQUE (nome_fonte, periodo_referencia, sha256)
            ) STRICT
            """;
    private static final String CRIAR_REPASSES_ANUAIS = """
            CREATE TABLE IF NOT EXISTS repasse_anual (
                fonte_id INTEGER NOT NULL REFERENCES fonte_anual(fonte_id) ON DELETE CASCADE,
                numero_linha INTEGER NOT NULL,
                municipio_codigo TEXT NOT NULL,
                municipio_nome TEXT NOT NULL,
                uf TEXT NOT NULL,
                bloco TEXT NOT NULL,
                grupo TEXT NOT NULL,
                estrategia TEXT NOT NULL,
                entidade_documento TEXT,
                entidade_nome TEXT NOT NULL,
                banco TEXT,
                agencia TEXT,
                conta TEXT,
                tipo_repasse TEXT NOT NULL,
                tipo_repasse_estado TEXT,
                indicador_faf TEXT,
                indicador_hu TEXT,
                data_ultima_liberacao TEXT,
                bruto_centavos INTEGER NOT NULL,
                liquido_centavos INTEGER NOT NULL,
                saldo_centavos INTEGER,
                data_saldo TEXT,
                PRIMARY KEY (fonte_id, numero_linha)
            ) STRICT
            """;
    private static final String CRIAR_FONTES_CGU = """
            CREATE TABLE IF NOT EXISTS fonte_cgu_mensal (
                fonte_id INTEGER PRIMARY KEY,
                periodo_referencia TEXT NOT NULL CHECK (periodo_referencia GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]'),
                nome_arquivo TEXT NOT NULL,
                url_fonte TEXT NOT NULL,
                sha256 TEXT NOT NULL,
                importada_em TEXT NOT NULL,
                quantidade_alagoas_fns INTEGER NOT NULL CHECK (quantidade_alagoas_fns >= 0),
                UNIQUE (periodo_referencia, sha256)
            ) STRICT
            """;
    private static final String CRIAR_TRANSFERENCIAS_CGU = """
            CREATE TABLE IF NOT EXISTS transferencia_cgu_mensal (
                fonte_id INTEGER NOT NULL REFERENCES fonte_cgu_mensal(fonte_id) ON DELETE CASCADE,
                numero_linha INTEGER NOT NULL,
                tipo_transferencia TEXT NOT NULL,
                tipo_favorecido TEXT NOT NULL,
                uf TEXT NOT NULL,
                municipio_codigo_siafi TEXT,
                municipio_nome TEXT,
                orgao_codigo_siafi TEXT NOT NULL,
                orgao_nome TEXT NOT NULL,
                ug_codigo TEXT NOT NULL,
                ug_nome TEXT NOT NULL,
                funcao TEXT,
                subfuncao TEXT,
                programa TEXT,
                acao_codigo TEXT,
                acao_nome TEXT,
                modalidade_aplicacao_codigo TEXT,
                modalidade_aplicacao_nome TEXT,
                favorecido_codigo TEXT,
                favorecido_nome TEXT NOT NULL,
                valor_centavos INTEGER NOT NULL,
                dados_fonte TEXT NOT NULL,
                PRIMARY KEY (fonte_id, numero_linha)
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
                    case 2 -> migrarFontesAnuais(comando);
                    case 3 -> migrarTransferenciasCgu(comando);
                    case 4 -> migrarIndicesDetalhes(comando);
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
        comando.execute(CRIAR_FONTES_ANUAIS);
        comando.execute(CRIAR_REPASSES_ANUAIS);
        comando.execute(CRIAR_FONTES_CGU);
        comando.execute(CRIAR_TRANSFERENCIAS_CGU);
        criarIndices(comando);
        comando.execute("PRAGMA user_version = " + VERSAO_ESQUEMA);
    }

    private static void criarIndices(Statement comando) throws SQLException {
        comando.execute("CREATE INDEX IF NOT EXISTS repasse_periodo ON repasse (ano DESC, mes DESC, tipo_consulta)");
        comando.execute("CREATE INDEX IF NOT EXISTS repasse_modalidade ON repasse (tipo_consulta, ano, mes)");
        comando.execute("CREATE INDEX IF NOT EXISTS repasse_municipio ON repasse (municipio_chave)");
        comando.execute("CREATE INDEX IF NOT EXISTS repasse_codigo_municipio ON repasse (codigo_municipio)");
        comando.execute("CREATE INDEX IF NOT EXISTS repasse_ibge_base ON repasse (substr(codigo_municipio, 1, 6))");
        comando.execute("CREATE INDEX IF NOT EXISTS repasse_documento ON repasse (json_extract(detalhes, '$.cnpjOuCpfEntidade'))");
        comando.execute("CREATE INDEX IF NOT EXISTS repasse_processo ON repasse (json_extract(detalhes, '$.processo'))");
        comando.execute("CREATE INDEX IF NOT EXISTS repasse_proposta ON repasse (json_extract(detalhes, '$.proposta'))");
        comando.execute("CREATE INDEX IF NOT EXISTS repasse_portaria ON repasse (json_extract(detalhes, '$.portaria'))");
        comando.execute("CREATE INDEX IF NOT EXISTS repasse_ob ON repasse (json_extract(detalhes, '$.numeroOrdemBancaria'))");
        comando.execute("CREATE INDEX IF NOT EXISTS repasse_data_ob ON repasse (json_extract(detalhes, '$.dataOrdemBancaria'))");
        comando.execute("CREATE INDEX IF NOT EXISTS repasse_componente ON repasse (json_extract(detalhes, '$.componente'))");
        comando.execute("CREATE INDEX IF NOT EXISTS repasse_codigo_acao ON repasse (json_extract(detalhes, '$.codigoAcao'))");
        comando.execute("CREATE INDEX IF NOT EXISTS anual_municipio_periodo ON repasse_anual (municipio_codigo, fonte_id)");
        comando.execute("CREATE INDEX IF NOT EXISTS cgu_mensal_periodo ON transferencia_cgu_mensal (fonte_id, numero_linha)");
        comando.execute("CREATE INDEX IF NOT EXISTS cgu_mensal_municipio ON transferencia_cgu_mensal (municipio_nome)");
        comando.execute("CREATE INDEX IF NOT EXISTS cgu_mensal_favorecido ON transferencia_cgu_mensal (favorecido_codigo)");
    }

    private static void migrarFontesAnuais(Statement comando) throws SQLException {
        comando.execute(CRIAR_FONTES_ANUAIS);
        comando.execute(CRIAR_REPASSES_ANUAIS);
        comando.execute(CRIAR_FONTES_CGU);
        comando.execute(CRIAR_TRANSFERENCIAS_CGU);
        criarIndices(comando);
        comando.execute("PRAGMA user_version = " + VERSAO_ESQUEMA);
    }

    private static void migrarTransferenciasCgu(Statement comando) throws SQLException {
        comando.execute(CRIAR_FONTES_CGU);
        comando.execute(CRIAR_TRANSFERENCIAS_CGU);
        criarIndices(comando);
        comando.execute("PRAGMA user_version = " + VERSAO_ESQUEMA);
    }

    private static void migrarIndicesDetalhes(Statement comando) throws SQLException {
        criarIndices(comando);
        comando.execute("PRAGMA user_version = " + VERSAO_ESQUEMA);
    }

    private static void migrarFundoAFundo(Statement comando) throws SQLException {
        comando.execute("ALTER TABLE repasse RENAME TO repasse_v1");
        comando.execute("ALTER TABLE cobertura RENAME TO cobertura_v1");
        comando.execute(CRIAR_COBERTURA);
        comando.execute(CRIAR_REPASSES);
        comando.execute(CRIAR_FONTES_ANUAIS);
        comando.execute(CRIAR_REPASSES_ANUAIS);
        comando.execute(CRIAR_FONTES_CGU);
        comando.execute(CRIAR_TRANSFERENCIAS_CGU);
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
        return consultar(filtro, limite, deslocamento, null, null);
    }

    public Pagina consultar(FiltroConsulta filtro, int limite, long deslocamento,
                            String ordenarPor, String direcao) throws SQLException {
        if (limite <= 0 || deslocamento < 0) {
            throw new IllegalArgumentException("O limite deve ser positivo e o deslocamento não pode ser negativo.");
        }
        String ordem = ordenacao(ordenarPor, direcao);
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
                        SELECT id, ano, mes, tipo_consulta, codigo_municipio, municipio, bloco, tipo_repasse,
                               bruto_centavos, desconto_centavos, liquido_centavos, detalhes
                        FROM repasse
                        """ + condicoes.sql() + " ORDER BY " + ordem + " LIMIT ? OFFSET ?";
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

    public Optional<LinhaRepasse> buscarPorId(long id) throws SQLException {
        if (id <= 0) {
            throw new IllegalArgumentException("O identificador do lançamento deve ser positivo.");
        }
        String sql = """
                SELECT id, ano, mes, tipo_consulta, codigo_municipio, municipio, bloco, tipo_repasse,
                       bruto_centavos, desconto_centavos, liquido_centavos, detalhes
                FROM repasse WHERE id = ?
                """;
        try (Connection conexao = conectar(); PreparedStatement consulta = conexao.prepareStatement(sql)) {
            consulta.setLong(1, id);
            try (ResultSet resultado = consulta.executeQuery()) {
                return resultado.next() ? Optional.of(lerRepasse(resultado)) : Optional.empty();
            }
        }
    }

    @FunctionalInterface
    public interface ConsumidorRepasse {
        void aceitar(LinhaRepasse linha) throws IOException;
    }

    public long exportarRepasses(FiltroConsulta filtro, String ordenarPor, String direcao,
                                 ConsumidorRepasse consumidor) throws SQLException, IOException {
        String ordem = ordenacao(ordenarPor, direcao);
        Condicoes condicoes = condicoes(filtro);
        String sql = """
                SELECT id, ano, mes, tipo_consulta, codigo_municipio, municipio, bloco, tipo_repasse,
                       bruto_centavos, desconto_centavos, liquido_centavos, detalhes
                FROM repasse
                """ + condicoes.sql() + " ORDER BY " + ordem;
        long total = 0;
        try (Connection conexao = conectar(); PreparedStatement consulta = conexao.prepareStatement(sql)) {
            condicoes.aplicar(consulta);
            try (ResultSet resultado = consulta.executeQuery()) {
                while (resultado.next()) {
                    consumidor.aceitar(lerRepasse(resultado));
                    total++;
                }
            }
        }
        return total;
    }

    public List<ResumoMunicipio> resumirPorMunicipio(FiltroConsulta filtro) throws SQLException {
        Condicoes condicoes = condicoes(filtro);
        String sql = """
                SELECT min(codigo_municipio) AS codigo_municipio, min(municipio) AS municipio,
                """ + CALCULAR_TOTAIS + " FROM repasse" + condicoes.sql()
                + " GROUP BY municipio_chave"
                + " ORDER BY liquido_centavos DESC, municipio_chave ASC";
        List<ResumoMunicipio> itens = new ArrayList<>();
        try (Connection conexao = conectar(); PreparedStatement consulta = conexao.prepareStatement(sql)) {
            condicoes.aplicar(consulta);
            try (ResultSet resultado = consulta.executeQuery()) {
                while (resultado.next()) {
                    itens.add(new ResumoMunicipio(resultado.getString("codigo_municipio"),
                            resultado.getString("municipio"),
                            resultado.getLong("quantidade"), lerCentavosOpcionais(resultado, "bruto_centavos"),
                            lerCentavosOpcionais(resultado, "desconto_centavos"), resultado.getLong("liquido_centavos")));
                }
            }
        }
        return List.copyOf(itens);
    }

    public InventarioFontes inventarioFontes() throws SQLException {
        try (Connection conexao = conectar()) {
            conexao.setAutoCommit(false);
            List<ResumoFonteMensal> modalidades = new ArrayList<>();
            long competenciasTotais = 0;
            long repassesTotais = 0;
            String sqlMensal = """
                    SELECT tipo_consulta,
                           count(*) AS competencias,
                           min(printf('%04d-%02d', ano, mes)) AS de,
                           max(printf('%04d-%02d', ano, mes)) AS ate,
                           coalesce(sum(quantidade), 0) AS repasses,
                           max(atualizada_em) AS ultima_atualizacao
                    FROM cobertura
                    GROUP BY tipo_consulta
                    ORDER BY tipo_consulta
                    """;
            try (Statement st = conexao.createStatement(); ResultSet r = st.executeQuery(sqlMensal)) {
                while (r.next()) {
                    int tipo = r.getInt("tipo_consulta");
                    long comp = r.getLong("competencias");
                    long qtd = r.getLong("repasses");
                    competenciasTotais += comp;
                    repassesTotais += qtd;
                    modalidades.add(new ResumoFonteMensal(tipo, TipoConsulta.deId(tipo).nome(),
                            r.getString("de"), r.getString("ate"), comp, qtd, r.getString("ultima_atualizacao")));
                }
            }

            List<FonteAnualResumo> anuais = new ArrayList<>();
            String sqlAnual = """
                    SELECT fonte_id, nome_fonte, periodo_referencia, nome_arquivo, sha256,
                           importada_em, quantidade_alagoas
                    FROM fonte_anual
                    ORDER BY periodo_referencia, fonte_id
                    """;
            try (Statement st = conexao.createStatement(); ResultSet r = st.executeQuery(sqlAnual)) {
                while (r.next()) {
                    anuais.add(new FonteAnualResumo(r.getLong("fonte_id"), r.getString("nome_fonte"),
                            r.getInt("periodo_referencia"), r.getString("nome_arquivo"), r.getString("sha256"),
                            r.getString("importada_em"), r.getLong("quantidade_alagoas")));
                }
            }

            List<FonteCguResumo> cgu = new ArrayList<>();
            String sqlCgu = """
                    SELECT fonte_id, periodo_referencia, nome_arquivo, url_fonte, sha256,
                           importada_em, quantidade_alagoas_fns
                    FROM fonte_cgu_mensal
                    ORDER BY periodo_referencia, fonte_id
                    """;
            try (Statement st = conexao.createStatement(); ResultSet r = st.executeQuery(sqlCgu)) {
                while (r.next()) {
                    cgu.add(new FonteCguResumo(r.getLong("fonte_id"), r.getString("periodo_referencia"),
                            r.getString("nome_arquivo"), r.getString("url_fonte"), r.getString("sha256"),
                            r.getString("importada_em"), r.getLong("quantidade_alagoas_fns")));
                }
            }

            conexao.commit();
            return new InventarioFontes(
                    new FnsMensalInventario(competenciasTotais, repassesTotais, List.copyOf(modalidades)),
                    List.copyOf(anuais),
                    new CguInventario(
                            "Cobertura parcial: série complementar separada, não somar com os totais mensais do FNS.",
                            List.copyOf(cgu))
            );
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
            List<String> componentes = lerOpcoesJson(conexao, condicoes, "$.componente");
            List<String> esferas = lerOpcoesJson(conexao, condicoes, "$.esferaAdministrativa");
            List<Acao> acoes = lerAcoes(conexao, condicoes);
            conexao.commit();
            return new Opcoes(List.copyOf(municipios), blocos, tiposRepasse, componentes, acoes, esferas);
        }
    }

    private Connection conectar() throws SQLException {
        Connection conexao = DriverManager.getConnection("jdbc:sqlite:" + arquivo.toUri().toASCIIString());
        try (Statement comando = conexao.createStatement()) {
            comando.execute("PRAGMA busy_timeout = 5000");
            comando.execute("PRAGMA foreign_keys = ON");
            Function.create(conexao, "fns_chave", new Function() {
                @Override
                protected void xFunc() throws SQLException {
                    String valor = value_text(0);
                    String normalizado = chave(valor);
                    if (normalizado == null) {
                        result();
                    } else {
                        result(normalizado);
                    }
                }
            }, 1, Function.FLAG_DETERMINISTIC);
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

    public long importarAnual(String nomeFonte, int ano, String nomeArquivo, String sha256,
                              List<RepasseAnual> registros) throws SQLException {
        if (ano < 1 || ano > 9999 || registros.isEmpty()) {
            throw new IllegalArgumentException("Ano ou conteúdo anual inválido");
        }
        try (Connection conexao = conectar()) {
            conexao.setAutoCommit(false);
            try {
                long fonteId;
                try (PreparedStatement localizar = conexao.prepareStatement("""
                        SELECT fonte_id FROM fonte_anual
                        WHERE nome_fonte = ? AND periodo_referencia = ? AND sha256 = ?
                        """)) {
                    localizar.setString(1, nomeFonte);
                    localizar.setInt(2, ano);
                    localizar.setString(3, sha256);
                    try (ResultSet resultado = localizar.executeQuery()) {
                        if (resultado.next()) {
                            conexao.commit();
                            return resultado.getLong(1);
                        }
                    }
                }
                try (PreparedStatement inserirFonte = conexao.prepareStatement("""
                        INSERT INTO fonte_anual
                        (nome_fonte, periodo_referencia, nome_arquivo, sha256, importada_em, quantidade_alagoas)
                        VALUES (?, ?, ?, ?, ?, ?)
                        """, Statement.RETURN_GENERATED_KEYS)) {
                    inserirFonte.setString(1, nomeFonte);
                    inserirFonte.setInt(2, ano);
                    inserirFonte.setString(3, nomeArquivo);
                    inserirFonte.setString(4, sha256);
                    inserirFonte.setString(5, Instant.now().toString());
                    inserirFonte.setInt(6, registros.size());
                    inserirFonte.executeUpdate();
                    try (ResultSet chaves = inserirFonte.getGeneratedKeys()) {
                        if (!chaves.next()) throw new SQLException("SQLite não retornou o identificador da fonte anual");
                        fonteId = chaves.getLong(1);
                    }
                }
                try (PreparedStatement inserir = conexao.prepareStatement("""
                        INSERT INTO repasse_anual
                        (fonte_id, numero_linha, municipio_codigo, municipio_nome, uf, bloco, grupo, estrategia,
                         entidade_documento, entidade_nome, banco, agencia, conta, tipo_repasse, tipo_repasse_estado,
                         indicador_faf, indicador_hu, data_ultima_liberacao, bruto_centavos, liquido_centavos,
                         saldo_centavos, data_saldo)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """)) {
                    for (RepasseAnual r : registros) {
                        inserir.setLong(1, fonteId);
                        inserir.setInt(2, r.numeroLinha());
                        inserir.setString(3, r.municipioCodigo());
                        inserir.setString(4, r.municipioNome());
                        inserir.setString(5, r.uf());
                        inserir.setString(6, r.bloco());
                        inserir.setString(7, r.grupo());
                        inserir.setString(8, r.estrategia());
                        inserir.setString(9, r.entidadeDocumento());
                        inserir.setString(10, r.entidadeNome());
                        inserir.setString(11, r.banco());
                        inserir.setString(12, r.agencia());
                        inserir.setString(13, r.conta());
                        inserir.setString(14, r.tipoRepasse());
                        inserir.setString(15, r.tipoRepasseEstado());
                        inserir.setString(16, r.indicadorFaf());
                        inserir.setString(17, r.indicadorHu());
                        inserir.setString(18, r.dataUltimaLiberacao());
                        inserir.setLong(19, r.brutoCentavos());
                        inserir.setLong(20, r.liquidoCentavos());
                        if (r.saldoCentavos() == null) inserir.setNull(21, java.sql.Types.BIGINT);
                        else inserir.setLong(21, r.saldoCentavos());
                        inserir.setString(22, r.dataSaldo());
                        inserir.addBatch();
                    }
                    inserir.executeBatch();
                }
                conexao.commit();
                return fonteId;
            } catch (SQLException | RuntimeException falha) {
                reverter(conexao, falha);
                throw falha;
            }
        }
    }

    public long importarCguMensal(String periodo, String nomeArquivo, String urlFonte, String sha256,
                                  List<TransferenciaCguMensal> registros) throws SQLException {
        if (periodo == null || !periodo.matches("[0-9]{4}-(0[1-9]|1[0-2])") || registros.isEmpty()) {
            throw new IllegalArgumentException("Período ou conteúdo mensal CGU inválido");
        }
        try (Connection conexao = conectar()) {
            conexao.setAutoCommit(false);
            try {
                try (PreparedStatement localizar = conexao.prepareStatement("""
                        SELECT fonte_id FROM fonte_cgu_mensal WHERE periodo_referencia = ? AND sha256 = ?
                        """)) {
                    localizar.setString(1, periodo);
                    localizar.setString(2, sha256);
                    try (ResultSet resultado = localizar.executeQuery()) {
                        if (resultado.next()) {
                            conexao.commit();
                            return resultado.getLong(1);
                        }
                    }
                }
                long fonteId;
                try (PreparedStatement inserirFonte = conexao.prepareStatement("""
                        INSERT INTO fonte_cgu_mensal
                        (periodo_referencia, nome_arquivo, url_fonte, sha256, importada_em, quantidade_alagoas_fns)
                        VALUES (?, ?, ?, ?, ?, ?)
                        """, Statement.RETURN_GENERATED_KEYS)) {
                    inserirFonte.setString(1, periodo);
                    inserirFonte.setString(2, nomeArquivo);
                    inserirFonte.setString(3, urlFonte);
                    inserirFonte.setString(4, sha256);
                    inserirFonte.setString(5, Instant.now().toString());
                    inserirFonte.setInt(6, registros.size());
                    inserirFonte.executeUpdate();
                    try (ResultSet chaves = inserirFonte.getGeneratedKeys()) {
                        if (!chaves.next()) throw new SQLException("SQLite não retornou o identificador da fonte CGU");
                        fonteId = chaves.getLong(1);
                    }
                }
                try (PreparedStatement inserir = conexao.prepareStatement("""
                        INSERT INTO transferencia_cgu_mensal
                        (fonte_id, numero_linha, tipo_transferencia, tipo_favorecido, uf,
                         municipio_codigo_siafi, municipio_nome, orgao_codigo_siafi, orgao_nome,
                         ug_codigo, ug_nome, funcao, subfuncao, programa, acao_codigo, acao_nome,
                         modalidade_aplicacao_codigo, modalidade_aplicacao_nome, favorecido_codigo,
                         favorecido_nome, valor_centavos, dados_fonte)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """)) {
                    for (TransferenciaCguMensal r : registros) {
                        inserir.setLong(1, fonteId);
                        inserir.setInt(2, r.numeroLinha());
                        inserir.setString(3, r.tipoTransferencia());
                        inserir.setString(4, r.tipoFavorecido());
                        inserir.setString(5, r.uf());
                        inserir.setString(6, r.municipioCodigoSiafi());
                        inserir.setString(7, r.municipioNome());
                        inserir.setString(8, r.orgaoCodigoSiafi());
                        inserir.setString(9, r.orgaoNome());
                        inserir.setString(10, r.ugCodigo());
                        inserir.setString(11, r.ugNome());
                        inserir.setString(12, r.funcao());
                        inserir.setString(13, r.subfuncao());
                        inserir.setString(14, r.programa());
                        inserir.setString(15, r.acaoCodigo());
                        inserir.setString(16, r.acaoNome());
                        inserir.setString(17, r.modalidadeAplicacaoCodigo());
                        inserir.setString(18, r.modalidadeAplicacaoNome());
                        inserir.setString(19, r.favorecidoCodigo());
                        inserir.setString(20, r.favorecidoNome());
                        inserir.setLong(21, r.valorCentavos());
                        try {
                            inserir.setString(22, JSON.writeValueAsString(r.dadosFonte()));
                        } catch (JsonProcessingException e) {
                            throw new SQLException("Não foi possível serializar a linha original da CGU", e);
                        }
                        inserir.addBatch();
                    }
                    inserir.executeBatch();
                }
                conexao.commit();
                return fonteId;
            } catch (SQLException | RuntimeException falha) {
                reverter(conexao, falha);
                throw falha;
            }
        }
    }

    public CguPagina consultarCguMensal(String periodo, String municipio, int limite, int deslocamento)
            throws SQLException {
        if (periodo == null || !periodo.matches("[0-9]{4}-(0[1-9]|1[0-2])")
                || limite < 1 || limite > 500 || deslocamento < 0) {
            throw new IllegalArgumentException("Período, limite ou deslocamento inválido");
        }
        String fonte = """
                FROM transferencia_cgu_mensal t JOIN fonte_cgu_mensal f ON f.fonte_id = t.fonte_id
                WHERE f.fonte_id = (SELECT max(f2.fonte_id) FROM fonte_cgu_mensal f2
                                    WHERE f2.periodo_referencia = ?)
                """;
        boolean fundoEstadual = "AL".equalsIgnoreCase(municipio);
        String filtroMunicipio = municipio == null ? "" : fundoEstadual
                ? " AND t.municipio_nome IS NULL"
                : " AND (t.municipio_codigo_siafi = ? OR upper(t.municipio_nome) = upper(?))";
        long total;
        long soma;
        try (Connection conexao = conectar(); PreparedStatement consulta = conexao.prepareStatement(
                "SELECT count(*), coalesce(sum(t.valor_centavos), 0) " + fonte + filtroMunicipio)) {
            consulta.setString(1, periodo);
            if (municipio != null && !fundoEstadual) {
                consulta.setString(2, municipio.strip());
                consulta.setString(3, municipio.strip());
            }
            try (ResultSet r = consulta.executeQuery()) {
                r.next(); total = r.getLong(1); soma = r.getLong(2);
            }
        }
        String sql = """
                SELECT t.numero_linha, t.tipo_transferencia, t.tipo_favorecido, t.uf,
                       t.municipio_codigo_siafi, t.municipio_nome, t.orgao_codigo_siafi, t.orgao_nome,
                       t.ug_codigo, t.ug_nome, t.funcao, t.subfuncao, t.programa, t.acao_codigo, t.acao_nome,
                       t.modalidade_aplicacao_codigo, t.modalidade_aplicacao_nome, t.favorecido_codigo,
                       t.favorecido_nome, t.valor_centavos, t.dados_fonte, f.nome_arquivo, f.url_fonte, f.sha256
                """ + fonte + filtroMunicipio + " ORDER BY t.municipio_nome, t.favorecido_nome, t.acao_nome, t.numero_linha LIMIT ? OFFSET ?";
        var itens = new ArrayList<TransferenciaCguMensal>();
        String arquivoFonte = null, urlFonte = null, hashFonte = null;
        try (Connection conexao = conectar(); PreparedStatement consulta = conexao.prepareStatement(sql)) {
            consulta.setString(1, periodo);
            int p = 2;
            if (municipio != null && !fundoEstadual) { consulta.setString(p++, municipio.strip()); consulta.setString(p++, municipio.strip()); }
            consulta.setInt(p++, limite);
            consulta.setInt(p, deslocamento);
            try (ResultSet r = consulta.executeQuery()) {
                while (r.next()) {
                    arquivoFonte = r.getString("nome_arquivo"); urlFonte = r.getString("url_fonte"); hashFonte = r.getString("sha256");
                    itens.add(new TransferenciaCguMensal(r.getInt("numero_linha"), r.getString("tipo_transferencia"),
                            r.getString("tipo_favorecido"), r.getString("uf"), r.getString("municipio_codigo_siafi"),
                            r.getString("municipio_nome"), r.getString("orgao_codigo_siafi"), r.getString("orgao_nome"),
                            r.getString("ug_codigo"), r.getString("ug_nome"), r.getString("funcao"), r.getString("subfuncao"),
                            r.getString("programa"), r.getString("acao_codigo"), r.getString("acao_nome"),
                            r.getString("modalidade_aplicacao_codigo"), r.getString("modalidade_aplicacao_nome"),
                            r.getString("favorecido_codigo"), r.getString("favorecido_nome"), r.getLong("valor_centavos"),
                            JSON.readValue(r.getString("dados_fonte"), TIPO_DETALHES)));
                }
            }
        } catch (JsonProcessingException e) {
            throw new SQLException("Não foi possível ler os dados de origem da CGU", e);
        }
        return new CguPagina(periodo, total, soma, arquivoFonte, urlFonte, hashFonte, itens);
    }

    public record TransferenciaCguMensal(int numeroLinha, String tipoTransferencia, String tipoFavorecido,
                                        String uf, String municipioCodigoSiafi, String municipioNome,
                                        String orgaoCodigoSiafi, String orgaoNome, String ugCodigo, String ugNome,
                                        String funcao, String subfuncao, String programa, String acaoCodigo,
                                        String acaoNome, String modalidadeAplicacaoCodigo, String modalidadeAplicacaoNome,
                                        String favorecidoCodigo, String favorecidoNome, long valorCentavos,
                                        Map<String, String> dadosFonte) {}

    public record CguPagina(String periodoReferencia, long total, long valorCentavos, String arquivoFonte,
                            String urlFonte, String sha256, List<TransferenciaCguMensal> itens) {}

    public List<RepasseAnual> consultarAnual(int ano, String codigoMunicipio, String bloco) throws SQLException {
        StringBuilder sql = new StringBuilder("""
                SELECT a.numero_linha, a.municipio_codigo, a.municipio_nome, a.uf, a.bloco, a.grupo,
                       a.estrategia, a.entidade_documento, a.entidade_nome, a.banco, a.agencia, a.conta,
                       a.tipo_repasse, a.tipo_repasse_estado, a.indicador_faf, a.indicador_hu,
                       a.data_ultima_liberacao, a.bruto_centavos, a.liquido_centavos, a.saldo_centavos, a.data_saldo
                FROM repasse_anual a JOIN fonte_anual f ON f.fonte_id = a.fonte_id
                WHERE f.periodo_referencia = ?
                """);
        if (codigoMunicipio != null) sql.append(" AND a.municipio_codigo = ?");
        if (bloco != null) sql.append(" AND a.bloco = ?");
        sql.append(" ORDER BY a.municipio_nome, a.bloco, a.entidade_nome, a.numero_linha");
        var itens = new ArrayList<RepasseAnual>();
        try (Connection conexao = conectar(); PreparedStatement consulta = conexao.prepareStatement(sql.toString())) {
            consulta.setInt(1, ano);
            int parametro = 2;
            if (codigoMunicipio != null) consulta.setString(parametro++, codigoMunicipio);
            if (bloco != null) consulta.setString(parametro, bloco);
            try (ResultSet r = consulta.executeQuery()) {
                while (r.next()) {
                    long saldo = r.getLong("saldo_centavos");
                    Long saldoOpcional = r.wasNull() ? null : saldo;
                    itens.add(new RepasseAnual(r.getInt("numero_linha"), r.getString("municipio_codigo"),
                            r.getString("municipio_nome"), r.getString("uf"), r.getString("bloco"),
                            r.getString("grupo"), r.getString("estrategia"), r.getString("entidade_documento"),
                            r.getString("entidade_nome"), r.getString("banco"), r.getString("agencia"),
                            r.getString("conta"), r.getString("tipo_repasse"), r.getString("tipo_repasse_estado"),
                            r.getString("indicador_faf"), r.getString("indicador_hu"),
                            r.getString("data_ultima_liberacao"), r.getLong("bruto_centavos"),
                            r.getLong("liquido_centavos"), saldoOpcional, r.getString("data_saldo")));
                }
            }
        }
        return List.copyOf(itens);
    }

    public record RepasseAnual(int numeroLinha, String municipioCodigo, String municipioNome, String uf,
                               String bloco, String grupo, String estrategia, String entidadeDocumento,
                               String entidadeNome, String banco, String agencia, String conta,
                               String tipoRepasse, String tipoRepasseEstado, String indicadorFaf,
                               String indicadorHu, String dataUltimaLiberacao, long brutoCentavos,
                               long liquidoCentavos, Long saldoCentavos, String dataSaldo) {}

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
            return new LinhaRepasse(resultado.getLong("id"), resultado.getInt("ano"), resultado.getInt("mes"),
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

    private static List<String> lerOpcoesJson(Connection conexao, Condicoes condicoes, String caminho)
            throws SQLException {
        List<String> opcoes = new ArrayList<>();
        String filtroBase = condicoes.sql();
        String clausulaNaoNulo = "json_extract(detalhes, '" + caminho + "') IS NOT NULL"
                + " AND length(trim(json_extract(detalhes, '" + caminho + "'))) > 0";
        String where = filtroBase.isEmpty() ? " WHERE " + clausulaNaoNulo : filtroBase + " AND " + clausulaNaoNulo;
        String sql = "SELECT min(json_extract(detalhes, '" + caminho + "')) AS valor FROM repasse" + where
                + " GROUP BY fns_chave(json_extract(detalhes, '" + caminho + "'))"
                + " ORDER BY fns_chave(json_extract(detalhes, '" + caminho + "'))";
        try (PreparedStatement consulta = conexao.prepareStatement(sql)) {
            condicoes.aplicar(consulta);
            try (ResultSet resultado = consulta.executeQuery()) {
                while (resultado.next()) {
                    String valor = resultado.getString(1);
                    if (valor != null && !valor.isBlank()) {
                        opcoes.add(valor);
                    }
                }
            }
        }
        return List.copyOf(opcoes);
    }

    private static List<Acao> lerAcoes(Connection conexao, Condicoes condicoes) throws SQLException {
        List<Acao> acoes = new ArrayList<>();
        String filtroBase = condicoes.sql();
        String clausulaNaoNulo = "json_extract(detalhes, '$.acao') IS NOT NULL"
                + " AND length(trim(json_extract(detalhes, '$.acao'))) > 0";
        String where = filtroBase.isEmpty() ? " WHERE " + clausulaNaoNulo : filtroBase + " AND " + clausulaNaoNulo;
        String sql = """
                SELECT coalesce(min(json_extract(detalhes, '$.codigoAcao')), '') AS codigo,
                       min(json_extract(detalhes, '$.acao')) AS nome
                FROM repasse""" + where
                + " GROUP BY coalesce(json_extract(detalhes, '$.codigoAcao'), ''), fns_chave(json_extract(detalhes, '$.acao'))"
                + " ORDER BY fns_chave(json_extract(detalhes, '$.acao')), codigo";
        try (PreparedStatement consulta = conexao.prepareStatement(sql)) {
            condicoes.aplicar(consulta);
            try (ResultSet resultado = consulta.executeQuery()) {
                while (resultado.next()) {
                    String codigo = resultado.getString("codigo");
                    String nome = resultado.getString("nome");
                    if (nome != null && !nome.isBlank()) {
                        acoes.add(new Acao(codigo == null || codigo.isBlank() ? null : codigo, nome));
                    }
                }
            }
        }
        return List.copyOf(acoes);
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
        correspondencias(termos, parametros, "fns_chave(json_extract(detalhes, '$.componente'))", chaves(filtro.componentes()));
        correspondencias(termos, parametros, "fns_chave(json_extract(detalhes, '$.esferaAdministrativa'))", chaves(filtro.esferas()));
        correspondenciasAcoes(termos, parametros, filtro.acoes());
        correspondencias(termos, parametros, "json_extract(detalhes, '$.cnpjOuCpfEntidade')", somenteDigitos(filtro.documentos()));
        correspondencias(termos, parametros, "json_extract(detalhes, '$.processo')", somenteDigitos(filtro.processos()));
        correspondencias(termos, parametros, "json_extract(detalhes, '$.proposta')", somenteDigitos(filtro.propostas()));
        correspondencias(termos, parametros, "json_extract(detalhes, '$.portaria')", textosLimpos(filtro.portarias()));
        correspondencias(termos, parametros, "json_extract(detalhes, '$.numeroOrdemBancaria')",
                textosLimpos(filtro.ordensBancarias()).stream().map(v -> v.toUpperCase(Locale.ROOT)).distinct().toList());
        if (filtro.entidade() != null) {
            String chaveEntidade = chave(filtro.entidade());
            if (chaveEntidade != null) {
                termos.add("instr(coalesce(fns_chave(json_extract(detalhes, '$.entidade')), ''), ?) > 0");
                parametros.add(chaveEntidade);
            }
        }
        if (filtro.dataObDe() != null) {
            termos.add("json_extract(detalhes, '$.dataOrdemBancaria') >= ?");
            parametros.add(filtro.dataObDe().toString());
        }
        if (filtro.dataObAte() != null) {
            termos.add("json_extract(detalhes, '$.dataOrdemBancaria') <= ?");
            parametros.add(filtro.dataObAte().toString());
        }
        if (filtro.busca() != null) {
            String termoOriginal = filtro.busca();
            String termoMinusculo = termoOriginal.toLowerCase(Locale.ROOT);
            String termoChave = chave(termoOriginal);
            if (termoChave != null) {
                termos.add("(instr(lower(detalhes), ?) > 0 OR instr(detalhes, ?) > 0 OR instr(municipio_chave, ?) > 0 OR instr(bloco_chave, ?) > 0 OR instr(tipo_chave, ?) > 0)");
                parametros.add(termoMinusculo);
                parametros.add(termoOriginal);
                parametros.add(termoChave);
                parametros.add(termoChave);
                parametros.add(termoChave);
            } else {
                termos.add("(instr(lower(detalhes), ?) > 0 OR instr(detalhes, ?) > 0)");
                parametros.add(termoMinusculo);
                parametros.add(termoOriginal);
            }
        }
        return new Condicoes(termos.isEmpty() ? "" : " WHERE " + String.join(" AND ", termos), parametros);
    }

    public static void validarOrdenacao(String ordenarPor, String direcao) {
        ordenacao(ordenarPor, direcao);
    }

    private static String ordenacao(String ordenarPor, String direcao) {
        String campo = ordenarPor == null ? "periodo" : ordenarPor.strip().toLowerCase(Locale.ROOT);
        String dir;
        if (direcao == null) {
            dir = switch (campo) {
                case "municipio", "bloco", "modalidade" -> "ASC";
                default -> "DESC";
            };
        } else {
            dir = switch (direcao.strip().toLowerCase(Locale.ROOT)) {
                case "asc" -> "ASC";
                case "desc" -> "DESC";
                default -> throw new IllegalArgumentException("Direção de ordenação inválida. Use asc ou desc.");
            };
        }
        return switch (campo) {
            case "periodo" -> "ano " + dir + ", mes " + dir + ", tipo_consulta ASC, id ASC";
            case "liquido" -> "liquido_centavos " + dir + ", id ASC";
            case "bruto" -> "coalesce(bruto_centavos, -1) " + dir + ", id ASC";
            case "municipio" -> "municipio_chave " + dir + ", ano DESC, mes DESC, id ASC";
            case "bloco" -> "bloco_chave " + dir + ", ano DESC, mes DESC, id ASC";
            case "modalidade" -> "tipo_consulta " + dir + ", ano DESC, mes DESC, id ASC";
            default -> throw new IllegalArgumentException(
                    "Campo de ordenação inválido. Use periodo, liquido, bruto, municipio, bloco ou modalidade.");
        };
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

    private static List<String> somenteDigitos(List<String> valores) {
        return valores.stream()
                .map(v -> v == null ? "" : NAO_DIGITOS.matcher(v).replaceAll(""))
                .filter(v -> !v.isEmpty())
                .distinct()
                .toList();
    }

    private static List<String> textosLimpos(List<String> valores) {
        return valores.stream()
                .map(v -> v == null ? "" : v.strip())
                .filter(v -> !v.isEmpty())
                .distinct()
                .toList();
    }

    private static void correspondenciasAcoes(List<String> termos, List<Object> parametros, List<String> acoes) {
        List<String> limpas = textosLimpos(acoes);
        if (limpas.isEmpty()) {
            return;
        }
        List<String> subtermos = new ArrayList<>();
        for (String acao : limpas) {
            if (acao.matches("[0-9]+")) {
                subtermos.add("json_extract(detalhes, '$.codigoAcao') = ?");
                parametros.add(acao);
            } else {
                String chaveAcao = chave(acao);
                if (chaveAcao != null) {
                    subtermos.add("fns_chave(json_extract(detalhes, '$.acao')) = ?");
                    parametros.add(chaveAcao);
                }
            }
        }
        if (!subtermos.isEmpty()) {
            termos.add("(" + String.join(" OR ", subtermos) + ")");
        }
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

    public record LinhaRepasse(long id, int ano, int mes, int tipoConsulta, Repasse repasse) {}

    public record Resumo(int ano, int mes, int tipoConsulta, String bloco, String tipoRepasse, long quantidade,
                         Long brutoCentavos, Long descontoCentavos, long liquidoCentavos) {}

    public record ResumoMunicipio(String codigoMunicipio, String municipio, long quantidade,
                                  Long brutoCentavos, Long descontoCentavos, long liquidoCentavos) {}

    public record Totais(long quantidade, Long brutoCentavos, Long descontoCentavos, long liquidoCentavos) {}

    public record Cobertura(int ano, int mes, int tipoConsulta, String fonte, long quantidade, String atualizadaEm) {}

    public record ResumoFonteMensal(int tipoConsulta, String nome, String de, String ate, long competencias,
                                    long quantidadeRepasses, String ultimaAtualizacao) {}

    public record FnsMensalInventario(long competencias, long quantidadeRepasses,
                                      List<ResumoFonteMensal> modalidades) {}

    public record FonteAnualResumo(long fonteId, String nomeFonte, int anoReferencia, String nomeArquivo,
                                   String sha256, String importadaEm, long quantidadeAlagoas) {}

    public record FonteCguResumo(long fonteId, String periodoReferencia, String nomeArquivo, String urlFonte,
                                 String sha256, String importadaEm, long quantidadeAlagoasFns) {}

    public record CguInventario(String aviso, List<FonteCguResumo> periodos) {}

    public record InventarioFontes(FnsMensalInventario fnsMensal, List<FonteAnualResumo> fnsAnual,
                                   CguInventario cguMensal) {}

    public record Acao(String codigo, String nome) {}

    public record Opcoes(List<Municipio> municipios, List<String> blocos, List<String> tiposRepasse,
                         List<String> componentes, List<Acao> acoes, List<String> esferas) {}

    public record Municipio(String codigo, String nome) {}
}
