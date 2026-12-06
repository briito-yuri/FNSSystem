package br.gov.fnsrepasses;

import br.gov.fnsrepasses.banco.SqliteRepositorio;
import br.gov.fnsrepasses.modelo.Particao;
import br.gov.fnsrepasses.modelo.Repasse;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Path;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.YearMonth;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.stream.Collectors;
import java.util.stream.StreamSupport;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.fail;

class BackendIntegracaoTest {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final Clock RELOGIO = Clock.fixed(Instant.parse("2020-02-14T12:00:00Z"), Atualizador.FUSO);
    private static final YearMonth JANEIRO = YearMonth.of(2020, 1);
    private static final YearMonth FEVEREIRO = YearMonth.of(2020, 2);

    @TempDir
    Path diretorio;

    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    private Path banco;
    private SqliteRepositorio repositorio;

    @BeforeEach
    void prepararBanco() throws Exception {
        banco = diretorio.resolve("base de integração.sqlite");
        repositorio = new SqliteRepositorio(banco);
        repositorio.inicializar();
    }

    @Test
    void atualizaPelaApiEConsultaMunicipioFundoEstadualEBlocos() throws Exception {
        var municipal = new Repasse("2700102", "Água Branca", "Manutenção", "Municipal",
                10_010L, 10L, 10_000, Map.of("ordemBancaria", "1234"));
        var outroMunicipal = new Repasse("2700102", "Água Branca", "Manutenção", "Municipal",
                11_005L, 5L, 11_000, Map.of("ordemBancaria", "1235"));
        var estadual = new Repasse("AL", "Fundo Estadual de Saúde de Alagoas", "Estruturação", "Estadual",
                30_010L, 5L, 30_005, Map.of());
        try (var atualizador = new Atualizador(meses -> (mes, tipo) -> particao(mes, tipo, municipal, outroMunicipal, estadual),
                repositorio, banco, RELOGIO);
             var servidor = new ServidorLocal(0, repositorio, atualizador)) {
            int porta = servidor.iniciar();

            var interfaceLocal = enviar(porta, "/", false);
            assertEquals(200, interfaceLocal.statusCode());
            assertTrue(interfaceLocal.headers().firstValue("Content-Type").orElse("").startsWith("text/html"));
            assertTrue(interfaceLocal.body().contains("Atualizar dados do FNS"));
            assertTrue(interfaceLocal.body().contains("Imprimir relatório"));
            assertTrue(interfaceLocal.body().contains("card-count"));
            assertTrue(interfaceLocal.body().contains("card-net"));
            assertTrue(interfaceLocal.body().contains("Mostrar todos do recorte"));
            assertTrue(interfaceLocal.body().contains("Ver lançamentos"));

            JsonNode opcoes = consultar(porta, "/api/opcoes");
            assertEquals(102, opcoes.path("municipios").size());
            assertEquals("AL", opcoes.path("fundoEstadual").path("codigo").asText());

            assertEquals(400, enviar(porta, "/api/atualizacoes?de=2020-02&ate=2020-01", true).statusCode());
            var aceite = enviar(porta, "/api/atualizacoes?de=2020-01&ate=2020-01&tipoConsulta=2", true);
            assertEquals(202, aceite.statusCode());
            assertEquals("/api/atualizacoes", aceite.headers().firstValue("Location").orElseThrow());
            assertEquals(3, aguardarAtualizacao(porta, "CONCLUIDA").path("registrosGravados").asInt());

            JsonNode pagina = consultar(porta,
                    "/api/repasses?ano=2020&mes=1&municipio=agua+branca&bloco=manutencao&tipoRepasse=municipal"
                            + "&limite=1&deslocamento=1");
            assertEquals(2, pagina.path("total").asInt());
            assertEquals(1, pagina.path("itens").size());
            JsonNode repasse = pagina.path("itens").get(0).path("repasse");
            assertEquals("Água Branca", repasse.path("municipio").asText());
            assertEquals("1235", repasse.path("detalhes").path("ordemBancaria").asText());

            JsonNode fundo = consultar(porta, "/api/repasses?municipio=AL").path("itens").get(0).path("repasse");
            assertEquals("Fundo Estadual de Saúde de Alagoas", fundo.path("municipio").asText());

            JsonNode resumo = consultar(porta, "/api/resumo?ano=2020&mes=1");
            assertEquals(2, resumo.size());
            assertEquals("Estruturação", resumo.get(0).path("bloco").asText());
            assertEquals(30_005, resumo.get(0).path("liquidoCentavos").asInt());
            assertEquals("Manutenção", resumo.get(1).path("bloco").asText());
            assertEquals(21_000, resumo.get(1).path("liquidoCentavos").asInt());
        }
    }

    @Test
    void preservaOMesQueFalhouEReexecutaSemDuplicar() throws Exception {
        repositorio.substituir(List.of(particao(FEVEREIRO, repasse(100))));
        var falhar = new AtomicBoolean(true);
        var consultando = new CountDownLatch(1);
        var liberar = new CountDownLatch(1);
        try (var atualizador = new Atualizador(meses -> (mes, tipo) -> {
            if (mes.equals(JANEIRO)) {
                consultando.countDown();
                if (!liberar.await(10, TimeUnit.SECONDS)) {
                    throw new IOException("A fonte simulada permaneceu bloqueada");
                }
                return particao(mes, tipo, repasse(300));
            }
            if (falhar.get()) {
                throw new IOException("Fonte temporariamente indisponível");
            }
            return particao(mes, tipo, repasse(500));
        }, repositorio, banco, RELOGIO);
             var servidor = new ServidorLocal(0, repositorio, atualizador)) {
            int porta = servidor.iniciar();
            String rota = "/api/atualizacoes?de=2020-01&ate=2020-02&tipoConsulta=2";
            assertEquals(202, enviar(porta, rota, true).statusCode());
            assertTrue(consultando.await(5, TimeUnit.SECONDS));
            assertEquals(409, enviar(porta, rota, true).statusCode());
            liberar.countDown();

            JsonNode falha = aguardarAtualizacao(porta, "FALHOU");
            assertEquals(1, falha.path("periodosConsultados").asInt());
            assertEquals("2020-02", falha.path("periodoEmConsulta").asText());
            assertEquals(100, consultar(porta, "/api/resumo?mes=2").get(0).path("liquidoCentavos").asInt());
            assertEquals(300, consultar(porta, "/api/resumo?mes=1").get(0).path("liquidoCentavos").asInt());

            falhar.set(false);
            for (int tentativa = 0; tentativa < 2; tentativa++) {
                assertEquals(202, enviar(porta, rota, true).statusCode());
                aguardarAtualizacao(porta, "CONCLUIDA");
            }
            assertEquals(2, consultar(porta, "/api/repasses").path("total").asInt());
            assertEquals(500, consultar(porta, "/api/resumo?mes=2").get(0).path("liquidoCentavos").asInt());
        }
    }

    @Test
    void agendaCargaInicialERegistraMesesSemPagamento() throws Exception {
        try (var atualizador = new Atualizador(meses -> BackendIntegracaoTest::particao, repositorio, banco, RELOGIO);
             var servidor = new ServidorLocal(0, repositorio, atualizador)) {
            int porta = servidor.iniciar();
            atualizador.agendar(Duration.ofDays(1));
            JsonNode resultado = aguardarAtualizacao(porta, "CONCLUIDA");
            assertEquals("AUTOMATICA", resultado.path("origem").asText());
            assertEquals(4, resultado.path("periodosConsultados").asInt());
            assertEquals(0, resultado.path("registrosGravados").asInt());

            JsonNode cobertura = consultar(porta, "/api/cobertura");
            assertEquals(4, cobertura.size());
            assertEquals(Set.of("1/2", "1/3", "2/2", "2/3"), periodosCobertos(cobertura));
            cobertura.forEach(periodo -> assertEquals(0, periodo.path("quantidade").asInt()));
        }
    }

    @Test
    void distingueCompetenciasAusentesDeCompetenciasGravadasSemPagamentos() throws Exception {
        repositorio.substituir(List.of(particao(JANEIRO), particao(FEVEREIRO, 3, repasse(500)),
                particao(YearMonth.of(2019, 12), repasse(100))));
        try (var atualizador = new Atualizador(meses -> BackendIntegracaoTest::particao, repositorio, banco, RELOGIO);
             var servidor = new ServidorLocal(0, repositorio, atualizador)) {
            int porta = servidor.iniciar();
            String rota = "/api/cobertura/recorte?de=2020&ate=2020&municipio=AL&bloco=estrutura&tipoRepasse=estadual";
            JsonNode recorte = consultar(porta, rota);
            assertEquals("2020-01", recorte.path("de").asText());
            assertEquals("2020-02", recorte.path("ate").asText());
            assertEquals(Set.of("1/2", "2/3"), periodosCobertos(recorte.path("cobertos")));
            assertEquals(0, recorte.path("cobertos").get(0).path("quantidade").asInt(-1));
            assertEquals(1, recorte.path("cobertos").get(1).path("quantidade").asInt());
            assertEquals("Fonte de teste", recorte.path("cobertos").get(0).path("fonte").asText());
            assertEquals(Set.of("1/3", "2/2"), periodosCobertos(recorte.path("faltantes")));

            JsonNode outraModalidade = consultar(porta, rota + "&tipoConsulta=3");
            assertEquals(Set.of("2/3"), periodosCobertos(outraModalidade.path("cobertos")));
            assertEquals(Set.of("1/3"), periodosCobertos(outraModalidade.path("faltantes")));

            JsonNode historico = consultar(porta, "/api/cobertura");
            assertTrue(historico.isArray());
            assertEquals(Set.of("12/2", "1/2", "2/3"), periodosCobertos(historico));
        }
    }

    @Test
    void defineLimitesDaCoberturaComFiltrosDeAnoMesEOuDatasOmitidas() throws Exception {
        repositorio.substituir(List.of(particao(YearMonth.of(2019, 12)), particao(FEVEREIRO, 3)));
        try (var atualizador = new Atualizador(meses -> BackendIntegracaoTest::particao, repositorio, banco, RELOGIO);
             var servidor = new ServidorLocal(0, repositorio, atualizador)) {
            int porta = servidor.iniciar();
            String rota = "/api/cobertura/recorte";

            JsonNode historicoFaf = consultar(porta, rota + "?tipoConsulta=2");
            assertEquals("2019-12", historicoFaf.path("de").asText());
            assertEquals("2020-02", historicoFaf.path("ate").asText());
            assertEquals(Set.of("1/2", "2/2"), periodosCobertos(historicoFaf.path("faltantes")));

            JsonNode historicoOutros = consultar(porta, rota + "?tipoConsulta=3");
            assertEquals("2020-02", historicoOutros.path("de").asText());
            assertTrue(historicoOutros.path("faltantes").isEmpty());

            JsonNode anoMes = consultar(porta, rota + "?ano=2019&mes=12");
            assertEquals("2019-12", anoMes.path("de").asText());
            assertEquals("2019-12", anoMes.path("ate").asText());
            assertEquals(Set.of("12/2"), periodosCobertos(anoMes.path("cobertos")));
            assertEquals(Set.of("12/3"), periodosCobertos(anoMes.path("faltantes")));

            JsonNode antesDoHistorico = consultar(porta, rota + "?ate=2018-06");
            assertEquals("2018-06", antesDoHistorico.path("de").asText());
            assertEquals(Set.of("6/2", "6/3"), periodosCobertos(antesDoHistorico.path("faltantes")));

            assertEquals(400, enviar(porta, rota + "?de=2020-02&ate=2020-01", false).statusCode());
            assertEquals(400, enviar(porta, rota + "?mes=13", false).statusCode());
        }
    }

    @Test
    void reverteSubstituicaoQuandoOBancoRejeitaUmaNovaLinha() throws Exception {
        repositorio.substituir(List.of(particao(JANEIRO, repasse(100))));
        var invalido = new Repasse("2700102", "Água Branca", " ", "Municipal",
                200L, 0L, 200, Map.of());

        assertThrows(SQLException.class,
                () -> repositorio.substituir(List.of(particao(JANEIRO, repasse(400), invalido))));

        try (var atualizador = new Atualizador(meses -> BackendIntegracaoTest::particao, repositorio, banco, RELOGIO);
             var servidor = new ServidorLocal(0, repositorio, atualizador)) {
            int porta = servidor.iniciar();
            assertEquals(1, consultar(porta, "/api/repasses").path("total").asInt());
            assertEquals(100, consultar(porta, "/api/resumo?mes=1").get(0).path("liquidoCentavos").asInt());
            assertEquals(1, consultar(porta, "/api/cobertura").get(0).path("quantidade").asInt());
        }
    }

    @Test
    void migraRepassesLegadosParaFundoAFundoEAtualizaOutraModalidadeSemSobrescrever() throws Exception {
        Path bancoLegado = diretorio.resolve("base da versão 1.sqlite");
        criarBancoLegado(bancoLegado);
        var repositorioLegado = new SqliteRepositorio(bancoLegado);
        repositorioLegado.inicializar();
        repositorioLegado.inicializar();
        try (var atualizador = new Atualizador(meses -> (mes, tipo) -> particao(mes, tipo, repasse(200)),
                repositorioLegado, bancoLegado, RELOGIO);
             var servidor = new ServidorLocal(0, repositorioLegado, atualizador)) {
            int porta = servidor.iniciar();
            JsonNode legado = consultar(porta, "/api/repasses?ano=2020&mes=1&tipoConsulta=2");
            assertEquals(1, legado.path("total").asInt());
            JsonNode linha = legado.path("itens").get(0);
            assertEquals(2, linha.path("tipoConsulta").asInt());
            assertEquals(100, linha.path("repasse").path("liquidoCentavos").asInt());
            assertEquals("42", linha.path("repasse").path("detalhes").path("numeroOrdemBancaria").asText());
            JsonNode coberturaAnterior = consultar(porta, "/api/cobertura");
            assertEquals(Set.of("1/2"), periodosCobertos(coberturaAnterior));
            assertEquals("2026-12-05T12:00:00Z", coberturaAnterior.get(0).path("atualizadaEm").asText());

            String rota = "/api/atualizacoes?de=2020-01&ate=2020-01&tipoConsulta=3";
            assertEquals(202, enviar(porta, rota, true).statusCode());
            aguardarAtualizacao(porta, "CONCLUIDA");

            assertEquals(Set.of("1/2", "1/3"), periodosCobertos(consultar(porta, "/api/cobertura")));
            assertEquals(100, consultar(porta, "/api/totais?tipoConsulta=2").path("liquidoCentavos").asInt());
            assertEquals(200, consultar(porta, "/api/totais?tipoConsulta=3").path("liquidoCentavos").asInt());
        }
    }

    @Test
    void combinaModalidadesBlocosETiposDeRepasseNasConsultasETotais() throws Exception {
        var estadual = new Repasse("AL", "Fundo Estadual de Saúde de Alagoas", "Estruturação", "Estadual",
                235L, 5L, 230, Map.of());
        var judicial = new Repasse("2700102", "Água Branca", "Sem bloco informado pelo FNS", "Ação Judicial",
                400L, 0L, 400, Map.of());
        var estruturaMunicipal = new Repasse("2700102", "Água Branca", "Estruturação", "Municipal",
                505L, 5L, 500, Map.of());
        try (var atualizador = new Atualizador(meses -> (mes, tipo) -> tipo == 2
                ? particao(mes, tipo, repasse(120), estadual)
                : particao(mes, tipo, repasse(310), judicial, estruturaMunicipal), repositorio, banco, RELOGIO);
             var servidor = new ServidorLocal(0, repositorio, atualizador)) {
            int porta = servidor.iniciar();
            String rota = "/api/atualizacoes?de=2020-01&ate=2020-01";
            assertEquals(202, enviar(porta, rota, true).statusCode());
            aguardarAtualizacao(porta, "CONCLUIDA");

            String filtro = "?ano=2020&mes=1&tipoConsulta=2&tipoConsulta=3"
                    + "&bloco=manutencao&bloco=estruturacao"
                    + "&tipoRepasse=municipal&tipoRepasse=acao+judicial";
            JsonNode pagina = consultar(porta, "/api/repasses" + filtro);
            assertEquals(3, pagina.path("total").asInt());
            assertEquals(Set.of(2, 3), StreamSupport.stream(pagina.path("itens").spliterator(), false)
                    .map(linha -> linha.path("tipoConsulta").asInt())
                    .collect(Collectors.toSet()));
            JsonNode resumo = consultar(porta, "/api/resumo" + filtro);
            assertEquals(3, resumo.size());
            JsonNode totais = consultar(porta, "/api/totais" + filtro);
            assertEquals(3, totais.path("quantidade").asInt());
            assertEquals(935, totais.path("brutoCentavos").asInt());
            assertEquals(5, totais.path("descontoCentavos").asInt());
            assertEquals(930, totais.path("liquidoCentavos").asInt());

            JsonNode opcoes = consultar(porta, "/api/opcoes").path("tiposConsulta");
            assertEquals(2, opcoes.size());
            assertEquals(Set.of("Fundo a Fundo", "Outros Pagamentos"), StreamSupport.stream(opcoes.spliterator(), false)
                    .map(opcao -> opcao.path("nome").asText())
                    .collect(Collectors.toSet()));
        }
    }

    @Test
    void consultaAnosInteirosEIntervalosMensaisAntesDe2020() throws Exception {
        repositorio.substituir(List.of(particao(YearMonth.of(2003, 12), repasse(500)),
                particao(YearMonth.of(2005, 1), repasse(200))));
        try (var atualizador = new Atualizador(meses -> (mes, tipo) -> particao(mes, tipo, repasse(mes.getMonthValue())),
                repositorio, banco, RELOGIO);
             var servidor = new ServidorLocal(0, repositorio, atualizador)) {
            int porta = servidor.iniciar();
            String rota = "/api/atualizacoes?de=2004&ate=2004&tipoConsulta=2";
            assertEquals(202, enviar(porta, rota, true).statusCode());
            assertEquals(12, aguardarAtualizacao(porta, "CONCLUIDA").path("periodosConsultados").asInt());

            JsonNode anoCompleto = consultar(porta, "/api/totais?de=2004&ate=2004&tipoConsulta=2");
            assertEquals(12, anoCompleto.path("quantidade").asInt());
            assertEquals(78, anoCompleto.path("liquidoCentavos").asInt());
            assertEquals(12, consultar(porta, "/api/repasses?ano=2004").path("total").asInt());
            JsonNode meses = consultar(porta, "/api/resumo?de=2004-11&ate=2005-01&tipoConsulta=2");
            assertEquals(3, meses.size());
            assertEquals(2005, meses.get(0).path("ano").asInt());
            assertEquals(1, meses.get(0).path("mes").asInt());
            assertEquals(11, meses.get(2).path("mes").asInt());
            assertEquals(223, consultar(porta, "/api/totais?de=2004-11&ate=2005-01")
                    .path("liquidoCentavos").asInt());
            assertEquals(12, consultar(porta, "/api/totais?de=2004-11&ate=2005-01&ano=2004&mes=12")
                    .path("liquidoCentavos").asInt());
        }
    }

    @Test
    void preservaClassificacaoDeCadaEpocaEContextualizaOpcoes() throws Exception {
        String historico = "MÉDIA E ALTA COMPLEXIDADE AMBULATORIAL E HOSPITALAR";
        String atual = "Estruturação da Rede de Serviços Públicos de Saúde";
        var antigo = new Repasse("2700102", "Água Branca", historico, "OUTROS",
                300L, 0L, 300, Map.of("codigoBloco", "2"));
        var recente = new Repasse("2700102", "Água Branca", atual, "MUNICIPAL",
                500L, 0L, 500, Map.of("codigoBloco", "11"));
        repositorio.substituir(List.of(particao(YearMonth.of(2004, 1), 3, antigo),
                particao(YearMonth.of(2026, 12), 2, recente)));
        Clock dezembro2026 = Clock.fixed(Instant.parse("2026-12-05T12:00:00Z"), Atualizador.FUSO);
        try (var atualizador = new Atualizador(meses -> BackendIntegracaoTest::particao, repositorio, banco, dezembro2026);
             var servidor = new ServidorLocal(0, repositorio, atualizador)) {
            int porta = servidor.iniciar();
            var opcoesHistoricas = consultar(porta, "/api/opcoes?de=2004&ate=2004&tipoConsulta=3");
            assertEquals(1, opcoesHistoricas.path("blocos").size());
            assertEquals(historico, opcoesHistoricas.path("blocos").get(0).asText());
            assertEquals("OUTROS", opcoesHistoricas.path("tiposRepasse").get(0).asText());
            assertEquals(102, opcoesHistoricas.path("municipios").size());

            var opcoesAtuais = consultar(porta, "/api/opcoes?ano=2026&tipoConsulta=2");
            assertEquals(1, opcoesAtuais.path("blocos").size());
            assertEquals(atual, opcoesAtuais.path("blocos").get(0).asText());
            assertEquals("MUNICIPAL", opcoesAtuais.path("tiposRepasse").get(0).asText());
            assertEquals(2, consultar(porta, "/api/opcoes").path("blocos").size());
            assertEquals(0, consultar(porta, "/api/opcoes?ano=2025").path("blocos").size());

            String filtroHistorico = "?bloco=media+e+alta+complexidade+ambulatorial+e+hospitalar";
            var linhaHistorica = consultar(porta, "/api/repasses" + filtroHistorico).path("itens").get(0);
            assertEquals(2004, linhaHistorica.path("ano").asInt());
            assertEquals("2", linhaHistorica.path("repasse").path("detalhes").path("codigoBloco").asText());
        }
    }

    @Test
    void navegaDeCadaGrupoDoResumoParaOsLancamentosComOsMesmosFiltros() throws Exception {
        var municipalManutencao = new Repasse("2700102", "Água Branca", "Manutenção", "Municipal",
                120L, 20L, 100, Map.of("numeroOrdemBancaria", "OB-1"));
        var municipalSemBloco = new Repasse("2700102", "Água Branca", "Sem bloco informado pelo FNS", "OUTROS",
                300L, 0L, 300, Map.of("numeroOrdemBancaria", "OB-2"));
        var estadualEstrutura = new Repasse("AL", "Fundo Estadual de Saúde de Alagoas", "Estruturação", "Estadual",
                550L, 50L, 500, Map.of("numeroOrdemBancaria", "OB-3"));
        var estadualManutencao = new Repasse("AL", "Fundo Estadual de Saúde de Alagoas", "Manutenção", "Estadual",
                700L, 0L, 700, Map.of("numeroOrdemBancaria", "OB-4"));
        repositorio.substituir(List.of(
                particao(JANEIRO, 2, municipalManutencao, estadualEstrutura),
                particao(JANEIRO, 3, municipalSemBloco),
                particao(FEVEREIRO, 2, estadualManutencao)
        ));
        try (var atualizador = new Atualizador(meses -> BackendIntegracaoTest::particao, repositorio, banco, RELOGIO);
             var servidor = new ServidorLocal(0, repositorio, atualizador)) {
            int porta = servidor.iniciar();

            for (String municipio : List.of("", "AL", "2700102")) {
                String sufixoMunicipio = municipio.isEmpty() ? "" : "&municipio=" + municipio;
                String recorteBase = "?de=2020-01&ate=2020-02&tipoConsulta=2&tipoConsulta=3" + sufixoMunicipio;
                JsonNode totais = consultar(porta, "/api/totais" + recorteBase);
                JsonNode resumo = consultar(porta, "/api/resumo" + recorteBase);
                JsonNode paginaBase = consultar(porta, "/api/repasses" + recorteBase);
                assertEquals(totais.path("quantidade").asLong(), paginaBase.path("total").asLong());

                long somaGrupos = 0;
                for (JsonNode grupo : resumo) {
                    String mes = String.format("%04d-%02d", grupo.path("ano").asInt(), grupo.path("mes").asInt());
                    String blocoCodificado = java.net.URLEncoder.encode(grupo.path("bloco").asText(),
                            java.nio.charset.StandardCharsets.UTF_8);
                    String tipoCodificado = java.net.URLEncoder.encode(grupo.path("tipoRepasse").asText(),
                            java.nio.charset.StandardCharsets.UTF_8);
                    String filtroGrupo = "?de=" + mes + "&ate=" + mes
                            + sufixoMunicipio
                            + "&tipoConsulta=" + grupo.path("tipoConsulta").asInt()
                            + "&bloco=" + blocoCodificado
                            + "&tipoRepasse=" + tipoCodificado;

                    JsonNode paginaGrupo = consultar(porta, "/api/repasses" + filtroGrupo);
                    assertEquals(grupo.path("quantidade").asLong(), paginaGrupo.path("total").asLong());
                    long liquidoGrupo = StreamSupport.stream(paginaGrupo.path("itens").spliterator(), false)
                            .mapToLong(item -> item.path("repasse").path("liquidoCentavos").asLong())
                            .sum();
                    assertEquals(grupo.path("liquidoCentavos").asLong(), liquidoGrupo);
                    if ("AL".equals(municipio)) {
                        paginaGrupo.path("itens").forEach(item ->
                                assertEquals("AL", item.path("repasse").path("codigoMunicipio").asText()));
                    } else if ("2700102".equals(municipio)) {
                        paginaGrupo.path("itens").forEach(item ->
                                assertEquals("2700102", item.path("repasse").path("codigoMunicipio").asText()));
                    }
                    somaGrupos += paginaGrupo.path("total").asLong();
                }
                assertEquals(totais.path("quantidade").asLong(), somaGrupos);
            }
        }
    }

    @Test
    void consultaPorIdBuscaOrdenacaoResumoPorMunicipioExportaCsvComparaEListaFontes() throws Exception {
        var aguaBranca = new Repasse("2700102", "Água Branca", "Manutenção", "Municipal",
                120_00L, 20_00L, 100_00L, Map.of("entidade", "FMS Água Branca", "numeroOrdemBancaria", "805483"));
        var maceioFormula = new Repasse("2704302", "Maceió", "Estruturação", "Municipal",
                300_00L, 0L, 300_00L, Map.of("entidade", "=SOMA(A1:A2), Unidade", "numeroOrdemBancaria", "900100"));
        var estadual = new Repasse("AL", "Fundo Estadual de Saúde de Alagoas", "Manutenção", "Estadual",
                550_00L, 50_00L, 500_00L, Map.of("entidade", "FES Alagoas", "numeroOrdemBancaria", "700200"));
        repositorio.substituir(List.of(
                particao(JANEIRO, 2, aguaBranca, estadual),
                particao(FEVEREIRO, 2, maceioFormula)
        ));
        try (var atualizador = new Atualizador(meses -> BackendIntegracaoTest::particao, repositorio, banco, RELOGIO);
             var servidor = new ServidorLocal(0, repositorio, atualizador)) {
            int porta = servidor.iniciar();

            // Ordenação por valor líquido crescente e busca por ID
            JsonNode ordenado = consultar(porta, "/api/repasses?ordenarPor=liquido&direcao=asc");
            assertEquals(3, ordenado.path("total").asInt());
            long primeiroId = ordenado.path("itens").get(0).path("id").asLong();
            assertTrue(primeiroId > 0);
            assertEquals(100_00L, ordenado.path("itens").get(0).path("repasse").path("liquidoCentavos").asLong());
            assertEquals(500_00L, ordenado.path("itens").get(2).path("repasse").path("liquidoCentavos").asLong());

            JsonNode porId = consultar(porta, "/api/repasses/" + primeiroId);
            assertEquals(primeiroId, porId.path("id").asLong());
            assertEquals("805483", porId.path("repasse").path("detalhes").path("numeroOrdemBancaria").asText());
            assertEquals(404, enviar(porta, "/api/repasses/999999", false).statusCode());
            assertEquals(400, enviar(porta, "/api/repasses/abc", false).statusCode());
            assertEquals(400, enviar(porta, "/api/repasses?ordenarPor=invalido", false).statusCode());

            // Busca textual coerente entre /api/repasses e /api/totais
            JsonNode busca = consultar(porta, "/api/repasses?busca=805483");
            assertEquals(1, busca.path("total").asInt());
            assertEquals(100_00L, consultar(porta, "/api/totais?busca=805483").path("liquidoCentavos").asLong());

            // Resumo por município ordenado por líquido decrescente
            JsonNode municipios = consultar(porta, "/api/resumo/municipios");
            assertEquals(3, municipios.size());
            assertEquals("AL", municipios.get(0).path("codigoMunicipio").asText());
            assertEquals(500_00L, municipios.get(0).path("liquidoCentavos").asLong());
            assertEquals("2704302", municipios.get(1).path("codigoMunicipio").asText());
            assertEquals("2700102", municipios.get(2).path("codigoMunicipio").asText());

            // Exportação CSV com BOM UTF-8, valores e neutralização de fórmula
            var csvResposta = enviar(porta, "/api/repasses/exportar.csv?ordenarPor=liquido&direcao=asc", false);
            assertEquals(200, csvResposta.statusCode());
            assertTrue(csvResposta.headers().firstValue("Content-Type").orElse("").startsWith("text/csv"));
            assertTrue(csvResposta.headers().firstValue("Content-Disposition").orElse("").contains("fns-repasses.csv"));
            String csv = csvResposta.body();
            assertTrue(csv.startsWith("\uFEFFid,ano,mes,tipo_consulta,modalidade,"));
            assertTrue(csv.contains("100.00"));
            assertTrue(csv.contains("\"'=SOMA(A1:A2), Unidade\""));

            // Comparação entre períodos (jan/2020 vs fev/2020)
            JsonNode compPeriodos = consultar(porta, "/api/comparacao?deA=2020-01&ateA=2020-01&deB=2020-02&ateB=2020-02&tipoConsulta=2");
            assertEquals(600_00L, compPeriodos.path("ladoA").path("totais").path("liquidoCentavos").asLong());
            assertEquals(300_00L, compPeriodos.path("ladoB").path("totais").path("liquidoCentavos").asLong());
            assertEquals(-300_00L, compPeriodos.path("diferenca").path("liquidoCentavos").asLong());
            assertEquals(-50.0, compPeriodos.path("diferenca").path("variacaoPercentualLiquido").asDouble(), 0.001);

            // Comparação entre municípios no mesmo período (Água Branca vs Fundo Estadual)
            JsonNode compMun = consultar(porta, "/api/comparacao?de=2020-01&ate=2020-01&municipioA=2700102&municipioB=AL");
            assertEquals(100_00L, compMun.path("ladoA").path("totais").path("liquidoCentavos").asLong());
            assertEquals(500_00L, compMun.path("ladoB").path("totais").path("liquidoCentavos").asLong());
            assertEquals(400.0, compMun.path("diferenca").path("variacaoPercentualLiquido").asDouble(), 0.001);
            assertEquals(400, enviar(porta, "/api/comparacao?de=2020-01", false).statusCode());

            // Inventário de fontes
            JsonNode fontes = consultar(porta, "/api/fontes");
            assertEquals(2, fontes.path("fnsMensal").path("competencias").asInt());
            assertEquals(3, fontes.path("fnsMensal").path("quantidadeRepasses").asInt());
            assertEquals("2020-01", fontes.path("fnsMensal").path("modalidades").get(0).path("de").asText());
            assertEquals("2020-02", fontes.path("fnsMensal").path("modalidades").get(0).path("ate").asText());
            assertTrue(fontes.path("cguMensal").path("aviso").asText().contains("Cobertura parcial"));
        }
    }

    @Test
    void permiteCorsApenasParaOrigensLocaisConfiguradasERejeitaOrigensExternas() throws Exception {
        try (var atualizador = new Atualizador(meses -> BackendIntegracaoTest::particao, repositorio, banco, RELOGIO)) {
            assertThrows(IllegalArgumentException.class,
                    () -> new ServidorLocal(0, repositorio, atualizador, Set.of("https://externo.example")));
            try (var servidor = new ServidorLocal(0, repositorio, atualizador, Set.of("http://localhost:5173"))) {
                int porta = servidor.iniciar();

                var preflight = http.send(HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + porta + "/api/saude"))
                        .method("OPTIONS", HttpRequest.BodyPublishers.noBody())
                        .header("Origin", "http://localhost:5173")
                        .build(), HttpResponse.BodyHandlers.ofString());
                assertEquals(204, preflight.statusCode());
                assertEquals("http://localhost:5173",
                        preflight.headers().firstValue("Access-Control-Allow-Origin").orElse(""));

                var getPermitido = http.send(HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + porta + "/api/saude"))
                        .GET()
                        .header("Origin", "http://localhost:5173")
                        .build(), HttpResponse.BodyHandlers.ofString());
                assertEquals(200, getPermitido.statusCode());
                assertEquals("http://localhost:5173",
                        getPermitido.headers().firstValue("Access-Control-Allow-Origin").orElse(""));

                var getExterno = http.send(HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + porta + "/api/saude"))
                        .GET()
                        .header("Origin", "https://externo.example")
                        .build(), HttpResponse.BodyHandlers.ofString());
                assertEquals(403, getExterno.statusCode());
            }
        }
    }

    @Test
    void filtraSeparadamentePorGrupoAcaoDocumentoEntidadeEsferaProcessoPropostaPortariaObEData() throws Exception {
        var r1 = new Repasse("2704104", "Lagoa da Canoa", "Manutenção das Ações e Serviços Públicos de Saúde", "MUNICIPAL",
                100_00L, 0L, 100_00L, Map.ofEntries(
                Map.entry("componente", "VIGILÂNCIA EM SAÚDE"),
                Map.entry("codigoAcao", "62113"),
                Map.entry("acao", "EXECUÇÃO AÇÕES VIGILÂNCIA SANITÁRIA"),
                Map.entry("cnpjOuCpfEntidade", "11502413000190"),
                Map.entry("entidade", "FUNDO MUNICIPAL DE SAÚDE DE LAGOA DA CANOA"),
                Map.entry("esferaAdministrativa", "MUNICIPAL"),
                Map.entry("processo", "25000097442202558"),
                Map.entry("proposta", "11659171000119002"),
                Map.entry("portaria", "6824"),
                Map.entry("numeroOrdemBancaria", "024107"),
                Map.entry("dataOrdemBancaria", "2026-01-07")
        ));
        var r2 = new Repasse("2704104", "Lagoa da Canoa", "Sem bloco informado pelo FNS", "OUTROS",
                250_00L, 0L, 250_00L, Map.ofEntries(
                Map.entry("componente", "FARMACIA POPULAR"),
                Map.entry("codigoAcao", "61859"),
                Map.entry("acao", "PROGRAMA FARMÁCIA POPULAR DO BRASIL"),
                Map.entry("cnpjOuCpfEntidade", "12345678901"),
                Map.entry("entidade", "FARMÁCIA CENTRAL LTDA"),
                Map.entry("esferaAdministrativa", "PRIVADA"),
                Map.entry("processo", "25000108308202590"),
                Map.entry("portaria", "3214/2009"),
                Map.entry("numeroOrdemBancaria", "B81049"),
                Map.entry("dataOrdemBancaria", "2026-01-20")
        ));
        repositorio.substituir(List.of(
                particao(YearMonth.of(2026, 1), 2, r1),
                particao(YearMonth.of(2026, 1), 3, r2)
        ));
        try (var atualizador = new Atualizador(meses -> BackendIntegracaoTest::particao, repositorio, banco, RELOGIO);
             var servidor = new ServidorLocal(0, repositorio, atualizador)) {
            int porta = servidor.iniciar();

            // /api/opcoes contextualizado com componentes, acoes e esferas
            JsonNode opcoes = consultar(porta, "/api/opcoes?ano=2026&mes=1");
            assertEquals(2, opcoes.path("componentes").size());
            assertEquals(2, opcoes.path("acoes").size());
            assertEquals(2, opcoes.path("esferas").size());
            JsonNode opcoesFaf = consultar(porta, "/api/opcoes?ano=2026&mes=1&tipoConsulta=2");
            assertEquals(1, opcoesFaf.path("componentes").size());
            assertEquals("VIGILÂNCIA EM SAÚDE", opcoesFaf.path("componentes").get(0).asText());
            assertEquals("62113", opcoesFaf.path("acoes").get(0).path("codigo").asText());

            // Grupo / Componente (insensível a acento) e alias grupo=
            assertEquals(1, consultar(porta, "/api/repasses?componente=vigilancia+em+saude").path("total").asInt());
            assertEquals(1, consultar(porta, "/api/repasses?grupo=farmacia+popular").path("total").asInt());
            assertEquals(2, consultar(porta, "/api/repasses?grupo=vigilancia+em+saude&grupo=farmacia+popular").path("total").asInt());

            // Ação por código numérico e por nome sem acento
            assertEquals(1, consultar(porta, "/api/repasses?acao=62113").path("total").asInt());
            assertEquals(1, consultar(porta, "/api/repasses?acao=programa+farmacia+popular+do+brasil").path("total").asInt());

            // CPF/CNPJ com pontuação (documento e alias cpfCnpj)
            assertEquals(1, consultar(porta, "/api/repasses?documento=11.502.413/0001-90").path("total").asInt());
            assertEquals(1, consultar(porta, "/api/repasses?cpfCnpj=123.456.789-01").path("total").asInt());

            // Entidade (parcial sem acento) e Esfera
            assertEquals(1, consultar(porta, "/api/repasses?entidade=lagoa+da+canoa").path("total").asInt());
            assertEquals(1, consultar(porta, "/api/repasses?esfera=privada").path("total").asInt());

            // Processo com pontuação, proposta, portaria (com barra) e ordem bancária (case-insensitive)
            assertEquals(1, consultar(porta, "/api/repasses?processo=25000.097442/2025-58").path("total").asInt());
            assertEquals(1, consultar(porta, "/api/repasses?proposta=11659.1710001/19002").path("total").asInt());
            assertEquals(1, consultar(porta, "/api/repasses?portaria=6824").path("total").asInt());
            assertEquals(1, consultar(porta, "/api/repasses?portaria=3214/2009").path("total").asInt());
            assertEquals(1, consultar(porta, "/api/repasses?ordemBancaria=b81049").path("total").asInt());

            // Faixa de data da Ordem Bancária + totais e resumo por município coerentes
            assertEquals(1, consultar(porta, "/api/repasses?dataObDe=2026-01-01&dataObAte=2026-01-10").path("total").asInt());
            assertEquals(250_00L, consultar(porta, "/api/totais?dataObDe=2026-01-15&dataObAte=2026-01-31")
                    .path("liquidoCentavos").asLong());
            assertEquals(100_00L, consultar(porta, "/api/resumo/municipios?documento=11502413000190&grupo=vigilancia+em+saude")
                    .get(0).path("liquidoCentavos").asLong());

            // Validações 400
            assertEquals(400, enviar(porta, "/api/repasses?documento=sem-digitos", false).statusCode());
            assertEquals(400, enviar(porta, "/api/repasses?processo=---", false).statusCode());
            assertEquals(400, enviar(porta, "/api/repasses?dataObDe=2026-01-20&dataObAte=2026-01-10", false).statusCode());
            assertEquals(400, enviar(porta, "/api/repasses?dataObDe=data-invalida", false).statusCode());
        }
    }

    private static Set<String> periodosCobertos(JsonNode cobertura) {
        return StreamSupport.stream(cobertura.spliterator(), false)
                .map(periodo -> periodo.path("mes").asInt() + "/" + periodo.path("tipoConsulta").asInt())
                .collect(Collectors.toSet());
    }

    private static void criarBancoLegado(Path arquivo) throws SQLException {
        try (var conexao = DriverManager.getConnection("jdbc:sqlite:" + arquivo.toUri().toASCIIString());
             var sql = conexao.createStatement()) {
            sql.execute("""
                    CREATE TABLE cobertura (
                        ano INTEGER NOT NULL, mes INTEGER NOT NULL, fonte TEXT NOT NULL,
                        quantidade INTEGER NOT NULL, atualizada_em TEXT NOT NULL, PRIMARY KEY (ano, mes)
                    ) STRICT
                    """);
            sql.execute("""
                    CREATE TABLE repasse (
                        id INTEGER PRIMARY KEY, ano INTEGER NOT NULL, mes INTEGER NOT NULL,
                        codigo_municipio TEXT NOT NULL, municipio TEXT NOT NULL, municipio_chave TEXT NOT NULL,
                        bloco TEXT NOT NULL, bloco_chave TEXT NOT NULL, tipo_repasse TEXT NOT NULL,
                        tipo_chave TEXT NOT NULL, bruto_centavos INTEGER, desconto_centavos INTEGER,
                        liquido_centavos INTEGER NOT NULL, detalhes TEXT NOT NULL,
                        FOREIGN KEY (ano, mes) REFERENCES cobertura (ano, mes) ON DELETE CASCADE
                    ) STRICT
                    """);
            sql.execute("CREATE INDEX repasse_periodo ON repasse (ano DESC, mes DESC)");
            sql.execute("INSERT INTO cobertura VALUES (2020, 1, 'Fonte legada', 1, '2026-12-05T12:00:00Z')");
            sql.execute("""
                    INSERT INTO repasse VALUES (1, 2020, 1, '2700102', 'Água Branca', 'AGUA BRANCA',
                        'Manutenção', 'MANUTENCAO', 'Municipal', 'MUNICIPAL', 100, 0, 100,
                        '{"numeroOrdemBancaria":"42"}')
                    """);
            sql.execute("PRAGMA user_version = 1");
        }
    }

    private static Particao particao(YearMonth mes, Repasse... repasses) {
        return particao(mes, 2, repasses);
    }

    private static Particao particao(YearMonth mes, int tipoConsulta, Repasse... repasses) {
        return new Particao(mes.getYear(), mes.getMonthValue(), tipoConsulta, "Fonte de teste", List.of(repasses));
    }

    private static Repasse repasse(long centavos) {
        return new Repasse("2700102", "Água Branca", "Manutenção", "Municipal",
                centavos, 0L, centavos, Map.of());
    }

    private HttpResponse<String> enviar(int porta, String rota, boolean post) throws Exception {
        var requisicao = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + porta + rota))
                .timeout(Duration.ofSeconds(5));
        if (post) {
            requisicao.POST(HttpRequest.BodyPublishers.noBody());
        }
        return http.send(requisicao.build(), HttpResponse.BodyHandlers.ofString());
    }

    private JsonNode consultar(int porta, String rota) throws Exception {
        var resposta = enviar(porta, rota, false);
        assertEquals(200, resposta.statusCode(), resposta.body());
        JsonNode corpo = JSON.readTree(resposta.body());
        assertNotNull(corpo);
        return corpo;
    }

    private JsonNode aguardarAtualizacao(int porta, String esperado) throws Exception {
        long limite = System.nanoTime() + TimeUnit.SECONDS.toNanos(10);
        do {
            JsonNode situacao = consultar(porta, "/api/atualizacoes");
            String estado = situacao.path("estado").asText();
            if (estado.equals("CONCLUIDA") || estado.equals("FALHOU")) {
                assertEquals(esperado, estado, situacao::toString);
                return situacao;
            }
            Thread.sleep(25);
        } while (System.nanoTime() < limite);
        return fail("Atualização permaneceu sem resultado");
    }
}
