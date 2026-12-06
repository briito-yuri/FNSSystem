/**
 * Aba 04 · Comparativo Lado a Lado A × B (Desktop + M05 Mobile) — V7.1.6.
 */

import { MUNICIPIOS_ALAGOAS } from '../alagoas-map-data.js';
import { getComparacao, isAbortError } from '../api.js';
import { renderDivergentChart } from '../charts.js';
import {
  EMPTY_DISPLAY,
  MESES_CURTOS,
  escapeHtml,
  formatCompetenciaCurta,
  formatCurrencyCompact,
  formatCurrencyFromCentavos,
  formatInteger,
  formatModalidade,
  formatPercent,
  formatPeriodoPorExtenso,
  safeText,
} from '../formatters.js';
import {
  getParamsComparacaoParaApi,
  getState,
  setComparativo,
  setComparativoFiltrosCompartilhados,
} from '../state.js';

let lastComparativoSnapshot = null;

export function getLastComparativoSnapshot() {
  return lastComparativoSnapshot;
}

function getNomeTerritorio(codigo, municipiosOpt = []) {
  if (!codigo) return 'Todo o Estado (102 mun. + AL)';
  if (String(codigo).toUpperCase() === 'AL') return 'Fundo Estadual de Saúde (AL)';
  const found = municipiosOpt.find((m) => m.codigo === codigo);
  if (found) return `${found.nome} (${found.codigo})`;
  const staticMun = MUNICIPIOS_ALAGOAS.find((m) => m.codigoIbge === codigo);
  return staticMun ? `${staticMun.nome} (${staticMun.codigoIbge})` : String(codigo);
}

function sumByMonthKey(resumo = [], byMonthNumberOnly = false) {
  const map = new Map();
  for (const r of resumo) {
    const ano = Number(r.ano);
    const mes = Number(r.mes);
    if (!ano || !mes) continue;
    const key = byMonthNumberOnly ? String(mes).padStart(2, '0') : `${ano}-${String(mes).padStart(2, '0')}`;
    const label = byMonthNumberOnly ? MESES_CURTOS[mes - 1] : formatCompetenciaCurta(`${ano}-${String(mes).padStart(2, '0')}`);
    const cur = map.get(key) || { key, label, liquidoCentavos: 0, quantidade: 0 };
    cur.liquidoCentavos += Number(r.liquidoCentavos || 0);
    cur.quantidade += Number(r.quantidade || 0);
    map.set(key, cur);
  }
  return map;
}

function sumByBloco(resumo = []) {
  const map = new Map();
  for (const r of resumo) {
    const nome = safeText(r.bloco, 'Sem bloco informado pelo FNS');
    const cur = map.get(nome) || { nome, liquidoCentavos: 0, quantidade: 0 };
    cur.liquidoCentavos += Number(r.liquidoCentavos || 0);
    cur.quantidade += Number(r.quantidade || 0);
    map.set(nome, cur);
  }
  return map;
}

function calcVarPct(a, b) {
  if (a === null || a === undefined || b === null || b === undefined) return null;
  if (Number(a) === 0) return null;
  return ((Number(b) - Number(a)) / Math.abs(Number(a))) * 100;
}

export async function renderComparativoView(container, ctx) {
  if (!container) return;

  const state = getState();
  const comp = state.comparativo;
  const shared = comp.filtrosCompartilhados || {};
  const opcoes = ctx.getOpcoes() || {};
  const municipiosOpt =
    Array.isArray(opcoes.municipios) && opcoes.municipios.length > 0
      ? opcoes.municipios
      : MUNICIPIOS_ALAGOAS.map((m) => ({ codigo: m.codigoIbge, nome: m.nome }));

  const isPeriodos = comp.modo === 'periodos';
  const tcAtivo = shared.tipoConsulta?.length === 1 ? shared.tipoConsulta[0] : 'todas';

  const renderTerritorioOptions = (selected, includeTodos = false) => `
    ${includeTodos ? `<option value="" ${!selected ? 'selected' : ''}>Todo o Estado (102 mun. + AL)</option>` : ''}
    <option value="AL" ${selected === 'AL' ? 'selected' : ''}>Fundo Estadual de Saúde (AL ≠ Maceió)</option>
    ${municipiosOpt
      .map(
        (m) => `
      <option value="${escapeHtml(m.codigo)}" ${selected === m.codigo ? 'selected' : ''}>
        ${escapeHtml(m.nome)} (${escapeHtml(m.codigo)})
      </option>
    `
      )
      .join('')}
  `;

  container.innerHTML = `
    <div class="filters-bar">
      <div class="filters-bar__row">
        <div class="field-group">
          <span class="field-label">MODO DE COMPARAÇÃO</span>
          <div class="modalidade-pills" role="group" aria-label="Modo de comparação">
            <button type="button" class="filter-pill ${isPeriodos ? 'is-active' : ''}" data-comp-modo="periodos">
              Períodos
            </button>
            <button type="button" class="filter-pill ${!isPeriodos ? 'is-active' : ''}" data-comp-modo="municipios">
              Municípios / Estado AL
            </button>
          </div>
        </div>

        ${
          isPeriodos
            ? `
          <div class="field-group">
            <label class="field-label" for="comp-de-a">LADO A (PERÍODO)</label>
            <div class="period-range-group">
              <input id="comp-de-a" type="month" class="neo-input neo-input--period font-mono" value="${escapeHtml(comp.deA || '')}" min="2004-01" max="2026-12" />
              <span class="period-range-arrow">→</span>
              <input id="comp-ate-a" type="month" class="neo-input neo-input--period font-mono" value="${escapeHtml(comp.ateA || '')}" min="2004-01" max="2026-12" />
            </div>
          </div>

          <div class="field-group">
            <label class="field-label" for="comp-de-b">LADO B (PERÍODO)</label>
            <div class="period-range-group">
              <input id="comp-de-b" type="month" class="neo-input neo-input--period font-mono" value="${escapeHtml(comp.deB || '')}" min="2004-01" max="2026-12" />
              <span class="period-range-arrow">→</span>
              <input id="comp-ate-b" type="month" class="neo-input neo-input--period font-mono" value="${escapeHtml(comp.ateB || '')}" min="2004-01" max="2026-12" />
            </div>
          </div>

          <div class="field-group field-group--grow">
            <label class="field-label" for="comp-shared-mun">TERRITÓRIO COMPARTILHADO</label>
            <select id="comp-shared-mun" class="neo-select">
              ${renderTerritorioOptions(shared.municipio || '', true)}
            </select>
          </div>
        `
            : `
          <div class="field-group field-group--grow">
            <label class="field-label" for="comp-mun-a">LADO A (MUNICÍPIO OU AL)</label>
            <select id="comp-mun-a" class="neo-select">
              ${renderTerritorioOptions(comp.municipioA || '2704302', false)}
            </select>
          </div>

          <div class="field-group field-group--grow">
            <label class="field-label" for="comp-mun-b">LADO B (MUNICÍPIO OU AL)</label>
            <select id="comp-mun-b" class="neo-select">
              ${renderTerritorioOptions(comp.municipioB || 'AL', false)}
            </select>
          </div>

          <div class="field-group">
            <label class="field-label" for="comp-shared-de">PERÍODO COMPARTILHADO</label>
            <div class="period-range-group">
              <input id="comp-shared-de" type="month" class="neo-input neo-input--period font-mono" value="${escapeHtml(shared.de || '')}" min="2004-01" max="2026-12" />
              <span class="period-range-arrow">→</span>
              <input id="comp-shared-ate" type="month" class="neo-input neo-input--period font-mono" value="${escapeHtml(shared.ate || '')}" min="2004-01" max="2026-12" />
            </div>
          </div>
        `
        }
      </div>

      <div class="filters-bar__row filters-bar__row--compact">
        <div class="field-group">
          <span class="field-label">MODALIDADE COMPARTILHADA</span>
          <div class="modalidade-pills" role="group" aria-label="Modalidade compartilhada">
            <button type="button" class="filter-pill ${tcAtivo === 'todas' ? 'is-active' : ''}" data-comp-tc="todas">Todas</button>
            <button type="button" class="filter-pill ${tcAtivo === '2' ? 'is-active' : ''}" data-comp-tc="2">Fundo a Fundo</button>
            <button type="button" class="filter-pill ${tcAtivo === '3' ? 'is-active' : ''}" data-comp-tc="3">Outros Pagamentos</button>
          </div>
        </div>

        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-left:auto;">
          <button type="button" class="neo-btn neo-btn--sm" data-comp-swap>⇄ Inverter A ↔ B</button>
          <button type="button" class="neo-btn neo-btn--sm neo-btn--gold" data-comp-pdf>
            ↓ Gerar PDF · Comparativo A × B
          </button>
        </div>
      </div>
    </div>

    <div id="comp-content">
      <div class="compare-hero-grid">
        <div class="neo-skeleton neo-skeleton--card"></div>
        <div class="neo-skeleton neo-skeleton--card"></div>
        <div class="neo-skeleton neo-skeleton--card"></div>
      </div>
      <div class="compare-charts-grid">
        <div class="neo-skeleton neo-skeleton--card" style="min-height:320px;"></div>
        <div class="neo-skeleton neo-skeleton--card" style="min-height:320px;"></div>
      </div>
    </div>
  `;

  bindComparativoControls(container, ctx, isPeriodos);

  const contentEl = container.querySelector('#comp-content');
  const paramsApi = getParamsComparacaoParaApi(comp);

  try {
    const data = await getComparacao(paramsApi, { key: 'comp-main' });

    const ladoA = data?.ladoA || {};
    const ladoB = data?.ladoB || {};
    const diff = data?.diferenca || {};

    const totA = ladoA.totais || { quantidade: 0, liquidoCentavos: 0, brutoCentavos: null, descontoCentavos: null };
    const totB = ladoB.totais || { quantidade: 0, liquidoCentavos: 0, brutoCentavos: null, descontoCentavos: null };
    const resA = Array.isArray(ladoA.resumo) ? ladoA.resumo : [];
    const resB = Array.isArray(ladoB.resumo) ? ladoB.resumo : [];

    const tituloA = isPeriodos
      ? formatPeriodoPorExtenso(comp.deA, comp.ateA)
      : getNomeTerritorio(comp.municipioA, municipiosOpt);
    const tituloB = isPeriodos
      ? formatPeriodoPorExtenso(comp.deB, comp.ateB)
      : getNomeTerritorio(comp.municipioB, municipiosOpt);
    const contextoLabel = isPeriodos
      ? `${getNomeTerritorio(shared.municipio, municipiosOpt)} · ${formatModalidade(shared.tipoConsulta)}`
      : `${formatPeriodoPorExtenso(shared.de, shared.ate)} · ${formatModalidade(shared.tipoConsulta)}`;

    const diffLiq = Number(diff.liquidoCentavos || 0);
    const diffQtd = Number(diff.quantidade || 0);
    const varPctLiq = diff.variacaoPercentualLiquido !== undefined ? diff.variacaoPercentualLiquido : calcVarPct(totA.liquidoCentavos, totB.liquidoCentavos);
    const isNeg = diffLiq < 0;

    const ticketA = totA.quantidade > 0 ? Math.round(totA.liquidoCentavos / totA.quantidade) : null;
    const ticketB = totB.quantidade > 0 ? Math.round(totB.liquidoCentavos / totB.quantidade) : null;
    const diffTicket = ticketA !== null && ticketB !== null ? ticketB - ticketA : null;
    const varPctTicket = calcVarPct(ticketA, ticketB);

    const presA = totA.brutoCentavos && totA.brutoCentavos > 0 ? (totA.liquidoCentavos / totA.brutoCentavos) * 100 : null;
    const presB = totB.brutoCentavos && totB.brutoCentavos > 0 ? (totB.liquidoCentavos / totB.brutoCentavos) * 100 : null;
    const diffPresPp = presA !== null && presB !== null ? presB - presA : null;

    const varPctBruto = calcVarPct(totA.brutoCentavos, totB.brutoCentavos);
    const varPctDesc = calcVarPct(totA.descontoCentavos, totB.descontoCentavos);
    const varPctQtd = calcVarPct(totA.quantidade, totB.quantidade);

    const faltA = Array.isArray(ladoA.cobertura?.faltantes) ? ladoA.cobertura.faltantes : [];
    const faltB = Array.isArray(ladoB.cobertura?.faltantes) ? ladoB.cobertura.faltantes : [];

    // Série divergente vertical: por mês (B - A)
    const mapA = sumByMonthKey(resA, isPeriodos);
    const mapB = sumByMonthKey(resB, isPeriodos);
    const allMonthKeys = [...new Set([...mapA.keys(), ...mapB.keys()])].sort();

    const serieDivergente = allMonthKeys.map((k) => {
      const a = mapA.get(k);
      const b = mapB.get(k);
      const valA = a?.liquidoCentavos || 0;
      const valB = b?.liquidoCentavos || 0;
      const delta = valB - valA;
      return {
        id: k,
        label: b?.label || a?.label || k,
        valor: delta,
        deltaCentavos: delta,
        diferencaCentavos: delta,
        liquidoCentavos: delta,
        valorCentavos: delta,
        variacaoPct: calcVarPct(valA, valB),
      };
    });

    const maiorAlta = serieDivergente.reduce((best, cur) => (!best || cur.deltaCentavos > best.deltaCentavos ? cur : best), null);
    const maiorQueda = serieDivergente.reduce((best, cur) => (!best || cur.deltaCentavos < best.deltaCentavos ? cur : best), null);

    // Divergente horizontal: variação percentual por indicador (B - A)
    const indicadoresDivergentes = [
      { id: 'liq', label: 'Valor Líquido', valor: varPctLiq ?? 0, variacaoPct: varPctLiq, isPercent: true },
      { id: 'bruto', label: 'Valor Bruto', valor: varPctBruto ?? 0, variacaoPct: varPctBruto, isPercent: true },
      { id: 'qtd', label: 'Lançamentos', valor: varPctQtd ?? 0, variacaoPct: varPctQtd, isPercent: true },
      { id: 'desc', label: 'Descontos', valor: varPctDesc ?? 0, variacaoPct: varPctDesc, isPercent: true },
      { id: 'ticket', label: 'Ticket Médio', valor: varPctTicket ?? 0, variacaoPct: varPctTicket, isPercent: true },
      { id: 'pres', label: 'Preservação (p.p.)', valor: diffPresPp ?? 0, variacaoPct: diffPresPp, isPercent: true, suffix: ' p.p.' },
    ];

    // Tabela comparativa por Bloco + Indicadores Financeiros
    const blocoMapA = sumByBloco(resA);
    const blocoMapB = sumByBloco(resB);
    const blocoNomes = [...new Set([...blocoMapA.keys(), ...blocoMapB.keys()])].sort((a, b) => {
      const va = (blocoMapA.get(a)?.liquidoCentavos || 0) + (blocoMapB.get(a)?.liquidoCentavos || 0);
      const vb = (blocoMapA.get(b)?.liquidoCentavos || 0) + (blocoMapB.get(b)?.liquidoCentavos || 0);
      return vb - va;
    });

    const linhasBlocos = blocoNomes.map((nome) => {
      const a = blocoMapA.get(nome) || { liquidoCentavos: 0, quantidade: 0 };
      const b = blocoMapB.get(nome) || { liquidoCentavos: 0, quantidade: 0 };
      const delta = b.liquidoCentavos - a.liquidoCentavos;
      return {
        nome,
        aText: `${formatCurrencyFromCentavos(a.liquidoCentavos)} (${formatInteger(a.quantidade)} lanç.)`,
        bText: `${formatCurrencyFromCentavos(b.liquidoCentavos)} (${formatInteger(b.quantidade)} lanç.)`,
        diffText: formatCurrencyFromCentavos(delta, { signed: true }),
        varPct: calcVarPct(a.liquidoCentavos, b.liquidoCentavos),
        deltaSign: delta,
        isSemBloco: nome.toLowerCase().includes('sem bloco'),
      };
    });

    const resumoPratico = `No comparativo, ${tituloB} registrou ${formatCurrencyFromCentavos(diffLiq, { signed: true })}${
      varPctLiq !== null ? ` (${formatPercent(varPctLiq, { signed: true, decimals: 2 })})` : ''
    } em relação a ${tituloA}, com ticket médio de ${formatCurrencyFromCentavos(ticketB)} frente a ${formatCurrencyFromCentavos(ticketA)}.`;

    lastComparativoSnapshot = {
      modo: comp.modo,
      comparativo: comp,
      data,
      labelA: tituloA,
      labelB: tituloB,
      tituloA,
      tituloB,
      contextoLabel,
      ladoA,
      ladoB,
      diferenca: diff,
      ticketA,
      ticketB,
      diffTicket,
      varPctTicket,
      presA,
      presB,
      diffPresPp,
      serieDivergente,
      indicadoresDivergentes,
      linhasBlocos,
      resumoPratico,
      maiorAlta,
      maiorQueda,
    };

    const renderVarBadge = (pct, signValue, customText = null) => {
      if (pct === null && !customText) return `<span class="delta-pill delta-pill--neutral">${EMPTY_DISPLAY}</span>`;
      const neg = (pct !== null ? pct : signValue) < 0;
      const pos = (pct !== null ? pct : signValue) > 0;
      const cls = neg ? 'delta-pill--neg' : pos ? 'delta-pill--pos' : 'delta-pill--neutral';
      const arrow = neg ? '▼ ' : pos ? '▲ ' : '';
      const txt = customText || formatPercent(pct, { signed: true, decimals: 2 });
      return `<span class="delta-pill ${cls} tabular-nums">${arrow}${escapeHtml(txt)}</span>`;
    };

    contentEl.innerHTML = `
      ${
        faltA.length > 0 || faltB.length > 0
          ? `
        <div class="warning-banner" role="status">
          <div>
            <strong>Cobertura parcial no comparativo:</strong>
            Lado A possui ${faltA.length} competência(s) ausente(s) e Lado B possui ${faltB.length} competência(s) ausente(s). Meses ausentes não entram nos totais.
          </div>
        </div>
      `
          : ''
      }

      <!-- 3 Cards Superiores: Lado A · Diferença (B - A) · Lado B -->
      <section class="compare-hero-grid" aria-label="Totais comparados">
        <article class="compare-side-card compare-side-card--a">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <span class="neo-badge neo-badge--blue-soft">LADO A</span>
            ${!isPeriodos && comp.municipioA === 'AL' ? `<span class="neo-badge neo-badge--gold-soft">≠ Maceió (2704302)</span>` : ''}
          </div>
          <div class="font-display" style="font-size:17px;font-weight:900;margin-top:6px;">${escapeHtml(tituloA)}</div>
          <div class="compare-side-card__value tabular-nums">${escapeHtml(formatCurrencyFromCentavos(totA.liquidoCentavos))}</div>
          <div class="text-muted tabular-nums" style="font-size:12px;">
            ${escapeHtml(formatInteger(totA.quantidade))} lanç. · Bruto ${escapeHtml(formatCurrencyCompact(totA.brutoCentavos))}
            · Ticket ${escapeHtml(formatCurrencyCompact(ticketA))}
            · ${faltA.length === 0 ? '✓ 100% coberto' : `${faltA.length} ausente(s)`}
          </div>
        </article>

        <article class="compare-diff-card ${isNeg ? 'compare-diff-card--neg' : 'compare-diff-card--pos'}">
          <div class="field-label" style="color:inherit;">DIFERENÇA (B − A) · ${escapeHtml(contextoLabel.toUpperCase())}</div>
          <div class="compare-diff-card__value tabular-nums">${escapeHtml(formatCurrencyFromCentavos(diffLiq, { signed: true }))}</div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;">
            <span class="delta-pill ${isNeg ? 'delta-pill--neg-solid' : 'delta-pill--pos-solid'} tabular-nums">
              ${isNeg ? '▼ ' : diffLiq > 0 ? '▲ ' : ''}${varPctLiq !== null ? escapeHtml(formatPercent(varPctLiq, { signed: true, decimals: 2 })) : EMPTY_DISPLAY}
            </span>
            <span class="delta-pill ${diffQtd < 0 ? 'delta-pill--neg' : diffQtd > 0 ? 'delta-pill--pos' : 'delta-pill--neutral'} tabular-nums">
              ${diffQtd > 0 ? '+' : ''}${escapeHtml(formatInteger(diffQtd))} lanç.
            </span>
            ${
              varPctTicket !== null
                ? `<span class="delta-pill ${varPctTicket < 0 ? 'delta-pill--neg-solid' : 'delta-pill--pos-solid'} tabular-nums">
                    ${varPctTicket < 0 ? '▼' : '▲'} Ticket ${escapeHtml(formatPercent(varPctTicket, { signed: true, decimals: 2 }))}
                  </span>`
                : ''
            }
          </div>
        </article>

        <article class="compare-side-card compare-side-card--b">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <span class="neo-badge neo-badge--gold">LADO B</span>
            ${!isPeriodos && comp.municipioB === 'AL' ? `<span class="neo-badge neo-badge--navy">≠ Maceió (2704302)</span>` : ''}
          </div>
          <div class="font-display" style="font-size:17px;font-weight:900;margin-top:6px;">${escapeHtml(tituloB)}</div>
          <div class="compare-side-card__value tabular-nums">${escapeHtml(formatCurrencyFromCentavos(totB.liquidoCentavos))}</div>
          <div class="text-muted tabular-nums" style="font-size:12px;">
            ${escapeHtml(formatInteger(totB.quantidade))} lanç. · Bruto ${escapeHtml(formatCurrencyCompact(totB.brutoCentavos))}
            · Ticket ${escapeHtml(formatCurrencyCompact(ticketB))}
            · ${faltB.length === 0 ? '✓ 100% coberto' : `${faltB.length} ausente(s)`}
          </div>
        </article>
      </section>

      <!-- Gráficos Divergentes: Vertical (Pra Cima e Pra Baixo) + Horizontal (B - A) -->
      <section class="compare-charts-grid" aria-label="Gráficos divergentes do comparativo">
        <article class="panel-card">
          <div class="panel-card__header">
            <div class="panel-card__heading">
              <h2 class="panel-card__title">DIFERENÇA MÊS A MÊS (B − A) · PRA CIMA E PRA BAIXO</h2>
              <p class="panel-card__subtitle">
                Verde acima de 0 = avanço de B sobre A · Vermelho abaixo de 0 = retração
              </p>
            </div>
          </div>
          <div class="panel-card__body">
            <div id="comp-div-vertical" class="chart-container"></div>
            <div class="diverging-summary-pills" style="margin-top:10px;">
              ${
                maiorAlta && maiorAlta.deltaCentavos > 0
                  ? `<span class="delta-pill delta-pill--pos tabular-nums">▲ Maior alta: ${escapeHtml(maiorAlta.label)} ${escapeHtml(formatCurrencyCompact(maiorAlta.deltaCentavos, { signed: true }))}</span>`
                  : ''
              }
              ${
                maiorQueda && maiorQueda.deltaCentavos < 0
                  ? `<span class="delta-pill delta-pill--neg tabular-nums">▼ Maior queda: ${escapeHtml(maiorQueda.label)} ${escapeHtml(formatCurrencyCompact(maiorQueda.deltaCentavos, { signed: true }))}</span>`
                  : ''
              }
            </div>
          </div>
        </article>

        <article class="panel-card">
          <div class="panel-card__header">
            <div class="panel-card__heading">
              <h2 class="panel-card__title">VARIAÇÃO PERCENTUAL B − A POR INDICADOR</h2>
              <p class="panel-card__subtitle">Desvio em torno de 0%</p>
            </div>
          </div>
          <div class="panel-card__body">
            <div id="comp-div-horizontal"></div>
            <div class="compare-summary-box" style="margin-top:12px;">
              ${escapeHtml(resumoPratico)}
            </div>
          </div>
        </article>
      </section>

      <!-- Tabela Comparativa Detalhada por Bloco & Indicador -->
      <section class="panel-card" aria-label="Tabela comparativa por bloco e indicador">
        <div class="panel-card__header">
          <div class="panel-card__heading">
            <h2 class="panel-card__title">INDICADORES E BLOCOS DE FINANCIAMENTO (${escapeHtml(contextoLabel.toUpperCase())})</h2>
          </div>
        </div>
        <div class="table-wrap">
          <table class="neo-table">
            <thead>
              <tr>
                <th>INDICADOR / BLOCO</th>
                <th class="text-right">LADO A · ${escapeHtml(tituloA)}</th>
                <th class="text-right">LADO B · ${escapeHtml(tituloB)}</th>
                <th class="text-right">DIFERENÇA (B − A)</th>
                <th class="text-right">VARIAÇÃO</th>
              </tr>
            </thead>
            <tbody>
              ${linhasBlocos
                .map(
                  (row) => `
                <tr class="${row.isSemBloco ? 'neo-card--gold-soft' : ''}">
                  <td><strong>${escapeHtml(row.nome)}</strong></td>
                  <td class="text-right tabular-nums">${escapeHtml(row.aText)}</td>
                  <td class="text-right tabular-nums">${escapeHtml(row.bText)}</td>
                  <td class="text-right tabular-nums ${row.deltaSign < 0 ? 'text-neg' : row.deltaSign > 0 ? 'text-pos' : ''}">
                    <strong>${escapeHtml(row.diffText)}</strong>
                  </td>
                  <td class="text-right">${renderVarBadge(row.varPct, row.deltaSign)}</td>
                </tr>
              `
                )
                .join('')}
              <tr>
                <td><strong>Valor Bruto Total</strong></td>
                <td class="text-right tabular-nums">${escapeHtml(formatCurrencyFromCentavos(totA.brutoCentavos))}</td>
                <td class="text-right tabular-nums">${escapeHtml(formatCurrencyFromCentavos(totB.brutoCentavos))}</td>
                <td class="text-right tabular-nums ${(diff.brutoCentavos || 0) < 0 ? 'text-neg' : 'text-pos'}">
                  <strong>${escapeHtml(formatCurrencyFromCentavos(diff.brutoCentavos, { signed: true }))}</strong>
                </td>
                <td class="text-right">${renderVarBadge(varPctBruto, diff.brutoCentavos || 0)}</td>
              </tr>
              <tr>
                <td><strong>Descontos Retidos</strong></td>
                <td class="text-right tabular-nums">${escapeHtml(formatCurrencyFromCentavos(totA.descontoCentavos))}</td>
                <td class="text-right tabular-nums">${escapeHtml(formatCurrencyFromCentavos(totB.descontoCentavos))}</td>
                <td class="text-right tabular-nums ${(diff.descontoCentavos || 0) < 0 ? 'text-neg' : 'text-pos'}">
                  <strong>${escapeHtml(formatCurrencyFromCentavos(diff.descontoCentavos, { signed: true }))}</strong>
                </td>
                <td class="text-right">${renderVarBadge(varPctDesc, diff.descontoCentavos || 0)}</td>
              </tr>
              <tr>
                <td><strong>Ticket Médio por Lançamento</strong></td>
                <td class="text-right tabular-nums">${escapeHtml(formatCurrencyFromCentavos(ticketA))}</td>
                <td class="text-right tabular-nums">${escapeHtml(formatCurrencyFromCentavos(ticketB))}</td>
                <td class="text-right tabular-nums ${(diffTicket || 0) < 0 ? 'text-neg' : 'text-pos'}">
                  <strong>${escapeHtml(formatCurrencyFromCentavos(diffTicket, { signed: true }))}</strong>
                </td>
                <td class="text-right">${renderVarBadge(varPctTicket, diffTicket || 0)}</td>
              </tr>
              <tr>
                <td><strong>Preservação Líquida (Líquido / Bruto)</strong></td>
                <td class="text-right tabular-nums">${presA !== null ? escapeHtml(formatPercent(presA, { decimals: 2 })) : EMPTY_DISPLAY}</td>
                <td class="text-right tabular-nums">${presB !== null ? escapeHtml(formatPercent(presB, { decimals: 2 })) : EMPTY_DISPLAY}</td>
                <td class="text-right tabular-nums ${(diffPresPp || 0) < 0 ? 'text-neg' : 'text-pos'}">
                  <strong>${diffPresPp !== null ? `${diffPresPp > 0 ? '+' : ''}${diffPresPp.toFixed(2).replace('.', ',')} p.p.` : EMPTY_DISPLAY}</strong>
                </td>
                <td class="text-right">
                  ${renderVarBadge(
                    diffPresPp,
                    diffPresPp || 0,
                    diffPresPp !== null ? `${diffPresPp > 0 ? '+' : ''}${diffPresPp.toFixed(2).replace('.', ',')} p.p.` : null
                  )}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    `;

    const vertEl = contentEl.querySelector('#comp-div-vertical');
    if (vertEl) {
      renderDivergentChart(vertEl, {
        itens: serieDivergente,
        orientation: 'vertical',
      });
    }

    const horizEl = contentEl.querySelector('#comp-div-horizontal');
    if (horizEl) {
      renderDivergentChart(horizEl, {
        itens: indicadoresDivergentes,
        orientation: 'horizontal',
      });
    }
  } catch (err) {
    if (isAbortError(err)) return;
    ctx.onApiError(err);
    contentEl.innerHTML = `
      <div class="error-banner">
        <div>
          <strong>Não foi possível calcular o comparativo.</strong>
          <span>${escapeHtml(err.message || 'Verifique os parâmetros selecionados e tente novamente.')}</span>
        </div>
        <button type="button" class="neo-btn neo-btn--sm neo-btn--gold" data-comp-retry>↻ Tentar novamente</button>
      </div>
    `;
    contentEl.querySelector('[data-comp-retry]')?.addEventListener('click', () => {
      renderComparativoView(container, ctx);
    });
  }
}

function bindComparativoControls(container, ctx, isPeriodos) {
  container.querySelectorAll('[data-comp-modo]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setComparativo({ modo: btn.dataset.compModo });
    });
  });

  if (isPeriodos) {
    const deA = container.querySelector('#comp-de-a');
    const ateA = container.querySelector('#comp-ate-a');
    const deB = container.querySelector('#comp-de-b');
    const ateB = container.querySelector('#comp-ate-b');
    const sharedMun = container.querySelector('#comp-shared-mun');

    const applySides = () => {
      if (deA?.value && ateA?.value && deA.value > ateA.value) {
        ctx.showToast('No Lado A, o mês inicial não pode ser maior que o final.', 'neg');
        return;
      }
      if (deB?.value && ateB?.value && deB.value > ateB.value) {
        ctx.showToast('No Lado B, o mês inicial não pode ser maior que o final.', 'neg');
        return;
      }
      setComparativo({
        deA: deA?.value || '',
        ateA: ateA?.value || '',
        deB: deB?.value || '',
        ateB: ateB?.value || '',
      });
    };

    deA?.addEventListener('change', applySides);
    ateA?.addEventListener('change', applySides);
    deB?.addEventListener('change', applySides);
    ateB?.addEventListener('change', applySides);
    sharedMun?.addEventListener('change', () => {
      setComparativoFiltrosCompartilhados({ municipio: sharedMun.value });
    });
  } else {
    const munA = container.querySelector('#comp-mun-a');
    const munB = container.querySelector('#comp-mun-b');
    const sDe = container.querySelector('#comp-shared-de');
    const sAte = container.querySelector('#comp-shared-ate');

    munA?.addEventListener('change', () => setComparativo({ municipioA: munA.value }));
    munB?.addEventListener('change', () => setComparativo({ municipioB: munB.value }));
    const applySharedPeriod = () => {
      if (sDe?.value && sAte?.value && sDe.value > sAte.value) {
        ctx.showToast('O mês inicial não pode ser maior que o mês final.', 'neg');
        return;
      }
      setComparativoFiltrosCompartilhados({ de: sDe?.value || '', ate: sAte?.value || '' });
    };
    sDe?.addEventListener('change', applySharedPeriod);
    sAte?.addEventListener('change', applySharedPeriod);
  }

  container.querySelectorAll('[data-comp-tc]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.dataset.compTc;
      setComparativoFiltrosCompartilhados({ tipoConsulta: val === 'todas' ? [] : [val] });
    });
  });

  container.querySelector('[data-comp-swap]')?.addEventListener('click', () => {
    const cur = getState().comparativo;
    if (cur.modo === 'periodos') {
      setComparativo({ deA: cur.deB, ateA: cur.ateB, deB: cur.deA, ateB: cur.ateA });
    } else {
      setComparativo({ municipioA: cur.municipioB, municipioB: cur.municipioA });
    }
  });

  container.querySelector('[data-comp-pdf]')?.addEventListener('click', () => {
    ctx.openPdf('comparativo', lastComparativoSnapshot || { comparativo: getState().comparativo });
  });
}
