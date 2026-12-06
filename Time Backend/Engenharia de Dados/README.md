# Engenharia de Dados

O subagente de Engenharia de Dados investigou a fonte oficial, implementou o coletor Java e reuniu referências para conferir a carga. O código está em [FonteConsultaDetalhada.java](../../Projeto%20FNS%20Repasses/src/main/java/br/gov/fnsrepasses/fonte/FonteConsultaDetalhada.java).

## Coleta e tratamento

A Consulta Detalhada do FNS fornece dados estruturados em JSON. A listagem paginada de entidades identifica o município, a esfera e o documento de cada destinatário. O coletor usa esses dados para solicitar os pagamentos por entidade. O relatório estadual em XLS oferece os totais de conferência, mas a identificação do município aparece somente no cabeçalho dos relatórios individuais. Os arquivos anuais do portal informam a data da última liberação e agregam valores, o que impede reconstruir os meses de pagamento a partir deles. [Consulta Detalhada do FNS](https://consultafns.saude.gov.br/#/detalhada) · [Downloads do FNS](https://portalfns.saude.gov.br/downloads/)

O coletor usa `anoPagamento` e `mesPagamento` para montar a partição mensal e conserva a competência ou parcela nos detalhes. Ele associa os municípios pelos códigos do IBGE e identifica o Fundo Estadual pela esfera da entidade, mesmo quando a consulta oficial usa o código de Maceió para a sede. Os blocos de Manutenção e Estruturação permanecem separados, e o tipo de repasse acompanha cada pagamento. [Cadastro de municípios do IBGE](https://servicodados.ibge.gov.br/api/v1/localidades/estados/27/municipios)

Quando uma execução pede vários meses de um ano, o coletor baixa os pagamentos daquele ano e reparte os registros em memória. Antes de entregar os meses ao banco, confere a paginação, a UF, a modalidade Fundo a Fundo, a data de pagamento e a precisão dos valores em centavos. Um teste local com respostas reais arquivadas confirmou a reutilização da consulta anual e a recuperação após uma resposta HTTP 429 com data no cabeçalho de nova tentativa.

O FNS também publica pagamentos com o campo de bloco em branco. Esses registros ficam em `Sem bloco informado pelo FNS`, separados de Manutenção e Estruturação. O código original permanece nos detalhes quando fornecido. A ordem bancária 805483 de Cajueiro, de 9 de março de 2022, é um exemplo. O JSON informa código 0 e nome vazio. A planilha municipal inclui os R$ 3.000.000,00 líquidos com a coluna de bloco vazia, e a consulta filtrada pelo bloco de Manutenção exclui essa ordem. [Consulta Detalhada do FNS](https://consultafns.saude.gov.br/#/detalhada)

## Referências para conferência

Os totais abaixo vêm da exportação oficial da Consulta Detalhada, filtrada para Fundo a Fundo em Alagoas, com todos os municípios, o Fundo Estadual e ambos os blocos. As amostras foram capturadas em 5 de dezembro de 2026. [Consulta Detalhada do FNS](https://consultafns.saude.gov.br/#/detalhada)

| Mês de pagamento | Registros | Manutenção | Estruturação | Bruto | Desconto | Líquido |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Janeiro de 2020 | 664 | 662 | 2 | R$ 102.032.448,20 | R$ 5.541.348,06 | R$ 96.491.100,14 |
| Julho de 2025 | 2.344 | 2.321 | 23 | R$ 421.262.806,39 | R$ 3.324.111,21 | R$ 417.938.695,18 |
| Dezembro de 2026 | 139 | 139 | 0 | R$ 33.422.257,23 | R$ 0,00 | R$ 33.422.257,23 |

Janeiro de 2020 foi reconciliado com a base SQLite. A contagem e os três totais monetários coincidiram, e a base continha os 102 municípios e o Fundo Estadual. Julho de 2025 foi conferido também pela consulta JSON estadual, que retornou a mesma contagem e os mesmos totais da planilha. Dezembro de 2026 é uma referência parcial, com ordens bancárias até 4 de dezembro no arquivo capturado. [Consulta Detalhada do FNS](https://consultafns.saude.gov.br/#/detalhada)

## Modalidades e histórico disponíveis no FNS

O catálogo de anos da Consulta Detalhada, consultado em 5 de dezembro de 2026, lista de 1998 a 2026. A disponibilidade de um ano no catálogo permite consultá-lo. Um mês pode ter resultado vazio, como janeiro de 1998 para Fundo a Fundo em Alagoas na amostra consultada. [Catálogo oficial de anos do FNS](https://consultafns.saude.gov.br/recursos/anos)

O coletor aceita Fundo a Fundo, código `2`, e Outros Pagamentos, código `3`. Confere o indicador Fundo a Fundo informado em cada pagamento, `S` ou `N`, conforme a modalidade. O tipo de repasse que acompanha a linha continua independente. Cada modalidade tem suas próprias partições e seus dados anuais em memória pertencem à consulta que os gerou. [Modalidades no FNS em 2004](https://consultafns.saude.gov.br/recursos/tipos-consulta/2004) · [Modalidades no FNS em 2026](https://consultafns.saude.gov.br/recursos/tipos-consulta/2026)

Outros Pagamentos inclui beneficiários privados e públicos vinculados a um município de Alagoas. A consulta oficial pode incluir CPF e CNPJ para identificar a entidade. Por decisão do usuário, a aplicação preserva na base e na API o documento, o nome e os dados bancários que a fonte publica, também para pessoas físicas. Os valores de teste da suíte são fictícios. A exportação do FNS permanece a fonte de referência para confirmar os campos e os pagamentos.

Os blocos históricos usam os nomes e códigos daquele período. Em janeiro de 2004, as amostras das duas modalidades retornaram o bloco de código `2`, Média e Alta Complexidade Ambulatorial e Hospitalar. O catálogo daquele ano também inclui Atenção Básica, Vigilância em Saúde, Assistência Farmacêutica, Gestão do SUS e Investimento. [Blocos de Fundo a Fundo no FNS em 2004](https://consultafns.saude.gov.br/recursos/blocos/faf?ano=2004)

| Mês de pagamento | Modalidade | Registros | Bruto | Desconto | Líquido |
| --- | --- | ---: | ---: | ---: | ---: |
| Janeiro de 2004 | Fundo a Fundo | 877 | R$ 27.462.968,22 | R$ 977.917,03 | R$ 26.485.051,19 |
| Janeiro de 2004 | Outros Pagamentos | 24 | R$ 325.079,98 | R$ 0,00 | R$ 325.079,98 |
| Julho de 2025 | Outros Pagamentos | 114 | R$ 8.980.354,22 | R$ 0,00 | R$ 8.980.354,22 |

Os totais desta tabela vieram da consulta JSON estadual. Dos 114 registros de Outros Pagamentos em julho de 2025, 105 eram privados e tinham o bloco em branco. Os outros nove eram municipais no bloco de Manutenção. [Consulta Detalhada do FNS](https://consultafns.saude.gov.br/#/detalhada)

## Download anual e estratégia de carga

No print enviado em 5 de dezembro de 2026, a tela `consultafns.saude.gov.br/#/detalhada` aparecia parada em “Aguarde”. Esse registro descreve a tentativa anterior; o host voltou a responder e a importação mensal foi completada, conforme as seções “Reteste” e “Carga histórica FNS 2004–2026” abaixo. Os arquivos anuais vieram do host oficial `portalfns.saude.gov.br/downloads/`.

O CSV 2020 e o XLSX 2025 foram carregados no SQLite local por `ImportadorAnualFns`. A ingestão grava origem, ano de referência, arquivo, SHA-256 e horário de carga em `fonte_anual`, e as linhas em `repasse_anual`. As tabelas mensais `cobertura` e `repasse` seguem isoladas. Para alimentar uma série mensal e calcular totais anuais confiáveis, deve-se importar cada arquivo/consulta com competência identificada (mês + município + modalidade + bloco) e então agregar as linhas mensais; não inferir meses da data da última liberação nem misturar a soma anual publicada com lançamentos.

Resultados SQLite conferidos por consulta direta após a importação:

| Arquivo / ano de referência | Linhas AL | Municípios | Blocos | Bruto (centavos) | Líquido (centavos) |
| --- | ---: | ---: | ---: | ---: | ---: |
| `repasse-faf-2020.csv` / 2020 | 2.206 | 102 | 2 | 226.147.156.817 | 219.494.439.833 |
| `repasse-faf-2025.xlsx` / 2025 | 2.487 | 102 | 2 | 409.180.973.799 | 401.748.594.677 |

O teste automatizado também garante que a reimportação de um arquivo idêntico não duplica a fonte e que a ingestão anual não cria pagamentos mensais. `PRAGMA integrity_check` respondeu `ok`. As fontes locais e o banco de validação permanecem excluídos do Git.

## Reteste da Consulta Detalhada FNS — 5 de dezembro de 2026

Após o usuário informar que o serviço voltou, validei a página e a rota JSON do coletor: `curl --connect-timeout 5 --max-time 15 -sS -L ... https://consultafns.saude.gov.br/` retornou HTTP 200 (0,907 s); `/recursos/anos` retornou HTTP 200 (0,543 s). Executei a importação real por entidade para Outros Pagamentos em `2004-01` e `2025-07`.

| Competência | Registros | Bruto | Desconto | Líquido | Referência | Resultado |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| 2004-01 | 24 | R$ 325.079,98 | R$ 0,00 | R$ 325.079,98 | 24 / R$ 325.079,98 | Confere |
| 2025-07 | 114 | R$ 8.980.354,22 | R$ 0,00 | R$ 8.980.354,22 | 114 / R$ 8.980.354,22 | Confere |

Conferi contagens e somas diretamente em `repasse`; `cobertura` marca os registros com a fonte `FNS — Consulta Detalhada`. Todos os registros preservam nome da entidade, CPF/CNPJ da entidade, banco, agência, conta, ordem/data bancária e código de bloco. Em 2025-07 há 4 CPFs e 110 CNPJs; os 4 registros CPF têm todos esses campos preenchidos. A repetição integral da importação de 2025-07 deixou a base em 114 linhas e R$ 8.980.354,22, sem duplicação. Integridade SQLite `ok`, verificação de chaves estrangeiras vazia.

O FNS devolveu `codigoBloco=0` em 105 pagamentos de 2025-07, preservados como “Sem bloco informado pelo FNS”; 9 vieram com bloco Manutenção. Não atribuí classificação aos registros sem bloco informado.

## Alternativa mensal CGU testada

O acesso local a `consultafns.saude.gov.br/recursos/anos` expirou com timeout TCP na porta 443 (curl 28, 5.006 s); a tela mostrada pelo usuário ficou carregando. Isso não muda o método primário quando o serviço voltar: o coletor `FonteConsultaDetalhada` continua consultando as modalidades mês a mês, e o SQLite continua sendo a base das telas. Em paralelo, a página de downloads da [CGU](https://portaldatransparencia.gov.br/download-de-dados/transferencias) publica ZIP por mês e o [dicionário de dados](https://portaldatransparencia.gov.br/dicionario-de-dados/recursos-transferidos) declara Ano/Mês, município favorecido, órgão/UG, favorecido e valor.

Baixei julho de 2025 por `https://portaldatransparencia.gov.br/download-de-dados/transferencias/202507`. O arquivo oferece valores mensais por beneficiário e rubricas orçamentárias, com identificação da UG `257001` (Diretoria Executiva do FNS). Na amostra AL/UG 257001, o CSV tem 1.094 linhas, 120 documentos de favorecidos e 102 municípios nomeados. O valor direto do CSV somou 37.884.073.405 centavos. O SQLite devolveu a mesma contagem e soma após importar.

Essa fonte é granular por competência mensal e oferece linhas agregadas por favorecido/dimensões orçamentárias. Não equivale às linhas de pagamento da Consulta FNS: não tem ordem/data bancária nem bloco FNS. Não inferir classes ou valores faltantes por aproximação e não mesclar com FNS/anuais. A API REST da CGU pode fazer consultas mensais por órgão, tipo, UF e código IBGE, mas exige cadastro de e-mail e token; o download mensal aberto não pediu credencial. [Documentação oficial da API CGU](https://portaldatransparencia.gov.br/api-de-dados)

## Carga histórica FNS 2004–2026

Com a Consulta Detalhada respondendo novamente, ampliei as cargas para toda a faixa operacional 2004–2026. Outros Pagamentos tem 276/276 partições mensais, 63.724 linhas e R$ 838.669.620,29 líquidos; Fundo a Fundo tem 276/276 partições, 389.227 linhas, bruto R$ 36.343.744.340,80, descontos R$ 1.136.811.060,52 e líquido R$ 35.206.933.280,28. SQLite: integridade `ok`, sem violações de chaves estrangeiras. As fontes anuais e CGU continuam isoladas dessas tabelas.

O coletor encontrou sete entidades de 2018 com esfera administrativa vazia. A fonte trazia código IBGE válido, `tipoDirigente=Prefeito(a)`, `federal=false` e `esferaEstadual=false`; o código preenche esfera municipal somente nesse padrão e possui teste automatizado. As entidades têm CPF e nome divulgado, que permanecem preservados junto aos dados bancários dos pagamentos.

Ainda há uma diferença a reconciliar para Fundo a Fundo jan/2004: consulta estadual vazia de município/CNPJ → 877 linhas e `valorLiquidoGeral` R$ 26.485.051,19; soma das consultas por entidade no SQLite → 979 linhas e R$ 26.554.489,61. Consulta direta municipal de Água Branca → 8 linhas/R$ 55.948,79, igual ao SQLite. Não declarar o total estadual FAF jan/2004 reconciliado até entender a semântica da resposta global. Outros Pagamentos jan/2004 e jul/2025 conferem integralmente com as respectivas referências. Evidências e saídas de comandos estão em [Continuidade do Projeto](../Continuidade%20do%20Projeto.md).
