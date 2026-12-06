# Engenharia Java

Esta ficha descreve a persistência SQLite, as consultas, a API local, a linha de comando e o agendamento de atualizações. O estado da entrega e as verificações pendentes estão nos documentos de retomada. [Status do projeto](../../status.md) · [Passagem do Projeto](../Passagem%20do%20Projeto.md)

## Implementação e revisão

- O repositório substitui cada competência de uma modalidade em uma transação SQLite e registra a cobertura dos meses sem pagamentos. As consultas paginam os lançamentos e agrupam quantidades e valores por mês, modalidade, bloco e tipo de repasse. Os valores são armazenados em centavos. [SqliteRepositorio.java](../../Projeto%20FNS%20Repasses/src/main/java/br/gov/fnsrepasses/banco/SqliteRepositorio.java) · [FiltroConsulta.java](../../Projeto%20FNS%20Repasses/src/main/java/br/gov/fnsrepasses/banco/FiltroConsulta.java)
- A API valida filtros, paginação e origem local, inclusive o formato de endereço da porta HTTP 80. [ServidorLocal.java](../../Projeto%20FNS%20Repasses/src/main/java/br/gov/fnsrepasses/ServidorLocal.java)
- A linha de comando e o agendamento gravam cada mês após a validação da resposta completa da fonte. Uma trava por banco impede atualizações simultâneas quando CLI e API abrem o mesmo arquivo. [Atualizador.java](../../Projeto%20FNS%20Repasses/src/main/java/br/gov/fnsrepasses/Atualizador.java) · [Aplicacao.java](../../Projeto%20FNS%20Repasses/src/main/java/br/gov/fnsrepasses/Aplicacao.java)

O estado de `GET /api/atualizacoes` acompanha as atualizações da instância da API que atende à chamada. Uma atualização iniciada pela CLI apresenta o progresso no terminal. A API pode consultar os meses já gravados no SQLite durante uma atualização.

## Modalidades e histórico

- A migração transacional para o esquema v2 atribui o código 2 de Fundo a Fundo aos pagamentos e competências legados. A cobertura de Outros Pagamentos, código 3, é registrada por mês na sua modalidade. O esquema v4 inclui as tabelas das fontes complementares. [SqliteRepositorio.java](../../Projeto%20FNS%20Repasses/src/main/java/br/gov/fnsrepasses/banco/SqliteRepositorio.java)
- As datas explícitas de consulta e atualização aceitam anos históricos publicados pelo FNS. `de=2004&ate=2006` abrange o período de janeiro de 2004 a dezembro de 2006. Também é possível escolher meses específicos. Janeiro de 2020 permanece como ponto de partida padrão da atualização quando a data inicial é omitida. [Intervalo.java](../../Projeto%20FNS%20Repasses/src/main/java/br/gov/fnsrepasses/Intervalo.java)
- A API aceita seleções combinadas por modalidade, bloco e tipo de repasse. `GET /api/totais` calcula o agregado da seleção. `GET /api/opcoes` usa o recorte da consulta para listar os rótulos de blocos e tipos de repasse encontrados nos dados locais. [ServidorLocal.java](../../Projeto%20FNS%20Repasses/src/main/java/br/gov/fnsrepasses/ServidorLocal.java)

## Cobertura e relatórios

| Fluxo | Contrato e comportamento |
| --- | --- |
| Histórico de cobertura | `GET /api/cobertura` devolve a lista de competências gravadas, com modalidade, quantidade, fonte e data da atualização. |
| Cobertura do recorte | `GET /api/cobertura/recorte` aceita os filtros das consultas mensais. A resposta inclui `de` e `ate` em `AAAA-MM`, a lista `faltantes` e a lista `cobertos`. A cobertura é calculada por mês e modalidade. Uma competência gravada com quantidade zero aparece em `cobertos`, inclusive quando o município ou bloco selecionado está sem pagamentos. |
| Detalhe de um pagamento | O painel usa os campos do lançamento retornado por `GET /api/repasses` e preserva os filtros e a página ao fechar o detalhe. |
| Relatório resumido | A prévia usa o agrupamento de `GET /api/resumo` e os indicadores de `GET /api/totais`. |
| Relatório detalhado | A prévia percorre as páginas de `GET /api/repasses`, confere a cobertura antes e depois da leitura e habilita a impressão após carregar o conjunto completo. Em caso de falha, o usuário pode preparar a prévia novamente. |

Os dois formatos incluem filtros, totais, fontes e indicação de cobertura. A impressão e a opção de salvar em PDF usam o navegador local. [Painel](../../Projeto%20FNS%20Repasses/src/main/resources/web/index.html) · [Guia de uso e API](../../Projeto%20FNS%20Repasses/README.md)

## Reconciliação mensal do FNS

O coletor preserva a multiplicidade dos pagamentos e retira do Fundo Estadual cada ocorrência municipal confirmada na contraparte da mesma cidade. Quando o FNS anuncia mais de uma página, o coletor pede uma página com o total informado e valida a contagem. A competência já gravada permanece disponível se a nova coleta for incompleta. Se uma consulta anual exceder o limite de página única, retome a coleta por mês. [Coletor do FNS](../../Projeto%20FNS%20Repasses/src/main/java/br/gov/fnsrepasses/fonte/FonteConsultaDetalhada.java) · [Commit da correção `39dbfe8`](https://github.com/briito-yuri/FNSSystem/commit/39dbfe8)

Os valores líquidos de Fundo a Fundo em jan/2004 e fev/2004 coincidiram com o total estadual após a recarga na cópia da base. Os totais conferidos foram 978 e 988 lançamentos, respectivamente. O FNS apresenta um grupo de 102 parcelas municipais em uma única linha na consulta estadual nesses recortes. A revisão registra as amostras de outras competências e a recarga seletiva de 33 competências aplicada à base padrão. [Reconciliação e validação](../Continuidade%20do%20Projeto.md#revis%C3%A3o-da-entrega)

## Ingestão e API de fontes mensais alternativas

- A migração v4 acrescenta `fonte_cgu_mensal` e `transferencia_cgu_mensal` sem alterar os contratos das tabelas mensais do FNS ou anuais. O importador lê CSV dentro do ZIP mensal da CGU, filtra AL + UG 257001 (Fundo Nacional de Saúde), registra SHA-256/origem/período e preserva todas as 36 colunas originais em JSON para auditoria.
- `importar-cgu-mensal --arquivo <zip> --mes AAAA-MM` importa o snapshot. `GET /api/transferencias-cgu?mes=AAAA-MM&municipio=...` consulta essa fonte separada, pagina linhas, totaliza o valor e inclui a procedência.
- `atualizar-cgu-mensal --de AAAA-MM --ate AAAA-MM` baixa cada ZIP oficial em sequência, com pausa curta, guarda cópia local e importa cada competência. O hash garante idempotência ao repetir uma faixa.
- Os agregados anual FNS e mensal CGU seguem em rotas separadas. A consulta CGU usa o código municipal SIAFI de origem. Os pagamentos individuais, blocos e ordens bancárias de `/api/repasses`, `/api/resumo` e `/api/totais` provêm da Consulta Detalhada do FNS.

### Marco histórico da retomada do commit `3142658`

- Reduzi o timeout de conexão FNS para 5 s e por requisição para 15 s, mantendo no máximo três tentativas com espera incremental em erros de rede/429/5xx. Nesta máquina, `curl --connect-timeout 3 --max-time 6` à raiz e a `/recursos/anos` expirou em ~3,011 s (curl 28, HTTP 000). A rota oficial de downloads FNS respondeu 200.
- Interface adicionada em `src/main/resources/web/index.html`, servida na raiz, com filtros, dashboard, evolução mensal, tabela paginada, botão de atualização e impressão. `BackendIntegracaoTest` verifica status, tipo HTML e presença das ações.
- Smoke test na base local: raiz HTTP 200; `/api/totais?de=2020-01&ate=2020-01&tipoConsulta=2` retornou 664 pagamentos FNS e líquido de 9.649.110.014 centavos.
- CGU: o comando de faixa 2020-01–2026-12 importou até 2022-03 e recebeu 405 “Human Verification” a partir de 2022-04. Foram conferidos os 27 CSVs importados contra SQLite: 31.958 linhas, 482.304.818.232 centavos, todos os meses coincidentes. As competências restantes não são declaradas carregadas.
- `./mvnw -B -ntp clean verify`: `BUILD SUCCESS`; 12 testes, sem falhas/erros/ignorados.
- A importação real de julho/2025 passou a partir do SQLite principal, que foi migrado de v1 para v4. O histórico FNS de 136.497 repasses/84 meses permaneceu igual. Uma base anual v3 também migrou para v4 mantendo 2.206 linhas de 2020 e 2.487 de 2025.

Exemplo de coleta pelo terminal para um mês histórico de Fundo a Fundo.

```bash
java -jar target/fns-repasses.jar atualizar --de 2004-01 --ate 2004-01 --tipo-consulta 2
```

## Verificação

- `./mvnw -B -ntp clean verify` passou com 26 testes (`f1355fb`). A suíte cobre a recriação de um intervalo, a preservação dos dados após falha de gravação, os filtros geográficos e de classificação, a navegação por grupos do resumo, consulta por ID (`GET /api/repasses/{id}`), busca textual, ordenação, ranking municipal (`GET /api/resumo/municipios`), exportação CSV (`GET /api/repasses/exportar.csv`), comparação (`GET /api/comparacao`), inventário de fontes (`GET /api/fontes`), CORS local (`--origem-permitida`), valores em centavos, paginação e competências ausentes ou gravadas com zero. [Testes de integração](../../Projeto%20FNS%20Repasses/src/test/java/br/gov/fnsrepasses/BackendIntegracaoTest.java) · [Contrato da API para o Front-End](../../CONTRATO-API-FRONTEND.md)
- A verificação no Chromium com o JAR e uma cópia do SQLite conferiu a navegação de indicadores e grupos de evolução (Alagoas, Fundo Estadual `AL` e Maceió com filtros combinados), a abertura de detalhes por teclado, as duas prévias, a interrupção da impressão em caso de falha em uma página e a geração de PDF. [Revisão da entrega](../Continuidade%20do%20Projeto.md#revis%C3%A3o-da-entrega)
- Na verificação isolada do servidor, a porta dinâmica permitiu testar respostas HTTP para a origem local e para outra origem. O sistema operacional recusou a abertura da porta 80 no teste dedicado.
