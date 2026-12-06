# Status do FNS Repasses

O FNS Repasses permite consultar, em um painel local, os pagamentos registrados pelo Fundo Nacional de Saúde para os 102 municípios de Alagoas e o Fundo Estadual de Saúde. O painel consulta os dados já armazenados sem internet. A atualização depende da conexão com o FNS.

**Posição de 6 de dezembro de 2026.** **Back-End e Front-End concluídos e integrados.** A API local (Java 17 + SQLite v5) entrega consultas mensais paginadas com `id`, detalhe por ID, busca textual, 11 filtros dedicados, indicadores totais, evolução por mês/bloco/tipo, ranking por município, cobertura em 3 estados, comparação A×B, exportação CSV UTF-8 BOM, inventário de fontes e CORS local. O Front-End (`frontend/`, HTML5 + CSS3 + ES Modules sem build) entrega 5 abas unificadas, mapa coroplético oficial do IBGE com todos os **102 municípios de Alagoas** (`AL ≠ Maceió`), controles Neo-Pop customizados, responsividade Mobile (`390px`) e **6 modelos de relatórios PDF A4** com download direto em 1 clique. A base mensal cobre janeiro de 2004 a dezembro de 2026 nas duas modalidades (452.922 lançamentos em 552 competências). [README principal](README.md) · [Contrato da API](CONTRATO-API-FRONTEND.md)

## O que está disponível

| Recurso | Situação | O que o usuário pode fazer |
| --- | --- | --- |
| Pesquisa | Disponível | Consultar todos de Alagoas, um município ou o Fundo Estadual. Combinar período, data da OB, modalidade, bloco, grupo/componente, ação, tipo de repasse, esfera, CPF/CNPJ/UG, entidade, processo, proposta, portaria, ordem bancária e busca textual. |
| Indicadores e evolução mensal | Disponível | Conferir quantidade de pagamentos, valor bruto, descontos e valor líquido do recorte, com evolução por mês e classificação. Selecionar um indicador ou grupo abre diretamente os lançamentos correspondentes preservando os filtros ativos. |
| Lista de pagamentos, busca e ordenação | Disponível | Paginar lançamentos com `id` estável, buscar texto (`busca`) e ordenar (`ordenarPor`, `direcao`), além de consultar um lançamento específico por `GET /api/repasses/{id}`. |
| Ranking por município | Disponível | Agrupar totais por município e Fundo Estadual (`GET /api/resumo/municipios`) para rankings e mapas de Alagoas em uma única chamada. |
| Cobertura e inventário de fontes | Disponível | Identificar competências gravadas e ausentes por modalidade (`GET /api/cobertura/recorte`) e listar todas as fontes carregadas, incluindo aviso de cobertura parcial da CGU (`GET /api/fontes`). |
| Comparação entre períodos ou municípios | Disponível | Comparar lado A e lado B (`GET /api/comparacao`) com totais, cobertura, resumo, diferença absoluta e variação percentual do valor líquido. |
| Exportação CSV | Disponível | Baixar os lançamentos filtrados em CSV UTF-8 com BOM (`GET /api/repasses/exportar.csv`), com proteção contra fórmulas de planilha. |
| Integração com front-end separado | Disponível | Liberar CORS local via `--origem-permitida` (loopback `localhost`/`127.0.0.1` + preflight `OPTIONS`) ou usar proxy. [Contrato da API](CONTRATO-API-FRONTEND.md) |
| Atualização manual e automática | Disponível | Atualizar um período (`POST /api/atualizacoes`) e acompanhar o andamento (`GET /api/atualizacoes`). O agendamento revisita os três meses mais recentes e preenche lacunas na faixa padrão desde janeiro de 2020, enquanto o serviço estiver em execução. |

## Cobertura da base de referência

| Modalidade | Período gravado | Competências gravadas | Pagamentos |
| --- | --- | ---: | ---: |
| Fundo a Fundo | jan/2004 a dez/2026 | 276 de 276 | 389.198 |
| Outros Pagamentos | jan/2004 a dez/2026 | 276 de 276 | 63.724 |
| Total | jan/2004 a dez/2026 | 552 por mês e modalidade | 452.922 |

O quadro registra a base após a correção histórica. As 552 contagens por competência coincidem com as linhas. A conferência direta no SQLite registrou `integrity_check` como `ok` e encontrou zero violações de chaves estrangeiras. Em Outros Pagamentos, dez/2004 e jan/2022 foram consultados e gravados com quantidade zero. Cobertura indica que a competência foi processada. A reconciliação dos totais com o portal é uma verificação adicional.

```mermaid
pie title Pagamentos na base mensal conferida
    "Fundo a Fundo" : 389198
    "Outros Pagamentos" : 63724
```

## Reconciliação de Fundo a Fundo

A conferência de janeiro de 2004 reconciliou o valor líquido de **R$ 26.485.051,19** entre a consulta estadual e a base reimportada por entidade. A mesma ordem aparece condensada em uma linha na consulta estadual e distribuída em 102 parcelas no detalhe municipal. A aplicação preserva as parcelas para permitir consulta por município. [Consulta Detalhada do FNS](https://consultafns.saude.gov.br/#/detalhada)

| Parte da comparação | Consulta estadual | Base anterior | Base conferida |
| --- | ---: | ---: | ---: |
| Registros municipais com correspondência direta | 827 | 827 | 827 |
| Grupo municipal com o mesmo valor líquido somado | 1 | 102 | 102 |
| Registros atribuídos ao Fundo Estadual | 49 | 50 | 49 |
| Total de registros | 877 | 979 | 978 |

O coletor agora contabiliza uma vez a parcela de Maceió de R$ 69.438,42 que o FNS devolveu também na consulta do Fundo Estadual. A correção foi reimportada e conferida para janeiro e fevereiro de 2004. As amostras de julho de 2025 em Fundo a Fundo e de janeiro de 2004 e julho de 2025 em Outros Pagamentos também coincidiram. A API do FNS repetiu e omitiu linhas ao paginar alguns recortes. O coletor valida uma página completa nesses casos.

As 33 competências Fundo a Fundo foram atualizadas primeiro em uma cópia do banco. Os seis recortes com trocas de linhas por paginação reproduziram os valores conferidos, e a busca pelas 29 sobreposições candidatas voltou vazia. A base padrão recebeu somente as competências conferidas, em uma transação, após a criação e verificação de um backup local.

## Fontes e arquitetura

| Fonte | Uso na aplicação | Cobertura conhecida |
| --- | --- | --- |
| Consulta Detalhada do FNS | Fonte mensal principal para pagamentos, valores e detalhes por entidade | Carga de referência de jan/2004 a dez/2026. [Portal do FNS](https://consultafns.saude.gov.br/#/detalhada) |
| Arquivos anuais do FNS | Consulta separada aos agregados anuais de Fundo a Fundo; importação de CSV ou XLSX | 2020 e 2025 importados e conferidos. [Downloads do FNS](https://portalfns.saude.gov.br/downloads/) |
| Transferências da CGU | Série complementar por competência e favorecido, em tabelas e rota próprias | Cobertura parcial de jan/2020 a mar/2022 e a competência isolada de jul/2025. [Downloads da CGU](https://portaldatransparencia.gov.br/download-de-dados/transferencias) |
| Cadastro do IBGE | Nomes e códigos dos municípios de Alagoas oferecidos nos filtros | 102 municípios. [IBGE](https://servicodados.ibge.gov.br/api/v1/localidades/estados/27/municipios) |

```mermaid
flowchart LR
    FNS["Consulta Detalhada do FNS"] --> Coleta["Coletor e agendamento Java"]
    Coleta --> Mensal[("SQLite · pagamentos e cobertura")]
    Anuais["Arquivos anuais do FNS"] --> Importador["Importadores Java"]
    CGU["Transferências da CGU"] --> Importador
    Importador --> Complementares[("SQLite · tabelas anual e CGU")]
    IBGE["Cadastro de municípios do IBGE"] --> API["API HTTP local"]
    Mensal --> API
    Complementares --> API
    API --> Painel["Painel no navegador"]
    Painel --> Relatorio["Prévia resumida ou detalhada"]
    Relatorio --> Impressao["Impressão e PDF pelo navegador"]
```

O coletor obtém as entidades e os pagamentos do FNS, confere o mês e a modalidade do retorno, preserva os valores em centavos e grava cada competência em uma transação SQLite. A API local usa a mesma seleção de filtros nos indicadores, na cobertura e na lista paginada. A prévia detalhada verifica a cobertura antes e depois da leitura das páginas para detectar uma atualização simultânea. [Referência da API e operação](Projeto%20FNS%20Repasses/README.md)

## Operação e verificação

Para subir o sistema completo (Back-End + Front-End) com 1 clique, execute [iniciar-sistema.command](iniciar-sistema.command) na raiz do repositório. Para subir apenas a API local, execute [iniciar-backend.command](iniciar-backend.command) (use `--com-atualizacao` para ativar o agendamento). Para compilar manualmente, é necessário JDK 17 ou posterior. [Guia do back-end](Projeto%20FNS%20Repasses/README.md)

```bash
./iniciar-backend.command
# Ou manualmente:
cd "Projeto FNS Repasses"
./mvnw -B -ntp clean verify
java -jar target/fns-repasses.jar servir --intervalo-minutos 0
```

Com o serviço aberto, consulte o [painel local](http://127.0.0.1:8765/) no navegador. A API permite verificar a disponibilidade do serviço e consultar a cobertura ou os totais de um recorte.

```bash
curl 'http://127.0.0.1:8765/api/saude'
curl 'http://127.0.0.1:8765/api/cobertura/recorte?de=2004-01&ate=2004-03&tipoConsulta=2'
curl 'http://127.0.0.1:8765/api/totais?de=2004-01&ate=2004-01&tipoConsulta=2'
```

| Verificação | Resultado |
| --- | --- |
| Build completo desta rodada (`e1c3c1b`) | 27 testes aprovados, zero falhas, erros ou testes ignorados. |
| API em execução sobre uma cópia íntegra da base padrão (esquema v5) | Todos os endpoints e filtros dedicados validados em 452.922 lançamentos (`documento` 13 ms, `processo` 20 ms, `proposta` 3 ms, `portaria` 5 ms, `ordemBancaria` 8–15 ms, `componente`/`grupo`, `acao`, `entidade`, `esfera`, `dataObDe`/`dataObAte`), `/api/opcoes` com `componentes`/`acoes`/`esferas`, `/api/fontes`, `/api/resumo/municipios`, `/api/repasses/exportar.csv`, `/api/comparacao` e CORS local (`--origem-permitida`). |

O trabalho usa a branch `feat/backend-fns`. Dados locais, arquivos baixados, caches e artefatos do build ficam fora do Git. [Histórico no GitHub](https://github.com/briito-yuri/FNSSystem/tree/feat/backend-fns)

## Front-End Oficial Integrado

O front-end está concluído em `frontend/` (HTML5 + CSS3 + JS ES Modules sem build obrigatório), servido via [dev-server.py](frontend/dev-server.py) com proxy transparente para `/api/*` e geração direta de PDF A4 offline (`POST /local/gerar-pdf`).

| Item | Situação |
| --- | --- |
| 5 abas unificadas + 2 modais + Mobile `390px` | Concluído e validado sem erros de console nem overflow horizontal |
| Mapa coroplético oficial IBGE (102 municípios + `AL` isolado) | Concluído, 100% offline, clique navega direto para o município |
| Controles Neo-Pop customizados (selects com busca, seletor de período `4×3`, scrollbars) | Concluído |
| 6 modelos de Relatórios PDF A4 com download direto em 1 clique | Concluído e validado (Resumido, Detalhado, Comparativo, Município, Ficha OB e Dossiê Completo) |

## Referências de implementação

- [README principal](README.md) · [Contrato completo da API](CONTRATO-API-FRONTEND.md) · [Guia técnico do back-end](Projeto%20FNS%20Repasses/README.md)
- **Inicializadores:** [iniciar-sistema.command](iniciar-sistema.command) (Back-End + Front-End) · [iniciar-backend.command](iniciar-backend.command) (apenas API)
- **Front-End:** [index.html](frontend/index.html) · [api.js](frontend/js/api.js) · [charts.js](frontend/js/charts.js) · [reports-pdf.js](frontend/js/reports-pdf.js) · [dev-server.py](frontend/dev-server.py)
- **Back-End:** [API local](Projeto%20FNS%20Repasses/src/main/java/br/gov/fnsrepasses/ServidorLocal.java) · [Conector do FNS](Projeto%20FNS%20Repasses/src/main/java/br/gov/fnsrepasses/fonte/FonteConsultaDetalhada.java) · [Repositório SQLite](Projeto%20FNS%20Repasses/src/main/java/br/gov/fnsrepasses/banco/SqliteRepositorio.java) · [Testes de integração](Projeto%20FNS%20Repasses/src/test/java/br/gov/fnsrepasses/BackendIntegracaoTest.java)
