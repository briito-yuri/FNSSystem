# Telas e Integração

Subagente responsável: `engenheiro-telas`

## Missão

Construir a estrutura HTML e todos os módulos de telas, gráficos, tabelas, modais e relatórios interativos do **FNS Repasses**, conectando o Design System (`frontend/css/`) à camada de dados (`api.js`, `formatters.js`, `state.js`) com fidelidade máxima ao `V7.1.6` (Desktop + Mobile).

## Mapa de Telas (`V7.1.6` Unificado — Interface Limpa)

### Desktop (5 abas fichário + 2 modais + detalhe)
1. **`01 · Visão Geral`:** KPIs consolidados, Mapa Coroplético de Alagoas com Inset Card isolado para o Fundo Estadual (`AL`), Principais Destinos, Evolução Mensal clicável (abre `06 Card do Mês`) e Distribuição por Blocos de Financiamento.
2. **`02 · Município`:** Dashboard dedicado a 1 município entre os 102 de Alagoas (padrão `2704302` Maceió, nunca `AL`), com evolução empilhada + média, destaque no mapa, componentes SUS, variação mensal e Top 5 ações.
3. **`03 · Lançamentos`:** Busca textual, filtros combinados + contador de filtros avançados, tabela paginada e ordenável, preservação de `"Sem bloco informado pelo FNS"`, download CSV (`/api/repasses/exportar.csv`) e painel/modal de detalhe completo (`/api/repasses/{id}`).
4. **`04 · Comparativo`:** Comparação Lado a Lado (`Períodos` ou `Municípios`) com gráfico divergente destacando variações negativas em vermelho/coral e positivas em verde/turquesa.
5. **`05 · Fontes & PDF`:** Cobertura em 3 estados (coberto, consultado com 0 pagamentos, ausente), sincronização manual com barra de progresso (`POST`/`GET /api/atualizacoes`), informações limpas da base `FNS — Consulta Detalhada` e gerador modular dos 5 relatórios A4 oficiais (`Relatórios de PDFs · V3`: `Resumido`, `Detalhado`, `Comparativo A × B`, `Relatório do Município` e `Ficha do Pagamento / OB`).
6. **Modais:** `06 · Card do Mês` (resumo detalhado do mês + atalho para lançamentos) e `07 · Filtros Avançados FNS` (os 11 filtros detalhados do contrato).

### Mobile (`M01`–`M08`)
- Adaptação responsiva completa com navegação inferior fixa de 5 itens (`Geral`, `Munic.`, `Lanç.`, `Comp.`, `Fontes`) e modais/drawers otimizados para toque.

## Notas de Implementação

- Seguir a especificação detalhada de componentes e layouts em `spec-v716.md` nesta pasta.
- Manter o módulo de relatórios PDF desacoplado seguindo os 5 modelos de `Relatórios de PDFs · V3` (`resumido`, `detalhado`, `comparativo`, `municipio`, `ficha-ob`) via `state.modais.relatorioPdfModal`.
- Utilizar exclusivamente `escapeHtml` ao injetar textos da API no DOM e cancelar requisições em voo ao trocar de aba ou filtros.
