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

Em 5 de dezembro de 2026, `./mvnw -B -ntp clean verify` concluiu com `BUILD SUCCESS`: 10 testes, zero falhas, zero erros e zero ignorados. O novo teste de importação anual valida o filtro de Alagoas, valores monetários em centavos, metadados de arquivo e ano, idempotência e isolamento da tabela mensal.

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

O XLSX exige heap maior que o padrão da JVM neste ambiente. A tela da Consulta Detalhada no print do usuário fica no estado “Aguarde”. A conferência ao nível de pagamentos de Outros Pagamentos em jan/2004 e jul/2025, incluindo a repetição da carga real mensal, ainda está pendente porque a consulta não conclui no navegador; os totais de referência anteriores permanecem documentados como referências, não como validação feita neste ciclo. [Consulta Detalhada do FNS](https://consultafns.saude.gov.br/#/detalhada)
