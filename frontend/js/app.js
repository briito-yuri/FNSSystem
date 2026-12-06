/**
 * Orquestrador principal do Front-End FNS Repasses (Alagoas) — V7.1.6.
 * Conecta estado reativo, cabeçalho/abas fichário/bottom-nav mobile, 5 views,
 * 2 modais (Card do Mês + 11 Filtros Avançados FNS), Bandeira animada e 5 PDFs A4.
 */

import {
  FUNDO_ESTADUAL_AL,
  MUNICIPIOS_ALAGOAS,
} from './alagoas-map-data.js';
import {
  getAtualizacoes,
  getFontes,
  getOpcoes,
  getSaude,
  isAbortError,
} from './api.js';
import { initAlagoasFlagCanvas } from './charts.js';
import {
  escapeHtml,
  formatDataBr,
  formatInteger,
  formatModalidade,
  formatPeriodoPorExtenso,
} from './formatters.js';
import {
  enhanceNeoPeriodPickers,
  enhanceNeoSelects,
} from './neo-controls.js';
import {
  closePdfReportPreview,
  downloadPdfReport,
  openPdfReportPreview,
} from './reports-pdf.js';
import {
  CHAVES_FILTROS_ARRAY,
  fecharTodosModais,
  getFiltrosParaApi,
  getState,
  initHashSync,
  resetFiltros,
  setAbaAtiva,
  setFiltrosGlobais,
  subscribe,
} from './state.js';
import { getLastComparativoSnapshot, renderComparativoView } from './views/comparativo.js';
import { renderFontesPdfView } from './views/fontes-pdf.js';
import { getLastLancamentosSnapshot, renderLancamentosView } from './views/lancamentos.js';
import {
  fecharModaisPorEscape,
  renderCardMesModal,
  renderFiltrosAvancadosModal,
} from './views/modais.js';
import { getLastMunicipioSnapshot, renderMunicipioView } from './views/municipio.js';
import { getLastOverviewSnapshot, renderVisaoGeralView } from './views/visao-geral.js';

const CHIP_LABELS = Object.freeze({
  municipio: 'Território',
  tipoConsulta: 'Modalidade',
  bloco: 'Bloco',
  tipoRepasse: 'Tipo de repasse',
  busca: 'Busca',
  componente: 'Componente',
  acao: 'Ação',
  documento: 'CPF/CNPJ/UG',
  entidade: 'Entidade',
  esfera: 'Esfera',
  processo: 'Processo',
  proposta: 'Proposta',
  portaria: 'Portaria',
  ordemBancaria: 'Ordem Bancária',
  dataObDe: 'Data OB inicial',
  dataObAte: 'Data OB final',
});

let cachedOpcoes = {
  fundoEstadual: { codigo: FUNDO_ESTADUAL_AL.codigo, nome: FUNDO_ESTADUAL_AL.nome },
  municipios: MUNICIPIOS_ALAGOAS.map((m) => ({ codigo: m.codigoIbge, nome: m.nome })),
  tiposConsulta: [
    { id: 2, nome: 'Fundo a Fundo' },
    { id: 3, nome: 'Outros Pagamentos' },
  ],
  blocos: [],
  tiposRepasse: [],
  componentes: [],
  acoes: [],
  esferas: ['ESTADUAL', 'MUNICIPAL', 'FEDERAL', 'PRIVADA', 'PARTICULAR'],
};

let cachedFontes = null;
let lastSelectedRepasse = null;
let currentSyncSituacao = null;
let flagCleanup = null;

/* ============================================================================
 * Toast & Banners de Conexão
 * ============================================================================ */

function showToast(message, tone = 'pos', durationMs = 3600) {
  const container = document.getElementById('toast-container');
  if (!container || !message) return;

  const toast = document.createElement('div');
  const toneClass =
    tone === 'neg' ? 'neo-toast--neg' : tone === 'gold' ? 'neo-toast--gold' : 'neo-toast--pos';
  toast.className = `neo-toast ${toneClass}`;
  toast.setAttribute('role', 'status');
  toast.textContent = message;

  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(8px)';
    toast.style.transition = 'opacity 180ms ease, transform 180ms ease';
    setTimeout(() => toast.remove(), 200);
  }, durationMs);
}

function setApiOnlineState(isOnline, errorMessage = '') {
  const banner = document.getElementById('api-offline-banner');
  const msgEl = document.getElementById('api-offline-message');
  const desktopPill = document.getElementById('header-status-desktop');
  const mobilePill = document.getElementById('header-status-mobile');

  if (banner) {
    banner.classList.toggle('hidden', isOnline);
  }
  if (!isOnline && msgEl && errorMessage) {
    msgEl.textContent = errorMessage;
  }

  if (desktopPill) {
    desktopPill.className = `neo-pill ${isOnline ? 'neo-pill--pos' : 'neo-pill--neg'} app-brand__offline-desktop`;
    desktopPill.innerHTML = isOnline
      ? '<span class="status-dot"></span><span>Base local · Funciona sem internet</span>'
      : '<span class="status-dot status-dot--neg"></span><span>Serviço local desconectado</span>';
  }
  if (mobilePill) {
    mobilePill.className = `neo-pill ${isOnline ? 'neo-pill--pos' : 'neo-pill--neg'} app-offline-pill-mobile`;
    mobilePill.innerHTML = isOnline
      ? '<span class="status-dot"></span><span>Sem internet</span>'
      : '<span class="status-dot status-dot--neg"></span><span>Desconectado</span>';
  }
}

/* ============================================================================
 * Helpers de Contexto & Chips Removíveis
 * ============================================================================ */

function formatPeriodoAtual(filtros = getState().filtrosGlobais) {
  return formatPeriodoPorExtenso(filtros?.de, filtros?.ate);
}

function getMunicipioLabelByCode(code, opcoes = cachedOpcoes) {
  if (!code) return '';
  if (String(code).toUpperCase() === 'AL') return 'Fundo Estadual (AL)';
  const found = (opcoes?.municipios || []).find((m) => m.codigo === code);
  return found ? `${found.nome} (${found.codigo})` : String(code);
}

function renderActiveFilterChips(filtros, opcoes = cachedOpcoes) {
  if (!filtros) return '';
  const chips = [];

  for (const [key, label] of Object.entries(CHIP_LABELS)) {
    const val = filtros[key];
    if (Array.isArray(val)) {
      for (const item of val) {
        const display = key === 'tipoConsulta' ? formatModalidade(item) : item;
        chips.push({ key, value: item, text: `${label}: ${display}` });
      }
    } else if (typeof val === 'string' && val.trim() !== '') {
      let display = val.trim();
      if (key === 'municipio') display = getMunicipioLabelByCode(display, opcoes);
      if (key === 'dataObDe' || key === 'dataObAte') display = formatDataBr(display);
      chips.push({ key, value: val.trim(), text: `${label}: ${display}` });
    }
  }

  if (chips.length === 0) return '';

  return `
    <div class="active-filters-strip" aria-label="Filtros ativos">
      <span class="field-label" style="margin:0;">FILTROS ATIVOS (${chips.length}):</span>
      ${chips
        .map(
          (c) => `
        <span class="filter-chip">
          <span>${escapeHtml(c.text)}</span>
          <button
            type="button"
            class="filter-chip__remove"
            data-remove-chip-key="${escapeHtml(c.key)}"
            data-remove-chip-val="${escapeHtml(c.value)}"
            aria-label="Remover ${escapeHtml(c.text)}"
          >×</button>
        </span>
      `
        )
        .join('')}
      <button type="button" class="neo-btn neo-btn--sm neo-btn--tint" data-clear-all-chips>
        Limpar filtros
      </button>
    </div>
  `;
}

function updateHeaderContext() {
  const state = getState();
  const contextTextEl = document.getElementById('header-context-text');
  const mobileSubEl = document.getElementById('header-mobile-sub');
  const syncBtn = document.getElementById('header-sync-btn');

  let label = `${formatPeriodoAtual(state.filtrosGlobais)} · ${formatModalidade(state.filtrosGlobais.tipoConsulta)}`;

  if (currentSyncSituacao?.estado === 'EM_ANDAMENTO') {
    const sol = Number(currentSyncSituacao.periodosSolicitados || 0);
    const con = Number(currentSyncSituacao.periodosConsultados || 0);
    const pct = sol > 0 ? Math.round((con / sol) * 100) : 0;
    label = `Atualizando Portal FNS · ${pct}%`;
    if (syncBtn) {
      syncBtn.textContent = `↻ Sincronizando ${pct}%`;
    }
  } else {
    if (syncBtn) {
      syncBtn.textContent = '↻ Atualizar FNS';
    }
    if (state.abaAtiva === 'municipio') {
      const munLabel = getMunicipioLabelByCode(state.municipioDashboard);
      label = `${munLabel} · ${formatPeriodoAtual(state.filtrosGlobais)}`;
    } else if (state.abaAtiva === 'comparativo') {
      label =
        state.comparativo.modo === 'periodos'
          ? `Comparativo · Períodos`
          : `Comparativo · Municípios / AL`;
    } else if (state.abaAtiva === 'fontes') {
      label = 'Base Local · Cobertura & PDFs A4';
    }
  }

  if (contextTextEl) contextTextEl.textContent = label;
  if (mobileSubEl) mobileSubEl.textContent = label;
}

function updateHeaderBaseMeta(fontes) {
  const metaEl = document.getElementById('header-base-meta');
  if (!metaEl) return;
  const fns = fontes?.fnsMensal;
  if (!fns) {
    metaEl.textContent = 'Base local FNS Alagoas';
    return;
  }
  metaEl.textContent = `${formatInteger(fns.competencias)} meses · ${formatInteger(fns.quantidadeRepasses)} repasses`;
}

/* ============================================================================
 * Contexto compartilhado enviado às Views
 * ============================================================================ */

const appCtx = {
  getOpcoes: () => cachedOpcoes,
  getFontes: () => cachedFontes,
  getLastSelectedRepasse: () => lastSelectedRepasse,
  setLastSelectedRepasse: (linha) => {
    lastSelectedRepasse = linha;
  },
  formatPeriodoAtual,
  renderActiveFilterChips,
  showToast,
  updateHeaderSyncState: (situacao) => {
    currentSyncSituacao = situacao;
    updateHeaderContext();
  },
  refreshFontes: async () => {
    try {
      const fontes = await getFontes({ key: 'app-fontes' });
      cachedFontes = fontes;
      updateHeaderBaseMeta(fontes);
      return fontes;
    } catch {
      return cachedFontes;
    }
  },
  onApiError: (err) => {
    if (isAbortError(err)) return;
    if (err?.isNetworkError || err?.status === 502 || err?.status === 503) {
      setApiOnlineState(false, err.message);
    } else {
      showToast(err?.message || 'Ocorreu um erro ao consultar os dados.', 'neg');
    }
  },
  openPdf: (tipo, payload = {}) => {
    try {
      openPdfReportPreview(tipo, {
        ...payload,
        filtros: payload.filtros || getState().filtrosGlobais,
        fontes: cachedFontes,
        opcoes: cachedOpcoes,
      });
    } catch (err) {
      console.error('Erro ao abrir prévia de PDF:', err);
      showToast('Não foi possível abrir a prévia do relatório PDF.', 'neg');
    }
  },
  downloadPdf: async (tipo, payload = {}, buttonEl = null) => {
    try {
      await downloadPdfReport(
        tipo,
        {
          ...payload,
          filtros: payload.filtros || getState().filtrosGlobais,
          fontes: cachedFontes,
          opcoes: cachedOpcoes,
        },
        buttonEl
      );
      showToast('Arquivo PDF baixado com sucesso!', 'pos');
    } catch (err) {
      console.error('Erro ao baixar PDF:', err);
      showToast(err?.message || 'Não foi possível gerar o arquivo PDF.', 'neg');
    }
  },
};

/* ============================================================================
 * Navegação entre as 5 Abas e Renderização Reativa
 * ============================================================================ */

const PANEL_IDS = Object.freeze({
  'visao-geral': 'panel-visao-geral',
  municipio: 'panel-municipio',
  lancamentos: 'panel-lancamentos',
  comparativo: 'panel-comparativo',
  fontes: 'panel-fontes',
});

function syncTabChrome() {
  const aba = getState().abaAtiva;

  document.querySelectorAll('.folder-tab[data-tab]').forEach((btn) => {
    const active = btn.dataset.tab === aba;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  });

  document.querySelectorAll('.mobile-nav-item[data-tab]').forEach((btn) => {
    const active = btn.dataset.tab === aba;
    btn.classList.toggle('is-active', active);
    if (active) {
      btn.setAttribute('aria-current', 'page');
    } else {
      btn.removeAttribute('aria-current');
    }
  });

  for (const [key, panelId] of Object.entries(PANEL_IDS)) {
    const panel = document.getElementById(panelId);
    if (!panel) continue;
    const active = key === aba;
    panel.classList.toggle('is-active', active);
    panel.hidden = !active;
  }

  updateHeaderContext();
}

function enhanceControlsIn(root) {
  if (!root) return;
  try {
    enhanceNeoSelects?.(root);
    enhanceNeoPeriodPickers?.(root);
  } catch {
    // fallback silencioso aos controles nativos se necessário
  }
}

function renderActiveView() {
  const aba = getState().abaAtiva;
  const panel = document.getElementById(PANEL_IDS[aba]);
  if (!panel) return;

  if (aba === 'visao-geral') {
    renderVisaoGeralView(panel, appCtx);
  } else if (aba === 'municipio') {
    renderMunicipioView(panel, appCtx);
  } else if (aba === 'lancamentos') {
    renderLancamentosView(panel, appCtx);
  } else if (aba === 'comparativo') {
    renderComparativoView(panel, appCtx);
  } else if (aba === 'fontes') {
    renderFontesPdfView(panel, appCtx);
  }
  enhanceControlsIn(panel);
}

function renderModals() {
  const cardModal = document.getElementById('modal-card-mes');
  const advModal = document.getElementById('modal-filtros-avancados');
  renderCardMesModal(cardModal, appCtx);
  renderFiltrosAvancadosModal(advModal, appCtx);
  enhanceControlsIn(cardModal);
  enhanceControlsIn(advModal);
}

async function refreshDynamicOpcoes() {
  try {
    const f = getFiltrosParaApi();
    // Contextualiza blocos, componentes, ações e esferas ao recorte de período/território/modalidade
    const opcoesParams = {};
    if (f.de) opcoesParams.de = f.de;
    if (f.ate) opcoesParams.ate = f.ate;
    if (f.municipio) opcoesParams.municipio = f.municipio;
    if (f.tipoConsulta) opcoesParams.tipoConsulta = f.tipoConsulta;

    const resp = await getOpcoes(opcoesParams, { key: 'app-opcoes' });
    if (resp && typeof resp === 'object') {
      cachedOpcoes = resp;
      if (getState().modais.filtrosAvancadosAberto) {
        renderFiltrosAvancadosModal(document.getElementById('modal-filtros-avancados'), appCtx);
      }
    }
  } catch (err) {
    if (!isAbortError(err)) {
      // Mantém opções em cache/fallback se falhar
    }
  }
}

/* ============================================================================
 * Bootstrap da Aplicação
 * ============================================================================ */

function initFlagAnimation() {
  const canvasEl = document.getElementById('al-flag-canvas');
  const fallbackEl = document.getElementById('al-flag-fallback');
  if (!canvasEl) return;

  try {
    if (typeof flagCleanup === 'function') flagCleanup();
    flagCleanup = initAlagoasFlagCanvas(canvasEl);
    if (fallbackEl) fallbackEl.classList.add('hidden');
  } catch {
    canvasEl.classList.add('hidden');
    if (fallbackEl) fallbackEl.classList.remove('hidden');
  }
}

function bindGlobalEvents() {
  // 5 Abas Fichário Desktop + 5 itens Bottom Nav Mobile
  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tab;
      if (target) {
        setAbaAtiva(target);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  });

  document.getElementById('brand-home-link')?.addEventListener('click', (e) => {
    e.preventDefault();
    setAbaAtiva('visao-geral');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  document.getElementById('header-sync-btn')?.addEventListener('click', () => {
    setAbaAtiva('fontes');
  });

  document.getElementById('header-context-pill')?.addEventListener('click', () => {
    const aba = getState().abaAtiva;
    if (aba === 'fontes') {
      setAbaAtiva('visao-geral');
    } else if (aba === 'visao-geral' || aba === 'lancamentos') {
      const firstInput = document.querySelector(`#${PANEL_IDS[aba]} input[type="month"]`);
      firstInput?.focus();
    }
  });

  const headerPdfBtn = document.getElementById('header-pdf-quick-btn');
  headerPdfBtn?.addEventListener('click', () => {
    const state = getState();
    if (state.abaAtiva === 'municipio') {
      appCtx.downloadPdf(
        'municipio',
        getLastMunicipioSnapshot() || { codigoMunicipio: state.municipioDashboard, filtros: state.filtrosGlobais },
        headerPdfBtn
      );
    } else if (state.abaAtiva === 'comparativo') {
      appCtx.downloadPdf(
        'comparativo',
        getLastComparativoSnapshot() || { comparativo: state.comparativo },
        headerPdfBtn
      );
    } else if (state.abaAtiva === 'lancamentos') {
      appCtx.downloadPdf(
        'detalhado',
        getLastLancamentosSnapshot() || { filtros: state.filtrosGlobais },
        headerPdfBtn
      );
    } else {
      appCtx.downloadPdf(
        'resumido',
        getLastOverviewSnapshot() || { filtros: state.filtrosGlobais },
        headerPdfBtn
      );
    }
  });

  document.getElementById('api-retry-btn')?.addEventListener('click', () => {
    bootstrapConnectivityAndData();
  });

  // Delegação para chips removíveis em qualquer aba
  document.getElementById('app-main')?.addEventListener('click', (event) => {
    const remBtn = event.target.closest('[data-remove-chip-key]');
    if (remBtn) {
      const key = remBtn.dataset.removeChipKey;
      const val = remBtn.dataset.removeChipVal;
      const cur = getState().filtrosGlobais;
      if (CHAVES_FILTROS_ARRAY.has(key)) {
        const nextArr = (cur[key] || []).filter((x) => x !== val);
        setFiltrosGlobais({ [key]: nextArr });
      } else {
        setFiltrosGlobais({ [key]: '' });
      }
      return;
    }

    if (event.target.closest('[data-clear-all-chips]')) {
      resetFiltros({ manterPeriodo: true, comPeriodoPadrao: true });
      showToast('Filtros limpos (período mantido).', 'gold');
    }
  });

  // Tecla Escape fecha modais e prévia PDF
  window.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    const pdfModal = document.getElementById('pdf-preview-modal');
    if (pdfModal?.classList.contains('is-open')) {
      try {
        closePdfReportPreview();
      } catch {
        pdfModal.classList.remove('is-open');
      }
      return;
    }
    const detailDrawer = document.getElementById('lanc-detail-panel');
    if (detailDrawer?.classList.contains('is-open')) {
      detailDrawer.classList.remove('is-open');
    }
    fecharModaisPorEscape();
  });
}

async function bootstrapConnectivityAndData() {
  try {
    await getSaude({ key: 'app-saude', timeoutMs: 8000 });
    setApiOnlineState(true);

    // Renderiza a aba ativa imediatamente sem bloquear pela carga de /api/opcoes
    renderActiveView();
    renderModals();

    const f = getState().filtrosGlobais;
    const opcoesParams = {};
    if (f.de) opcoesParams.de = f.de;
    if (f.ate) opcoesParams.ate = f.ate;

    const [fontes, opcoes, atualizacao] = await Promise.all([
      getFontes({ key: 'app-fontes' }).catch(() => null),
      getOpcoes(opcoesParams, { key: 'app-opcoes' }).catch(() => null),
      getAtualizacoes({ key: 'app-sync-boot' }).catch(() => null),
    ]);

    if (fontes) {
      cachedFontes = fontes;
      updateHeaderBaseMeta(fontes);
    }
    if (opcoes && typeof opcoes === 'object') {
      cachedOpcoes = opcoes;
      if (getState().modais?.filtrosAvancadosAberto) {
        renderModals();
      }
    }
    if (atualizacao) {
      currentSyncSituacao = atualizacao;
      updateHeaderContext();
    }
  } catch (err) {
    if (isAbortError(err)) return;
    setApiOnlineState(
      false,
      err?.message || 'Não foi possível conectar ao serviço local de dados. Verifique se o back-end está em execução.'
    );
    renderActiveView();
  }
}

function startApp() {
  initHashSync();
  initFlagAnimation();
  bindGlobalEvents();
  syncTabChrome();

  // Assinaturas reativas ao estado central
  subscribe(
    (_next, _prev, scopes) => {
      if (scopes.has('abaAtiva')) {
        syncTabChrome();
        renderActiveView();
        return;
      }

      const aba = getState().abaAtiva;

      if (scopes.has('filtrosGlobais')) {
        updateHeaderContext();
        refreshDynamicOpcoes();
        if (aba === 'visao-geral' || aba === 'municipio' || aba === 'lancamentos' || aba === 'fontes') {
          renderActiveView();
        }
      }

      if (scopes.has('municipioDashboard') && aba === 'municipio') {
        updateHeaderContext();
        renderActiveView();
      }

      if (scopes.has('lancamentos') && aba === 'lancamentos' && !scopes.has('filtrosGlobais')) {
        // Evita re-render total da lista quando apenas detalheId mudou
        const prevDetalhe = _prev?.lancamentos?.detalheId;
        const nextDetalhe = _next?.lancamentos?.detalheId;
        const onlyDetalheChanged =
          prevDetalhe !== nextDetalhe &&
          _prev?.lancamentos?.limite === _next?.lancamentos?.limite &&
          _prev?.lancamentos?.deslocamento === _next?.lancamentos?.deslocamento &&
          _prev?.lancamentos?.ordenarPor === _next?.lancamentos?.ordenarPor &&
          _prev?.lancamentos?.direcao === _next?.lancamentos?.direcao;

        if (!onlyDetalheChanged) {
          renderActiveView();
        }
      }

      if (scopes.has('comparativo') && aba === 'comparativo') {
        updateHeaderContext();
        renderActiveView();
      }

      if (scopes.has('modais')) {
        renderModals();
      }
    },
    null
  );

  bootstrapConnectivityAndData();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', startApp, { once: true });
} else {
  startApp();
}

window.addEventListener('beforeunload', () => {
  if (typeof flagCleanup === 'function') {
    flagCleanup();
  }
  fecharTodosModais();
});
