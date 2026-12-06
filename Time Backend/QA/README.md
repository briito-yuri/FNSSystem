# QA do back-end e do painel

A retomada começa pelo estado da branch, pela base usada na validação e pelo roteiro de verificação. [Passagem do projeto](../Passagem%20do%20Projeto.md) · [Status atual](../../status.md) · [Continuidade](../Continuidade%20do%20Projeto.md)

## Testes automatizados

Quatro testes de integração passaram na primeira versão do back-end no macOS em 5 de dezembro de 2026. A suíte usa a API em uma porta local, um arquivo SQLite temporário e uma fonte de dados simulada. [BackendIntegracaoTest.java](../../Projeto%20FNS%20Repasses/src/test/java/br/gov/fnsrepasses/BackendIntegracaoTest.java)

| Cenário | Verificação |
| --- | --- |
| Atualização pela API | Resposta 202, consulta por município e Fundo Estadual, paginação, filtros por mês, bloco e tipo, e totais em centavos |
| Atualização simultânea e falha da fonte | Resposta 409 durante outra carga. O mês que falha conserva a versão anterior e o mês já concluído permanece disponível. |
| Recarga do mesmo período | Os registros são substituídos, com a contagem estável entre execuções. |
| Agendamento | A primeira carga automática registra também os meses que a fonte confirma como vazios. |
| Falha no SQLite | Uma linha rejeitada pelo banco reverte a substituição inteira do mês. |

A suíte roda com `./mvnw -B -ntp test` dentro da pasta do projeto.

## Conferência de Fundo a Fundo com o FNS

A base inicial contém 136.497 repasses de Fundo a Fundo nos 84 meses consecutivos de janeiro de 2020 a dezembro de 2026. Foram registrados 135.327 repasses de Manutenção, 1.157 de Estruturação e 13 com o bloco em branco na fonte. Nesse recorte, aparecem repasses dos tipos Estadual e Municipal.

O QA calculou a contagem e os totais em centavos por bloco e tipo de repasse a partir dos relatórios de Alagoas baixados na Consulta Detalhada do FNS em 5 de dezembro de 2026. Foram incluídas as linhas de líquido zero com o número da ordem bancária em branco. A soma de bruto, desconto e líquido das linhas reproduziu o total geral de cada planilha. [Consulta Detalhada do FNS](https://consultafns.saude.gov.br/#/detalhada)

| Recorte | Registros | Bruto | Desconto | Líquido | Conferência com a API local |
| --- | ---: | ---: | ---: | ---: | --- |
| Alagoas, jan/2020 | 664 | R$ 102.032.448,20 | R$ 5.541.348,06 | R$ 96.491.100,14 | Coincide |
| Cajueiro, mar/2022 | 14 | R$ 3.527.272,97 | R$ 1.092,50 | R$ 3.526.180,47 | Coincide |
| Alagoas, jul/2025 | 2.344 | R$ 421.262.806,39 | R$ 3.324.111,21 | R$ 417.938.695,18 | Coincide |
| Alagoas, dez/2026 | 139 | R$ 33.422.257,23 | R$ 0,00 | R$ 33.422.257,23 | Coincide |

A consulta de janeiro de 2020 retorna pagamentos pelos 102 códigos IBGE dos municípios e pelo código `AL` do Fundo Estadual. Os 102 pares de nome e código do filtro coincidem integralmente com o cadastro oficial. [Cadastro oficial do IBGE](https://servicodados.ibge.gov.br/api/v1/localidades/estados/27/municipios)

Na amostra de Cajueiro, a API mantém a ordem bancária 805483, de 9 de março de 2022, com o líquido de R$ 3.000.000,00, o código de bloco original `0` e a classificação `Sem bloco informado pelo FNS`. O filtro desse bloco retorna apenas essa ordem no município e mês consultados. [Consulta Detalhada do FNS](https://consultafns.saude.gov.br/#/detalhada)

O SQLite passou nas verificações `integrity_check` e `foreign_key_check`. A quantidade de repasses vinculados a cada mês coincide com a registrada na cobertura. As quatro amostras tiveram seus valores reconciliados com as exportações. Dezembro de 2026 corresponde à publicação disponível em 5 de dezembro, com ordens bancárias até o dia 4.

## Validação da versão ampliada

Em 5 de dezembro de 2026, `./mvnw -B -ntp clean verify` concluiu com `BUILD SUCCESS`: 12 testes, zero falhas, zero erros e zero ignorados. Os testes de importação anual e mensal CGU validam escopo, valores monetários em centavos, metadados de arquivo e período, idempotência, isolamento de cada fonte e descarga HTTP para pasta temporária.

Na revisão que acrescentou cobertura por recorte, relatórios e correções no FNS, o mesmo comando concluiu com `BUILD SUCCESS` e 23 testes aprovados. A suíte cobre a obtenção da página única completa e a rejeição de uma consulta acima do limite de 3.000 registros. Cobre também o pareamento da parcela municipal repetida na consulta do Fundo Estadual, a consulta de cobertura por modalidade e a distinção entre mês ausente e mês com zero. [Testes da API](../../Projeto%20FNS%20Repasses/src/test/java/br/gov/fnsrepasses/BackendIntegracaoTest.java) · [Testes do coletor](../../Projeto%20FNS%20Repasses/src/test/java/br/gov/fnsrepasses/fonte/FonteConsultaDetalhadaTest.java)

## Importação anual oficial

Os downloads são do Portal FNS (`https://portalfns.saude.gov.br/downloads/`), endereço separado da Consulta Detalhada. CSV de 2020 e XLSX de 2025 foram importados para SQLite local ignorado pelo Git. `PRAGMA integrity_check` respondeu `ok`.

| Ano | Linhas AL | Municípios | Blocos | Bruto | Líquido |
| --- | ---: | ---: | ---: | ---: | ---: |
| 2020 | 2.206 | 102 | 2 | R$ 2.261.471.568,17 | R$ 2.194.944.398,33 |
| 2025 | 2.487 | 102 | 2 | R$ 4.091.809.737,99 | R$ 4.017.485.946,77 |

Comandos executados na pasta `Projeto FNS Repasses`:

```bash
./mvnw -B -ntp clean verify
java -jar target/fns-repasses.jar importar-anual --banco dados/anual-fns.sqlite --arquivo dados/fontes/repasse-faf-2020.csv --ano 2020
java -Xmx4g -jar target/fns-repasses.jar importar-anual --banco dados/anual-fns.sqlite --arquivo dados/fontes/repasse-faf-2025.xlsx --ano 2025
```

O XLSX exige heap maior que o padrão da JVM neste ambiente. Na tentativa anterior, a Consulta Detalhada ficou indisponível. O reteste e a conferência mensal foram concluídos na seção seguinte.

## Reteste da fonte primária FNS (5 de dezembro de 2026)

Depois de o usuário informar o retorno do sistema, confirmei HTTP 200 para a página e para `/recursos/anos` e executei a carga real da modalidade Outros Pagamentos:

| Competência | Itens na API/SQLite | Bruto | Desconto | Líquido | Referência líquida |
| --- | ---: | ---: | ---: | ---: | ---: |
| 2004-01 | 24 | R$ 325.079,98 | R$ 0,00 | R$ 325.079,98 | R$ 325.079,98 |
| 2025-07 | 114 | R$ 8.980.354,22 | R$ 0,00 | R$ 8.980.354,22 | R$ 8.980.354,22 |

Comandos de carga:

```bash
java -jar target/fns-repasses.jar atualizar --de 2004-01 --ate 2004-01 --tipo-consulta 3 --banco dados/fns-repasses.sqlite
java -jar target/fns-repasses.jar atualizar --de 2025-07 --ate 2025-07 --tipo-consulta 3 --banco dados/fns-repasses.sqlite
```

As rotas `/api/totais` e `/api/repasses` devolveram os mesmos números e os campos de pagamento. Jul/2025 foi reimportado uma segunda vez; continuou em 114 itens, sem duplicação. Os 4 documentos CPF encontrados em jul/2025 mantêm nome, documento e dados bancários divulgados pelo FNS. Código de bloco `0` veio em 105 linhas e foi mantido como “Sem bloco informado”; 9 linhas têm bloco Manutenção. `PRAGMA integrity_check=ok`; `foreign_key_check` vazio. Os detalhes e saídas do SQLite estão no [checkpoint](../Continuidade%20do%20Projeto.md).

Em seguida, a importação cobriu Outros Pagamentos de 2004 a 2026 e completou Fundo a Fundo em 2004–2019, somando a carga já existente de 2020–2026. Antes da revisão histórica, o banco tinha 276 competências por modalidade, com 389.227 pagamentos Fundo a Fundo e 63.724 Outros Pagamentos. Os dois períodos de referência de Outros Pagamentos coincidiram com o FNS. [Estado atual da base](../../status.md)

A primeira conferência de jan/2004 encontrou 877 linhas com líquido de R$ 26.485.051,19 na consulta estadual e 979 linhas com líquido de R$ 26.554.489,61 na base por entidade. A investigação confirmou um agrupamento estadual de 102 parcelas em uma linha e uma parcela municipal de Maceió de R$ 69.438,42 repetida na consulta do Fundo Estadual. Com a correção do pareamento e da paginação, o SQLite reprocessado registrou 978 linhas em jan/2004 e 988 em fev/2004. Os líquidos de R$ 26.485.051,19 e R$ 25.439.365,39 coincidiram com as consultas estaduais de 877 e 887 linhas, respectivamente. Água Branca também coincidiu, com oito linhas e R$ 55.948,79 na amostra de janeiro. [Evidências, amostras e comandos da reconciliação](../Continuidade%20do%20Projeto.md#revis%C3%A3o-da-entrega)

### Validação com o JAR e o Chromium

O JAR foi executado em uma cópia do SQLite com Fundo a Fundo de 2004 reprocessado. A consulta conjunta de dez/2003 a jan/2004 verificou oito grupos no resumo e 1.002 lançamentos no relatório detalhado. A interface mostrou dez/2003 como ausente e dez/2004 em Outros Pagamentos como consultado com zero. A validação abriu detalhes por teclado, conferiu os campos do lançamento e verificou a volta de foco à lista. A falha injetada na segunda página de detalhes manteve a impressão bloqueada. A nova tentativa carregou todas as linhas e gerou um PDF em memória. [Registro da validação](../Continuidade%20do%20Projeto.md#detalhes-de-pagamento-e-relat%C3%B3rios)

Para reproduzir sobre uma cópia da base padrão atualizada, execute na pasta `Projeto FNS Repasses`.

```bash
./mvnw -B -ntp clean verify
pasta_qa=$(mktemp -d)
banco_qa="$pasta_qa/fns-qa.sqlite"
sqlite3 -readonly dados/fns-repasses.sqlite ".backup '$banco_qa'"
java -jar target/fns-repasses.jar servir --banco "$banco_qa" --intervalo-minutos 0
```

1. Abra o painel e consulte dez/2003 a jan/2004 com as duas modalidades. Use o teclado para abrir e fechar um lançamento e confira o foco.
2. Prepare o relatório resumido e confirme oito grupos e a indicação de dez/2003 ausente nas duas modalidades. No detalhado, aguarde 1.002 linhas antes da impressão.
3. Em uma verificação de falha, devolva HTTP 503 para a segunda página de `/api/repasses` com `limite=500` e `deslocamento=500`. Confira o bloqueio da impressão, restabeleça a rota e use **Tentar novamente** para gerar o PDF.
4. Consulte dez/2004 só em Outros Pagamentos. A prévia deve informar que o mês foi consultado com zero lançamentos.

A recarga seletiva de 33 competências Fundo a Fundo foi concluída na cópia e aplicada à base padrão em uma transação após o ensaio e a verificação do backup local. A conferência confirmou as diferenças esperadas nas seis competências afetadas pela paginação e a ausência das 29 sobreposições candidatas. A base padrão passou a ter 389.198 lançamentos Fundo a Fundo e 63.724 de Outros Pagamentos, total de 452.922 em 552 partições. `PRAGMA integrity_check` retornou `ok` e `PRAGMA foreign_key_check` voltou vazio. [Status da base](../../status.md) · [Registro do reprocessamento](../Continuidade%20do%20Projeto.md#reconcilia%C3%A7%C3%A3o-por-entidade-e-por-munic%C3%ADpio)

Na entrega seguinte (`8701b5a`), `./mvnw -B -ntp clean verify` passou com 24 testes, incluindo a conferência de navegação dos grupos do resumo para `/api/repasses` com Alagoas, Fundo Estadual (`AL`) e município específico (`2700102`). A nova validação no Chromium com o JAR e uma cópia íntegra da base padrão confirmou a seleção por indicador e por grupo em `dez/2003–jan/2004` (Alagoas, 1.002 lançamentos, paginação de grupo, detalhe por teclado e PDF), `jan–fev/2004` (Fundo Estadual `AL`, 75 lançamentos), `jul/2025` (Maceió `2704302` com filtros combinados de modalidades, blocos e tipos de repasse, 67 lançamentos) e `dez/2004` (Outros Pagamentos com zero lançamentos).

No fechamento do back-end (`f1355fb`), `./mvnw -B -ntp clean verify` passou com **26 testes**, zero falhas, erros ou ignorados, cobrindo `GET /api/repasses/{id}`, `busca`, `ordenarPor`/`direcao`, `GET /api/resumo/municipios`, `GET /api/repasses/exportar.csv` (BOM UTF-8 e proteção contra fórmulas), `GET /api/comparacao`, `GET /api/fontes` e CORS local (`--origem-permitida`). Todos os endpoints também foram validados no JAR sobre uma cópia íntegra da base padrão (452.922 lançamentos em 552 competências). [Contrato da API para o Front-End](../../CONTRATO-API-FRONTEND.md)

## Validação alternativa mensal CGU

O teste de integração cria um ZIP em formato oficial, importa apenas linhas de Alagoas vinculadas à UG do FNS `257001`, confere R$ em centavos, rejeita linha de outra UF/UG, reimporta sem duplicar e consulta a rota HTTP local. A série continua isolada em relação a `repasse` e `repasse_anual`.

O arquivo real `202507_Transferencias.zip`, baixado da página oficial de transferências mensais da CGU, foi lido de forma independente e depois importado no SQLite principal. Para competência 2025-07, UF AL e UG 257001:

| Conferência | CSV oficial | SQLite | Resultado |
| --- | ---: | ---: | --- |
| Registros | 1.094 | 1.094 | Coincide |
| Valor | 37.884.073.405 centavos | 37.884.073.405 centavos | Coincide |
| Documentos de favorecidos distintos | 120 | 120 | Coincide |
| Municípios nomeados | 102 | 102 | Coincide |

Na validação inicial com a base real, `GET /api/transferencias-cgu?mes=2025-07&limite=1` retornou 1.094 linhas e 37.884.073.405 centavos. O filtro `municipio=AL` retornou 10 linhas e 4.552.155.123 centavos. Em paralelo, o painel de pagamentos do FNS tinha 2.344 lançamentos Fundo a Fundo para julho de 2025. `PRAGMA integrity_check` retornou `ok` e `PRAGMA foreign_key_check` retornou zero linhas. A cobertura da série complementar CGU permanece parcial, de jan/2020 a mar/2022 e jul/2025. [Status das fontes](../../status.md)

Limitação de equivalência: as linhas da CGU são agregações mensais por favorecido e rubricas. Não incluem OB/data bancária nem o bloco de financiamento da Consulta Detalhada. Servem como série de transparência mensal separada, não como validação dos totais FNS nem como substituta do detalhamento.
