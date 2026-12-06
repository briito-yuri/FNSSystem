/**
 * Modais Oficiais FNS Repasses (Alagoas) — V7.1.6:
 * - Modal 06 · Card do Mês (#modal-card-mes): breakdown em 3 colunas ao clicar em qualquer mês da Evolução Mensal.
 * - Modal 07 · Filtros Avançados FNS (#modal-filtros-avancados): todos os 11 novos filtros do back-end.
 */

import {
  getCoberturaRecorte,
  getExportarCsvUrl,
  getRepasses,
  getResumo,
  getResumoMunicipios,
  isAbortError,
} from '../api.js';
import {
  EMPTY_DISPLAY,
  escapeHtml,
  formatCompetenciaPorExtenso,
  formatCurrencyCompact,
  formatCurrencyFromCentavos,
  formatDataBr,
  formatInteger,
  formatPercent,
  safeText,
} from '../formatters.js';
import {
  enhanceNeoPeriodPickers,
  enhanceNeoSelects,
} from '../neo-controls.js';
import {
  CHAVES_FILTROS_AVANCADOS,
  abrirDetalheLancamento,
  contarFiltrosAvancadosAtivos,
  drillDownParaLancamentos,
  fecharCardMes,
  fecharTodosModais,
  getFiltrosParaApi,
  getState,
  limparFiltrosAvancados,
  setAbaAtiva,
  setFiltrosAvancadosAberto,
  setFiltrosGlobais,
} from '../state.js';

const LABEL_FILTROS_AVANCADOS = Object.freeze({
  componente: 'Componente',
  acao: 'Ação',
  esfera: 'Esfera',
  documento: 'CPF/CNPJ/UG',
  entidade: 'Entidade',
  processo: 'Processo',
  proposta: 'Proposta',
  portaria: 'Portaria',
  ordemBancaria: 'Ordem Bancária',
  dataObDe: 'Data OB inicial',
  dataObAte: 'Data OB final',
});

function parseMultiInput(raw) {
  return String(raw ?? '')
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function sumTotais(rows = []) {
  let quantidade = 0;
  let liquidoCentavos = 0;
  let brutoCentavos = 0;
  let descontoCentavos = 0;
  let hasBruto = false;
  let hasDesc = false;

  for (const r of rows) {
    quantidade += Number(r.quantidade || 0);
    liquidoCentavos += Number(r.liquidoCentavos || 0);
    if (r.brutoCentavos !== null && r.brutoCentavos !== undefined) {
      brutoCentavos += Number(r.brutoCentavos);
      hasBruto = true;
    }
    if (r.descontoCentavos !== null && r.descontoCentavos !== undefined) {
      descontoCentavos += Number(r.descontoCentavos);
      hasDesc = true;
    }
  }
  return {
    quantidade,
    liquidoCentavos,
    brutoCentavos: hasBruto ? brutoCentavos : null,
    descontoCentavos: hasDesc ? descontoCentavos : null,
  };
}

/* ============================================================================
 * MODAL 06 · CARD DO MÊS (#modal-card-mes)
 * ============================================================================ */

let currentCardMesKey = null;
let cardMesActiveGroup = 'todos';

export function renderCardMesModal(container, ctx) {
  if (!container) return;
  const state = getState();
  const cardMes = state.modais.cardMes;

  if (!cardMes) {
    currentCardMesKey = null;
    container.classList.remove('is-open');
    container.setAttribute('aria-hidden', 'true');
    container.innerHTML = '';
    return;
  }

  const ano = Number(cardMes.ano || String(cardMes.competencia || '').slice(0, 4));
  const mes = Number(cardMes.mes || String(cardMes.competencia || '').slice(5, 7));
  const competencia = `${ano}-${String(mes).padStart(2, '0')}`;
  const municipioCtx = cardMes.municipio || state.filtrosGlobais.municipio || '';
  const reqKey = `${competencia}|${municipioCtx}`;

  container.classList.add('is-open');
  container.setAttribute('aria-hidden', 'false');

  if (currentCardMesKey === reqKey && container.dataset.loaded === reqKey) {
    return;
  }
  currentCardMesKey = reqKey;
  cardMesActiveGroup = 'todos';
  container.dataset.loaded = '';

  const mesExtenso = formatCompetenciaPorExtenso(competencia);

  container.innerHTML = `
    <div class="neo-modal" role="document">
      <div class="alagoas-tricolor-bar" aria-hidden="true"></div>
      <div class="neo-modal__header">
        <div class="neo-modal__title-wrap">
          <div class="neo-modal__kicker">★ MÊS SELECIONADO</div>
          <h2 id="modal-card-mes-title" class="neo-modal__title">
            Pagamentos que entraram em ${escapeHtml(mesExtenso)}
          </h2>
        </div>
        <button type="button" class="neo-modal__close" data-close-card-mes aria-label="Fechar janela">
          ✕ Fechar
        </button>
      </div>
      <div class="neo-modal__body neo-scroll">
        <div class="month-groups-grid">
          <div class="neo-skeleton neo-skeleton--card"></div>
          <div class="neo-skeleton neo-skeleton--card"></div>
          <div class="neo-skeleton neo-skeleton--card"></div>
        </div>
      </div>
    </div>
  `;

  bindCardMesClose(container);
  loadCardMesData(container, ctx, { ano, mes, competencia, municipioCtx, reqKey });
}

function bindCardMesClose(container) {
  container.onclick = (event) => {
    if (event.target === container || event.target.closest('[data-close-card-mes]')) {
      fecharCardMes();
    }
  };
}

async function loadCardMesData(container, ctx, { ano, mes, competencia, municipioCtx, reqKey }) {
  const baseFiltros = getFiltrosParaApi();
  delete baseFiltros.de;
  delete baseFiltros.ate;
  delete baseFiltros.tipoConsulta;
  delete baseFiltros.tipoRepasse;
  baseFiltros.ano = ano;
  baseFiltros.mes = mes;
  if (municipioCtx) {
    baseFiltros.municipio = municipioCtx;
  } else {
    delete baseFiltros.municipio;
  }

  const isSingleMuni = Boolean(municipioCtx && municipioCtx.toUpperCase() !== 'AL');
  const isOnlyAl = municipioCtx.toUpperCase() === 'AL';

  try {
    const [resumo, municipios, cobertura, repAl, repMun, repOutros] = await Promise.all([
      getResumo(baseFiltros, { key: 'modal-mes-resumo' }),
      getResumoMunicipios(baseFiltros, { key: 'modal-mes-municipios' }),
      getCoberturaRecorte({ ano, mes }, { key: 'modal-mes-cobertura' }),
      isSingleMuni
        ? Promise.resolve({ itens: [], total: 0 })
        : getRepasses(
            { ...baseFiltros, municipio: 'AL', tipoConsulta: ['2'], ordenarPor: 'liquido', direcao: 'desc', limite: 5 },
            { key: 'modal-mes-al' }
          ),
      isOnlyAl
        ? Promise.resolve({ itens: [], total: 0 })
        : getRepasses(
            {
              ...baseFiltros,
              tipoConsulta: ['2'],
              tipoRepasse: ['MUNICIPAL'],
              ordenarPor: 'liquido',
              direcao: 'desc',
              limite: 5,
            },
            { key: 'modal-mes-mun' }
          ),
      getRepasses(
        { ...baseFiltros, tipoConsulta: ['3'], ordenarPor: 'liquido', direcao: 'desc', limite: 5 },
        { key: 'modal-mes-outros' }
      ),
    ]);

    if (currentCardMesKey !== reqKey) return;

    const rows = Array.isArray(resumo) ? resumo : [];
    const totalGeral = sumTotais(rows);

    const rowsEstadual = rows.filter(
      (r) => Number(r.tipoConsulta) === 2 && String(r.tipoRepasse || '').toUpperCase() === 'ESTADUAL'
    );
    const rowsMunicipal = rows.filter(
      (r) => Number(r.tipoConsulta) === 2 && String(r.tipoRepasse || '').toUpperCase() !== 'ESTADUAL'
    );
    const rowsOutros = rows.filter((r) => Number(r.tipoConsulta) === 3);

    const totEstadual = sumTotais(rowsEstadual);
    const totMunicipal = sumTotais(rowsMunicipal);
    const totOutros = sumTotais(rowsOutros);

    const semBlocoOutrosQtd = rowsOutros
      .filter((r) => String(r.bloco || '').toLowerCase().includes('sem bloco'))
      .reduce((acc, r) => acc + Number(r.quantidade || 0), 0);

    const topDestinos = (Array.isArray(municipios) ? municipios : []).slice(0, 5);
    const faltantes = Array.isArray(cobertura?.faltantes) ? cobertura.faltantes : [];

    container.dataset.loaded = reqKey;
    renderCardMesContent(container, ctx, {
      ano,
      mes,
      competencia,
      municipioCtx,
      totalGeral,
      totEstadual,
      totMunicipal,
      totOutros,
      semBlocoOutrosQtd,
      repAl: repAl || { itens: [], total: 0 },
      repMun: repMun || { itens: [], total: 0 },
      repOutros: repOutros || { itens: [], total: 0 },
      topDestinos,
      faltantes,
      baseFiltros,
    });
  } catch (err) {
    if (isAbortError(err)) return;
    container.innerHTML = `
      <div class="neo-modal" role="document">
        <div class="neo-modal__header">
          <div class="neo-modal__title-wrap">
            <div class="neo-modal__kicker">★ MÊS SELECIONADO</div>
            <h2 id="modal-card-mes-title" class="neo-modal__title">${escapeHtml(formatCompetenciaPorExtenso(competencia))}</h2>
          </div>
          <button type="button" class="neo-modal__close" data-close-card-mes>✕ Fechar</button>
        </div>
        <div class="neo-modal__body">
          <div class="error-banner">
            <div>
              <strong>Não foi possível carregar o detalhamento do mês.</strong>
              <span>${escapeHtml(err.message || 'Erro ao consultar a base local.')}</span>
            </div>
          </div>
        </div>
      </div>
    `;
    bindCardMesClose(container);
  }
}

function renderPayItem(linha) {
  const rep = linha.repasse || {};
  const det = rep.detalhes || {};
  const ob = safeText(det.numeroOrdemBancaria, '');
  const title = ob
    ? `${safeText(rep.municipio)} · OB ${ob}`
    : `${safeText(det.entidade || rep.municipio)} · #${linha.id}`;
  const sub = `${safeText(rep.bloco)} · ${formatDataBr(det.dataOrdemBancaria)}`;

  return `
    <button type="button" class="month-pay-item" data-open-repasse-id="${linha.id}" title="Abrir detalhe completo do pagamento">
      <div class="month-pay-item__info">
        <div class="month-pay-item__name truncate">${escapeHtml(title)}</div>
        <div class="month-pay-item__meta truncate">${escapeHtml(sub)}</div>
      </div>
      <div class="month-pay-item__val tabular-nums">${escapeHtml(formatCurrencyFromCentavos(rep.liquidoCentavos))}</div>
    </button>
  `;
}

function renderCardMesContent(container, ctx, data) {
  const {
    competencia,
    municipioCtx,
    totalGeral,
    totEstadual,
    totMunicipal,
    totOutros,
    semBlocoOutrosQtd,
    repAl,
    repMun,
    repOutros,
    topDestinos,
    faltantes,
    baseFiltros,
  } = data;

  const mesExtenso = formatCompetenciaPorExtenso(competencia);
  const share = (part) =>
    totalGeral.liquidoCentavos > 0 ? formatPercent((part / totalGeral.liquidoCentavos) * 100, { decimals: 1 }) : '0,0%';

  const csvUrl = getExportarCsvUrl({
    ...baseFiltros,
    ordenarPor: 'liquido',
    direcao: 'desc',
  });

  const coverageText =
    faltantes.length === 0
      ? `✓ ${mesExtenso}: 100% coberto · 0 ausentes`
      : `⚠ ${mesExtenso}: ${faltantes.length} modalidade(s) ainda não importada(s) na base local`;

  const renderGroupColumn = (groupKey, modifier, kicker, title, tot, note, repData, extraNote = '') => {
    const isHidden = cardMesActiveGroup !== 'todos' && cardMesActiveGroup !== groupKey;
    const itens = Array.isArray(repData.itens) ? repData.itens : [];
    const remaining = Math.max(0, Number(tot.quantidade || 0) - itens.length);
    return `
      <div class="month-group-col ${modifier} ${isHidden ? 'hidden' : ''}" data-month-col="${groupKey}">
        <div class="month-group-col__head">
          <div>
            <div class="font-mono" style="font-size:10px;opacity:.85;text-transform:uppercase;letter-spacing:.05em;">${escapeHtml(kicker)}</div>
            <div class="month-group-col__title">${escapeHtml(title)}</div>
          </div>
          <span class="neo-badge neo-badge--navy tabular-nums">${escapeHtml(formatInteger(tot.quantidade))} pag.</span>
        </div>
        <div class="month-group-col__body">
          <div class="month-group-col__total tabular-nums">${escapeHtml(formatCurrencyFromCentavos(tot.liquidoCentavos))}</div>
          <div class="text-muted" style="font-size:11.5px;margin-bottom:8px;">
            ${escapeHtml(note)} · <strong class="tabular-nums">${escapeHtml(share(tot.liquidoCentavos))}</strong> do mês
          </div>
          ${
            itens.length > 0
              ? itens.map(renderPayItem).join('')
              : `<div class="text-muted" style="font-size:12px;padding:12px 0;">Nenhum pagamento neste grupo para o recorte.</div>`
          }
          ${
            remaining > 0
              ? `<div class="month-group-col__more">+ ${escapeHtml(formatInteger(remaining))} demais pagamentos neste grupo</div>`
              : ''
          }
          ${
            extraNote
              ? `<div class="sem-bloco-callout" style="margin-top:8px;"><span>${escapeHtml(extraNote)}</span></div>`
              : ''
          }
        </div>
      </div>
    `;
  };

  container.innerHTML = `
    <div class="neo-modal" role="document">
      <div class="alagoas-tricolor-bar" aria-hidden="true"></div>
      <div class="neo-modal__header">
        <div class="neo-modal__title-wrap">
          <div class="neo-modal__kicker">★ MÊS SELECIONADO${municipioCtx ? ` · ${escapeHtml(municipioCtx)}` : ''}</div>
          <h2 id="modal-card-mes-title" class="neo-modal__title">
            Pagamentos que entraram em ${escapeHtml(mesExtenso)}
          </h2>
          <div class="tabular-nums" style="font-size:13px;color:var(--al-blue-light);margin-top:4px;">
            Total líquido: <strong style="color:#fff;">${escapeHtml(formatCurrencyFromCentavos(totalGeral.liquidoCentavos))}</strong>
            · Bruto: ${escapeHtml(formatCurrencyFromCentavos(totalGeral.brutoCentavos))}
            · Descontos: ${escapeHtml(formatCurrencyFromCentavos(totalGeral.descontoCentavos))}
            · <strong>${escapeHtml(formatInteger(totalGeral.quantidade))}</strong> pagamentos
          </div>
        </div>
        <button type="button" class="neo-modal__close" data-close-card-mes aria-label="Fechar janela">
          ✕ Fechar
        </button>
      </div>

      <div class="neo-modal__subbar">
        <div class="modalidade-pills" role="group" aria-label="Filtrar grupos do mês">
          <button type="button" class="filter-pill ${cardMesActiveGroup === 'todos' ? 'is-active' : ''}" data-month-group="todos">
            Todos os grupos (${escapeHtml(formatInteger(totalGeral.quantidade))})
          </button>
          <button type="button" class="filter-pill ${cardMesActiveGroup === 'estadual' ? 'is-active' : ''}" data-month-group="estadual">
            Fundo Estadual AL (${escapeHtml(formatInteger(totEstadual.quantidade))} · ${escapeHtml(formatCurrencyCompact(totEstadual.liquidoCentavos))})
          </button>
          <button type="button" class="filter-pill ${cardMesActiveGroup === 'municipal' ? 'is-active' : ''}" data-month-group="municipal">
            Municípios (${escapeHtml(formatInteger(totMunicipal.quantidade))} · ${escapeHtml(formatCurrencyCompact(totMunicipal.liquidoCentavos))})
          </button>
          <button type="button" class="filter-pill ${cardMesActiveGroup === 'outros' ? 'is-active' : ''}" data-month-group="outros">
            Outros Pagamentos (${escapeHtml(formatInteger(totOutros.quantidade))} · ${escapeHtml(formatCurrencyCompact(totOutros.liquidoCentavos))})
          </button>
        </div>
      </div>

      <div class="neo-modal__body neo-scroll">
        <div class="month-groups-grid">
          ${renderGroupColumn(
            'estadual',
            'month-group-col--state',
            '01 · Fundo a Fundo · Esfera Estadual',
            'Fundo Estadual de Saúde (AL)',
            totEstadual,
            'Separado de Maceió (2704302)',
            repAl
          )}
          ${renderGroupColumn(
            'municipal',
            'month-group-col--muni',
            '02 · Fundo a Fundo · Esfera Municipal',
            'Municípios de Alagoas (102)',
            totMunicipal,
            'Fundos municipais de saúde',
            repMun
          )}
          ${renderGroupColumn(
            'outros',
            'month-group-col--outros',
            '03 · Outros Pagamentos · Empresas e Pessoas',
            'Outros Pagamentos Diretos',
            totOutros,
            'Pagamentos diretos e convênios',
            repOutros,
            semBlocoOutrosQtd > 0
              ? `Inclui ${formatInteger(semBlocoOutrosQtd)} registro(s) em "Sem bloco informado pelo FNS".`
              : ''
          )}
        </div>

        ${
          topDestinos.length > 0 && !municipioCtx
            ? `
          <div class="neo-card neo-card--tint" style="padding:12px 14px;margin-top:14px;">
            <div style="font-size:11px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:var(--ink-muted);margin-bottom:8px;">
              Principais destinos em ${escapeHtml(mesExtenso)} (AL separado de Maceió)
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:8px;">
              ${topDestinos
                .map(
                  (d, idx) => `
                <span class="neo-badge ${d.codigoMunicipio === 'AL' ? 'neo-badge--gold-soft' : 'neo-badge--blue-soft'} tabular-nums">
                  #${idx + 1} ${escapeHtml(d.codigoMunicipio === 'AL' ? 'Fundo Estadual (AL)' : d.municipio)}: ${escapeHtml(formatCurrencyCompact(d.liquidoCentavos))}
                </span>
              `
                )
                .join('')}
            </div>
          </div>
        `
            : ''
        }
      </div>

      <div class="neo-modal__footer">
        <div class="${faltantes.length === 0 ? 'text-pos' : 'text-neg'}" style="font-size:12px;font-weight:700;">
          ${escapeHtml(coverageText)}
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;">
          <a href="${escapeHtml(csvUrl)}" class="neo-btn neo-btn--sm" download>
            ↓ Exportar CSV do Mês
          </a>
          <button type="button" class="neo-btn neo-btn--sm neo-btn--gold" data-drilldown-mes>
            Abrir Lançamentos deste Mês →
          </button>
        </div>
      </div>
    </div>
  `;

  container.onclick = (event) => {
    if (event.target === container || event.target.closest('[data-close-card-mes]')) {
      fecharCardMes();
      return;
    }

    const groupBtn = event.target.closest('[data-month-group]');
    if (groupBtn) {
      cardMesActiveGroup = groupBtn.dataset.monthGroup || 'todos';
      container.querySelectorAll('[data-month-group]').forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.monthGroup === cardMesActiveGroup);
      });
      container.querySelectorAll('[data-month-col]').forEach((col) => {
        const show = cardMesActiveGroup === 'todos' || col.dataset.monthCol === cardMesActiveGroup;
        col.classList.toggle('hidden', !show);
      });
      return;
    }

    const payBtn = event.target.closest('[data-open-repasse-id]');
    if (payBtn) {
      const id = Number(payBtn.dataset.openRepasseId);
      if (Number.isInteger(id) && id > 0) {
        fecharCardMes();
        setFiltrosGlobais({ de: competencia, ate: competencia, ...(municipioCtx ? { municipio: municipioCtx } : {}) });
        abrirDetalheLancamento(id);
        setAbaAtiva('lancamentos');
      }
      return;
    }

    if (event.target.closest('[data-drilldown-mes]')) {
      drillDownParaLancamentos({
        de: competencia,
        ate: competencia,
        ...(municipioCtx ? { municipio: municipioCtx } : {}),
      });
    }
  };
}

/* ============================================================================
 * MODAL 07 · FILTROS AVANÇADOS FNS (11 FILTROS DEDICADOS)
 * ============================================================================ */

let draftAdv = null;

function createDraftFromState() {
  const f = getState().filtrosGlobais;
  return {
    componente: [...(f.componente || [])],
    acao: [...(f.acao || [])],
    esfera: [...(f.esfera || [])],
    documento: [...(f.documento || [])],
    entidade: f.entidade || '',
    processo: [...(f.processo || [])],
    proposta: [...(f.proposta || [])],
    portaria: [...(f.portaria || [])],
    ordemBancaria: [...(f.ordemBancaria || [])],
    dataObDe: f.dataObDe || '',
    dataObAte: f.dataObAte || '',
  };
}

export function renderFiltrosAvancadosModal(container, ctx) {
  if (!container) return;
  const state = getState();
  const aberto = state.modais.filtrosAvancadosAberto;

  if (!aberto) {
    draftAdv = null;
    container.classList.remove('is-open');
    container.setAttribute('aria-hidden', 'true');
    container.innerHTML = '';
    return;
  }

  if (!draftAdv) {
    draftAdv = createDraftFromState();
  }

  container.classList.add('is-open');
  container.setAttribute('aria-hidden', 'false');

  const opcoes = ctx.getOpcoes() || {};
  const componentesDisponiveis = Array.isArray(opcoes.componentes) ? opcoes.componentes : [];
  const esferasDisponiveis = Array.isArray(opcoes.esferas) && opcoes.esferas.length > 0
    ? opcoes.esferas
    : ['ESTADUAL', 'MUNICIPAL', 'FEDERAL', 'PRIVADA', 'PARTICULAR'];
  const acoesDisponiveis = Array.isArray(opcoes.acoes) ? opcoes.acoes : [];

  const activeChips = [];
  for (const key of CHAVES_FILTROS_AVANCADOS) {
    const val = draftAdv[key];
    if (Array.isArray(val)) {
      for (const item of val) {
        activeChips.push({ key, value: item, label: `${LABEL_FILTROS_AVANCADOS[key]}: ${item}` });
      }
    } else if (val) {
      const displayVal = key === 'dataObDe' || key === 'dataObAte' ? formatDataBr(val) : val;
      activeChips.push({ key, value: val, label: `${LABEL_FILTROS_AVANCADOS[key]}: ${displayVal}` });
    }
  }

  const totalAtivos = contarFiltrosAvancadosAtivos(draftAdv);

  container.innerHTML = `
    <div class="neo-modal" role="document">
      <div class="neo-modal__header">
        <div class="neo-modal__title-wrap">
          <div class="neo-modal__kicker">⚙ PESQUISA DETALHADA · 11 FILTROS DEDICADOS</div>
          <h2 id="modal-filtros-avancados-title" class="neo-modal__title">Filtros Avançados de Pesquisa FNS</h2>
          <div style="font-size:12px;color:var(--al-blue-light);margin-top:3px;">
            Combine múltiplos valores do mesmo campo (OU) e entre campos diferentes (E)
          </div>
        </div>
        <button type="button" class="neo-modal__close" data-close-adv aria-label="Fechar filtros avançados">
          ✕ Fechar
        </button>
      </div>

      <div class="neo-modal__subbar">
        <div class="active-filters-strip" style="flex:1;">
          <span class="field-label" style="margin:0;">FILTROS ATIVOS (${totalAtivos}):</span>
          ${
            activeChips.length > 0
              ? activeChips
                  .map(
                    (c) => `
                  <span class="filter-chip">
                    <span>${escapeHtml(c.label)}</span>
                    <button
                      type="button"
                      class="filter-chip__remove"
                      data-remove-adv-key="${escapeHtml(c.key)}"
                      data-remove-adv-val="${escapeHtml(c.value)}"
                      aria-label="Remover filtro ${escapeHtml(c.label)}"
                    >×</button>
                  </span>
                `
                  )
                  .join('')
              : `<span class="text-muted" style="font-size:12px;">Nenhum filtro avançado aplicado.</span>`
          }
        </div>
        ${
          activeChips.length > 0
            ? `<button type="button" class="neo-btn neo-btn--sm neo-btn--tint" data-clear-adv-draft>Limpar todos</button>`
            : ''
        }
      </div>

      <form id="adv-filters-form" class="neo-modal__body neo-scroll">
        <div class="adv-filters-grid">
          <!-- Coluna 01 · Classificação FNS -->
          <div class="adv-filter-col adv-filter-col--sus">
            <div class="adv-filter-col__head">01 · CLASSIFICAÇÃO FNS (OPÇÕES DINÂMICAS)</div>
            <div class="adv-filter-col__body">
              <div class="field-group">
                <label class="field-label">GRUPO / COMPONENTE (MÚLTIPLA ESCOLHA)</label>
                <div class="adv-chip-group">
                  ${
                    componentesDisponiveis.length > 0
                      ? componentesDisponiveis
                          .slice(0, 14)
                          .map((comp) => {
                            const active = draftAdv.componente.includes(comp);
                            return `
                              <button
                                type="button"
                                class="adv-toggle-chip ${active ? 'is-active' : ''}"
                                data-toggle-adv-array="componente"
                                data-toggle-adv-val="${escapeHtml(comp)}"
                              >${active ? '✓ ' : ''}${escapeHtml(comp)}</button>
                            `;
                          })
                          .join('')
                      : `<span class="text-muted" style="font-size:12px;">Sem componentes listados neste recorte.</span>`
                  }
                </div>
                <input
                  type="text"
                  class="neo-input"
                  name="componenteExtra"
                  list="datalist-componentes"
                  placeholder="Ou digite componente(s) separados por vírgula…"
                  value="${escapeHtml(draftAdv.componente.filter((c) => !componentesDisponiveis.slice(0, 14).includes(c)).join(', '))}"
                />
                <datalist id="datalist-componentes">
                  ${componentesDisponiveis.map((c) => `<option value="${escapeHtml(c)}"></option>`).join('')}
                </datalist>
              </div>

              <div class="field-group">
                <label class="field-label" for="adv-acao">AÇÃO DETALHADA (CÓDIGO OU NOME)</label>
                <input
                  id="adv-acao"
                  type="text"
                  class="neo-input"
                  name="acao"
                  list="datalist-acoes"
                  placeholder="Ex.: 61659, 62113 ou Vigilância Sanitária (separe por vírgula)"
                  value="${escapeHtml(draftAdv.acao.join(', '))}"
                />
                <datalist id="datalist-acoes">
                  ${acoesDisponiveis
                    .slice(0, 180)
                    .map((a) => {
                      const val = a.codigo ? `${a.codigo}` : a.nome;
                      const lbl = a.codigo ? `${a.codigo} — ${a.nome}` : a.nome;
                      return `<option value="${escapeHtml(val)}">${escapeHtml(lbl)}</option>`;
                    })
                    .join('')}
                </datalist>
                ${
                  acoesDisponiveis.length > 0
                    ? `
                  <div class="adv-chip-group" style="margin-top:4px;">
                    ${acoesDisponiveis
                      .slice(0, 4)
                      .map((a) => {
                        const codeOrName = a.codigo || a.nome;
                        const shortLbl = a.codigo
                          ? `${a.codigo} · ${a.nome.slice(0, 26)}${a.nome.length > 26 ? '…' : ''}`
                          : a.nome.slice(0, 32);
                        const active = draftAdv.acao.includes(codeOrName);
                        return `
                          <button
                            type="button"
                            class="adv-toggle-chip ${active ? 'is-active' : ''}"
                            data-toggle-adv-array="acao"
                            data-toggle-adv-val="${escapeHtml(codeOrName)}"
                            title="${escapeHtml(a.nome)}"
                          >${active ? '✓ ' : ''}${escapeHtml(shortLbl)}</button>
                        `;
                      })
                      .join('')}
                  </div>
                `
                    : ''
                }
              </div>

              <div class="field-group">
                <label class="field-label">ESFERA ADMINISTRATIVA (UMA OU MAIS)</label>
                <div class="adv-chip-group">
                  ${esferasDisponiveis
                    .map((esf) => {
                      const active = draftAdv.esfera.includes(esf);
                      return `
                        <button
                          type="button"
                          class="adv-toggle-chip adv-toggle-chip--gold ${active ? 'is-active' : ''}"
                          data-toggle-adv-array="esfera"
                          data-toggle-adv-val="${escapeHtml(esf)}"
                        >${active ? '✓ ' : ''}${escapeHtml(esf)}</button>
                      `;
                    })
                    .join('')}
                </div>
                <span class="text-muted" style="font-size:11px;">
                  Opções contextualizadas conforme o período e território selecionados.
                </span>
              </div>
            </div>
          </div>

          <!-- Coluna 02 · Beneficiário & Documentação -->
          <div class="adv-filter-col adv-filter-col--benef">
            <div class="adv-filter-col__head">02 · BENEFICIÁRIO &amp; DOCUMENTAÇÃO</div>
            <div class="adv-filter-col__body">
              <div class="field-group">
                <label class="field-label" for="adv-documento">CPF / CNPJ / UG DO BENEFICIÁRIO</label>
                <input
                  id="adv-documento"
                  type="text"
                  class="neo-input font-mono"
                  name="documento"
                  placeholder="Ex.: 11.659.171/0001-43 (vários separados por vírgula)"
                  value="${escapeHtml(draftAdv.documento.join(', '))}"
                />
                <span class="text-muted" style="font-size:11px;">Aceita com ou sem pontuação (. / -).</span>
              </div>

              <div class="field-group">
                <label class="field-label" for="adv-entidade">NOME / RAZÃO SOCIAL DA ENTIDADE</label>
                <input
                  id="adv-entidade"
                  type="text"
                  class="neo-input"
                  name="entidade"
                  placeholder="Ex.: FUNDO ESTADUAL DE SAUDE"
                  value="${escapeHtml(draftAdv.entidade)}"
                />
                <span class="text-muted" style="font-size:11px;">Busca parcial insensível a acentos e maiúsculas.</span>
              </div>

              <div class="field-group">
                <label class="field-label" for="adv-processo">NÚMERO DO PROCESSO</label>
                <input
                  id="adv-processo"
                  type="text"
                  class="neo-input font-mono"
                  name="processo"
                  placeholder="Ex.: 25000.114149/2025-62"
                  value="${escapeHtml(draftAdv.processo.join(', '))}"
                />
                <span class="text-muted" style="font-size:11px;">Aceita formatado ou apenas dígitos.</span>
              </div>

              <div class="field-group">
                <label class="field-label" for="adv-proposta">NÚMERO DA PROPOSTA / SUBPROJETO</label>
                <input
                  id="adv-proposta"
                  type="text"
                  class="neo-input font-mono"
                  name="proposta"
                  placeholder="Ex.: 11659.171000/1250-01"
                  value="${escapeHtml(draftAdv.proposta.join(', '))}"
                />
                <span class="text-muted" style="font-size:11px;">Aceita com ou sem pontuação (múltiplos separados por vírgula).</span>
              </div>
            </div>
          </div>

          <!-- Coluna 03 · Ordem Bancária, Portaria & Datas -->
          <div class="adv-filter-col adv-filter-col--ob">
            <div class="adv-filter-col__head">03 · ORDEM BANCÁRIA, PORTARIA &amp; DATAS</div>
            <div class="adv-filter-col__body">
              <div class="field-group">
                <label class="field-label" for="adv-ob">NÚMERO DA ORDEM BANCÁRIA (OB)</label>
                <input
                  id="adv-ob"
                  type="text"
                  class="neo-input font-mono"
                  name="ordemBancaria"
                  placeholder="Ex.: 026333, 805483 ou B81049"
                  value="${escapeHtml(draftAdv.ordemBancaria.join(', '))}"
                />
                <span class="text-muted" style="font-size:11px;">Informe várias OBs separadas por vírgula (OU).</span>
              </div>

              <div class="field-group">
                <label class="field-label" for="adv-portaria">NÚMERO DA PORTARIA</label>
                <input
                  id="adv-portaria"
                  type="text"
                  class="neo-input font-mono"
                  name="portaria"
                  placeholder="Ex.: 6532, 6824 ou 3214/2009"
                  value="${escapeHtml(draftAdv.portaria.join(', '))}"
                />
                <span class="text-muted" style="font-size:11px;">Correspondência exata pelo número da portaria ministerial.</span>
              </div>

              <div class="field-group">
                <label class="field-label">INTERVALO DE DATA DA ORDEM BANCÁRIA</label>
                <div class="period-range-group">
                  <input
                    type="date"
                    class="neo-input font-mono"
                    name="dataObDe"
                    aria-label="Data inicial da Ordem Bancária"
                    value="${escapeHtml(draftAdv.dataObDe)}"
                  />
                  <span class="period-range-arrow" aria-hidden="true">→</span>
                  <input
                    type="date"
                    class="neo-input font-mono"
                    name="dataObAte"
                    aria-label="Data final da Ordem Bancária"
                    value="${escapeHtml(draftAdv.dataObAte)}"
                  />
                </div>
                <span class="text-muted" style="font-size:11px;">
                  Filtra pela data exata do crédito da Ordem Bancária, independente da competência mensal (mês/ano).
                </span>
              </div>
            </div>
          </div>
        </div>
      </form>

      <div class="neo-modal__footer">
        <span class="text-muted" style="font-size:12px;">
          Todos os 11 filtros funcionam juntos em Lançamentos, Visão Geral, Mapa, Exportação CSV e Relatórios PDF.
        </span>
        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          <button type="button" class="neo-btn neo-btn--sm" data-reset-adv-apply>Limpar Avançados</button>
          <button type="submit" form="adv-filters-form" class="neo-btn neo-btn--sm neo-btn--gold">
            Aplicar Filtros →
          </button>
        </div>
      </div>
    </div>
  `;

  const syncInputsToDraft = () => {
    const form = container.querySelector('#adv-filters-form');
    if (!form || !draftAdv) return;
    const fd = new FormData(form);
    const chipComps = draftAdv.componente.filter((c) => componentesDisponiveis.slice(0, 14).includes(c));
    const extraComps = parseMultiInput(fd.get('componenteExtra'));
    draftAdv.componente = [...new Set([...chipComps, ...extraComps])];
    draftAdv.acao = parseMultiInput(fd.get('acao'));
    draftAdv.documento = parseMultiInput(fd.get('documento'));
    draftAdv.entidade = String(fd.get('entidade') || '').trim();
    draftAdv.processo = parseMultiInput(fd.get('processo'));
    draftAdv.proposta = parseMultiInput(fd.get('proposta'));
    draftAdv.portaria = parseMultiInput(fd.get('portaria'));
    draftAdv.ordemBancaria = parseMultiInput(fd.get('ordemBancaria'));
    draftAdv.dataObDe = String(fd.get('dataObDe') || '').trim();
    draftAdv.dataObAte = String(fd.get('dataObAte') || '').trim();
  };

  container.onclick = (event) => {
    if (event.target === container || event.target.closest('[data-close-adv]')) {
      setFiltrosAvancadosAberto(false);
      return;
    }

    const toggleBtn = event.target.closest('[data-toggle-adv-array]');
    if (toggleBtn) {
      syncInputsToDraft();
      const key = toggleBtn.dataset.toggleAdvArray;
      const val = toggleBtn.dataset.toggleAdvVal;
      if (Array.isArray(draftAdv[key])) {
        if (draftAdv[key].includes(val)) {
          draftAdv[key] = draftAdv[key].filter((x) => x !== val);
        } else {
          draftAdv[key] = [...draftAdv[key], val];
        }
        renderFiltrosAvancadosModal(container, ctx);
      }
      return;
    }

    const remBtn = event.target.closest('[data-remove-adv-key]');
    if (remBtn) {
      syncInputsToDraft();
      const key = remBtn.dataset.removeAdvKey;
      const val = remBtn.dataset.removeAdvVal;
      if (Array.isArray(draftAdv[key])) {
        draftAdv[key] = draftAdv[key].filter((x) => x !== val);
      } else {
        draftAdv[key] = '';
      }
      renderFiltrosAvancadosModal(container, ctx);
      return;
    }

    if (event.target.closest('[data-clear-adv-draft]')) {
      draftAdv = {
        componente: [],
        acao: [],
        esfera: [],
        documento: [],
        entidade: '',
        processo: [],
        proposta: [],
        portaria: [],
        ordemBancaria: [],
        dataObDe: '',
        dataObAte: '',
      };
      renderFiltrosAvancadosModal(container, ctx);
      return;
    }

    if (event.target.closest('[data-reset-adv-apply]')) {
      limparFiltrosAvancados();
      setFiltrosAvancadosAberto(false);
      ctx.showToast('Filtros avançados limpos.', 'gold');
    }
  };

  const formEl = container.querySelector('#adv-filters-form');
  if (formEl) {
    formEl.onsubmit = (event) => {
      event.preventDefault();
      syncInputsToDraft();
      if (draftAdv.dataObDe && draftAdv.dataObAte && draftAdv.dataObDe > draftAdv.dataObAte) {
        ctx.showToast('A Data OB inicial não pode ser maior que a Data OB final.', 'neg');
        return;
      }
      setFiltrosGlobais({ ...draftAdv });
      setFiltrosAvancadosAberto(false);
      const qtd = contarFiltrosAvancadosAtivos(draftAdv);
      ctx.showToast(
        qtd > 0
          ? `${qtd} filtro(s) avançado(s) aplicado(s) à consulta.`
          : 'Filtros atualizados.',
        'pos'
      );
    };
  }

  enhanceNeoSelects?.(container);
  enhanceNeoPeriodPickers?.(container);
}

export function fecharModaisPorEscape() {
  fecharTodosModais();
}
