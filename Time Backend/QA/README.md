# QA do back-end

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

Em seguida, importei Outros Pagamentos de 2004 a 2026 e completei Fundo a Fundo em 2004–2019; FAF já tinha 2020–2026. O banco contém 276/276 competências por modalidade (552 partições), 389.227 pagamentos FAF e 63.724 Outros Pagamentos. A conferência total dos dois períodos de referência de Outros Pagamentos permanece exata.

Ponto aberto de reconciliação: para Fundo a Fundo jan/2004, uma consulta sem município/documento retornou 877 linhas e total geral líquido de R$ 26.485.051,19; a soma das consultas por entidade armazenadas localmente é 979 linhas / R$ 26.554.489,61. A consulta estadual também não soma linha a linha ao total geral. Consulta direta de Água Branca (código FNS `270010`) retornou 8 / R$ 55.948,79 e SQLite coincide exatamente. Até esclarecer a semântica da consulta global, não usar a soma estadual FAF jan/2004 como total reconciliado. A série municipal continua disponível.

## Validação alternativa mensal CGU

O teste de integração cria um ZIP em formato oficial, importa apenas linhas de Alagoas vinculadas à UG do FNS `257001`, confere R$ em centavos, rejeita linha de outra UF/UG, reimporta sem duplicar e consulta a rota HTTP local. A série continua isolada em relação a `repasse` e `repasse_anual`.

O arquivo real `202507_Transferencias.zip`, baixado da página oficial de transferências mensais da CGU, foi lido de forma independente e depois importado no SQLite principal. Para competência 2025-07, UF AL e UG 257001:

| Conferência | CSV oficial | SQLite | Resultado |
| --- | ---: | ---: | --- |
| Registros | 1.094 | 1.094 | Coincide |
| Valor | 37.884.073.405 centavos | 37.884.073.405 centavos | Coincide |
| Documentos de favorecidos distintos | 120 | 120 | Coincide |
| Municípios nomeados | 102 | 102 | Coincide |

API testada com a base real: `GET /api/transferencias-cgu?mes=2025-07&limite=1` retornou total 1.094 e valor 37.884.073.405 centavos; `municipio=AL` retornou 10 linhas e 4.552.155.123 centavos. Em paralelo, `/api/repasses?ano=2025&mes=7` continuou indicando 2.344 lançamentos da Consulta FNS, sem mistura com a série CGU. `PRAGMA integrity_check` retornou `ok`; `foreign_key_check` não retornou linhas.

Limitação de equivalência: as linhas da CGU são agregações mensais por favorecido e rubricas. Não incluem OB/data bancária nem o bloco de financiamento da Consulta Detalhada. Servem como série de transparência mensal separada, não como validação dos totais FNS nem como substituta do detalhamento.
