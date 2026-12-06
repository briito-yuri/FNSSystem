/**
 * Módulos de Visualização Gráfica e Animação — FNS Repasses (Alagoas).
 * SVG/Canvas 2D puro, responsivo, acessível e 100% aderente ao V7.1.6 + V7.1.3.
 *
 * Regras invioláveis respeitadas:
 * - Valores monetários sempre em centavos inteiros; conversão apenas na formatação.
 * - Fundo Estadual (AL) estritamente isolado de Maceió (2704302) e fora dos polígonos municipais.
 * - Preservação explícita de "Sem bloco informado pelo FNS".
 * - Distinção clara entre 3 estados de cobertura (Coberto, Consultado com 0 pag., Ausente).
 */

import {
  ALAGOAS_MAP_REGIONS,
  ALAGOAS_MAP_SHADOW_PATH,
  ALAGOAS_MAP_TIGHT_VIEWBOX,
  ALAGOAS_MAP_CHOROPLETH_SCALE,
  ALAGOAS_MAP_COLORS,
  ALAGOAS_FLAG_COLORS,
  getMunicipioAlagoas,
  getRegiaoPorMunicipio,
} from './alagoas-map-data.js';

import {
  EMPTY_DISPLAY,
  MESES_CURTOS,
  escapeHtml,
  formatCompetenciaCurta,
  formatCompetenciaPorExtenso,
  formatCurrencyCompact,
  formatCurrencyFromCentavos,
  formatInteger,
  formatModalidade,
  formatPercent,
  safeText,
} from './formatters.js';

const SEM_BLOCO_LABEL = 'Sem bloco informado pelo FNS';

function isSemBloco(label) {
  const norm = String(label ?? '')
    .trim()
    .toLowerCase();
  return norm === 'sem bloco informado pelo fns' || norm.includes('sem bloco');
}

function getSafeCentavos(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : 0;
}

function positionTooltip(tooltipEl, containerEl, clientX, clientY) {
  if (!tooltipEl || !containerEl) return;
  const rect = containerEl.getBoundingClientRect();
  const relX = clientX - rect.left;
  const relY = clientY - rect.top;

  tooltipEl.classList.remove('hidden');
  const tipW = tooltipEl.offsetWidth || 190;
  const tipH = tooltipEl.offsetHeight || 72;

  let left = relX + 14;
  if (left + tipW > rect.width - 8) {
    left = Math.max(8, relX - tipW - 14);
  }
  let top = relY - tipH - 12;
  if (top < 8) {
    top = Math.min(rect.height - tipH - 8, relY + 14);
  }
  top = Math.max(8, top);

  tooltipEl.style.left = `${Math.round(left)}px`;
  tooltipEl.style.top = `${Math.round(top)}px`;
}

function positionTooltipByElement(tooltipEl, containerEl, targetEl) {
  if (!tooltipEl || !containerEl || !targetEl) return;
  const targetRect = targetEl.getBoundingClientRect();
  positionTooltip(
    tooltipEl,
    containerEl,
    targetRect.left + targetRect.width / 2,
    targetRect.top + targetRect.height / 2
  );
}

/* ============================================================================
 * 1. Bandeira de Alagoas em Tecido Ondulando (Canvas 2D HiDPI 60fps · V7.1.3 A02)
 * ============================================================================ */

function buildAlagoasFlagSourceCanvas() {
  const srcW = 150;
  const srcH = 110;
  const off = document.createElement('canvas');
  off.width = srcW;
  off.height = srcH;
  const ctx = off.getContext('2d');
  if (!ctx) return null;

  // 3 faixas verticais oficiais: vermelho, branco, azul
  ctx.fillStyle = ALAGOAS_FLAG_COLORS.red;
  ctx.fillRect(0, 0, 50, srcH);
  ctx.fillStyle = ALAGOAS_FLAG_COLORS.white;
  ctx.fillRect(50, 0, 50, srcH);
  ctx.fillStyle = ALAGOAS_FLAG_COLORS.blue;
  ctx.fillRect(100, 0, 50, srcH);

  // Brasão simplificado central (fiel ao V7.1.6 / A02)
  ctx.save();
  ctx.translate(75, 56);

  // Ramos laterais verdes
  ctx.fillStyle = ALAGOAS_FLAG_COLORS.crestLeavesGreen;
  ctx.strokeStyle = ALAGOAS_FLAG_COLORS.ink;
  ctx.lineWidth = 1.4;

  ctx.save();
  ctx.translate(-17, 5);
  ctx.rotate((-14 * Math.PI) / 180);
  ctx.beginPath();
  ctx.roundRect(-2.5, -9, 5, 18, 2.5);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.translate(17, 5);
  ctx.rotate((14 * Math.PI) / 180);
  ctx.beginPath();
  ctx.roundRect(-2.5, -9, 5, 18, 2.5);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Base oval dourada
  ctx.fillStyle = ALAGOAS_FLAG_COLORS.crestGold;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 2, 14, 17, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Escudo central azul + mar branco
  ctx.fillStyle = ALAGOAS_FLAG_COLORS.crestShieldBlue;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(-7.5, -6, 15, 16, 2.5);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.beginPath();
  ctx.moveTo(-5.5, 5);
  ctx.quadraticCurveTo(0, 1.5, 5.5, 5);
  ctx.lineTo(5.5, 8);
  ctx.lineTo(-5.5, 8);
  ctx.closePath();
  ctx.fill();

  // Estrela superior
  ctx.fillStyle = ALAGOAS_FLAG_COLORS.crestStar;
  ctx.beginPath();
  ctx.arc(0, -17, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
  return off;
}

/**
 * Inicializa animação 60fps HiDPI em Canvas 2D da Bandeira de Alagoas ondulando ao vento.
 * Respeita `prefers-reduced-motion: reduce` com renderização estática limpa.
 * @param {HTMLCanvasElement} canvasEl
 * @returns {() => void} Função cleanup()
 */
export function initAlagoasFlagCanvas(canvasEl) {
  if (!canvasEl || typeof canvasEl.getContext !== 'function') {
    return () => {};
  }

  const ctx = canvasEl.getContext('2d');
  const sourceCanvas = buildAlagoasFlagSourceCanvas();
  if (!ctx || !sourceCanvas) {
    return () => {};
  }

  const cssWidth = canvasEl.clientWidth || Number(canvasEl.dataset.width) || 34;
  const cssHeight = canvasEl.clientHeight || Number(canvasEl.dataset.height) || 22;
  const dpr = Math.min(window.devicePixelRatio || 1, 3);

  canvasEl.width = Math.round(cssWidth * dpr);
  canvasEl.height = Math.round(cssHeight * dpr);

  const slices = 32;
  const padX = 1.5;
  const padY = 2.6;
  const drawW = cssWidth - padX * 2;
  const drawH = cssHeight - padY * 2;
  const amplitude = Math.max(1.4, drawH * 0.11);
  const baseOmega = (Math.PI * 2) / 2.4;

  let speedMultiplier = 1;
  let targetSpeed = 1;
  let phase = 0;
  let lastTs = 0;
  let rafId = 0;
  let destroyed = false;

  const mediaQuery =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;

  const waveOffset = (u, t) =>
    amplitude *
    Math.pow(u, 1.15) *
    (Math.sin(2 * Math.PI * 1.15 * u - t) + 0.28 * Math.sin(2 * Math.PI * 2.3 * u - 1.5 * t));

  const waveSlope = (u, t) => {
    const eps = 0.01;
    const u1 = Math.max(0, u - eps);
    const u2 = Math.min(1, u + eps);
    return (waveOffset(u2, t) - waveOffset(u1, t)) / Math.max(0.001, u2 - u1);
  };

  function renderFrame(t) {
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssWidth, cssHeight);

    const srcSliceW = sourceCanvas.width / slices;
    const dstSliceW = drawW / slices;
    const topPts = [];
    const botPts = [];

    for (let i = 0; i < slices; i += 1) {
      const u = (i + 0.5) / slices;
      const dy = waveOffset(u, t);
      const x = padX + i * dstSliceW;
      const y = padY + dy;
      const sliceDrawW = dstSliceW + 0.45;

      ctx.drawImage(
        sourceCanvas,
        i * srcSliceW,
        0,
        srcSliceW + 0.2,
        sourceCanvas.height,
        x,
        y,
        sliceDrawW,
        drawH
      );

      // Sombreado especular das dobras proporcional à derivada d(dy)/du
      const slope = waveSlope(u, t);
      const light = Math.max(-0.24, Math.min(0.26, -slope * 0.035));
      if (light > 0.01) {
        ctx.fillStyle = `rgba(255, 255, 255, ${light.toFixed(3)})`;
        ctx.fillRect(x, y, sliceDrawW, drawH);
      } else if (light < -0.01) {
        ctx.fillStyle = `rgba(13, 29, 63, ${Math.abs(light).toFixed(3)})`;
        ctx.fillRect(x, y, sliceDrawW, drawH);
      }

      topPts.push([x, y]);
      botPts.push([x, y + drawH]);
    }

    const endDy = waveOffset(1, t);
    topPts.push([padX + drawW, padY + endDy]);
    botPts.push([padX + drawW, padY + endDy + drawH]);

    // Contorno Neo-Pop nítido acompanhando o tecido
    ctx.strokeStyle = ALAGOAS_FLAG_COLORS.ink;
    ctx.lineWidth = 1.25;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(topPts[0][0], topPts[0][1]);
    for (let i = 1; i < topPts.length; i += 1) {
      ctx.lineTo(topPts[i][0], topPts[i][1]);
    }
    for (let i = botPts.length - 1; i >= 0; i -= 1) {
      ctx.lineTo(botPts[i][0], botPts[i][1]);
    }
    ctx.closePath();
    ctx.stroke();

    ctx.restore();
  }

  function tick(ts) {
    if (destroyed) return;
    if (document.hidden || mediaQuery?.matches) {
      rafId = 0;
      return;
    }
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;

    speedMultiplier += (targetSpeed - speedMultiplier) * 0.1;
    phase += dt * baseOmega * speedMultiplier;
    renderFrame(phase);

    rafId = window.requestAnimationFrame(tick);
  }

  function start() {
    if (destroyed) return;
    if (mediaQuery?.matches) {
      renderFrame(0.65);
      return;
    }
    if (!rafId) {
      lastTs = 0;
      rafId = window.requestAnimationFrame(tick);
    }
  }

  const onEnter = () => {
    targetSpeed = 1.35;
  };
  const onLeave = () => {
    targetSpeed = 1;
  };
  const onVisibility = () => {
    if (document.hidden) {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    } else {
      start();
    }
  };
  const onMotionChange = () => {
    if (mediaQuery?.matches) {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      renderFrame(0.65);
    } else {
      start();
    }
  };

  const hoverTarget = canvasEl.closest('.al-flag-wrap') || canvasEl;
  hoverTarget.addEventListener('mouseenter', onEnter);
  hoverTarget.addEventListener('mouseleave', onLeave);
  document.addEventListener('visibilitychange', onVisibility);
  mediaQuery?.addEventListener?.('change', onMotionChange);

  start();

  return () => {
    destroyed = true;
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    hoverTarget.removeEventListener('mouseenter', onEnter);
    hoverTarget.removeEventListener('mouseleave', onLeave);
    document.removeEventListener('visibilitychange', onVisibility);
    mediaQuery?.removeEventListener?.('change', onMotionChange);
  };
}

/* ============================================================================
 * 2. Mapa Coroplético de Alagoas (21 Regiões + Inset Fundo Estadual AL)
 * ============================================================================ */

function computeChoroplethBuckets(regionValuesCentavos) {
  const nonZero = regionValuesCentavos.filter((v) => v > 0).sort((a, b) => a - b);
  if (nonZero.length === 0) {
    return {
      thresholds: [200_000_000, 600_000_000, 2_000_000_000],
      labels: ALAGOAS_MAP_CHOROPLETH_SCALE.map((s) => s.label),
    };
  }

  const maxVal = nonZero[nonZero.length - 1];
  const minVal = nonZero[0];

  // Se o recorte estiver na escala mensal típica de Alagoas, preserva as faixas oficiais V7.1.6
  if (maxVal >= 1_500_000_000 && maxVal <= 25_000_000_000 && minVal < 2_000_000_000) {
    return {
      thresholds: [200_000_000, 600_000_000, 2_000_000_000],
      labels: ['<2mi', '2–6mi', '6–20mi', '>20mi'],
    };
  }

  // Caso contrário (ex.: 1 ano inteiro ou filtro muito específico), usa quartis reais com legenda clara
  const quantile = (q) => {
    const idx = Math.min(nonZero.length - 1, Math.floor(q * (nonZero.length - 1)));
    return nonZero[idx];
  };
  let q1 = quantile(0.25);
  let q2 = quantile(0.5);
  let q3 = quantile(0.75);

  if (q1 === q2 && q2 === q3) {
    q1 = Math.max(1, Math.round(maxVal * 0.25));
    q2 = Math.max(2, Math.round(maxVal * 0.5));
    q3 = Math.max(3, Math.round(maxVal * 0.75));
  }

  const shortVal = (c) => formatCurrencyCompact(c).replace(/^R\$\s*/, '');
  return {
    thresholds: [q1, q2, q3],
    labels: [
      `≤ ${shortVal(q1)}`,
      `${shortVal(q1)}–${shortVal(q2)}`,
      `${shortVal(q2)}–${shortVal(q3)}`,
      `> ${shortVal(q3)}`,
    ],
  };
}

function getBucketClass(centavos, thresholds) {
  if (centavos <= 0) return 'al-map-muni--q0';
  if (centavos <= thresholds[0]) return 'al-map-muni--q1';
  if (centavos <= thresholds[1]) return 'al-map-muni--q2';
  if (centavos <= thresholds[2]) return 'al-map-muni--q3';
  return 'al-map-muni--q4';
}

/**
 * Renderiza o Mapa Coroplético interativo dos 102 municípios em 21 regiões +
 * Inset Card dourado isolado do Fundo Estadual de Saúde (AL ≠ Maceió 2704302).
 */
export function renderAlagoasChoroplethMap(
  container,
  {
    itensMunicipios = [],
    fundoEstadual = null,
    municipioAtivo = '',
    onSelectMunicipio = null,
    onSelectFundoEstadual = null,
  } = {}
) {
  if (!container) return;

  // 1. Agrega os 102 municípios por região, excluindo rigorosamente AL
  const regionAgg = new Map();
  for (const reg of ALAGOAS_MAP_REGIONS) {
    regionAgg.set(reg.id, {
      regiao: reg,
      liquidoCentavos: 0,
      brutoCentavos: 0,
      descontoCentavos: 0,
      quantidade: 0,
      municipios: [],
    });
  }

  let stateFund = fundoEstadual ? { ...fundoEstadual } : null;
  let totalMunicipalCentavos = 0;

  for (const item of itensMunicipios || []) {
    if (!item) continue;
    const cod = String(item.codigoMunicipio ?? item.codigo ?? '').trim().toUpperCase();
    if (cod === 'AL') {
      if (!stateFund) {
        stateFund = item;
      }
      continue; // REGRA INVIOLÁVEL: AL nunca entra em nenhum polígono municipal
    }

    const reg = getRegiaoPorMunicipio(cod || item.municipio);
    if (!reg) continue;

    const bucket = regionAgg.get(reg.id);
    const liq = getSafeCentavos(item.liquidoCentavos);
    const qtd = getSafeCentavos(item.quantidade);

    bucket.liquidoCentavos += liq;
    bucket.brutoCentavos += getSafeCentavos(item.brutoCentavos);
    bucket.descontoCentavos += getSafeCentavos(item.descontoCentavos);
    bucket.quantidade += qtd;
    bucket.municipios.push({
      codigo: cod || item.codigoMunicipio || '',
      nome: item.municipio || getMunicipioAlagoas(cod)?.nome || cod,
      liquidoCentavos: liq,
      quantidade: qtd,
    });
    totalMunicipalCentavos += liq;
  }

  for (const agg of regionAgg.values()) {
    agg.municipios.sort((a, b) => b.liquidoCentavos - a.liquidoCentavos);
  }

  const stateLiq = getSafeCentavos(stateFund?.liquidoCentavos);
  const stateQtd = getSafeCentavos(stateFund?.quantidade);
  const totalGeralCentavos = totalMunicipalCentavos + stateLiq;

  const nonCapitalValues = [];
  for (const agg of regionAgg.values()) {
    if (!agg.regiao.isCapital) {
      nonCapitalValues.push(agg.liquidoCentavos);
    }
  }
  const { thresholds, labels } = computeChoroplethBuckets(nonCapitalValues);

  const activeClean = String(municipioAtivo || '').trim();
  const activeRegion =
    activeClean && activeClean.toUpperCase() !== 'AL'
      ? getRegiaoPorMunicipio(activeClean)
      : null;
  const isStateActive = activeClean.toUpperCase() === 'AL';

  // 2. Monta SVG dos 21 polígonos com ALAGOAS_MAP_TIGHT_VIEWBOX + sombra rígida
  const pathsMarkup = ALAGOAS_MAP_REGIONS.map((reg) => {
    const agg = regionAgg.get(reg.id);
    const bucketClass = reg.isCapital
      ? 'al-map-muni--capital'
      : getBucketClass(agg.liquidoCentavos, thresholds);
    const selectedClass = activeRegion?.id === reg.id ? 'is-selected' : '';
    const aria = `${reg.nome} (${reg.mesorregiao}): ${formatCurrencyFromCentavos(agg.liquidoCentavos)}, ${formatInteger(agg.quantidade)} lançamentos`;

    return `<path
      class="al-map-muni ${bucketClass} ${selectedClass}"
      d="${reg.path}"
      data-region-id="${escapeHtml(reg.id)}"
      data-codigo-ibge="${escapeHtml(reg.destaquePrincipal)}"
      tabindex="0"
      role="button"
      aria-label="${escapeHtml(aria)}"
    ></path>`;
  }).join('');

  const maceioReg = ALAGOAS_MAP_REGIONS.find((r) => r.isCapital);
  const maceioPinMarkup = maceioReg
    ? `<g pointer-events="none">
        <circle cx="${maceioReg.centroid.x}" cy="${maceioReg.centroid.y}" r="5.5" fill="#142B5B" stroke="#FFFFFF" stroke-width="2"></circle>
        <text x="${maceioReg.centroid.x + 10}" y="${maceioReg.centroid.y + 4}" font-family="Montserrat, sans-serif" font-size="11" font-weight="800" fill="#142B5B">Maceió</text>
      </g>`
    : '';

  const statePct =
    totalGeralCentavos > 0 ? (stateLiq / totalGeralCentavos) * 100 : 0;

  container.innerHTML = `
    <div class="al-map-legend" aria-label="Legenda de faixas de repasse">
      <span class="al-map-legend__item"><span class="al-map-swatch al-map-swatch--q1"></span>${escapeHtml(labels[0])}</span>
      <span class="al-map-legend__item"><span class="al-map-swatch al-map-swatch--q2"></span>${escapeHtml(labels[1])}</span>
      <span class="al-map-legend__item"><span class="al-map-swatch al-map-swatch--q3"></span>${escapeHtml(labels[2])}</span>
      <span class="al-map-legend__item"><span class="al-map-swatch al-map-swatch--q4"></span>${escapeHtml(labels[3])}</span>
      <span class="al-map-legend__item"><span class="al-map-swatch al-map-swatch--capital"></span>Maceió (Capital)</span>
    </div>

    <div class="al-map-stage">
      <svg class="al-map-svg" viewBox="${ALAGOAS_MAP_TIGHT_VIEWBOX}" role="img" aria-label="Mapa coroplético dos 102 municípios de Alagoas em 21 regiões">
        <text x="42" y="76" font-family="Montserrat, sans-serif" font-size="9.5" font-weight="800" letter-spacing="0.08em" fill="${ALAGOAS_MAP_COLORS.geoLabel}">SERTÃO</text>
        <text x="242" y="76" font-family="Montserrat, sans-serif" font-size="9.5" font-weight="800" letter-spacing="0.08em" fill="${ALAGOAS_MAP_COLORS.geoLabel}">AGRESTE</text>
        <text x="425" y="72" font-family="Montserrat, sans-serif" font-size="9" font-weight="800" letter-spacing="0.06em" fill="${ALAGOAS_MAP_COLORS.geoLabel}">LITORAL</text>
        <text x="40" y="314" font-family="Montserrat, sans-serif" font-size="9" font-weight="700" letter-spacing="0.06em" fill="${ALAGOAS_MAP_COLORS.geoLabel}">RIO SÃO FRANCISCO</text>

        <path d="${ALAGOAS_MAP_SHADOW_PATH}" fill="${ALAGOAS_MAP_COLORS.shadow}" opacity="0.92" pointer-events="none"></path>
        <g class="al-map-regions">${pathsMarkup}</g>
        ${maceioPinMarkup}
      </svg>

      <div class="al-map-tooltip hidden" role="status" aria-live="polite"></div>

      <div
        class="al-map-state-inset ${isStateActive ? 'is-selected' : ''}"
        role="button"
        tabindex="0"
        aria-label="Fundo Estadual de Saúde de Alagoas (AL), separado de Maceió: ${escapeHtml(formatCurrencyFromCentavos(stateLiq))}"
      >
        <div class="al-map-state-inset__kicker">
          <span>Fora do mapa municipal</span>
          <span class="al-map-state-inset__pill">CÓD. AL</span>
        </div>
        <div class="al-map-state-inset__title">Fundo Estadual de Saúde</div>
        <div class="al-map-state-inset__value tabular-nums">${escapeHtml(formatCurrencyFromCentavos(stateLiq))}</div>
        <div class="al-map-state-inset__meta tabular-nums">
          ${escapeHtml(formatPercent(statePct))} do total · ${escapeHtml(formatInteger(stateQtd))} lanç. · ≠ Maceió (2704302)
        </div>
      </div>
    </div>
  `;

  // 3. Interatividade: hover, tooltip rico, clique e teclado
  const stageEl = container.querySelector('.al-map-stage');
  const tooltipEl = container.querySelector('.al-map-tooltip');
  const pathEls = container.querySelectorAll('.al-map-muni');
  const stateInsetEl = container.querySelector('.al-map-state-inset');

  function showRegionTooltip(regId, eventOrTarget) {
    const agg = regionAgg.get(regId);
    if (!agg || !tooltipEl || !stageEl) return;

    const pctTotal =
      totalGeralCentavos > 0 ? (agg.liquidoCentavos / totalGeralCentavos) * 100 : 0;

    const topNomes = agg.municipios.slice(0, 3).map((m) => m.nome);
    const totalMunsRegiao = agg.regiao.municipiosIbge.length;
    const extras = Math.max(0, totalMunsRegiao - topNomes.length);
    const munsResumo =
      topNomes.length > 0
        ? `${topNomes.join(', ')}${extras > 0 ? ` (+${extras})` : ''}`
        : `${totalMunsRegiao} município(s)`;

    tooltipEl.innerHTML = `
      <div class="al-map-tooltip__title">${escapeHtml(agg.regiao.nome)}</div>
      <div class="al-map-tooltip__value">${escapeHtml(formatCurrencyFromCentavos(agg.liquidoCentavos))}</div>
      <div class="tabular-nums">${escapeHtml(formatInteger(agg.quantidade))} lanç. · ${escapeHtml(formatPercent(pctTotal))} de AL</div>
      <div style="margin-top:3px; opacity:0.9; font-size:10px;">${escapeHtml(munsResumo)}</div>
      <div class="al-map-tooltip__hint">Clique para explorar município →</div>
    `;

    if (eventOrTarget && typeof eventOrTarget.clientX === 'number') {
      positionTooltip(tooltipEl, stageEl, eventOrTarget.clientX, eventOrTarget.clientY);
    } else {
      positionTooltipByElement(tooltipEl, stageEl, eventOrTarget);
    }
  }

  function hideTooltip() {
    tooltipEl?.classList.add('hidden');
  }

  for (const pathEl of pathEls) {
    const regId = pathEl.dataset.regionId;
    const codigoPrincipal = pathEl.dataset.codigoIbge;

    pathEl.addEventListener('mouseenter', (ev) => showRegionTooltip(regId, ev));
    pathEl.addEventListener('mousemove', (ev) => showRegionTooltip(regId, ev));
    pathEl.addEventListener('mouseleave', hideTooltip);
    pathEl.addEventListener('focus', () => showRegionTooltip(regId, pathEl));
    pathEl.addEventListener('blur', hideTooltip);

    const handleSelect = () => {
      const agg = regionAgg.get(regId);
      const topCodigo = agg?.municipios?.[0]?.codigo || codigoPrincipal;
      if (typeof onSelectMunicipio === 'function') {
        onSelectMunicipio(topCodigo, agg?.regiao);
      }
    };

    pathEl.addEventListener('click', handleSelect);
    pathEl.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        handleSelect();
      }
    });
  }

  if (stateInsetEl) {
    const handleStateSelect = () => {
      if (typeof onSelectFundoEstadual === 'function') {
        onSelectFundoEstadual(stateFund);
      }
    };
    stateInsetEl.addEventListener('click', handleStateSelect);
    stateInsetEl.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        handleStateSelect();
      }
    });
  }
}

/* ============================================================================
 * 3. Mapa Compacto de Localização do Município (Aba 02 Município)
 * ============================================================================ */

/**
 * Renderiza o mapa compacto de localização de 1 dos 102 municípios de Alagoas.
 */
export function renderMunicipioLocationMap(
  container,
  { codigoIbge = '', nomeMunicipio = '' } = {}
) {
  if (!container) return;

  const mun = getMunicipioAlagoas(codigoIbge || nomeMunicipio);
  const regiao = getRegiaoPorMunicipio(codigoIbge || nomeMunicipio);
  const labelNome = mun?.nome || nomeMunicipio || 'Município selecionado';
  const labelMeso = mun?.mesorregiao || regiao?.mesorregiao || 'Alagoas';

  const paths = ALAGOAS_MAP_REGIONS.map((r) => {
    const isSelected = regiao && r.id === regiao.id;
    const cls = isSelected ? 'al-map-muni is-selected' : 'al-map-muni al-map-muni--q1';
    return `<path class="${cls}" d="${r.path}" style="cursor:default;${isSelected ? '' : 'opacity:0.78;'}"></path>`;
  }).join('');

  const pin = regiao
    ? `<g pointer-events="none">
        <circle cx="${regiao.centroid.x}" cy="${regiao.centroid.y}" r="11" fill="#DEB03C" opacity="0.35"></circle>
        <circle cx="${regiao.centroid.x}" cy="${regiao.centroid.y}" r="5.5" fill="#142B5B" stroke="#FFFFFF" stroke-width="2"></circle>
      </g>`
    : '';

  container.innerHTML = `
    <div class="al-map-stage" style="min-height:148px; padding:8px;">
      <svg class="al-map-svg" viewBox="${ALAGOAS_MAP_TIGHT_VIEWBOX}" style="max-height:136px;" role="img" aria-label="Localização de ${escapeHtml(labelNome)} (${escapeHtml(labelMeso)}) no mapa de Alagoas">
        <path d="${ALAGOAS_MAP_SHADOW_PATH}" fill="${ALAGOAS_MAP_COLORS.shadow}" opacity="0.88"></path>
        ${paths}
        ${pin}
      </svg>
    </div>
  `;
}

/* ============================================================================
 * 4. Gráfico SVG de Evolução Mensal (Clicável -> abre 06 Card do Mês)
 * ============================================================================ */

function normalizeSerieMensalItem(item) {
  const ano = Number(item.ano) || Number(String(item.competencia || '').slice(0, 4)) || 0;
  const mes = Number(item.mes) || Number(String(item.competencia || '').slice(5, 7)) || 0;
  const competencia =
    item.competencia ||
    (ano && mes ? `${ano}-${String(mes).padStart(2, '0')}` : '');

  return {
    ...item,
    ano,
    mes,
    competencia,
    liquidoCentavos: getSafeCentavos(item.liquidoCentavos ?? item.totalCentavos ?? item.valorCentavos),
    quantidade: getSafeCentavos(item.quantidade),
  };
}

/**
 * Renderiza o gráfico de barras verticais SVG da Evolução Mensal (clicável para Card do Mês).
 */
export function renderEvolucaoMensalChart(
  container,
  { serieMensal = [], activeCompetencia = '', onSelectMes = null } = {}
) {
  if (!container) return;

  const itens = (serieMensal || []).map(normalizeSerieMensalItem).filter((i) => i.competencia);
  if (itens.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state__title">Sem série mensal para o recorte</div>
        <div class="empty-state__desc">Ajuste o período ou os filtros para visualizar a evolução dos pagamentos mês a mês.</div>
      </div>
    `;
    return;
  }

  let maxCentavos = 0;
  let peakComp = '';
  for (const it of itens) {
    if (it.liquidoCentavos > maxCentavos) {
      maxCentavos = it.liquidoCentavos;
      peakComp = it.competencia;
    }
  }
  const scaleMax = maxCentavos > 0 ? maxCentavos * 1.14 : 100;

  const svgW = 680;
  const svgH = 224;
  const padL = 62;
  const padR = 14;
  const padT = 26;
  const padB = 34;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const yTicks = [0, 0.33, 0.66, 1];
  const gridLines = yTicks
    .map((ratio) => {
      const y = padT + plotH - ratio * plotH;
      const val = Math.round(scaleMax * ratio);
      const label = formatCurrencyCompact(val).replace(/^R\$\s*/, '');
      return `
        <line class="chart-grid-line" x1="${padL}" y1="${y.toFixed(1)}" x2="${svgW - padR}" y2="${y.toFixed(1)}"></line>
        <text class="chart-axis-label" x="${padL - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end">${escapeHtml(label)}</text>
      `;
    })
    .join('');

  const slotW = plotW / itens.length;
  const barW = Math.max(10, Math.min(36, slotW * 0.64));
  const showAllValues = itens.length <= 14;

  const barsMarkup = itens
    .map((item, idx) => {
      const cx = padL + idx * slotW + slotW / 2;
      const x = cx - barW / 2;
      const h = item.liquidoCentavos > 0 ? Math.max(4, (item.liquidoCentavos / scaleMax) * plotH) : 2;
      const y = padT + plotH - h;

      const isActive = Boolean(activeCompetencia) && item.competencia === activeCompetencia;
      const isPeak = item.competencia === peakComp && item.liquidoCentavos > 0;
      const rectCls = isActive
        ? 'bar-rect bar-rect--active'
        : isPeak
          ? 'bar-rect bar-rect--peak'
          : 'bar-rect';

      const xLabel =
        itens.length <= 12 && item.mes >= 1 && item.mes <= 12
          ? `${MESES_CURTOS[item.mes - 1]}${isActive ? ' ★' : ''}`
          : formatCompetenciaCurta(item.competencia);

      const compactVal = formatCurrencyCompact(item.liquidoCentavos).replace(/^R\$\s*/, '');
      const showVal = showAllValues || isActive || isPeak;
      const aria = `${formatCompetenciaPorExtenso(item.competencia)}: ${formatCurrencyFromCentavos(item.liquidoCentavos)} (${formatInteger(item.quantidade)} lançamentos). Clique para abrir o Card do Mês.`;

      return `
        <g class="bar-group" data-idx="${idx}" tabindex="0" role="button" aria-label="${escapeHtml(aria)}">
          <rect x="${(cx - slotW / 2).toFixed(1)}" y="${padT}" width="${slotW.toFixed(1)}" height="${plotH + padB}" fill="transparent"></rect>
          <rect class="${rectCls}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="3"></rect>
          ${showVal ? `<text class="chart-value-label" x="${cx.toFixed(1)}" y="${Math.max(12, y - 6).toFixed(1)}" text-anchor="middle">${escapeHtml(compactVal)}</text>` : ''}
          <text class="chart-axis-label" x="${cx.toFixed(1)}" y="${svgH - 12}" text-anchor="middle" ${isActive ? 'fill="#142B5B"' : ''}>${escapeHtml(xLabel)}</text>
        </g>
      `;
    })
    .join('');

  container.innerHTML = `
    <div class="chart-container">
      <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; margin-bottom:8px;">
        <div class="chart-legend">
          <span class="chart-legend__item"><span class="chart-legend__dot chart-legend__dot--gold"></span>Mês ativo ★</span>
          <span class="chart-legend__item"><span class="chart-legend__dot chart-legend__dot--navy"></span>Pico</span>
          <span class="chart-legend__item"><span class="chart-legend__dot chart-legend__dot--blue-bar"></span>Demais meses</span>
        </div>
        <span class="chart-clickable-hint">Clique no mês → abre card</span>
      </div>
      <svg class="chart-svg" viewBox="0 0 ${svgW} ${svgH}" role="img" aria-label="Evolução mensal dos repasses líquidos em reais">
        ${gridLines}
        <line class="chart-axis-line" x1="${padL}" y1="${padT + plotH}" x2="${svgW - padR}" y2="${padT + plotH}"></line>
        ${barsMarkup}
      </svg>
      <div class="chart-tooltip hidden" role="status" aria-live="polite"></div>
    </div>
  `;

  const wrapEl = container.querySelector('.chart-container');
  const tooltipEl = container.querySelector('.chart-tooltip');
  const groups = container.querySelectorAll('.bar-group');

  function showTip(idx, evOrEl) {
    const item = itens[idx];
    if (!item || !tooltipEl || !wrapEl) return;
    tooltipEl.innerHTML = `
      <div style="color:#E5BE57; font-family:Montserrat,sans-serif; font-size:10px; text-transform:uppercase;">
        ${escapeHtml(formatCompetenciaPorExtenso(item.competencia))}
      </div>
      <div style="font-size:12px;">${escapeHtml(formatCurrencyFromCentavos(item.liquidoCentavos))}</div>
      <div style="font-size:10px; color:#DCEAF7;">${escapeHtml(formatInteger(item.quantidade))} lanç. · Clique p/ Card do Mês</div>
    `;
    if (evOrEl && typeof evOrEl.clientX === 'number') {
      positionTooltip(tooltipEl, wrapEl, evOrEl.clientX, evOrEl.clientY);
    } else {
      positionTooltipByElement(tooltipEl, wrapEl, evOrEl);
    }
  }

  for (const g of groups) {
    const idx = Number(g.dataset.idx);
    g.addEventListener('mouseenter', (ev) => showTip(idx, ev));
    g.addEventListener('mousemove', (ev) => showTip(idx, ev));
    g.addEventListener('mouseleave', () => tooltipEl?.classList.add('hidden'));
    g.addEventListener('focus', () => showTip(idx, g));
    g.addEventListener('blur', () => tooltipEl?.classList.add('hidden'));

    const trigger = () => {
      if (typeof onSelectMes === 'function') {
        onSelectMes(itens[idx]);
      }
    };
    g.addEventListener('click', trigger);
    g.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        trigger();
      }
    });
  }
}

/* ============================================================================
 * 5. Barras Horizontais (Blocos, Componentes SUS, Top 5 Ações)
 * ============================================================================ */

const TONE_CLASS_MAP = Object.freeze({
  navy: '',
  blue: 'hbar-fill--blue',
  gold: 'hbar-fill--gold',
  pos: 'hbar-fill--pos',
  neg: 'hbar-fill--neg',
});

/**
 * Renderiza barras horizontais proporcionais com rótulo, valor BRL tabular e percentual.
 * Preserva e destaca explicitamente o rótulo "Sem bloco informado pelo FNS".
 */
export function renderHorizontalBarsChart(
  container,
  { itens = [], maxItems = 7, tone = 'navy', onSelectItem = null } = {}
) {
  if (!container) return;

  const normalized = (itens || []).map((raw) => {
    const label = safeText(raw.label ?? raw.nome ?? raw.bloco ?? raw.componente ?? raw.acao);
    const centavos = getSafeCentavos(raw.liquidoCentavos ?? raw.valorCentavos ?? raw.value);
    const quantidade = raw.quantidade !== undefined ? getSafeCentavos(raw.quantidade) : null;
    const semBloco = Boolean(raw.isSemBloco) || isSemBloco(label);
    return {
      raw,
      label,
      centavos,
      quantidade,
      pct: typeof raw.pct === 'number' ? raw.pct : typeof raw.percent === 'number' ? raw.percent : null,
      semBloco,
    };
  });

  if (normalized.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state__title">Sem categorias neste recorte</div>
        <div class="empty-state__desc">Nenhum registro encontrado com os filtros aplicados.</div>
      </div>
    `;
    return;
  }

  let totalCentavos = 0;
  for (const item of normalized) {
    totalCentavos += Math.max(0, item.centavos);
  }

  const semBlocoItem = normalized.find((i) => i.semBloco) || null;
  const principais = normalized.filter((i) => !i.semBloco).slice(0, maxItems);
  const maxVal = Math.max(
    1,
    ...principais.map((i) => i.centavos),
    semBlocoItem ? semBlocoItem.centavos : 0
  );

  const fillToneCls = TONE_CLASS_MAP[tone] ?? '';
  const interactive = typeof onSelectItem === 'function';

  const rowsHtml = principais
    .map((item, idx) => {
      const pct = item.pct !== null ? item.pct : totalCentavos > 0 ? (item.centavos / totalCentavos) * 100 : 0;
      const barWidth = item.centavos > 0 ? Math.max(2, Math.min(100, (item.centavos / maxVal) * 100)) : 0;
      const qtdText = item.quantidade !== null ? ` · ${formatInteger(item.quantidade)} lanç.` : '';

      return `
        <div
          class="hbar-row"
          data-hbar-idx="${idx}"
          ${interactive ? 'role="button" tabindex="0" style="cursor:pointer;"' : ''}
        >
          <div class="hbar-row__top">
            <span class="hbar-row__label" title="${escapeHtml(item.label)}">${escapeHtml(item.label)}</span>
            <span class="hbar-row__val tabular-nums">${escapeHtml(formatCurrencyFromCentavos(item.centavos))} <span class="text-muted">(${escapeHtml(formatPercent(pct))}${escapeHtml(qtdText)})</span></span>
          </div>
          <div class="hbar-track">
            <div class="hbar-fill ${fillToneCls}" style="width:${barWidth.toFixed(2)}%;"></div>
          </div>
        </div>
      `;
    })
    .join('');

  let semBlocoHtml = '';
  if (semBlocoItem) {
    const pctSem =
      semBlocoItem.pct !== null
        ? semBlocoItem.pct
        : totalCentavos > 0
          ? (semBlocoItem.centavos / totalCentavos) * 100
          : 0;
    const qtdSem =
      semBlocoItem.quantidade !== null ? ` · ${formatInteger(semBlocoItem.quantidade)} lanç.` : '';

    semBlocoHtml = `
      <div
        class="sem-bloco-callout"
        data-hbar-sem-bloco="1"
        ${interactive ? 'role="button" tabindex="0" style="cursor:pointer;"' : ''}
      >
        <span class="neo-badge neo-badge--gold">CÓD. 0</span>
        <div style="flex:1; min-width:0;">
          <div class="sem-bloco-callout__title">${escapeHtml(SEM_BLOCO_LABEL)}</div>
          <div class="tabular-nums" style="margin-top:2px;">
            <strong>${escapeHtml(formatCurrencyFromCentavos(semBlocoItem.centavos))}</strong>
            (${escapeHtml(formatPercent(pctSem))}${escapeHtml(qtdSem)})
          </div>
        </div>
      </div>
    `;
  }

  container.innerHTML = `
    <div class="hbar-list">
      ${rowsHtml}
      ${semBlocoHtml}
    </div>
  `;

  if (interactive) {
    container.querySelectorAll('[data-hbar-idx]').forEach((el) => {
      const idx = Number(el.dataset.hbarIdx);
      const trigger = () => onSelectItem(principais[idx].raw);
      el.addEventListener('click', trigger);
      el.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          trigger();
        }
      });
    });

    const semEl = container.querySelector('[data-hbar-sem-bloco]');
    if (semEl && semBlocoItem) {
      const trigger = () => onSelectItem(semBlocoItem.raw);
      semEl.addEventListener('click', trigger);
      semEl.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          trigger();
        }
      });
    }
  }
}

/* ============================================================================
 * 6. Gráfico Empilhado do Município + Linha de Média Mensal (Aba 02)
 * ============================================================================ */

/**
 * Renderiza o gráfico SVG empilhado (Fundo a Fundo + Outros Pagamentos)
 * com linha tracejada de Média Mensal e clique abrindo Card do Mês.
 */
export function renderMunicipioStackedChart(
  container,
  { serieMensal = [], onSelectMes = null } = {}
) {
  if (!container) return;

  const itens = (serieMensal || [])
    .map((raw) => {
      const base = normalizeSerieMensalItem(raw);
      const faf = getSafeCentavos(raw.fafCentavos ?? raw.fundoAFundoCentavos ?? 0);
      const outros = getSafeCentavos(raw.outrosCentavos ?? raw.outrosPagamentosCentavos ?? 0);
      const total = faf + outros > 0 ? faf + outros : base.liquidoCentavos;
      return {
        ...base,
        fafCentavos: faf + outros > 0 ? faf : total,
        outrosCentavos: faf + outros > 0 ? outros : 0,
        totalCentavos: total,
      };
    })
    .filter((i) => i.competencia);

  if (itens.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state__title">Sem movimentação mensal no período</div>
        <div class="empty-state__desc">Escolha outro intervalo de datas para analisar a série empilhada deste município.</div>
      </div>
    `;
    return;
  }

  let somaTotal = 0;
  let maxCentavos = 0;
  let peakComp = '';
  for (const it of itens) {
    somaTotal += it.totalCentavos;
    if (it.totalCentavos > maxCentavos) {
      maxCentavos = it.totalCentavos;
      peakComp = it.competencia;
    }
  }
  const mediaCentavos = Math.round(somaTotal / itens.length);
  const scaleMax = Math.max(maxCentavos, mediaCentavos, 100) * 1.15;

  const svgW = 680;
  const svgH = 236;
  const padL = 62;
  const padR = 16;
  const padT = 26;
  const padB = 34;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const yTicks = [0, 0.33, 0.66, 1];
  const gridLines = yTicks
    .map((ratio) => {
      const y = padT + plotH - ratio * plotH;
      const val = Math.round(scaleMax * ratio);
      const label = formatCurrencyCompact(val).replace(/^R\$\s*/, '');
      return `
        <line class="chart-grid-line" x1="${padL}" y1="${y.toFixed(1)}" x2="${svgW - padR}" y2="${y.toFixed(1)}"></line>
        <text class="chart-axis-label" x="${padL - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end">${escapeHtml(label)}</text>
      `;
    })
    .join('');

  const slotW = plotW / itens.length;
  const barW = Math.max(10, Math.min(34, slotW * 0.64));

  const barsMarkup = itens
    .map((item, idx) => {
      const cx = padL + idx * slotW + slotW / 2;
      const x = cx - barW / 2;

      const fafH = item.fafCentavos > 0 ? Math.max(2, (item.fafCentavos / scaleMax) * plotH) : 0;
      const outH = item.outrosCentavos > 0 ? Math.max(2, (item.outrosCentavos / scaleMax) * plotH) : 0;

      const fafY = padT + plotH - fafH;
      const outY = fafY - outH;
      const topY = Math.min(fafY, outY);

      const isPeak = item.competencia === peakComp && item.totalCentavos > 0;
      const fafFill = isPeak ? '#142B5B' : '#1D70B8';

      const xLabel =
        itens.length <= 12 && item.mes >= 1 && item.mes <= 12
          ? MESES_CURTOS[item.mes - 1]
          : formatCompetenciaCurta(item.competencia);

      const totalCompact = formatCurrencyCompact(item.totalCentavos).replace(/^R\$\s*/, '');
      const aria = `${formatCompetenciaPorExtenso(item.competencia)}: Total ${formatCurrencyFromCentavos(item.totalCentavos)}, Fundo a Fundo ${formatCurrencyFromCentavos(item.fafCentavos)}, Outros Pagamentos ${formatCurrencyFromCentavos(item.outrosCentavos)}.`;

      return `
        <g class="bar-group" data-idx="${idx}" tabindex="0" role="button" aria-label="${escapeHtml(aria)}">
          <rect x="${(cx - slotW / 2).toFixed(1)}" y="${padT}" width="${slotW.toFixed(1)}" height="${plotH + padB}" fill="transparent"></rect>
          ${fafH > 0 ? `<rect x="${x.toFixed(1)}" y="${fafY.toFixed(1)}" width="${barW.toFixed(1)}" height="${fafH.toFixed(1)}" fill="${fafFill}" stroke="#22281E" stroke-width="1.5" rx="2"></rect>` : ''}
          ${outH > 0 ? `<rect x="${x.toFixed(1)}" y="${outY.toFixed(1)}" width="${barW.toFixed(1)}" height="${outH.toFixed(1)}" fill="#DEB03C" stroke="#22281E" stroke-width="1.5" rx="2"></rect>` : ''}
          ${itens.length <= 14 ? `<text class="chart-value-label" x="${cx.toFixed(1)}" y="${Math.max(12, topY - 5).toFixed(1)}" text-anchor="middle">${escapeHtml(totalCompact)}</text>` : ''}
          <text class="chart-axis-label" x="${cx.toFixed(1)}" y="${svgH - 12}" text-anchor="middle">${escapeHtml(xLabel)}</text>
        </g>
      `;
    })
    .join('');

  const meanY = padT + plotH - (mediaCentavos / scaleMax) * plotH;
  const meanLineMarkup = `
    <g pointer-events="none">
      <line class="chart-mean-line" x1="${padL}" y1="${meanY.toFixed(1)}" x2="${svgW - padR}" y2="${meanY.toFixed(1)}" style="stroke:#C82333;"></line>
      <rect x="${svgW - padR - 134}" y="${Math.max(4, meanY - 21).toFixed(1)}" width="134" height="17" rx="4" fill="#FCE4E4" stroke="#C82333" stroke-width="1.2"></rect>
      <text x="${svgW - padR - 67}" y="${Math.max(16, meanY - 9.5).toFixed(1)}" text-anchor="middle" font-family="Liberation Mono, monospace" font-size="9" font-weight="700" fill="#9B1C26">
        Média: ${escapeHtml(formatCurrencyCompact(mediaCentavos))}
      </text>
    </g>
  `;

  container.innerHTML = `
    <div class="chart-container">
      <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; margin-bottom:8px;">
        <div class="chart-legend">
          <span class="chart-legend__item"><span class="chart-legend__dot chart-legend__dot--blue"></span>Fundo a Fundo</span>
          <span class="chart-legend__item"><span class="chart-legend__dot chart-legend__dot--gold"></span>Outros Pagamentos</span>
          <span class="chart-legend__item"><span class="chart-legend__dot chart-legend__dot--red"></span>Média mensal (${escapeHtml(formatCurrencyCompact(mediaCentavos))})</span>
        </div>
        <span class="chart-clickable-hint">Clique no mês → card</span>
      </div>
      <svg class="chart-svg" viewBox="0 0 ${svgW} ${svgH}" role="img" aria-label="Evolução mensal empilhada por modalidade com linha de média mensal">
        ${gridLines}
        <line class="chart-axis-line" x1="${padL}" y1="${padT + plotH}" x2="${svgW - padR}" y2="${padT + plotH}"></line>
        ${barsMarkup}
        ${meanLineMarkup}
      </svg>
      <div class="chart-tooltip hidden" role="status" aria-live="polite"></div>
    </div>
  `;

  const wrapEl = container.querySelector('.chart-container');
  const tooltipEl = container.querySelector('.chart-tooltip');
  const groups = container.querySelectorAll('.bar-group');

  function showTip(idx, evOrEl) {
    const it = itens[idx];
    if (!it || !tooltipEl || !wrapEl) return;
    tooltipEl.innerHTML = `
      <div style="color:#E5BE57; font-family:Montserrat,sans-serif; font-size:10px; text-transform:uppercase;">
        ${escapeHtml(formatCompetenciaPorExtenso(it.competencia))}
      </div>
      <div style="font-size:12px;">Total: ${escapeHtml(formatCurrencyFromCentavos(it.totalCentavos))}</div>
      <div style="font-size:10px; color:#DCEAF7;">Fundo a Fundo: ${escapeHtml(formatCurrencyFromCentavos(it.fafCentavos))}</div>
      <div style="font-size:10px; color:#F9EFC7;">Outros Pag.: ${escapeHtml(formatCurrencyFromCentavos(it.outrosCentavos))}</div>
    `;
    if (evOrEl && typeof evOrEl.clientX === 'number') {
      positionTooltip(tooltipEl, wrapEl, evOrEl.clientX, evOrEl.clientY);
    } else {
      positionTooltipByElement(tooltipEl, wrapEl, evOrEl);
    }
  }

  for (const g of groups) {
    const idx = Number(g.dataset.idx);
    g.addEventListener('mouseenter', (ev) => showTip(idx, ev));
    g.addEventListener('mousemove', (ev) => showTip(idx, ev));
    g.addEventListener('mouseleave', () => tooltipEl?.classList.add('hidden'));
    g.addEventListener('focus', () => showTip(idx, g));
    g.addEventListener('blur', () => tooltipEl?.classList.add('hidden'));

    const trigger = () => {
      if (typeof onSelectMes === 'function') {
        onSelectMes(itens[idx]);
      }
    };
    g.addEventListener('click', trigger);
    g.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        trigger();
      }
    });
  }
}

/* ============================================================================
 * 7. Gráfico Divergente "Pra Cima e Pra Baixo" / Horizontal (Aba 02 e 04)
 * ============================================================================ */

function normalizeDivergentItem(raw) {
  const label = safeText(raw.label ?? raw.nome ?? raw.competencia);
  const variacaoPct =
    raw.variacaoPct !== undefined && raw.variacaoPct !== null
      ? Number(raw.variacaoPct)
      : raw.percent !== undefined && raw.percent !== null
        ? Number(raw.percent)
        : raw.value !== undefined && raw.value !== null
          ? Number(raw.value)
          : 0;
  const diferencaCentavos =
    raw.diferencaCentavos !== undefined && raw.diferencaCentavos !== null
      ? getSafeCentavos(raw.diferencaCentavos)
      : null;

  return {
    raw,
    label,
    value: Number.isFinite(variacaoPct) ? variacaoPct : 0,
    diferencaCentavos,
    isCurrencyOnly: Boolean(raw.isCurrencyOnly),
    active: Boolean(raw.active),
  };
}

/**
 * Renderiza gráfico divergente com linha zero central clara,
 * negativos em vermelho/coral #C82333 e positivos em verde #3B8744.
 */
export function renderDivergentChart(
  container,
  { itens = [], orientation = 'horizontal' } = {}
) {
  if (!container) return;

  const list = (itens || []).map(normalizeDivergentItem);
  if (list.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state__title">Sem variações para comparar</div>
        <div class="empty-state__desc">Selecione períodos ou municípios com dados para visualizar as altas e quedas.</div>
      </div>
    `;
    return;
  }

  const maxAbs = Math.max(
    1,
    ...list.map((i) => Math.abs(i.isCurrencyOnly && i.diferencaCentavos !== null ? i.diferencaCentavos : i.value))
  );

  // Modo Horizontal (Diferença B - A em barras esquerda/direita)
  if (orientation !== 'vertical') {
    const rowsHtml = list
      .map((item) => {
        const numericMetric =
          item.isCurrencyOnly && item.diferencaCentavos !== null ? item.diferencaCentavos : item.value;
        const isNeg = numericMetric < 0;
        const widthPct = Math.min(100, Math.max(numericMetric === 0 ? 0 : 4, (Math.abs(numericMetric) / maxAbs) * 100));

        const formattedRight = item.isCurrencyOnly && item.diferencaCentavos !== null
          ? formatCurrencyCompact(item.diferencaCentavos, { signed: true })
          : formatPercent(item.value, { signed: true, decimals: 1 });

        const titleDetail =
          item.diferencaCentavos !== null
            ? `${item.label}: ${formatCurrencyFromCentavos(item.diferencaCentavos, { signed: true })} (${formatPercent(item.value, { signed: true })})`
            : `${item.label}: ${formattedRight}`;

        return `
          <div class="hdiv-row" title="${escapeHtml(titleDetail)}">
            <span class="hdiv-row__label">${escapeHtml(item.label)}</span>
            <div class="hdiv-track" role="img" aria-label="${escapeHtml(titleDetail)}">
              <div class="hdiv-half hdiv-half--neg">
                ${isNeg ? `<div class="hdiv-bar--neg" style="width:${widthPct.toFixed(1)}%;"></div>` : ''}
              </div>
              <div class="hdiv-axis"></div>
              <div class="hdiv-half hdiv-half--pos">
                ${!isNeg && numericMetric > 0 ? `<div class="hdiv-bar--pos" style="width:${widthPct.toFixed(1)}%;"></div>` : ''}
              </div>
            </div>
            <span class="hdiv-row__val tabular-nums ${isNeg ? 'text-neg' : numericMetric > 0 ? 'text-pos' : 'text-muted'}">
              ${escapeHtml(formattedRight)}
            </span>
          </div>
        `;
      })
      .join('');

    container.innerHTML = `<div class="hdiv-list">${rowsHtml}</div>`;
    return;
  }

  // Modo Vertical ("Pra Cima e Pra Baixo" em torno do eixo central 0)
  const svgW = 620;
  const svgH = 228;
  const padL = 18;
  const padR = 18;
  const padT = 24;
  const padB = 34;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const zeroY = padT + plotH / 2;
  const halfH = plotH / 2 - 14;

  const slotW = plotW / list.length;
  const barW = Math.max(10, Math.min(30, slotW * 0.62));

  let maxPosItem = null;
  let maxNegItem = null;

  const barsSvg = list
    .map((item, idx) => {
      const metric = item.isCurrencyOnly && item.diferencaCentavos !== null ? item.diferencaCentavos : item.value;
      if (metric > 0 && (!maxPosItem || metric > maxPosItem.metric)) {
        maxPosItem = { item, metric };
      }
      if (metric < 0 && (!maxNegItem || metric < maxNegItem.metric)) {
        maxNegItem = { item, metric };
      }

      const cx = padL + idx * slotW + slotW / 2;
      const x = cx - barW / 2;
      const h = metric === 0 ? 2 : Math.max(4, (Math.abs(metric) / maxAbs) * halfH);
      const isPos = metric >= 0;
      const y = isPos ? zeroY - h : zeroY;

      const labelVal = item.isCurrencyOnly && item.diferencaCentavos !== null
        ? formatCurrencyCompact(item.diferencaCentavos, { signed: true }).replace('R$ ', '')
        : formatPercent(item.value, { signed: true, decimals: 1 });

      const valY = isPos ? Math.max(13, y - 5) : Math.min(svgH - padB + 11, y + h + 11);
      const barCls = isPos ? 'diverging-bar--pos' : 'diverging-bar--neg';
      const lblCls = isPos ? 'diverging-label--pos' : 'diverging-label--neg';

      return `
        <g class="bar-group" data-div-idx="${idx}" tabindex="0" role="img" aria-label="${escapeHtml(item.label)}: ${escapeHtml(labelVal)}">
          <rect class="${barCls}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="2"></rect>
          ${list.length <= 14 ? `<text class="${lblCls}" x="${cx.toFixed(1)}" y="${valY.toFixed(1)}" text-anchor="middle">${escapeHtml(labelVal)}</text>` : ''}
          <text class="chart-axis-label" x="${cx.toFixed(1)}" y="${svgH - 8}" text-anchor="middle">${escapeHtml(item.label)}</text>
        </g>
      `;
    })
    .join('');

  const posPill = maxPosItem
    ? `<span class="delta-pill delta-pill--pos">▲ Maior alta: ${escapeHtml(maxPosItem.item.label)} (${escapeHtml(
        maxPosItem.item.isCurrencyOnly && maxPosItem.item.diferencaCentavos !== null
          ? formatCurrencyCompact(maxPosItem.item.diferencaCentavos, { signed: true })
          : formatPercent(maxPosItem.item.value, { signed: true })
      )})</span>`
    : `<span class="delta-pill delta-pill--neutral">Sem variações positivas</span>`;

  const negPill = maxNegItem
    ? `<span class="delta-pill delta-pill--neg">▼ Maior queda: ${escapeHtml(maxNegItem.item.label)} (${escapeHtml(
        maxNegItem.item.isCurrencyOnly && maxNegItem.item.diferencaCentavos !== null
          ? formatCurrencyCompact(maxNegItem.item.diferencaCentavos, { signed: true })
          : formatPercent(maxNegItem.item.value, { signed: true })
      )})</span>`
    : `<span class="delta-pill delta-pill--neutral">Sem variações negativas</span>`;

  container.innerHTML = `
    <div class="chart-container">
      <div class="diverging-chart">
        <svg class="chart-svg" viewBox="0 0 ${svgW} ${svgH}" role="img" aria-label="Gráfico divergente de variações positivas e negativas">
          <line x1="${padL}" y1="${zeroY.toFixed(1)}" x2="${svgW - padR}" y2="${zeroY.toFixed(1)}" stroke="#DEB03C" stroke-width="4" opacity="0.55"></line>
          <line class="diverging-zero-line" x1="${padL}" y1="${zeroY.toFixed(1)}" x2="${svgW - padR}" y2="${zeroY.toFixed(1)}"></line>
          ${barsSvg}
        </svg>
      </div>
      <div class="diverging-summary-pills" style="margin-top:8px;">
        ${posPill}
        ${negPill}
      </div>
      <div class="chart-tooltip hidden" role="status" aria-live="polite"></div>
    </div>
  `;

  const wrapEl = container.querySelector('.chart-container');
  const tooltipEl = container.querySelector('.chart-tooltip');

  container.querySelectorAll('[data-div-idx]').forEach((el) => {
    const idx = Number(el.dataset.divIdx);
    const it = list[idx];
    const show = (ev) => {
      if (!tooltipEl || !wrapEl) return;
      const diffLine =
        it.diferencaCentavos !== null
          ? `<div style="font-size:11px;">${escapeHtml(formatCurrencyFromCentavos(it.diferencaCentavos, { signed: true }))}</div>`
          : '';
      const pctLine = !it.isCurrencyOnly
        ? `<div style="font-size:11px; color:${it.value < 0 ? '#FCE4E4' : '#E1F2E3'};">${escapeHtml(formatPercent(it.value, { signed: true }))}</div>`
        : '';
      tooltipEl.innerHTML = `
        <div style="color:#E5BE57; font-family:Montserrat,sans-serif; font-size:10px;">${escapeHtml(it.label)}</div>
        ${diffLine}
        ${pctLine}
      `;
      if (ev && typeof ev.clientX === 'number') {
        positionTooltip(tooltipEl, wrapEl, ev.clientX, ev.clientY);
      } else {
        positionTooltipByElement(tooltipEl, wrapEl, el);
      }
    };
    el.addEventListener('mouseenter', show);
    el.addEventListener('mousemove', show);
    el.addEventListener('mouseleave', () => tooltipEl?.classList.add('hidden'));
    el.addEventListener('focus', () => show(null));
    el.addEventListener('blur', () => tooltipEl?.classList.add('hidden'));
  });
}

/* ============================================================================
 * 8. Matriz de Cobertura em 3 Estados Reais (Aba 05 Fontes & PDF)
 * ============================================================================ */

/**
 * Renderiza a matriz visual de 3 estados:
 * - ✓ Coberto (com pagamentos: quantidade > 0)
 * - 0 Consultado · 0 pag. (sem lacuna: quantidade === 0)
 * - ✕ Ausente (fora da base e dos totais: faltantes)
 */
export function renderCoverageMatrix(
  container,
  { coberturaRecorte = null, coberturaGlobal = null } = {}
) {
  if (!container) return;

  const mapByKey = new Map();
  const yearsSet = new Set();

  const registerCovered = (item) => {
    if (!item || !item.ano || !item.mes || !item.tipoConsulta) return;
    const key = `${item.ano}-${item.mes}-${item.tipoConsulta}`;
    const qtd = getSafeCentavos(item.quantidade);
    mapByKey.set(key, {
      state: qtd > 0 ? 'covered' : 'zero',
      quantidade: qtd,
      atualizadaEm: item.atualizadaEm || null,
    });
    yearsSet.add(Number(item.ano));
  };

  if (Array.isArray(coberturaGlobal)) {
    for (const item of coberturaGlobal) {
      registerCovered(item);
    }
  }

  if (coberturaRecorte && typeof coberturaRecorte === 'object') {
    for (const item of coberturaRecorte.cobertos || []) {
      registerCovered(item);
    }
    for (const miss of coberturaRecorte.faltantes || []) {
      if (!miss || !miss.ano || !miss.mes || !miss.tipoConsulta) continue;
      const key = `${miss.ano}-${miss.mes}-${miss.tipoConsulta}`;
      if (!mapByKey.has(key)) {
        mapByKey.set(key, { state: 'missing', quantidade: 0, atualizadaEm: null });
      }
      yearsSet.add(Number(miss.ano));
    }
  }

  const yearsDesc = [...yearsSet].sort((a, b) => b - a);
  if (yearsDesc.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state__title">Sem dados de cobertura carregados</div>
        <div class="empty-state__desc">Aguarde a resposta do serviço local para inspecionar a cobertura mensal.</div>
      </div>
    `;
    return;
  }

  // Contagens reais para os 3 cards-resumo (prioriza coberturaRecorte se presente; senão global)
  let totalCovered = 0;
  let totalZero = 0;
  let totalMissing = 0;

  if (coberturaRecorte && (coberturaRecorte.cobertos || coberturaRecorte.faltantes)) {
    for (const c of coberturaRecorte.cobertos || []) {
      if (getSafeCentavos(c.quantidade) > 0) totalCovered += 1;
      else totalZero += 1;
    }
    totalMissing = (coberturaRecorte.faltantes || []).length;
  } else {
    for (const year of yearsDesc) {
      for (const tipo of [2, 3]) {
        for (let mes = 1; mes <= 12; mes += 1) {
          const entry = mapByKey.get(`${year}-${mes}-${tipo}`);
          if (!entry || entry.state === 'missing') totalMissing += 1;
          else if (entry.state === 'zero') totalZero += 1;
          else totalCovered += 1;
        }
      }
    }
  }

  let showAllYears = yearsDesc.length <= 5;

  function renderMatrixTable() {
    const visibleYears = showAllYears ? yearsDesc : yearsDesc.slice(0, 4);

    const rowsHtml = visibleYears
      .flatMap((year) =>
        [2, 3].map((tipo) => {
          const modCurta = tipo === 2 ? 'F. a Fundo' : 'Outros Pag.';
          const modExtenso = formatModalidade(tipo);

          const cells = [];
          for (let mes = 1; mes <= 12; mes += 1) {
            const key = `${year}-${mes}-${tipo}`;
            const entry = mapByKey.get(key);
            const compExtenso = formatCompetenciaPorExtenso({ ano: year, mes });

            if (!entry || entry.state === 'missing') {
              cells.push(
                `<td class="cov-cell cov-cell--missing" title="${escapeHtml(`${compExtenso} · ${modExtenso} — Competência ausente na base local`)}">✕</td>`
              );
            } else if (entry.state === 'zero') {
              cells.push(
                `<td class="cov-cell cov-cell--zero" title="${escapeHtml(`${compExtenso} · ${modExtenso} — Consultado no FNS · 0 pagamentos`)}">0</td>`
              );
            } else {
              cells.push(
                `<td class="cov-cell cov-cell--covered" title="${escapeHtml(`${compExtenso} · ${modExtenso} — Coberto (${formatInteger(entry.quantidade)} lançamentos)`)}">✓</td>`
              );
            }
          }

          return `
            <tr>
              <th>${year} · ${escapeHtml(modCurta)}</th>
              ${cells.join('')}
            </tr>
          `;
        })
      )
      .join('');

    const toggleBtn =
      yearsDesc.length > 5
        ? `<div style="margin-top:8px; display:flex; justify-content:flex-end;">
            <button type="button" class="neo-btn neo-btn--sm neo-btn--tint" data-toggle-cov-years>
              ${showAllYears ? 'Mostrar anos recentes' : `Ver histórico completo (${yearsDesc[yearsDesc.length - 1]}–${yearsDesc[0]})`}
            </button>
          </div>`
        : '';

    container.innerHTML = `
      <div class="coverage-legend" style="margin-bottom:10px;">
        <span class="coverage-legend__item"><span class="cov-dot cov-dot--covered"></span>✓ Coberto (com pagamentos)</span>
        <span class="coverage-legend__item"><span class="cov-dot cov-dot--zero"></span>0 Consultado · 0 pag.</span>
        <span class="coverage-legend__item"><span class="cov-dot cov-dot--missing"></span>✕ Ausente</span>
      </div>

      <div class="coverage-matrix-wrap">
        <table class="coverage-table" aria-label="Matriz de cobertura mensal por ano e modalidade">
          <thead>
            <tr>
              <th>Ano · Série</th>
              ${MESES_CURTOS.map((m) => `<th>${m}</th>`).join('')}
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
      </div>
      ${toggleBtn}

      <div class="coverage-summary-cards" style="margin-top:10px;">
        <div class="cov-mini-box cov-mini-box--pos tabular-nums">
          <strong>✓ ${escapeHtml(formatInteger(totalCovered))} competências</strong><br />
          Cobertas com pagamentos
        </div>
        <div class="cov-mini-box cov-mini-box--zero tabular-nums">
          <strong>0 · ${escapeHtml(formatInteger(totalZero))} competências</strong><br />
          Consultadas com zero pagamentos
        </div>
        <div class="cov-mini-box cov-mini-box--neg tabular-nums">
          <strong>✕ ${escapeHtml(formatInteger(totalMissing))} competências</strong><br />
          Ausentes no período
        </div>
      </div>
    `;

    const btn = container.querySelector('[data-toggle-cov-years]');
    if (btn) {
      btn.addEventListener('click', () => {
        showAllYears = !showAllYears;
        renderMatrixTable();
      });
    }
  }

  renderMatrixTable();
}
