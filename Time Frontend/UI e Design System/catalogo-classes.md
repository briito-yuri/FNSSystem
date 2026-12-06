# Catálogo Oficial de Classes CSS & Estrutura HTML — FNS Repasses (Alagoas)

- **Identidade:** `V7.1.6 · Alagoas × Portfólio` (Desktop 1440px + Mobile 390px) + `V7.1.3 · Animações` + `Relatórios de PDFs · V3` (5 modelos A4)
- **Diretório CSS:** `frontend/css/`
- **Assets Oficiais da Logo YH:** `frontend/assets/logo/`
  - `assets/logo/logo-yh-escura.svg` (uso sobre fundos claros/creme/header/footer)
  - `assets/logo/logo-yh-clara.svg` (uso sobre fundo navy `#142B5B`, ex.: cabeçalho dos PDFs)
  - `assets/logo/logo-yh-escura-512.png`, `assets/logo/logo-yh-clara-512.png`, `assets/logo/logo-yh-caligrafia-pura.svg`, `assets/logo/logo-yh-transparente.svg`

---

## 1. Ordem de Importação no `frontend/index.html`

```html
<link rel="stylesheet" href="css/tokens.css" />
<link rel="stylesheet" href="css/base.css" />
<link rel="stylesheet" href="css/layout.css" />
<link rel="stylesheet" href="css/components.css" />
<link rel="stylesheet" href="css/animations.css" />
<link rel="stylesheet" href="css/print.css" />
```

---

## 2. Shell Principal (Header · 5 Abas Fichário · Corpo · Footer · Mobile Bottom Nav)

```html
<div class="app-page">
  <div class="app-shell">
    <!-- Cabeçalho Oficial -->
    <header class="app-header">
      <div class="app-header__top">
        <div class="app-brand">
          <div class="app-brand__logo yh-logo-shimmer">
            <img src="assets/logo/logo-yh-escura.svg" alt="Logo YH" />
          </div>
          <div class="app-brand__text-col">
            <div class="app-brand__identity">
              <h1 class="app-brand__title">FNS Repasses</h1>
              <!-- Bandeira de Alagoas: usar <canvas class="al-flag-canvas"> ou fallback <span class="al-flag-css"> -->
              <span class="al-flag-wrap" aria-hidden="true">
                <span class="al-flag-mast"></span>
                <canvas class="al-flag-canvas" width="68" height="44"></canvas>
              </span>
              <span class="neo-badge neo-badge--red app-brand__badge-desktop">ALAGOAS</span>
            </div>
            <span class="app-brand__mobile-sub">Julho de 2025 · Fundo a Fundo</span>
          </div>

          <span class="neo-pill neo-pill--pos app-brand__offline-desktop">
            <span class="status-dot"></span> Base local · Funciona sem internet
          </span>
          <span class="app-brand__meta tabular-nums">552 meses · 452.922 repasses</span>
        </div>

        <!-- Pílula compacta visível apenas no mobile -->
        <span class="neo-pill neo-pill--pos app-offline-pill-mobile">
          <span class="status-dot"></span> Sem internet
        </span>

        <!-- Ações Desktop -->
        <div class="app-header__actions app-header__actions-desktop">
          <div class="app-context-pill">
            <span class="status-dot status-dot--gold"></span>
            <span>Julho de 2025 · Fundo a Fundo</span>
          </div>
          <button type="button" class="neo-btn neo-btn--gold">↻ Atualizar FNS</button>
        </div>
      </div>

      <!-- 5 Abas Fichário Físicas (Desktop; ocultas em <= 768px) -->
      <nav class="folder-tabs" role="tablist" aria-label="Navegação principal">
        <button class="folder-tab is-active" role="tab" aria-selected="true" data-tab="overview">
          <span class="folder-tab__left">
            <span class="folder-tab__num">01</span>
            <span class="folder-tab__label">Visão Geral</span>
          </span>
          <span class="folder-tab__active-tag">● ATIVA</span>
        </button>
        <!-- Repetir para: 02 Município | 03 Lançamentos | 04 Comparativo | 05 Fontes & PDF -->
      </nav>
    </header>

    <!-- Corpo da Pasta (Fundo Creme #FFF9E7) -->
    <main class="app-folder-body">
      <section class="tab-panel is-active" id="panel-overview" role="tabpanel">...</section>
      <section class="tab-panel" id="panel-municipio" role="tabpanel">...</section>
      <section class="tab-panel" id="panel-lancamentos" role="tabpanel">...</section>
      <section class="tab-panel" id="panel-comparativo" role="tabpanel">...</section>
      <section class="tab-panel" id="panel-fontes" role="tabpanel">...</section>

      <!-- Rodapé Autoral -->
      <footer class="app-footer">
        <div class="app-footer__brand">
          <div class="app-footer__logo yh-logo-shimmer">
            <img src="assets/logo/logo-yh-escura.svg" alt="Logo YH" />
          </div>
          <div>
            <div class="app-footer__author">Projeto desenvolvido por Yuri Henrique</div>
            <div class="app-footer__sub">Design &amp; Engenharia · FNS Repasses Alagoas · Base local oficial</div>
          </div>
        </div>
        <div class="app-footer__links">
          <a class="neo-link-btn neo-link-btn--gold" href="https://briito-yuri.github.io/brito-yuri/" target="_blank" rel="noopener">
            Portfólio <span class="arrow">↗</span>
          </a>
          <a class="neo-link-btn neo-link-btn--navy" href="https://github.com/briito-yuri" target="_blank" rel="noopener">
            GitHub <span class="arrow">↗</span>
          </a>
          <a class="neo-link-btn neo-link-btn--white" href="https://www.linkedin.com/in/yuri-h-santos/" target="_blank" rel="noopener">
            LinkedIn <span class="arrow">↗</span>
          </a>
        </div>
      </footer>
    </main>
  </div>

  <!-- Bottom Nav Mobile Fixa (Visível <= 768px · 5 itens) -->
  <nav class="mobile-bottom-nav" aria-label="Navegação mobile">
    <button class="mobile-nav-item is-active" data-tab="overview">
      <span class="mobile-nav-item__num">01</span>
      <span class="mobile-nav-item__label">Geral</span>
    </button>
    <!-- 02 Munic. | 03 Lanç. | 04 Comp. | 05 Fontes -->
  </nav>
</div>
```

---

## 3. Catálogo de Classes por Domínio

### 3.1 Primitivos & Utilitários (`base.css`)
- **Números & Tipografia:** `.tabular-nums` *(obrigatório em todo valor `R$`, contagem e `%`)*, `.font-display`, `.font-mono`, `.text-muted`, `.text-navy`, `.text-al-blue`, `.text-gold`, `.text-pos`, `.text-neg`, `.text-right`, `.truncate`, `.sr-only`, `.hidden`.
- **Superfícies:** `.neo-card`, `.neo-card--tint`, `.neo-card--navy`, `.neo-card--gold`, `.neo-card--gold-soft`, `.neo-card--blue-pale`, `.neo-card--neg`, `.neo-card--pos`, `.neo-card--interactive`, `.neo-border`, `.neo-shadow`, `.alagoas-tricolor-bar`.
- **Badges & Pílulas:** `.neo-badge` (`--red`, `--navy`, `--blue`, `--blue-soft`, `--gold`, `--gold-soft`, `--pos`, `--neg`, `--pos-solid`, `--neg-solid`), `.neo-pill` (`--pos`, `--neg`, `--gold`, `--blue`, `--navy`), `.status-dot` (`--gold`, `--neg`, `--blue`).
- **Botões:** `.neo-btn` (`--gold`, `--navy` / `--primary`, `--blue`, `--danger`, `--tint`, `--sm`, `--lg`, `--block`), `.neo-link-btn` (`--gold`, `--navy`, `--white`, filho `.arrow`).

### 3.2 Grades de Layout das 5 Abas (`layout.css`)
- **Aba 01 Visão Geral:** `.context-bar` (opcional), `.kpi-grid-overview`, `.overview-main-grid` (Mapa + Top 7), `.overview-bottom-grid` (Evolução Mensal + Blocos).
- **Aba 02 Município:** `.context-bar` (`.context-bar__fields`, `.context-bar__actions`), `.kpi-grid-muni`, `.muni-mid-grid` (Evolução Empilhada + Localização/Peso), `.muni-bottom-grid` (3 colunas: Componentes SUS, Variação Divergente, Top 5 Ações).
- **Aba 03 Lançamentos:** `.filters-bar` (`.filters-bar__row`, `.filters-bar__row--compact`), `.tx-split-grid` (Tabela à esquerda + Drawer de Detalhe à direita).
- **Aba 04 Comparativo:** `.compare-hero-grid` (Lado A · Diferença · Lado B), `.compare-charts-grid` (Gráfico Divergente Vertical + Diferença Horizontal B − A).
- **Aba 05 Fontes & PDF:** `.sources-grid` (Grid 2×2: Cobertura, Sync FNS, Base Oficial, Prévia PDF).

### 3.3 KPIs & Panel Cards (`components.css`)
- **KPI:** `.kpi-card` + `.kpi-card--hero` (Navy `#142B5B`), filhos `.kpi-card__top`, `.kpi-card__kicker`, `.kpi-card__value`, `.kpi-card__sub`, `.kpi-card__badges`.
- **Deltas (Positivo Verde / Negativo Vermelho Alagoas):** `.delta-pill` (`--pos`, `--pos-solid`, `--neg`, `--neg-solid`, `--gold`, `--gold-soft`, `--navy-chip`, `--neutral`).
- **Card com Header/Footer:** `.panel-card`, `.panel-card__header`, `.panel-card__heading`, `.panel-card__title`, `.panel-card__subtitle`, `.panel-card__header-right`, `.panel-card__body`, `.panel-card__footer`.

### 3.4 Mapa de Alagoas & Ranking Top 7 (`components.css`)
- **Legenda:** `.al-map-legend`, `.al-map-legend__item`, `.al-map-swatch` (`--q1`, `--q2`, `--q3`, `--q4`, `--capital`).
- **Palco do Mapa:** `.al-map-stage`, `<svg class="al-map-svg">`, caminhos `<path class="al-map-muni al-map-muni--q1..q4">` (`--q0`, `--capital`, `.is-selected`).
- **Tooltip:** `.al-map-tooltip` (`.al-map-tooltip__title`, `.al-map-tooltip__value`, `.al-map-tooltip__hint`).
- **Inset Card Fundo Estadual (`AL ≠ Maceió`):** `.al-map-state-inset` (`.al-map-state-inset__kicker`, `.al-map-state-inset__pill`, `.al-map-state-inset__title`, `.al-map-state-inset__value`, `.al-map-state-inset__meta`).
- **Ranking:** `.ranking-list`, `.ranking-item` (`.ranking-item--state` para destacar o Fundo Estadual), `.ranking-item__rank`, `.ranking-item__info`, `.ranking-item__name`, `.ranking-item__meta`, `.ranking-item__bar-track`, `.ranking-item__bar-fill`, `.ranking-item__right`, `.ranking-item__value`, `.ranking-item__pct`, `.ranking-compare-cta`.

### 3.5 Gráficos SVG, Barras & Gráfico Divergente (`components.css`)
- **Containers:** `.chart-container`, `.chart-svg`, `.chart-legend` (`.chart-legend__item`, `.chart-legend__dot--navy|--blue|--blue-bar|--gold|--red|--pos|--neg`), `.chart-clickable-hint`, `.chart-tooltip`.
- **Evolução Mensal (clicável):** `<g class="bar-group">`, `<rect class="bar-rect">` (`--active`, `--peak`, `--faf`, `--outros`), `.chart-mean-line`, `.chart-axis-line`, `.chart-grid-line`, `.chart-axis-label`, `.chart-value-label`.
- **Barras Horizontais (Blocos / Componentes / Top 5):** `.hbar-list`, `.hbar-row` (`.hbar-row__top`, `.hbar-row__label`, `.hbar-row__val`, `.hbar-track`, `.hbar-fill` `--blue|--gold|--pos|--neg`), `.sem-bloco-callout` (`.sem-bloco-callout__title`).
- **Divergente Vertical (Pra Cima e Pra Baixo):** `.diverging-chart`, `.diverging-zero-line`, `.diverging-bar--pos`, `.diverging-bar--neg`, `.diverging-label--pos`, `.diverging-label--neg`, `.diverging-summary-pills`.
- **Divergente Horizontal (B − A):** `.hdiv-list`, `.hdiv-row` (`.hdiv-row__label`, `.hdiv-track`, `.hdiv-half--neg`, `.hdiv-axis`, `.hdiv-half--pos`, `.hdiv-bar--neg`, `.hdiv-bar--pos`, `.hdiv-row__val`).
- **Localização e Peso do Município (Aba 02):** `.muni-weight-grid`, `.muni-weight-hero` (`.muni-weight-hero__pct`), `.muni-bench-list`, `.muni-bench-row`.

### 3.6 Controles de Filtro, Tabela & Detalhe (`components.css`)
- **Campos:** `.field-group` (`.field-group--grow`), `.field-label`, `.neo-input` (`--period`, `--tint`), `.neo-select` (`--period`), `.period-range-group`, `.period-range-arrow`, `.search-input-wrap` (`.search-input-wrap__icon`), `.modalidade-pills`, `.filter-pill` (`.is-active`), `.btn-count-badge`, `.filter-summary-bar`.
- **Chips Removíveis:** `.active-filters-strip`, `.filter-chip` (`.filter-chip__remove`).
- **Tabela Desktop & Cards Mobile:** `.tx-desktop-table-wrap` > `.table-wrap` > `.neo-table` (`th.is-sortable`, `tr.is-selected`, `.tx-ob-code`, `.tx-id-sub`, `.tx-amount`); no mobile (`<= 768px`), `.tx-desktop-table-wrap` oculta e `.tx-mobile-list` > `.tx-mobile-card` (`.is-selected`, `__top`, `__title`, `__footer`, `__value`) aparece automaticamente.
- **Paginação:** `.pagination-bar`, `.pagination-controls`, `.page-btn` (`.is-active`).
- **Drawer de Detalhe:** `.tx-detail-panel` (adicionar `.is-open` no mobile para abrir em tela cheia acima da bottom nav), `.tx-detail-header` (`__top`, `.tx-detail-back-btn`, `__kicker`, `__title`), `.tx-detail-body`, `.tx-detail-amount-box` (`__label`, `__value`, `__meta`), `.tx-detail-section` (`__title`), `.tx-kv-grid` (`--single`), `.tx-kv-item` (`--full`), `.tx-kv-label`, `.tx-kv-value`.

### 3.7 Comparativo, Cobertura 3 Estados, Sync FNS & Prévia PDF (`components.css`)
- **Comparativo:** `.compare-side-card` (`--a`, `--b`, `__value`), `.compare-diff-card` (`--neg`, `--pos`, `__value`), `.compare-summary-box`.
- **Cobertura:** `.coverage-legend` (`.cov-dot--covered|--zero|--missing`), `.coverage-matrix-wrap`, `.coverage-table`, `.cov-cell` (`--covered`, `--zero`, `--missing`), `.coverage-summary-cards`, `.cov-mini-box` (`--pos`, `--zero`, `--neg`).
- **Sync FNS:** `.sync-checkbox-group`, `.sync-checkbox-label`, `.sync-progress-box`, `.sync-progress-top`, `.sync-progress-track`, `.sync-progress-fill`, `.sync-status-line`, `.sync-offline-note`.
- **Prévia PDF na Aba 05:** `.pdf-preview-frame`, `.pdf-mini-sheet` (`__head`, `__body`), `.pdf-actions-row`.

### 3.8 Modais (`06 · Card do Mês` e `07 · Filtros Avançados FNS`)
- **Estrutura Comum:** `<div class="neo-modal-backdrop is-open">` > `<div class="neo-modal">` > `.alagoas-tricolor-bar` *(opcional no topo do Card do Mês)* + `.neo-modal__header` (`__title-wrap`, `__kicker`, `__title`, `.neo-modal__close`) + `.neo-modal__subbar` + `.neo-modal__body` + `.neo-modal__footer`.
- **Card do Mês (`06`):** `.month-groups-grid` > 3 colunas `.month-group-col` (`--state` Dourado, `--muni` Azul, `--outros` Vermelho) com `__head`, `__title`, `__body`, `__total`, `.month-pay-item` (`__info`, `__name`, `__meta`, `__val`), `__more`.
- **Filtros Avançados (`07`):** `.adv-filters-grid` > 3 colunas `.adv-filter-col` (`--sus` Dourado, `--benef` Azul, `--ob` Vermelho) com `__head`, `__body`, `.adv-chip-group`, `.adv-toggle-chip` (`.is-active`, `--gold`).

### 3.9 Estados (Loading, Empty, Erro & Toast)
- `.neo-skeleton` (`--text`, `--title`, `--card`), `.empty-state` (`__title`, `__desc`), `.error-banner`, `.warning-banner`, `.toast-container` > `.neo-toast` (`--pos`, `--neg`, `--gold`).

---

## 4. Relatórios de PDFs · V3 (5 Modelos A4 · `print.css`)

Para gerar/imprimir qualquer um dos **5 modelos A4 (`PDF 01` Resumido, `PDF 02` Detalhado Multi-pág., `PDF 03` Comparativo A×B, `PDF 04` Município, `PDF 05` Ficha OB)**:
1. Injete o HTML do relatório dentro de `<div id="pdf-print-root" class="pdf-print-root">` (fora de `.app-page`).
2. Para prévia em tela, adicione `.is-preview` em `.pdf-print-root`.
3. Antes de `window.print()`, adicione `document.body.classList.add('is-printing-pdf')` e remova no evento `afterprint`. O `print.css` oculta toda a UI interativa e imprime somente `.pdf-sheet` em A4 (`@page { size: A4 portrait; margin: 10mm 11mm; }`) com cores preservadas (`print-color-adjust: exact`), `thead` repetido em múltiplas páginas e `break-inside: avoid` nos blocos e linhas.

**Classes principais dos 5 PDFs:**
- **Folha & Cabeçalho:** `.pdf-sheet`, `.pdf-header` (`__tricolor`, `__inner`, `__brand`, `__logo`, `__kicker`, `__title`, `__subtitle`, `__meta`, `__meta-line`, `__page-pill`), `.pdf-body`, `.pdf-block`, `.pdf-footer` (`__left`, `__logo`, `__author`).
- **PDF 01 (Resumido) & PDF 04 (Município):** `.pdf-filters-box` (`__title`, `__coverage` `--gold|--warn`), `.pdf-kpi-row` > `.pdf-kpi-box` (`--hero`, `__label`, `__value`, `__meta`), `.pdf-section` (`__head`, `__head--tint`, `__title`, `__body`), `.pdf-note-box`, `.pdf-two-col` (`--equal`), `.pdf-summary-box`, `.pdf-bullet-list`, `.pdf-source-caption`.
- **PDF 02 (Detalhado Multi-página):** `.pdf-table` (`.pdf-row--state`), `.pdf-totals-box`, `.pdf-totals-row` (`--grand`).
- **PDF 03 (Comparativo A × B):** `.pdf-compare-top` > `.pdf-compare-card` (`--a`, `--b`, `--diff-neg`, `--diff-pos`), `.pdf-table`, `.pdf-summary-box`.
- **PDF 05 (Ficha do Pagamento / OB):** `.pdf-ob-hero` (`__code`, `__amount-box`, `__amount-val`), `.pdf-kv-grid` (`.pdf-kv-item--full`, `.pdf-kv-label`, `.pdf-kv-value`), `.pdf-ob-context-grid` > `.pdf-ob-metric-card` (`--blue`, `--pos`, `__val`).

---

## 5. Animações (`animations.css` · `V7.1.3`)

- **A01 Logo YH:** aplicar `.yh-logo-shimmer` no wrapper da imagem `logo-yh-escura.svg` / `logo-yh-clara.svg` (recorte octogonal exato + sweep 5s + hover 0.9s).
- **A02 Bandeira AL:** envolver `<canvas class="al-flag-canvas">` (ou fallback `<span class="al-flag-css">`) em `.al-flag-wrap` (com `.al-flag-wrap--sm` no mobile se desejado).
- **A03 Interações:** automáticas via classes `.neo-btn`, `.neo-card--interactive`, `.al-map-state-inset`, `.folder-tab`, `.bar-group`, `.al-map-muni`, `.neo-link-btn` (`-3px` + `.arrow` deslizando `2px, -2px`) e `.neo-modal-backdrop.is-open .neo-modal` (spring 240ms desktop / bottom-sheet mobile).
- **Acessibilidade:** `@media (prefers-reduced-motion: reduce)` desativa todos os loops e deslocamentos automaticamente.
