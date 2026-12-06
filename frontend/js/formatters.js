/**
 * Formatadores de domínio para o FNS Repasses (Alagoas).
 *
 * Regras invioláveis:
 * - Valores monetários chegam em centavos inteiros; dividir por 100 apenas na exibição.
 * - Campos ausentes/nulos retornam "—".
 * - Linguagem humana por extenso (ex.: "Julho de 2025 · Fundo a Fundo").
 * - Escape HTML obrigatório para qualquer texto oriundo da API.
 */

export const EMPTY_DISPLAY = '—';

export const MESES_EXTENSO = Object.freeze([
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
]);

export const MESES_CURTOS = Object.freeze([
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
]);

const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const brlNoCentsFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const integerFormatter = new Intl.NumberFormat('pt-BR', {
  maximumFractionDigits: 0,
});

const compactDecimalFormatter = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const compactMilFormatter = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 1,
});

const dateTimeBrFormatter = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

function toFiniteNumber(value) {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

/**
 * Formata valor monetário em BRL a partir de centavos inteiros.
 * Retorna "—" quando nulo, indefinido ou inválido.
 */
export function formatCurrencyFromCentavos(centavos, { signed = false, showCents = true } = {}) {
  const num = toFiniteNumber(centavos);
  if (num === null) {
    return EMPTY_DISPLAY;
  }

  const formatter = showCents ? brlFormatter : brlNoCentsFormatter;
  const reais = num / 100;

  if (signed && num > 0) {
    return `+${formatter.format(reais)}`;
  }
  return formatter.format(reais);
}

/**
 * Formata centavos em formato compacto para gráficos e cards (ex.: R$ 128,4 mi, R$ 2,3 bi, R$ 450 mil).
 */
export function formatCurrencyCompact(centavos, { signed = false } = {}) {
  const num = toFiniteNumber(centavos);
  if (num === null) {
    return EMPTY_DISPLAY;
  }

  const reais = num / 100;
  const absReais = Math.abs(reais);
  const signPrefix = num < 0 ? '-' : signed && num > 0 ? '+' : '';

  if (absReais >= 1_000_000_000) {
    const val = compactDecimalFormatter.format(absReais / 1_000_000_000);
    return `${signPrefix}R$ ${val} bi`;
  }
  if (absReais >= 1_000_000) {
    const val = compactDecimalFormatter.format(absReais / 1_000_000);
    return `${signPrefix}R$ ${val} mi`;
  }
  if (absReais >= 1_000) {
    const val = compactMilFormatter.format(absReais / 1_000);
    return `${signPrefix}R$ ${val} mil`;
  }

  const formatted = brlFormatter.format(absReais);
  return `${signPrefix}${formatted}`;
}

/**
 * Formata número inteiro com separador de milhar pt-BR.
 */
export function formatInteger(n) {
  const num = toFiniteNumber(n);
  if (num === null) {
    return EMPTY_DISPLAY;
  }
  return integerFormatter.format(Math.trunc(num));
}

/**
 * Formata percentual em pt-BR (entrada na escala percentual, ex.: -39.82 -> "-39,8%").
 */
export function formatPercent(val, { signed = false, decimals = 1 } = {}) {
  const num = toFiniteNumber(val);
  if (num === null) {
    return EMPTY_DISPLAY;
  }

  const formatter = new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  const absFormatted = formatter.format(Math.abs(num));
  if (num < 0) {
    return `-${absFormatted}%`;
  }
  if (signed && num > 0) {
    return `+${absFormatted}%`;
  }
  return `${absFormatted}%`;
}

function parseCompetencia(input) {
  if (!input) {
    return null;
  }

  if (typeof input === 'object' && input.ano && input.mes) {
    const ano = Number(input.ano);
    const mes = Number(input.mes);
    if (Number.isInteger(ano) && Number.isInteger(mes) && mes >= 1 && mes <= 12) {
      return { ano, mes };
    }
    return null;
  }

  const text = String(input).trim();
  const matchMonth = /^(\d{4})-(\d{1,2})$/.exec(text);
  if (matchMonth) {
    const ano = Number(matchMonth[1]);
    const mes = Number(matchMonth[2]);
    if (mes >= 1 && mes <= 12) {
      return { ano, mes };
    }
    return null;
  }

  const matchYear = /^(\d{4})$/.exec(text);
  if (matchYear) {
    return { ano: Number(matchYear[1]), mes: null };
  }

  return null;
}

/**
 * Formata competência ("2025-07" ou { ano: 2025, mes: 7 }) por extenso: "Julho de 2025".
 */
export function formatCompetenciaPorExtenso(competencia) {
  const parsed = parseCompetencia(competencia);
  if (!parsed) {
    return EMPTY_DISPLAY;
  }
  if (parsed.mes === null) {
    return String(parsed.ano);
  }
  return `${MESES_EXTENSO[parsed.mes - 1]} de ${parsed.ano}`;
}

/**
 * Formata competência ("2025-07" ou { ano: 2025, mes: 7 }) curta: "Jul/25".
 */
export function formatCompetenciaCurta(competencia) {
  const parsed = parseCompetencia(competencia);
  if (!parsed) {
    return EMPTY_DISPLAY;
  }
  if (parsed.mes === null) {
    return String(parsed.ano);
  }
  const anoCurto = String(parsed.ano).slice(-2).padStart(2, '0');
  return `${MESES_CURTOS[parsed.mes - 1]}/${anoCurto}`;
}

/**
 * Formata intervalo de competências em linguagem natural:
 * - ("2025-07", "2025-07") -> "Julho de 2025"
 * - ("2025-01", "2025-07") -> "Janeiro a Julho de 2025"
 * - ("2024-01", "2025-07") -> "Janeiro de 2024 a Julho de 2025"
 * - ("", "") -> "Todo o histórico"
 */
export function formatPeriodoPorExtenso(de, ate) {
  const inicio = parseCompetencia(de);
  const fim = parseCompetencia(ate);

  if (!inicio && !fim) {
    return 'Todo o histórico';
  }
  if (inicio && !fim) {
    return `A partir de ${formatCompetenciaPorExtenso(de)}`;
  }
  if (!inicio && fim) {
    return `Até ${formatCompetenciaPorExtenso(ate)}`;
  }

  if (inicio.ano === fim.ano) {
    if (inicio.mes === null && fim.mes === null) {
      return String(inicio.ano);
    }
    const mesInicio = inicio.mes ?? 1;
    const mesFim = fim.mes ?? 12;
    if (mesInicio === mesFim) {
      return `${MESES_EXTENSO[mesInicio - 1]} de ${inicio.ano}`;
    }
    return `${MESES_EXTENSO[mesInicio - 1]} a ${MESES_EXTENSO[mesFim - 1]} de ${inicio.ano}`;
  }

  const labelInicio = inicio.mes === null
    ? `Janeiro de ${inicio.ano}`
    : `${MESES_EXTENSO[inicio.mes - 1]} de ${inicio.ano}`;
  const labelFim = fim.mes === null
    ? `Dezembro de ${fim.ano}`
    : `${MESES_EXTENSO[fim.mes - 1]} de ${fim.ano}`;

  return `${labelInicio} a ${labelFim}`;
}

/**
 * Formata código(s) de modalidade do FNS em rótulo humano.
 * 2 -> "Fundo a Fundo", 3 -> "Outros Pagamentos", ambas/vazio -> "Todas as modalidades".
 */
export function formatModalidade(tipoConsulta) {
  if (tipoConsulta === null || tipoConsulta === undefined || tipoConsulta === '') {
    return 'Todas as modalidades';
  }

  const list = (Array.isArray(tipoConsulta) ? tipoConsulta : [tipoConsulta])
    .map((item) => String(item).trim())
    .filter((item) => item === '2' || item === '3');

  const unique = [...new Set(list)];

  if (unique.length === 0 || unique.length >= 2) {
    return 'Todas as modalidades';
  }
  return unique[0] === '2' ? 'Fundo a Fundo' : 'Outros Pagamentos';
}

/**
 * Formata data ISO ("2025-07-15" ou timestamp ISO) para "15/07/2025".
 */
export function formatDataBr(isoDate) {
  if (!isoDate) {
    return EMPTY_DISPLAY;
  }
  const text = String(isoDate).trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (!match) {
    return EMPTY_DISPLAY;
  }
  const [, year, month, day] = match;
  const m = Number(month);
  const d = Number(day);
  if (m < 1 || m > 12 || d < 1 || d > 31) {
    return EMPTY_DISPLAY;
  }
  return `${day}/${month}/${year}`;
}

/**
 * Formata data/hora ISO UTC para data e hora em pt-BR (ex.: "06/12/2026, 01:57").
 */
export function formatDataHoraBr(isoDateTime) {
  if (!isoDateTime) {
    return EMPTY_DISPLAY;
  }
  const date = new Date(isoDateTime);
  if (Number.isNaN(date.getTime())) {
    return formatDataBr(isoDateTime);
  }
  return dateTimeBrFormatter.format(date).replace(', ', ' às ');
}

/**
 * Formata CPF (11 dígitos) ou CNPJ (14 dígitos), preservando UG e outros códigos.
 */
export function formatDocumento(doc) {
  if (doc === null || doc === undefined) {
    return EMPTY_DISPLAY;
  }
  const raw = String(doc).trim();
  if (!raw) {
    return EMPTY_DISPLAY;
  }

  // Se contiver letras (ex.: códigos alfanuméricos), preserva integralmente
  if (/[a-zA-Z]/.test(raw)) {
    return raw;
  }

  const digits = raw.replace(/\D/g, '');
  if (digits.length === 11) {
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
  }
  if (digits.length === 14) {
    return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12)}`;
  }

  // Preserva códigos UG (ex.: 257001) ou outros comprimentos sem adulterar
  return raw;
}

/**
 * Retorna texto seguro ou "—" se nulo, indefinido ou vazio.
 */
export function safeText(value, fallback = EMPTY_DISPLAY) {
  if (value === null || value === undefined) {
    return fallback;
  }
  const text = String(value).trim();
  return text === '' ? fallback : text;
}

const HTML_ESCAPE_MAP = Object.freeze({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
});

/**
 * Escapa caracteres especiais HTML para prevenir XSS ao renderizar dados da API.
 */
export function escapeHtml(str) {
  if (str === null || str === undefined) {
    return '';
  }
  return String(str).replace(/[&<>"']/g, (char) => HTML_ESCAPE_MAP[char]);
}
