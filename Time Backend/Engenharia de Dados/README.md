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
