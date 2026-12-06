# Levantamento técnico do FNS Repasses

O FNS Repasses reúne um painel no navegador, uma API local em Java e uma base SQLite para consultar pagamentos publicados pelo FNS para Alagoas. A leitura dos períodos já gravados funciona sem conexão com o portal. A atualização consulta a fonte oficial pela internet. [Status do projeto](../status.md) · [Passagem do Projeto](Passagem%20do%20Projeto.md)

## Requisitos e implementação

| Requisito | Como o sistema atende |
| --- | --- |
| Período selecionável | Qualquer ano oferecido pela Consulta Detalhada do FNS. O catálogo consultado em 5 de dezembro de 2026 apresenta 1998 a 2026. O usuário pode pedir anos inteiros, como 2004 a 2026, ou meses de início e fim, como abril de 2024 a agosto de 2026. [Catálogo de anos do FNS](https://consultafns.saude.gov.br/recursos/anos) |
| Carga inicial e cobertura | A carga de referência cobre 276 competências em cada modalidade, de jan/2004 a dez/2026. A primeira entrega de Fundo a Fundo cobriu jan/2020 a dez/2026, com 136.497 lançamentos. O mês em curso reflete os pagamentos publicados até a atualização registrada. [Situação da base](../status.md#cobertura-da-base-de-refer%C3%AAncia) |
| Abrangência | Os 102 municípios de Alagoas e o Fundo Estadual de Saúde. O código `AL` identifica o Fundo Estadual nos filtros. |
| Pagamentos | Fundo a Fundo e Outros Pagamentos da Consulta Detalhada do FNS. O filtro mensal usa o mês do pagamento. Os campos de competência e parcela ficam nos detalhes. |
| Blocos | A lista de filtros acompanha as classificações do período. Exemplos históricos incluem Atenção Básica, Assistência Farmacêutica e Investimento. Manutenção e Estruturação permanecem separadas. Pagamentos que o FNS publica sem bloco ficam em `Sem bloco informado pelo FNS`. |
| Consultas | Relação paginada com abertura do detalhe, resumo por mês, modalidade, bloco e tipo de repasse, total geral e cobertura do recorte. A pesquisa combina modalidades, blocos e tipos de repasse. |
| Relatórios | Prévia resumida ou detalhada com filtros, totais, fonte, data e cobertura. A prévia detalhada carrega o recorte inteiro. O navegador imprime ou salva o relatório em PDF. |
| Atualização manual | O botão do painel chama a API local e acompanha o progresso. O terminal também aceita intervalo e modalidades para uma atualização escolhida pelo usuário. |
| Atualização automática | Com o serviço em execução, o agendador preenche meses faltantes e revisa os três meses mais recentes a cada 24 horas por padrão. A frequência pode ser configurada. |
| Banco local | O aplicativo cria um arquivo SQLite e leva consigo o driver no JAR. O ambiente de execução precisa de Java 17 ou superior. |

## Reconhecimento da fonte

A Consulta Detalhada do FNS oferece filtros de modalidade, ano e mês, UF, município, bloco e repasse. O relatório consolidado de Alagoas permite conferir quantidades e valores. Na exportação estadual analisada, as linhas de pagamento não trazem município nem CNPJ do beneficiário. Os arquivos anuais de downloads também passaram pela avaliação. O arquivo de 2020 traz a data da última liberação para as linhas consolidadas, uma informação insuficiente para reconstruir a série mensal de pagamentos. [Consulta Detalhada do FNS](https://consultafns.saude.gov.br/#/detalhada) · [Downloads do FNS](https://portalfns.saude.gov.br/downloads/)

O coletor usa as respostas JSON que alimentam a própria Consulta Detalhada. Envia requisições HTTPS a `/recursos/consulta-detalhada/entidades` para listar as entidades e a `/recursos/consulta-detalhada/detalhe-pagamento` para recuperar seus pagamentos. Para cargas com vários meses de um ano, o coletor consulta o ano e agrupa os registros pelo mês do pagamento. Ele usa a esfera da entidade para identificar o Fundo Estadual, já que o portal pode apresentar o código de Maceió como sua sede. Os códigos e nomes municipais são conferidos com um cadastro local do IBGE. [Consulta Detalhada do FNS](https://consultafns.saude.gov.br/#/detalhada) · [Municípios de Alagoas no IBGE](https://servicodados.ibge.gov.br/api/v1/localidades/estados/27/municipios)

O seletor do FNS usa o tipo de consulta `2` para Fundo a Fundo e `3` para Outros Pagamentos. O tipo de repasse é um campo separado que vem em cada lançamento, como Municipal, Estadual ou Outros. Ao selecionar vários valores em um filtro, a consulta considera qualquer um deles. Ao combinar filtros diferentes, aplica todos ao mesmo tempo. A soma parte dos lançamentos que atendem aos filtros selecionados.

O FNS muda as classificações de bloco ao longo da série. O coletor conserva o código e o rótulo publicados para cada lançamento. `GET /api/opcoes` aceita os filtros do recorte para listar os rótulos encontrados naquela seleção. O painel carrega as opções do cadastro e dos dados locais ao abrir.

## Do FNS até a consulta local

1. O agendador, o terminal ou a API solicita um intervalo. Uma trava por arquivo SQLite controla a concorrência entre atualizações.
2. O coletor lista entidades e solicita os pagamentos de cada uma. Quando o FNS anuncia várias páginas, o coletor pede uma página única com o total informado e verifica a contagem. As consultas têm limite de concorrência, tempo máximo de espera e novas tentativas para falhas transitórias.
3. O tratamento padroniza espaços, nomes e códigos de municípios, datas das ordens bancárias e nomes dos blocos. Valores brutos, descontos e líquidos usam centavos inteiros no SQLite. Os detalhes preservam a ordem bancária, a ação e a competência quando esses campos estão disponíveis.
4. Ao concluir a leitura de um mês para uma modalidade, a aplicação substitui esse conjunto em uma transação. Repetir a importação mantém os registros sem duplicar a carga. Uma falha preserva a versão anterior do período afetado e os períodos já gravados.
5. A API consulta a base local durante a atualização. `/api/cobertura` lista as competências gravadas. `/api/cobertura/recorte` divide o período e as modalidades pesquisadas entre competências ausentes e gravadas. Um mês consultado com zero pagamentos consta como gravado.

### Reconciliação do detalhamento por entidade

Na consulta estadual de jan/2004 e fev/2004, o FNS apresenta em uma única linha a soma de 102 parcelas que aparecem separadas nas consultas municipais. A API de origem também devolveu uma ocorrência da parcela de Maceió na consulta do Fundo Estadual. O coletor preserva o detalhamento municipal, identifica a sobreposição e retira a ocorrência correspondente do Fundo Estadual, respeitando a multiplicidade das linhas. [Coletor do FNS](../Projeto%20FNS%20Repasses/src/main/java/br/gov/fnsrepasses/fonte/FonteConsultaDetalhada.java)

Na cópia reimportada, Fundo a Fundo de jan/2004 ficou com 978 lançamentos e R$ 26.485.051,19 líquidos. Fev/2004 ficou com 988 lançamentos e R$ 25.439.365,39 líquidos. Os valores coincidiram com a consulta estadual. A recarga seletiva confirmou 33 competências e foi aplicada à base padrão. A revisão registra a paginação instável, as amostras e os períodos reprocessados. [Evidências da revisão](Continuidade%20do%20Projeto.md#revis%C3%A3o-da-entrega)

## Infraestrutura e tecnologias

| Componente | Tecnologia e operação |
| --- | --- |
| Aplicação | Java 17 como versão mínima. O servidor HTTP e o cliente HTTPS usam bibliotecas do próprio Java. |
| Formato | A API e a fonte do FNS usam JSON. Jackson faz a leitura e a escrita. |
| Banco | SQLite por meio do driver SQLite JDBC. O arquivo padrão é `dados/fns-repasses.sqlite`. O modo WAL permite ler enquanto a aplicação grava um mês. |
| Execução | Um processo Java na máquina do usuário. A API escuta em `127.0.0.1:8765` por padrão. A primeira sincronização e as atualizações precisam de internet. |
| Compilação | Maven Wrapper baixa o Maven e as dependências para a pasta do projeto na primeira compilação. O comando de empacotamento gera `target/fns-repasses.jar` com as dependências do aplicativo. |
| Qualidade | JUnit 5 cobre atualização manual e automática, filtros, paginação, transações, concorrência, cobertura e reimportação. O build publicado passou com 23 testes. Os fluxos do painel foram conferidos no Chromium com o JAR e uma cópia da base. |

## Operação e recuperação

- A API mantém o progresso da última atualização da sua sessão. O comando de atualização exibe o progresso no terminal. A cobertura de cada mês e sua data de importação ficam gravadas no SQLite e aparecem de novo após reiniciar.
- Em caso de falha, localize o período na mensagem de atualização ou na cobertura. A carga automática tenta preencher as lacunas da faixa padrão. Para retomar pelo terminal, informe o período e a modalidade. Se a consulta anual exceder o limite de uma página, execute o mês isoladamente.
- Para conferir uma segunda base, gere uma cópia consistente com `.backup` e inicie o JAR com `--banco`, outra `--porta` e `--intervalo-minutos 0`. [Procedimento de DevOps](DevOps/README.md#confer%C3%AAncia-com-uma-c%C3%B3pia-do-sqlite)

## Fonte alternativa mensal já validada

O Portal da Transparência da CGU oferece ZIPs mensais de Transferências, com competência `AAAA-MM`, município do favorecido, órgão e Unidade Gestora, identificação do favorecido e valor. A amostra de julho de 2025 identifica a UG `257001` como Diretoria Executiva do Fundo Nacional de Saúde, e a seleção `UF=AL + UG=257001` deu 1.094 linhas.

O back-end grava essa fonte nas tabelas `fonte_cgu_mensal` e `transferencia_cgu_mensal` e atende `GET /api/transferencias-cgu`. O endpoint mensal pode filtrar por município via nome ou código SIAFI, além de `municipio=AL` para linhas estaduais. O JSON original com as 36 colunas é preservado para auditoria. A integração não transforma código SIAFI em IBGE nem converte ação orçamentária em bloco FNS.

A CGU fornece uma agregação mensal por favorecido e atributos orçamentários. Sua série usa `/api/transferencias-cgu`. Os totais, blocos e ordens bancárias da série de pagamentos vêm da Consulta Detalhada do FNS. A cobertura CGU em SQLite é parcial, com jan/2020 a mar/2022 e jul/2025.

**Procedência e teste local:** [download oficial CGU para jul/2025](https://portaldatransparencia.gov.br/download-de-dados/transferencias/202507), [dicionário](https://portaldatransparencia.gov.br/dicionario-de-dados/recursos-transferidos). Depois da carga, as 1.094 linhas e 37.884.073.405 centavos coincidiram com uma leitura independente do CSV no ZIP. A chamada de API local entregou o mesmo total, e `integrity_check`/`foreign_key_check` passaram.

Em uma verificação anterior, a rota `/recursos/anos` expirou em uma tentativa local. A consulta voltou a responder nas cargas e amostras posteriores. A aplicação mantém os pagamentos gravados por mês e modalidade para permitir consulta local entre as atualizações. [Histórico das verificações](Continuidade%20do%20Projeto.md)

## Desafios e como foram tratados

| Desafio | Decisão técnica |
| --- | --- |
| A consulta consolidada pode condensar parcelas e a paginação pode repetir ocorrências | Consultar por entidade para preservar o município, conferir o agregado estadual e validar a contagem em uma página única quando o FNS anunciar várias páginas. |
| Alguns pagamentos chegam sem bloco | Preservar os valores em uma categoria própria. O caso identificado em Cajueiro, em março de 2022, tem R$ 3.000.000,00 líquidos e código de bloco `0` com nome vazio na fonte. |
| A primeira carga percorre vários anos e pode demorar | Consultar o histórico em grupos anuais e gravar mês a mês. Cobertura e progresso ajudam a localizar a lacuna para retomar. |
| As classificações mudam entre anos | Preservar o nome e o código de cada período. Oferecer os blocos do recorte nos filtros e no relatório. |
| O portal pode falhar ou alterar a resposta | Validar campos essenciais, paginação e período antes da gravação. O calendário de atualização revisa meses recentes. Um intervalo antigo pode ser recarregado pelo terminal ou pela API. |
| Competência e pagamento podem cair em meses diferentes | Indexar pela data mensal de pagamento usada na consulta e manter a competência como informação do lançamento. |

## Interface e empacotamento

O painel servido em `/` apresenta filtros, totais, evolução mensal e uma lista com os detalhes de cada pagamento. **Preparar relatório** gera a prévia resumida ou detalhada. A prévia detalhada compara a cobertura antes e depois da leitura das páginas para detectar uma atualização durante o carregamento. Em caso de falha, a impressão fica indisponível até uma nova preparação bem-sucedida. O botão de atualização chama `POST /api/atualizacoes`, e a tela acompanha o andamento com `GET /api/atualizacoes`. [Painel](../Projeto%20FNS%20Repasses/src/main/resources/web/index.html)

O JAR exige Java 17 ou superior e atende o painel em uma porta local. A navegação dos indicadores aos lançamentos, a exportação CSV, a comparação entre períodos ou municípios e o formato de um eventual instalador desktop são temas de etapas posteriores. [Estado e pendências](../status.md#pend%C3%AAncias-e-limites-desta-etapa)

Os comandos, contratos de API e registros de entrega estão nas referências da equipe. [Guia de execução e API](../Projeto%20FNS%20Repasses/README.md) · [Continuidade do Projeto](Continuidade%20do%20Projeto.md) · [Índice do Time Backend](README.md)
