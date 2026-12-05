# Levantamento técnico do FNS Repasses

O FNS Repasses é um back-end local para consultar pagamentos publicados pelo FNS para Alagoas. Esta etapa entrega a coleta, o tratamento, o banco local e uma API para a futura interface. Com a base preenchida, a consulta funciona sem conexão com o portal.

## Requisitos da primeira etapa

| Requisito | Como o sistema atende |
| --- | --- |
| Período selecionável | Qualquer ano oferecido pela Consulta Detalhada do FNS. O catálogo consultado em 5 de dezembro de 2026 apresenta 1998 a 2026. O usuário pode pedir anos inteiros, como 2004 a 2026, ou meses de início e fim, como abril de 2024 a agosto de 2026. [Catálogo de anos do FNS](https://consultafns.saude.gov.br/recursos/anos) |
| Carga inicial e cobertura | Fundo a Fundo já foi importado de janeiro de 2020 a dezembro de 2026, com 136.497 lançamentos. Os meses anteriores podem ser solicitados pelo usuário. O mês corrente reflete os lançamentos publicados até a última atualização. |
| Abrangência | Os 102 municípios de Alagoas e o Fundo Estadual de Saúde. O código `AL` identifica o Fundo Estadual nos filtros. |
| Pagamentos | Fundo a Fundo e Outros Pagamentos da Consulta Detalhada do FNS. O filtro mensal usa o mês do pagamento. Os campos de competência e parcela ficam nos detalhes. |
| Blocos | A lista de filtros acompanha as classificações do período. Exemplos históricos incluem Atenção Básica, Assistência Farmacêutica e Investimento. Manutenção e Estruturação permanecem separadas. Pagamentos que o FNS publica sem bloco ficam em `Sem bloco informado pelo FNS`. |
| Consultas | Relação paginada de pagamentos, resumo por mês, bloco e tipo de repasse, total geral, lista de municípios e cobertura da base. Cada consulta pode selecionar uma ou mais modalidades, blocos e tipos de repasse. |
| Atualização manual | Um comando no terminal ou um POST na API carrega o intervalo e as modalidades escolhidas. O botão da futura interface usará essa rota. |
| Atualização automática | Com o serviço em execução, o agendador preenche meses faltantes e revisa os três meses mais recentes a cada 24 horas por padrão. A frequência pode ser configurada. |
| Banco local | O aplicativo cria um arquivo SQLite e leva consigo o driver no JAR. O ambiente de execução precisa de Java 17 ou superior. |

## Reconhecimento da fonte

A Consulta Detalhada do FNS oferece filtros de modalidade, ano e mês, UF, município, bloco e repasse. O relatório consolidado de Alagoas permite conferir quantidades e valores. Na exportação estadual analisada, as linhas de pagamento não trazem município nem CNPJ do beneficiário. Os arquivos anuais de downloads também passaram pela avaliação. O arquivo de 2020 traz a data da última liberação para as linhas consolidadas, uma informação insuficiente para reconstruir a série mensal de pagamentos. [Consulta Detalhada do FNS](https://consultafns.saude.gov.br/#/detalhada) · [Downloads do FNS](https://portalfns.saude.gov.br/downloads/)

O coletor usa as respostas JSON que alimentam a própria Consulta Detalhada. Envia requisições HTTPS a `/recursos/consulta-detalhada/entidades` para listar as entidades e a `/recursos/consulta-detalhada/detalhe-pagamento` para recuperar seus pagamentos. Para cargas com vários meses de um ano, o coletor consulta o ano e agrupa os registros pelo mês do pagamento. Ele usa a esfera da entidade para identificar o Fundo Estadual, já que o portal pode apresentar o código de Maceió como sua sede. Os códigos e nomes municipais são conferidos com um cadastro local do IBGE. [Consulta Detalhada do FNS](https://consultafns.saude.gov.br/#/detalhada) · [Municípios de Alagoas no IBGE](https://servicodados.ibge.gov.br/api/v1/localidades/estados/27/municipios)

O seletor do FNS usa o tipo de consulta `2` para Fundo a Fundo e `3` para Outros Pagamentos. O tipo de repasse é um campo separado que vem em cada lançamento, como Municipal, Estadual ou Outros. Ao selecionar vários valores em um filtro, a consulta considera qualquer um deles. Ao combinar filtros diferentes, aplica todos ao mesmo tempo. A soma parte dos lançamentos que atendem aos filtros selecionados.

O FNS muda as classificações de bloco ao longo da série. O coletor conserva o código e o rótulo publicados para cada lançamento. A interface deve usar as opções do período para que o usuário possa escolher classificações históricas ou recentes com clareza.

## Do FNS até a consulta local

1. O agendador, o terminal ou a API solicita um intervalo. Uma trava por arquivo SQLite controla a concorrência entre atualizações.
2. O coletor lista entidades, percorre as páginas dos pagamentos e valida os totais da paginação. As consultas ao FNS têm limite de concorrência, tempo máximo de espera e novas tentativas para falhas transitórias.
3. O tratamento padroniza espaços, nomes e códigos de municípios, datas das ordens bancárias e nomes dos blocos. Valores brutos, descontos e líquidos usam centavos inteiros no SQLite. Os detalhes preservam a ordem bancária, a ação e a competência quando esses campos estão disponíveis.
4. Ao concluir a leitura de um mês para uma modalidade, a aplicação substitui esse conjunto em uma transação. Repetir a importação mantém os registros sem duplicar a carga. Uma falha preserva a versão anterior do período afetado e os períodos já gravados.
5. A API consulta a base local durante a atualização. A rota de cobertura indica quais meses foram importados, inclusive meses consultados que vieram sem lançamentos.

## Infraestrutura e tecnologias

| Componente | Tecnologia e operação |
| --- | --- |
| Aplicação | Java 17 como versão mínima. O servidor HTTP e o cliente HTTPS usam bibliotecas do próprio Java. |
| Formato | A API e a fonte do FNS usam JSON. Jackson faz a leitura e a escrita. |
| Banco | SQLite por meio do driver SQLite JDBC. O arquivo padrão é `dados/fns-repasses.sqlite`. O modo WAL permite ler enquanto a aplicação grava um mês. |
| Execução | Um processo Java na máquina do usuário. A API escuta em `127.0.0.1:8765` por padrão. A primeira sincronização e as atualizações precisam de internet. |
| Compilação | Maven Wrapper baixa o Maven e as dependências para a pasta do projeto na primeira compilação. O comando de empacotamento gera `target/fns-repasses.jar` com as dependências do aplicativo. |
| Qualidade | JUnit 5 cobre atualização manual e automática, filtros, paginação, transações, concorrência e reimportação. A verificação com dados reais compara amostras da base com o relatório consolidado do FNS. |

## Operação e recuperação

- A API mantém o progresso da última atualização da sua sessão. O comando de atualização exibe o progresso no terminal. A cobertura de cada mês e sua data de importação ficam gravadas no SQLite e aparecem de novo após reiniciar.
- Em caso de falha, localize o período na mensagem de atualização ou na cobertura. A carga automática tenta preencher os meses pendentes. Para retomar pelo terminal, informe o primeiro mês faltante em `atualizar --de AAAA-MM`.
- Para mover ou copiar a base, aguarde a conclusão da atualização e encerre o processo Java antes de copiar o arquivo SQLite. O novo caminho pode ser escolhido com `--banco`.

## Fonte alternativa mensal já validada

O Portal da Transparência da CGU oferece ZIPs mensais de Transferências, com competência `AAAA-MM`, município do favorecido, órgão e Unidade Gestora, identificação do favorecido e valor. A amostra de julho de 2025 identifica a UG `257001` como Diretoria Executiva do Fundo Nacional de Saúde, e a seleção `UF=AL + UG=257001` deu 1.094 linhas.

O back-end grava essa fonte nas tabelas `fonte_cgu_mensal` e `transferencia_cgu_mensal` e atende `GET /api/transferencias-cgu`. O endpoint mensal pode filtrar por município via nome ou código SIAFI, além de `municipio=AL` para linhas estaduais. O JSON original com as 36 colunas é preservado para auditoria. A integração não transforma código SIAFI em IBGE nem converte ação orçamentária em bloco FNS.

A CGU fornece uma agregação mensal por favorecido e atributos orçamentários; não contém o evento de pagamento do FNS com data/número de ordem bancária nem bloco de financiamento FNS. Por isso essa fonte é uma série alternativa e separada, não participa de `/api/repasses`, `/api/resumo` ou `/api/totais`. Ela serve para consulta mensal de transparência e não para validar o total exato da Consulta Detalhada.

**Procedência e teste local:** [download oficial CGU para jul/2025](https://portaldatransparencia.gov.br/download-de-dados/transferencias/202507), [dicionário](https://portaldatransparencia.gov.br/dicionario-de-dados/recursos-transferidos). Depois da carga, as 1.094 linhas e 37.884.073.405 centavos coincidiram com uma leitura independente do CSV no ZIP. A chamada de API local entregou o mesmo total, e `integrity_check`/`foreign_key_check` passaram.

**Disponibilidade atual da fonte FNS:** um teste local de `https://consultafns.saude.gov.br/recursos/anos` (`curl --connect-timeout 5 --max-time 10`) recebeu curl 28: `Failed to connect ... port 443 after 5006 ms: Timeout was reached`, HTTP 000. A Consulta Detalhada continua sendo a fonte primária quando voltar; a CGU não muda essa decisão. Consultas ao FNS permanecem persistidas por mês e modalidade para operar offline entre atualizações.

## Desafios e como foram tratados

| Desafio | Decisão técnica |
| --- | --- |
| A exportação consolidada perde o vínculo com o município | Consultar os pagamentos por entidade e usar a planilha estadual como referência de conferência. |
| Alguns pagamentos chegam sem bloco | Preservar os valores em uma categoria própria. O caso identificado em Cajueiro, em março de 2022, tem R$ 3.000.000,00 líquidos e código de bloco `0` com nome vazio na fonte. |
| A primeira carga percorre vários anos e pode demorar | Consultar o histórico em grupos anuais e gravar mês a mês. Cobertura e progresso ajudam a localizar a lacuna para retomar. |
| As classificações mudam entre anos | Preservar o nome e o código de cada período. Oferecer os blocos do recorte nos filtros e no relatório. |
| O portal pode falhar ou alterar a resposta | Validar campos essenciais, paginação e período antes da gravação. O calendário de atualização revisa meses recentes. Um intervalo antigo pode ser recarregado pelo terminal ou pela API. |
| Competência e pagamento podem cair em meses diferentes | Indexar pela data mensal de pagamento usada na consulta e manter a competência como informação do lançamento. |

## Interface e distribuição

Na próxima etapa, a interface precisará de filtros por período, município ou Fundo Estadual, modalidade, bloco e tipo de repasse. O dashboard mostrará totais, evolução mensal e detalhe dos grupos. O relatório oferecerá prévia, impressão e opção de salvar em PDF, com filtros, fonte e data de atualização. O botão de atualização chamará `POST /api/atualizacoes`. A tela acompanhará `GET /api/atualizacoes` e usará a cobertura para indicar os meses carregados.

O JAR desta etapa exige Java 17 ou superior. O formato de distribuição da futura aplicação desktop e a inclusão de um runtime Java no instalador dependem dos sistemas operacionais que a interface deverá atender.

Os comandos e exemplos da API estão no [README do projeto](../Projeto%20FNS%20Repasses/README.md). As funcionalidades e o ponto de retomada estão em [Continuidade do Projeto](Continuidade%20do%20Projeto.md). As entregas por função estão no [índice de Time Backend](README.md).
