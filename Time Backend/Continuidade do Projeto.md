# Continuidade do Projeto FNS Repasses

Este documento registra o escopo, as decisões e as evidências do trabalho. A visão geral da entrega está no [status do projeto](../status.md). Para retomar ou deixar uma mensagem a outra sessão, use a [passagem do projeto](Passagem%20do%20Projeto.md). A arquitetura está no [Levantamento Técnico](Levantamento%20T%C3%A9cnico.md), e os comandos estão no [README do projeto](../Projeto%20FNS%20Repasses/README.md).

## Decisões do projeto

- A primeira entrega é o back-end Java com SQLite incorporado. A aplicação consulta os pagamentos que o FNS vincula a Alagoas, com os 102 municípios e o Fundo Estadual identificados nos filtros.
- A atualização usa requisições HTTPS ao serviço JSON da Consulta Detalhada. O Excel oficial serve para conferir amostras.
- As modalidades são Fundo a Fundo e Outros Pagamentos. A consulta pode exibir uma modalidade ou somar as duas. Bloco e tipo de repasse também aceitam combinações.
- O período pode ser escolhido por ano completo ou por mês inicial e final. O catálogo oficial consultado em 5 de dezembro de 2026 apresenta de 1998 a 2026. A cobertura gravada em SQLite informa os períodos que já foram importados.
- O calendário automático funciona enquanto o back-end estiver aberto. Ele preenche lacunas da carga padrão e revisa os últimos três meses. O botão de atualização permite escolher outros períodos.
- O GitHub privado autorizado para versionamento é [briito-yuri/FNSSystem](https://github.com/briito-yuri/FNSSystem). O histórico deve acompanhar código, testes e documentação. Os bancos locais, arquivos de pesquisa e dependências baixadas ficam na máquina.

## Funcionalidades da aplicação

| Função | Como deve funcionar |
| --- | --- |
| Pesquisa de pagamentos | Selecionar município ou Fundo Estadual, um ou mais tipos de consulta, blocos e tipos de repasse. Escolher anos inteiros ou informar mês inicial e final. Os filtros da mesma categoria são alternativas e categorias diferentes se acumulam. |
| Dashboard | Mostrar o total líquido, o valor bruto, os descontos e a quantidade de lançamentos do recorte. Exibir evolução mensal e distribuição por bloco e tipo de repasse. Clicar em um total ou grupo deve abrir os lançamentos com o mesmo filtro. |
| Consulta e detalhes | Mostrar a lista paginada de pagamentos e permitir abrir o lançamento para ler ação, competência, entidade, ordem bancária e demais campos disponíveis. |
| Relatórios e impressão | Gerar um relatório com os filtros ativos, período, totais, fonte e data de atualização. A prévia deve permitir escolher entre relatório resumido e relação detalhada. A mesma prévia deve servir para imprimir ou salvar em PDF. |
| Atualização manual | Permitir selecionar as modalidades e o intervalo. A interface mostra o período em consulta, os registros gravados e a conclusão ou a mensagem de falha. |
| Atualização automática | Mostrar quando ocorreu a última atualização e os períodos cobertos. As consultas continuam disponíveis durante a atualização. |
| Exportação de dados | Disponibilizar, em etapa posterior, CSV dos lançamentos filtrados para abrir em planilha ou usar em outra ferramenta. |
| Comparação | Em etapa posterior, comparar dois períodos ou municípios usando a mesma modalidade e os mesmos filtros. |

O dashboard deve consultar totais da API para o recorte completo. A tabela paginada pode mostrar apenas parte dos lançamentos. A prévia de relatório precisa indicar se algum mês do período selecionado ainda não foi importado, para que o leitor saiba quais dados entraram no total.

## Histórico do trabalho

| Marco | Resultado ou ação de retomada |
| --- | --- |
| Reconhecimento do FNS | A equipe verificou o seletor oficial, o JSON por entidade, o cadastro municipal do IBGE e as limitações das exportações consolidadas. |
| Primeira entrega Fundo a Fundo | A carga de janeiro de 2020 a dezembro de 2026 terminou com 84 meses e 136.497 pagamentos, conferidos por amostragem com o FNS. O back-end inclui coleta direta, SQLite, API local, agendamento e filtros geográficos. |
| Tratamento de classificação | A equipe preservou repasses sem código de bloco em categoria própria. Os rótulos históricos do FNS também devem ser mantidos. |
| Ampliação do back-end | A equipe implementou Outros Pagamentos, filtros múltiplos, total combinado, opções de bloco por período e intervalo por ano ou mês. Os testes atuais incluem essas rotas e a ingestão anual. A atualização mensal oficial depende da resposta da Consulta Detalhada. |
| Campos de beneficiários pessoa física | Por decisão do usuário, guardar e exibir os dados que o FNS publica, incluindo nome, documento e dados bancários. O teste do conector verifica detalhes de retorno para PF e PJ. |
| Interface local | Implementada nesta retomada em `src/main/resources/web/index.html`, servida por `http://127.0.0.1:8765/`; usa as rotas existentes de consulta, totais, resumo, cobertura e atualização. |

## Ponto de retomada

- Decisão aprovada: manter downloads anuais oficiais em tabelas SQLite próprias, separados dos pagamentos mensais. Os arquivos foram obtidos da página oficial de downloads do Portal FNS (`portalfns.saude.gov.br/downloads/`), não da tela de Consulta Detalhada (`consultafns.saude.gov.br`). No print anterior, a tela aparecia “Aguarde”; o reteste e a recuperação estão registrados nas seções posteriores.
- Implementado: esquema v3 com `fonte_anual` e `repasse_anual`, preservando ano de referência, nome do arquivo, SHA-256, data de importação e valores em centavos. A ingestão aceita CSV e XLSX, filtra Alagoas, preserva bloco e campos publicados, e é idempotente para o mesmo arquivo. A API oferece `GET /api/repasses-anuais?ano=2020&municipio=270010&bloco=Manutenção`. Os endpoints e tabelas mensais continuam separados e preparados para carga mensal via cliente JSON ou importação local futura.
- Arquivos oficiais baixados, mantidos localmente e ignorados pelo Git: `Projeto FNS Repasses/dados/fontes/repasse-faf-2020.csv` (38 MB) e `repasse-faf-2025.xlsx` (15 MB). Importação feita em `Projeto FNS Repasses/dados/anual-fns.sqlite`, também fora do versionamento.
- Validação local executada: 2020 = 2.206 linhas de AL, 102 municípios, 2 blocos, bruto R$ 2.261.471.568,17 e líquido R$ 2.194.944.398,33; 2025 = 2.487 linhas de AL, 102 municípios, 2 blocos, bruto R$ 4.091.809.737,99 e líquido R$ 4.017.485.946,77. `PRAGMA integrity_check` retornou `ok`. Esses são agregados anuais e não devem ser somados com lançamentos mensais do mesmo período.
- Verificação automatizada da entrega anual em `7c23509`: `./mvnw -B -ntp clean verify` passou com 10 testes, zero falhas, zero erros e zero ignorados. A entrega posterior de ingestão CGU passou com 11 testes; o downloader mensal atual está em verificação final.
- Na primeira tentativa documentada, a Consulta Detalhada expirou nesta máquina. A situação foi retestada após o usuário informar que o FNS voltou; veja os resultados comprovados abaixo.

### Investigação de fonte mensal alternativa (5 de dezembro de 2026)

- O endpoint principal `https://consultafns.saude.gov.br/recursos/anos` foi testado novamente com `curl --connect-timeout 5 --max-time 10 ...`. Saída: `curl: (28) Failed to connect to consultafns.saude.gov.br port 443 after 5006 ms: Timeout was reached`, HTTP `000`, sem IP remoto. A página da consulta também aparece com “Aguarde” no print do usuário. Isso comprova bloqueio/indisponibilidade a partir desta máquina nesta tentativa, não uma queda geral do serviço.
- Alternativa oficial encontrada: Portal da Transparência da CGU publica ZIP mensal de Transferências, com campos `ANO / MÊS`, UF/código e nome do município, órgão/UG, favorecido e `VALOR TRANSFERIDO`. O dicionário oficial documenta esses campos. A página lista os meses desde 2014; o arquivo oficial de julho de 2025 foi baixado de `https://portaldatransparencia.gov.br/download-de-dados/transferencias/202507` (ZIP 3.063.528 bytes; CSV interno 107.384.811 bytes).
- O arquivo mensal não é uma exportação transacional equivalente à Consulta FNS: não tem data de ordem bancária, número de OB, conta bancária ou classificação de bloco FNS. Ele contém registros agregados por competência e dimensões orçamentárias/favorecido. Não usar essa série para reconstituir blocos ou substituir os detalhes do FNS. O campo de município usa código SIAFI, preservado sem conversão automática para IBGE.
- Importação implementada em esquema v4 nas tabelas `fonte_cgu_mensal` e `transferencia_cgu_mensal`, preservando URL, hash, arquivo, período e JSON das 36 colunas. Comando: `java -jar target/fns-repasses.jar importar-cgu-mensal --arquivo dados/fontes/alternativas/202507_Transferencias.zip --mes 2025-07 --banco dados/fns-repasses.sqlite`. Rota independente: `GET /api/transferencias-cgu?mes=2025-07&municipio=AGUA+BRANCA` (também aceita `municipio=AL` para transferências estaduais).
- Validação da fonte direta (Python lendo o CSV dentro do ZIP) versus SQLite: `1.094` registros da UG FNS `257001` para AL; soma `37.884.073.405` centavos (R$ 378.840.734,05); 120 documentos de favorecidos e 102 municípios nomeados. O SQLite retornou exatamente os mesmos registros e total. `PRAGMA integrity_check` = `ok`; `PRAGMA foreign_key_check` não retornou linhas.
- Teste da API com a base real: `/api/transferencias-cgu?mes=2025-07&limite=1` reportou total 1.094 e 37.884.073.405 centavos; `municipio=AL` retornou 10 registros estaduais, 4.552.155.123 centavos; a consulta FNS mensal pré-existente continuou reportando 2.344 itens em jul/2025; a rota anual manteve os dados de 2025. As tabelas e totais permanecem independentes.
- O comando `atualizar-cgu-mensal --de 2025-07 --ate 2025-07 --banco dados/fns-repasses.sqlite` foi executado contra a URL pública da CGU, baixou o ZIP de novo e terminou `2025-07: fonte CGU importada (id 1, 1/1)`. A repetição reconheceu o mesmo hash e não duplicou os dados. O CLI aceita intervalos inclusivos e pausa 500 ms entre arquivos.
- Migração local da base primária v1 para v4 preservou os 136.497 repasses existentes e 84 meses. As fontes anuais de 2020/2025 também foram importadas para essa base; seguem separadas em `fonte_anual`/`repasse_anual`. Foi testada ainda a migração do banco anual v3 para v4, preservando as 2.206 e 2.487 linhas anuais.
- Build após o downloader: `./mvnw -B -ntp clean verify` → `BUILD SUCCESS`, 12 testes, zero falhas/erros/ignorados. Os testes cobrem filtro por UG/UF, parsing de centavos, idempotência, separação da tabela FNS, consulta HTTP local e download/importação por HTTP.
- O download mensal CGU é público e não pediu token. A API REST da CGU é outro caminho e requer cadastro de e-mail e token por regra oficial. Para descargas históricas em grande volume, usar os ZIPs mensais abertos e limites prudentes.

### Retomada a partir de `3142658` (5 de dezembro de 2026)

- **Timeout FNS, tentativas limitadas:** executados `curl --connect-timeout 3 --max-time 6 -sS -o /tmp/fns-anos.json -w 'HTTP %{http_code} remote %{remote_ip} time %{time_total}\\n' https://consultafns.saude.gov.br/recursos/anos` e a mesma tentativa contra `https://consultafns.saude.gov.br/`. Ambos terminaram em `curl: (28) Failed to connect to consultafns.saude.gov.br port 443 after 3011 ms: Timeout was reached`, HTTP `000`, sem IP remoto. Uma tentativa à rota oficial de downloads (`https://portalfns.saude.gov.br/downloads/`) retornou HTTP `200` em 0,457 s. Isso limita a falha ao host da Consulta Detalhada nesta rota/rede; não prova indisponibilidade geral. O coletor passou a usar timeout de conexão de 5 s, timeout por requisição de 15 s e no máximo três tentativas, com espera incremental apenas para erros de rede/HTTP 429/5xx.
- **Alternativas oficiais verificadas:** a página atual de Downloads do FNS lista “Arquivos de Repasse Anual Fundo a Fundo” (séries anuais), sem arquivo de pagamentos mensais detalhados; a página da CGU permite escolher exercício e mês para baixar “Transferências”. A série CGU já integrada contém competência, favorecido e dimensões orçamentárias, mas não o evento de pagamento FNS com ordem bancária/data/bloco; permanece em `fonte_cgu_mensal`/`transferencia_cgu_mensal`, nunca somada aos totais FNS. Fontes: [Downloads do FNS](https://portalfns.saude.gov.br/downloads/) e [Downloads mensais de Transferências da CGU](https://portaldatransparencia.gov.br/download-de-dados/transferencias).
- **JSON de pesquisa local:** `.pesquisa-outros/` contém snapshots sem URL, parâmetros HTTP, cabeçalhos ou cadeia de custódia. Os arquivos indicam 24 linhas e R$ 325.079,98 para Outros Pagamentos jan/2004 e 114 linhas e R$ 8.980.354,22 para jul/2025; o total líquido por linha coincide com o total informado pelo próprio snapshot. Como a proveniência original não pode ser demonstrada e as linhas não carregam a identificação municipal/documento da entidade de forma vinculável, eles não foram importados nem contabilizados como conferência oficial comprovada. A checagem real, mês a mês, permanece bloqueada nos dois períodos enquanto a Consulta Detalhada não responder.
- **Interface integrada:** adicionada uma tela estática servida na raiz da API. Inclui período, município, modalidades múltiplas, bloco e tipo de repasse; cartões de totais; resumo por mês/modalidade/bloco/tipo; lista paginada; botão que inicia `POST /api/atualizacoes` e acompanha `GET /api/atualizacoes`; impressão do relatório com filtros, totais e informação de cobertura/fontes recentes. Os recortes anuais FNS e CGU seguem em rotas próprias e não aparecem misturados no dashboard mensal primário.
- **Validação automatizada:** `BackendIntegracaoTest` verifica que a raiz HTTP entrega a interface HTML e que há ações de atualização e impressão. A checagem de ponta a ponta com serviço local real (CGU 2025-07) é registrada acima: 1.094 registros e R$ 378.840.734,05, com importação idempotente e consulta pela API. Isso valida o fluxo local da fonte CGU, não os campos de bloco/ordem bancária do FNS.
- **Carga CGU executada:** `java -jar target/fns-repasses.jar atualizar-cgu-mensal --de 2020-01 --ate 2026-12 --banco dados/fns-repasses.sqlite` importou 2020-01 a 2022-03 (27 competências) e parou em 2022-04 com `FNS Repasses: Download mensal CGU retornou HTTP 405 para https://portaldatransparencia.gov.br/download-de-dados/transferencias/202204`. A verificação HTTP manual seguiu o redirect oficial até `dadosabertos-download.cgu.gov.br/.../202204_Transferencias.zip`, onde o corpo HTTP 405 é a página AWS WAF “Human Verification”. Testes GET limitados para 202204, 202205, 202312, 202601 e 202507 deram o mesmo 405. Não contornei o desafio. A faixa de 84 meses não terminou: os meses 2022-04 a 2026-12 permanecem sem essa fonte importada, exceto o snapshot 2025-07 já carregado anteriormente.
- **Conferência local da carga parcial CGU:** cada ZIP dos 27 meses foi reaberto e filtrado diretamente do CSV por `UF=AL` e `CÓDIGO UNIDADE GESTORA=257001`; para todos, contagem e soma de `VALOR TRANSFERIDO` em centavos coincidiram exatamente com SQLite. Total 31.958 linhas e 482.304.818.232 centavos (R$ 4.823.048.182,32). `PRAGMA integrity_check` = `ok`; `PRAGMA foreign_key_check` = vazio. Para 2020-01, a rota `/api/transferencias-cgu?mes=2020-01&limite=1` retornou total 672 e 9.919.586.522 centavos; para 2025-07, total 1.094 e 37.884.073.405 centavos.
- **Smoke test da API com base local:** `java -jar target/fns-repasses.jar servir --banco dados/fns-repasses.sqlite --porta 8765 --intervalo-minutos 0`; `curl http://127.0.0.1:8765/` → HTTP 200, `text/html; charset=utf-8`, 9.123 bytes. `GET /api/totais?de=2020-01&ate=2020-01&tipoConsulta=2` → 664 linhas, bruto 10.203.244.820, descontos 554.134.806, líquido 9.649.110.014 centavos (FNS mensal, tabela própria). As rotas CGU consultadas acima responderam com a contagem e soma correspondentes à base CGU, separadamente.
- **Build/testes desta retomada:** `./mvnw -B -ntp clean verify` terminou `BUILD SUCCESS`; 12 testes executados, 0 falhas, 0 erros e 0 ignorados. O teste de integração verifica a entrega da página HTML da interface e a presença das ações de atualização/impressão. Os testes de conector, armazenamento, API, anual, CGU e idempotência seguem passando.
- **Estado naquele checkpoint:** jan/2004 e jul/2025 de Outros Pagamentos ainda aguardavam conferência real. Esses dois meses foram importados e validados após a recuperação do endpoint; veja “Reteste da Consulta Detalhada FNS” abaixo.

### Reteste da Consulta Detalhada FNS após retorno informado pelo usuário (5 de dezembro de 2026)

- A página `https://consultafns.saude.gov.br/` respondeu HTTP `200`, IP remoto `189.28.130.4`, em `0,906892 s` (86.877 bytes). O endpoint efetivamente usado pelo coletor, `https://consultafns.saude.gov.br/recursos/anos`, respondeu HTTP `200`, no mesmo IP, em `0,543419 s` (1.059 bytes) e retornou o catálogo JSON de anos. A conexão e o serviço JSON voltaram a responder nesta máquina.
- Importação real jan/2004: `java -jar target/fns-repasses.jar atualizar --de 2004-01 --ate 2004-01 --tipo-consulta 3 --banco dados/fns-repasses.sqlite` → `Consultando Outros Pagamentos em 2004-01 (1/1)`; `1 de 1 períodos atualizados, 24 repasses gravados.` SQLite (`repasse`, tipo 3): 24 linhas; bruto `32.507.998` centavos (R$ 325.079,98); desconto `0`; líquido `32.507.998` centavos (R$ 325.079,98). Referência: 24 / R$ 325.079,98 líquidos. Conferiu.
- Importação real jul/2025: `java -jar target/fns-repasses.jar atualizar --de 2025-07 --ate 2025-07 --tipo-consulta 3 --banco dados/fns-repasses.sqlite` → `Consultando Outros Pagamentos em 2025-07 (1/1)`; `1 de 1 períodos atualizados, 114 repasses gravados.` SQLite: 114 linhas; bruto `898.035.422` centavos (R$ 8.980.354,22); desconto `0`; líquido `898.035.422` centavos (R$ 8.980.354,22). Referência: 114 / R$ 8.980.354,22 líquidos. Conferiu.
- Classificação por bloco em jul/2025: 9 pagamentos e R$ 3.707.984,25 no bloco Manutenção; 105 pagamentos e R$ 5.272.369,97 com código de bloco `0` enviado pelo FNS, rotulados “Sem bloco informado pelo FNS”. Não inferir um bloco para esses 105 registros. Jan/2004: 24 pagamentos no rótulo histórico “MÉDIA E ALTA COMPLEXIDADE AMBULATORIAL E HOSPITALAR”, R$ 325.079,98.
- Campos preservados: para todos os 24 registros de jan/2004 e 114 de jul/2025, a API/SQLite contém entidade, documento, banco, agência, conta, ordem bancária, data da ordem e código de bloco. Em jul/2025 há 4 documentos CPF e 110 CNPJ; os 4 registros CPF mantêm nome, documento e banco/agência/conta divulgados pelo FNS. A resposta real da API `/api/repasses?de=2025-07&ate=2025-07&tipoConsulta=3&limite=1` retornou o mesmo total 114 e dados do pagamento; `/api/totais` retornou 114 e `898035422` centavos líquidos. Jan/2004 pela API retornou 24 e `32507998` centavos.
- Idempotência: a carga de jul/2025 foi repetida integralmente. Resultado novamente `114 repasses gravados`; consulta SQL depois da repetição permaneceu `(114, 898035422)`, sem duplicação.
- Integridade depois das duas cargas: `PRAGMA integrity_check` = `ok`; `PRAGMA foreign_key_check` = vazio. A cobertura `tipo_consulta=3` registra 2004-01 como 24 e 2025-07 como 114, ambos da fonte `FNS — Consulta Detalhada`.
- Isso comprova agora os dois períodos de referência, contagem, totais e preservação dos campos observados. A carga histórica FNS além desses dois recortes não foi executada nesta retomada. Após documentar os resultados, `./mvnw -B -ntp clean verify` → `BUILD SUCCESS`, 12 testes, 0 falhas, 0 erros e 0 ignorados (concluído às `2026-12-05T21:46:00-03:00`).

### Carga histórica mensal após o FNS voltar (5 de dezembro de 2026)

- A raiz do FNS e o endpoint JSON `/recursos/anos` responderam HTTP 200. O catálogo disponibiliza anos de 1998 a 2026; seguindo a faixa operacional definida para o projeto, foi carregado 2004–2026.
- Outros Pagamentos: `java -jar target/fns-repasses.jar atualizar --de 2004 --ate 2026 --tipo-consulta 3 --banco dados/fns-repasses.sqlite`. A execução ampla encontrou timeout transitório ao começar 2015 e depois uma resposta irregular em entidade de 2018 (ver tratamento abaixo). As tentativas foram retomadas do primeiro trecho pendente, sem apagar partições confirmadas. Resultado final SQLite: 276/276 competências, sem mês ausente; 63.724 pagamentos, bruto `83.866.962.029` centavos, desconto `0`, líquido `83.866.962.029` centavos (R$ 838.669.620,29).
- Fundo a Fundo: `java -jar target/fns-repasses.jar atualizar --de 2004 --ate 2019 --tipo-consulta 2 --banco dados/fns-repasses.sqlite`. Resultado: 192/192 competências concluídas, 252.730 lançamentos. Somados aos 84 meses e 136.497 pagamentos de 2020–2026 já existentes, a série FAF cobre 276/276 meses e totaliza 389.227 lançamentos, bruto `3.634.374.434.080` centavos, descontos `113.681.106.052` centavos e líquido `3.520.693.328.028` centavos.
- Cobertura conjunta do SQLite: 276 meses por modalidade (552 partições mês/modalidade), sem lacunas entre jan/2004 e dez/2026. `PRAGMA integrity_check` = `ok`; `PRAGMA foreign_key_check` = vazio. CGU e arquivos anuais continuam em tabelas diferentes.
- A atualização encontrou sete entidades de 2018 com `esferaAdministrativa` vazia. A resposta bruta traz `tipoDirigente=Prefeito(a)`, `federal=false`, `esferaEstadual=false` e código municipal IBGE válido. O coletor agora preenche `MUNICIPAL` apenas para esse padrão explícito; outros casos sem esfera continuam falhando. Foi adicionado teste JUnit para esse fallback restrito. O build após a correção passou com 13 testes.
- Uma falha de conexão foi retomada com nova tentativa; a listagem de entidades de 2021 respondeu HTTP 200, e a carga 2021–2026 concluiu 72/72 competências. O status final das partições, e não a primeira execução interrompida, é a evidência da cobertura.
- API local com as duas modalidades: jan/2004 → 1.003 linhas, bruto `2.785.748.662`, descontos `97.791.703`, líquido `2.687.956.959` centavos; jul/2025 → 2.458 linhas, bruto `43.024.316.061`, descontos `332.411.121`, líquido `42.691.904.940` centavos. Os totais de Outros Pagamentos nesses meses continuam 24/`32.507.998` e 114/`898.035.422` centavos, respectivamente.
- A primeira conferência de Fundo a Fundo em jan/2004 encontrou diferença entre a consulta estadual e a soma por entidade. A consulta estadual informou 877 linhas e R$ 26.485.051,19, enquanto a primeira carga por entidade gravou 979 linhas e R$ 26.554.489,61. Em Água Branca, o FNS e o SQLite apresentaram oito lançamentos e R$ 55.948,79. A reconciliação posterior está registrada abaixo.
- Verificação executada após o fallback: `./mvnw -B -ntp clean verify` → `BUILD SUCCESS`, 13 testes, 0 falhas, 0 erros, 0 ignorados. A saída inclui o aviso esperado do teste que simula fonte temporariamente indisponível.

### Revisão da entrega

- A revisão em uma cópia do código confirmou 13 testes aprovados. No SQLite, as 552 partições tiveram contagens iguais às dos lançamentos correspondentes, e `PRAGMA quick_check` retornou `ok`. Em Outros Pagamentos, as partições de dez/2004 e jan/2022 têm zero lançamentos. Nas duas competências, o endpoint oficial de entidades retornou HTTP 200 e total zero para Alagoas.
- A comparação das duas páginas da consulta estadual de Fundo a Fundo de jan/2004 com o SQLite, usando documento SIAFI, processo e valores em centavos, encontrou 868 ocorrências correspondentes. A consulta estadual teve 9 ocorrências sem par e o SQLite teve 111. Essa combinação de campos se repete nas duas origens. Em Água Branca, as oito ocorrências coincidiram pelo mesmo critério.
- O aceite dos totais estaduais de Fundo a Fundo depende de comparar as consultas estadual e municipais com os mesmos filtros e identificar o motivo da diferença. A soma das 877 linhas estaduais foi R$ 26.439.561,19, enquanto o próprio portal informou R$ 26.485.051,19 no total geral. A conferência deve registrar qual total a interface oficial usa para cada filtro.
- A segunda verificação confirmou 552 partições e 452.951 lançamentos no SQLite. `PRAGMA integrity_check` retornou `ok` e `PRAGMA foreign_key_check` voltou vazio. A regra para esfera vazia exige código municipal cadastrado de seis ou sete dígitos e rejeita o CNPJ do Fundo Estadual. Os quatro casos de identificação incompatível falharam antes da correção e passaram após o ajuste.
- O painel oferece o Fundo Estadual no seletor e exibe o número da ordem bancária quando disponível. O JavaScript foi verificado com respostas simuladas. No JAR executado sobre uma cópia da base, a consulta Fundo a Fundo do Fundo Estadual em jan/2004 retornou 50 lançamentos e os mesmos totais do SQLite. O build completo passou com 18 testes, sem falhas, erros ou ignorados.

#### Paginação da consulta estadual de janeiro de 2004

A consulta direta de Fundo a Fundo para `estado=AL` com município e documento vazios devolveu 877 linhas numa única página de tamanho 1.000. A soma dos valores líquidos foi **R$ 26.485.051,19**, igual ao campo `valorLiquidoGeral`. Com tamanho 500, o mesmo recorte retornou 500 e 377 linhas com **R$ 26.439.561,19**. A comparação por conteúdo, excluindo somente os campos de total geral, encontrou oito ocorrências excedentes e oito ausentes nas duas páginas. O efeito se reproduziu diretamente no serviço do FNS, antes de qualquer gravação em SQLite. [Consulta Detalhada do FNS](https://consultafns.saude.gov.br/#/detalhada)

O comando compara a página única, as duas páginas e as consultas com e sem documento em Maceió. A saída contém contagens e valores agregados.

```bash
python3 - <<'PY'
import json
from collections import Counter
from decimal import Decimal
from urllib.parse import urlencode
from urllib.request import urlopen

base = 'https://consultafns.saude.gov.br/recursos/consulta-detalhada/detalhe-pagamento'
filtros = dict(ano=2004, mes=1, tipoConsulta=2, estado='AL', municipio='', cpfCnpjUg='',
               blocos='', grupo='', componentes='', acoes='', repasse='', dataInicialOb='', dataFinalOb='')

def buscar(tamanho, pagina, recurso='detalhe-pagamento', **recorte):
    consulta = urlencode(filtros | recorte | dict(count=tamanho, page=pagina))
    endereco = base.rsplit('/', 1)[0] + '/' + recurso
    with urlopen(endereco + '?' + consulta, timeout=30) as resposta:
        return json.load(resposta, parse_float=Decimal)['resultado']['dados']

def ocorrencias(linhas):
    return Counter(json.dumps({k: v for k, v in linha.items() if not k.endswith('Geral')},
                              sort_keys=True, default=str) for linha in linhas)

def soma(linhas):
    return sum(Decimal(str(linha['valorLiquido'])) for linha in linhas)

unica = buscar(1000, 1)
partes = buscar(500, 1) + buscar(500, 2)
inteira, paginada = ocorrencias(unica), ocorrencias(partes)
print('Pagina unica:', len(unica), soma(unica))
print('Duas paginas:', len(partes), soma(partes))
print('Excedentes/ausentes:', sum((paginada - inteira).values()), sum((inteira - paginada).values()))

entidades = buscar(1000, 1, recurso='entidades')
def maceio(estadual):
    linhas = []
    for entidade in entidades:
        if str(entidade['codigoMunicipioIBGE']) == '270430' and entidade['esferaEstadual'] == estadual:
            linhas.extend(buscar(1000, 1, municipio='270430', cpfCnpjUg=entidade['cpfCnpj']))
    return ocorrencias(linhas)

municipal, estadual = maceio(False), maceio(True)
sem_documento = ocorrencias(buscar(1000, 1, municipio='270430'))
comuns = municipal & estadual
print('Maceió / Fundo / sem documento:', sum(municipal.values()), sum(estadual.values()), sum(sem_documento.values()))
print('Sobreposição:', sum(comuns.values()), sum(Decimal(str(json.loads(chave)['valorLiquido'])) * n
                                              for chave, n in comuns.items()))
print('União igual à consulta municipal sem documento:', (municipal | estadual) == sem_documento)
PY
```

#### Reconciliação por entidade e por município

Em janeiro e fevereiro de 2004, a consulta estadual agrupou em uma linha as 102 parcelas de uma mesma ordem e processo. A soma das parcelas do detalhamento municipal foi R$ 240.627,93 em cada mês. Além do agrupamento, a consulta do Fundo Estadual voltou a incluir a parcela municipal de Maceió de R$ 69.438,42. Em janeiro, os 22 campos da linha bruta coincidiram após a exclusão dos três totalizadores da consulta. A união dos 39 lançamentos da entidade municipal e dos 50 do Fundo reproduziu as 88 linhas de Maceió sem filtro de documento, com uma ocorrência comum. A consulta mensal e o lote anual filtrado para janeiro coincidiram nas três entidades com pagamentos amostradas. [Consulta Detalhada do FNS](https://consultafns.saude.gov.br/#/detalhada)

O coletor preserva as parcelas por município e retira uma ocorrência do Fundo Estadual quando a linha nativa de esfera municipal coincide com a contraparte da mesma cidade. O pareamento conserva a multiplicidade das demais linhas. Após a reimportação de 2004 na cópia, as 101 linhas a mais em cada um dos dois meses referem-se ao detalhamento das 102 parcelas. Os valores líquidos da base e da consulta estadual coincidem nesses recortes.

| Período e modalidade | Consulta estadual em página única | SQLite antes | SQLite conferido |
| --- | ---: | ---: | ---: |
| Jan/2004 · Fundo a Fundo | 877 · R$ 26.485.051,19 | 979 · R$ 26.554.489,61 | 978 · R$ 26.485.051,19 |
| Fev/2004 · Fundo a Fundo | 887 · R$ 25.439.365,39 | 989 · R$ 25.508.803,81 | 988 · R$ 25.439.365,39 |
| Jul/2025 · Fundo a Fundo | 2.344 · R$ 417.938.695,18 | 2.344 · R$ 417.938.695,18 | 2.344 · R$ 417.938.695,18 |
| Jan/2004 · Outros Pagamentos | 24 · R$ 325.079,98 | 24 · R$ 325.079,98 | 24 · R$ 325.079,98 |
| Jul/2025 · Outros Pagamentos | 114 · R$ 8.980.354,22 | 114 · R$ 8.980.354,22 | 114 · R$ 8.980.354,22 |

As ocorrências comparáveis de jul/2025 em Fundo a Fundo e de jan/2004 e jul/2025 em Outros Pagamentos coincidiram individualmente. As amostras delimitam esta verificação. O agrupamento observado em 2004 depende do recorte devolvido pelo FNS.

A comparação da antiga paginação de 500 com a página única encontrou seis consultas anuais por entidade com linhas substituídas. Na tabela, a diferença de valor compara a página única oficial com a base anterior para a mesma entidade e competência.

| Competência | Município | Ocorrências omitidas e substituídas | Diferença líquida |
| --- | --- | ---: | ---: |
| Dez/2005 | Maceió | 2 | −R$ 9.548,36 |
| Dez/2014 | Maceió | 3 | −R$ 8.942.254,70 |
| Dez/2015 | Maceió | 7 | +R$ 5.391.197,13 |
| Nov/2016 | Maceió | 4 | +R$ 1.035.958,26 |
| Dez/2016 | Arapiraca | 2 | −R$ 100.479,74 |
| Nov/2017 | Maceió | 1 | −R$ 1.273.891,82 |

Quando a fonte anuncia mais páginas, o coletor pede uma página com o total informado e valida a quantidade recebida. O teste em jul/2025 recebeu as 2.344 linhas completas, com soma igual ao agregado. Se a fonte não entregar a página completa, a atualização sinaliza a falha e o mês já armazenado permanece consultável.

Foram reprocessadas 33 competências Fundo a Fundo na cópia do SQLite. O conjunto abrange os anos de 2004 e 2005, set/2009, dez/2014, dez/2015, nov–dez/2016, set–nov/2017 e jul/2024. As duas faixas que expiraram na primeira tentativa terminaram após nova consulta. Os seis recortes da tabela reproduziram os deltas esperados, e nenhuma das 29 correspondências candidatas entre parcelas municipais e estaduais permaneceu na verificação. As competências conferidas foram aplicadas ao banco padrão em uma transação, após ensaio em uma cópia e verificação do backup local `dados/fns-repasses-antes-reconciliacao-20261205-225819.sqlite`.

O SQLite atualizado contém 389.198 lançamentos Fundo a Fundo e 63.724 de Outros Pagamentos, total de 452.922. As 552 contagens por competência coincidem com os lançamentos. `PRAGMA integrity_check` retornou `ok`, e `PRAGMA foreign_key_check` voltou vazio.

#### Detalhes de pagamento e relatórios

O painel abre os campos armazenados de cada lançamento a partir da lista. A prévia resumida agrupa os lançamentos por período, modalidade, bloco e tipo de repasse. A prévia detalhada percorre todas as páginas dos filtros aplicados, exibe o progresso e habilita a impressão após carregar o conjunto completo. As duas prévias registram filtros, totais, fontes, data da geração, meses sem carga e meses gravados com zero pagamentos.

`./mvnw -B -ntp clean verify` passou com 23 testes. A validação no Chromium com o JAR e a cópia do SQLite conferiu abertura e foco do detalhe, os oito grupos do resumo, as 1.002 linhas do relatório detalhado de dez/2003 a jan/2004, a indicação de dez/2003 ausente e dez/2004 processado com zero em Outros Pagamentos. Uma falha injetada na segunda página bloqueou a impressão até a nova tentativa, que completou o relatório e gerou um PDF em memória.

#### Navegação dos indicadores e grupos de evolução para lançamentos

Na retomada seguinte (`8701b5a`), os quatro indicadores (`Lançamentos`, `Valor bruto`, `Descontos` e `Valor líquido`) e as linhas da tabela **Evolução por mês, bloco e modalidade** passaram a abrir diretamente a lista de pagamentos com os filtros correspondentes:

- Selecionar um grupo de evolução filtra a lista de pagamentos para aquela competência (`de`/`ate`), modalidade, bloco e tipo de repasse, preservando o município ou Fundo Estadual (`AL`) do recorte consultado, exibe uma barra de escopo com botão **Mostrar todos do recorte**, move o foco para o título de pagamentos e mantém a paginação (`Carregar mais`) e o modal de detalhe restritos ao grupo ativo.
- Selecionar qualquer indicador restaura a lista de pagamentos para o recorte completo consultado, limpa o destaque de grupo e move o foco para a lista. Requisições anteriores da lista são canceladas via `AbortController` ao trocar de seleção.
- `./mvnw -B -ntp clean verify` passou com **24 testes**, zero falhas, erros ou ignorados, incluindo teste de integração cobrindo a navegação por grupo em Alagoas, Fundo Estadual (`AL`) e município específico (`2700102`), inclusive com `Sem bloco informado pelo FNS`.
- A validação no Chromium com o JAR e uma cópia íntegra da base padrão (`PRAGMA integrity_check = ok`, `foreign_key_check` vazio) confirmou: `dez/2003–jan/2004` em Alagoas (1.002 lançamentos, 8 grupos, grupo Outros Pagamentos com 24 lançamentos, grupo de 104 lançamentos com `Carregar mais` e detalhe por teclado, retorno via indicador `Valor líquido`, relatório resumido, detalhado de 1.002 linhas e PDF válido), Fundo Estadual `AL` em `jan–fev/2004` (75 lançamentos, seleção direta na linha preservando `AL` e retorno via `Valor bruto`), Maceió (`2704302`) em `jul/2025` com filtros combinados de 2 modalidades, 2 blocos e 2 tipos de repasse (67 lançamentos, grupo `Sem bloco informado pelo FNS` com 22 lançamentos e retorno por **Mostrar todos do recorte**) e `dez/2004` em Outros Pagamentos (mês coberto com zero lançamentos).

#### Fechamento do Back-End e Contrato para o Front-End (`f1355fb`)

Por direcionamento do usuário, o foco voltou 100% ao encerramento do back-end para que o front-end seja construído em frente própria consumindo a API local:

- **Novos recursos da API:** `id` estável em `LinhaRepasse` e rota `GET /api/repasses/{id}`; busca textual (`busca`) e ordenação (`ordenarPor`, `direcao`) em consultas; ranking/agrupamento municipal em `GET /api/resumo/municipios`; exportação streaming UTF-8 com BOM e proteção contra fórmulas em `GET /api/repasses/exportar.csv`; comparação lado a lado de períodos ou municípios em `GET /api/comparacao`; inventário consolidado de fontes com aviso explícito de cobertura parcial da CGU em `GET /api/fontes`; suporte a CORS local seguro (`--origem-permitida`, somente loopback `localhost`/`127.0.0.1` + preflight `OPTIONS 204`).
- **Build e validação:** `./mvnw -B -ntp clean verify` passou com **26 testes**, zero falhas, erros ou ignorados. Todos os endpoints foram verificados no JAR em execução sobre cópia íntegra da base padrão (452.922 repasses em 552 competências): `/api/fontes`, `/api/resumo/municipios` (103 entidades em jul/2025 FAF somando exatamente R$ 417.938.695,18), `/api/repasses/{id}`, `busca=805483`, `/api/repasses/exportar.csv` (24 linhas + cabeçalho em jan/2004 Outros), `/api/comparacao` (períodos e municípios) e CORS (`204`/`200` para origem local permitida e `403` para origem externa).
- **Entrega organizada para o Front-End:** publicado [CONTRATO-API-FRONTEND.md](../CONTRATO-API-FRONTEND.md) com guia de execução/CORS, mapa de recursos prontos, regras de domínio, catálogo completo com exemplos reais e tipos TypeScript.

Exportação CSV e comparação entre períodos ou municípios ficam para etapa posterior. A série complementar da CGU segue com cobertura parcial. Os papéis e os demais critérios de conferência estão nas fichas de [Engenharia Java](Engenharia%20Java/README.md), [Engenharia de Dados](Engenharia%20de%20Dados/README.md), [DevOps](DevOps/README.md) e [QA](QA/README.md).

## Desafios que merecem acompanhamento

- **Histórico do FNS.** As classificações de bloco variam por ano. A lista dos filtros deve refletir os rótulos registrados na base, inclusive os históricos.
- **Cobertura e totais.** Um mês sem pagamentos após uma consulta concluída é diferente de um mês que ainda não foi carregado. Dashboard e relatório precisam refletir essa diferença.
- **Volume da primeira carga.** A coleta precisa passar pelas entidades de cada modalidade. A gravação por mês e modalidade permite retomar depois de uma interrupção.
- **Beneficiários de Outros Pagamentos.** A fonte inclui beneficiários pessoas físicas e jurídicas vinculados a municípios. Por decisão do usuário, a aplicação preserva e expõe os nomes e os dados bancários que o FNS fornece para conferência pública dos repasses.
- **Disponibilidade do portal.** A fonte é o serviço que alimenta a Consulta Detalhada. Mudanças de campos ou falhas de rede precisam aparecer no status da atualização. A última base válida permanece consultável.
