# Continuidade do Projeto FNS Repasses

Este documento registra o escopo, as decisões e o ponto de retomada do trabalho. A arquitetura e a operação estão no [Levantamento Técnico](Levantamento%20T%C3%A9cnico.md). Os comandos de compilação e de uso da API estão no [README do projeto](../Projeto%20FNS%20Repasses/README.md).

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
| Próxima etapa de produto | Conectar a interface à API aprovada, começando pela busca, pelo dashboard e pela prévia do relatório imprimível. |

## Ponto de retomada

- Decisão aprovada: manter downloads anuais oficiais em tabelas SQLite próprias, separados dos pagamentos mensais. Os arquivos foram obtidos da página oficial de downloads do Portal FNS (`portalfns.saude.gov.br/downloads/`), não da tela de Consulta Detalhada (`consultafns.saude.gov.br`). A tela mostrada pelo usuário permanece no estado “Aguarde”; isso indica que a consulta da página não terminou no navegador, mas não comprova indisponibilidade geral do portal.
- Implementado: esquema v3 com `fonte_anual` e `repasse_anual`, preservando ano de referência, nome do arquivo, SHA-256, data de importação e valores em centavos. A ingestão aceita CSV e XLSX, filtra Alagoas, preserva bloco e campos publicados, e é idempotente para o mesmo arquivo. A API oferece `GET /api/repasses-anuais?ano=2020&municipio=270010&bloco=Manutenção`. Os endpoints e tabelas mensais continuam separados e preparados para carga mensal via cliente JSON ou importação local futura.
- Arquivos oficiais baixados, mantidos localmente e ignorados pelo Git: `Projeto FNS Repasses/dados/fontes/repasse-faf-2020.csv` (38 MB) e `repasse-faf-2025.xlsx` (15 MB). Importação feita em `Projeto FNS Repasses/dados/anual-fns.sqlite`, também fora do versionamento.
- Validação local executada: 2020 = 2.206 linhas de AL, 102 municípios, 2 blocos, bruto R$ 2.261.471.568,17 e líquido R$ 2.194.944.398,33; 2025 = 2.487 linhas de AL, 102 municípios, 2 blocos, bruto R$ 4.091.809.737,99 e líquido R$ 4.017.485.946,77. `PRAGMA integrity_check` retornou `ok`. Esses são agregados anuais e não devem ser somados com lançamentos mensais do mesmo período.
- Verificação automatizada: `./mvnw -B -ntp clean verify` passou com 10 testes, zero falhas, zero erros e zero ignorados. O teste anual verifica recorte AL, conversão de moeda para centavos, metadados de origem/período, importação idempotente e isolamento das tabelas mensais.
- O site de consulta mostrado no print fica indefinidamente em “Aguarde” no navegador do usuário. A importação anual já funciona; a validação em nível de lançamento mensal para Outros Pagamentos (jan/2004 e jul/2025) permanece pendente até o endpoint oficial ou arquivo mensal ser acessível.

1. Consultar as fichas de [Engenharia Java](Engenharia%20Java/README.md), [Engenharia de Dados](Engenharia%20de%20Dados/README.md), [DevOps](DevOps/README.md) e [QA](QA/README.md) para ver a última entrega de cada responsável e os testes executados.
2. Build e testes desta versão foram executados com `./mvnw -B -ntp clean verify` em 5 de dezembro de 2026: `BUILD SUCCESS`, 10 testes, zero falhas/erros/ignorados. Repetir após novas alterações.
3. Quando a Consulta Detalhada responder, conferir janeiro de 2004 e julho de 2025, incluindo Outros Pagamentos: `atualizar --de 2004-01 --ate 2004-01 --tipo-consulta 2 --tipo-consulta 3` e `atualizar --de 2025-07 --ate 2025-07 --tipo-consulta 3`. Conferir `/api/totais?de=2004-01&ate=2004-01&tipoConsulta=2&tipoConsulta=3`. Referências previamente registradas: jan/2004 Outros Pagamentos = 24 lançamentos e líquido R$ 325.079,98; jul/2025 = 114 lançamentos e líquido R$ 8.980.354,22. A tela de consulta observada agora não concluiu o carregamento; não afirmar que essa validação foi repetida neste ciclo.
4. Usar o contrato da API e o levantamento técnico para detalhar as telas e o modelo dos relatórios na próxima etapa.

## Desafios que merecem acompanhamento

- **Histórico do FNS.** As classificações de bloco variam por ano. A lista dos filtros deve refletir os rótulos registrados na base, inclusive os históricos.
- **Cobertura e totais.** Um mês sem pagamentos após uma consulta concluída é diferente de um mês que ainda não foi carregado. Dashboard e relatório precisam refletir essa diferença.
- **Volume da primeira carga.** A coleta precisa passar pelas entidades de cada modalidade. A gravação por mês e modalidade permite retomar depois de uma interrupção.
- **Beneficiários de Outros Pagamentos.** A fonte inclui beneficiários pessoas físicas e jurídicas vinculados a municípios. Por decisão do usuário, a aplicação preserva e expõe os nomes e os dados bancários que o FNS fornece para conferência pública dos repasses.
- **Disponibilidade do portal.** A fonte é o serviço que alimenta a Consulta Detalhada. Mudanças de campos ou falhas de rede precisam aparecer no status da atualização. A última base válida permanece consultável.
