/**
 * Aba 03 · Lançamentos Paginados & Detalhe Completo do Pagamento (Desktop + M03/M04 Mobile) — V7.1.6.
 */

import {
  getCoberturaRecorte,
  getExportarCsvUrl,
  getRepassePorId,
  getRepasses,
  getTotais,
  isAbortError,
} from '../api.js';
import {
  EMPTY_DISPLAY,
  escapeHtml,
  formatCompetenciaPorExtenso,
  formatCurrencyFromCentavos,
  formatDataBr,
  formatDocumento,
  formatInteger,
  formatModalidade,
  safeText,
} from '../formatters.js';
import {
  enhanceNeoPeriodPickers,
  enhanceNeoSelects,
} from '../neo-controls.js';
import {
  abrirDetalheLancamento,
  contarFiltrosAvancadosAtivos,
  fecharDetalheLancamento,
  getFiltrosParaApi,
  getState,
  resetFiltros,
  setFiltrosAvancadosAberto,
  setFiltrosGlobais,
  setLancamentos,
} from '../state.js';

let searchDebounceId = null;
let lastLancamentosSnapshot = null;
let currentDetailData = null;

export function getLastLancamentosSnapshot() {
  return lastLancamentosSnapshot;
}

const SORT_OPTIONS = Object.freeze([
  { value: 'periodo:desc', label: 'Mais recentes primeiro' },
  { value: 'periodo:asc', label: 'Mais antigos primeiro' },
  { value: 'liquido:desc', label: 'Maior valor líquido ↓' },
  { value: 'liquido:asc', label: 'Menor valor líquido ↑' },
  { value: 'bruto:desc', label: 'Maior valor bruto ↓' },
  { value: 'municipio:asc', label: 'Município (A → Z)' },
  { value: 'bloco:asc', label: 'Bloco (A → Z)' },
  { value: 'modalidade:asc', label: 'Modalidade' },
]);

function getDetalheField(det = {}, ...keys) {
  for (const k of keys) {
    if (det && det[k] !== undefined && det[k] !== null && String(det[k]).trim() !== '') {
      return String(det[k]).trim();
    }
  }
  return '';
}

function isMobileViewport() {
  return typeof window !== 'undefined' && window.innerWidth <= 768;
}

function buildPaginationPages(currentPage, totalPages) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages = [1];
  if (currentPage > 3) pages.push('...');
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);
  for (let p = start; p <= end; p += 1) pages.push(p);
  if (currentPage < totalPages - 2) pages.push('...');
  pages.push(totalPages);
  return pages;
}

export async function renderLancamentosView(container, ctx) {
  if (!container) return;

  const state = getState();
  const filtros = state.filtrosGlobais;
  const lanc = state.lancamentos;
  const opcoes = ctx.getOpcoes() || {};
  const municipiosOpt = Array.isArray(opcoes.municipios) ? opcoes.municipios : [];
  const blocosOpt = Array.isArray(opcoes.blocos) ? opcoes.blocos : [];
  const advCount = contarFiltrosAvancadosAtivos(filtros);

  const tcAtivo = filtros.tipoConsulta.length === 1 ? filtros.tipoConsulta[0] : 'todas';
  const blocoAtivo = filtros.bloco.length === 1 ? filtros.bloco[0] : '';
  const sortValue = `${lanc.ordenarPor}:${lanc.direcao}`;
  const apiFiltros = getFiltrosParaApi(filtros);

  const csvUrl = getExportarCsvUrl({
    ...apiFiltros,
    ordenarPor: lanc.ordenarPor,
    direcao: lanc.direcao,
  });

  container.innerHTML = `
    <div class="filters-bar">
      <div class="filters-bar__row">
        <div class="field-group">
          <label class="field-label" for="lanc-de">PERÍODO</label>
          <div class="period-range-group">
            <input
              id="lanc-de"
              type="month"
              class="neo-input neo-input--period font-mono"
              value="${escapeHtml(filtros.de || '')}"
              min="2004-01"
              max="2026-12"
              aria-label="Mês inicial"
            />
            <span class="period-range-arrow" aria-hidden="true">→</span>
            <input
              id="lanc-ate"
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
          <label class="field-label" for="lanc-municipio">TERRITÓRIO</label>
          <select id="lanc-municipio" class="neo-select">
            <option value="">Todos (102 mun. + AL)</option>
            <option value="AL" ${filtros.municipio === 'AL' ? 'selected' : ''}>Fundo Estadual (AL ≠ Maceió)</option>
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
          <label class="field-label" for="lanc-bloco">BLOCO</label>
          <select id="lanc-bloco" class="neo-select">
            <option value="">Todos (incl. Sem bloco)</option>
            ${blocosOpt
              .map(
                (b) => `
              <option value="${escapeHtml(b)}" ${blocoAtivo === b ? 'selected' : ''}>
                ${escapeHtml(b)}
              </option>
            `
              )
              .join('')}
          </select>
        </div>

        <div class="field-group">
          <span class="field-label">MODALIDADE</span>
          <div class="modalidade-pills" role="group" aria-label="Filtrar modalidade">
            <button type="button" class="filter-pill ${tcAtivo === 'todas' ? 'is-active' : ''}" data-lanc-tc="todas">Todas</button>
            <button type="button" class="filter-pill ${tcAtivo === '2' ? 'is-active' : ''}" data-lanc-tc="2">Fundo a Fundo</button>
            <button type="button" class="filter-pill ${tcAtivo === '3' ? 'is-active' : ''}" data-lanc-tc="3">Outros</button>
          </div>
        </div>
      </div>

      <div class="filters-bar__row filters-bar__row--compact">
        <div class="field-group field-group--grow" style="min-width:220px;">
          <label class="sr-only" for="lanc-busca">Busca textual livre</label>
          <div class="search-input-wrap">
            <span class="search-input-wrap__icon" aria-hidden="true">🔍</span>
            <input
              id="lanc-busca"
              type="search"
              class="neo-input"
              placeholder="Buscar município, beneficiário, CPF/CNPJ, OB, ação ou processo…"
              value="${escapeHtml(filtros.busca || '')}"
            />
          </div>
        </div>

        <div class="field-group">
          <label class="sr-only" for="lanc-ordenar">Ordenar por</label>
          <select id="lanc-ordenar" class="neo-select" aria-label="Ordenar resultados">
            ${SORT_OPTIONS.map(
              (o) => `<option value="${escapeHtml(o.value)}" ${sortValue === o.value ? 'selected' : ''}>${escapeHtml(o.label)}</option>`
            ).join('')}
          </select>
        </div>

        <button type="button" class="neo-btn neo-btn--sm" data-lanc-open-adv>
          ⚙ Filtros Avançados
          <span class="btn-count-badge">${advCount > 0 ? advCount : '+11'}</span>
        </button>

        <a href="${escapeHtml(csvUrl)}" class="neo-btn neo-btn--sm" download title="Baixar planilha CSV UTF-8 com os filtros ativos">
          ↓ Exportar CSV
        </a>

        <button type="button" class="neo-btn neo-btn--sm neo-btn--gold" data-lanc-pdf-detalhado>
          ↓ PDF Detalhado
        </button>
      </div>
    </div>

    ${ctx.renderActiveFilterChips(filtros, opcoes)}

    <div id="lanc-summary-slot"></div>

    <div class="tx-split-grid">
      <div id="lanc-list-col" class="panel-card">
        <div class="panel-card__body">
          <div class="neo-skeleton neo-skeleton--title" style="margin-bottom:12px;"></div>
          <div class="neo-skeleton neo-skeleton--card"></div>
        </div>
      </div>

      <aside id="lanc-detail-panel" class="tx-detail-panel ${lanc.detalheId && isMobileViewport() ? 'is-open' : ''}" aria-label="Detalhe do pagamento">
        <div class="tx-detail-header">
          <div class="tx-detail-header__kicker">DETALHE DO PAGAMENTO</div>
          <div class="tx-detail-header__title">Selecione um lançamento</div>
        </div>
        <div class="tx-detail-body neo-scroll">
          <div class="empty-state" style="box-shadow:none;border-style:dashed;">
            <div class="empty-state__title">Nenhum pagamento selecionado</div>
            <div class="empty-state__desc">Clique em qualquer linha da tabela para ver beneficiário, conta bancária, OB e processo.</div>
          </div>
        </div>
      </aside>
    </div>
  `;

  bindLancamentosControls(container, ctx);
  enhanceNeoSelects?.(container);
  enhanceNeoPeriodPickers?.(container);

  const listCol = container.querySelector('#lanc-list-col');
  const detailPanel = container.querySelector('#lanc-detail-panel');
  const summarySlot = container.querySelector('#lanc-summary-slot');

  try {
    const [pagina, totais, coberturaRecorte] = await Promise.all([
      getRepasses(
        {
          ...apiFiltros,
          limite: lanc.limite,
          deslocamento: lanc.deslocamento,
          ordenarPor: lanc.ordenarPor,
          direcao: lanc.direcao,
        },
        { key: 'lanc-repasses' }
      ),
      getTotais(apiFiltros, { key: 'lanc-totais' }),
      getCoberturaRecorte(apiFiltros, { key: 'lanc-cobertura' }),
    ]);

    const itens = Array.isArray(pagina?.itens) ? pagina.itens : [];
    const total = Number(pagina?.total || 0);
    const limite = Number(pagina?.limite || lanc.limite || 50);
    const deslocamento = Number(pagina?.deslocamento || lanc.deslocamento || 0);
    const currentPage = Math.floor(deslocamento / limite) + 1;
    const totalPages = Math.max(1, Math.ceil(total / limite));
    const faltantes = Array.isArray(coberturaRecorte?.faltantes) ? coberturaRecorte.faltantes : [];

    lastLancamentosSnapshot = {
      filtros: { ...filtros },
      periodoTexto: ctx.formatPeriodoAtual(filtros),
      modalidadeTexto: formatModalidade(filtros.tipoConsulta),
      ordenarPor: lanc.ordenarPor,
      direcao: lanc.direcao,
      pagina,
      itens,
      total,
      totais,
      coberturaRecorte,
    };

    summarySlot.innerHTML = `
      ${
        faltantes.length > 0
          ? `
        <div class="warning-banner" style="margin-bottom:10px;" role="status">
          <div>
            <strong>Meses ausentes no recorte:</strong>
            ${escapeHtml(`${faltantes.length} competência(s) ainda não constam na base local e não entram nesta listagem.`)}
          </div>
        </div>
      `
          : ''
      }
      <div class="filter-summary-bar tabular-nums">
        <span>
          <strong>${escapeHtml(formatInteger(total))}</strong> lançamentos encontrados ·
          Total líquido: <strong>${escapeHtml(formatCurrencyFromCentavos(totais?.liquidoCentavos))}</strong>
          · Bruto: ${escapeHtml(formatCurrencyFromCentavos(totais?.brutoCentavos))}
        </span>
        <span>${escapeHtml(ctx.formatPeriodoAtual(filtros))} · ${escapeHtml(formatModalidade(filtros.tipoConsulta))}</span>
      </div>
    `;

    const selectedId = lanc.detalheId || (!isMobileViewport() && itens.length > 0 ? itens[0].id : null);

    if (itens.length === 0) {
      listCol.innerHTML = `
        <div class="panel-card__body">
          <div class="empty-state" style="border:none;box-shadow:none;">
            <div class="empty-state__title">Nenhum lançamento encontrado</div>
            <div class="empty-state__desc">
              Ajuste a busca, o período ou limpe os filtros avançados para ampliar os resultados.
            </div>
            <button type="button" class="neo-btn neo-btn--sm neo-btn--gold" data-lanc-reset-all>
              Limpar filtros
            </button>
          </div>
        </div>
      `;
      listCol.querySelector('[data-lanc-reset-all]')?.addEventListener('click', () => {
        resetFiltros({ manterPeriodo: false, comPeriodoPadrao: true });
      });
      return;
    }

    const sortArrow = (col) => {
      if (lanc.ordenarPor !== col) return ' ↕';
      return lanc.direcao === 'asc' ? ' ↑' : ' ↓';
    };

    const pagesArr = buildPaginationPages(currentPage, totalPages);

    listCol.innerHTML = `
      <div class="tx-desktop-table-wrap">
        <div class="table-wrap neo-scroll">
          <table class="neo-table">
            <thead>
              <tr>
                <th class="is-sortable" data-sort-col="periodo">OB / COMP.${sortArrow('periodo')}</th>
                <th>DATA OB</th>
                <th class="is-sortable" data-sort-col="municipio">DESTINO / BENEFICIÁRIO${sortArrow('municipio')}</th>
                <th class="is-sortable" data-sort-col="bloco">MODALIDADE · BLOCO${sortArrow('bloco')}</th>
                <th class="is-sortable text-right" data-sort-col="liquido">VALOR LÍQUIDO${sortArrow('liquido')}</th>
              </tr>
            </thead>
            <tbody>
              ${itens
                .map((linha) => {
                  const rep = linha.repasse || {};
                  const det = rep.detalhes || {};
                  const isSel = Number(selectedId) === Number(linha.id);
                  const isState = rep.codigoMunicipio === 'AL';
                  const ob = getDetalheField(det, 'numeroOrdemBancaria');
                  const dataOb = formatDataBr(getDetalheField(det, 'dataOrdemBancaria'));
                  const entidade = getDetalheField(det, 'entidade');
                  const bloco = safeText(rep.bloco, 'Sem bloco informado pelo FNS');
                  const isSemBloco = bloco.toLowerCase().includes('sem bloco');
                  const compLabel = formatCompetenciaPorExtenso({ ano: linha.ano, mes: linha.mes });
                  const destLabel = isState
                    ? 'Fundo Estadual (AL)'
                    : `${safeText(rep.municipio)} (${safeText(rep.codigoMunicipio)})`;
                  const subDest = entidade && entidade.toLowerCase() !== String(rep.municipio || '').toLowerCase()
                    ? entidade
                    : isState
                      ? 'Estadual · ≠ Maceió'
                      : safeText(rep.tipoRepasse);
                  return `
                    <tr class="${isSel ? 'is-selected' : ''}" data-row-id="${linha.id}" tabindex="0">
                      <td>
                        <div class="tx-ob-code tabular-nums">${ob ? `OB ${escapeHtml(ob)}` : EMPTY_DISPLAY}</div>
                        <div class="tx-id-sub tabular-nums">ID #${linha.id}${isSel ? ' ★' : ''} · ${escapeHtml(compLabel)}</div>
                      </td>
                      <td class="font-mono tabular-nums" style="white-space:nowrap;">${escapeHtml(dataOb)}</td>
                      <td>
                        <div style="font-weight:700;">${escapeHtml(destLabel)}</div>
                        <div class="tx-id-sub truncate" style="max-width:240px;" title="${escapeHtml(subDest)}">${escapeHtml(subDest)}</div>
                      </td>
                      <td>
                        <div style="font-weight:600;">${escapeHtml(formatModalidade(linha.tipoConsulta))}</div>
                        <div class="tx-id-sub truncate" style="max-width:210px;" title="${escapeHtml(bloco)}">
                          ${isSemBloco ? `<span class="neo-badge neo-badge--gold-soft">Sem bloco informado pelo FNS</span>` : escapeHtml(bloco)}
                        </div>
                      </td>
                      <td class="tx-amount tabular-nums">${escapeHtml(formatCurrencyFromCentavos(rep.liquidoCentavos))}</td>
                    </tr>
                  `;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      </div>

      <!-- Lista Mobile (<= 768px · M03) -->
      <div class="tx-mobile-list neo-scroll" style="padding:12px;">
        ${itens
          .map((linha) => {
            const rep = linha.repasse || {};
            const det = rep.detalhes || {};
            const isSel = Number(selectedId) === Number(linha.id);
            const isState = rep.codigoMunicipio === 'AL';
            const ob = getDetalheField(det, 'numeroOrdemBancaria');
            const dataOb = formatDataBr(getDetalheField(det, 'dataOrdemBancaria'));
            const bloco = safeText(rep.bloco, 'Sem bloco informado pelo FNS');
            const isSemBloco = bloco.toLowerCase().includes('sem bloco');
            const destLabel = isState
              ? 'Fundo Estadual (AL)'
              : `${safeText(rep.municipio)} (${safeText(rep.codigoMunicipio)})`;
            return `
              <button type="button" class="tx-mobile-card ${isSel ? 'is-selected' : ''}" data-row-id="${linha.id}">
                <div class="tx-mobile-card__top">
                  <span class="tx-ob-code tabular-nums">${ob ? `OB ${escapeHtml(ob)}` : 'OB —'} · #${linha.id}</span>
                  ${
                    isSemBloco
                      ? `<span class="neo-badge neo-badge--gold-soft">Sem bloco (0)</span>`
                      : `<span class="neo-badge neo-badge--blue-soft">Toque → detalhe</span>`
                  }
                </div>
                <div class="tx-mobile-card__title">${escapeHtml(destLabel)}</div>
                <div class="tx-id-sub">${escapeHtml(dataOb)} · ${escapeHtml(formatModalidade(linha.tipoConsulta))} · ${escapeHtml(bloco)}</div>
                <div class="tx-mobile-card__footer">
                  <span class="tx-id-sub">${escapeHtml(getDetalheField(det, 'entidade') || safeText(rep.tipoRepasse))}</span>
                  <span class="tx-mobile-card__value tabular-nums">${escapeHtml(formatCurrencyFromCentavos(rep.liquidoCentavos))}</span>
                </div>
              </button>
            `;
          })
          .join('')}
      </div>

      <!-- Paginação Completa -->
      <div class="pagination-bar">
        <div class="tabular-nums text-muted" style="font-size:12px;">
          Página <strong>${escapeHtml(formatInteger(currentPage))}</strong> de <strong>${escapeHtml(formatInteger(totalPages))}</strong>
          · ${escapeHtml(formatInteger(total))} resultado(s)
        </div>

        <div class="pagination-controls">
          <label class="sr-only" for="lanc-limite">Itens por página</label>
          <select id="lanc-limite" class="neo-select" style="min-height:32px;padding:4px 8px;font-size:12px;" aria-label="Itens por página">
            ${[25, 50, 100, 200]
              .map((n) => `<option value="${n}" ${limite === n ? 'selected' : ''}>${n} / pág.</option>`)
              .join('')}
          </select>

          <button type="button" class="page-btn" data-page-target="${currentPage - 1}" ${currentPage <= 1 ? 'disabled' : ''}>
            ← Ant
          </button>

          ${pagesArr
            .map((p) =>
              p === '...'
                ? `<span class="text-muted" style="padding:0 4px;">…</span>`
                : `<button type="button" class="page-btn ${p === currentPage ? 'is-active' : ''}" data-page-target="${p}">${p}</button>`
            )
            .join('')}

          <button type="button" class="page-btn" data-page-target="${currentPage + 1}" ${currentPage >= totalPages ? 'disabled' : ''}>
            Próx →
          </button>
        </div>
      </div>
    `;

    bindTableEvents(listCol, detailPanel, ctx, { limite, totalPages });
    enhanceNeoSelects?.(listCol);

    if (selectedId) {
      await loadAndRenderDetail(detailPanel, selectedId, ctx, { openMobileDrawer: Boolean(lanc.detalheId && isMobileViewport()) });
    }
  } catch (err) {
    if (isAbortError(err)) return;
    ctx.onApiError(err);
    listCol.innerHTML = `
      <div class="panel-card__body">
        <div class="error-banner">
          <div>
            <strong>Não foi possível carregar os lançamentos.</strong>
            <span>${escapeHtml(err.message || 'Erro ao consultar o serviço local.')}</span>
          </div>
          <button type="button" class="neo-btn neo-btn--sm neo-btn--gold" data-lanc-retry>↻ Tentar novamente</button>
        </div>
      </div>
    `;
    listCol.querySelector('[data-lanc-retry]')?.addEventListener('click', () => {
      renderLancamentosView(container, ctx);
    });
  }
}

export async function loadAndRenderDetail(detailPanel, id, ctx, { openMobileDrawer = false } = {}) {
  if (!detailPanel || !id) return;

  if (openMobileDrawer) {
    detailPanel.classList.add('is-open');
  }

  detailPanel.innerHTML = `
    <div class="tx-detail-header">
      <div class="tx-detail-header__top">
        <button type="button" class="tx-detail-back-btn" data-detail-back>← Voltar</button>
        <span class="neo-badge neo-badge--gold">#${escapeHtml(String(id))}</span>
      </div>
      <div class="tx-detail-header__kicker">CARREGANDO DETALHE…</div>
      <div class="tx-detail-header__title">Registro #${escapeHtml(String(id))}</div>
    </div>
    <div class="tx-detail-body">
      <div class="neo-skeleton neo-skeleton--card"></div>
      <div class="neo-skeleton neo-skeleton--card"></div>
    </div>
  `;

  detailPanel.querySelector('[data-detail-back]')?.addEventListener('click', () => {
    detailPanel.classList.remove('is-open');
    fecharDetalheLancamento();
  });

  try {
    const linha = await getRepassePorId(id, { key: 'lanc-detalhe' });
    currentDetailData = linha;
    ctx.setLastSelectedRepasse(linha);

    const rep = linha.repasse || {};
    const det = rep.detalhes || {};
    const isState = rep.codigoMunicipio === 'AL';
    const compExtenso = formatCompetenciaPorExtenso({ ano: linha.ano, mes: linha.mes });
    const ob = getDetalheField(det, 'numeroOrdemBancaria');
    const dataOb = formatDataBr(getDetalheField(det, 'dataOrdemBancaria'));
    const entidade = safeText(getDetalheField(det, 'entidade'));
    const doc = formatDocumento(getDetalheField(det, 'cnpjOuCpfEntidade', 'documento'));
    const esferaRaw = getDetalheField(det, 'esferaAdministrativa', 'esfera');
    const esferaDisplay = isState
      ? `${esferaRaw || 'ESTADUAL'} (AL — não somado a Maceió 2704302)`
      : safeText(esferaRaw);
    const bloco = safeText(rep.bloco, 'Sem bloco informado pelo FNS');
    const componente = safeText(getDetalheField(det, 'componente', 'grupo'));
    const codAcao = getDetalheField(det, 'codigoAcao');
    const nomeAcao = getDetalheField(det, 'acao');
    const acaoDisplay = codAcao && nomeAcao ? `${codAcao} — ${nomeAcao}` : safeText(nomeAcao || codAcao);
    const banco = safeText(getDetalheField(det, 'banco', 'codigoBanco'));
    const agencia = safeText(getDetalheField(det, 'agencia'));
    const conta = safeText(getDetalheField(det, 'conta', 'contaCorrente'));
    const portaria = safeText(getDetalheField(det, 'portaria', 'numeroPortaria'));
    const parcela = safeText(getDetalheField(det, 'competenciaParcela', 'parcela'));
    const processo = safeText(getDetalheField(det, 'processo', 'numeroProcesso'));
    const proposta = safeText(getDetalheField(det, 'proposta', 'numeroProposta', 'subprojeto'));
    const tipoTransferencia = safeText(getDetalheField(det, 'tipoTransferencia', 'tipoRepasse') || rep.tipoRepasse);

    detailPanel.innerHTML = `
      <div class="tx-detail-header">
        <div class="tx-detail-header__top">
          <button type="button" class="tx-detail-back-btn" data-detail-back>← Voltar</button>
          <span class="neo-badge neo-badge--gold">★ SELECIONADO · #${linha.id}</span>
        </div>
        <div class="tx-detail-header__kicker">DETALHE DO PAGAMENTO · ${escapeHtml(compExtenso.toUpperCase())}</div>
        <div class="tx-detail-header__title font-mono">${ob ? `OB ${escapeHtml(ob)}` : `Registro #${linha.id}`}</div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;">
          <span class="neo-badge ${isState ? 'neo-badge--gold-soft' : 'neo-badge--blue-soft'}">
            ${isState ? 'Fundo Estadual · AL' : `${escapeHtml(safeText(rep.municipio))} · ${escapeHtml(safeText(rep.codigoMunicipio))}`}
          </span>
          <span class="neo-badge neo-badge--navy">${escapeHtml(formatModalidade(linha.tipoConsulta))}</span>
          <span class="neo-badge neo-badge--blue-soft">${escapeHtml(safeText(esferaRaw || rep.tipoRepasse))}</span>
        </div>
      </div>

      <div class="tx-detail-body neo-scroll">
        <div class="tx-detail-amount-box">
          <div class="tx-detail-amount-box__label">VALOR LÍQUIDO CREDITADO</div>
          <div class="tx-detail-amount-box__value tabular-nums">${escapeHtml(formatCurrencyFromCentavos(rep.liquidoCentavos))}</div>
          <div class="tx-detail-amount-box__meta tabular-nums">
            <span><strong>Bruto:</strong> ${escapeHtml(formatCurrencyFromCentavos(rep.brutoCentavos))}</span>
            <span><strong>Descontos:</strong> ${escapeHtml(formatCurrencyFromCentavos(rep.descontoCentavos))}</span>
          </div>
          <div style="font-size:11.5px;margin-top:6px;color:var(--ink-dark);">
            Data OB: <strong>${escapeHtml(dataOb)}</strong> · Parcela: <strong>${escapeHtml(parcela)}</strong> · Portaria: <strong>${escapeHtml(portaria)}</strong>
          </div>
        </div>

        <div class="tx-detail-section">
          <div class="tx-detail-section__title">01 · BENEFICIÁRIO E CLASSIFICAÇÃO</div>
          <div class="tx-kv-grid tx-kv-grid--single">
            <div class="tx-kv-item">
              <div class="tx-kv-label">ENTIDADE BENEFICIÁRIA</div>
              <div class="tx-kv-value">${escapeHtml(entidade)}</div>
            </div>
            <div class="tx-kv-item">
              <div class="tx-kv-label">CPF / CNPJ / UG</div>
              <div class="tx-kv-value font-mono tabular-nums">${escapeHtml(doc)}</div>
            </div>
            <div class="tx-kv-item">
              <div class="tx-kv-label">ESFERA ADMINISTRATIVA · DESTINO</div>
              <div class="tx-kv-value">${escapeHtml(esferaDisplay)} · ${escapeHtml(isState ? 'Alagoas (AL)' : `${safeText(rep.municipio)} / AL`)}</div>
            </div>
            <div class="tx-kv-item">
              <div class="tx-kv-label">BLOCO DE FINANCIAMENTO</div>
              <div class="tx-kv-value">${escapeHtml(bloco)}</div>
            </div>
            <div class="tx-kv-item">
              <div class="tx-kv-label">GRUPO / COMPONENTE · TIPO</div>
              <div class="tx-kv-value">${escapeHtml(componente)} · ${escapeHtml(tipoTransferencia)}</div>
            </div>
            <div class="tx-kv-item">
              <div class="tx-kv-label">AÇÃO DETALHADA</div>
              <div class="tx-kv-value">${escapeHtml(acaoDisplay)}</div>
            </div>
          </div>
        </div>

        <div class="tx-detail-section">
          <div class="tx-detail-section__title">02 · DADOS BANCÁRIOS E PROCESSO</div>
          <div class="tx-kv-grid">
            <div class="tx-kv-item">
              <div class="tx-kv-label">BANCO</div>
              <div class="tx-kv-value font-mono">${escapeHtml(banco)}</div>
            </div>
            <div class="tx-kv-item">
              <div class="tx-kv-label">DATA DA OB</div>
              <div class="tx-kv-value font-mono tabular-nums">${escapeHtml(dataOb)}</div>
            </div>
            <div class="tx-kv-item">
              <div class="tx-kv-label">AGÊNCIA</div>
              <div class="tx-kv-value font-mono tabular-nums">${escapeHtml(agencia)}</div>
            </div>
            <div class="tx-kv-item">
              <div class="tx-kv-label">PORTARIA</div>
              <div class="tx-kv-value font-mono">${escapeHtml(portaria)}</div>
            </div>
            <div class="tx-kv-item">
              <div class="tx-kv-label">CONTA CORRENTE</div>
              <div class="tx-kv-value font-mono tabular-nums">${escapeHtml(conta)}</div>
            </div>
            <div class="tx-kv-item">
              <div class="tx-kv-label">PARCELA</div>
              <div class="tx-kv-value font-mono">${escapeHtml(parcela)}</div>
            </div>
            <div class="tx-kv-item tx-kv-item--full">
              <div class="tx-kv-label">PROCESSO</div>
              <div class="tx-kv-value font-mono text-al-blue">${escapeHtml(processo)}</div>
            </div>
            <div class="tx-kv-item tx-kv-item--full">
              <div class="tx-kv-label">PROPOSTA / SUBPROJETO</div>
              <div class="tx-kv-value font-mono">${escapeHtml(proposta)}</div>
            </div>
          </div>
        </div>

      </div>

      <div class="tx-detail-footer">
        <button type="button" class="neo-btn neo-btn--gold neo-btn--block" data-detail-pdf-ob>
          ↓ Gerar PDF · Ficha da OB (PDF 05)
        </button>

        <div class="neo-pill neo-pill--pos" style="justify-content:center;font-size:11px;">
          Fonte: FNS — Consulta Detalhada · Registro #${linha.id}
        </div>
      </div>
    `;

    detailPanel.querySelector('[data-detail-back]')?.addEventListener('click', () => {
      detailPanel.classList.remove('is-open');
      fecharDetalheLancamento();
    });

    const detailPdfObBtn = detailPanel.querySelector('[data-detail-pdf-ob]');
    detailPdfObBtn?.addEventListener('click', () => {
      ctx.downloadPdf('ficha-ob', { repasse: currentDetailData }, detailPdfObBtn);
    });
  } catch (err) {
    if (isAbortError(err)) return;
    detailPanel.innerHTML = `
      <div class="tx-detail-header">
        <div class="tx-detail-header__top">
          <button type="button" class="tx-detail-back-btn" data-detail-back>← Voltar</button>
        </div>
        <div class="tx-detail-header__title">Erro ao carregar detalhe</div>
      </div>
      <div class="tx-detail-body neo-scroll">
        <div class="error-banner">
          <div><span>${escapeHtml(err.message || 'Registro não encontrado.')}</span></div>
        </div>
      </div>
    `;
    detailPanel.querySelector('[data-detail-back]')?.addEventListener('click', () => {
      detailPanel.classList.remove('is-open');
      fecharDetalheLancamento();
    });
  }
}

function bindLancamentosControls(container, ctx) {
  const deInput = container.querySelector('#lanc-de');
  const ateInput = container.querySelector('#lanc-ate');
  const munSelect = container.querySelector('#lanc-municipio');
  const blocoSelect = container.querySelector('#lanc-bloco');
  const buscaInput = container.querySelector('#lanc-busca');
  const ordSelect = container.querySelector('#lanc-ordenar');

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

  blocoSelect?.addEventListener('change', () => {
    setFiltrosGlobais({ bloco: blocoSelect.value ? [blocoSelect.value] : [] });
  });

  container.querySelectorAll('[data-lanc-tc]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.dataset.lancTc;
      setFiltrosGlobais({ tipoConsulta: val === 'todas' ? [] : [val] });
    });
  });

  buscaInput?.addEventListener('input', () => {
    clearTimeout(searchDebounceId);
    searchDebounceId = setTimeout(() => {
      setFiltrosGlobais({ busca: buscaInput.value });
    }, 320);
  });

  ordSelect?.addEventListener('change', () => {
    const [ordenarPor, direcao] = String(ordSelect.value || 'periodo:desc').split(':');
    setLancamentos({ ordenarPor, direcao, deslocamento: 0 });
  });

  container.querySelector('[data-lanc-open-adv]')?.addEventListener('click', () => {
    setFiltrosAvancadosAberto(true);
  });

  const pdfDetalhadoBtn = container.querySelector('[data-lanc-pdf-detalhado]');
  pdfDetalhadoBtn?.addEventListener('click', () => {
    ctx.downloadPdf('detalhado', lastLancamentosSnapshot || { filtros: getState().filtrosGlobais }, pdfDetalhadoBtn);
  });
}

function bindTableEvents(listCol, detailPanel, ctx, { limite, totalPages }) {
  listCol.querySelectorAll('[data-sort-col]').forEach((th) => {
    th.addEventListener('click', () => {
      const col = th.dataset.sortCol;
      const cur = getState().lancamentos;
      const nextDir = cur.ordenarPor === col && cur.direcao === 'desc' ? 'asc' : 'desc';
      setLancamentos({ ordenarPor: col, direcao: nextDir, deslocamento: 0 });
    });
  });

  const handleSelectRow = (el) => {
    const id = Number(el.dataset.rowId);
    if (!Number.isInteger(id) || id <= 0) return;
    listCol.querySelectorAll('[data-row-id]').forEach((node) => {
      node.classList.toggle('is-selected', Number(node.dataset.rowId) === id);
    });
    abrirDetalheLancamento(id);
    loadAndRenderDetail(detailPanel, id, ctx, { openMobileDrawer: isMobileViewport() });
  };

  listCol.querySelectorAll('[data-row-id]').forEach((row) => {
    row.addEventListener('click', () => handleSelectRow(row));
    row.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleSelectRow(row);
      }
    });
  });

  listCol.querySelector('#lanc-limite')?.addEventListener('change', (e) => {
    const nextLim = Number(e.target.value);
    if (Number.isInteger(nextLim)) {
      setLancamentos({ limite: nextLim, deslocamento: 0 });
    }
  });

  listCol.querySelectorAll('[data-page-target]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetPage = Number(btn.dataset.pageTarget);
      if (!Number.isInteger(targetPage) || targetPage < 1 || targetPage > totalPages) return;
      setLancamentos({ deslocamento: (targetPage - 1) * limite });
    });
  });
}
