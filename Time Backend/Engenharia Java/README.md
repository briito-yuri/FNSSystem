# Engenharia Java

Responsável pela persistência SQLite, pelas consultas e pelo funcionamento da API local, da linha de comando e do agendamento de atualizações.

## Implementação e revisão

- Implementei a substituição transacional dos dados de cada período, o registro de cobertura de meses sem pagamentos e as consultas paginadas e agrupadas por mês, bloco e tipo de repasse. Os valores são armazenados em centavos. [SqliteRepositorio.java](../../Projeto%20FNS%20Repasses/src/main/java/br/gov/fnsrepasses/banco/SqliteRepositorio.java) · [FiltroConsulta.java](../../Projeto%20FNS%20Repasses/src/main/java/br/gov/fnsrepasses/banco/FiltroConsulta.java)
- Assumi a manutenção da API local existente, revisei seus filtros, paginação, consulta de cobertura e acionamento da atualização. Ajustei a validação de origem local para o formato de endereço da porta HTTP 80. [ServidorLocal.java](../../Projeto%20FNS%20Repasses/src/main/java/br/gov/fnsrepasses/ServidorLocal.java)
- Revisei o agendamento e a execução pela linha de comando. Cada mês é gravado depois da validação da resposta completa da fonte. A trava por banco impede atualizações simultâneas, inclusive quando CLI e API abrem o mesmo arquivo. [Atualizador.java](../../Projeto%20FNS%20Repasses/src/main/java/br/gov/fnsrepasses/Atualizador.java) · [Aplicacao.java](../../Projeto%20FNS%20Repasses/src/main/java/br/gov/fnsrepasses/Aplicacao.java)

O estado de `GET /api/atualizacoes` acompanha as atualizações da instância da API que atende à chamada. Uma atualização iniciada pela CLI apresenta o progresso no terminal. A API pode consultar os meses já gravados no SQLite durante uma atualização.

## Modalidades e histórico

- Implementei a migração transacional para o esquema 2. Pagamentos existentes e meses já conferidos recebem o código 2 do Fundo a Fundo. A cobertura de Outros Pagamentos, código 3, é registrada separadamente por mês. [SqliteRepositorio.java](../../Projeto%20FNS%20Repasses/src/main/java/br/gov/fnsrepasses/banco/SqliteRepositorio.java)
- As datas explícitas de consulta e atualização aceitam anos históricos publicados pelo FNS. `de=2004&ate=2006` abrange o período de janeiro de 2004 a dezembro de 2006. Também é possível escolher meses específicos. Janeiro de 2020 permanece como ponto de partida padrão da atualização quando a data inicial é omitida. [Intervalo.java](../../Projeto%20FNS%20Repasses/src/main/java/br/gov/fnsrepasses/Intervalo.java)
- A API aceita seleções combinadas por modalidade, bloco e tipo de repasse. `GET /api/totais` calcula o agregado da seleção. `GET /api/opcoes` usa o recorte da consulta para listar os rótulos de blocos e tipos de repasse encontrados nos dados locais. [ServidorLocal.java](../../Projeto%20FNS%20Repasses/src/main/java/br/gov/fnsrepasses/ServidorLocal.java)

## Ingestão e API de fontes mensais alternativas

- A migração v4 acrescenta `fonte_cgu_mensal` e `transferencia_cgu_mensal` sem alterar os contratos das tabelas mensais do FNS ou anuais. O importador lê CSV dentro do ZIP mensal da CGU, filtra AL + UG 257001 (Fundo Nacional de Saúde), registra SHA-256/origem/período e preserva todas as 36 colunas originais em JSON para auditoria.
- `importar-cgu-mensal --arquivo <zip> --mes AAAA-MM` importa o snapshot. `GET /api/transferencias-cgu?mes=AAAA-MM&municipio=...` consulta essa fonte separada, pagina linhas, totaliza o valor e inclui a procedência.
- `atualizar-cgu-mensal --de AAAA-MM --ate AAAA-MM` baixa cada ZIP oficial em sequência, com pausa curta, guarda cópia local e importa cada competência. O hash garante idempotência ao repetir uma faixa.
- A interface local está em `/` e chama os endpoints de consulta e atualização, mostra indicadores/série mensal, lista os pagamentos e imprime relatório com filtros e valores. Os agregados anual FNS e mensal CGU seguem em rotas separadas.
- O código municipal CGU/SIAFI é guardado como fornecido e não convertido automaticamente para IBGE. A fonte não publica bloco FNS, ordem bancária ou data de pagamento individual; seus valores mensais não entram nos agregados de `/api/repasses`, `/api/resumo` e `/api/totais`.

### Verificação da retomada do commit 3142658

- Reduzi o timeout de conexão FNS para 5 s e por requisição para 15 s, mantendo no máximo três tentativas com espera incremental em erros de rede/429/5xx. Nesta máquina, `curl --connect-timeout 3 --max-time 6` à raiz e a `/recursos/anos` expirou em ~3,011 s (curl 28, HTTP 000). A rota oficial de downloads FNS respondeu 200.
- Interface adicionada em `src/main/resources/web/index.html`, servida na raiz, com filtros, dashboard, evolução mensal, tabela paginada, botão de atualização e impressão. `BackendIntegracaoTest` verifica status, tipo HTML e presença das ações.
- Smoke test na base local: raiz HTTP 200; `/api/totais?de=2020-01&ate=2020-01&tipoConsulta=2` retornou 664 pagamentos FNS e líquido de 9.649.110.014 centavos.
- CGU: o comando de faixa 2020-01–2026-12 importou até 2022-03 e recebeu 405 “Human Verification” a partir de 2022-04. Foram conferidos os 27 CSVs importados contra SQLite: 31.958 linhas, 482.304.818.232 centavos, todos os meses coincidentes. As competências restantes não são declaradas carregadas.
- `./mvnw -B -ntp clean verify`: `BUILD SUCCESS`; 12 testes, sem falhas/erros/ignorados.
- A importação real de julho/2025 passou a partir do SQLite principal, que foi migrado de v1 para v4. O histórico FNS de 136.497 repasses/84 meses permaneceu igual. Uma base anual v3 também migrou para v4 mantendo 2.206 linhas de 2020 e 2.487 de 2025.

Exemplo de coleta pelo terminal para um mês histórico de Fundo a Fundo.

```bash
java -jar target/fns-repasses.jar atualizar --de 2004-01 --ate 2004-01 --tipo-consulta 2
```

## Verificação

- Compilei a persistência com destino Java 17 e validei a recriação de um intervalo sem duplicatas, a preservação dos dados após uma falha de gravação, os filtros por nome, código IBGE e Fundo Estadual, a paginação e os valores em centavos.
- Compilei a alteração do servidor isoladamente e verifiquei respostas HTTP para origem local e outra origem em uma porta dinâmica. O sistema operacional negou a abertura da porta 80 para o teste de escuta nessa porta.
