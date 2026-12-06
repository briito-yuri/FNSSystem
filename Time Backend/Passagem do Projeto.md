# Passagem do projeto FNS Repasses

Use esta página para retomar o trabalho entre duas sessões de IA. O [Contrato da API para o Front-End](../CONTRATO-API-FRONTEND.md) organiza todas as rotas, regras de domínio e tipos TypeScript para o início do front-end. O [status do projeto](../status.md) resume a entrega e a [Continuidade do Projeto](Continuidade%20do%20Projeto.md#revis%C3%A3o-da-entrega) reúne decisões, medições e comandos de reprodução. As rotas da API e os comandos de carga estão no [README](../Projeto%20FNS%20Repasses/README.md).

## Onde começar

O repositório local tem um **espaço no fim do nome da pasta**. O trabalho usa a branch `feat/backend-fns`, no GitHub privado `briito-yuri/FNSSystem`. Use o diretório entre aspas.

```bash
cd '/Users/brito/Desktop/FNSSystem '
git status --short --branch
git branch --show-current
git log -6 --oneline --decorate
```

Em um checkout limpo, use `git switch feat/backend-fns` para selecionar a branch e `git pull --ff-only origin feat/backend-fns` para atualizá-la. Se houver mudanças locais, identifique pelo registro abaixo quem está trabalhando nos arquivos e preserve o trabalho em curso. Use commits que possam ser revisados individualmente e mantenha o envio à branch de trabalho sem `--force`. [Branch de trabalho](https://github.com/briito-yuri/FNSSystem/tree/feat/backend-fns)

O ponto publicado inclui `39dbfe8` (reconciliação e paginação do FNS), `4439ce8` (detalhe de pagamento e relatórios com cobertura), `0bbded3`/`4e04db0`/`d0e390d` (evidências, recarga seletiva e passagem), `8701b5a` (navegação no painel estático) e **`f1355fb` (fechamento completo da API back-end: `id` + `GET /api/repasses/{id}`, busca textual, ordenação, `GET /api/resumo/municipios`, `GET /api/repasses/exportar.csv`, `GET /api/comparacao`, `GET /api/fontes` e CORS local via `--origem-permitida`)**. A versão passou em **26 de 26 testes** (`./mvnw -B -ntp clean verify`) e todos os endpoints foram validados no JAR contra uma cópia íntegra da base padrão. [Contrato da API para o Front-End](../CONTRATO-API-FRONTEND.md)

Em Fundo a Fundo, a base reimportada ficou com 978 linhas em jan/2004 e 988 em fev/2004, com os mesmos totais líquidos da consulta estadual, respectivamente R$ 26.485.051,19 e R$ 25.439.365,39. A API do FNS agrupou 102 parcelas municipais em uma linha nesses recortes. O coletor também passou a retirar da consulta do Fundo Estadual a ocorrência municipal idêntica identificada em Maceió. [Resultados da reconciliação](Continuidade%20do%20Projeto.md#reconcilia%C3%A7%C3%A3o-por-entidade-e-por-munic%C3%ADpio)

**Base local de referência atualizada.** Foram reprocessadas 33 competências de Fundo a Fundo. Após ensaio numa cópia e backup da base local, as partições conferidas foram aplicadas ao banco padrão em uma transação seletiva. A auditoria posterior confirmou a resolução das 29 sobreposições candidatas e os seis deltas de paginação. O SQLite contém 389.198 lançamentos Fundo a Fundo e 63.724 de Outros Pagamentos, num total de **452.922 lançamentos em 552 competências por mês e modalidade**. `PRAGMA integrity_check` retornou `ok` e `PRAGMA foreign_key_check` voltou vazio. O backup anterior à atualização fica em `Projeto FNS Repasses/dados/fns-repasses-antes-reconciliacao-20261205-225819.sqlite`, ignorado pelo Git.

## Build e conferência local

Execute o build de uma sessão por vez no checkout compartilhado. Com JDK 17 ou posterior e o `sqlite3` instalado, os comandos abaixo criam uma cópia local com nome exclusivo e sobem o JAR com o agendamento desligado. O serviço fica aberto no terminal.

```bash
cd '/Users/brito/Desktop/FNSSystem /Projeto FNS Repasses'
./mvnw -B -ntp clean verify &&
  banco_revisao="dados/fns-passagem-$(date +%Y%m%d-%H%M%S)-$$.sqlite" &&
  sqlite3 -readonly dados/fns-repasses.sqlite ".backup \"$banco_revisao\"" &&
  sqlite3 "$banco_revisao" 'PRAGMA query_only=ON; PRAGMA integrity_check; PRAGMA foreign_key_check;' &&
  printf 'Base de revisão: %s\n' "$banco_revisao" &&
  java -jar target/fns-repasses.jar servir --banco "$banco_revisao" --porta 8766 --intervalo-minutos 0
```

Em outro terminal, confira a saúde, as lacunas e os totais. O recorte de dez/2003 a jan/2004 deve mostrar dezembro de 2003 como ausente. A consulta de dez/2004 deve mostrar Outros Pagamentos como coberto com zero.

```bash
curl -fsS 'http://127.0.0.1:8766/api/saude'
curl -fsS 'http://127.0.0.1:8766/api/cobertura/recorte?de=2003-12&ate=2004-01&tipoConsulta=2&tipoConsulta=3'
curl -fsS 'http://127.0.0.1:8766/api/cobertura/recorte?de=2004-12&ate=2004-12&tipoConsulta=3'
curl -fsS 'http://127.0.0.1:8766/api/totais?de=2004-01&ate=2004-01&tipoConsulta=2'
```

No [painel local](http://127.0.0.1:8766/), consulte de dez/2003 a jan/2004 com as duas modalidades. Abra um lançamento, feche o detalhe e prepare o relatório em ambos os formatos. Confira a lacuna, os totais, as 1.002 linhas do detalhado e o PDF. Para reproduzir a diferença na fonte, use o bloco Python autocontido do [registro de paginação e reconciliação](Continuidade%20do%20Projeto.md#revis%C3%A3o-da-entrega).

## Próximos passos em ordem

1. **Início do Front-End (próxima agenda).** O back-end está finalizado e não precisa de novas telas no HTML estático. O agente/time de front-end deve começar pelo [Contrato da API para o Front-End](../CONTRATO-API-FRONTEND.md) e subir o servidor local com `--origem-permitida http://localhost:<porta>` (ou via proxy).
2. **Manutenção do Back-End (sob demanda).** Caso o front-end precise de algum ajuste de contrato, novo agrupamento ou recarga de período específico do FNS, validar com `./mvnw -B -ntp clean verify`, conferir contra cópia da base e atualizar o contrato e o [status](../status.md).

As decisões já verificadas servem de ponto de partida. Preserve a granularidade municipal nas consultas e mantenha o teste da sobreposição por identidade e multiplicidade. A página única da fonte evita a paginação instável observada. Trate cobertura por mês e modalidade, distinguindo ausência de um mês processado com zero pagamentos. No relatório detalhado, mantenha a conferência de que todas as páginas vieram do mesmo recorte antes de liberar a impressão.

O SQLite de trabalho, as cópias, os arquivos baixados e os dados brutos ficam locais. Os agregados anuais e os dados complementares da CGU usam tabelas separadas da série mensal. A CGU tem cobertura parcial de jan/2020 a mar/2022 e jul/2025. O papel desta etapa é informar essa cobertura; exportação CSV e comparações entre períodos ou municípios ficam para uma etapa posterior. [Fontes e limites](../status.md#fontes-e-arquitetura)

## Registro compartilhado entre sessões

No início, leia a última entrada e registre seu nome, tarefa e arquivos que pretende editar. Se as duas sessões estiverem ativas, uma acompanha dados e evidências e a outra trabalha na próxima função do painel ou na revisão. Combinem pelo registro quem integra mudanças nos mesmos arquivos e quem executa uma carga sobre a mesma base. Ao concluir, acrescente resultados verificáveis, commit ou caminho relativo da evidência e a próxima ação. Uma resposta da outra sessão entra quando ela registrar o que verificou.

| Data e responsável | Evidência ou commit | Pergunta ou ação para a outra sessão | Situação |
| --- | --- | --- | --- |
| 05/12/2026 · Reconciliação e integração | `39dbfe8`, `4439ce8`, `0bbded3`, 23 testes e validação no Chromium | Conferir a recarga seletiva na cópia e registrar o estado do banco de referência. | Implementação verificada. |
| 05/12/2026 · Integração de dados | 33 competências aplicadas em transação, backup local e conferência de 452.922 lançamentos em 552 competências | Conferir a base em leitura e avançar para a navegação dos indicadores, conforme o próximo item do painel. | Recarga seletiva concluída e base padrão atualizada. |
| 05/12/2026 · Gestão e validação | `clean verify` com 23 testes e novo aceite no Chromium após a recarga completa | Ao assumir a próxima função, anotar aqui o responsável, os arquivos em uso e o recorte usado no teste. | JAR e painel prontos para a próxima sessão. |
| 05/12/2026 · Gerência de back-end (retomada) | `8701b5a`, `clean verify` com 24 testes e validação no Chromium sobre cópia da base (Alagoas `dez/2003–jan/2004`, Fundo Estadual `AL` `jan–fev/2004`, Maceió `2704302` `jul/2025` com filtros combinados, `dez/2004` zero e PDF) | Confirmar prioridade com o usuário entre exportação CSV dos lançamentos filtrados e comparação entre períodos/municípios. | Navegação de indicadores e grupos concluída e verificada. |
| 05/12/2026 · Gerência de back-end (fechamento) | `f1355fb`, `clean verify` com 26 testes, validação completa da API no JAR sobre cópia da base padrão e publicação de `CONTRATO-API-FRONTEND.md` | Iniciar a frente de front-end lendo `CONTRATO-API-FRONTEND.md` e subindo o JAR com `--origem-permitida` ou proxy. | **Back-end finalizado e pronto para o front-end.** |
| 06/12/2026 · Gerência de back-end (filtros completos FNS) | `e1c3c1b`, `clean verify` com 27 testes, esquema v5 com 8 índices de expressão validado em 452.922 linhas (`documento`, `processo`, `proposta`, `portaria`, `ordemBancaria`, `dataObDe`/`dataObAte`, `componente`/`grupo`, `acao`, `entidade`, `esfera`) e `main` publicada no GitHub | Usar [CONTRATO-API-FRONTEND.md](../CONTRATO-API-FRONTEND.md) na branch `main` para o desenvolvimento do front-end. | **Back-end 100% completo na `main`.** |
| 06/12/2026 · Gerência de back-end (inicializador) | `iniciar-backend.command` executável validado na porta `8765` (`/api/saude` 200 `{"estado":"ok"}`, CORS `OPTIONS 204`, `/api/fontes` 552/452.922, encerramento limpo e base padrão migrada para esquema v5 com `integrity_check = ok`) | Executar `./iniciar-backend.command` (ou duplo clique no macOS) para desenvolver o front-end conectado à API local. | **Inicializador pronto e back-end encerrado sem pendências.** |

Copie o modelo abaixo ao assumir ou devolver o trabalho.

```text
Data e hora:
Sessão responsável:
Tarefa e arquivos em uso:
Estado da branch e da base usada:
Evidência ou commit:
Pergunta ou ação para a próxima sessão:
Situação e próximo ponto de retomada:
```
