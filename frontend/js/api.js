/**
 * Cliente HTTP oficial do Front-End FNS Repasses (Alagoas).
 * 100% aderente ao CONTRATO-API-FRONTEND.md (back-end Java + SQLite).
 *
 * Recursos:
 * - Auto-detecção de base URL (proxy /api/*, ?api=, window.FNS_API_BASE ou fallback 127.0.0.1:8765)
 * - Serialização segura de parâmetros repetíveis sem strings vazias (evita HTTP 400)
 * - Allowlists por endpoint alinhadas a ServidorLocal.java
 * - Cancelamento de requisições concorrentes via AbortController (key + signal + timeout)
 */

export const DEFAULT_API_FALLBACK = 'http://127.0.0.1:8765';

export const REPEATABLE_PARAMS = Object.freeze(new Set([
  'tipoConsulta',
  'bloco',
  'tipoRepasse',
  'componente',
  'grupo',
  'acao',
  'documento',
  'cpfCnpj',
  'esfera',
  'processo',
  'proposta',
  'portaria',
  'ordemBancaria',
]));

export const COMMON_FILTER_KEYS = Object.freeze(new Set([
  'ano',
  'mes',
  'de',
  'ate',
  'municipio',
  'tipoConsulta',
  'bloco',
  'tipoRepasse',
  'busca',
  'componente',
  'grupo',
  'acao',
  'documento',
  'cpfCnpj',
  'entidade',
  'esfera',
  'processo',
  'proposta',
  'portaria',
  'ordemBancaria',
  'dataObDe',
  'dataObAte',
]));

export const EXPORT_FILTER_KEYS = Object.freeze(new Set([
  ...COMMON_FILTER_KEYS,
  'ordenarPor',
  'direcao',
]));

export const PAGINATED_FILTER_KEYS = Object.freeze(new Set([
  ...EXPORT_FILTER_KEYS,
  'limite',
  'deslocamento',
]));

export const COMPARISON_SIDE_KEYS = Object.freeze(new Set([
  'anoA',
  'mesA',
  'deA',
  'ateA',
  'municipioA',
  'anoB',
  'mesB',
  'deB',
  'ateB',
  'municipioB',
]));

export const COMPARISON_FILTER_KEYS = Object.freeze(new Set([
  ...COMMON_FILTER_KEYS,
  ...COMPARISON_SIDE_KEYS,
]));

export const UPDATE_FILTER_KEYS = Object.freeze(new Set([
  'de',
  'ate',
  'tipoConsulta',
]));

export const ANNUAL_FILTER_KEYS = Object.freeze(new Set([
  'ano',
  'municipio',
  'bloco',
]));

export const CGU_FILTER_KEYS = Object.freeze(new Set([
  'mes',
  'municipio',
  'limite',
  'deslocamento',
]));

const DEFAULT_ERROR_MESSAGES = Object.freeze({
  400: 'Os filtros enviados para a consulta são inválidos.',
  403: 'Acesso bloqueado pela política de origem local da API.',
  404: 'Registro ou recurso não encontrado na base local.',
  405: 'Operação não suportada por esta rota.',
  409: 'Já existe uma atualização do FNS em andamento.',
  500: 'Erro interno ao consultar o banco local.',
  502: 'Serviço local de dados indisponível. Verifique se o back-end está em execução.',
  503: 'Serviço local temporariamente indisponível.',
});

export class ApiError extends Error {
  constructor(message, {
    status = 0,
    code = 'API_ERROR',
    url = '',
    payload = null,
    isAbort = false,
    isNetworkError = false,
    cause = null,
  } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.url = url;
    this.payload = payload;
    this.isAbort = isAbort;
    this.isNetworkError = isNetworkError;
    if (cause) {
      this.cause = cause;
    }
  }
}

export function isAbortError(error) {
  return Boolean(
    error && (
      error.isAbort === true ||
      error.name === 'AbortError' ||
      error.code === 'ABORTED'
    )
  );
}

let customBaseUrl = null;
const inflightControllers = new Map();

function normalizeBaseUrl(rawUrl) {
  if (typeof rawUrl !== 'string') {
    return null;
  }
  const trimmed = rawUrl.trim();
  if (trimmed === '') {
    return '';
  }
  return trimmed.replace(/\/+$/, '');
}

/**
 * Define manualmente a URL base da API (use "" para proxy same-origin /api/*).
 */
export function setApiBaseUrl(url) {
  if (url === null || url === undefined) {
    customBaseUrl = null;
    return;
  }
  customBaseUrl = normalizeBaseUrl(String(url));
}

/**
 * Resolve a URL base da API seguindo a prioridade:
 * 1. Override programático via setApiBaseUrl()
 * 2. Query string ?api=... na URL do navegador
 * 3. Variável global window.FNS_API_BASE
 * 4. Auto-detecção: "" (proxy /api/*) em http(s): ou fallback http://127.0.0.1:8765
 */
export function getApiBaseUrl() {
  if (customBaseUrl !== null) {
    return customBaseUrl;
  }

  if (typeof window !== 'undefined' && window.location) {
    try {
      const searchParams = new URLSearchParams(window.location.search || '');
      if (searchParams.has('api')) {
        const queryApi = normalizeBaseUrl(searchParams.get('api'));
        if (queryApi !== null) {
          return queryApi;
        }
      }
    } catch {
      // Ignora erros de parsing da query string
    }

    if (typeof window.FNS_API_BASE === 'string') {
      const globalApi = normalizeBaseUrl(window.FNS_API_BASE);
      if (globalApi !== null) {
        return globalApi;
      }
    }

    const protocol = window.location.protocol;
    if (protocol === 'http:' || protocol === 'https:') {
      return '';
    }
  }

  return DEFAULT_API_FALLBACK;
}

function normalizeScalarValue(value) {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === 'boolean') {
    return value ? 'true' : 'false';
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      return null;
    }
    return String(value);
  }
  const text = String(value).trim();
  return text === '' ? null : text;
}

function normalizeRepeatableValues(value) {
  const list = Array.isArray(value) ? value : [value];
  const seen = new Set();
  const normalized = [];

  for (const item of list) {
    const clean = normalizeScalarValue(item);
    if (clean !== null && !seen.has(clean)) {
      seen.add(clean);
      normalized.push(clean);
    }
  }

  return normalized;
}

/**
 * Serializa um objeto de filtros para URLSearchParams sem valores vazios
 * e respeitando parâmetros repetíveis e allowlist do endpoint.
 */
export function buildSearchParams(params = {}, allowedKeys = null) {
  const searchParams = new URLSearchParams();
  if (!params || typeof params !== 'object') {
    return searchParams;
  }

  for (const [key, rawValue] of Object.entries(params)) {
    if (allowedKeys && !allowedKeys.has(key)) {
      continue;
    }
    if (rawValue === null || rawValue === undefined) {
      continue;
    }

    if (REPEATABLE_PARAMS.has(key)) {
      const values = normalizeRepeatableValues(rawValue);
      for (const val of values) {
        searchParams.append(key, val);
      }
    } else {
      const scalar = Array.isArray(rawValue)
        ? normalizeRepeatableValues(rawValue)[0] ?? null
        : normalizeScalarValue(rawValue);
      if (scalar !== null) {
        searchParams.set(key, scalar);
      }
    }
  }

  return searchParams;
}

export function buildQueryString(params = {}, allowedKeys = null) {
  const qs = buildSearchParams(params, allowedKeys).toString();
  return qs ? `?${qs}` : '';
}

export function resolveApiUrl(path, params = null, allowedKeys = null) {
  const base = getApiBaseUrl();
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const query = params ? buildQueryString(params, allowedKeys) : '';
  return `${base}${cleanPath}${query}`;
}

/**
 * Cancela uma requisição em andamento associada a uma chave lógica.
 */
export function cancelRequest(key) {
  if (!key) {
    return;
  }
  const controller = inflightControllers.get(key);
  if (controller) {
    inflightControllers.delete(key);
    controller.abort();
  }
}

/**
 * Cancela todas as requisições gerenciadas por chave lógica.
 */
export function cancelAllRequests() {
  for (const controller of inflightControllers.values()) {
    controller.abort();
  }
  inflightControllers.clear();
}

async function parseResponseBody(response) {
  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  if (response.status === 204) {
    return null;
  }
  if (contentType.includes('application/json')) {
    try {
      return await response.json();
    } catch {
      return null;
    }
  }
  try {
    const text = await response.text();
    if (!text) {
      return null;
    }
    try {
      return JSON.parse(text);
    } catch {
      return { mensagem: text };
    }
  } catch {
    return null;
  }
}

function createCombinedSignal({ key, signal: externalSignal, timeoutMs }) {
  const controller = new AbortController();
  let timeoutId = null;
  let onExternalAbort = null;

  if (key) {
    cancelRequest(key);
    inflightControllers.set(key, controller);
  }

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      onExternalAbort = () => controller.abort(externalSignal.reason);
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  if (Number.isFinite(timeoutMs) && timeoutMs > 0) {
    timeoutId = setTimeout(() => {
      controller.abort(new Error('TIMEOUT'));
    }, timeoutMs);
  }

  const cleanup = () => {
    if (timeoutId !== null) {
      clearTimeout(timeoutId);
    }
    if (externalSignal && onExternalAbort) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
    if (key && inflightControllers.get(key) === controller) {
      inflightControllers.delete(key);
    }
  };

  return { signal: controller.signal, cleanup };
}

async function requestJson(path, {
  method = 'GET',
  params = null,
  allowedKeys = null,
  key = null,
  signal = null,
  timeoutMs = 0,
  headers = {},
} = {}) {
  const url = resolveApiUrl(path, params, allowedKeys);
  const { signal: combinedSignal, cleanup } = createCombinedSignal({ key, signal, timeoutMs });

  try {
    const response = await fetch(url, {
      method,
      headers: {
        Accept: 'application/json',
        ...headers,
      },
      signal: combinedSignal,
    });

    const payload = await parseResponseBody(response);

    if (!response.ok) {
      const serverMsg =
        (payload && typeof payload.erro === 'string' && payload.erro.trim()) ||
        (payload && typeof payload.mensagem === 'string' && payload.mensagem.trim()) ||
        DEFAULT_ERROR_MESSAGES[response.status] ||
        `Erro HTTP ${response.status} ao consultar a API.`;

      throw new ApiError(serverMsg, {
        status: response.status,
        code: `HTTP_${response.status}`,
        url,
        payload,
      });
    }

    return payload;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    if (error && error.name === 'AbortError') {
      throw new ApiError('Requisição cancelada.', {
        status: 0,
        code: 'ABORTED',
        url,
        isAbort: true,
        cause: error,
      });
    }

    throw new ApiError(
      'Não foi possível conectar ao serviço local de dados. Verifique se o back-end está em execução.',
      {
        status: 0,
        code: 'NETWORK_ERROR',
        url,
        isNetworkError: true,
        cause: error,
      }
    );
  } finally {
    cleanup();
  }
}

/* ============================================================================
 * 1. Saúde, Fontes e Cobertura
 * ============================================================================ */

export function getSaude(options = {}) {
  return requestJson('/api/saude', { ...options, method: 'GET' });
}

export function getFontes(options = {}) {
  return requestJson('/api/fontes', { ...options, method: 'GET' });
}

export function getCobertura(options = {}) {
  return requestJson('/api/cobertura', { ...options, method: 'GET' });
}

export function getCoberturaRecorte(filtros = {}, options = {}) {
  return requestJson('/api/cobertura/recorte', {
    ...options,
    method: 'GET',
    params: filtros,
    allowedKeys: COMMON_FILTER_KEYS,
  });
}

/* ============================================================================
 * 2. Opções Dinâmicas, KPIs, Resumos e Ranking Municipal
 * ============================================================================ */

export function getOpcoes(filtros = {}, options = {}) {
  return requestJson('/api/opcoes', {
    ...options,
    method: 'GET',
    params: filtros,
    allowedKeys: COMMON_FILTER_KEYS,
  });
}

export function getTotais(filtros = {}, options = {}) {
  return requestJson('/api/totais', {
    ...options,
    method: 'GET',
    params: filtros,
    allowedKeys: COMMON_FILTER_KEYS,
  });
}

export function getResumo(filtros = {}, options = {}) {
  return requestJson('/api/resumo', {
    ...options,
    method: 'GET',
    params: filtros,
    allowedKeys: COMMON_FILTER_KEYS,
  });
}

export function getResumoMunicipios(filtros = {}, options = {}) {
  return requestJson('/api/resumo/municipios', {
    ...options,
    method: 'GET',
    params: filtros,
    allowedKeys: COMMON_FILTER_KEYS,
  });
}

/* ============================================================================
 * 3. Lançamentos Paginados, Detalhe por ID e Exportação CSV
 * ============================================================================ */

export function getRepasses(filtrosPaginados = {}, options = {}) {
  return requestJson('/api/repasses', {
    ...options,
    method: 'GET',
    params: filtrosPaginados,
    allowedKeys: PAGINATED_FILTER_KEYS,
  });
}

export function getRepassePorId(id, options = {}) {
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    return Promise.reject(
      new ApiError('Identificador do lançamento inválido.', {
        status: 400,
        code: 'INVALID_ID',
        url: `/api/repasses/${encodeURIComponent(String(id ?? ''))}`,
      })
    );
  }
  return requestJson(`/api/repasses/${numericId}`, {
    ...options,
    method: 'GET',
  });
}

export function getExportarCsvUrl(filtrosExportacao = {}) {
  return resolveApiUrl('/api/repasses/exportar.csv', filtrosExportacao, EXPORT_FILTER_KEYS);
}

/* ============================================================================
 * 4. Comparativo Lado a Lado (A × B)
 * ============================================================================ */

export function getComparacao(paramsComparacao = {}, options = {}) {
  return requestJson('/api/comparacao', {
    ...options,
    method: 'GET',
    params: paramsComparacao,
    allowedKeys: COMPARISON_FILTER_KEYS,
  });
}

/* ============================================================================
 * 5. Atualização Sob Demanda com o Portal FNS
 * ============================================================================ */

export function getAtualizacoes(options = {}) {
  return requestJson('/api/atualizacoes', {
    ...options,
    method: 'GET',
  });
}

/**
 * Dispara atualização assíncrona via POST /api/atualizacoes.
 * Parâmetros opcionais: { de, ate, tipoConsulta } enviados na query string
 * conforme contrato de ServidorLocal.java.
 * Em 202 Accepted retorna SituacaoAtualizacao; em 409 lança ApiError com payload.
 */
export function iniciarAtualizacao(payload = {}, options = {}) {
  return requestJson('/api/atualizacoes', {
    ...options,
    method: 'POST',
    params: payload,
    allowedKeys: UPDATE_FILTER_KEYS,
  });
}

/* ============================================================================
 * 6. Fontes Complementares (Rotas Isoladas — nunca somar com FNS Mensal)
 * ============================================================================ */

export function getRepassesAnuais(params = {}, options = {}) {
  return requestJson('/api/repasses-anuais', {
    ...options,
    method: 'GET',
    params,
    allowedKeys: ANNUAL_FILTER_KEYS,
  });
}

export function getTransferenciasCgu(params = {}, options = {}) {
  return requestJson('/api/transferencias-cgu', {
    ...options,
    method: 'GET',
    params,
    allowedKeys: CGU_FILTER_KEYS,
  });
}
