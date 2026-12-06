# FNS Repasses

Back-end local em Java para consultar pagamentos do Fundo Nacional de Saúde (FNS) em Alagoas, com os 102 municípios e o Fundo Estadual de Saúde. O JAR inclui o suporte a SQLite e a aplicação grava o banco em um arquivo local.

A versão atual consulta Fundo a Fundo (`2`) e Outros Pagamentos (`3`) pela fonte mensal do FNS. A base de referência cobre janeiro de 2004 a dezembro de 2026, com 276 competências por modalidade. Os arquivos anuais e a série complementar da CGU ficam em tabelas próprias. O Git versiona o código e a documentação. O arquivo do banco e as fontes baixadas ficam na máquina. Em jan/2004 e fev/2004, a consulta estadual agrupou em uma linha as 102 parcelas preservadas na consulta municipal. O coletor também passou a reconhecer a parcela que o FNS repetia no Fundo Estadual. [Status do projeto](../status.md) · [Registro da reconciliação](../Time%20Backend/Continuidade%20do%20Projeto.md#reconcilia%C3%A7%C3%A3o-por-entidade-e-por-munic%C3%ADpio)

## Executar

Para subir rapidamente no macOS/Linux (incluindo duplo clique no Finder), use o inicializador [iniciar-backend.command](../iniciar-backend.command) na raiz do repositório. Ele sobe na porta `8765`, desativa a atualização automática por padrão (`--intervalo-minutos 0`) e libera CORS para portas locais comuns de front-end (`5173`, `3000`, `4173`, `8080`). Use `--com-atualizacao`, `--intervalo-minutos NUM` ou as variáveis `FNS_PORTA`, `FNS_INTERVALO_MINUTOS`, `FNS_BANCO` e `FNS_ORIGENS_PERMITIDAS` para personalizar.

Com o JAR pronto, também é possível executar diretamente `java -jar target/fns-repasses.jar servir` de dentro da pasta do projeto. É necessário Java 17 ou superior. Por padrão, o banco fica em `dados/fns-repasses.sqlite`, e a API responde em `http://127.0.0.1:8765`. Os dados gravados ficam disponíveis para consulta local mesmo sem internet. Uma atualização usa a conexão com o FNS.

Para compilar a partir do código, use um JDK 17 ou superior. No macOS ou Linux, execute estes comandos na pasta do projeto.

```bash
mkdir -p target/tmp
./mvnw -B -ntp -Djava.io.tmpdir=target/tmp package
```

O wrapper baixa o Maven e as dependências para `.mvn-cache` na primeira compilação. No Windows, o equivalente em `cmd.exe` usa `if not exist target\tmp mkdir target\tmp` seguido de `mvnw.cmd -B -ntp "-Djava.io.tmpdir=target/tmp" package`.

Para mudar a localização do banco ou a porta, use `servir --banco caminho.sqlite --porta 8766`. Para testar o serviço sem iniciar uma consulta ao FNS, use `servir --intervalo-minutos 0`.

## Atualizar

A interface local chama `POST /api/atualizacoes` e acompanha `GET /api/atualizacoes`. Os limites `de` e `ate` são inclusivos e aceitam ano (`AAAA`) ou ano e mês (`AAAA-MM`). Sem datas, a atualização automática ou manual usa janeiro de 2020 ao mês corrente. Para anos anteriores, informe o início explicitamente. Sem `tipoConsulta`, o POST atualiza as duas modalidades. Repita o parâmetro para explicitar a seleção. A resposta é `202` quando a atualização começa e `409` se outra já estiver em andamento. A consulta ao banco continua disponível enquanto os dados são baixados.

Enquanto a API estiver em execução com o agendamento ativo, ela procura meses ausentes no período padrão e atualiza os três meses mais recentes a cada 24 horas. Altere a frequência com `--intervalo-minutos`. A primeira carga pode levar vários minutos, pois o FNS disponibiliza o detalhe por entidade. Cada mês e modalidade são gravados em uma transação após a leitura completa da fonte. A API expõe cobertura por mês e modalidade para acompanhar lacunas no histórico.

É possível atualizar pelo terminal com o agendamento da API desligado. `--tipo-consulta 2` seleciona Fundo a Fundo, `--tipo-consulta 3` seleciona Outros Pagamentos e a omissão inclui as duas modalidades. Para retomar uma carga interrompida, consulte `/api/cobertura` e use `--de` com o primeiro mês pendente. Sem `--ate`, a atualização vai até o mês corrente.

```bash
java -jar target/fns-repasses.jar atualizar --de 2004 --ate 2006 --tipo-consulta 2
java -jar target/fns-repasses.jar atualizar --de 2025-07 --ate 2025-07 --tipo-consulta 3
```

Para reconstruir em outra máquina a faixa usada no SQLite local, rode uma modalidade por vez e retome do primeiro mês sem cobertura se houver uma falha de rede:

```bash
java -jar target/fns-repasses.jar atualizar --de 2004 --ate 2026 --tipo-consulta 2
java -jar target/fns-repasses.jar atualizar --de 2004 --ate 2026 --tipo-consulta 3
```

A faixa de referência está no arquivo local `dados/fns-repasses.sqlite`. Consulte `/api/cobertura` para identificar a versão atual de cada competência e o [status do projeto](../status.md#cobertura-da-base-de-refer%C3%AAncia) para os totais conferidos.

As 33 competências Fundo a Fundo reprocessadas nesta revisão já foram aplicadas ao banco padrão desta máquina. A base local passou na verificação de integridade. Para reconstruir a base em outro ambiente, execute os comandos acima com o coletor atualizado. [Instruções de retomada e registro entre sessões](../Time%20Backend/Passagem%20do%20Projeto.md)

## Consultar a base local

| Método e rota | Resultado |
| --- | --- |
| `GET /api/saude` | Estado do serviço |
| `GET /api/fontes` | Inventário de todas as fontes carregadas (FNS mensal, FNS anual e CGU mensal com aviso de cobertura parcial) |
| `GET /api/opcoes` | Cadastro dos municípios do IBGE, opção do Fundo Estadual e classificações presentes na base |
| `GET /api/repasses` | Pagamentos paginados com `id` estável, `busca` textual e ordenação (`ordenarPor`, `direcao`) |
| `GET /api/repasses/{id}` | Detalhe completo de um pagamento específico pelo `id` |
| `GET /api/repasses/exportar.csv` | Exportação em CSV UTF-8 com BOM dos lançamentos filtrados |
| `GET /api/resumo` | Séries agrupadas por mês, modalidade, bloco e tipo de repasse |
| `GET /api/resumo/municipios` | Totais agrupados por município e Fundo Estadual (ranking/mapa de Alagoas) |
| `GET /api/totais` | Quantidade, valor bruto, descontos e valor líquido dos filtros selecionados |
| `GET /api/comparacao` | Comparação lado a lado entre dois períodos ou dois municípios (totais, cobertura, resumo e variação) |
| `GET /api/cobertura` | Mês, modalidade, quantidade, fonte e data de atualização |
| `GET /api/cobertura/recorte` | Período efetivo e competências ausentes ou cobertas nas modalidades selecionadas |
| `GET /api/repasses-anuais?ano=2020` | Linhas do agregado anual oficial, opcionalmente filtradas por `municipio` ou `bloco` |
| `GET /api/transferencias-cgu?mes=2025-07` | Linhas mensais da CGU para a UG do FNS em AL, com paginação, soma no recorte e fonte/hash |
| `GET /api/atualizacoes` | Progresso ou resultado da atualização da sessão atual |

Para especificações completas, exemplos reais e tipos TypeScript voltados ao front-end, consulte o [Contrato da API para o Front-End](../CONTRATO-API-FRONTEND.md). Para desenvolvimento com front-end separado, use `servir --origem-permitida http://localhost:5173`.

Repasses, resumo, totais, opções e exportação aceitam `de`, `ate`, `ano`, `mes` de 1 a 12, `municipio` (código IBGE, nome ou `AL`), `tipoConsulta`, `bloco`, `tipoRepasse`, `componente` (ou `grupo`), `acao` (nome ou código), `documento` (ou `cpfCnpj`), `entidade`, `esfera`, `processo`, `proposta`, `portaria`, `ordemBancaria`, `dataObDe`, `dataObAte` e `busca`. Os filtros categóricos e identificadores podem ser repetidos na mesma consulta. Repasses aceitam `limite` de 1 a 500, `deslocamento` a partir de zero, `ordenarPor` e `direcao`.

```bash
curl 'http://127.0.0.1:8765/api/repasses?ano=2025&mes=7&municipio=AL&limite=10'
curl 'http://127.0.0.1:8765/api/totais?de=2024&ate=2025-07&tipoConsulta=2&tipoConsulta=3'
curl -X POST 'http://127.0.0.1:8765/api/atualizacoes?de=2004&ate=2004-01&tipoConsulta=2&tipoConsulta=3'
```

A interface local abre em `http://127.0.0.1:8765/` quando a aplicação está em execução. Ela permite escolher todos de Alagoas, um município ou o Fundo Estadual e combinar essa seleção com filtros de período, modalidade, tipo de repasse e bloco. Selecionar um indicador ou um grupo da tabela de evolução abre diretamente a lista de pagamentos correspondente preservando os filtros ativos, com opção de voltar ao recorte completo. Cada pagamento da lista abre os campos armazenados, incluindo a ordem bancária quando disponível.

Use **Preparar relatório** depois de aplicar os filtros. O formato **Resumido** agrupa o recorte. O formato **Detalhado** reúne todas as páginas de lançamentos do recorte. As duas prévias indicam os meses ausentes e os meses consultados com zero pagamentos. Use **Imprimir relatório** após o carregamento para imprimir ou salvar em PDF pelo navegador. A cobertura usa o mês e a modalidade de origem, independentemente de o município ou o bloco selecionado ter pagamentos naquela competência. [Continuidade do projeto](../Time%20Backend/Continuidade%20do%20Projeto.md)

## Origem dos dados

O coletor usa os dados estruturados da Consulta Detalhada e identifica a entidade de cada pagamento. Ele mantém os blocos de Manutenção e Estruturação separados, conserva o tipo de repasse do FNS e grava os valores monetários em centavos inteiros. Pagamentos publicados sem identificação de bloco aparecem como `Sem bloco informado pelo FNS`, com o código original nos detalhes quando disponível. O filtro de mês usa o mês do pagamento. A competência informada pelo FNS também fica nos detalhes quando disponível. O Fundo Estadual é identificado pela esfera da entidade para evitar atribuir seus repasses a Maceió. [Consulta Detalhada do Fundo Nacional de Saúde](https://consultafns.saude.gov.br/#/detalhada)

O cadastro local de municípios usa a lista oficial do IBGE para Alagoas. [API de localidades do IBGE](https://servicodados.ibge.gov.br/api/v1/localidades/estados/27/municipios)

### Importar arquivo anual oficial

O importador aceita CSV e XLSX do conjunto anual “REPASSE FAF COM POPULAÇÃO” publicado nos [downloads do Portal FNS](https://portalfns.saude.gov.br/downloads/). O ano de referência é obrigatório. Os totais são anuais; não contêm necessariamente o mês de cada pagamento e não devem ser somados novamente com os lançamentos mensais. O hash do arquivo evita duplicação quando o mesmo arquivo é importado novamente.

```bash
java -jar target/fns-repasses.jar importar-anual --banco dados/anual-fns.sqlite --arquivo dados/fontes/repasse-faf-2020.csv --ano 2020
```

Os downloads e o banco de validação ficam em `dados/` e não entram no Git. A leitura do arquivo XLSX de 2025 neste ambiente foi executada com heap ampliado (`java -Xmx4g -jar ...`). Os resultados locais e os comandos completos estão em [Continuidade do Projeto](../Time%20Backend/Continuidade%20do%20Projeto.md).

### Fonte mensal alternativa da CGU

O Portal da Transparência da CGU oferece ZIP por mês em `https://portaldatransparencia.gov.br/download-de-dados/transferencias/AAAAMM`. O importador filtra UF `AL` e UG `257001` (Diretoria Executiva do Fundo Nacional de Saúde), persiste todas as colunas originais em `dados_fonte` e cria tabelas exclusivas `fonte_cgu_mensal` e `transferencia_cgu_mensal`. A faixa CGU em massa encontra AWS WAF (HTTP 405 “Human Verification”) a partir de 2022-04 nesta máquina; não contornar o desafio nem declarar essa faixa carregada.

```bash
java -jar target/fns-repasses.jar importar-cgu-mensal --arquivo dados/fontes/alternativas/202507_Transferencias.zip --mes 2025-07
java -jar target/fns-repasses.jar atualizar-cgu-mensal --de 2025-07 --ate 2025-07
curl 'http://127.0.0.1:8765/api/transferencias-cgu?mes=2025-07&municipio=AGUA+BRANCA'
```

`atualizar-cgu-mensal` baixa o ZIP direto da CGU por competência, guarda o arquivo em `dados/fontes/alternativas/` e importa o recorte AL/UG FNS no SQLite. Para períodos maiores, informe `--de` e `--ate` inclusivos; a execução é sequencial, faz pausa curta entre os meses e pode ser repetida para retomar, pois cada arquivo é deduplicado por hash.

A série CGU tem agregação mensal por favorecido e dimensões orçamentárias. O seu código municipal é SIAFI, mantido separado do IBGE, e sua classificação de transferência/modalidade não é o bloco nem o tipo de consulta da tela FNS. Os dados dessa rota não entram em `/api/repasses`, `/api/resumo` ou `/api/totais`.

## Testes

```bash
mkdir -p target/tmp
./mvnw -B -ntp -Djava.io.tmpdir=target/tmp test
```

A suíte atual tem 27 testes. `./mvnw -B -ntp clean verify` passou cobrindo coleta, reconciliação, cobertura, todos os filtros dedicados da Consulta Detalhada (bloco, grupo/componente, ação, CPF/CNPJ, entidade, esfera, processo, proposta, portaria, ordem bancária e faixa de data da OB), busca, ordenação, detalhe por ID, ranking por município, exportação CSV, comparação, inventário de fontes e CORS local. [Contrato da API para o Front-End](../CONTRATO-API-FRONTEND.md) · [Evidências de validação](../Time%20Backend/Continuidade%20do%20Projeto.md#revis%C3%A3o-da-entrega)
