/**
 * Aba 01 · Visão Geral & Mapa de Alagoas (Desktop + M01 Mobile) — V7.1.6.
 */

import {
  getCoberturaRecorte,
  getResumo,
  getResumoMunicipios,
  getTotais,
  isAbortError,
} from '../api.js';
import {
  renderAlagoasChoroplethMap,
  renderEvolucaoMensalChart,
  renderHorizontalBarsChart,
} from '../charts.js';
import {
  EMPTY_DISPLAY,
  escapeHtml,
  formatCompetenciaCurta,
  formatCompetenciaPorExtenso,
  formatCurrencyCompact,
  formatCurrencyFromCentavos,
  formatDataBr,
  formatInteger,
  formatModalidade,
  formatPercent,
  safeText,
} from '../formatters.js';
import {
  abrirCardMes,
  contarFiltrosAvancadosAtivos,
  drillDownParaLancamentos,
  getFiltrosParaApi,
  getState,
  resetFiltros,
  setAbaAtiva,
  setComparativo,
  setFiltrosAvancadosAberto,
  setFiltrosGlobais,
  setMunicipioDashboard,
} from '../state.js';

let lastOverviewSnapshot = null;

export function getLastOverviewSnapshot() {
  return lastOverviewSnapshot;
}

function agruparSerieMensal(resumoRows = []) {
  const byComp = new Map();
  for (const row of resumoRows) {
    const ano = Number(row.ano);
    const mes = Number(row.mes);
    if (!ano || !mes) continue;
    const comp = `${ano}-${String(mes).padStart(2, '0')}`;
    let entry = byComp.get(comp);
    if (!entry) {
      entry = {
        competencia: comp,
        ano,
        mes,
        label: formatCompetenciaCurta(comp),
        liquidoCentavos: 0,
        valorCentavos: 0,
        brutoCentavos: 0,
        descontoCentavos: 0,
        quantidade: 0,
        fafCentavos: 0,
        outrosCentavos: 0,
      };
      byComp.set(comp, entry);
    }
    const liq = Number(row.liquidoCentavos || 0);
    entry.liquidoCentavos += liq;
    entry.valorCentavos += liq;
    entry.brutoCentavos += Number(row.brutoCentavos || 0);
    entry.descontoCentavos += Number(row.descontoCentavos || 0);
    entry.quantidade += Number(row.quantidade || 0);
    if (Number(row.tipoConsulta) === 2) entry.fafCentavos += liq;
    if (Number(row.tipoConsulta) === 3) entry.outrosCentavos += liq;
  }
  return [...byComp.values()].sort((a, b) => a.competencia.localeCompare(b.competencia));
}

function agruparPorBloco(resumoRows = []) {
  const map = new Map();
  let totalLiq = 0;
  for (const row of resumoRows) {
    const nome = safeText(row.bloco, 'Sem bloco informado pelo FNS');
    const liq = Number(row.liquidoCentavos || 0);
    totalLiq += liq;
    let item = map.get(nome);
    if (!item) {
      item = {
        id: nome,
        nome,
        label: nome,
        liquidoCentavos: 0,
        valorCentavos: 0,
        quantidade: 0,
        isSemBloco: nome.toLowerCase().includes('sem bloco'),
      };
      map.set(nome, item);
    }
    item.liquidoCentavos += liq;
    item.valorCentavos += liq;
    item.quantidade += Number(row.quantidade || 0);
  }
  return [...map.values()]
    .map((item) => ({
      ...item,
      percentual: totalLiq > 0 ? (item.liquidoCentavos / totalLiq) * 100 : 0,
    }))
    .sort((a, b) => b.liquidoCentavos - a.liquidoCentavos);
}

function renderLoadingSkeleton(container) {
  container.innerHTML = `
    <div class="kpi-grid-overview">
      <div class="neo-skeleton neo-skeleton--card"></div>
      <div class="neo-skeleton neo-skeleton--card"></div>
      <div class="neo-skeleton neo-skeleton--card"></div>
      <div class="neo-skeleton neo-skeleton--card"></div>
    </div>
    <div class="overview-main-grid">
      <div class="neo-skeleton neo-skeleton--card" style="min-height:380px;"></div>
      <div class="neo-skeleton neo-skeleton--card" style="min-height:380px;"></div>
    </div>
    <div class="overview-bottom-grid">
      <div class="neo-skeleton neo-skeleton--card" style="min-height:260px;"></div>
      <div class="neo-skeleton neo-skeleton--card" style="min-height:260px;"></div>
    </div>
  `;
}

export async function renderVisaoGeralView(container, ctx) {
  if (!container) return;

  const state = getState();
  const filtros = state.filtrosGlobais;
  const apiFiltros = getFiltrosParaApi(filtros);
  const opcoes = ctx.getOpcoes() || {};
  const advCount = contarFiltrosAvancadosAtivos(filtros);

  const periodoTexto = ctx.formatPeriodoAtual(filtros);
  const modalidadeTexto = formatModalidade(filtros.tipoConsulta);
  const isSingleMonth = Boolean(filtros.de && filtros.ate && filtros.de === filtros.ate);
  const anoReferencia = filtros.ate
    ? Number(String(filtros.ate).slice(0, 4))
    : filtros.de
      ? Number(String(filtros.de).slice(0, 4))
      : 2025;

  // Render filter shell immediately + skeletons for data area
  const municipiosOpt = Array.isArray(opcoes.municipios) ? opcoes.municipios : [];
  const tcAtivo = filtros.tipoConsulta.length === 1 ? filtros.tipoConsulta[0] : 'todas';

  container.innerHTML = `
    <div class="context-bar">
      <div class="context-bar__fields">
        <div class="field-group">
          <label class="field-label" for="vg-de">PERÍODO</label>
          <div class="period-range-group">
            <input
              id="vg-de"
              type="month"
              class="neo-input neo-input--period font-mono"
              value="${escapeHtml(filtros.de || '')}"
              min="2004-01"
              max="2026-12"
              aria-label="Mês inicial"
            />
            <span class="period-range-arrow" aria-hidden="true">→</span>
            <input
              id="vg-ate"
              type="month"
              class="neo-input neo-input--period font-mono"
              value="${escapeHtml(filtros.ate || '')}"
              min="2004-01"
              max="2026-12"
              aria-label="Mês final"
            />
          </div>
        </div>

        <div class="field-group">
          <label class="field-label" for="vg-municipio">TERRITÓRIO</label>
          <select id="vg-municipio" class="neo-select">
            <option value="">Todo o Estado (102 municípios + AL)</option>
            <option value="AL" ${filtros.municipio === 'AL' ? 'selected' : ''}>
              Fundo Estadual de Saúde (AL ≠ Maceió)
            </option>
            ${municipiosOpt
              .map(
                (m) => `
              <option value="${escapeHtml(m.codigo)}" ${filtros.municipio === m.codigo ? 'selected' : ''}>
                ${escapeHtml(m.nome)} (${escapeHtml(m.codigo)})
              </option>
            `
              )
              .join('')}
          </select>
        </div>

        <div class="field-group">
          <span class="field-label">MODALIDADE</span>
          <div class="modalidade-pills" role="group" aria-label="Filtrar modalidade">
            <button type="button" class="filter-pill ${tcAtivo === 'todas' ? 'is-active' : ''}" data-vg-tc="todas">
              Todas
            </button>
            <button type="button" class="filter-pill ${tcAtivo === '2' ? 'is-active' : ''}" data-vg-tc="2">
              Fundo a Fundo
            </button>
            <button type="button" class="filter-pill ${tcAtivo === '3' ? 'is-active' : ''}" data-vg-tc="3">
              Outros Pagamentos
            </button>
          </div>
        </div>
      </div>

      <div class="context-bar__actions">
        <button type="button" class="neo-btn neo-btn--sm" data-vg-open-adv>
          ⚙ Filtros Avançados
          ${advCount > 0 ? `<span class="btn-count-badge">${advCount}</span>` : `<span class="btn-count-badge">+11</span>`}
        </button>
        <button type="button" class="neo-btn neo-btn--sm neo-btn--gold" data-vg-pdf-resumido>
          ↓ PDF Resumido
        </button>
      </div>
    </div>

    ${ctx.renderActiveFilterChips(filtros, opcoes)}

    <div id="vg-content"></div>
  `;

  bindTopControls(container, ctx);

  const contentEl = container.querySelector('#vg-content');
  renderLoadingSkeleton(contentEl);

  try {
    const filtrosSerie = { ...apiFiltros };
    if (isSingleMonth && Number.isInteger(anoReferencia)) {
      delete filtrosSerie.de;
      delete filtrosSerie.ate;
      filtrosSerie.ano = anoReferencia;
    }

    const [totais, resumo, resumoMunicipios, coberturaRecorte, resumoSerieAnual] = await Promise.all([
      getTotais(apiFiltros, { key: 'vg-totais' }),
      getResumo(apiFiltros, { key: 'vg-resumo' }),
      getResumoMunicipios(apiFiltros, { key: 'vg-municipios' }),
      getCoberturaRecorte(apiFiltros, { key: 'vg-cobertura' }),
      isSingleMonth
        ? getResumo(filtrosSerie, { key: 'vg-serie-ano' })
        : Promise.resolve(null),
    ]);

    const municipiosList = Array.isArray(resumoMunicipios) ? resumoMunicipios : [];
    const fundoEstadual = municipiosList.find((m) => m.codigoMunicipio === 'AL') || null;
    const itensMunicipios = municipiosList.filter((m) => m.codigoMunicipio !== 'AL');
    const top7 = municipiosList.slice(0, 7);

    const resumoArr = Array.isArray(resumo) ? resumo : [];
    const serieMensal = agruparSerieMensal(Array.isArray(resumoSerieAnual) ? resumoSerieAnual : resumoArr);
    const blocos = agruparPorBloco(resumoArr);
    const blocoSemInfo = blocos.find((b) => b.isSemBloco) || null;
    const faltantes = Array.isArray(coberturaRecorte?.faltantes) ? coberturaRecorte.faltantes : [];
    const cobertos = Array.isArray(coberturaRecorte?.cobertos) ? coberturaRecorte.cobertos : [];
    const zerosCount = cobertos.filter((c) => Number(c.quantidade || 0) === 0).length;

    const liq = Number(totais?.liquidoCentavos || 0);
    const bruto = totais?.brutoCentavos !== null && totais?.brutoCentavos !== undefined ? Number(totais.brutoCentavos) : null;
    const desc = totais?.descontoCentavos !== null && totais?.descontoCentavos !== undefined ? Number(totais.descontoCentavos) : null;
    const qtd = Number(totais?.quantidade || 0);
    const descPct = bruto && bruto > 0 && desc !== null ? (desc / bruto) * 100 : null;
    const preservacaoPct = bruto && bruto > 0 ? (liq / bruto) * 100 : null;

    const fontes = ctx.getFontes();
    const ultimaAtualizacao = fontes?.fnsMensal?.modalidades?.[0]?.ultimaAtualizacao;

    lastOverviewSnapshot = {
      filtros: { ...filtros },
      periodoTexto,
      modalidadeTexto,
      totais,
      resumo: resumoArr,
      serieMensal,
      blocos,
      municipiosList,
      fundoEstadual,
      itensMunicipios,
      top7,
      coberturaRecorte,
    };

    const entidadesComRepasse = municipiosList.length;
    const coberturaBadge =
      faltantes.length === 0
        ? `${formatInteger(entidadesComRepasse)} entidades · 100% coberto`
        : `${formatInteger(entidadesComRepasse)} entidades · ${faltantes.length} mês(es) ausente(s)`;

    const activeComp = isSingleMonth
      ? filtros.de
      : serieMensal.length > 0
        ? serieMensal[serieMensal.length - 1].competencia
        : null;

    const maceioItem = itensMunicipios.find((m) => m.codigoMunicipio === '2704302') || null;
    const diffMaceioEstadoPct =
      maceioItem && fundoEstadual && maceioItem.liquidoCentavos > 0
        ? ((fundoEstadual.liquidoCentavos - maceioItem.liquidoCentavos) / maceioItem.liquidoCentavos) * 100
        : null;

    contentEl.innerHTML = `
      ${
        faltantes.length > 0
          ? `
        <div class="warning-banner" role="status">
          <div>
            <strong>Atenção — meses ausentes neste recorte:</strong>
            ${escapeHtml(
              `${faltantes.length} competência(s) ainda não foram importadas para a base local e não entram nos totais exibidos (${faltantes
                .slice(0, 6)
                .map((f) => `${formatCompetenciaCurta(`${f.ano}-${String(f.mes).padStart(2, '0')}`)} (${formatModalidade(f.tipoConsulta)})`)
                .join(', ')}${faltantes.length > 6 ? '…' : ''}).`
            )}
          </div>
          <button type="button" class="neo-btn neo-btn--sm neo-btn--gold" data-vg-go-sync>
            ↻ Atualizar em Fontes
          </button>
        </div>
      `
          : ''
      }

      ${
        qtd === 0
          ? `
        <div class="empty-state">
          <div class="empty-state__title">Nenhum repasse encontrado para este recorte</div>
          <div class="empty-state__desc">
            Não há pagamentos registrados para ${escapeHtml(periodoTexto)} (${escapeHtml(modalidadeTexto)}) com os filtros atuais.
          </div>
          <button type="button" class="neo-btn neo-btn--sm neo-btn--gold" data-vg-reset>
            Limpar filtros
          </button>
        </div>
      `
          : `
        <!-- 4 KPIs Oficiais -->
        <section class="kpi-grid-overview" aria-label="Indicadores principais do recorte">
          <article class="kpi-card kpi-card--hero">
            <div class="kpi-card__top">
              <span class="kpi-card__kicker">TOTAL LÍQUIDO · ${escapeHtml(periodoTexto.toUpperCase())} · ${escapeHtml(modalidadeTexto.toUpperCase())}</span>
            </div>
            <div class="kpi-card__value tabular-nums">${escapeHtml(formatCurrencyFromCentavos(liq))}</div>
            <div class="kpi-card__badges">
              <span class="delta-pill delta-pill--gold">${escapeHtml(coberturaBadge)}</span>
              ${
                zerosCount > 0
                  ? `<span class="delta-pill delta-pill--navy-chip">${escapeHtml(formatInteger(zerosCount))} mês(es) consultado(s) sem pagamento</span>`
                  : ''
              }
            </div>
          </article>

          <article class="kpi-card">
            <div class="kpi-card__top">
              <span class="kpi-card__kicker">VALOR BRUTO</span>
              <span class="delta-pill delta-pill--neutral">Base local</span>
            </div>
            <div class="kpi-card__value tabular-nums">${escapeHtml(formatCurrencyFromCentavos(bruto))}</div>
            <div class="kpi-card__sub">
              ${
                faltantes.length === 0
                  ? 'Repasses mensais · 0 meses ausentes'
                  : `Repasses mensais · ${faltantes.length} mês(es) ausente(s)`
              }
            </div>
          </article>

          <article class="kpi-card">
            <div class="kpi-card__top">
              <span class="kpi-card__kicker">DESCONTOS</span>
              <span class="delta-pill delta-pill--gold-soft tabular-nums">
                ${descPct !== null ? `${escapeHtml(formatPercent(descPct, { decimals: 2 }))} do bruto` : EMPTY_DISPLAY}
              </span>
            </div>
            <div class="kpi-card__value tabular-nums">${escapeHtml(formatCurrencyFromCentavos(desc))}</div>
            <div class="kpi-card__sub tabular-nums">
              Preservação líquida: <strong>${preservacaoPct !== null ? escapeHtml(formatPercent(preservacaoPct, { decimals: 2 })) : EMPTY_DISPLAY}</strong>
            </div>
          </article>

          <article class="kpi-card neo-card--interactive" data-vg-open-lancamentos role="button" tabindex="0" title="Abrir tabela completa de lançamentos">
            <div class="kpi-card__top">
              <span class="kpi-card__kicker">PAGAMENTOS</span>
              <span class="delta-pill delta-pill--pos">Ver tabela →</span>
            </div>
            <div class="kpi-card__value tabular-nums">${escapeHtml(formatInteger(qtd))}</div>
            <div class="kpi-card__sub">
              102 municípios + Fundo Estadual (AL)
            </div>
          </article>
        </section>

        <!-- Mapa Coroplético de Alagoas + Principais 7 Destinos -->
        <section class="overview-main-grid" aria-label="Mapa territorial e principais destinos">
          <article class="panel-card">
            <div class="panel-card__header">
              <div class="panel-card__heading">
                <h2 class="panel-card__title">MAPA DE ALAGOAS · ${escapeHtml(periodoTexto.toUpperCase())}</h2>
                <p class="panel-card__subtitle">
                  102 municípios em 4 faixas de repasse (Maceió em Dourado) · Fundo Estadual (AL) separado ao lado
                </p>
              </div>
              <div class="panel-card__header-right">
                <div class="al-map-legend" aria-label="Legenda das faixas de repasse">
                  <span class="al-map-legend__item"><span class="al-map-swatch al-map-swatch--q1"></span>&lt;2mi</span>
                  <span class="al-map-legend__item"><span class="al-map-swatch al-map-swatch--q2"></span>2–6mi</span>
                  <span class="al-map-legend__item"><span class="al-map-swatch al-map-swatch--q3"></span>6–20mi</span>
                  <span class="al-map-legend__item"><span class="al-map-swatch al-map-swatch--q4"></span>&gt;20mi</span>
                </div>
              </div>
            </div>
            <div class="panel-card__body">
              <div id="vg-alagoas-map"></div>
            </div>
          </article>

          <article class="panel-card">
            <div class="panel-card__header">
              <div class="panel-card__heading">
                <h2 class="panel-card__title">PRINCIPAIS DESTINOS · TOP 7</h2>
                <p class="panel-card__subtitle">
                  Municípios e esfera estadual · ${escapeHtml(periodoTexto)} · ${escapeHtml(modalidadeTexto)}
                </p>
              </div>
              <div class="panel-card__header-right">
                <span class="neo-badge neo-badge--gold-soft">AL ≠ MACEIÓ</span>
              </div>
            </div>
            <div class="panel-card__body">
              <div class="ranking-list">
                ${top7
                  .map((item, idx) => {
                    const isState = item.codigoMunicipio === 'AL';
                    const pct = liq > 0 ? (Number(item.liquidoCentavos || 0) / liq) * 100 : 0;
                    const maxVal = top7[0]?.liquidoCentavos || 1;
                    const barW = Math.max(4, Math.min(100, (Number(item.liquidoCentavos || 0) / maxVal) * 100));
                    const pos = String(idx + 1).padStart(2, '0');
                    const displayName = isState ? 'Fundo Estadual de Saúde' : safeText(item.municipio);
                    const sub = isState
                      ? `AL · Estadual · ≠ Maceió · ${formatInteger(item.quantidade)} lanç.`
                      : `${safeText(item.codigoMunicipio)} · Municipal · ${formatInteger(item.quantidade)} lanç.`;
                    return `
                      <button
                        type="button"
                        class="ranking-item ${isState ? 'ranking-item--state' : ''}"
                        data-vg-rank-code="${escapeHtml(item.codigoMunicipio)}"
                        title="${isState ? 'Filtrar lançamentos do Fundo Estadual (AL)' : `Abrir dashboard de ${escapeHtml(displayName)}`}"
                      >
                        <span class="ranking-item__rank">${pos}</span>
                        <div class="ranking-item__info">
                          <div class="ranking-item__name truncate">${escapeHtml(displayName)}</div>
                          <div class="ranking-item__meta truncate">${escapeHtml(sub)}</div>
                          <div class="ranking-item__bar-track">
                            <div class="ranking-item__bar-fill" style="width:${barW.toFixed(1)}%;"></div>
                          </div>
                        </div>
                        <div class="ranking-item__right">
                          <div class="ranking-item__value tabular-nums">${escapeHtml(formatCurrencyFromCentavos(item.liquidoCentavos))}</div>
                          <div class="ranking-item__pct tabular-nums">${escapeHtml(formatPercent(pct, { decimals: 2 }))}</div>
                        </div>
                      </button>
                    `;
                  })
                  .join('')}
              </div>

              ${
                maceioItem && fundoEstadual
                  ? `
                <div class="ranking-compare-cta">
                  <span>
                    Comparar Maceió (2704302) × Fundo Estadual (AL)
                    ${
                      diffMaceioEstadoPct !== null
                        ? `<strong class="tabular-nums ${diffMaceioEstadoPct < 0 ? 'text-neg' : 'text-pos'}"> · ${escapeHtml(formatPercent(diffMaceioEstadoPct, { signed: true, decimals: 2 }))}</strong>`
                        : ''
                    }
                  </span>
                  <button type="button" class="neo-btn neo-btn--sm neo-btn--gold" data-vg-compare-maceio-al>
                    Comparar →
                  </button>
                </div>
              `
                  : ''
              }
            </div>
          </article>
        </section>

        <!-- Evolução Mensal (clicável → Modal 06) + Blocos de Financiamento -->
        <section class="overview-bottom-grid" aria-label="Evolução temporal e blocos de financiamento">
          <article class="panel-card">
            <div class="panel-card__header">
              <div class="panel-card__heading">
                <h2 class="panel-card__title">
                  EVOLUÇÃO MENSAL ${isSingleMonth ? escapeHtml(String(anoReferencia)) : ''} · ${escapeHtml(modalidadeTexto.toUpperCase())}
                </h2>
                <p class="panel-card__subtitle">
                  Valores líquidos em R$ · Clique em qualquer barra para abrir o Card do Mês
                </p>
              </div>
              <div class="panel-card__header-right">
                <span class="chart-clickable-hint">Clique no mês → abre card</span>
              </div>
            </div>
            <div class="panel-card__body">
              <div id="vg-evolucao-chart" class="chart-container"></div>
            </div>
            <div class="panel-card__footer">
              <span>
                ${
                  faltantes.length === 0
                    ? `✓ Cobertura: 100% coberto · ${zerosCount} sem pagamento · 0 ausentes`
                    : `⚠ ${faltantes.length} competência(s) ausente(s) no recorte`
                }
              </span>
              <span class="tabular-nums">${escapeHtml(formatInteger(serieMensal.length))} competência(s) exibida(s)</span>
            </div>
          </article>

          <article class="panel-card">
            <div class="panel-card__header">
              <div class="panel-card__heading">
                <h2 class="panel-card__title">BLOCOS DE FINANCIAMENTO</h2>
                <p class="panel-card__subtitle">Clique em um bloco para filtrar lançamentos</p>
              </div>
            </div>
            <div class="panel-card__body">
              <div id="vg-blocos-chart"></div>
              ${
                blocoSemInfo
                  ? `
                <div class="sem-bloco-callout" style="margin-top:12px;">
                  <span class="neo-badge neo-badge--gold">CÓD. 0</span>
                  <div>
                    <div class="sem-bloco-callout__title">Sem bloco informado pelo FNS</div>
                    <div class="tabular-nums" style="font-size:12px;">
                      ${escapeHtml(formatInteger(blocoSemInfo.quantidade))} lançamentos ·
                      <strong>${escapeHtml(formatCurrencyFromCentavos(blocoSemInfo.liquidoCentavos))}</strong>
                      (${escapeHtml(formatPercent(blocoSemInfo.percentual, { decimals: 2 }))})
                    </div>
                  </div>
                </div>
              `
                  : ''
              }
            </div>
            <div class="panel-card__footer">
              <span>Fonte: FNS — Consulta Detalhada${ultimaAtualizacao ? ` · Atualizado em ${escapeHtml(formatDataBr(ultimaAtualizacao))}` : ''}</span>
            </div>
          </article>
        </section>
      `
      }
    `;

    // Mount SVG charts when there is data
    if (qtd > 0) {
      const mapEl = contentEl.querySelector('#vg-alagoas-map');
      if (mapEl) {
        renderAlagoasChoroplethMap(mapEl, {
          itensMunicipios,
          fundoEstadual,
          municipioAtivo: filtros.municipio || null,
          onSelectMunicipio: (codigoIbge) => {
            if (codigoIbge && codigoIbge !== 'AL') {
              setMunicipioDashboard(codigoIbge);
              setAbaAtiva('municipio');
            }
          },
          onSelectFundoEstadual: () => {
            drillDownParaLancamentos({ municipio: 'AL' });
          },
        });
      }

      const evolEl = contentEl.querySelector('#vg-evolucao-chart');
      if (evolEl) {
        renderEvolucaoMensalChart(evolEl, {
          serieMensal,
          activeCompetencia: activeComp,
          onSelectMes: (mesObj) => {
            const comp = typeof mesObj === 'string' ? mesObj : mesObj?.competencia;
            if (!comp) return;
            const [y, m] = String(comp).split('-').map(Number);
            abrirCardMes({ competencia: comp, ano: y, mes: m, municipio: filtros.municipio || '' });
          },
        });
      }

      const blocosEl = contentEl.querySelector('#vg-blocos-chart');
      if (blocosEl) {
        renderHorizontalBarsChart(blocosEl, {
          itens: blocos,
          maxItems: 6,
          tone: 'blue',
          onSelectItem: (item) => {
            const nomeBloco = item?.nome || item?.label;
            if (nomeBloco) {
              drillDownParaLancamentos({ bloco: [nomeBloco] });
            }
          },
        });
      }
    }

    bindContentEvents(contentEl, ctx, { filtros, periodoTexto, modalidadeTexto });
  } catch (err) {
    if (isAbortError(err)) return;
    ctx.onApiError(err);
    contentEl.innerHTML = `
      <div class="error-banner">
        <div>
          <strong>Não foi possível carregar a Visão Geral.</strong>
          <span>${escapeHtml(err.message || 'Erro ao consultar o serviço local.')}</span>
        </div>
        <button type="button" class="neo-btn neo-btn--sm neo-btn--gold" data-vg-retry>
          ↻ Tentar novamente
        </button>
      </div>
    `;
    contentEl.querySelector('[data-vg-retry]')?.addEventListener('click', () => {
      renderVisaoGeralView(container, ctx);
    });
  }
}

function bindTopControls(container, ctx) {
  const deInput = container.querySelector('#vg-de');
  const ateInput = container.querySelector('#vg-ate');
  const munSelect = container.querySelector('#vg-municipio');

  const applyPeriod = () => {
    const de = deInput?.value || '';
    const ate = ateInput?.value || '';
    if (de && ate && de > ate) {
      ctx.showToast('O mês inicial não pode ser maior que o mês final.', 'neg');
      return;
    }
    setFiltrosGlobais({ de, ate });
  };

  deInput?.addEventListener('change', applyPeriod);
  ateInput?.addEventListener('change', applyPeriod);
  munSelect?.addEventListener('change', () => {
    setFiltrosGlobais({ municipio: munSelect.value });
  });

  container.querySelectorAll('[data-vg-tc]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.dataset.vgTc;
      setFiltrosGlobais({ tipoConsulta: val === 'todas' ? [] : [val] });
    });
  });

  container.querySelector('[data-vg-open-adv]')?.addEventListener('click', () => {
    setFiltrosAvancadosAberto(true);
  });

  container.querySelector('[data-vg-pdf-resumido]')?.addEventListener('click', () => {
    ctx.openPdf('resumido', lastOverviewSnapshot || { filtros: getState().filtrosGlobais });
  });
}

function bindContentEvents(contentEl, ctx, { filtros }) {
  contentEl.querySelector('[data-vg-go-sync]')?.addEventListener('click', () => {
    setAbaAtiva('fontes');
  });

  contentEl.querySelector('[data-vg-reset]')?.addEventListener('click', () => {
    resetFiltros({ manterPeriodo: false, comPeriodoPadrao: true });
  });

  const openLancEl = contentEl.querySelector('[data-vg-open-lancamentos]');
  if (openLancEl) {
    const go = () => setAbaAtiva('lancamentos');
    openLancEl.addEventListener('click', go);
    openLancEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        go();
      }
    });
  }

  contentEl.querySelectorAll('[data-vg-rank-code]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const code = btn.dataset.vgRankCode;
      if (!code) return;
      if (code === 'AL') {
        drillDownParaLancamentos({ municipio: 'AL' });
      } else {
        setMunicipioDashboard(code);
        setAbaAtiva('municipio');
      }
    });
  });

  contentEl.querySelector('[data-vg-compare-maceio-al]')?.addEventListener('click', () => {
    setComparativo({
      modo: 'municipios',
      municipioA: '2704302',
      municipioB: 'AL',
      filtrosCompartilhados: {
        de: filtros.de || '2025-01',
        ate: filtros.ate || '2025-12',
        tipoConsulta: [...(filtros.tipoConsulta || [])],
      },
    });
    setAbaAtiva('comparativo');
  });
}
