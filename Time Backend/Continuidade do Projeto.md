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
| Ampliação do back-end | A equipe implementou Outros Pagamentos, filtros múltiplos, total combinado, opções de bloco por período e intervalo por ano ou mês. Os nove testes passaram, incluindo a migração em base de teste. A conferência ampliada com dados reais está pendente. |
| Campos de beneficiários pessoa física | Por decisão do usuário, guardar e exibir os dados que o FNS publica, incluindo nome, documento e dados bancários. O teste do conector verifica detalhes de retorno para PF e PJ. |
| Próxima etapa de produto | Conectar a interface à API aprovada, começando pela busca, pelo dashboard e pela prévia do relatório imprimível. |

## Ponto de retomada

1. Consultar as fichas de [Engenharia Java](Engenharia%20Java/README.md), [Engenharia de Dados](Engenharia%20de%20Dados/README.md), [DevOps](DevOps/README.md) e [QA](QA/README.md) para ver a última entrega de cada responsável e os testes executados.
2. Empacotar a versão ampliada com `./mvnw -B -ntp package` na pasta do projeto e confirmar a versão do SQLite. O banco principal contém os 84 meses Fundo a Fundo. A migração foi validada em teste e a conferência com o banco principal deve manter essa cobertura.
3. Conferir janeiro de 2004 e julho de 2025, incluindo Outros Pagamentos. Ainda não foi executada a conferência ampliada na base local. A atualização admite `atualizar --de 2004-01 --ate 2004-01` para as duas modalidades e `atualizar --de 2025-07 --ate 2025-07 --tipo-consulta 3` para Outros Pagamentos. Depois, consultar `/api/totais?de=2004-01&ate=2004-01&tipoConsulta=2&tipoConsulta=3` para testar a soma.
4. Usar o contrato da API e o levantamento técnico para detalhar as telas e o modelo dos relatórios na próxima etapa.

## Desafios que merecem acompanhamento

- **Histórico do FNS.** As classificações de bloco variam por ano. A lista dos filtros deve refletir os rótulos registrados na base, inclusive os históricos.
- **Cobertura e totais.** Um mês sem pagamentos após uma consulta concluída é diferente de um mês que ainda não foi carregado. Dashboard e relatório precisam refletir essa diferença.
- **Volume da primeira carga.** A coleta precisa passar pelas entidades de cada modalidade. A gravação por mês e modalidade permite retomar depois de uma interrupção.
- **Beneficiários de Outros Pagamentos.** A fonte inclui beneficiários pessoas físicas e jurídicas vinculados a municípios. Por decisão do usuário, a aplicação preserva e expõe os nomes e os dados bancários que o FNS fornece para conferência pública dos repasses.
- **Disponibilidade do portal.** A fonte é o serviço que alimenta a Consulta Detalhada. Mudanças de campos ou falhas de rede precisam aparecer no status da atualização. A última base válida permanece consultável.
