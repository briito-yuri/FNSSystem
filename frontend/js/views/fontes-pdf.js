/**
 * Aba 05 · Fontes, Cobertura, Sincronização com o Portal FNS & Central de PDFs V4 (6 modelos A4).
 */

import {
  getAtualizacoes,
  getCobertura,
  getCoberturaRecorte,
  getFontes,
  getRepassePorId,
  iniciarAtualizacao,
  isAbortError,
} from '../api.js';
import { renderCoverageMatrix } from '../charts.js';
import {
  enhanceNeoPeriodPickers,
  enhanceNeoSelects,
} from '../neo-controls.js';
import {
  EMPTY_DISPLAY,
  escapeHtml,
  formatCompetenciaPorExtenso,
  formatDataHoraBr,
  formatInteger,
  formatModalidade,
  formatPeriodoPorExtenso,
} from '../formatters.js';
import { getFiltrosParaApi, getState, setAbaAtiva } from '../state.js';
import { getLastComparativoSnapshot } from './comparativo.js';
import { getLastLancamentosSnapshot } from './lancamentos.js';
import { getLastMunicipioSnapshot } from './municipio.js';
import { getLastOverviewSnapshot } from './visao-geral.js';

let syncPollTimer = null;

export function stopSyncPolling() {
  if (syncPollTimer !== null) {
    clearTimeout(syncPollTimer);
    syncPollTimer = null;
  }
}

const PDF_MODELS = Object.freeze([
  {
    tipo: 'resumido',
    badge: 'PDF 01 · A4',
    titulo: 'Relatório Resumido',
    desc: 'KPIs, Top 7 destinos (AL ≠ Maceió), evolução mensal, blocos e síntese executiva.',
  },
  {
    tipo: 'detalhado',
    badge: 'PDF 02 · MULTI-PÁG.',
    titulo: 'Relatório Detalhado',
    desc: 'Tabela analítica completa dos lançamentos filtrados com subtotais e total geral.',
  },
  {
    tipo: 'comparativo',
    badge: 'PDF 03 · A4',
    titulo: 'Comparativo A × B',
    desc: 'Lado A × Lado B, variação divergente pra cima e pra baixo, tabela por bloco e síntese.',
  },
  {
    tipo: 'municipio',
    badge: 'PDF 04 · A4',
    titulo: 'Relatório do Município',
    desc: 'Raio-X exclusivo de 1 dos 102 municípios com evolução empilhada, componentes e Top 5 ações.',
  },
  {
    tipo: 'ficha-ob',
    badge: 'PDF 05 · A4',
    titulo: 'Ficha do Pagamento / OB',
    desc: 'Comprovante individual com beneficiário, classificação SUS, dados bancários e processo.',
  },
  {
    tipo: 'completo',
    badge: '★ PDF 06 · DOSSIÊ',
    titulo: 'Relatório Completo',
    desc: 'Dossiê A4 multi-página com resumo executivo, gráficos, blocos/componentes, ranking e lista de lançamentos.',
    destaque: true,
  },
]);

function renderSyncStatusPanel(syncEl, situacao, totalLocal, totalMeses) {
  if (!syncEl) return;
  const estado = situacao?.estado || 'OCIOSO';
  const solicitados = Number(situacao?.periodosSolicitados || 0);
  const consultados = Number(situacao?.periodosConsultados || 0);
  const gravados = Number(situacao?.registrosGravados || 0);
  const pct =
    estado === 'CONCLUIDA'
      ? 100
      : solicitados > 0
        ? Math.min(100, Math.round((consultados / solicitados) * 100))
        : 0;

  const periodoConsulta = situacao?.periodoEmConsulta
    ? `${formatCompetenciaPorExtenso(situacao.periodoEmConsulta)} · ${formatModalidade(situacao.tipoConsultaEmConsulta)}`
    : null;

  let badgeClass = 'neo-badge--blue-soft';
  let badgeText = 'PRONTO';
  if (estado === 'EM_ANDAMENTO') {
    badgeClass = 'neo-badge--gold';
    badgeText = '● EM ANDAMENTO';
  } else if (estado === 'CONCLUIDA') {
    badgeClass = 'neo-badge--pos';
    badgeText = '✓ CONCLUÍDA';
  } else if (estado === 'FALHOU') {
    badgeClass = 'neo-badge--neg';
    badgeText = '✕ FALHOU';
  }

  syncEl.innerHTML = `
    <div class="sync-progress-box">
      <div class="sync-progress-top">
        <span class="font-mono" style="font-size:11px;font-weight:700;color:var(--al-gold);letter-spacing:.05em;">
          ${estado === 'EM_ANDAMENTO' ? 'PROGRESSO AO VIVO · PORTAL FNS' : 'ESTADO DA SINCRONIZAÇÃO'}
        </span>
        <span class="neo-badge ${badgeClass} tabular-nums">
          ${badgeText}${solicitados > 0 ? ` · ${pct}% (${consultados}/${solicitados})` : ''}
        </span>
      </div>

      <div class="sync-progress-track" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100">
        <div class="sync-progress-fill" style="width:${pct}%;"></div>
      </div>

      <div class="sync-status-line tabular-nums">
        ${
          estado === 'EM_ANDAMENTO' && periodoConsulta
            ? `Consultando agora: <strong>${escapeHtml(periodoConsulta)}</strong>`
            : estado === 'CONCLUIDA'
              ? `Atualização concluída${situacao?.fim ? ` em ${escapeHtml(formatDataHoraBr(situacao.fim))}` : ''}.`
              : estado === 'FALHOU'
                ? `Falha na atualização: ${escapeHtml(situacao?.mensagem || 'verifique sua conexão com a internet.')}`
                : 'Nenhuma sincronização ativa no momento. Escolha o período acima para baixar novos meses.'
        }
      </div>

      <div class="sync-status-line tabular-nums">
        Gravados na última sessão: <strong>${escapeHtml(formatInteger(gravados))}</strong> lançamentos ·
        Base local: <strong>${escapeHtml(formatInteger(totalLocal))}</strong> registros (${escapeHtml(formatInteger(totalMeses))} meses)
      </div>

      <div class="sync-offline-note">
        ✓ Consultas sem internet continuam funcionando em paralelo na base local
      </div>
    </div>
  `;
}

export async function renderFontesPdfView(container, ctx) {
  if (!container) return;

  const state = getState();
  const filtros = state.filtrosGlobais;
  const apiFiltros = getFiltrosParaApi(filtros);

  container.innerHTML = `
    <div class="sources-grid">
      <div class="neo-skeleton neo-skeleton--card" style="min-height:360px;"></div>
      <div class="neo-skeleton neo-skeleton--card" style="min-height:360px;"></div>
      <div class="neo-skeleton neo-skeleton--card" style="min-height:340px;"></div>
      <div class="neo-skeleton neo-skeleton--card" style="min-height:340px;"></div>
    </div>
  `;

  try {
    const [fontes, coberturaGlobal, coberturaRecorte, situacaoSync] = await Promise.all([
      getFontes({ key: 'fontes-inv' }),
      getCobertura({ key: 'fontes-cob-global' }),
      getCoberturaRecorte(apiFiltros, { key: 'fontes-cob-recorte' }),
      getAtualizacoes({ key: 'fontes-sync' }),
    ]);

    const fns = fontes?.fnsMensal || {};
    const mods = Array.isArray(fns.modalidades) ? fns.modalidades : [];
    const modFaf = mods.find((m) => Number(m.tipoConsulta) === 2) || null;
    const modOutros = mods.find((m) => Number(m.tipoConsulta) === 3) || null;
    const deGlobal = modFaf?.de || modOutros?.de || '2004-01';
    const ateGlobal = modFaf?.ate || modOutros?.ate || '2026-12';
    const ultimaAtt = modFaf?.ultimaAtualizacao || modOutros?.ultimaAtualizacao || null;

    const cobGlobalArr = Array.isArray(coberturaGlobal) ? coberturaGlobal : [];
    const totalComPag = cobGlobalArr.filter((c) => Number(c.quantidade || 0) > 0).length;
    const totalZero = cobGlobalArr.filter((c) => Number(c.quantidade || 0) === 0).length;
    const faltRecorte = Array.isArray(coberturaRecorte?.faltantes) ? coberturaRecorte.faltantes : [];

    const lastRepasse = ctx.getLastSelectedRepasse();
    const lastOb = lastRepasse?.repasse?.detalhes?.numeroOrdemBancaria || null;

    container.innerHTML = `
      <div class="sources-grid">
        <!-- Card 01 · Matriz de Cobertura em 3 Estados -->
        <article class="panel-card">
          <div class="panel-card__header">
            <div class="panel-card__heading">
              <h2 class="panel-card__title">COBERTURA MENSAL DA BASE · 3 ESTADOS</h2>
              <p class="panel-card__subtitle">
                ${escapeHtml(formatInteger(fns.competencias || cobGlobalArr.length))} meses-modalidade gravados ·
                Separa meses consultados sem pagamento de meses ausentes
              </p>
            </div>
          </div>
          <div class="panel-card__body">
            <div id="fontes-coverage-matrix"></div>
          </div>
        </article>

        <!-- Card 02 · Sincronização com o Portal FNS -->
        <article class="panel-card">
          <div class="panel-card__header">
            <div class="panel-card__heading">
              <h2 class="panel-card__title">ATUALIZAÇÃO COM O PORTAL FNS</h2>
              <p class="panel-card__subtitle">
                Baixa novos meses sob demanda · Evita execuções duplicadas
              </p>
            </div>
          </div>
          <div class="panel-card__body">
            <form id="sync-fns-form" style="display:flex;flex-direction:column;gap:12px;">
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
                <div class="field-group">
                  <label class="field-label" for="sync-de">MÊS INICIAL</label>
                  <input
                    id="sync-de"
                    name="de"
                    type="month"
                    class="neo-input font-mono"
                    value="${escapeHtml(filtros.de || '2025-01')}"
                    min="2004-01"
                    max="2026-12"
                  />
                </div>
                <div class="field-group">
                  <label class="field-label" for="sync-ate">MÊS FINAL</label>
                  <input
                    id="sync-ate"
                    name="ate"
                    type="month"
                    class="neo-input font-mono"
                    value="${escapeHtml(filtros.ate || '2025-12')}"
                    min="2004-01"
                    max="2026-12"
                  />
                </div>
              </div>

              <div class="sync-checkbox-group">
                <label class="sync-checkbox-label">
                  <input type="checkbox" name="tipoConsulta" value="2" checked />
                  <span>Fundo a Fundo</span>
                </label>
                <label class="sync-checkbox-label">
                  <input type="checkbox" name="tipoConsulta" value="3" checked />
                  <span>Outros Pagamentos</span>
                </label>
              </div>

              <button
                type="submit"
                id="sync-submit-btn"
                class="neo-btn neo-btn--gold neo-btn--block"
                ${situacaoSync?.estado === 'EM_ANDAMENTO' ? 'disabled' : ''}
              >
                ↻ Atualizar do Portal FNS
              </button>
            </form>

            <div id="sync-status-slot" style="margin-top:14px;"></div>
          </div>
        </article>

        <!-- Card 03 · Base de Dados Oficial (limpa, sem caixas internas) -->
        <article class="panel-card">
          <div class="panel-card__header">
            <div class="panel-card__heading">
              <h2 class="panel-card__title">BASE DE DADOS OFICIAL · FNS — CONSULTA DETALHADA</h2>
              <p class="panel-card__subtitle">Repasses federais de saúde para Alagoas armazenados localmente</p>
            </div>
            <div class="panel-card__header-right">
              <span class="neo-pill neo-pill--pos"><span class="status-dot"></span> Base local ativa</span>
            </div>
          </div>
          <div class="panel-card__body" style="display:flex;flex-direction:column;gap:12px;">
            <div class="neo-card neo-card--tint" style="padding:14px 16px;">
              <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap;">
                <div>
                  <div class="field-label">FONTE OFICIAL</div>
                  <div class="font-display" style="font-size:16px;font-weight:900;">FNS — Consulta Detalhada (Alagoas)</div>
                </div>
                <span class="neo-badge neo-badge--navy tabular-nums">
                  ${escapeHtml(formatInteger(fns.quantidadeRepasses))} pagamentos salvos
                </span>
              </div>

              <div style="margin-top:10px;display:flex;flex-direction:column;gap:5px;font-size:13px;">
                <div>
                  <strong>Período disponível:</strong>
                  ${escapeHtml(formatPeriodoPorExtenso(deGlobal, ateGlobal))}
                  (${escapeHtml(formatInteger(fns.competencias))} meses-modalidade)
                </div>
                <div class="tabular-nums text-muted" style="font-size:12.5px;">
                  ${modFaf ? `${escapeHtml(formatInteger(modFaf.quantidadeRepasses))} Fundo a Fundo` : '—'}
                  · ${modOutros ? `${escapeHtml(formatInteger(modOutros.quantidadeRepasses))} Outros Pagamentos` : '—'}
                  · 102 municípios + Fundo Estadual de Alagoas (AL)
                </div>
                <div class="text-pos" style="font-size:12px;font-weight:700;">
                  Última atualização concluída: ${ultimaAtt ? escapeHtml(formatDataHoraBr(ultimaAtt)) : EMPTY_DISPLAY} · Consultas e PDFs funcionam sem internet
                </div>
              </div>
            </div>

            <div class="neo-card ${faltRecorte.length === 0 ? 'neo-card--pos' : 'neo-card--gold-soft'}" style="padding:14px 16px;">
              <div class="field-label">STATUS DO PERÍODO SELECIONADO (${escapeHtml(ctx.formatPeriodoAtual(filtros).toUpperCase())})</div>
              <div style="font-weight:800;font-size:14px;margin-top:4px;">
                ${
                  faltRecorte.length === 0
                    ? '✓ Período selecionado 100% completo na base local'
                    : `⚠ ${faltRecorte.length} competência(s) ainda não baixada(s) para este recorte`
                }
              </div>
              <p class="text-muted" style="font-size:12.5px;margin-top:6px;">
                ${
                  faltRecorte.length === 0
                    ? 'Todos os meses do recorte atual estão gravados e prontos para consulta, comparação, CSV e relatórios A4.'
                    : 'Use o painel "Atualização com o Portal FNS" ao lado para baixar os meses ausentes quando estiver conectado à internet.'
                }
              </p>
            </div>
          </div>
        </article>

        <!-- Card 04 · Central de Relatórios PDF (V4 · 6 Modelos A4) -->
        <article class="panel-card">
          <div class="panel-card__header">
            <div class="panel-card__heading">
              <h2 class="panel-card__title">CENTRAL DE RELATÓRIOS PDF · 6 MODELOS A4</h2>
              <p class="panel-card__subtitle">Prévia fiel em folha A4 e download direto .pdf com os filtros ativos</p>
            </div>
          </div>
          <div class="panel-card__body" style="display:flex;flex-direction:column;gap:10px;">
            ${PDF_MODELS.map(
              (m) => `
              <div class="neo-card ${m.destaque ? 'neo-card--gold-soft' : 'neo-card--tint'}" style="padding:10px 12px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
                <div style="flex:1;min-width:190px;">
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                    <span class="neo-badge ${m.destaque ? 'neo-badge--gold' : 'neo-badge--navy'}">${escapeHtml(m.badge)}</span>
                    <strong style="font-size:13px;">${escapeHtml(m.titulo)}</strong>
                  </div>
                  <div class="text-muted" style="font-size:11.5px;margin-top:3px;">${escapeHtml(m.desc)}</div>
                  ${
                    m.tipo === 'ficha-ob'
                      ? `<div style="font-size:11px;margin-top:4px;" class="font-mono text-al-blue">
                          ${
                            lastRepasse
                              ? `Selecionado: ${lastOb ? `OB ${escapeHtml(lastOb)}` : `Registro #${lastRepasse.id}`} (${escapeHtml(lastRepasse.repasse?.municipio || '')})`
                              : 'Informe o ID abaixo ou abra um pagamento em Lançamentos.'
                          }
                        </div>`
                      : ''
                  }
                </div>
                <div style="display:flex;gap:6px;align-items:center;">
                  ${
                    m.tipo === 'ficha-ob' && !lastRepasse
                      ? `<input
                          type="number"
                          id="pdf-ob-id-input"
                          class="neo-input font-mono"
                          placeholder="ID #"
                          min="1"
                          style="width:94px;min-height:32px;padding:4px 8px;font-size:12px;"
                          aria-label="ID do lançamento para Ficha da OB"
                        />`
                      : ''
                  }
                  <button type="button" class="neo-btn neo-btn--sm" data-open-pdf-model="${m.tipo}">
                    Visualizar
                  </button>
                  <button type="button" class="neo-btn neo-btn--sm ${m.destaque || m.tipo === 'resumido' ? 'neo-btn--gold' : 'neo-btn--navy'}" data-download-pdf-model="${m.tipo}">
                    ↓ Baixar PDF
                  </button>
                </div>
              </div>
            `
            ).join('')}
          </div>
        </article>
      </div>
    `;

    // Render 3-state coverage matrix
    const matrixEl = container.querySelector('#fontes-coverage-matrix');
    if (matrixEl) {
      renderCoverageMatrix(matrixEl, {
        coberturaRecorte,
        coberturaGlobal: cobGlobalArr,
      });
    }

    enhanceNeoSelects?.(container);
    enhanceNeoPeriodPickers?.(container);

    // Render sync panel + start polling if running
    const syncSlot = container.querySelector('#sync-status-slot');
    const submitBtn = container.querySelector('#sync-submit-btn');
    renderSyncStatusPanel(syncSlot, situacaoSync, fns.quantidadeRepasses, fns.competencias);

    const schedulePoll = () => {
      stopSyncPolling();
      syncPollTimer = setTimeout(async () => {
        try {
          const cur = await getAtualizacoes({ key: 'fontes-sync-poll' });
          const activeSlot = document.querySelector('#sync-status-slot');
          const activeBtn = document.querySelector('#sync-submit-btn');
          if (activeSlot) {
            renderSyncStatusPanel(activeSlot, cur, fns.quantidadeRepasses, fns.competencias);
          }
          ctx.updateHeaderSyncState(cur);
          if (cur?.estado === 'EM_ANDAMENTO') {
            if (activeBtn) activeBtn.disabled = true;
            schedulePoll();
          } else {
            if (activeBtn) activeBtn.disabled = false;
            if (cur?.estado === 'CONCLUIDA') {
              ctx.showToast(
                `Atualização concluída (${formatInteger(cur.registrosGravados)} lançamentos gravados).`,
                'pos'
              );
              await ctx.refreshFontes();
              if (getState().abaAtiva === 'fontes') {
                renderFontesPdfView(container, ctx);
              }
            } else if (cur?.estado === 'FALHOU') {
              ctx.showToast(cur.mensagem || 'A atualização com o Portal FNS falhou.', 'neg');
            }
          }
        } catch (pollErr) {
          if (!isAbortError(pollErr)) {
            stopSyncPolling();
          }
        }
      }, 2000);
    };

    if (situacaoSync?.estado === 'EM_ANDAMENTO') {
      schedulePoll();
    }

    // Bind sync form submit
    const form = container.querySelector('#sync-fns-form');
    form?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const fd = new FormData(form);
      const de = String(fd.get('de') || '').trim();
      const ate = String(fd.get('ate') || '').trim();
      const tipos = fd.getAll('tipoConsulta').map(String);

      if (de && ate && de > ate) {
        ctx.showToast('O mês inicial não pode ser maior que o mês final.', 'neg');
        return;
      }
      if (tipos.length === 0) {
        ctx.showToast('Selecione ao menos uma modalidade para atualizar.', 'neg');
        return;
      }

      if (submitBtn) submitBtn.disabled = true;
      try {
        const resp = await iniciarAtualizacao({
          ...(de ? { de } : {}),
          ...(ate ? { ate } : {}),
          tipoConsulta: tipos,
        });
        renderSyncStatusPanel(syncSlot, resp, fns.quantidadeRepasses, fns.competencias);
        ctx.updateHeaderSyncState(resp);
        ctx.showToast('Atualização com o Portal FNS iniciada em segundo plano.', 'gold');
        schedulePoll();
      } catch (err) {
        if (err.status === 409) {
          ctx.showToast('Já existe uma atualização do FNS em andamento.', 'gold');
          schedulePoll();
        } else {
          if (submitBtn) submitBtn.disabled = false;
          ctx.onApiError(err);
        }
      }
    });

    // Resolve contexto para qualquer um dos 6 modelos de PDF V4
    const resolvePdfContext = async (tipo) => {
      if (tipo === 'resumido') {
        return getLastOverviewSnapshot() || { filtros: getState().filtrosGlobais };
      }
      if (tipo === 'completo') {
        return { filtros: getState().filtrosGlobais };
      }
      if (tipo === 'detalhado') {
        return getLastLancamentosSnapshot() || { filtros: getState().filtrosGlobais };
      }
      if (tipo === 'comparativo') {
        return getLastComparativoSnapshot() || { comparativo: getState().comparativo };
      }
      if (tipo === 'municipio') {
        return getLastMunicipioSnapshot() || { codigoMunicipio: getState().municipioDashboard };
      }
      if (tipo === 'ficha-ob') {
        let repasse = ctx.getLastSelectedRepasse();
        if (!repasse) {
          const idInput = container.querySelector('#pdf-ob-id-input');
          const typedId = Number(idInput?.value);
          if (Number.isInteger(typedId) && typedId > 0) {
            try {
              repasse = await getRepassePorId(typedId);
              ctx.setLastSelectedRepasse(repasse);
            } catch (err) {
              ctx.showToast(err.message || 'Registro não encontrado.', 'neg');
              return null;
            }
          } else {
            ctx.showToast('Selecione um lançamento na aba 03 Lançamentos ou informe o ID para gerar a Ficha da OB.', 'gold');
            setAbaAtiva('lancamentos');
            return null;
          }
        }
        return { repasse };
      }
      return null;
    };

    // Bind 6 PDF models (Prévia A4 e Download direto .pdf sem diálogo de impressão)
    container.querySelectorAll('[data-open-pdf-model]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const tipo = btn.dataset.openPdfModel;
        const pdfCtx = await resolvePdfContext(tipo);
        if (pdfCtx) ctx.openPdf(tipo, pdfCtx);
      });
    });

    container.querySelectorAll('[data-download-pdf-model]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const tipo = btn.dataset.downloadPdfModel;
        const pdfCtx = await resolvePdfContext(tipo);
        if (!pdfCtx) return;
        await ctx.downloadPdf(tipo, pdfCtx, btn);
      });
    });
  } catch (err) {
    if (isAbortError(err)) return;
    ctx.onApiError(err);
    container.innerHTML = `
      <div class="error-banner">
        <div>
          <strong>Não foi possível carregar Fontes &amp; PDF.</strong>
          <span>${escapeHtml(err.message || 'Erro ao consultar o serviço local.')}</span>
        </div>
        <button type="button" class="neo-btn neo-btn--sm neo-btn--gold" data-fontes-retry>↻ Tentar novamente</button>
      </div>
    `;
    container.querySelector('[data-fontes-retry]')?.addEventListener('click', () => {
      renderFontesPdfView(container, ctx);
    });
  }
}
