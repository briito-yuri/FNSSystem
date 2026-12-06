/**
 * Estado central reativo (pub/sub leve) do Front-End FNS Repasses (Alagoas).
 *
 * Gerencia:
 * - Navegação entre as 5 abas fichário ('visao-geral', 'municipio', 'lancamentos', 'comparativo', 'fontes')
 * - Filtros globais + todos os 11 filtros avançados do contrato
 * - Município selecionado no dashboard individual (padrão '2704302' Maceió, nunca 'AL')
 * - Paginação/ordenação de Lançamentos
 * - Estado do Comparativo A × B ('periodos' | 'municipios')
 * - Modais (Card do Mês, Filtros Avançados FNS, Detalhe do Lançamento)
 * - Helpers de contagem, drill-down, reset e sincronização com window.location.hash
 */

export const ABAS_VALIDAS = Object.freeze([
  'visao-geral',
  'municipio',
  'lancamentos',
  'comparativo',
  'fontes',
]);

export const MUNICIPIO_PADRAO_DASHBOARD = '2704302'; // Maceió
export const CODIGO_FUNDO_ESTADUAL = 'AL';

export const CHAVES_FILTROS_AVANCADOS = Object.freeze([
  'componente',
  'acao',
  'documento',
  'entidade',
  'esfera',
  'processo',
  'proposta',
  'portaria',
  'ordemBancaria',
  'dataObDe',
  'dataObAte',
]);

export const CHAVES_FILTROS_ARRAY = Object.freeze(new Set([
  'tipoConsulta',
  'bloco',
  'tipoRepasse',
  'componente',
  'acao',
  'documento',
  'esfera',
  'processo',
  'proposta',
  'portaria',
  'ordemBancaria',
]));

export const ORDENACOES_VALIDAS = Object.freeze([
  'periodo',
  'liquido',
  'bruto',
  'municipio',
  'bloco',
  'modalidade',
]);

export const TIPOS_RELATORIO_PDF = Object.freeze([
  'resumido',
  'detalhado',
  'comparativo',
  'municipio',
  'ficha-ob',
  'completo',
]);

export const PERIODO_PADRAO = Object.freeze({
  de: '2025-01',
  ate: '2025-12',
});

export function createEmptyFiltrosGlobais({ comPeriodoPadrao = true } = {}) {
  return {
    de: comPeriodoPadrao ? PERIODO_PADRAO.de : '',
    ate: comPeriodoPadrao ? PERIODO_PADRAO.ate : '',
    municipio: '', // '' = Todos de Alagoas, 'AL' = Fundo Estadual, ou código IBGE
    tipoConsulta: [], // [] = todas, ['2'] = Fundo a Fundo, ['3'] = Outros Pagamentos
    bloco: [],
    tipoRepasse: [],
    busca: '',
    // 11 filtros avançados FNS
    componente: [],
    acao: [],
    documento: [],
    entidade: '',
    esfera: [],
    processo: [],
    proposta: [],
    portaria: [],
    ordemBancaria: [],
    dataObDe: '',
    dataObAte: '',
  };
}

export function createInitialState() {
  return {
    abaAtiva: 'visao-geral',
    filtrosGlobais: createEmptyFiltrosGlobais({ comPeriodoPadrao: true }),
    municipioDashboard: MUNICIPIO_PADRAO_DASHBOARD,
    lancamentos: {
      limite: 50,
      deslocamento: 0,
      ordenarPor: 'periodo',
      direcao: 'desc',
      detalheId: null,
    },
    comparativo: {
      modo: 'periodos', // 'periodos' | 'municipios'
      deA: '2024-01',
      ateA: '2024-12',
      municipioA: '2704302',
      deB: '2025-01',
      ateB: '2025-12',
      municipioB: CODIGO_FUNDO_ESTADUAL,
      filtrosCompartilhados: {
        de: '2025-01',
        ate: '2025-12',
        municipio: '',
        tipoConsulta: [],
        bloco: [],
        tipoRepasse: [],
        busca: '',
      },
    },
    modais: {
      cardMes: null, // null ou { competencia, ano, mes, ... }
      filtrosAvancadosAberto: false,
      detalheLancamentoId: null,
      relatorioPdfModal: null, // null ou { tipo: 'resumido' | 'detalhado' | 'comparativo' | 'municipio' | 'ficha-ob', ... }
    },
  };
}

let state = createInitialState();
const listeners = new Set();
let hashSyncInitialized = false;
let isApplyingHash = false;

function normalizeStringValue(value) {
  if (value === null || value === undefined) {
    return '';
  }
  return String(value).trim();
}

function normalizeArrayValue(value) {
  if (value === null || value === undefined || value === '') {
    return [];
  }
  const items = Array.isArray(value) ? value : [value];
  const seen = new Set();
  const result = [];
  for (const item of items) {
    const clean = normalizeStringValue(item);
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      result.push(clean);
    }
  }
  return result;
}

function sanitizeFiltrosPatch(current, patch) {
  const next = { ...current };
  if (!patch || typeof patch !== 'object') {
    return next;
  }

  for (const [key, rawValue] of Object.entries(patch)) {
    if (!(key in next)) {
      continue;
    }
    if (CHAVES_FILTROS_ARRAY.has(key)) {
      let arr = normalizeArrayValue(rawValue);
      if (key === 'tipoConsulta') {
        arr = arr.filter((v) => v === '2' || v === '3');
      }
      next[key] = arr;
    } else {
      next[key] = normalizeStringValue(rawValue);
    }
  }

  return next;
}

function notify(changedScopes, prevState) {
  const scopeSet = new Set(Array.isArray(changedScopes) ? changedScopes : [changedScopes]);

  if (!isApplyingHash && (
    scopeSet.has('abaAtiva') ||
    scopeSet.has('filtrosGlobais') ||
    scopeSet.has('municipioDashboard') ||
    scopeSet.has('comparativo')
  )) {
    syncToHash();
  }

  for (const entry of listeners) {
    if (entry.scopes === null) {
      entry.listener(state, prevState, scopeSet);
    } else {
      for (const s of scopeSet) {
        if (entry.scopes.has(s)) {
          entry.listener(state, prevState, scopeSet);
          break;
        }
      }
    }
  }
}

/**
 * Retorna o estado atual da aplicação.
 */
export function getState() {
  return state;
}

/**
 * Assina mudanças no estado.
 * @param {(nextState, prevState, changedScopes) => void} listener
 * @param {string | string[] | null} [scopes=null] Escopos opcionais ('abaAtiva', 'filtrosGlobais', 'municipioDashboard', 'lancamentos', 'comparativo', 'modais')
 * @returns {() => void} Função para cancelar a assinatura
 */
export function subscribe(listener, scopes = null) {
  if (typeof listener !== 'function') {
    return () => {};
  }
  const normalizedScopes = scopes === null
    ? null
    : new Set(Array.isArray(scopes) ? scopes : [scopes]);

  const entry = { listener, scopes: normalizedScopes };
  listeners.add(entry);

  return () => {
    listeners.delete(entry);
  };
}

/**
 * Altera a aba ativa ('visao-geral' | 'municipio' | 'lancamentos' | 'comparativo' | 'fontes').
 */
export function setAbaAtiva(aba) {
  if (!ABAS_VALIDAS.includes(aba) || state.abaAtiva === aba) {
    return state.abaAtiva;
  }
  const prev = state;
  state = {
    ...state,
    abaAtiva: aba,
  };
  notify(['abaAtiva'], prev);
  return state.abaAtiva;
}

/**
 * Atualiza um ou mais filtros globais (incluindo os 11 filtros avançados).
 * Por padrão reinicia a paginação de lançamentos (deslocamento = 0).
 */
export function setFiltrosGlobais(patch, { resetPaginacao = true } = {}) {
  const prev = state;
  const nextFiltros = sanitizeFiltrosPatch(state.filtrosGlobais, patch);
  const changedScopes = ['filtrosGlobais'];

  let nextLancamentos = state.lancamentos;
  if (resetPaginacao && state.lancamentos.deslocamento !== 0) {
    nextLancamentos = {
      ...state.lancamentos,
      deslocamento: 0,
    };
    changedScopes.push('lancamentos');
  }

  state = {
    ...state,
    filtrosGlobais: nextFiltros,
    lancamentos: nextLancamentos,
  };
  notify(changedScopes, prev);
  return state.filtrosGlobais;
}

export function setFiltroGlobal(chave, valor, options = {}) {
  return setFiltrosGlobais({ [chave]: valor }, options);
}

/**
 * Limpa apenas os 11 filtros avançados, preservando período, município, modalidade, bloco, tipo e busca.
 */
export function limparFiltrosAvancados() {
  const patch = {};
  for (const key of CHAVES_FILTROS_AVANCADOS) {
    patch[key] = CHAVES_FILTROS_ARRAY.has(key) ? [] : '';
  }
  return setFiltrosGlobais(patch);
}

/**
 * Reseta os filtros globais.
 * @param {{ manterPeriodo?: boolean, comPeriodoPadrao?: boolean }} [options]
 */
export function resetFiltros({ manterPeriodo = false, comPeriodoPadrao = true } = {}) {
  const prev = state;
  const fresh = createEmptyFiltrosGlobais({ comPeriodoPadrao });
  if (manterPeriodo) {
    fresh.de = state.filtrosGlobais.de;
    fresh.ate = state.filtrosGlobais.ate;
  }

  state = {
    ...state,
    filtrosGlobais: fresh,
    lancamentos: {
      ...state.lancamentos,
      deslocamento: 0,
    },
  };
  notify(['filtrosGlobais', 'lancamentos'], prev);
  return state.filtrosGlobais;
}

/**
 * Seleciona o município da aba 02 Município.
 * Regra de domínio: nunca aceita 'AL' (Fundo Estadual) nem vazio; mantém Maceió ('2704302') como fallback.
 */
export function setMunicipioDashboard(codigoIbge) {
  const clean = normalizeStringValue(codigoIbge);
  if (!clean || clean.toUpperCase() === CODIGO_FUNDO_ESTADUAL) {
    return state.municipioDashboard;
  }
  if (state.municipioDashboard === clean) {
    return state.municipioDashboard;
  }
  const prev = state;
  state = {
    ...state,
    municipioDashboard: clean,
  };
  notify(['municipioDashboard'], prev);
  return state.municipioDashboard;
}

/**
 * Atualiza parâmetros de paginação/ordenação da aba 03 Lançamentos.
 */
export function setLancamentos(patch = {}) {
  const prev = state;
  const next = { ...state.lancamentos };

  if (patch.limite !== undefined) {
    const parsed = Number(patch.limite);
    if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 500) {
      next.limite = parsed;
    }
  }
  if (patch.deslocamento !== undefined) {
    const parsed = Number(patch.deslocamento);
    if (Number.isInteger(parsed) && parsed >= 0) {
      next.deslocamento = parsed;
    }
  }
  if (patch.ordenarPor !== undefined && ORDENACOES_VALIDAS.includes(patch.ordenarPor)) {
    next.ordenarPor = patch.ordenarPor;
  }
  if (patch.direcao !== undefined && (patch.direcao === 'asc' || patch.direcao === 'desc')) {
    next.direcao = patch.direcao;
  }
  if (patch.detalheId !== undefined) {
    const id = patch.detalheId === null ? null : Number(patch.detalheId);
    next.detalheId = Number.isInteger(id) && id > 0 ? id : null;
  }

  const changedScopes = ['lancamentos'];
  let nextModais = state.modais;
  if (patch.detalheId !== undefined && nextModais.detalheLancamentoId !== next.detalheId) {
    nextModais = {
      ...nextModais,
      detalheLancamentoId: next.detalheId,
    };
    changedScopes.push('modais');
  }

  state = {
    ...state,
    lancamentos: next,
    modais: nextModais,
  };
  notify(changedScopes, prev);
  return state.lancamentos;
}

/**
 * Atualiza o estado do Comparativo A × B.
 */
export function setComparativo(patch = {}) {
  const prev = state;
  const current = state.comparativo;
  const next = { ...current };

  if (patch.modo === 'periodos' || patch.modo === 'municipios') {
    next.modo = patch.modo;
  }
  for (const field of ['deA', 'ateA', 'municipioA', 'deB', 'ateB', 'municipioB']) {
    if (patch[field] !== undefined) {
      next[field] = normalizeStringValue(patch[field]);
    }
  }
  if (patch.filtrosCompartilhados && typeof patch.filtrosCompartilhados === 'object') {
    next.filtrosCompartilhados = sanitizeFiltrosPatch(
      current.filtrosCompartilhados,
      patch.filtrosCompartilhados
    );
  }

  state = {
    ...state,
    comparativo: next,
  };
  notify(['comparativo'], prev);
  return state.comparativo;
}

export function setComparativoFiltrosCompartilhados(patch = {}) {
  return setComparativo({ filtrosCompartilhados: patch });
}

/* ============================================================================
 * Controle de Modais
 * ============================================================================ */

export function abrirCardMes(dadosMes) {
  if (!dadosMes || typeof dadosMes !== 'object') {
    return;
  }
  const prev = state;
  state = {
    ...state,
    modais: {
      ...state.modais,
      cardMes: { ...dadosMes },
    },
  };
  notify(['modais'], prev);
}

export function fecharCardMes() {
  if (state.modais.cardMes === null) {
    return;
  }
  const prev = state;
  state = {
    ...state,
    modais: {
      ...state.modais,
      cardMes: null,
    },
  };
  notify(['modais'], prev);
}

export function setFiltrosAvancadosAberto(aberto) {
  const flag = Boolean(aberto);
  if (state.modais.filtrosAvancadosAberto === flag) {
    return;
  }
  const prev = state;
  state = {
    ...state,
    modais: {
      ...state.modais,
      filtrosAvancadosAberto: flag,
    },
  };
  notify(['modais'], prev);
}

export function toggleFiltrosAvancados() {
  setFiltrosAvancadosAberto(!state.modais.filtrosAvancadosAberto);
}

export function abrirDetalheLancamento(id) {
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    return;
  }
  const prev = state;
  state = {
    ...state,
    lancamentos: {
      ...state.lancamentos,
      detalheId: numericId,
    },
    modais: {
      ...state.modais,
      detalheLancamentoId: numericId,
    },
  };
  notify(['modais', 'lancamentos'], prev);
}

export function fecharDetalheLancamento() {
  if (state.modais.detalheLancamentoId === null && state.lancamentos.detalheId === null) {
    return;
  }
  const prev = state;
  state = {
    ...state,
    lancamentos: {
      ...state.lancamentos,
      detalheId: null,
    },
    modais: {
      ...state.modais,
      detalheLancamentoId: null,
    },
  };
  notify(['modais', 'lancamentos'], prev);
}

export function abrirRelatorioPdf(tipo, opcoes = {}) {
  if (!TIPOS_RELATORIO_PDF.includes(tipo)) {
    return null;
  }
  const prev = state;
  const payload = {
    tipo,
    ...(opcoes && typeof opcoes === 'object' ? opcoes : {}),
  };
  state = {
    ...state,
    modais: {
      ...state.modais,
      relatorioPdfModal: payload,
    },
  };
  notify(['modais'], prev);
  return state.modais.relatorioPdfModal;
}

export function fecharRelatorioPdf() {
  if (state.modais.relatorioPdfModal === null) {
    return;
  }
  const prev = state;
  state = {
    ...state,
    modais: {
      ...state.modais,
      relatorioPdfModal: null,
    },
  };
  notify(['modais'], prev);
}

export function fecharTodosModais() {
  const prev = state;
  state = {
    ...state,
    lancamentos: {
      ...state.lancamentos,
      detalheId: null,
    },
    modais: {
      cardMes: null,
      filtrosAvancadosAberto: false,
      detalheLancamentoId: null,
      relatorioPdfModal: null,
    },
  };
  notify(['modais', 'lancamentos'], prev);
}

/* ============================================================================
 * Helpers de Contagem, Drill-Down e Projeção para a API
 * ============================================================================ */

/**
 * Conta quantos dos 11 filtros avançados estão preenchidos.
 */
export function contarFiltrosAvancadosAtivos(filtros = state.filtrosGlobais) {
  if (!filtros) {
    return 0;
  }
  let count = 0;
  for (const key of CHAVES_FILTROS_AVANCADOS) {
    const val = filtros[key];
    if (Array.isArray(val)) {
      if (val.length > 0) {
        count += 1;
      }
    } else if (typeof val === 'string' && val.trim() !== '') {
      count += 1;
    }
  }
  return count;
}

/**
 * Conta filtros ativos no total (exceto período padrão se ignorarPeriodo = true).
 */
export function contarTodosFiltrosAtivos(filtros = state.filtrosGlobais, { ignorarPeriodo = false } = {}) {
  if (!filtros) {
    return 0;
  }
  let count = 0;
  for (const [key, val] of Object.entries(filtros)) {
    if (ignorarPeriodo && (key === 'de' || key === 'ate')) {
      continue;
    }
    if (Array.isArray(val)) {
      if (val.length > 0) {
        count += 1;
      }
    } else if (typeof val === 'string' && val.trim() !== '') {
      count += 1;
    }
  }
  return count;
}

/**
 * Aplica um recorte específico (ex.: clique em mês, bloco ou município) e navega
 * diretamente para a aba 03 Lançamentos com paginação resetada.
 */
export function drillDownParaLancamentos(patchFiltros = {}, { replace = false } = {}) {
  const prev = state;
  const base = replace ? createEmptyFiltrosGlobais({ comPeriodoPadrao: false }) : state.filtrosGlobais;
  const nextFiltros = sanitizeFiltrosPatch(base, patchFiltros);

  state = {
    ...state,
    abaAtiva: 'lancamentos',
    filtrosGlobais: nextFiltros,
    lancamentos: {
      ...state.lancamentos,
      deslocamento: 0,
      detalheId: null,
    },
    modais: {
      ...state.modais,
      cardMes: null,
      detalheLancamentoId: null,
    },
  };
  notify(['abaAtiva', 'filtrosGlobais', 'lancamentos', 'modais'], prev);
  return state;
}

/**
 * Retorna um objeto limpo com os filtros globais prontos para envio em api.js.
 */
export function getFiltrosParaApi(filtros = state.filtrosGlobais) {
  const clean = {};
  if (!filtros) {
    return clean;
  }
  for (const [key, val] of Object.entries(filtros)) {
    if (Array.isArray(val)) {
      if (val.length > 0) {
        clean[key] = [...val];
      }
    } else if (typeof val === 'string' && val.trim() !== '') {
      clean[key] = val.trim();
    }
  }
  return clean;
}

/**
 * Monta os parâmetros corretos para GET /api/comparacao de acordo com o modo ativo.
 */
export function getParamsComparacaoParaApi(comparativo = state.comparativo) {
  const shared = comparativo.filtrosCompartilhados || {};
  const params = {};

  if (shared.tipoConsulta?.length) params.tipoConsulta = [...shared.tipoConsulta];
  if (shared.bloco?.length) params.bloco = [...shared.bloco];
  if (shared.tipoRepasse?.length) params.tipoRepasse = [...shared.tipoRepasse];
  if (shared.busca) params.busca = shared.busca;

  if (comparativo.modo === 'municipios') {
    if (shared.de) params.de = shared.de;
    if (shared.ate) params.ate = shared.ate;
    if (comparativo.municipioA) params.municipioA = comparativo.municipioA;
    if (comparativo.municipioB) params.municipioB = comparativo.municipioB;
  } else {
    if (shared.municipio) params.municipio = shared.municipio;
    if (comparativo.deA) params.deA = comparativo.deA;
    if (comparativo.ateA) params.ateA = comparativo.ateA;
    if (comparativo.deB) params.deB = comparativo.deB;
    if (comparativo.ateB) params.ateB = comparativo.ateB;
  }

  return params;
}

/* ============================================================================
 * Sincronização básica com window.location.hash
 * Formato: #/visao-geral?de=2025-01&ate=2025-12&municipio=2704302
 * ============================================================================ */

export function serializeStateToHash(currentState = state) {
  const params = new URLSearchParams();
  const f = currentState.filtrosGlobais;

  if (f.de) params.set('de', f.de);
  if (f.ate) params.set('ate', f.ate);
  if (f.municipio) params.set('municipio', f.municipio);
  if (f.busca) params.set('busca', f.busca);
  for (const tc of f.tipoConsulta) params.append('tipoConsulta', tc);
  for (const b of f.bloco) params.append('bloco', b);
  for (const tr of f.tipoRepasse) params.append('tipoRepasse', tr);

  if (currentState.abaAtiva === 'municipio' && currentState.municipioDashboard) {
    params.set('mun', currentState.municipioDashboard);
  }
  if (currentState.abaAtiva === 'comparativo' && currentState.comparativo.modo) {
    params.set('modo', currentState.comparativo.modo);
  }

  const query = params.toString();
  return `#/${currentState.abaAtiva}${query ? `?${query}` : ''}`;
}

export function syncToHash() {
  if (typeof window === 'undefined' || !window.location) {
    return;
  }
  const targetHash = serializeStateToHash(state);
  if (window.location.hash !== targetHash) {
    try {
      window.history.replaceState(null, '', targetHash);
    } catch {
      window.location.hash = targetHash;
    }
  }
}

export function syncFromHash() {
  if (typeof window === 'undefined' || !window.location) {
    return false;
  }
  const rawHash = (window.location.hash || '').replace(/^#\/?/, '');
  if (!rawHash) {
    return false;
  }

  const [abaPart, queryPart = ''] = rawHash.split('?');
  const aba = abaPart.trim();
  const params = new URLSearchParams(queryPart);

  const prev = state;
  const changedScopes = [];
  let nextAba = state.abaAtiva;
  let nextMunicipioDashboard = state.municipioDashboard;
  let nextComparativo = state.comparativo;
  let nextFiltros = state.filtrosGlobais;

  if (ABAS_VALIDAS.includes(aba) && aba !== state.abaAtiva) {
    nextAba = aba;
    changedScopes.push('abaAtiva');
  }

  if (queryPart) {
    const filtroPatch = {};
    if (params.has('de')) filtroPatch.de = params.get('de');
    if (params.has('ate')) filtroPatch.ate = params.get('ate');
    if (params.has('municipio')) filtroPatch.municipio = params.get('municipio');
    if (params.has('busca')) filtroPatch.busca = params.get('busca');
    if (params.has('tipoConsulta')) filtroPatch.tipoConsulta = params.getAll('tipoConsulta');
    if (params.has('bloco')) filtroPatch.bloco = params.getAll('bloco');
    if (params.has('tipoRepasse')) filtroPatch.tipoRepasse = params.getAll('tipoRepasse');

    if (Object.keys(filtroPatch).length > 0) {
      nextFiltros = sanitizeFiltrosPatch(state.filtrosGlobais, filtroPatch);
      changedScopes.push('filtrosGlobais');
    }

    const mun = normalizeStringValue(params.get('mun'));
    if (mun && mun.toUpperCase() !== CODIGO_FUNDO_ESTADUAL && mun !== state.municipioDashboard) {
      nextMunicipioDashboard = mun;
      changedScopes.push('municipioDashboard');
    }

    const modo = params.get('modo');
    if ((modo === 'periodos' || modo === 'municipios') && modo !== state.comparativo.modo) {
      nextComparativo = { ...state.comparativo, modo };
      changedScopes.push('comparativo');
    }
  }

  if (changedScopes.length === 0) {
    return false;
  }

  isApplyingHash = true;
  try {
    state = {
      ...state,
      abaAtiva: nextAba,
      filtrosGlobais: nextFiltros,
      municipioDashboard: nextMunicipioDashboard,
      comparativo: nextComparativo,
    };
    notify(changedScopes, prev);
  } finally {
    isApplyingHash = false;
  }

  return true;
}

/**
 * Inicializa sincronização bidirecional com window.location.hash.
 */
export function initHashSync() {
  if (typeof window === 'undefined' || hashSyncInitialized) {
    return;
  }
  hashSyncInitialized = true;
  syncFromHash();
  window.addEventListener('hashchange', () => {
    syncFromHash();
  });
}
