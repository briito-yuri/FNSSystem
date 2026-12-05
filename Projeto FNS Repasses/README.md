# FNS Repasses

Back-end local em Java para consultar pagamentos do Fundo Nacional de Saúde (FNS) em Alagoas, com os 102 municípios e o Fundo Estadual de Saúde. O aplicativo cria seu banco SQLite incorporado ao JAR.

A base local tem 136.497 repasses Fundo a Fundo conferidos nos 84 meses de janeiro de 2020 a dezembro de 2026. A versão 2 permite selecionar períodos históricos disponíveis no catálogo oficial de 1998 a 2026, na data desta entrega, e consultar as modalidades Fundo a Fundo (`2`) e Outros Pagamentos (`3`). Os oito testes de integração passaram. A verificação com dados reais do escopo ampliado está em andamento. [Levantamento técnico](../Time%20Backend/Levantamento%20T%C3%A9cnico.md)

## Executar

Com o JAR pronto, execute `java -jar target/fns-repasses.jar servir` de dentro da pasta do projeto. É necessário Java 17 ou superior. Por padrão, o banco fica em `dados/fns-repasses.sqlite`, e a API responde em `http://127.0.0.1:8765`. Os dados gravados ficam disponíveis para consulta local mesmo sem internet. Uma atualização usa a conexão com o FNS.

Para compilar a partir do código, use um JDK 17 ou superior. No macOS ou Linux, execute estes comandos na pasta do projeto.

```bash
mkdir -p target/tmp
./mvnw -B -ntp -Djava.io.tmpdir=target/tmp package
```

O wrapper baixa o Maven e as dependências para `.mvn-cache` na primeira compilação. No Windows, o equivalente em `cmd.exe` usa `if not exist target\tmp mkdir target\tmp` seguido de `mvnw.cmd -B -ntp "-Djava.io.tmpdir=target/tmp" package`.

Para mudar a localização do banco ou a porta, use `servir --banco caminho.sqlite --porta 8766`. Para testar o serviço sem iniciar uma consulta ao FNS, use `servir --intervalo-minutos 0`.

## Atualizar

O botão da futura interface chama `POST /api/atualizacoes` e acompanha `GET /api/atualizacoes`. Os limites `de` e `ate` são inclusivos e aceitam ano (`AAAA`) ou ano e mês (`AAAA-MM`). Sem datas, a atualização automática ou manual usa janeiro de 2020 ao mês corrente. Para anos anteriores, informe o início explicitamente. Sem `tipoConsulta`, o POST atualiza as duas modalidades. Repita o parâmetro para explicitar a seleção. A resposta é `202` quando a atualização começa e `409` se outra já estiver em andamento. A consulta ao banco continua disponível enquanto os dados são baixados.

Enquanto a API estiver em execução com o agendamento ativo, ela procura meses ausentes no período padrão e atualiza os três meses mais recentes a cada 24 horas. Altere a frequência com `--intervalo-minutos`. A primeira carga pode levar vários minutos, pois o FNS disponibiliza o detalhe por entidade. Cada mês e modalidade são gravados em uma transação após a leitura completa da fonte. A API expõe cobertura por mês e modalidade para acompanhar lacunas no histórico.

É possível atualizar pelo terminal com o agendamento da API desligado. `--tipo-consulta 2` seleciona Fundo a Fundo, `--tipo-consulta 3` seleciona Outros Pagamentos e a omissão inclui as duas modalidades. Para retomar uma carga interrompida, consulte `/api/cobertura` e use `--de` com o primeiro mês pendente. Sem `--ate`, a atualização vai até o mês corrente.

```bash
java -jar target/fns-repasses.jar atualizar --de 2004 --ate 2006 --tipo-consulta 2
java -jar target/fns-repasses.jar atualizar --de 2025-07 --ate 2025-07 --tipo-consulta 3
```

## Consultar a base local

| Método e rota | Resultado |
| --- | --- |
| `GET /api/saude` | Estado do serviço |
| `GET /api/opcoes` | Cadastro dos municípios do IBGE, opção do Fundo Estadual e classificações presentes na base |
| `GET /api/repasses` | Pagamentos paginados |
| `GET /api/resumo` | Séries agrupadas por mês, modalidade, bloco e tipo de repasse |
| `GET /api/totais` | Quantidade, valor bruto, descontos e valor líquido dos filtros selecionados |
| `GET /api/cobertura` | Mês, modalidade, quantidade, fonte e data de atualização |
| `GET /api/atualizacoes` | Progresso ou resultado da atualização da sessão atual |

Repasses, resumo, totais e opções aceitam `de`, `ate`, `ano`, `mes` de 1 a 12, `municipio`, `tipoConsulta`, `bloco` e `tipoRepasse`. Repita `tipoConsulta`, `bloco` ou `tipoRepasse` para incluir vários valores na mesma consulta. Use o código IBGE ou o nome completo para `municipio`, e `municipio=AL` para o Fundo Estadual. Repasses aceitam `limite` de 1 a 500 e `deslocamento` a partir de zero.

```bash
curl 'http://127.0.0.1:8765/api/repasses?ano=2025&mes=7&municipio=AL&limite=10'
curl 'http://127.0.0.1:8765/api/totais?de=2024&ate=2025-07&tipoConsulta=2&tipoConsulta=3'
curl -X POST 'http://127.0.0.1:8765/api/atualizacoes?de=2004&ate=2004-01&tipoConsulta=2&tipoConsulta=3'
```

A futura interface pode combinar os filtros de período, município, modalidade, repasse e bloco. Os endpoints de totais, resumo e repasses fornecem os dados para a futura tela de indicadores e para os relatórios. [Continuidade do projeto](../Time%20Backend/Continuidade%20do%20Projeto.md)

## Origem dos dados

O coletor usa os dados estruturados da Consulta Detalhada e identifica a entidade de cada pagamento. Ele mantém os blocos de Manutenção e Estruturação separados, conserva o tipo de repasse do FNS e grava os valores monetários em centavos inteiros. Pagamentos publicados sem identificação de bloco aparecem como `Sem bloco informado pelo FNS`, com o código original nos detalhes quando disponível. O filtro de mês usa o mês do pagamento. A competência informada pelo FNS também fica nos detalhes quando disponível. O Fundo Estadual é identificado pela esfera da entidade para evitar atribuir seus repasses a Maceió. [Consulta Detalhada do Fundo Nacional de Saúde](https://consultafns.saude.gov.br/#/detalhada)

O cadastro local de municípios usa a lista oficial do IBGE para Alagoas. [API de localidades do IBGE](https://servicodados.ibge.gov.br/api/v1/localidades/estados/27/municipios)

## Testes

```bash
mkdir -p target/tmp
./mvnw -B -ntp -Djava.io.tmpdir=target/tmp test
```
