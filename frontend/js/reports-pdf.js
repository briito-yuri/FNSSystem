/**
 * Motor Modular dos 6 Relatórios PDF A4 Oficiais — Relatórios de PDFs · V4
 * FNS Repasses (Alagoas)
 *
 * Modelos suportados:
 * - 'resumido'    -> PDF 01 · Resumido (Executivo 1 pág.)
 * - 'detalhado'   -> PDF 02 · Detalhado (Analítico Multi-página com thead repetível)
 * - 'comparativo' -> PDF 03 · Comparativo A × B
 * - 'municipio'   -> PDF 04 · Relatório do Município (Raio-X Municipal, 1 de 102, nunca AL)
 * - 'ficha-ob'    -> PDF 05 · Ficha do Pagamento / OB (Comprovante de Repasse)
 * - 'completo'    -> PDF 06 · Relatório Completo / Dossiê A4 (Multi-página: Município ou Estado)
 *
 * Regras invioláveis:
 * - Interface 100% limpa (sem caixas técnicas de Procedência/CGU ou Regras de Segurança).
 * - Alerta de lacunas exibido SOMENTE quando coberturaRecorte.faltantes.length > 0.
 * - Fundo Estadual (AL) estritamente separado de Maceió (2704302).
 * - Valores em centavos inteiros; "—" em campos vazios; "Sem bloco informado pelo FNS" preservado.
 */

import {
  getCoberturaRecorte,
  getComparacao,
  getRepassePorId,
  getRepasses,
  getResumo,
  getResumoMunicipios,
  getTotais,
  isAbortError,
} from './api.js';

import {
  EMPTY_DISPLAY,
  MESES_CURTOS,
  escapeHtml,
  formatCompetenciaCurta,
  formatCompetenciaPorExtenso,
  formatCurrencyCompact,
  formatCurrencyFromCentavos,
  formatDataBr,
  formatDataHoraBr,
  formatDocumento,
  formatInteger,
  formatModalidade,
  formatPercent,
  formatPeriodoPorExtenso,
  safeText,
} from './formatters.js';

import {
  CODIGO_FUNDO_ESTADUAL,
  MUNICIPIO_PADRAO_DASHBOARD,
  TIPOS_RELATORIO_PDF,
  abrirRelatorioPdf,
  fecharRelatorioPdf,
  getFiltrosParaApi,
  getParamsComparacaoParaApi,
  getState,
} from './state.js';

import { getMunicipioAlagoas } from './alagoas-map-data.js';

const LOGO_CLARA = 'assets/logo/logo-yh-clara.svg';
const LOGO_ESCURA = 'assets/logo/logo-yh-escura.svg';
const SEM_BLOCO_LABEL = 'Sem bloco informado pelo FNS';
const PDF_DETAILED_MAX_ROWS = 2000;
const PDF_DOSSIER_MAX_ROWS = 250;
const PDF_PAGE_SIZE = 500;

const MODEL_META = Object.freeze({
  resumido: {
    kicker: 'RELATÓRIO RESUMIDO · A4',
    title: 'Relatório Executivo de Repasses FNS',
    modalTitle: 'PDF 01 · Relatório Resumido (A4)',
    footerTag: 'Relatório Resumido',
  },
  detalhado: {
    kicker: 'RELATÓRIO DETALHADO · MULTI-PÁGINA',
    title: 'Relatório Analítico de Lançamentos FNS',
    modalTitle: 'PDF 02 · Relatório Detalhado Multi-página (A4)',
    footerTag: 'Relatório Detalhado',
  },
  comparativo: {
    kicker: 'RELATÓRIO COMPARATIVO · A4',
    title: 'Comparativo Lado a Lado (A × B)',
    modalTitle: 'PDF 03 · Comparativo A × B (A4)',
    footerTag: 'Relatório Comparativo',
  },
  municipio: {
    kicker: 'RELATÓRIO DO MUNICÍPIO · A4',
    title: 'Raio-X Municipal — FNS Repasses',
    modalTitle: 'PDF 04 · Relatório do Município (A4)',
    footerTag: 'Relatório do Município',
  },
  'ficha-ob': {
    kicker: 'FICHA DO PAGAMENTO · OB',
    title: 'Comprovante de Repasse — Ordem Bancária',
    modalTitle: 'PDF 05 · Ficha do Pagamento / OB (A4)',
    footerTag: 'Ficha do Pagamento / OB',
  },
  completo: {
    kicker: '★ RELATÓRIO COMPLETO · DOSSIÊ A4',
    title: 'Dossiê Completo de Repasses FNS',
    modalTitle: 'PDF 06 · Relatório Completo — Dossiê A4',
    footerTag: 'Relatório Completo A4',
  },
});

let activeAbortController = null;
let activeEscHandler = null;
let lastPreviewContext = null;
let lastRenderedReport = null;

function intCentavos(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : 0;
}

function nowFormatted() {
  return formatDataHoraBr(new Date().toISOString());
}

function describeMunicipio(code) {
  if (!code) return 'Todos os 102 municípios + Fundo Estadual (AL)';
  if (String(code).toUpperCase() === CODIGO_FUNDO_ESTADUAL) {
    return 'Fundo Estadual de Saúde de Alagoas (AL)';
  }
  const m = getMunicipioAlagoas(code);
  return m ? `${m.nome} (IBGE ${m.codigoIbge})` : String(code);
}

function coverageSignature(cov) {
  if (!cov || typeof cov !== 'object') return '';
  const cobertos = (cov.cobertos || [])
    .map((c) => `${c.ano}-${c.mes}-${c.tipoConsulta}:${c.quantidade}:${c.atualizadaEm || ''}`)
    .sort()
    .join('|');
  const faltantes = (cov.faltantes || [])
    .map((f) => `${f.ano}-${f.mes}-${f.tipoConsulta}`)
    .sort()
    .join('|');
  return `${cov.de || ''}..${cov.ate || ''}#${cobertos}#${faltantes}`;
}

/* ============================================================================
 * Containers DOM (#pdf-preview-modal e #pdf-print-root)
 * ============================================================================ */

function ensurePrintRoot() {
  let root = document.getElementById('pdf-print-root');
  if (!root) {
    root = document.createElement('div');
    root.id = 'pdf-print-root';
    root.className = 'pdf-print-root';
    root.setAttribute('aria-hidden', 'true');
    document.body.appendChild(root);
  }
  return root;
}

function ensurePreviewModal() {
  let backdrop = document.getElementById('pdf-preview-modal');
  if (!backdrop) {
    backdrop = document.createElement('div');
    backdrop.id = 'pdf-preview-modal';
    backdrop.className = 'neo-modal-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-labelledby', 'pdf-preview-modal-title');
    document.body.appendChild(backdrop);
  }
  return backdrop;
}

function buildPdfFilename(tipo, subtitle = '') {
  const slug = String(subtitle || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const prefix = {
    resumido: 'fns-relatorio-resumido',
    detalhado: 'fns-relatorio-detalhado',
    comparativo: 'fns-comparativo',
    municipio: 'fns-municipio',
    'ficha-ob': 'fns-ficha-ob',
    completo: 'fns-relatorio-completo',
  }[tipo] || 'fns-relatorio';
  return slug ? `${prefix}-${slug}.pdf` : `${prefix}.pdf`;
}

async function downloadRenderedPdf({ html, tipo, filename, buttonEl = null }) {
  if (!html) return;
  const originalLabel = buttonEl ? buttonEl.textContent : '';
  if (buttonEl) {
    buttonEl.disabled = true;
    buttonEl.textContent = 'Gerando PDF...';
  }

  try {
    const resp = await fetch('/local/gerar-pdf', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        html,
        filename: filename || buildPdfFilename(tipo),
        singlePage: tipo !== 'detalhado' && tipo !== 'completo',
      }),
    });

    if (!resp.ok) {
      if (resp.status === 404 || resp.status === 405 || resp.status === 501) {
        triggerNativePrint();
        return;
      }
      let msg = `Falha ao gerar PDF (HTTP ${resp.status}).`;
      try {
        const errJson = await resp.json();
        if (errJson?.erro) msg = errJson.erro;
      } catch {
        // ignora parse
      }
      throw new Error(msg);
    }

    const blob = await resp.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename || buildPdfFilename(tipo);
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  } finally {
    if (buttonEl) {
      buttonEl.disabled = false;
      buttonEl.textContent = originalLabel;
    }
  }
}

function renderModalShell(backdrop, { title, subtitle = '', ready = false, bodyHtml = '' }) {
  backdrop.innerHTML = `
    <div class="neo-modal" style="max-width: 920px;">
      <div class="alagoas-tricolor-bar"></div>
      <div class="neo-modal__header">
        <div class="neo-modal__title-wrap">
          <div class="neo-modal__kicker">Relatório Oficial · Formato A4</div>
          <div class="neo-modal__title" id="pdf-preview-modal-title">${escapeHtml(title)}</div>
          ${subtitle ? `<div style="font-size:12px; color:#DCEAF7;">${escapeHtml(subtitle)}</div>` : ''}
        </div>
        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
          <button
            type="button"
            class="neo-btn neo-btn--gold"
            data-pdf-download-btn
            ${ready ? '' : 'disabled'}
          >↓ Baixar PDF</button>
          <button
            type="button"
            class="neo-btn neo-btn--sm"
            data-pdf-print-btn
            ${ready ? '' : 'disabled'}
            title="Abrir diálogo de impressão do navegador"
          >⎙ Imprimir</button>
          <button
            type="button"
            class="neo-modal__close"
            data-pdf-close-btn
            aria-label="Fechar prévia do relatório"
          >✕</button>
        </div>
      </div>
      <div class="neo-modal__body neo-scroll" style="background: var(--color-page-bg); align-items: center;" data-pdf-preview-body>
        ${bodyHtml}
      </div>
    </div>
  `;

  backdrop.querySelector('[data-pdf-close-btn]')?.addEventListener('click', () => {
    closePdfReportPreview();
  });

  const downloadBtn = backdrop.querySelector('[data-pdf-download-btn]');
  downloadBtn?.addEventListener('click', async () => {
    if (!lastRenderedReport) return;
    try {
      await downloadRenderedPdf({ ...lastRenderedReport, buttonEl: downloadBtn });
    } catch (err) {
      alert(err?.message || 'Não foi possível baixar o PDF.');
    }
  });

  backdrop.querySelector('[data-pdf-print-btn]')?.addEventListener('click', () => {
    triggerNativePrint();
  });

  backdrop.onclick = (ev) => {
    if (ev.target === backdrop) {
      closePdfReportPreview();
    }
  };
}

function triggerNativePrint() {
  const printRoot = ensurePrintRoot();
  if (!printRoot.innerHTML.trim()) return;

  document.body.classList.add('is-printing-pdf');

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    document.body.classList.remove('is-printing-pdf');
  };

  window.addEventListener('afterprint', cleanup, { once: true });

  // Fallback seguro caso o navegador não dispare afterprint
  setTimeout(() => {
    window.print();
    setTimeout(cleanup, 1200);
  }, 60);
}

/* ============================================================================
 * Blocos Comuns das Folhas A4 (Cabeçalho, Cobertura Condicional, Rodapé, SVGs)
 * ============================================================================ */

function buildPdfHeader({ kicker, title, subtitle, emitidoEm, pageLabel = 'Página 1 de 1' }) {
  return `
    <header class="pdf-header">
      <div class="pdf-header__tricolor"></div>
      <div class="pdf-header__inner">
        <div class="pdf-header__brand">
          <img class="pdf-header__logo" src="${LOGO_CLARA}" alt="Logo YH" />
          <div>
            <div class="pdf-header__kicker">${escapeHtml(kicker)}</div>
            <div class="pdf-header__title">${escapeHtml(title)}</div>
            <div class="pdf-header__subtitle">${escapeHtml(subtitle)}</div>
          </div>
        </div>
        <div class="pdf-header__meta">
          <div class="pdf-header__meta-line">FNS REPASSES · ALAGOAS</div>
          <div class="pdf-header__meta-line">Emitido: ${escapeHtml(emitidoEm)}</div>
          <div class="pdf-header__page-pill">${escapeHtml(pageLabel)}</div>
        </div>
      </div>
    </header>
  `;
}

function buildPdfFooter({ emitidoEm, footerTag, pageLabel = 'Página 1 de 1' }) {
  return `
    <footer class="pdf-footer">
      <div class="pdf-footer__left">
        <img class="pdf-footer__logo" src="${LOGO_ESCURA}" alt="Logo YH" />
        <div>
          <div class="pdf-footer__author">FNS Repasses Alagoas · Projeto desenvolvido por Yuri Henrique</div>
          <div>Fonte: FNS — Consulta Detalhada · Gerado em ${escapeHtml(emitidoEm)} · ${escapeHtml(footerTag)}</div>
        </div>
      </div>
      <div class="tabular-nums" style="font-weight:700;">${escapeHtml(pageLabel)}</div>
    </footer>
  `;
}

function buildCoverageLine(cobertura) {
  if (!cobertura) return '';
  const faltantes = cobertura.faltantes || [];
  const cobertos = cobertura.cobertos || [];
  const zeros = cobertos.filter((c) => intCentavos(c.quantidade) === 0).length;

  // Mostra alerta de lacunas SOMENTE quando faltantes.length > 0
  if (faltantes.length > 0) {
    const amostra = faltantes
      .slice(0, 6)
      .map((f) => `${formatCompetenciaCurta(f)} (${formatModalidade(f.tipoConsulta)})`)
      .join(', ');
    const resto = faltantes.length > 6 ? ` e +${faltantes.length - 6}` : '';
    return `
      <div class="pdf-filters-box__coverage pdf-filters-box__coverage--warn">
        Atenção: ${escapeHtml(formatInteger(faltantes.length))} competência(s) ausente(s) neste período (${escapeHtml(amostra)}${escapeHtml(resto)}) não entram nos totais abaixo.
      </div>
    `;
  }

  const zeroNote =
    zeros > 0 ? ` · ${formatInteger(zeros)} competência(s) consultada(s) sem pagamentos` : '';
  return `
    <div class="pdf-filters-box__coverage">
      ✓ Período 100% coberto na base local (${escapeHtml(formatInteger(cobertos.length))} competências-modalidade${escapeHtml(zeroNote)}).
    </div>
  `;
}

function summarizeActiveFilters(filtros = {}) {
  const parts = [];
  parts.push(`<strong>Período:</strong> ${escapeHtml(formatPeriodoPorExtenso(filtros.de, filtros.ate))}`);
  parts.push(`<strong>Território:</strong> ${escapeHtml(describeMunicipio(filtros.municipio))}`);
  parts.push(`<strong>Modalidade:</strong> ${escapeHtml(formatModalidade(filtros.tipoConsulta))}`);

  if (filtros.bloco?.length) {
    parts.push(`<strong>Bloco:</strong> ${escapeHtml(filtros.bloco.join(', '))}`);
  }
  if (filtros.tipoRepasse?.length) {
    parts.push(`<strong>Tipo de repasse:</strong> ${escapeHtml(filtros.tipoRepasse.join(', '))}`);
  }
  if (filtros.componente?.length) {
    parts.push(`<strong>Componente:</strong> ${escapeHtml(filtros.componente.join(', '))}`);
  }
  if (filtros.acao?.length) {
    parts.push(`<strong>Ação:</strong> ${escapeHtml(filtros.acao.join(', '))}`);
  }
  if (filtros.esfera?.length) {
    parts.push(`<strong>Esfera:</strong> ${escapeHtml(filtros.esfera.join(', '))}`);
  }
  if (filtros.entidade) {
    parts.push(`<strong>Entidade:</strong> ${escapeHtml(filtros.entidade)}`);
  }
  if (filtros.documento?.length) {
    parts.push(`<strong>Documento:</strong> ${escapeHtml(filtros.documento.join(', '))}`);
  }
  if (filtros.ordemBancaria?.length) {
    parts.push(`<strong>Ordem Bancária:</strong> ${escapeHtml(filtros.ordemBancaria.join(', '))}`);
  }
  if (filtros.portaria?.length) {
    parts.push(`<strong>Portaria:</strong> ${escapeHtml(filtros.portaria.join(', '))}`);
  }
  if (filtros.processo?.length) {
    parts.push(`<strong>Processo:</strong> ${escapeHtml(filtros.processo.join(', '))}`);
  }
  if (filtros.proposta?.length) {
    parts.push(`<strong>Proposta:</strong> ${escapeHtml(filtros.proposta.join(', '))}`);
  }
  if (filtros.dataObDe || filtros.dataObAte) {
    parts.push(
      `<strong>Data OB:</strong> ${escapeHtml(formatDataBr(filtros.dataObDe))} a ${escapeHtml(formatDataBr(filtros.dataObAte))}`
    );
  }
  if (filtros.busca) {
    parts.push(`<strong>Busca:</strong> "${escapeHtml(filtros.busca)}"`);
  }

  return parts.join(' &nbsp;·&nbsp; ');
}

function choosePdfUnit(maxCentavos) {
  if (maxCentavos >= 100_000_000) {
    return { divisor: 100_000_000, label: 'R$ milhões', shortLabel: 'R$ mi' };
  }
  if (maxCentavos >= 100_000) {
    return { divisor: 100_000, label: 'R$ mil', shortLabel: 'R$ mil' };
  }
  return { divisor: 100, label: 'R$', shortLabel: 'R$' };
}

function formatPdfCompactNum(centavos, divisor, { signed = false, decimals = 1 } = {}) {
  const v = centavos / divisor;
  const absStr = Math.abs(v).toLocaleString('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  if (!signed) return v < 0 ? `-${absStr}` : absStr;
  if (v > 0) return `+${absStr}`;
  if (v < 0) return `-${absStr}`;
  return absStr;
}

function buildMiniMonthlySvg(serieMensal, { stacked = false } = {}) {
  if (!serieMensal || serieMensal.length === 0) {
    return `<div style="font-size:9px; color:#525A4C; padding:12px 0;">Sem série mensal disponível para este recorte.</div>`;
  }

  const slice = serieMensal.slice(-12);
  const rawMax = Math.max(100, ...slice.map((s) => intCentavos(s.totalCentavos ?? s.liquidoCentavos)));
  const maxVal = rawMax * 1.18;
  const soma = slice.reduce((acc, s) => acc + intCentavos(s.totalCentavos ?? s.liquidoCentavos), 0);
  const media = Math.round(soma / slice.length);
  const unit = choosePdfUnit(rawMax);

  const svgW = stacked ? 680 : 420;
  const svgH = stacked ? 168 : 134;
  const padL = stacked ? 44 : 18;
  const padR = stacked ? 20 : 18;
  const padT = stacked ? 28 : 22;
  const padB = 24;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const slotW = plotW / slice.length;
  const barW = Math.max(12, Math.min(stacked ? 32 : 22, slotW * 0.6));
  const decimals = stacked ? 1 : rawMax >= 10_000_000_000 ? 0 : 1;

  let peakVal = -1;
  let peakIdx = -1;
  slice.forEach((s, i) => {
    const v = intCentavos(s.totalCentavos ?? s.liquidoCentavos);
    if (v > peakVal) {
      peakVal = v;
      peakIdx = i;
    }
  });

  const meanY = padT + plotH - (media / maxVal) * plotH;

  const gridLines = [0.33, 0.66, 1]
    .map((ratio) => {
      const gy = padT + plotH - ratio * plotH;
      const tickLabel = formatPdfCompactNum(Math.round(maxVal * ratio), unit.divisor, { decimals: 0 });
      return `
        <line x1="${padL}" y1="${gy.toFixed(1)}" x2="${svgW - padR}" y2="${gy.toFixed(1)}" stroke="#E6DFCB" stroke-width="0.9" stroke-dasharray="3 3"></line>
        ${stacked ? `<text x="${padL - 6}" y="${(gy + 3).toFixed(1)}" text-anchor="end" font-family="Liberation Mono, monospace" font-size="8" font-weight="600" fill="#525A4C">${escapeHtml(tickLabel)}</text>` : ''}
      `;
    })
    .join('');

  const bars = slice
    .map((s, idx) => {
      const cx = padL + idx * slotW + slotW / 2;
      const x = cx - barW / 2;
      const total = intCentavos(s.totalCentavos ?? s.liquidoCentavos);
      const labelMes =
        s.mes >= 1 && s.mes <= 12 ? MESES_CURTOS[s.mes - 1] : formatCompetenciaCurta(s.competencia);
      const valTxt = formatPdfCompactNum(total, unit.divisor, { decimals });

      if (stacked) {
        const faf = intCentavos(s.fafCentavos);
        const out = intCentavos(s.outrosCentavos);
        const fafH = faf > 0 ? Math.max(2, (faf / maxVal) * plotH) : 0;
        const outH = out > 0 ? Math.max(2, (out / maxVal) * plotH) : 0;
        const fafY = padT + plotH - fafH;
        const outY = fafY - outH;
        const topY = Math.min(fafY, outY);
        let labelY = Math.max(padT + 4, topY - 4);
        if (Math.abs(labelY - meanY) < 8) {
          labelY = labelY <= meanY ? Math.max(padT + 4, meanY - 8) : Math.min(topY - 3, meanY + 10);
        }
        return `
          ${fafH > 0 ? `<rect x="${x.toFixed(1)}" y="${fafY.toFixed(1)}" width="${barW.toFixed(1)}" height="${fafH.toFixed(1)}" fill="${idx === peakIdx ? '#142B5B' : '#1D70B8'}" stroke="#22281E" stroke-width="1.1" rx="1.5"></rect>` : ''}
          ${outH > 0 ? `<rect x="${x.toFixed(1)}" y="${outY.toFixed(1)}" width="${barW.toFixed(1)}" height="${outH.toFixed(1)}" fill="#DEB03C" stroke="#22281E" stroke-width="1.1" rx="1.5"></rect>` : ''}
          <text x="${cx.toFixed(1)}" y="${labelY.toFixed(1)}" text-anchor="middle" font-family="Liberation Mono, monospace" font-size="8.5" font-weight="700" fill="#22281E" style="paint-order:stroke; stroke:#FFFFFF; stroke-width:3px;">${escapeHtml(valTxt)}</text>
          <text x="${cx.toFixed(1)}" y="${svgH - 6}" text-anchor="middle" font-family="Liberation Mono, monospace" font-size="8.5" font-weight="700" fill="#525A4C">${escapeHtml(labelMes)}</text>
        `;
      }

      const h = total > 0 ? Math.max(3, (total / maxVal) * plotH) : 1.5;
      const y = padT + plotH - h;
      const isLast = idx === slice.length - 1;
      const fill = idx === peakIdx ? '#142B5B' : isLast ? '#DEB03C' : '#94C1E8';
      return `
        <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" fill="${fill}" stroke="#22281E" stroke-width="1.1" rx="2"></rect>
        <text x="${cx.toFixed(1)}" y="${Math.max(12, y - 4).toFixed(1)}" text-anchor="middle" font-family="Liberation Mono, monospace" font-size="8.5" font-weight="700" fill="#22281E" style="paint-order:stroke; stroke:#FFFFFF; stroke-width:2.5px;">${escapeHtml(valTxt)}</text>
        <text x="${cx.toFixed(1)}" y="${svgH - 6}" text-anchor="middle" font-family="Liberation Mono, monospace" font-size="8" font-weight="700" fill="#525A4C">${escapeHtml(labelMes)}</text>
      `;
    })
    .join('');

  const meanOverlay = stacked
    ? `
      <line x1="${padL}" y1="${meanY.toFixed(1)}" x2="${svgW - padR}" y2="${meanY.toFixed(1)}" stroke="#C82333" stroke-width="1.5" stroke-dasharray="4 3"></line>
      <rect x="${padL + 4}" y="4" width="142" height="16" rx="3" fill="#FDE6A8" stroke="#22281E" stroke-width="1"></rect>
      <text x="${padL + 75}" y="15" text-anchor="middle" font-family="Liberation Mono, monospace" font-size="8.5" font-weight="700" fill="#22281E">Média: ${escapeHtml(formatCurrencyCompact(media))}</text>
    `
    : '';

  return `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px; font-size:8px; color:#525A4C; font-family:Liberation Mono, monospace;">
      <span>${stacked ? 'Azul: Fundo a Fundo · Dourado: Outros · Tracejado: Média' : 'Azul escuro: pico · Dourado: mês mais recente'}</span>
      <strong>Valores em ${escapeHtml(unit.label)}</strong>
    </div>
    <svg viewBox="0 0 ${svgW} ${svgH}" style="width:100%; height:auto; display:block;">
      ${gridLines}
      <line x1="${padL}" y1="${padT + plotH}" x2="${svgW - padR}" y2="${padT + plotH}" stroke="#22281E" stroke-width="1.3"></line>
      ${bars}
      ${meanOverlay}
    </svg>
  `;
}

function buildMiniDivergentSvg(itens) {
  if (!itens || itens.length === 0) {
    return `<div style="font-size:9px; color:#525A4C; padding:10px 0;">Sem série mensal comparável entre os dois lados.</div>`;
  }
  const slice = itens.slice(0, 12);
  const maxAbs = Math.max(100, ...slice.map((i) => Math.abs(i.diferencaCentavos)));
  const unit = choosePdfUnit(maxAbs);

  const svgW = 680;
  const svgH = 152;
  const padL = 26;
  const padR = 26;
  const padT = 22;
  const padB = 30;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const zeroY = padT + plotH / 2;
  const halfH = plotH / 2 - 16;
  const slotW = plotW / slice.length;
  const barW = Math.max(14, Math.min(28, slotW * 0.56));

  const bars = slice
    .map((it, idx) => {
      const cx = padL + idx * slotW + slotW / 2;
      const x = cx - barW / 2;
      const isPos = it.diferencaCentavos >= 0;
      const h = it.diferencaCentavos === 0 ? 1.5 : Math.max(4, (Math.abs(it.diferencaCentavos) / maxAbs) * halfH);
      const y = isPos ? zeroY - h : zeroY;
      const fill = isPos ? '#3B8744' : '#C82333';
      const txtColor = isPos ? '#1E5625' : '#9B1C26';
      const valTxt = formatPdfCompactNum(it.diferencaCentavos, unit.divisor, { signed: true, decimals: 1 });
      const valY = isPos ? Math.max(13, y - 4) : Math.min(svgH - padB + 10, y + h + 11);

      return `
        <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" fill="${fill}" stroke="#22281E" stroke-width="1.1" rx="1.5"></rect>
        <text x="${cx.toFixed(1)}" y="${valY.toFixed(1)}" text-anchor="middle" font-family="Liberation Mono, monospace" font-size="8.2" font-weight="700" fill="${txtColor}" style="paint-order:stroke; stroke:#FFFFFF; stroke-width:2.5px;">${escapeHtml(valTxt)}</text>
        <text x="${cx.toFixed(1)}" y="${svgH - 7}" text-anchor="middle" font-family="Liberation Mono, monospace" font-size="8.5" font-weight="700" fill="#525A4C">${escapeHtml(it.label)}</text>
      `;
    })
    .join('');

  return `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px; font-size:8px; color:#525A4C; font-family:Liberation Mono, monospace;">
      <span>Verde acima de 0 = alta (B &gt; A) · Vermelho abaixo de 0 = queda (B &lt; A)</span>
      <strong>Diferença em ${escapeHtml(unit.label)}</strong>
    </div>
    <svg viewBox="0 0 ${svgW} ${svgH}" style="width:100%; height:auto; display:block; background:linear-gradient(to bottom, #F1F9F2 0% 50%, #FDF2F2 50% 100%); border:1px solid #22281E; border-radius:4px;">
      <line x1="${padL}" y1="${zeroY.toFixed(1)}" x2="${svgW - padR}" y2="${zeroY.toFixed(1)}" stroke="#22281E" stroke-width="1.5"></line>
      ${bars}
    </svg>
  `;
}

function groupResumoByMonth(resumo = []) {
  const map = new Map();
  for (const r of resumo) {
    const key = `${r.ano}-${String(r.mes).padStart(2, '0')}`;
    if (!map.has(key)) {
      map.set(key, {
        competencia: key,
        ano: r.ano,
        mes: r.mes,
        liquidoCentavos: 0,
        fafCentavos: 0,
        outrosCentavos: 0,
        quantidade: 0,
      });
    }
    const item = map.get(key);
    const liq = intCentavos(r.liquidoCentavos);
    item.liquidoCentavos += liq;
    item.quantidade += intCentavos(r.quantidade);
    if (Number(r.tipoConsulta) === 2) item.fafCentavos += liq;
    else item.outrosCentavos += liq;
  }
  return [...map.values()].sort((a, b) => a.competencia.localeCompare(b.competencia));
}

function groupResumoByBloco(resumo = []) {
  const map = new Map();
  for (const r of resumo) {
    const nome = safeText(r.bloco, SEM_BLOCO_LABEL);
    if (!map.has(nome)) {
      map.set(nome, { bloco: nome, liquidoCentavos: 0, quantidade: 0 });
    }
    const entry = map.get(nome);
    entry.liquidoCentavos += intCentavos(r.liquidoCentavos);
    entry.quantidade += intCentavos(r.quantidade);
  }
  return [...map.values()].sort((a, b) => b.liquidoCentavos - a.liquidoCentavos);
}

/* ============================================================================
 * Geradores dos 5 Modelos Oficiais A4 (Relatórios de PDFs · V3)
 * ============================================================================ */

async function generatePdfResumido(context, signal) {
  const filtros = context.filtros || getFiltrosParaApi(getState().filtrosGlobais);
  const [totais, resumo, municipios, cobertura] = await Promise.all([
    getTotais(filtros, { signal }),
    getResumo(filtros, { signal }),
    getResumoMunicipios(filtros, { signal }),
    getCoberturaRecorte(filtros, { signal }),
  ]);

  const emitidoEm = nowFormatted();
  const meta = MODEL_META.resumido;
  const periodoTxt = formatPeriodoPorExtenso(filtros.de, filtros.ate);
  const modTxt = formatModalidade(filtros.tipoConsulta);

  const liqTotal = intCentavos(totais?.liquidoCentavos);
  const brutoTotal = totais?.brutoCentavos !== null && totais?.brutoCentavos !== undefined ? intCentavos(totais.brutoCentavos) : null;
  const descTotal = totais?.descontoCentavos !== null && totais?.descontoCentavos !== undefined ? intCentavos(totais.descontoCentavos) : null;
  const qtdTotal = intCentavos(totais?.quantidade);
  const pctPreservacao = brutoTotal && brutoTotal > 0 ? (liqTotal / brutoTotal) * 100 : null;
  const pctDesconto = brutoTotal && brutoTotal > 0 && descTotal !== null ? (descTotal / brutoTotal) * 100 : null;

  const top7 = (municipios || []).slice(0, 7);
  const top7Rows = top7
    .map((m, idx) => {
      const isState = String(m.codigoMunicipio).toUpperCase() === CODIGO_FUNDO_ESTADUAL;
      const pct = liqTotal > 0 ? (intCentavos(m.liquidoCentavos) / liqTotal) * 100 : 0;
      return `
        <tr class="${isState ? 'pdf-row--state' : ''}">
          <td class="tabular-nums">#${String(idx + 1).padStart(2, '0')}</td>
          <td>${escapeHtml(m.municipio)}${isState ? ' <em>(Separado de Maceió)</em>' : ''}</td>
          <td class="tabular-nums">${escapeHtml(m.codigoMunicipio)}</td>
          <td class="text-right tabular-nums">${escapeHtml(formatInteger(m.quantidade))}</td>
          <td class="text-right tabular-nums"><strong>${escapeHtml(formatCurrencyFromCentavos(m.liquidoCentavos))}</strong></td>
          <td class="text-right tabular-nums">${escapeHtml(formatPercent(pct))}</td>
        </tr>
      `;
    })
    .join('');

  const serieMensal = groupResumoByMonth(resumo);
  const blocos = groupResumoByBloco(resumo);
  const blocosPrincipais = blocos.filter((b) => b.bloco !== SEM_BLOCO_LABEL);
  const semBlocoPdf = blocos.find((b) => b.bloco === SEM_BLOCO_LABEL) || null;
  const maxBlocoVal = Math.max(1, ...blocosPrincipais.map((b) => b.liquidoCentavos));

  const blocosRows = blocosPrincipais
    .slice(0, 5)
    .map((b) => {
      const pct = liqTotal > 0 ? (b.liquidoCentavos / liqTotal) * 100 : 0;
      const barPct = Math.max(3, Math.min(100, (b.liquidoCentavos / maxBlocoVal) * 100));
      return `
        <div style="margin-bottom:7px;">
          <div style="display:flex; justify-content:space-between; gap:8px; font-size:8.5px; margin-bottom:2.5px;">
            <span style="font-weight:700; color:#22281E;">${escapeHtml(b.bloco)}</span>
            <span class="tabular-nums" style="white-space:nowrap;"><strong>${escapeHtml(formatCurrencyCompact(b.liquidoCentavos))}</strong> · ${escapeHtml(formatPercent(pct))} (${escapeHtml(formatInteger(b.quantidade))} lanç.)</span>
          </div>
          <div style="height:7px; background:#EEE7D6; border:1px solid #22281E; border-radius:3px; overflow:hidden;">
            <div style="width:${barPct.toFixed(1)}%; height:100%; background:#1D70B8;"></div>
          </div>
        </div>
      `;
    })
    .join('');

  const semBlocoHtml = semBlocoPdf
    ? `<div style="margin-top:6px; background:#F9EFC7; padding:6px 8px; border:1.2px solid #22281E; border-radius:4px; font-size:8.5px;">
        <div style="font-weight:800; color:#22281E; margin-bottom:2px;">CÓD. 0 · ${escapeHtml(SEM_BLOCO_LABEL)}</div>
        <div class="tabular-nums">${escapeHtml(formatInteger(semBlocoPdf.quantidade))} lançamentos · <strong>${escapeHtml(formatCurrencyFromCentavos(semBlocoPdf.liquidoCentavos))}</strong> (${escapeHtml(formatPercent(liqTotal > 0 ? (semBlocoPdf.liquidoCentavos / liqTotal) * 100 : 0))})</div>
      </div>`
    : '';

  const lider = top7[0];
  const fundoState = (municipios || []).find((m) => String(m.codigoMunicipio).toUpperCase() === CODIGO_FUNDO_ESTADUAL);
  const picoMes = [...serieMensal].sort((a, b) => b.liquidoCentavos - a.liquidoCentavos)[0];

  const html = `
    <article class="pdf-sheet">
      ${buildPdfHeader({
        kicker: meta.kicker,
        title: meta.title,
        subtitle: `${periodoTxt} · ${modTxt}`,
        emitidoEm,
      })}
      <div class="pdf-body">
        <div class="pdf-filters-box pdf-block">
          <div class="pdf-filters-box__title">Filtros ativos do recorte</div>
          <div>${summarizeActiveFilters(filtros)}</div>
          ${buildCoverageLine(cobertura)}
        </div>

        <div class="pdf-kpi-row pdf-block">
          <div class="pdf-kpi-box pdf-kpi-box--hero">
            <div class="pdf-kpi-box__label">Total Líquido</div>
            <div class="pdf-kpi-box__value">${escapeHtml(formatCurrencyFromCentavos(liqTotal))}</div>
            <div class="pdf-kpi-box__meta">${escapeHtml(periodoTxt)}</div>
          </div>
          <div class="pdf-kpi-box">
            <div class="pdf-kpi-box__label">Valor Bruto</div>
            <div class="pdf-kpi-box__value">${escapeHtml(formatCurrencyFromCentavos(brutoTotal))}</div>
            <div class="pdf-kpi-box__meta">${pctPreservacao !== null ? `Preservação líquida: ${escapeHtml(formatPercent(pctPreservacao))}` : 'Total bruto informado'}</div>
          </div>
          <div class="pdf-kpi-box">
            <div class="pdf-kpi-box__label">Descontos Retidos</div>
            <div class="pdf-kpi-box__value">${escapeHtml(formatCurrencyFromCentavos(descTotal))}</div>
            <div class="pdf-kpi-box__meta">${pctDesconto !== null ? `${escapeHtml(formatPercent(pctDesconto))} do valor bruto` : '—'}</div>
          </div>
          <div class="pdf-kpi-box">
            <div class="pdf-kpi-box__label">Lançamentos</div>
            <div class="pdf-kpi-box__value">${escapeHtml(formatInteger(qtdTotal))}</div>
            <div class="pdf-kpi-box__meta">${escapeHtml(formatInteger((municipios || []).length))} destino(s)</div>
          </div>
        </div>

        <section class="pdf-section pdf-block">
          <div class="pdf-section__head">
            <div class="pdf-section__title">01 · Principais Destinos em Alagoas (Top 7)</div>
            <div style="font-size:8px; font-weight:700; color:#E5BE57;">AL ≠ Maceió (2704302)</div>
          </div>
          <div class="pdf-section__body">
            <div class="pdf-note-box">
              <strong>Separação territorial:</strong> O Fundo Estadual de Saúde (AL) é contabilizado de forma independente e nunca somado ao município de Maceió (2704302).
            </div>
            <table class="pdf-table">
              <thead>
                <tr>
                  <th>Pos.</th>
                  <th>Destino</th>
                  <th>Código</th>
                  <th class="text-right">Lanç.</th>
                  <th class="text-right">Valor Líquido</th>
                  <th class="text-right">% Total</th>
                </tr>
              </thead>
              <tbody>
                ${top7Rows || '<tr><td colspan="6">Nenhum destino encontrado neste recorte.</td></tr>'}
              </tbody>
            </table>
          </div>
        </section>

        <div class="pdf-two-col pdf-block">
          <section class="pdf-section">
            <div class="pdf-section__head pdf-section__head--tint">
              <div class="pdf-section__title">02 · Evolução Mensal</div>
            </div>
            <div class="pdf-section__body">
              ${buildMiniMonthlySvg(serieMensal)}
            </div>
          </section>

          <section class="pdf-section">
            <div class="pdf-section__head pdf-section__head--tint">
              <div class="pdf-section__title">03 · Blocos de Financiamento</div>
            </div>
            <div class="pdf-section__body">
              ${blocosRows || '<div style="font-size:9px; color:#525A4C;">Sem blocos registrados.</div>'}
              ${semBlocoHtml}
            </div>
          </section>
        </div>

        <div class="pdf-summary-box pdf-block">
          <div class="pdf-filters-box__title">04 · Síntese Executiva do Recorte</div>
          <ul class="pdf-bullet-list">
            <li>Foram consolidados <strong>${escapeHtml(formatInteger(qtdTotal))} lançamentos</strong> totalizando <strong>${escapeHtml(formatCurrencyFromCentavos(liqTotal))}</strong> líquidos em ${escapeHtml(periodoTxt)} (${escapeHtml(modTxt)}).</li>
            ${lider ? `<li>O maior destino no recorte foi <strong>${escapeHtml(lider.municipio)}</strong> com <strong>${escapeHtml(formatCurrencyFromCentavos(lider.liquidoCentavos))}</strong>${fundoState && lider.codigoMunicipio !== 'AL' ? `, enquanto o Fundo Estadual (AL) somou ${escapeHtml(formatCurrencyFromCentavos(fundoState.liquidoCentavos))}` : ''}.</li>` : ''}
            ${picoMes ? `<li>O maior volume mensal ocorreu em <strong>${escapeHtml(formatCompetenciaPorExtenso(picoMes.competencia))}</strong> (${escapeHtml(formatCurrencyFromCentavos(picoMes.liquidoCentavos))}).</li>` : ''}
          </ul>
          <div class="pdf-source-caption">Fonte: FNS — Consulta Detalhada · Gerado em ${escapeHtml(emitidoEm)}</div>
        </div>
      </div>
      ${buildPdfFooter({ emitidoEm, footerTag: meta.footerTag })}
    </article>
  `;

  return { html, subtitle: `${periodoTxt} · ${modTxt}` };
}

async function generatePdfDetalhado(context, signal, onProgress) {
  const st = getState();
  const filtros = context.filtros || getFiltrosParaApi(st.filtrosGlobais);
  const ordenarPor = context.ordenarPor || st.lancamentos.ordenarPor || 'periodo';
  const direcao = context.direcao || st.lancamentos.direcao || 'desc';
  const maxRows = Math.max(100, Number(context.maxRows) || PDF_DETAILED_MAX_ROWS);

  // Leitura silenciosa de cobertura ANTES das páginas (detecção de atualização simultânea)
  const [coberturaAntes, totais] = await Promise.all([
    getCoberturaRecorte(filtros, { signal }),
    getTotais(filtros, { signal }),
  ]);

  const totalEsperado = intCentavos(totais?.quantidade);
  const alvoLinhas = Math.min(totalEsperado, maxRows);
  const itens = [];
  let deslocamento = 0;

  while (itens.length < alvoLinhas) {
    const limite = Math.min(PDF_PAGE_SIZE, alvoLinhas - itens.length);
    onProgress?.(`Carregando lançamentos (${formatInteger(itens.length)} de ${formatInteger(alvoLinhas)})...`);
    const page = await getRepasses(
      { ...filtros, ordenarPor, direcao, limite, deslocamento },
      { signal }
    );
    const batch = page?.itens || [];
    if (batch.length === 0) break;
    itens.push(...batch);
    deslocamento += batch.length;
    if (batch.length < limite) break;
  }

  // Leitura silenciosa de cobertura DEPOIS das páginas
  const coberturaDepois = await getCoberturaRecorte(filtros, { signal });
  const baseMudouDuranteGeracao =
    coverageSignature(coberturaAntes) !== coverageSignature(coberturaDepois);

  const emitidoEm = nowFormatted();
  const meta = MODEL_META.detalhado;
  const periodoTxt = formatPeriodoPorExtenso(filtros.de, filtros.ate);
  const modTxt = formatModalidade(filtros.tipoConsulta);
  const truncado = totalEsperado > itens.length;

  let somaLiquidoListado = 0;
  const rowsHtml = itens
    .map((row) => {
      const rep = row.repasse || {};
      const det = rep.detalhes || {};
      const isState = String(rep.codigoMunicipio).toUpperCase() === CODIGO_FUNDO_ESTADUAL;
      const liq = intCentavos(rep.liquidoCentavos);
      somaLiquidoListado += liq;

      const ob = safeText(det.numeroOrdemBancaria);
      const dataOb = formatDataBr(det.dataOrdemBancaria);
      const entidade = safeText(det.entidade, rep.municipio);
      const doc = formatDocumento(det.cnpjOuCpfEntidade);
      const bloco = safeText(rep.bloco, SEM_BLOCO_LABEL);
      const acao = safeText(det.acao, '');
      const bancoInfo = [det.banco, det.agencia, det.conta].filter(Boolean).join(' · ') || EMPTY_DISPLAY;

      return `
        <tr class="${isState ? 'pdf-row--state' : ''}">
          <td class="tabular-nums">
            <strong>OB ${escapeHtml(ob)}</strong><br />
            <span style="color:#525A4C; font-size:8.5px;">${escapeHtml(dataOb)} · #${escapeHtml(String(row.id))}</span>
          </td>
          <td>
            <strong>${escapeHtml(rep.municipio)}</strong> (${escapeHtml(rep.codigoMunicipio)})<br />
            <span style="font-size:8.5px;">${escapeHtml(entidade)}</span><br />
            <span style="color:#525A4C; font-size:8px;">${escapeHtml(doc)}</span>
          </td>
          <td>
            <strong>${escapeHtml(formatModalidade(row.tipoConsulta))}</strong><br />
            <span style="font-size:8.5px;">${escapeHtml(bloco)}</span>
            ${acao ? `<br /><span style="color:#525A4C; font-size:8px;">${escapeHtml(acao.slice(0, 75))}${acao.length > 75 ? '…' : ''}</span>` : ''}
          </td>
          <td class="tabular-nums" style="font-size:8.5px;">${escapeHtml(bancoInfo)}</td>
          <td class="text-right tabular-nums">
            <strong>${escapeHtml(formatCurrencyFromCentavos(liq))}</strong><br />
            <span style="color:#525A4C; font-size:8px;">Desc: ${escapeHtml(formatCurrencyFromCentavos(rep.descontoCentavos))}</span>
          </td>
        </tr>
      `;
    })
    .join('');

  const avisoMudancaHumana = baseMudouDuranteGeracao
    ? `<div class="pdf-filters-box__coverage pdf-filters-box__coverage--gold">
        Os dados locais foram atualizados enquanto este relatório era preparado. Feche e abra novamente para gerar com os números mais recentes.
      </div>`
    : '';

  const avisoTruncamento = truncado
    ? `<div class="pdf-note-box">
        Este recorte possui <strong>${escapeHtml(formatInteger(totalEsperado))} lançamentos</strong>. Para manter a impressão ágil, estão listados os <strong>${escapeHtml(formatInteger(itens.length))} primeiros registros</strong> conforme a ordenação atual. Para o arquivo integral, utilize <strong>Exportar CSV</strong>.
      </div>`
    : '';

  const html = `
    <article class="pdf-sheet">
      ${buildPdfHeader({
        kicker: meta.kicker,
        title: meta.title,
        subtitle: `${periodoTxt} · ${modTxt} · ${formatInteger(totalEsperado)} lançamento(s)`,
        emitidoEm,
        pageLabel: 'Multi-página',
      })}
      <div class="pdf-body">
        <div class="pdf-filters-box pdf-block">
          <div class="pdf-filters-box__title">Filtros aplicados no relatório analítico</div>
          <div>${summarizeActiveFilters(filtros)}</div>
          ${buildCoverageLine(coberturaDepois)}
          ${avisoMudancaHumana}
        </div>

        ${avisoTruncamento}

        <table class="pdf-table">
          <thead>
            <tr>
              <th>OB / Data</th>
              <th>Destino · Beneficiário / Doc.</th>
              <th>Modalidade · Bloco · Ação</th>
              <th>Banco · Ag. · Conta</th>
              <th class="text-right">Valor Líquido</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml || '<tr><td colspan="5">Nenhum lançamento encontrado para os filtros aplicados.</td></tr>'}
          </tbody>
        </table>

        <div class="pdf-totals-box pdf-block">
          ${truncado ? `
            <div class="pdf-totals-row">
              <span>Subtotal dos ${escapeHtml(formatInteger(itens.length))} lançamentos listados acima</span>
              <strong class="tabular-nums">${escapeHtml(formatCurrencyFromCentavos(somaLiquidoListado))}</strong>
            </div>
          ` : ''}
          <div class="pdf-totals-row">
            <span>Valor Bruto do recorte (${escapeHtml(formatInteger(totalEsperado))} lançamentos)</span>
            <strong class="tabular-nums">${escapeHtml(formatCurrencyFromCentavos(totais?.brutoCentavos))}</strong>
          </div>
          <div class="pdf-totals-row">
            <span>Descontos retidos no recorte</span>
            <strong class="tabular-nums">${escapeHtml(formatCurrencyFromCentavos(totais?.descontoCentavos))}</strong>
          </div>
          <div class="pdf-totals-row pdf-totals-row--grand">
            <span>TOTAL LÍQUIDO GERAL DO RECORTE</span>
            <span class="tabular-nums">${escapeHtml(formatCurrencyFromCentavos(totais?.liquidoCentavos))}</span>
          </div>
        </div>
      </div>
      ${buildPdfFooter({ emitidoEm, footerTag: meta.footerTag, pageLabel: 'Multi-página' })}
    </article>
  `;

  return { html, subtitle: `${periodoTxt} · ${formatInteger(itens.length)} registros` };
}

async function generatePdfComparativo(context, signal) {
  const st = getState();
  const compState = context.comparativo || st.comparativo;
  const params = context.params || getParamsComparacaoParaApi(compState);
  const data = context.data || (await getComparacao(params, { signal }));

  const emitidoEm = nowFormatted();
  const meta = MODEL_META.comparativo;

  const isMunicipios = compState.modo === 'municipios';
  const labelA =
    context.labelA ||
    (isMunicipios
      ? describeMunicipio(compState.municipioA)
      : formatPeriodoPorExtenso(compState.deA, compState.ateA));
  const labelB =
    context.labelB ||
    (isMunicipios
      ? describeMunicipio(compState.municipioB)
      : formatPeriodoPorExtenso(compState.deB, compState.ateB));

  const totA = data?.ladoA?.totais || {};
  const totB = data?.ladoB?.totais || {};
  const diff = data?.diferenca || {};

  const liqA = intCentavos(totA.liquidoCentavos);
  const liqB = intCentavos(totB.liquidoCentavos);
  const diffLiq = intCentavos(diff.liquidoCentavos);
  const isNeg = diffLiq < 0;
  const varPct = diff.variacaoPercentualLiquido;

  const ticketA = totA.quantidade > 0 ? Math.round(liqA / totA.quantidade) : null;
  const ticketB = totB.quantidade > 0 ? Math.round(liqB / totB.quantidade) : null;

  // Série divergente mensal (B - A por mês)
  const mesesA = groupResumoByMonth(data?.ladoA?.resumo || []);
  const mesesB = groupResumoByMonth(data?.ladoB?.resumo || []);
  const mapA = new Map(mesesA.map((m) => [isMunicipios ? m.competencia : String(m.mes), m]));
  const mapB = new Map(mesesB.map((m) => [isMunicipios ? m.competencia : String(m.mes), m]));
  const keys = [...new Set([...mapA.keys(), ...mapB.keys()])].sort((a, b) =>
    isMunicipios ? a.localeCompare(b) : Number(a) - Number(b)
  );

  const divergentSerie = keys.map((k) => {
    const valA = intCentavos(mapA.get(k)?.liquidoCentavos);
    const valB = intCentavos(mapB.get(k)?.liquidoCentavos);
    const lbl = isMunicipios ? formatCompetenciaCurta(k) : MESES_CURTOS[Number(k) - 1] || k;
    return { label: lbl, diferencaCentavos: valB - valA };
  });

  // Tabela comparativa por bloco + indicadores
  const blocosA = new Map(groupResumoByBloco(data?.ladoA?.resumo || []).map((b) => [b.bloco, b.liquidoCentavos]));
  const blocosB = new Map(groupResumoByBloco(data?.ladoB?.resumo || []).map((b) => [b.bloco, b.liquidoCentavos]));
  const todosBlocos = [...new Set([...blocosA.keys(), ...blocosB.keys()])];

  const rowsBlocos = todosBlocos.slice(0, 8).map((bloco) => {
    const a = intCentavos(blocosA.get(bloco));
    const b = intCentavos(blocosB.get(bloco));
    const d = b - a;
    const p = a > 0 ? (d / a) * 100 : null;
    return { label: bloco, a, b, d, p };
  });

  const tableRowsHtml = rowsBlocos
    .map((r) => `
      <tr>
        <td>${escapeHtml(r.label)}</td>
        <td class="text-right tabular-nums">${escapeHtml(formatCurrencyFromCentavos(r.a))}</td>
        <td class="text-right tabular-nums">${escapeHtml(formatCurrencyFromCentavos(r.b))}</td>
        <td class="text-right tabular-nums" style="color:${r.d < 0 ? '#9B1C26' : '#1E5625'}; font-weight:700;">
          ${escapeHtml(formatCurrencyFromCentavos(r.d, { signed: true }))}
        </td>
        <td class="text-right tabular-nums" style="color:${r.d < 0 ? '#9B1C26' : '#1E5625'}; font-weight:700;">
          ${escapeHtml(formatPercent(r.p, { signed: true }))}
        </td>
      </tr>
    `)
    .join('');

  const faltantesA = data?.ladoA?.cobertura?.faltantes || [];
  const faltantesB = data?.ladoB?.cobertura?.faltantes || [];
  const alertaLacunas =
    faltantesA.length > 0 || faltantesB.length > 0
      ? `<div class="pdf-filters-box__coverage pdf-filters-box__coverage--warn">
          Atenção: há competências ausentes no recorte comparado (Lado A: ${faltantesA.length} · Lado B: ${faltantesB.length}).
        </div>`
      : '';

  const html = `
    <article class="pdf-sheet">
      ${buildPdfHeader({
        kicker: meta.kicker,
        title: meta.title,
        subtitle: `${labelA} × ${labelB}`,
        emitidoEm,
      })}
      <div class="pdf-body">
        ${alertaLacunas ? `<div class="pdf-block">${alertaLacunas}</div>` : ''}

        <div class="pdf-compare-top pdf-block">
          <div class="pdf-compare-card pdf-compare-card--a">
            <div class="pdf-kpi-box__label">Lado A</div>
            <div style="font-weight:800; font-size:11px;">${escapeHtml(labelA)}</div>
            <div class="pdf-kpi-box__value" style="color:#1D70B8;">${escapeHtml(formatCurrencyFromCentavos(liqA))}</div>
            <div class="pdf-kpi-box__meta">${escapeHtml(formatInteger(totA.quantidade))} lanç. · Ticket: ${escapeHtml(formatCurrencyFromCentavos(ticketA))}</div>
          </div>

          <div class="pdf-compare-card ${isNeg ? 'pdf-compare-card--diff-neg' : 'pdf-compare-card--diff-pos'}">
            <div class="pdf-kpi-box__label">Diferença (B − A)</div>
            <div class="pdf-kpi-box__value">${escapeHtml(formatCurrencyFromCentavos(diffLiq, { signed: true }))}</div>
            <div style="font-family:Liberation Mono,monospace; font-weight:800; font-size:11px;">
              ${isNeg ? '▼' : '▲'} ${escapeHtml(formatPercent(varPct, { signed: true }))} · ${escapeHtml(formatInteger(diff.quantidade))} lanç.
            </div>
          </div>

          <div class="pdf-compare-card pdf-compare-card--b">
            <div class="pdf-kpi-box__label">Lado B</div>
            <div style="font-weight:800; font-size:11px;">${escapeHtml(labelB)}</div>
            <div class="pdf-kpi-box__value">${escapeHtml(formatCurrencyFromCentavos(liqB))}</div>
            <div class="pdf-kpi-box__meta">${escapeHtml(formatInteger(totB.quantidade))} lanç. · Ticket: ${escapeHtml(formatCurrencyFromCentavos(ticketB))}</div>
          </div>
        </div>

        <section class="pdf-section pdf-block">
          <div class="pdf-section__head">
            <div class="pdf-section__title">01 · Diferença Mensal (Pra cima = alta · Pra baixo = queda)</div>
          </div>
          <div class="pdf-section__body">
            ${buildMiniDivergentSvg(divergentSerie)}
          </div>
        </section>

        <section class="pdf-section pdf-block">
          <div class="pdf-section__head pdf-section__head--tint">
            <div class="pdf-section__title">02 · Comparação por Bloco de Financiamento</div>
          </div>
          <div class="pdf-section__body">
            <table class="pdf-table">
              <thead>
                <tr>
                  <th>Bloco / Categoria</th>
                  <th class="text-right">Lado A</th>
                  <th class="text-right">Lado B</th>
                  <th class="text-right">Diferença (B − A)</th>
                  <th class="text-right">Variação</th>
                </tr>
              </thead>
              <tbody>
                ${tableRowsHtml || '<tr><td colspan="5">Sem blocos para comparação.</td></tr>'}
              </tbody>
            </table>
          </div>
        </section>

        <div class="pdf-summary-box pdf-block">
          <div class="pdf-filters-box__title">03 · Síntese Executiva do Comparativo</div>
          <ul class="pdf-bullet-list">
            <li><strong>Volume líquido:</strong> ${escapeHtml(labelB)} registrou <strong>${escapeHtml(formatCurrencyFromCentavos(diffLiq, { signed: true }))}</strong> (${escapeHtml(formatPercent(varPct, { signed: true }))}) em relação a ${escapeHtml(labelA)}.</li>
            <li><strong>Lançamentos e ticket médio:</strong> Lado A teve ${escapeHtml(formatInteger(totA.quantidade))} lançamentos (ticket ${escapeHtml(formatCurrencyFromCentavos(ticketA))}); Lado B teve ${escapeHtml(formatInteger(totB.quantidade))} lançamentos (ticket ${escapeHtml(formatCurrencyFromCentavos(ticketB))}).</li>
            <li><strong>Valores brutos e descontos:</strong> Bruto A ${escapeHtml(formatCurrencyFromCentavos(totA.brutoCentavos))} vs Bruto B ${escapeHtml(formatCurrencyFromCentavos(totB.brutoCentavos))}.</li>
          </ul>
          <div class="pdf-source-caption">Fonte: FNS — Consulta Detalhada · Gerado em ${escapeHtml(emitidoEm)}</div>
        </div>
      </div>
      ${buildPdfFooter({ emitidoEm, footerTag: meta.footerTag })}
    </article>
  `;

  return { html, subtitle: `${labelA} × ${labelB}` };
}

async function generatePdfMunicipio(context, signal) {
  const st = getState();
  let codigo = String(context.codigoMunicipio || st.municipioDashboard || MUNICIPIO_PADRAO_DASHBOARD).trim();
  // REGRA INVIOLÁVEL: PDF 04 é exclusivamente de 1 dos 102 municípios (nunca AL)
  if (!codigo || codigo.toUpperCase() === CODIGO_FUNDO_ESTADUAL) {
    codigo = MUNICIPIO_PADRAO_DASHBOARD;
  }

  const munInfo = getMunicipioAlagoas(codigo);
  const nomeMun = munInfo?.nome || context.nomeMunicipio || codigo;
  const meso = munInfo?.mesorregiao || 'Alagoas';

  const baseFiltros = context.filtros || getFiltrosParaApi(st.filtrosGlobais);
  const filtrosMun = { ...baseFiltros, municipio: codigo };
  const filtrosSemMun = { ...baseFiltros };
  delete filtrosSemMun.municipio;

  const [totais, resumo, todosMunicipios, cobertura, amostraRepasses] = await Promise.all([
    getTotais(filtrosMun, { signal }),
    getResumo(filtrosMun, { signal }),
    getResumoMunicipios(filtrosSemMun, { signal }),
    getCoberturaRecorte(filtrosMun, { signal }),
    getRepasses({ ...filtrosMun, limite: 500, deslocamento: 0, ordenarPor: 'liquido', direcao: 'desc' }, { signal }),
  ]);

  const emitidoEm = nowFormatted();
  const meta = MODEL_META.municipio;
  const periodoTxt = formatPeriodoPorExtenso(filtrosMun.de, filtrosMun.ate);

  // Ranking estritamente municipal (exclui AL da média e da posição 1..102)
  const apenasMunicipios = (todosMunicipios || []).filter(
    (m) => String(m.codigoMunicipio).toUpperCase() !== CODIGO_FUNDO_ESTADUAL
  );
  const totalMunicipalAl = apenasMunicipios.reduce((acc, m) => acc + intCentavos(m.liquidoCentavos), 0);
  const media102 = apenasMunicipios.length > 0 ? Math.round(totalMunicipalAl / 102) : 0;
  const posIdx = apenasMunicipios.findIndex((m) => String(m.codigoMunicipio) === codigo);
  const posicaoTxt = posIdx >= 0 ? `#${posIdx + 1} de 102` : '—';

  const liqMun = intCentavos(totais?.liquidoCentavos);
  const pctMunicipal = totalMunicipalAl > 0 ? (liqMun / totalMunicipalAl) * 100 : 0;
  const qtdMun = intCentavos(totais?.quantidade);
  const ticketMedio = qtdMun > 0 ? Math.round(liqMun / qtdMun) : null;

  const serieMensal = groupResumoByMonth(resumo);
  const fafTotal = serieMensal.reduce((acc, s) => acc + s.fafCentavos, 0);
  const outTotal = serieMensal.reduce((acc, s) => acc + s.outrosCentavos, 0);
  const blocos = groupResumoByBloco(resumo);

  // Top 5 ações agregadas dos lançamentos carregados
  const acoesMap = new Map();
  for (const row of amostraRepasses?.itens || []) {
    const det = row.repasse?.detalhes || {};
    const acaoNome = safeText(det.acao, 'Ação não detalhada');
    acoesMap.set(acaoNome, (acoesMap.get(acaoNome) || 0) + intCentavos(row.repasse?.liquidoCentavos));
  }
  const top5Acoes = [...acoesMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  const picoMes = [...serieMensal].sort((a, b) => b.liquidoCentavos - a.liquidoCentavos)[0];
  const menorMes = [...serieMensal].sort((a, b) => a.liquidoCentavos - b.liquidoCentavos)[0];

  const html = `
    <article class="pdf-sheet">
      ${buildPdfHeader({
        kicker: meta.kicker,
        title: `Raio-X Municipal — ${nomeMun} (${codigo})`,
        subtitle: `${periodoTxt} · ${meso} · Apenas esfera municipal`,
        emitidoEm,
      })}
      <div class="pdf-body">
        <div class="pdf-filters-box pdf-block">
          <div class="pdf-filters-box__title">Município e recorte selecionado</div>
          <div>
            <strong>Município:</strong> ${escapeHtml(nomeMun)} (IBGE ${escapeHtml(codigo)}) &nbsp;·&nbsp;
            <strong>Posição em Alagoas:</strong> ${escapeHtml(posicaoTxt)} (${escapeHtml(formatPercent(pctMunicipal))} do total municipal) &nbsp;·&nbsp;
            <strong>Período:</strong> ${escapeHtml(periodoTxt)}
          </div>
          <div style="font-size:8.5px; color:#734D0B;">Apenas esfera municipal — o Fundo Estadual de Saúde (AL) não entra neste relatório.</div>
          ${buildCoverageLine(cobertura)}
        </div>

        <div class="pdf-kpi-row pdf-block">
          <div class="pdf-kpi-box pdf-kpi-box--hero">
            <div class="pdf-kpi-box__label">Total Líquido</div>
            <div class="pdf-kpi-box__value">${escapeHtml(formatCurrencyFromCentavos(liqMun))}</div>
            <div class="pdf-kpi-box__meta">F. a Fundo: ${escapeHtml(formatCurrencyCompact(fafTotal))} · Outros: ${escapeHtml(formatCurrencyCompact(outTotal))}</div>
          </div>
          <div class="pdf-kpi-box">
            <div class="pdf-kpi-box__label">Valor Bruto</div>
            <div class="pdf-kpi-box__value">${escapeHtml(formatCurrencyFromCentavos(totais?.brutoCentavos))}</div>
            <div class="pdf-kpi-box__meta">Descontos: ${escapeHtml(formatCurrencyFromCentavos(totais?.descontoCentavos))}</div>
          </div>
          <div class="pdf-kpi-box">
            <div class="pdf-kpi-box__label">Lançamentos</div>
            <div class="pdf-kpi-box__value">${escapeHtml(formatInteger(qtdMun))}</div>
            <div class="pdf-kpi-box__meta">Ticket médio: ${escapeHtml(formatCurrencyFromCentavos(ticketMedio))}</div>
          </div>
          <div class="pdf-kpi-box" style="background:#F9EFC7;">
            <div class="pdf-kpi-box__label">Posição em AL</div>
            <div class="pdf-kpi-box__value">${escapeHtml(posicaoTxt)}</div>
            <div class="pdf-kpi-box__meta">Média 102 mun.: ${escapeHtml(formatCurrencyCompact(media102))}</div>
          </div>
        </div>

        <section class="pdf-section pdf-block">
          <div class="pdf-section__head">
            <div class="pdf-section__title">01 · Evolução Mensal Empilhada + Linha de Média</div>
            <div style="font-size:8px; color:#E5BE57;">Azul: Fundo a Fundo · Dourado: Outros · Tracejado: Média</div>
          </div>
          <div class="pdf-section__body">
            ${buildMiniMonthlySvg(serieMensal, { stacked: true })}
          </div>
        </section>

        <div class="pdf-two-col pdf-two-col--equal pdf-block">
          <section class="pdf-section">
            <div class="pdf-section__head pdf-section__head--tint">
              <div class="pdf-section__title">02 · Blocos de Financiamento</div>
            </div>
            <div class="pdf-section__body">
              ${(() => {
                const principais = blocos.filter((b) => b.bloco !== SEM_BLOCO_LABEL).slice(0, 5);
                const semBlocoM = blocos.find((b) => b.bloco === SEM_BLOCO_LABEL) || null;
                const maxB = Math.max(1, ...principais.map((b) => b.liquidoCentavos));
                const listHtml = principais
                  .map((b) => {
                    const p = liqMun > 0 ? (b.liquidoCentavos / liqMun) * 100 : 0;
                    const bw = Math.max(3, Math.min(100, (b.liquidoCentavos / maxB) * 100));
                    return `<div style="margin-bottom:6px;">
                      <div style="display:flex; justify-content:space-between; gap:6px; font-size:8.2px; margin-bottom:2px;">
                        <span style="font-weight:700;">${escapeHtml(b.bloco)}</span>
                        <strong class="tabular-nums" style="white-space:nowrap;">${escapeHtml(formatCurrencyCompact(b.liquidoCentavos))} · ${escapeHtml(formatPercent(p))}</strong>
                      </div>
                      <div style="height:6px; background:#EEE7D6; border:1px solid #22281E; border-radius:3px; overflow:hidden;">
                        <div style="width:${bw.toFixed(1)}%; height:100%; background:#1D70B8;"></div>
                      </div>
                    </div>`;
                  })
                  .join('');
                const semHtml = semBlocoM
                  ? `<div style="margin-top:5px; background:#F9EFC7; padding:5px 7px; border:1.2px solid #22281E; border-radius:4px; font-size:8px;">
                      <strong>CÓD. 0 · ${escapeHtml(SEM_BLOCO_LABEL)}:</strong> ${escapeHtml(formatInteger(semBlocoM.quantidade))} lanç. · <strong>${escapeHtml(formatCurrencyCompact(semBlocoM.liquidoCentavos))}</strong>
                    </div>`
                  : '';
                return (listHtml || '<div style="font-size:9px;">Sem blocos no recorte.</div>') + semHtml;
              })()}
            </div>
          </section>

          <section class="pdf-section">
            <div class="pdf-section__head pdf-section__head--tint">
              <div class="pdf-section__title">03 · Top 5 Ações e Posição em Alagoas</div>
            </div>
            <div class="pdf-section__body">
              ${(() => {
                const maxAcao = Math.max(1, ...top5Acoes.map(([, v]) => v));
                const acoesHtml = top5Acoes
                  .map(([nome, val], idx) => {
                    const aw = Math.max(4, Math.min(100, (val / maxAcao) * 100));
                    return `<div style="margin-bottom:5px;">
                      <div style="display:flex; justify-content:space-between; gap:6px; font-size:8px; margin-bottom:2px;">
                        <span><strong>0${idx + 1}.</strong> ${escapeHtml(nome.slice(0, 44))}${nome.length > 44 ? '…' : ''}</span>
                        <strong class="tabular-nums" style="white-space:nowrap;">${escapeHtml(formatCurrencyCompact(val))}</strong>
                      </div>
                      <div style="height:5.5px; background:#EEE7D6; border:1px solid #22281E; border-radius:3px; overflow:hidden;">
                        <div style="width:${aw.toFixed(1)}%; height:100%; background:#DEB03C;"></div>
                      </div>
                    </div>`;
                  })
                  .join('');
                const maxBench = Math.max(1, liqMun, media102);
                const wMun = Math.max(4, Math.min(100, (liqMun / maxBench) * 100));
                const wMed = Math.max(4, Math.min(100, (media102 / maxBench) * 100));
                const benchHtml = `
                  <div style="margin-top:6px; padding-top:5px; border-top:1px dashed #C7BFA9; font-size:7.8px;">
                    <div style="font-weight:800; text-transform:uppercase; color:#525A4C; margin-bottom:4px;">Comparativo com a média dos 102 municípios</div>
                    <div style="display:grid; grid-template-columns:86px 1fr auto; align-items:center; gap:6px; margin-bottom:3px;">
                      <strong style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(nomeMun)}</strong>
                      <div style="height:6px; background:#EEE7D6; border:1px solid #22281E; border-radius:3px; overflow:hidden;"><div style="width:${wMun.toFixed(1)}%; height:100%; background:#DEB03C;"></div></div>
                      <strong class="tabular-nums">${escapeHtml(formatCurrencyCompact(liqMun))}</strong>
                    </div>
                    <div style="display:grid; grid-template-columns:86px 1fr auto; align-items:center; gap:6px;">
                      <span>Média 102 mun.</span>
                      <div style="height:6px; background:#EEE7D6; border:1px solid #22281E; border-radius:3px; overflow:hidden;"><div style="width:${wMed.toFixed(1)}%; height:100%; background:#142B5B;"></div></div>
                      <span class="tabular-nums">${escapeHtml(formatCurrencyCompact(media102))}</span>
                    </div>
                  </div>
                `;
                return (acoesHtml || '<div style="font-size:9px;">Sem ações detalhadas neste recorte.</div>') + benchHtml;
              })()}
            </div>
          </section>
        </div>

        <div class="pdf-summary-box pdf-block">
          <div class="pdf-filters-box__title">04 · Síntese Executiva e Sazonalidade</div>
          <ul class="pdf-bullet-list">
            <li><strong>${escapeHtml(nomeMun)}</strong> recebeu <strong>${escapeHtml(formatCurrencyFromCentavos(liqMun))}</strong> em ${escapeHtml(periodoTxt)}, ocupando a posição <strong>${escapeHtml(posicaoTxt)}</strong> entre os municípios alagoanos.</li>
            ${picoMes ? `<li><strong>Maior mês:</strong> ${escapeHtml(formatCompetenciaPorExtenso(picoMes.competencia))} (${escapeHtml(formatCurrencyFromCentavos(picoMes.liquidoCentavos))}).</li>` : ''}
            ${menorMes && menorMes.competencia !== picoMes?.competencia ? `<li><strong>Menor mês:</strong> ${escapeHtml(formatCompetenciaPorExtenso(menorMes.competencia))} (${escapeHtml(formatCurrencyFromCentavos(menorMes.liquidoCentavos))}).</li>` : ''}
            <li><strong>Composição por modalidade:</strong> Fundo a Fundo representou ${escapeHtml(formatPercent(liqMun > 0 ? (fafTotal / liqMun) * 100 : 0))} e Outros Pagamentos ${escapeHtml(formatPercent(liqMun > 0 ? (outTotal / liqMun) * 100 : 0))}.</li>
          </ul>
          <div class="pdf-source-caption">Fonte: FNS — Consulta Detalhada · Gerado em ${escapeHtml(emitidoEm)}</div>
        </div>
      </div>
      ${buildPdfFooter({ emitidoEm, footerTag: meta.footerTag })}
    </article>
  `;

  return { html, subtitle: `${nomeMun} (${codigo}) · ${periodoTxt}` };
}

async function generatePdfFichaOb(context, signal) {
  const st = getState();
  const id = context.id ?? context.repasse?.id ?? st.lancamentos.detalheId ?? st.modais.detalheLancamentoId;
  let item = context.repasse || null;

  if (!item && id) {
    item = await getRepassePorId(id, { signal });
  }
  if (!item) {
    throw new Error('Selecione um lançamento específico na aba Lançamentos para gerar a Ficha do Pagamento / OB.');
  }

  const rep = item.repasse || {};
  const det = rep.detalhes || {};
  const compExtenso = formatCompetenciaPorExtenso({ ano: item.ano, mes: item.mes });

  // Busca contexto do mês (peso no destino e no total de Alagoas)
  const [totDestinoMes, totAlMes] = await Promise.all([
    getTotais({ ano: item.ano, mes: item.mes, municipio: rep.codigoMunicipio }, { signal }).catch(() => null),
    getTotais({ ano: item.ano, mes: item.mes }, { signal }).catch(() => null),
  ]);

  const emitidoEm = nowFormatted();
  const meta = MODEL_META['ficha-ob'];

  const obNumero = safeText(det.numeroOrdemBancaria);
  const liq = intCentavos(rep.liquidoCentavos);
  const bruto = rep.brutoCentavos !== null && rep.brutoCentavos !== undefined ? intCentavos(rep.brutoCentavos) : null;
  const pctDestino =
    totDestinoMes && intCentavos(totDestinoMes.liquidoCentavos) > 0
      ? (liq / intCentavos(totDestinoMes.liquidoCentavos)) * 100
      : null;
  const pctAlagoas =
    totAlMes && intCentavos(totAlMes.liquidoCentavos) > 0
      ? (liq / intCentavos(totAlMes.liquidoCentavos)) * 100
      : null;
  const preservacao = bruto && bruto > 0 ? (liq / bruto) * 100 : null;
  const isState = String(rep.codigoMunicipio).toUpperCase() === CODIGO_FUNDO_ESTADUAL;

  const acaoCompleta = det.codigoAcao && det.acao
    ? `${det.codigoAcao} — ${det.acao}`
    : safeText(det.acao || det.codigoAcao);

  const html = `
    <article class="pdf-sheet">
      ${buildPdfHeader({
        kicker: meta.kicker,
        title: `Comprovante de Repasse — OB ${obNumero}`,
        subtitle: `Registro #${item.id} · ${compExtenso} · ${formatModalidade(item.tipoConsulta)}`,
        emitidoEm,
      })}
      <div class="pdf-body">
        <div class="pdf-ob-hero pdf-block">
          <div>
            <div class="pdf-kv-label">Ordem Bancária (OB)</div>
            <div class="pdf-ob-hero__code">OB ${escapeHtml(obNumero)}</div>
            <div style="margin-top:4px; font-size:9.5px; color:#525A4C;">
              Registro interno <strong>#${escapeHtml(String(item.id))}</strong> · Competência <strong>${escapeHtml(compExtenso)}</strong>
            </div>
            <div style="margin-top:6px; display:flex; gap:5px; flex-wrap:wrap;">
              <span class="neo-badge neo-badge--navy">${escapeHtml(formatModalidade(item.tipoConsulta))}</span>
              <span class="neo-badge neo-badge--blue-soft">${escapeHtml(safeText(det.esferaAdministrativa || rep.tipoRepasse))}</span>
              ${det.competenciaParcela || det.parcela ? `<span class="neo-badge neo-badge--gold-soft">Parcela: ${escapeHtml(safeText(det.competenciaParcela || det.parcela))}</span>` : ''}
            </div>
          </div>

          <div class="pdf-ob-hero__amount-box">
            <div class="pdf-kv-label" style="color:#22281E;">Valor Líquido Creditado</div>
            <div class="pdf-ob-hero__amount-val tabular-nums">${escapeHtml(formatCurrencyFromCentavos(liq))}</div>
            <div style="font-size:9px; border-top:1px solid rgba(34,40,30,0.25); padding-top:4px; margin-top:2px;">
              Bruto: <strong>${escapeHtml(formatCurrencyFromCentavos(rep.brutoCentavos))}</strong> ·
              Descontos: <strong>${escapeHtml(formatCurrencyFromCentavos(rep.descontoCentavos))}</strong>
            </div>
          </div>
        </div>

        <section class="pdf-section pdf-block">
          <div class="pdf-section__head">
            <div class="pdf-section__title">01 · Beneficiário e Destino Territorial</div>
          </div>
          <div class="pdf-section__body">
            <div class="pdf-kv-grid">
              <div class="pdf-kv-item--full">
                <div class="pdf-kv-label">Entidade / Beneficiário</div>
                <div class="pdf-kv-value">${escapeHtml(safeText(det.entidade, rep.municipio))}</div>
              </div>
              <div>
                <div class="pdf-kv-label">CPF / CNPJ / UG</div>
                <div class="pdf-kv-value tabular-nums">${escapeHtml(formatDocumento(det.cnpjOuCpfEntidade))}</div>
              </div>
              <div>
                <div class="pdf-kv-label">Esfera Administrativa</div>
                <div class="pdf-kv-value">${escapeHtml(safeText(det.esferaAdministrativa, rep.tipoRepasse))}${isState ? ' (AL — não somado a Maceió 2704302)' : ''}</div>
              </div>
              <div>
                <div class="pdf-kv-label">Município / Território</div>
                <div class="pdf-kv-value">${escapeHtml(safeText(rep.municipio))}</div>
              </div>
              <div>
                <div class="pdf-kv-label">Código Territorial</div>
                <div class="pdf-kv-value tabular-nums">${escapeHtml(safeText(rep.codigoMunicipio))}</div>
              </div>
            </div>
          </div>
        </section>

        <section class="pdf-section pdf-block">
          <div class="pdf-section__head pdf-section__head--tint">
            <div class="pdf-section__title">02 · Classificação Orçamentária e SUS</div>
          </div>
          <div class="pdf-section__body">
            <div class="pdf-kv-grid">
              <div>
                <div class="pdf-kv-label">Bloco de Financiamento</div>
                <div class="pdf-kv-value">${escapeHtml(safeText(rep.bloco, SEM_BLOCO_LABEL))}</div>
              </div>
              <div>
                <div class="pdf-kv-label">Grupo / Componente</div>
                <div class="pdf-kv-value">${escapeHtml(safeText(det.componente || det.grupo))}</div>
              </div>
              <div class="pdf-kv-item--full">
                <div class="pdf-kv-label">Ação Detalhada</div>
                <div class="pdf-kv-value">${escapeHtml(acaoCompleta)}</div>
              </div>
              <div>
                <div class="pdf-kv-label">Tipo de Repasse</div>
                <div class="pdf-kv-value">${escapeHtml(safeText(rep.tipoRepasse))}</div>
              </div>
              <div>
                <div class="pdf-kv-label">Modalidade</div>
                <div class="pdf-kv-value">${escapeHtml(formatModalidade(item.tipoConsulta))}</div>
              </div>
            </div>
          </div>
        </section>

        <section class="pdf-section pdf-block">
          <div class="pdf-section__head pdf-section__head--tint">
            <div class="pdf-section__title">03 · Dados Bancários e Documentação Oficial</div>
          </div>
          <div class="pdf-section__body" style="background:#EEF5FC;">
            <div class="pdf-kv-grid">
              <div>
                <div class="pdf-kv-label">Banco</div>
                <div class="pdf-kv-value tabular-nums">${escapeHtml(safeText(det.banco))}</div>
              </div>
              <div>
                <div class="pdf-kv-label">Data da Ordem Bancária</div>
                <div class="pdf-kv-value tabular-nums">${escapeHtml(formatDataBr(det.dataOrdemBancaria))}</div>
              </div>
              <div>
                <div class="pdf-kv-label">Agência</div>
                <div class="pdf-kv-value tabular-nums">${escapeHtml(safeText(det.agencia))}</div>
              </div>
              <div>
                <div class="pdf-kv-label">Portaria</div>
                <div class="pdf-kv-value tabular-nums">${escapeHtml(safeText(det.portaria))}</div>
              </div>
              <div>
                <div class="pdf-kv-label">Conta</div>
                <div class="pdf-kv-value tabular-nums">${escapeHtml(safeText(det.conta))}</div>
              </div>
              <div>
                <div class="pdf-kv-label">Processo</div>
                <div class="pdf-kv-value tabular-nums">${escapeHtml(safeText(det.processo))}</div>
              </div>
              <div class="pdf-kv-item--full">
                <div class="pdf-kv-label">Proposta / Subprojeto</div>
                <div class="pdf-kv-value tabular-nums">${escapeHtml(safeText(det.proposta || det.subprojeto))}</div>
              </div>
            </div>
          </div>
        </section>

        <section class="pdf-section pdf-block">
          <div class="pdf-section__head pdf-section__head--tint">
            <div class="pdf-section__title">04 · Contexto deste Pagamento em ${escapeHtml(compExtenso)}</div>
          </div>
          <div class="pdf-section__body">
            <div class="pdf-ob-context-grid">
              <div class="pdf-ob-metric-card pdf-ob-metric-card--blue">
                <div class="pdf-kv-label">Peso no Destino</div>
                <div class="pdf-ob-metric-card__val tabular-nums">${escapeHtml(formatPercent(pctDestino))}</div>
                <div style="font-size:8px; color:#525A4C;">do total de ${escapeHtml(safeText(rep.municipio))} no mês</div>
              </div>
              <div class="pdf-ob-metric-card">
                <div class="pdf-kv-label">Peso em Alagoas</div>
                <div class="pdf-ob-metric-card__val tabular-nums">${escapeHtml(formatPercent(pctAlagoas, { decimals: 2 }))}</div>
                <div style="font-size:8px; color:#525A4C;">do total estadual no mês</div>
              </div>
              <div class="pdf-ob-metric-card pdf-ob-metric-card--pos">
                <div class="pdf-kv-label">Preservação Líquida</div>
                <div class="pdf-ob-metric-card__val tabular-nums">${escapeHtml(formatPercent(preservacao))}</div>
                <div style="font-size:8px; color:#1E5625;">relação líquido / bruto</div>
              </div>
            </div>
          </div>
        </section>
      </div>
      ${buildPdfFooter({ emitidoEm, footerTag: meta.footerTag })}
    </article>
  `;

  return { html, subtitle: `OB ${obNumero} · ${compExtenso}` };
}

async function generatePdfCompleto(context, signal, onProgress) {
  const st = getState();
  const baseFiltros = context.filtros || getFiltrosParaApi(st.filtrosGlobais);

  // Detecta se o dossiê é de um Município específico (≠ 'AL') ou do Estado / Recorte Geral
  const explicitCod = String(context.codigoMunicipio || context.codigoIbge || '').trim();
  const filterCod = String(baseFiltros.municipio || '').trim();
  const rawMunCod =
    explicitCod && explicitCod.toUpperCase() !== CODIGO_FUNDO_ESTADUAL
      ? explicitCod
      : filterCod && filterCod.toUpperCase() !== CODIGO_FUNDO_ESTADUAL
        ? filterCod
        : '';

  const isMunicipioMode = Boolean(rawMunCod && getMunicipioAlagoas(rawMunCod));
  const munInfo = isMunicipioMode ? getMunicipioAlagoas(rawMunCod) : null;
  const nomeMun = munInfo?.nome || context.nomeMunicipio || rawMunCod;
  const meso = munInfo?.mesorregiao || 'Alagoas';

  const filtros = isMunicipioMode
    ? { ...baseFiltros, municipio: rawMunCod }
    : { ...baseFiltros };
  const filtrosSemMun = { ...baseFiltros };
  delete filtrosSemMun.municipio;

  onProgress?.('Consolidando totais, série mensal e cobertura do dossiê...');

  // Verificação silenciosa de cobertura ANTES das páginas
  const [coberturaAntes, totais, resumo, todosDestinos] = await Promise.all([
    getCoberturaRecorte(filtros, { signal }),
    getTotais(filtros, { signal }),
    getResumo(filtros, { signal }),
    getResumoMunicipios(isMunicipioMode ? filtrosSemMun : filtros, { signal }),
  ]);

  const totalEsperado = intCentavos(totais?.quantidade);
  const maxRows = Math.max(50, Number(context.maxRows) || PDF_DOSSIER_MAX_ROWS);
  const alvoLinhas = Math.min(totalEsperado, maxRows);

  onProgress?.(`Carregando relação de lançamentos (${formatInteger(alvoLinhas)} registros)...`);
  const paginaRepasses =
    alvoLinhas > 0
      ? await getRepasses(
          {
            ...filtros,
            ordenarPor: context.ordenarPor || 'liquido',
            direcao: context.direcao || 'desc',
            limite: Math.min(PDF_PAGE_SIZE, alvoLinhas),
            deslocamento: 0,
          },
          { signal }
        )
      : { itens: [], total: 0 };

  // Verificação silenciosa de cobertura DEPOIS das páginas
  const coberturaDepois = await getCoberturaRecorte(filtros, { signal });
  const baseMudouDuranteGeracao =
    coverageSignature(coberturaAntes) !== coverageSignature(coberturaDepois);

  const emitidoEm = nowFormatted();
  const meta = MODEL_META.completo;
  const periodoTxt = formatPeriodoPorExtenso(filtros.de, filtros.ate);
  const modTxt = formatModalidade(filtros.tipoConsulta);

  const liqTotal = intCentavos(totais?.liquidoCentavos);
  const brutoTotal =
    totais?.brutoCentavos !== null && totais?.brutoCentavos !== undefined
      ? intCentavos(totais.brutoCentavos)
      : null;
  const descTotal =
    totais?.descontoCentavos !== null && totais?.descontoCentavos !== undefined
      ? intCentavos(totais.descontoCentavos)
      : null;
  const qtdTotal = totalEsperado;
  const ticketMedio = qtdTotal > 0 ? Math.round(liqTotal / qtdTotal) : null;
  const pctPreservacao = brutoTotal && brutoTotal > 0 ? (liqTotal / brutoTotal) * 100 : null;
  const pctDesconto =
    brutoTotal && brutoTotal > 0 && descTotal !== null ? (descTotal / brutoTotal) * 100 : null;

  const serieMensal = groupResumoByMonth(resumo || []);
  const fafTotal = serieMensal.reduce((acc, s) => acc + s.fafCentavos, 0);
  const outTotal = serieMensal.reduce((acc, s) => acc + s.outrosCentavos, 0);

  // Sazonalidade mês a mês (maior alta e maior queda em %)
  let maiorAlta = null;
  let maiorQueda = null;
  for (let i = 1; i < serieMensal.length; i += 1) {
    const prev = serieMensal[i - 1];
    const curr = serieMensal[i];
    if (prev.liquidoCentavos > 0) {
      const pct = ((curr.liquidoCentavos - prev.liquidoCentavos) / prev.liquidoCentavos) * 100;
      const entry = { label: formatCompetenciaCurta(curr.competencia), pct };
      if (!maiorAlta || pct > maiorAlta.pct) maiorAlta = entry;
      if (!maiorQueda || pct < maiorQueda.pct) maiorQueda = entry;
    }
  }
  const picoMes = [...serieMensal].sort((a, b) => b.liquidoCentavos - a.liquidoCentavos)[0] || null;
  const menorMes = [...serieMensal].sort((a, b) => a.liquidoCentavos - b.liquidoCentavos)[0] || null;

  // Blocos e Componentes SUS + Top 5 Ações
  const blocos = groupResumoByBloco(resumo || []);
  const itensRepasses = Array.isArray(paginaRepasses?.itens) ? paginaRepasses.itens : [];
  const compMap = new Map();
  const acaoMap = new Map();

  for (const row of itensRepasses) {
    const rep = row.repasse || {};
    const det = rep.detalhes || {};
    const liq = intCentavos(rep.liquidoCentavos);

    const compNome = safeText(det.componente || det.grupo || rep.bloco, SEM_BLOCO_LABEL);
    const curComp = compMap.get(compNome) || { nome: compNome, liquidoCentavos: 0, quantidade: 0 };
    curComp.liquidoCentavos += liq;
    curComp.quantidade += 1;
    compMap.set(compNome, curComp);

    const acaoNome = safeText(det.acao, '');
    if (acaoNome) {
      const codAcao = safeText(det.codigoAcao, '');
      const labelAcao = codAcao ? `${codAcao} — ${acaoNome}` : acaoNome;
      acaoMap.set(labelAcao, (acaoMap.get(labelAcao) || 0) + liq);
    }
  }

  const categoriasBase =
    isMunicipioMode && compMap.size > 0
      ? [...compMap.values()].sort((a, b) => b.liquidoCentavos - a.liquidoCentavos)
      : blocos.map((b) => ({ nome: b.bloco, liquidoCentavos: b.liquidoCentavos, quantidade: b.quantidade }));

  const catPrincipais = categoriasBase.filter((c) => c.nome !== SEM_BLOCO_LABEL).slice(0, 5);
  const semBlocoCat =
    blocos.find((b) => b.bloco === SEM_BLOCO_LABEL) ||
    categoriasBase.find((c) => c.nome === SEM_BLOCO_LABEL) ||
    null;
  const totalCatRef = Math.max(1, categoriasBase.reduce((s, c) => s + c.liquidoCentavos, 0));
  const maxCatVal = Math.max(1, ...catPrincipais.map((c) => c.liquidoCentavos));

  const categoriasHtml = catPrincipais
    .map((c) => {
      const pct = (c.liquidoCentavos / totalCatRef) * 100;
      const w = Math.max(4, Math.min(100, (c.liquidoCentavos / maxCatVal) * 100));
      return `
        <div style="margin-bottom:5px;">
          <div style="display:flex; justify-content:space-between; gap:6px; font-size:8px; margin-bottom:2px;">
            <span style="font-weight:700; color:#22281E;">${escapeHtml(c.nome.slice(0, 42))}${c.nome.length > 42 ? '…' : ''}</span>
            <span class="tabular-nums" style="white-space:nowrap;">${escapeHtml(formatPercent(pct))} · <strong>${escapeHtml(formatCurrencyCompact(c.liquidoCentavos))}</strong></span>
          </div>
          <div style="height:5.5px; background:#EEE7D6; border:1px solid #22281E; border-radius:3px; overflow:hidden;">
            <div style="width:${w.toFixed(1)}%; height:100%; background:#1D70B8;"></div>
          </div>
        </div>
      `;
    })
    .join('');

  const semBlocoHtml = semBlocoCat
    ? `
      <div style="margin-top:5px; background:#F9EFC7; padding:5px 7px; border:1.1px solid #22281E; border-radius:4px; font-size:8px;">
        <strong>CÓD. 0 · ${escapeHtml(SEM_BLOCO_LABEL)}:</strong>
        ${escapeHtml(formatInteger(semBlocoCat.quantidade))} lanç. ·
        <strong>${escapeHtml(formatCurrencyCompact(semBlocoCat.liquidoCentavos))}</strong>
      </div>
    `
    : '';

  const sazonalidadePillsHtml =
    maiorAlta || maiorQueda
      ? `
        <div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:7px;">
          ${
            maiorAlta && maiorAlta.pct > 0
              ? `<span style="padding:2px 7px; border-radius:4px; background:#E1F2E3; border:1px solid #3B8744; color:#1E5625; font-family:Liberation Mono,monospace; font-size:8px; font-weight:700;">
                  ▲ Alta: ${escapeHtml(maiorAlta.label)} (${escapeHtml(formatPercent(maiorAlta.pct, { signed: true }))})
                </span>`
              : ''
          }
          ${
            maiorQueda && maiorQueda.pct < 0
              ? `<span style="padding:2px 7px; border-radius:4px; background:#FCE4E4; border:1px solid #C82333; color:#9B1C26; font-family:Liberation Mono,monospace; font-size:8px; font-weight:700;">
                  ▼ Queda: ${escapeHtml(maiorQueda.label)} (${escapeHtml(formatPercent(maiorQueda.pct, { signed: true }))})
                </span>`
              : ''
          }
        </div>
      `
      : '';

  // Ranking Estadual ou Comparativo Municipal (AL ≠ Maceió)
  const destinosArr = Array.isArray(todosDestinos) ? todosDestinos : [];
  const apenas102 = destinosArr.filter(
    (m) => String(m.codigoMunicipio).toUpperCase() !== CODIGO_FUNDO_ESTADUAL
  );
  const totalMunicipalAl = apenas102.reduce((acc, m) => acc + intCentavos(m.liquidoCentavos), 0);
  const media102 = apenas102.length > 0 ? Math.round(totalMunicipalAl / 102) : 0;
  const posIdx = isMunicipioMode
    ? apenas102.findIndex((m) => String(m.codigoMunicipio) === rawMunCod)
    : -1;
  const posicaoTxt = posIdx >= 0 ? `#${posIdx + 1} de 102 mun.` : '—';
  const pctMunicipal = totalMunicipalAl > 0 ? (liqTotal / totalMunicipalAl) * 100 : 0;

  let secaoDestaqueHtml = '';
  if (isMunicipioMode) {
    const top5Acoes = [...acaoMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
    const maxAcao = Math.max(1, ...top5Acoes.map(([, v]) => v));
    const liderRef =
      apenas102[0] && String(apenas102[0].codigoMunicipio) !== rawMunCod
        ? { label: `${apenas102[0].municipio} (#1)`, val: intCentavos(apenas102[0].liquidoCentavos) }
        : apenas102[1]
          ? { label: `${apenas102[1].municipio} (#2)`, val: intCentavos(apenas102[1].liquidoCentavos) }
          : null;
    const maxBench = Math.max(1, liqTotal, liderRef?.val || 0, media102);

    secaoDestaqueHtml = `
      <div class="pdf-two-col pdf-two-col--equal pdf-block">
        <section class="pdf-section">
          <div class="pdf-section__head pdf-section__head--tint">
            <div class="pdf-section__title">03 · Top 5 Ações em ${escapeHtml(nomeMun)}</div>
          </div>
          <div class="pdf-section__body">
            ${
              top5Acoes
                .map(([nome, val], idx) => {
                  const aw = Math.max(4, Math.min(100, (val / maxAcao) * 100));
                  return `
                    <div style="margin-bottom:5px;">
                      <div style="display:flex; justify-content:space-between; gap:6px; font-size:8px; margin-bottom:2px;">
                        <span><strong>0${idx + 1}.</strong> ${escapeHtml(nome.slice(0, 44))}${nome.length > 44 ? '…' : ''}</span>
                        <strong class="tabular-nums" style="white-space:nowrap;">${escapeHtml(formatCurrencyCompact(val))}</strong>
                      </div>
                      <div style="height:5px; background:#EEE7D6; border:1px solid #22281E; border-radius:3px; overflow:hidden;">
                        <div style="width:${aw.toFixed(1)}%; height:100%; background:#DEB03C;"></div>
                      </div>
                    </div>
                  `;
                })
                .join('') || '<div style="font-size:8.5px; color:#525A4C;">Sem ações detalhadas neste recorte.</div>'
            }
          </div>
        </section>

        <section class="pdf-section">
          <div class="pdf-section__head pdf-section__head--tint">
            <div class="pdf-section__title">04 · Comparativo Estadual (102 Municípios)</div>
          </div>
          <div class="pdf-section__body">
            <div class="pdf-note-box">
              <strong>Apenas esfera municipal:</strong> o Fundo Estadual de Saúde (AL) não entra na média nem no ranking dos 102 municípios.
            </div>
            <div style="display:flex; flex-direction:column; gap:6px; font-size:8.2px; margin-top:4px;">
              <div style="display:grid; grid-template-columns:100px 1fr auto; align-items:center; gap:6px;">
                <strong>${escapeHtml(nomeMun)} (${escapeHtml(posIdx >= 0 ? `#${posIdx + 1}` : '—')})</strong>
                <div style="height:6px; background:#EEE7D6; border:1px solid #22281E; border-radius:3px; overflow:hidden;">
                  <div style="width:${Math.max(4, (liqTotal / maxBench) * 100).toFixed(1)}%; height:100%; background:#DEB03C;"></div>
                </div>
                <strong class="tabular-nums">${escapeHtml(formatCurrencyCompact(liqTotal))}</strong>
              </div>
              ${
                liderRef
                  ? `
                <div style="display:grid; grid-template-columns:100px 1fr auto; align-items:center; gap:6px;">
                  <span>${escapeHtml(liderRef.label)}</span>
                  <div style="height:6px; background:#EEE7D6; border:1px solid #22281E; border-radius:3px; overflow:hidden;">
                    <div style="width:${Math.max(4, (liderRef.val / maxBench) * 100).toFixed(1)}%; height:100%; background:#1D70B8;"></div>
                  </div>
                  <span class="tabular-nums">${escapeHtml(formatCurrencyCompact(liderRef.val))}</span>
                </div>
              `
                  : ''
              }
              <div style="display:grid; grid-template-columns:100px 1fr auto; align-items:center; gap:6px;">
                <span>Média dos 102 mun.</span>
                <div style="height:6px; background:#EEE7D6; border:1px solid #22281E; border-radius:3px; overflow:hidden;">
                  <div style="width:${Math.max(4, (media102 / maxBench) * 100).toFixed(1)}%; height:100%; background:#142B5B;"></div>
                </div>
                <span class="tabular-nums">${escapeHtml(formatCurrencyCompact(media102))}</span>
              </div>
            </div>
          </div>
        </section>
      </div>
    `;
  } else {
    const top7 = destinosArr.slice(0, 7);
    const top7Rows = top7
      .map((m, idx) => {
        const isState = String(m.codigoMunicipio).toUpperCase() === CODIGO_FUNDO_ESTADUAL;
        const pct = liqTotal > 0 ? (intCentavos(m.liquidoCentavos) / liqTotal) * 100 : 0;
        return `
          <tr class="${isState ? 'pdf-row--state' : ''}">
            <td class="tabular-nums">#${String(idx + 1).padStart(2, '0')}</td>
            <td>${escapeHtml(m.municipio)}${isState ? ' <em>(Separado de Maceió)</em>' : ''}</td>
            <td class="tabular-nums">${escapeHtml(m.codigoMunicipio)}</td>
            <td class="text-right tabular-nums">${escapeHtml(formatInteger(m.quantidade))}</td>
            <td class="text-right tabular-nums"><strong>${escapeHtml(formatCurrencyFromCentavos(m.liquidoCentavos))}</strong></td>
            <td class="text-right tabular-nums">${escapeHtml(formatPercent(pct))}</td>
          </tr>
        `;
      })
      .join('');

    secaoDestaqueHtml = `
      <section class="pdf-section pdf-block">
        <div class="pdf-section__head">
          <div class="pdf-section__title">03 · Ranking de Destinos em Alagoas (Top 7 · AL ≠ Maceió)</div>
          <div style="font-size:8px; font-weight:700; color:#E5BE57;">Fundo Estadual separado de Maceió (2704302)</div>
        </div>
        <div class="pdf-section__body">
          <table class="pdf-table">
            <thead>
              <tr>
                <th>Pos.</th>
                <th>Destino</th>
                <th>Código</th>
                <th class="text-right">Lanç.</th>
                <th class="text-right">Valor Líquido</th>
                <th class="text-right">% Total</th>
              </tr>
            </thead>
            <tbody>
              ${top7Rows || '<tr><td colspan="6">Sem destinos registrados neste recorte.</td></tr>'}
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  // Tabela Completa de Lançamentos (multi-página com thead repetível)
  const truncado = totalEsperado > itensRepasses.length;
  let somaLiquidoListado = 0;

  const lancRowsHtml = itensRepasses
    .map((row) => {
      const rep = row.repasse || {};
      const det = rep.detalhes || {};
      const isState = String(rep.codigoMunicipio).toUpperCase() === CODIGO_FUNDO_ESTADUAL;
      const liq = intCentavos(rep.liquidoCentavos);
      somaLiquidoListado += liq;

      const ob = safeText(det.numeroOrdemBancaria);
      const dataOb = formatDataBr(det.dataOrdemBancaria);
      const entidade = safeText(det.entidade, rep.municipio);
      const doc = formatDocumento(det.cnpjOuCpfEntidade);
      const bloco = safeText(rep.bloco, SEM_BLOCO_LABEL);
      const acao = safeText(det.acao, '');
      const bancoInfo = [det.banco, det.agencia, det.conta].filter(Boolean).join(' · ') || EMPTY_DISPLAY;

      return `
        <tr class="${isState ? 'pdf-row--state' : ''}">
          <td class="tabular-nums">
            <strong>OB ${escapeHtml(ob)}</strong><br />
            <span style="color:#525A4C; font-size:8px;">${escapeHtml(dataOb)} · #${escapeHtml(String(row.id))}</span>
          </td>
          <td>
            <strong>${escapeHtml(entidade)}</strong><br />
            <span style="color:#525A4C; font-size:8px;">${escapeHtml(rep.municipio)} (${escapeHtml(rep.codigoMunicipio)}) · ${escapeHtml(doc)}</span>
          </td>
          <td>
            <strong>${escapeHtml(formatModalidade(row.tipoConsulta))}</strong><br />
            <span style="font-size:8px;">${escapeHtml(bloco)}</span>
            ${acao ? `<br /><span style="color:#525A4C; font-size:7.8px;">${escapeHtml(acao.slice(0, 68))}${acao.length > 68 ? '…' : ''}</span>` : ''}
          </td>
          <td class="tabular-nums" style="font-size:8px;">${escapeHtml(bancoInfo)}</td>
          <td class="text-right tabular-nums">
            <strong>${escapeHtml(formatCurrencyFromCentavos(liq))}</strong><br />
            <span style="color:#525A4C; font-size:7.8px;">Desc: ${escapeHtml(formatCurrencyFromCentavos(rep.descontoCentavos))}</span>
          </td>
        </tr>
      `;
    })
    .join('');

  const avisoMudancaHumana = baseMudouDuranteGeracao
    ? `<div class="pdf-filters-box__coverage pdf-filters-box__coverage--gold">
        Os dados locais foram atualizados enquanto este dossiê era preparado. Gere novamente para refletir os números mais recentes.
      </div>`
    : '';

  const faltantesCount = (coberturaDepois?.faltantes || []).length;
  const subtituloHeader = isMunicipioMode
    ? `${nomeMun} (${rawMunCod}) · ${periodoTxt} · ${modTxt} · Gráficos + ${formatInteger(qtdTotal)} lançamentos`
    : `${describeMunicipio(filtros.municipio)} · ${periodoTxt} · ${modTxt} · Gráficos + ${formatInteger(qtdTotal)} lançamentos`;

  const html = `
    <article class="pdf-sheet">
      ${buildPdfHeader({
        kicker: meta.kicker,
        title: meta.title,
        subtitle: subtituloHeader,
        emitidoEm,
        pageLabel: 'Multi-página',
      })}
      <div class="pdf-body">
        <div class="pdf-dossier-scope pdf-filters-box pdf-block">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
            <div class="pdf-filters-box__title">Escopo do Relatório Completo · Seções incluídas</div>
            <span style="padding:2px 7px; border-radius:4px; background:#142B5B; color:#FFFFFF; font-family:Montserrat,sans-serif; font-size:8px; font-weight:800;">
              ${isMunicipioMode ? `Município · ${escapeHtml(nomeMun)}` : 'Visão Geral · Alagoas'}
            </span>
          </div>
          <div style="display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:5px 10px; font-size:8.5px; margin-top:2px;">
            <div><strong>01</strong> Resumo Executivo &amp; Totais</div>
            <div><strong>02</strong> Evolução Mensal &amp; Sazonalidade</div>
            <div><strong>03</strong> Blocos, Componentes SUS &amp; Ações</div>
            <div><strong>04</strong> Ranking AL &amp; Comparativo Estadual</div>
            <div><strong>05</strong> Tabela Completa (${escapeHtml(formatInteger(itensRepasses.length))} reg.)</div>
            <div style="color:${faltantesCount === 0 ? '#1E5625' : '#9B1C26'}; font-weight:700;">
              ${faltantesCount === 0 ? '✓ Cobertura 100% completa (0 ausentes)' : `⚠ ${formatInteger(faltantesCount)} competência(s) ausente(s)`}
            </div>
          </div>
          <div style="margin-top:3px; padding-top:4px; border-top:1px dashed #C7BFA9;">
            ${summarizeActiveFilters(filtros)}
          </div>
          ${buildCoverageLine(coberturaDepois)}
          ${avisoMudancaHumana}
        </div>

        <div class="pdf-kpi-row pdf-block">
          <div class="pdf-kpi-box pdf-kpi-box--hero">
            <div class="pdf-kpi-box__label">Total Líquido</div>
            <div class="pdf-kpi-box__value">${escapeHtml(formatCurrencyFromCentavos(liqTotal))}</div>
            <div class="pdf-kpi-box__meta">F. a Fundo: ${escapeHtml(formatCurrencyCompact(fafTotal))} · Outros: ${escapeHtml(formatCurrencyCompact(outTotal))}</div>
          </div>
          <div class="pdf-kpi-box">
            <div class="pdf-kpi-box__label">Bruto · Preservação</div>
            <div class="pdf-kpi-box__value">${escapeHtml(formatCurrencyFromCentavos(brutoTotal))}</div>
            <div class="pdf-kpi-box__meta">${pctPreservacao !== null ? `${escapeHtml(formatPercent(pctPreservacao))} líq.` : '—'} · Desc: ${escapeHtml(formatCurrencyCompact(descTotal))}</div>
          </div>
          ${
            isMunicipioMode
              ? `
            <div class="pdf-kpi-box" style="background:#F9EFC7;">
              <div class="pdf-kpi-box__label">Posição em Alagoas</div>
              <div class="pdf-kpi-box__value">${escapeHtml(posicaoTxt)}</div>
              <div class="pdf-kpi-box__meta">${escapeHtml(formatPercent(pctMunicipal))} do total municipal · ${escapeHtml(meso)}</div>
            </div>
          `
              : `
            <div class="pdf-kpi-box" style="background:#F9EFC7;">
              <div class="pdf-kpi-box__label">Descontos Retidos</div>
              <div class="pdf-kpi-box__value">${escapeHtml(formatCurrencyFromCentavos(descTotal))}</div>
              <div class="pdf-kpi-box__meta">${pctDesconto !== null ? `${escapeHtml(formatPercent(pctDesconto))} do bruto` : '—'} · ${escapeHtml(formatInteger(destinosArr.length))} destinos</div>
            </div>
          `
          }
          <div class="pdf-kpi-box">
            <div class="pdf-kpi-box__label">Lançamentos</div>
            <div class="pdf-kpi-box__value">${escapeHtml(formatInteger(qtdTotal))}</div>
            <div class="pdf-kpi-box__meta">Ticket médio: ${escapeHtml(formatCurrencyCompact(ticketMedio))}</div>
          </div>
        </div>

        <div class="pdf-two-col pdf-block">
          <section class="pdf-section">
            <div class="pdf-section__head">
              <div class="pdf-section__title">01 · Evolução Mensal (Empilhada + Média)</div>
            </div>
            <div class="pdf-section__body">
              ${buildMiniMonthlySvg(serieMensal, { stacked: true })}
              <div style="font-size:8px; color:#525A4C; margin-top:2px;">
                ${picoMes ? `Pico: <strong>${escapeHtml(formatCompetenciaCurta(picoMes.competencia))}</strong> (${escapeHtml(formatCurrencyCompact(picoMes.liquidoCentavos))})` : ''}
                ${menorMes && menorMes !== picoMes ? ` · Menor mês: <strong>${escapeHtml(formatCompetenciaCurta(menorMes.competencia))}</strong> (${escapeHtml(formatCurrencyCompact(menorMes.liquidoCentavos))})` : ''}
              </div>
            </div>
          </section>

          <section class="pdf-section">
            <div class="pdf-section__head">
              <div class="pdf-section__title">02 · ${isMunicipioMode ? 'Componentes SUS' : 'Blocos de Financiamento'} &amp; Sazonalidade</div>
            </div>
            <div class="pdf-section__body">
              ${categoriasHtml || '<div style="font-size:8.5px; color:#525A4C;">Sem categorias registradas.</div>'}
              ${semBlocoHtml}
              ${sazonalidadePillsHtml}
            </div>
          </section>
        </div>

        ${secaoDestaqueHtml}

        <section class="pdf-section">
          <div class="pdf-section__head">
            <div class="pdf-section__title">${isMunicipioMode ? '05' : '04'} · Relação Completa de Lançamentos (${escapeHtml(formatInteger(itensRepasses.length))} de ${escapeHtml(formatInteger(qtdTotal))})</div>
            <div style="font-size:8px; color:#E5BE57;">Ordenado por maior valor líquido</div>
          </div>
          <div class="pdf-section__body" style="padding:0;">
            <table class="pdf-table">
              <thead>
                <tr>
                  <th>OB / Data</th>
                  <th>Beneficiário / Destino</th>
                  <th>Mod. / Bloco / Ação</th>
                  <th>Banco / Conta</th>
                  <th class="text-right">Valor Líquido</th>
                </tr>
              </thead>
              <tbody>
                ${lancRowsHtml || '<tr><td colspan="5">Nenhum lançamento encontrado para os filtros aplicados.</td></tr>'}
              </tbody>
            </table>
          </div>
        </section>

        ${
          truncado
            ? `<div class="pdf-note-box pdf-block">
                + <strong>${escapeHtml(formatInteger(qtdTotal - itensRepasses.length))}</strong> demais lançamentos no recorte (exibidos os ${escapeHtml(formatInteger(itensRepasses.length))} maiores valores para manter a geração ágil). Para a planilha integral, utilize <strong>Exportar CSV</strong>.
              </div>`
            : ''
        }

        <div class="pdf-totals-box pdf-block">
          ${
            truncado
              ? `
            <div class="pdf-totals-row">
              <span>Subtotal dos ${escapeHtml(formatInteger(itensRepasses.length))} lançamentos listados no dossiê</span>
              <strong class="tabular-nums">${escapeHtml(formatCurrencyFromCentavos(somaLiquidoListado))}</strong>
            </div>
          `
              : ''
          }
          <div class="pdf-totals-row">
            <span>Valor Bruto do recorte · Descontos retidos</span>
            <strong class="tabular-nums">${escapeHtml(formatCurrencyFromCentavos(brutoTotal))} · Desc: ${escapeHtml(formatCurrencyFromCentavos(descTotal))}</strong>
          </div>
          <div class="pdf-totals-row pdf-totals-row--grand">
            <span>TOTAL GERAL DO DOSSIÊ COMPLETO (${escapeHtml(formatInteger(qtdTotal))} lançamentos)</span>
            <span class="tabular-nums">${escapeHtml(formatCurrencyFromCentavos(liqTotal))}</span>
          </div>
          <div class="pdf-source-caption">
            Inclui gráficos, rankings, blocos/componentes, sazonalidade e relação de pagamentos · Fonte: FNS — Consulta Detalhada · Gerado em ${escapeHtml(emitidoEm)}
          </div>
        </div>
      </div>
      ${buildPdfFooter({ emitidoEm, footerTag: meta.footerTag, pageLabel: 'Multi-página' })}
    </article>
  `;

  const slugSub = isMunicipioMode ? `${nomeMun}-${periodoTxt}` : `${periodoTxt}-${modTxt}`;
  return { html, subtitle: slugSub };
}

/* ============================================================================
 * API Pública: openPdfReportPreview & closePdfReportPreview
 * ============================================================================ */

/**
 * Abre a prévia A4 do relatório PDF escolhido e sincroniza #pdf-print-root para impressão.
 * @param {'resumido' | 'detalhado' | 'comparativo' | 'municipio' | 'ficha-ob' | 'completo'} tipo
 * @param {object} [context={}]
 */
export async function openPdfReportPreview(tipo, context = {}) {
  if (!TIPOS_RELATORIO_PDF.includes(tipo)) {
    return;
  }

  if (activeAbortController) {
    activeAbortController.abort();
  }
  activeAbortController = new AbortController();
  const { signal } = activeAbortController;

  lastPreviewContext = { tipo, context };
  abrirRelatorioPdf(tipo, context);

  const meta = MODEL_META[tipo];
  const backdrop = ensurePreviewModal();
  const printRoot = ensurePrintRoot();

  backdrop.classList.add('is-open');
  backdrop.setAttribute('aria-hidden', 'false');

  if (!activeEscHandler) {
    activeEscHandler = (ev) => {
      if (ev.key === 'Escape') {
        closePdfReportPreview();
      }
    };
    document.addEventListener('keydown', activeEscHandler);
  }

  const setProgress = (msg) => {
    const progressEl = backdrop.querySelector('[data-pdf-loading-msg]');
    if (progressEl) {
      progressEl.textContent = msg;
    }
  };

  renderModalShell(backdrop, {
    title: meta.modalTitle,
    subtitle: 'Preparando visualização A4 com os dados oficiais...',
    ready: false,
    bodyHtml: `
      <div class="neo-card" style="width:100%; max-width:560px; padding:24px; text-align:center;">
        <div class="neo-skeleton neo-skeleton--title" style="margin:0 auto 12px;"></div>
        <div data-pdf-loading-msg style="font-weight:700; color:var(--color-navy);">
          Consultando a base local e montando a folha A4...
        </div>
      </div>
    `,
  });

  try {
    let result;
    if (tipo === 'resumido') {
      result = await generatePdfResumido(context, signal);
    } else if (tipo === 'detalhado') {
      result = await generatePdfDetalhado(context, signal, setProgress);
    } else if (tipo === 'comparativo') {
      result = await generatePdfComparativo(context, signal);
    } else if (tipo === 'municipio') {
      result = await generatePdfMunicipio(context, signal);
    } else if (tipo === 'ficha-ob') {
      result = await generatePdfFichaOb(context, signal);
    } else if (tipo === 'completo') {
      result = await generatePdfCompleto(context, signal, setProgress);
    }

    if (signal.aborted) return;

    lastRenderedReport = {
      tipo,
      html: result.html,
      filename: buildPdfFilename(tipo, result.subtitle),
    };
    printRoot.innerHTML = result.html;
    renderModalShell(backdrop, {
      title: meta.modalTitle,
      subtitle: result.subtitle,
      ready: true,
      bodyHtml: `<div style="width:100%; display:flex; justify-content:center;">${result.html}</div>`,
    });
  } catch (error) {
    if (isAbortError(error) || signal.aborted) {
      return;
    }

    printRoot.innerHTML = '';
    renderModalShell(backdrop, {
      title: meta.modalTitle,
      subtitle: 'Não foi possível preparar a prévia',
      ready: false,
      bodyHtml: `
        <div class="error-banner" style="width:100%; max-width:620px;">
          <span>${escapeHtml(error?.message || 'Erro ao preparar o relatório A4.')}</span>
          <button type="button" class="neo-btn neo-btn--sm neo-btn--gold" data-pdf-retry-btn>
            Tentar novamente
          </button>
        </div>
      `,
    });

    backdrop.querySelector('[data-pdf-retry-btn]')?.addEventListener('click', () => {
      if (lastPreviewContext) {
        openPdfReportPreview(lastPreviewContext.tipo, lastPreviewContext.context);
      }
    });
  }
}

/**
 * Gera e baixa diretamente o arquivo .pdf A4 (sem abrir diálogo de impressão).
 * @param {'resumido' | 'detalhado' | 'comparativo' | 'municipio' | 'ficha-ob' | 'completo'} tipo
 * @param {object} [context={}]
 * @param {HTMLButtonElement} [buttonEl=null]
 */
export async function downloadPdfReport(tipo, context = {}, buttonEl = null) {
  if (!TIPOS_RELATORIO_PDF.includes(tipo)) return;
  const controller = new AbortController();
  const { signal } = controller;
  const originalLabel = buttonEl ? buttonEl.textContent : '';
  if (buttonEl) {
    buttonEl.disabled = true;
    buttonEl.textContent = 'Gerando PDF...';
  }

  try {
    let result;
    if (tipo === 'resumido') {
      result = await generatePdfResumido(context, signal);
    } else if (tipo === 'detalhado') {
      result = await generatePdfDetalhado(context, signal);
    } else if (tipo === 'comparativo') {
      result = await generatePdfComparativo(context, signal);
    } else if (tipo === 'municipio') {
      result = await generatePdfMunicipio(context, signal);
    } else if (tipo === 'ficha-ob') {
      result = await generatePdfFichaOb(context, signal);
    } else if (tipo === 'completo') {
      result = await generatePdfCompleto(context, signal);
    }
    if (!result?.html) return;

    const printRoot = ensurePrintRoot();
    printRoot.innerHTML = result.html;
    const filename = buildPdfFilename(tipo, result.subtitle);
    await downloadRenderedPdf({ html: result.html, tipo, filename });
  } finally {
    if (buttonEl) {
      buttonEl.disabled = false;
      buttonEl.textContent = originalLabel;
    }
  }
}

/**
 * Fecha a prévia do relatório PDF, limpa #pdf-print-root e restaura o estado.
 */
export function closePdfReportPreview() {
  if (activeAbortController) {
    activeAbortController.abort();
    activeAbortController = null;
  }

  document.body.classList.remove('is-printing-pdf');

  const backdrop = document.getElementById('pdf-preview-modal');
  if (backdrop) {
    backdrop.classList.remove('is-open');
    backdrop.setAttribute('aria-hidden', 'true');
    backdrop.innerHTML = '';
  }

  const printRoot = document.getElementById('pdf-print-root');
  if (printRoot) {
    printRoot.innerHTML = '';
  }

  if (activeEscHandler) {
    document.removeEventListener('keydown', activeEscHandler);
    activeEscHandler = null;
  }

  fecharRelatorioPdf();
}
