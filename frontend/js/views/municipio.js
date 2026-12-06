/**
 * Aba 02 · Dashboard do Município (1 de 102 · sem Estado AL) — V7.1.6 (Desktop + M02 Mobile).
 */

import {
  MUNICIPIOS_ALAGOAS,
  getMunicipioAlagoas,
} from '../alagoas-map-data.js';
import {
  getCoberturaRecorte,
  getRepasses,
  getResumo,
  getResumoMunicipios,
  getTotais,
  isAbortError,
} from '../api.js';
import {
  renderDivergentChart,
  renderHorizontalBarsChart,
  renderMunicipioLocationMap,
  renderMunicipioStackedChart,
} from '../charts.js';
import {
  EMPTY_DISPLAY,
  escapeHtml,
  formatCompetenciaCurta,
  formatCurrencyCompact,
  formatCurrencyFromCentavos,
  formatInteger,
  formatModalidade,
  formatPercent,
  safeText,
} from '../formatters.js';
import {
  enhanceNeoPeriodPickers,
  enhanceNeoSelects,
} from '../neo-controls.js';
import {
  MUNICIPIO_PADRAO_DASHBOARD,
  abrirCardMes,
  drillDownParaLancamentos,
  getFiltrosParaApi,
  getState,
  setAbaAtiva,
  setComparativo,
  setFiltrosGlobais,
  setMunicipioDashboard,
} from '../state.js';

let lastMunicipioSnapshot = null;

export function getLastMunicipioSnapshot() {
  return lastMunicipioSnapshot;
}

function buildSerieEmpilhada(resumoRows = []) {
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
        fafCentavos: 0,
        outrosCentavos: 0,
        liquidoCentavos: 0,
        totalCentavos: 0,
        valorCentavos: 0,
        quantidade: 0,
        fafQtd: 0,
        outrosQtd: 0,
      };
      byComp.set(comp, entry);
    }
    const liq = Number(row.liquidoCentavos || 0);
    const qtd = Number(row.quantidade || 0);
    entry.liquidoCentavos += liq;
    entry.totalCentavos += liq;
    entry.valorCentavos += liq;
    entry.quantidade += qtd;
    if (Number(row.tipoConsulta) === 2) {
      entry.fafCentavos += liq;
      entry.fafQtd += qtd;
    } else if (Number(row.tipoConsulta) === 3) {
      entry.outrosCentavos += liq;
      entry.outrosQtd += qtd;
    }
  }
  return [...byComp.values()].sort((a, b) => a.competencia.localeCompare(b.competencia));
}

function buildVariacaoMensal(serie = []) {
  const out = [];
  for (let i = 1; i < serie.length; i += 1) {
    const prev = serie[i - 1];
    const curr = serie[i];
    const diff = curr.liquidoCentavos - prev.liquidoCentavos;
    const pct = prev.liquidoCentavos > 0 ? (diff / prev.liquidoCentavos) * 100 : 0;
    out.push({
      id: curr.competencia,
      competencia: curr.competencia,
      label: curr.label,
      valor: pct,
      variacaoPct: pct,
      diferencaCentavos: diff,
      deltaCentavos: diff,
      liquidoCentavos: diff,
      valorCentavos: diff,
    });
  }
  return out;
}

function aggregateComponentesEAcoes(repasses = [], resumo = []) {
  const compMap = new Map();
  const acaoMap = new Map();
  let totalAmostra = 0;

  for (const row of repasses) {
    const rep = row.repasse || {};
    const det = rep.detalhes || {};
    const liq = Number(rep.liquidoCentavos || 0);
    totalAmostra += liq;

    const compNome = safeText(det.componente || det.grupo || rep.bloco, 'Sem bloco informado pelo FNS');
    let cItem = compMap.get(compNome);
    if (!cItem) {
      cItem = {
        id: compNome,
        nome: compNome,
        label: compNome,
        liquidoCentavos: 0,
        valorCentavos: 0,
        quantidade: 0,
        isSemBloco: compNome.toLowerCase().includes('sem bloco'),
      };
      compMap.set(compNome, cItem);
    }
    cItem.liquidoCentavos += liq;
    cItem.valorCentavos += liq;
    cItem.quantidade += 1;

    const acaoNome = safeText(det.acao, '');
    const acaoCod = safeText(det.codigoAcao, '');
    const acaoLabel = acaoNome || (acaoCod ? `Ação ${acaoCod}` : safeText(rep.bloco, 'Sem ação informada'));
    const acaoKey = acaoCod ? `${acaoCod} · ${acaoLabel}` : acaoLabel;
    let aItem = acaoMap.get(acaoKey);
    if (!aItem) {
      aItem = {
        id: acaoCod || acaoLabel,
        codigo: acaoCod || null,
        nome: acaoLabel,
        label: acaoLabel,
        liquidoCentavos: 0,
        valorCentavos: 0,
        quantidade: 0,
      };
      acaoMap.set(acaoKey, aItem);
    }
    aItem.liquidoCentavos += liq;
    aItem.valorCentavos += liq;
    aItem.quantidade += 1;
  }

  // Fallback para blocos do resumo caso a lista de repasses venha vazia
  if (compMap.size === 0 && resumo.length > 0) {
    let totRes = 0;
    for (const r of resumo) {
      const nm = safeText(r.bloco, 'Sem bloco informado pelo FNS');
      const liq = Number(r.liquidoCentavos || 0);
      totRes += liq;
      const item = compMap.get(nm) || {
        id: nm,
        nome: nm,
        label: nm,
        liquidoCentavos: 0,
        valorCentavos: 0,
        quantidade: 0,
        isSemBloco: nm.toLowerCase().includes('sem bloco'),
      };
      item.liquidoCentavos += liq;
      item.valorCentavos += liq;
      item.quantidade += Number(r.quantidade || 0);
      compMap.set(nm, item);
    }
    totalAmostra = totRes;
  }

  const componentes = [...compMap.values()]
    .map((x) => ({
      ...x,
      percentual: totalAmostra > 0 ? (x.liquidoCentavos / totalAmostra) * 100 : 0,
    }))
    .sort((a, b) => b.liquidoCentavos - a.liquidoCentavos);

  const acoes = [...acaoMap.values()]
    .map((x) => ({
      ...x,
      percentual: totalAmostra > 0 ? (x.liquidoCentavos / totalAmostra) * 100 : 0,
    }))
    .sort((a, b) => b.liquidoCentavos - a.liquidoCentavos);

  return { componentes, acoes };
}

export async function renderMunicipioView(container, ctx) {
  if (!container) return;

  const state = getState();
  const filtros = state.filtrosGlobais;
  const opcoes = ctx.getOpcoes() || {};

  // Lista exclusiva dos 102 municípios (NUNCA Estado AL)
  const municipios102 =
    Array.isArray(opcoes.municipios) && opcoes.municipios.length > 0
      ? opcoes.municipios
      : MUNICIPIOS_ALAGOAS.map((m) => ({ codigo: m.codigoIbge, nome: m.nome }));

  const codSelecionado =
    state.municipioDashboard && state.municipioDashboard !== 'AL'
      ? state.municipioDashboard
      : MUNICIPIO_PADRAO_DASHBOARD;

  const munOpt = municipios102.find((m) => m.codigo === codSelecionado) || municipios102[0];
  const munMeta = getMunicipioAlagoas(codSelecionado);
  const nomeMunicipio = munOpt?.nome || munMeta?.nome || 'Maceió';
  const mesorregiao = munMeta?.mesorregiao || 'Alagoas';

  const tcAtivo = filtros.tipoConsulta.length === 1 ? filtros.tipoConsulta[0] : 'todas';
  const periodoTexto = ctx.formatPeriodoAtual(filtros);
  const modalidadeTexto = formatModalidade(filtros.tipoConsulta);

  container.innerHTML = `
    <div class="context-bar">
      <div class="context-bar__fields">
        <div class="field-group field-group--grow" style="min-width:240px;">
          <label class="field-label" for="mun-select">MUNICÍPIO SELECIONADO (SOMENTE 1 DE 102)</label>
          <select id="mun-select" class="neo-select">
            ${municipios102
              .map(
                (m) => `
              <option value="${escapeHtml(m.codigo)}" ${m.codigo === codSelecionado ? 'selected' : ''}>
                ${escapeHtml(m.nome)} · IBGE ${escapeHtml(m.codigo)}
              </option>
            `
              )
              .join('')}
          </select>
        </div>

        <div class="field-group">
          <label class="field-label" for="mun-de">PERÍODO</label>
          <div class="period-range-group">
            <input
              id="mun-de"
              type="month"
              class="neo-input neo-input--period font-mono"
              value="${escapeHtml(filtros.de || '')}"
              min="2004-01"
              max="2026-12"
              aria-label="Mês inicial"
            />
            <span class="period-range-arrow" aria-hidden="true">→</span>
            <input
              id="mun-ate"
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
          <span class="field-label">MODALIDADE</span>
          <div class="modalidade-pills" role="group" aria-label="Filtrar modalidade do município">
            <button type="button" class="filter-pill ${tcAtivo === 'todas' ? 'is-active' : ''}" data-mun-tc="todas">Todas</button>
            <button type="button" class="filter-pill ${tcAtivo === '2' ? 'is-active' : ''}" data-mun-tc="2">Fundo a Fundo</button>
            <button type="button" class="filter-pill ${tcAtivo === '3' ? 'is-active' : ''}" data-mun-tc="3">Outros</button>
          </div>
        </div>
      </div>

      <div class="context-bar__actions">
        <span class="neo-badge neo-badge--gold-soft" title="O Fundo Estadual (AL) é analisado separadamente na Visão Geral, Lançamentos e Comparativo">
          Sem Estado AL
        </span>
        <button type="button" class="neo-btn neo-btn--sm" data-mun-compare>
          ⇄ Comparar
        </button>
        <button type="button" class="neo-btn neo-btn--sm neo-btn--navy" data-mun-pdf>
          ↓ PDF do Município
        </button>
        <button
          type="button"
          class="neo-btn neo-btn--sm neo-btn--gold"
          data-mun-pdf-completo
          title="Baixar Dossiê Completo A4 deste município (gráficos, componentes, Top 5 ações e lançamentos)"
        >
          ★ Relatório Completo
        </button>
      </div>
    </div>

    <div id="mun-content">
      <div class="kpi-grid-muni">
        <div class="neo-skeleton neo-skeleton--card"></div>
        <div class="neo-skeleton neo-skeleton--card"></div>
        <div class="neo-skeleton neo-skeleton--card"></div>
        <div class="neo-skeleton neo-skeleton--card"></div>
      </div>
      <div class="muni-mid-grid">
        <div class="neo-skeleton neo-skeleton--card" style="min-height:340px;"></div>
        <div class="neo-skeleton neo-skeleton--card" style="min-height:340px;"></div>
      </div>
    </div>
  `;

  bindMunicipioControls(container, ctx, codSelecionado);
  enhanceNeoSelects?.(container);
  enhanceNeoPeriodPickers?.(container);

  const contentEl = container.querySelector('#mun-content');
  const filtrosBase = getFiltrosParaApi(filtros);
  const filtrosSemMun = { ...filtrosBase };
  delete filtrosSemMun.municipio;
  const filtrosMun = { ...filtrosSemMun, municipio: codSelecionado };

  try {
    const [totais, resumo, rankingEstado, coberturaRecorte, paginaAmostra] = await Promise.all([
      getTotais(filtrosMun, { key: 'mun-totais' }),
      getResumo(filtrosMun, { key: 'mun-resumo' }),
      getResumoMunicipios(filtrosSemMun, { key: 'mun-ranking-al' }),
      getCoberturaRecorte(filtrosMun, { key: 'mun-cobertura' }),
      getRepasses(
        { ...filtrosMun, ordenarPor: 'liquido', direcao: 'desc', limite: 500, deslocamento: 0 },
        { key: 'mun-repasses' }
      ),
    ]);

    const resumoArr = Array.isArray(resumo) ? resumo : [];
    const serieMensal = buildSerieEmpilhada(resumoArr);
    const variacaoMensal = buildVariacaoMensal(serieMensal);

    const rankingApenas102 = (Array.isArray(rankingEstado) ? rankingEstado : []).filter(
      (m) => m.codigoMunicipio !== 'AL'
    );
    const totalMunicipalAl = rankingApenas102.reduce((acc, m) => acc + Number(m.liquidoCentavos || 0), 0);
    const media102Centavos = rankingApenas102.length > 0 ? Math.round(totalMunicipalAl / 102) : 0;
    const posIndex = rankingApenas102.findIndex((m) => m.codigoMunicipio === codSelecionado);
    const posicaoRanking = posIndex >= 0 ? posIndex + 1 : null;

    const liq = Number(totais?.liquidoCentavos || 0);
    const bruto = totais?.brutoCentavos !== null && totais?.brutoCentavos !== undefined ? Number(totais.brutoCentavos) : null;
    const desc = totais?.descontoCentavos !== null && totais?.descontoCentavos !== undefined ? Number(totais.descontoCentavos) : null;
    const qtd = Number(totais?.quantidade || 0);

    const fafTotal = serieMensal.reduce((s, m) => s + m.fafCentavos, 0);
    const outrosTotal = serieMensal.reduce((s, m) => s + m.outrosCentavos, 0);
    const fafQtd = serieMensal.reduce((s, m) => s + m.fafQtd, 0);
    const outrosQtd = serieMensal.reduce((s, m) => s + m.outrosQtd, 0);

    const mediaMensalCentavos = serieMensal.length > 0 ? Math.round(liq / serieMensal.length) : 0;
    const ticketMedioCentavos = qtd > 0 ? Math.round(liq / qtd) : null;
    const participacaoAlPct = totalMunicipalAl > 0 ? (liq / totalMunicipalAl) * 100 : 0;
    const multiploMedia = media102Centavos > 0 ? liq / media102Centavos : 0;
    const preservacaoPct = bruto && bruto > 0 ? (liq / bruto) * 100 : null;
    const descPct = bruto && bruto > 0 && desc !== null ? (desc / bruto) * 100 : null;

    const faltantes = Array.isArray(coberturaRecorte?.faltantes) ? coberturaRecorte.faltantes : [];
    const cobertos = Array.isArray(coberturaRecorte?.cobertos) ? coberturaRecorte.cobertos : [];

    const { componentes, acoes } = aggregateComponentesEAcoes(paginaAmostra?.itens || [], resumoArr);
    const top5Acoes = acoes.slice(0, 5);
    const semBlocoResumo = resumoArr.filter((r) => String(r.bloco || '').toLowerCase().includes('sem bloco'));
    const semBlocoQtd = semBlocoResumo.reduce((s, r) => s + Number(r.quantidade || 0), 0);
    const semBlocoLiq = semBlocoResumo.reduce((s, r) => s + Number(r.liquidoCentavos || 0), 0);

    const picoMes = serieMensal.reduce((best, cur) => (!best || cur.liquidoCentavos > best.liquidoCentavos ? cur : best), null);
    const menorMes = serieMensal.reduce((best, cur) => (!best || cur.liquidoCentavos < best.liquidoCentavos ? cur : best), null);
    const maiorAlta = variacaoMensal.reduce((best, cur) => (!best || cur.variacaoPct > best.variacaoPct ? cur : best), null);
    const maiorQueda = variacaoMensal.reduce((best, cur) => (!best || cur.variacaoPct < best.variacaoPct ? cur : best), null);

    // Benchmark items for "vs Média dos 102 municípios"
    const lider1 = rankingApenas102[0] || null;
    const lider2 = rankingApenas102[1] || null;
    const benchRef =
      lider1 && lider1.codigoMunicipio !== codSelecionado
        ? { label: `${lider1.municipio} (#1)`, val: Number(lider1.liquidoCentavos || 0) }
        : lider2
          ? { label: `${lider2.municipio} (#2)`, val: Number(lider2.liquidoCentavos || 0) }
          : null;
    const maxBench = Math.max(liq, benchRef?.val || 0, media102Centavos, 1);

    lastMunicipioSnapshot = {
      codigoIbge: codSelecionado,
      codigoMunicipio: codSelecionado,
      nomeMunicipio,
      mesorregiao,
      filtros: { ...filtrosMun },
      periodoTexto,
      modalidadeTexto,
      totais,
      fafTotal,
      outrosTotal,
      fafQtd,
      outrosQtd,
      mediaMensalCentavos,
      ticketMedioCentavos,
      posicaoRanking,
      participacaoAlPct,
      media102Centavos,
      multiploMedia,
      serieMensal,
      variacaoMensal,
      componentes,
      top5Acoes,
      semBlocoQtd,
      semBlocoLiq,
      picoMes,
      menorMes,
      maiorAlta,
      maiorQueda,
      benchRef,
      coberturaRecorte,
    };

    contentEl.innerHTML = `
      ${
        faltantes.length > 0
          ? `
        <div class="warning-banner" role="status">
          <div>
            <strong>Meses ausentes no recorte:</strong>
            ${escapeHtml(`${faltantes.length} competência(s) ainda não constam na base local e não entram nos totais.`)}
          </div>
          <button type="button" class="neo-btn neo-btn--sm neo-btn--gold" data-mun-go-fontes>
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
          <div class="empty-state__title">Sem pagamentos para ${escapeHtml(nomeMunicipio)} neste período</div>
          <div class="empty-state__desc">
            Nenhum repasse encontrado em ${escapeHtml(periodoTexto)} (${escapeHtml(modalidadeTexto)}). Ajuste o período ou a modalidade acima.
          </div>
        </div>
      `
          : `
        <!-- 4 KPIs do Município -->
        <section class="kpi-grid-muni" aria-label="Indicadores do município">
          <article class="kpi-card kpi-card--hero">
            <div class="kpi-card__top">
              <span class="kpi-card__kicker">TOTAL LÍQUIDO · ${escapeHtml(nomeMunicipio.toUpperCase())}</span>
            </div>
            <div class="kpi-card__value tabular-nums">${escapeHtml(formatCurrencyFromCentavos(liq))}</div>
            <div class="kpi-card__badges">
              <span class="delta-pill delta-pill--gold tabular-nums">F. a Fundo: ${escapeHtml(formatCurrencyCompact(fafTotal))}</span>
              <span class="delta-pill delta-pill--navy-chip tabular-nums">Outros: ${escapeHtml(formatCurrencyCompact(outrosTotal))}</span>
            </div>
          </article>

          <article class="kpi-card">
            <div class="kpi-card__top">
              <span class="kpi-card__kicker">VALOR BRUTO · DESCONTOS</span>
              <span class="delta-pill delta-pill--pos tabular-nums">
                ${preservacaoPct !== null ? `${escapeHtml(formatPercent(preservacaoPct, { decimals: 2 }))} líq.` : EMPTY_DISPLAY}
              </span>
            </div>
            <div class="kpi-card__value tabular-nums">${escapeHtml(formatCurrencyFromCentavos(bruto))}</div>
            <div class="kpi-card__sub tabular-nums">
              Descontos retidos: ${escapeHtml(formatCurrencyCompact(desc))}
              ${descPct !== null ? `(${escapeHtml(formatPercent(descPct, { decimals: 2 }))})` : ''}
            </div>
          </article>

          <article class="kpi-card">
            <div class="kpi-card__top">
              <span class="kpi-card__kicker">REPASSES E MÉDIA MENSAL</span>
            </div>
            <div class="kpi-card__value tabular-nums">${escapeHtml(formatInteger(qtd))} lanç.</div>
            <div class="kpi-card__sub tabular-nums">
              Média mensal: <strong>${escapeHtml(formatCurrencyCompact(mediaMensalCentavos))}</strong> ·
              Ticket: ${escapeHtml(formatCurrencyCompact(ticketMedioCentavos))}
            </div>
          </article>

          <article class="kpi-card neo-card--gold-soft">
            <div class="kpi-card__top">
              <span class="kpi-card__kicker">POSIÇÃO EM ALAGOAS (102 MUN.)</span>
              <span class="delta-pill delta-pill--navy-chip tabular-nums">${escapeHtml(formatPercent(participacaoAlPct, { decimals: 1 }))} de AL</span>
            </div>
            <div class="kpi-card__value tabular-nums">
              ${posicaoRanking ? `#${posicaoRanking} de 102` : EMPTY_DISPLAY}
            </div>
            <div class="kpi-card__sub tabular-nums">
              ${multiploMedia > 0 ? `${multiploMedia.toFixed(1).replace('.', ',')}× a média municipal (${formatCurrencyCompact(media102Centavos)})` : EMPTY_DISPLAY}
              · Cobertura: ${faltantes.length === 0 ? `✓ ${cobertos.length}/${cobertos.length}` : `${faltantes.length} ausente(s)`}
            </div>
          </article>
        </section>

        <!-- Linha Média: Evolução Empilhada + Localização & Peso -->
        <section class="muni-mid-grid" aria-label="Evolução mensal e localização do município">
          <article class="panel-card">
            <div class="panel-card__header">
              <div class="panel-card__heading">
                <h2 class="panel-card__title">EVOLUÇÃO MENSAL DE ${escapeHtml(nomeMunicipio.toUpperCase())} (EMPILHADO + MÉDIA)</h2>
                <p class="panel-card__subtitle">
                  Fundo a Fundo + Outros Pagamentos · Média mensal: ${escapeHtml(formatCurrencyCompact(mediaMensalCentavos))}
                </p>
              </div>
              <div class="panel-card__header-right">
                <span class="chart-clickable-hint">Clique no mês → card</span>
              </div>
            </div>
            <div class="panel-card__body">
              <div id="mun-stacked-chart" class="chart-container"></div>
            </div>
            <div class="panel-card__footer">
              <span>
                ${
                  picoMes
                    ? `Pico em ${escapeHtml(picoMes.label)} (${escapeHtml(formatCurrencyCompact(picoMes.liquidoCentavos))})`
                    : ''
                }
                ${
                  menorMes && menorMes !== picoMes
                    ? ` · Menor mês em ${escapeHtml(menorMes.label)} (${escapeHtml(formatCurrencyCompact(menorMes.liquidoCentavos))})`
                    : ''
                }
              </span>
              <span class="tabular-nums">${escapeHtml(formatInteger(fafQtd))} F. a Fundo · ${escapeHtml(formatInteger(outrosQtd))} Outros</span>
            </div>
          </article>

          <article class="panel-card">
            <div class="panel-card__header">
              <div class="panel-card__heading">
                <h2 class="panel-card__title">LOCALIZAÇÃO E PESO EM ALAGOAS</h2>
                <p class="panel-card__subtitle">Exclusivo esfera municipal (sem Fundo Estadual AL)</p>
              </div>
              <div class="panel-card__header-right">
                <span class="neo-badge neo-badge--blue-soft">${escapeHtml(mesorregiao)}</span>
              </div>
            </div>
            <div class="panel-card__body">
              <div class="muni-weight-grid">
                <div id="mun-location-map"></div>
                <div class="muni-weight-hero">
                  <div class="font-mono" style="font-size:10px;color:var(--al-gold);letter-spacing:.06em;">
                    IBGE ${escapeHtml(codSelecionado)}
                  </div>
                  <div class="font-display" style="font-size:17px;font-weight:900;">${escapeHtml(nomeMunicipio)}</div>
                  <div class="muni-weight-hero__pct tabular-nums">${escapeHtml(formatPercent(participacaoAlPct, { decimals: 2 }))} de AL</div>
                  <div style="font-size:11px;color:var(--al-blue-light);line-height:1.35;">
                    Apenas esfera municipal (sem Estado AL)
                  </div>
                </div>
              </div>

              <div class="muni-bench-list" style="margin-top:14px;">
                <div class="field-label" style="margin-bottom:2px;">COMPARATIVO COM A MÉDIA DOS 102 MUNICÍPIOS</div>

                <div class="muni-bench-row">
                  <span class="truncate"><strong>${escapeHtml(nomeMunicipio)} (${posicaoRanking ? `#${posicaoRanking}` : '—'})</strong></span>
                  <div class="hbar-track"><div class="hbar-fill hbar-fill--gold" style="width:${((liq / maxBench) * 100).toFixed(1)}%;"></div></div>
                  <span class="tabular-nums text-right"><strong>${escapeHtml(formatCurrencyCompact(liq))}</strong></span>
                </div>

                ${
                  benchRef
                    ? `
                  <div class="muni-bench-row">
                    <span class="truncate">${escapeHtml(benchRef.label)}</span>
                    <div class="hbar-track"><div class="hbar-fill hbar-fill--blue" style="width:${((benchRef.val / maxBench) * 100).toFixed(1)}%;"></div></div>
                    <span class="tabular-nums text-right">${escapeHtml(formatCurrencyCompact(benchRef.val))}</span>
                  </div>
                `
                    : ''
                }

                <div class="muni-bench-row">
                  <span class="truncate">Média dos 102 mun.</span>
                  <div class="hbar-track"><div class="hbar-fill" style="width:${Math.max(3, (media102Centavos / maxBench) * 100).toFixed(1)}%;"></div></div>
                  <span class="tabular-nums text-right">${escapeHtml(formatCurrencyCompact(media102Centavos))}</span>
                </div>
              </div>
            </div>
          </article>
        </section>

        <!-- Linha Inferior: 3 Colunas (Componentes SUS · Divergente Mês a Mês · Top 5 Ações) -->
        <section class="muni-bottom-grid" aria-label="Composição, sazonalidade e principais ações">
          <article class="panel-card">
            <div class="panel-card__header">
              <div class="panel-card__heading">
                <h2 class="panel-card__title">ONDE FOI O RECURSO · COMPONENTES SUS</h2>
                <p class="panel-card__subtitle">Distribuição por bloco e componente</p>
              </div>
            </div>
            <div class="panel-card__body">
              <div id="mun-componentes-chart"></div>
              ${
                semBlocoQtd > 0
                  ? `
                <div class="sem-bloco-callout" style="margin-top:12px;">
                  <span class="neo-badge neo-badge--gold">CÓD. 0</span>
                  <div>
                    <div class="sem-bloco-callout__title">Sem bloco informado pelo FNS</div>
                    <div class="tabular-nums" style="font-size:12px;">
                      ${escapeHtml(formatInteger(semBlocoQtd))} lançamentos · ${escapeHtml(formatCurrencyCompact(semBlocoLiq))}
                    </div>
                  </div>
                </div>
              `
                  : ''
              }
            </div>
          </article>

          <article class="panel-card">
            <div class="panel-card__header">
              <div class="panel-card__heading">
                <h2 class="panel-card__title">VARIAÇÃO MÊS A MÊS · PRA CIMA E PRA BAIXO</h2>
                <p class="panel-card__subtitle">Verde = alta · Vermelho = queda (%)</p>
              </div>
            </div>
            <div class="panel-card__body">
              <div id="mun-divergent-chart" class="chart-container"></div>
            </div>
            <div class="panel-card__footer" style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="neo-btn neo-btn--sm neo-btn--navy" data-mun-pdf-inline>
                ↓ PDF
              </button>
              <button type="button" class="neo-btn neo-btn--sm neo-btn--gold" data-mun-pdf-completo-inline>
                ★ Completo
              </button>
            </div>
          </article>

          <article class="panel-card">
            <div class="panel-card__header">
              <div class="panel-card__heading">
                <h2 class="panel-card__title">TOP 5 AÇÕES E PROGRAMAS</h2>
                <p class="panel-card__subtitle">Maiores destinos em ${escapeHtml(nomeMunicipio)}</p>
              </div>
            </div>
            <div class="panel-card__body">
              <div id="mun-acoes-chart"></div>
            </div>
            <div class="panel-card__footer">
              <button type="button" class="neo-btn neo-btn--gold neo-btn--block neo-btn--sm" data-mun-ver-lancamentos>
                Ver todos os ${escapeHtml(formatInteger(qtd))} lançamentos de ${escapeHtml(nomeMunicipio)} →
              </button>
            </div>
          </article>
        </section>
      `
      }
    `;

    if (qtd > 0) {
      const stackedEl = contentEl.querySelector('#mun-stacked-chart');
      if (stackedEl) {
        renderMunicipioStackedChart(stackedEl, {
          serieMensal,
          onSelectMes: (mesObj) => {
            const comp = typeof mesObj === 'string' ? mesObj : mesObj?.competencia;
            if (!comp) return;
            const [y, m] = String(comp).split('-').map(Number);
            abrirCardMes({ competencia: comp, ano: y, mes: m, municipio: codSelecionado });
          },
        });
      }

      const locMapEl = contentEl.querySelector('#mun-location-map');
      if (locMapEl) {
        renderMunicipioLocationMap(locMapEl, {
          codigoIbge: codSelecionado,
          nomeMunicipio,
        });
      }

      const compsEl = contentEl.querySelector('#mun-componentes-chart');
      if (compsEl) {
        renderHorizontalBarsChart(compsEl, {
          itens: componentes,
          maxItems: 5,
          tone: 'blue',
          onSelectItem: (item) => {
            const nome = item?.nome || item?.label;
            if (!nome) return;
            drillDownParaLancamentos({
              municipio: codSelecionado,
              ...(item.isSemBloco ? { bloco: [nome] } : { componente: [nome] }),
            });
          },
        });
      }

      const divEl = contentEl.querySelector('#mun-divergent-chart');
      if (divEl) {
        renderDivergentChart(divEl, {
          itens: variacaoMensal,
          orientation: 'vertical',
        });
      }

      const acoesEl = contentEl.querySelector('#mun-acoes-chart');
      if (acoesEl) {
        renderHorizontalBarsChart(acoesEl, {
          itens: top5Acoes,
          maxItems: 5,
          tone: 'gold',
          onSelectItem: (item) => {
            const acaoVal = item?.codigo || item?.nome;
            if (acaoVal) {
              drillDownParaLancamentos({ municipio: codSelecionado, acao: [acaoVal] });
            }
          },
        });
      }
    }

    contentEl.querySelector('[data-mun-go-fontes]')?.addEventListener('click', () => {
      setAbaAtiva('fontes');
    });

    contentEl.querySelector('[data-mun-ver-lancamentos]')?.addEventListener('click', () => {
      drillDownParaLancamentos({ municipio: codSelecionado });
    });

    const inlinePdfBtn = contentEl.querySelector('[data-mun-pdf-inline]');
    inlinePdfBtn?.addEventListener('click', () => {
      ctx.downloadPdf(
        'municipio',
        lastMunicipioSnapshot || { codigoMunicipio: codSelecionado, filtros: getState().filtrosGlobais },
        inlinePdfBtn
      );
    });

    const inlineCompBtn = contentEl.querySelector('[data-mun-pdf-completo-inline]');
    inlineCompBtn?.addEventListener('click', () => {
      ctx.downloadPdf(
        'completo',
        { codigoMunicipio: codSelecionado, filtros: getState().filtrosGlobais },
        inlineCompBtn
      );
    });
  } catch (err) {
    if (isAbortError(err)) return;
    ctx.onApiError(err);
    contentEl.innerHTML = `
      <div class="error-banner">
        <div>
          <strong>Não foi possível carregar o painel de ${escapeHtml(nomeMunicipio)}.</strong>
          <span>${escapeHtml(err.message || 'Erro ao consultar o serviço local.')}</span>
        </div>
        <button type="button" class="neo-btn neo-btn--sm neo-btn--gold" data-mun-retry>↻ Tentar novamente</button>
      </div>
    `;
    contentEl.querySelector('[data-mun-retry]')?.addEventListener('click', () => {
      renderMunicipioView(container, ctx);
    });
  }
}

function bindMunicipioControls(container, ctx, codSelecionado) {
  const selectEl = container.querySelector('#mun-select');
  const deInput = container.querySelector('#mun-de');
  const ateInput = container.querySelector('#mun-ate');

  selectEl?.addEventListener('change', () => {
    setMunicipioDashboard(selectEl.value);
  });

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

  container.querySelectorAll('[data-mun-tc]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.dataset.munTc;
      setFiltrosGlobais({ tipoConsulta: val === 'todas' ? [] : [val] });
    });
  });

  container.querySelector('[data-mun-compare]')?.addEventListener('click', () => {
    const f = getState().filtrosGlobais;
    setComparativo({
      modo: 'municipios',
      municipioA: codSelecionado,
      municipioB: 'AL',
      filtrosCompartilhados: {
        de: f.de || '2025-01',
        ate: f.ate || '2025-12',
        tipoConsulta: [...(f.tipoConsulta || [])],
      },
    });
    setAbaAtiva('comparativo');
  });

  const munPdfBtn = container.querySelector('[data-mun-pdf]');
  munPdfBtn?.addEventListener('click', () => {
    ctx.downloadPdf(
      'municipio',
      lastMunicipioSnapshot || { codigoMunicipio: codSelecionado, filtros: getState().filtrosGlobais },
      munPdfBtn
    );
  });

  const munPdfCompletoBtn = container.querySelector('[data-mun-pdf-completo]');
  munPdfCompletoBtn?.addEventListener('click', () => {
    ctx.downloadPdf(
      'completo',
      { codigoMunicipio: codSelecionado, filtros: getState().filtrosGlobais },
      munPdfCompletoBtn
    );
  });
}
