/**
 * ==========================================================================
 * FNS Repasses (Alagoas) — Controles Customizados Neo-Pop (V7.1.7 · A04)
 * Substitui 100% dos <select> e <input type="month"> nativos do SO por
 * controles acessíveis Neo-Pop, preservando os inputs nativos sincronizados.
 * Zero dependências externas · ES Module puro.
 * ==========================================================================
 */

const MONTH_LABELS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const DEFAULT_MIN_YEAR = 2004;
const DEFAULT_MAX_YEAR = 2026;
const SEARCH_THRESHOLD = 8;

const CHEVRON_SVG = `<svg viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M2.5 4.25L6 7.75L9.5 4.25" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const SEARCH_SVG = `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="7" cy="7" r="4.8" stroke="currentColor" stroke-width="1.8"/><path d="M10.7 10.7L14 14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`;
const CALENDAR_SVG = `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="2" y="3" width="12" height="11" rx="2" stroke="currentColor" stroke-width="1.6"/><path d="M5 1.8V4.2M11 1.8V4.2M2 6.5H14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`;

let activeController = null;
let globalListenersBound = false;
let idSeq = 0;
const periodSyncMap = new WeakMap();

/** Remove acentos e normaliza para busca rápida. */
function normalizeText(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/** Formata 'AAAA-MM' em 'Jan/2025' (ou 'Qualquer mês' se vazio). */
function formatYm(ym) {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return 'Qualquer mês';
  const [y, m] = ym.split('-');
  const idx = Number(m) - 1;
  if (idx < 0 || idx > 11) return ym;
  return `${MONTH_LABELS[idx]}/${y}`;
}

/** Converte 'AAAA-MM' em número total de meses para comparações/contagem. */
function ymToMonths(ym) {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return null;
  const [y, m] = ym.split('-').map(Number);
  return y * 12 + (m - 1);
}

/** Converte ano + mês (1..12) em 'AAAA-MM'. */
function toYm(year, month1) {
  return `${String(year).padStart(4, '0')}-${String(month1).padStart(2, '0')}`;
}

/** Retorna 'AAAA-MM' atual limitado ao teto do recorte. */
function getTodayYm() {
  const now = new Date();
  return toYm(now.getFullYear(), now.getMonth() + 1);
}

/** Extrai título e subtítulo discreto de uma <option>. */
function parseOptionDisplay(opt) {
  const raw = String(opt.textContent || '').replace(/\s+/g, ' ').trim();
  if (opt.dataset && opt.dataset.sub) {
    return { title: raw, sub: opt.dataset.sub.trim() };
  }
  const dotIdx = raw.indexOf(' · ');
  if (dotIdx > 0) {
    return {
      title: raw.slice(0, dotIdx).trim(),
      sub: raw.slice(dotIdx + 3).trim(),
    };
  }
  const ibgeMatch = raw.match(/^(.*?)\s*\((\d{7})\)\s*$/);
  if (ibgeMatch) {
    return {
      title: ibgeMatch[1].trim(),
      sub: `IBGE ${ibgeMatch[2]}`,
    };
  }
  return { title: raw, sub: '' };
}

/** Fecha o popover atualmente aberto (garante no máximo 1 aberto por vez). */
function closeActivePopover(returnFocus = false) {
  if (!activeController) return;
  const ctrl = activeController;
  activeController = null;
  ctrl.close(returnFocus);
}

/** Reposiciona um popover para nunca sair da viewport (Desktop e Mobile 390px). */
function positionPopover(wrap, popover) {
  popover.classList.remove('is-align-right', 'is-drop-up');
  popover.style.left = '';
  popover.style.right = '';

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const wrapRect = wrap.getBoundingClientRect();
  const popRect = popover.getBoundingClientRect();

  // Verifica overflow horizontal à direita
  if (wrapRect.left + popRect.width > vw - 12) {
    if (wrapRect.right - popRect.width >= 12) {
      popover.classList.add('is-align-right');
    } else {
      // Mobile estreito: centraliza / ancora dentro da margem de 12px
      const shift = Math.max(12 - wrapRect.left, vw - 12 - popRect.width - wrapRect.left);
      popover.style.left = `${Math.round(shift)}px`;
    }
  }

  // Verifica overflow vertical na parte inferior
  const spaceBelow = vh - wrapRect.bottom - 12;
  const spaceAbove = wrapRect.top - 12;
  if (popRect.height > spaceBelow && spaceAbove > spaceBelow) {
    popover.classList.add('is-drop-up');
  }
}

/** Registra listeners globais singleton (clique fora, Escape, resize). */
function ensureGlobalListeners() {
  if (globalListenersBound) return;
  globalListenersBound = true;

  document.addEventListener('pointerdown', (e) => {
    if (!activeController) return;
    if (!document.contains(activeController.wrap)) {
      activeController = null;
      return;
    }
    if (!activeController.wrap.contains(e.target)) {
      closeActivePopover(false);
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && activeController) {
      e.preventDefault();
      e.stopPropagation();
      closeActivePopover(true);
    }
  });

  window.addEventListener('resize', () => {
    if (!activeController) return;
    if (!document.contains(activeController.wrap)) {
      activeController = null;
      return;
    }
    positionPopover(activeController.wrap, activeController.popover);
  });
}

/* ==========================================================================
   1. enhanceNeoSelects(root = document)
   ========================================================================== */
export function enhanceNeoSelects(root = document) {
  if (!root || typeof root.querySelectorAll !== 'function') return;
  ensureGlobalListeners();

  const selects = root.querySelectorAll('select');
  selects.forEach((selectEl) => {
    if (selectEl.dataset.neoEnhanced === '1') return;
    if (selectEl.multiple) return;

    selectEl.dataset.neoEnhanced = '1';
    selectEl.classList.add('neo-select-native');
    selectEl.tabIndex = -1;

    const uid = `neo-sel-${++idSeq}`;
    const isCompact =
      selectEl.id === 'lanc-limite' ||
      Boolean(selectEl.closest('.pagination-bar, .pagination-controls'));

    const wrap = document.createElement('div');
    wrap.className = `neo-select-wrap${isCompact ? ' neo-select-wrap--compact' : ''}`;

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'neo-select-trigger neo-focus';
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-controls', `${uid}-list`);
    if (selectEl.getAttribute('aria-label')) {
      trigger.setAttribute('aria-label', selectEl.getAttribute('aria-label'));
    }

    const triggerText = document.createElement('span');
    triggerText.className = 'neo-select-trigger__text';
    const chevron = document.createElement('span');
    chevron.className = 'neo-select-chevron';
    chevron.innerHTML = CHEVRON_SVG;
    trigger.append(triggerText, chevron);

    const popover = document.createElement('div');
    popover.className = 'neo-select-popover';

    const searchWrap = document.createElement('div');
    searchWrap.className = 'neo-select-search-wrap';
    const searchIcon = document.createElement('span');
    searchIcon.className = 'neo-select-search-wrap__icon';
    searchIcon.innerHTML = SEARCH_SVG;
    const searchInput = document.createElement('input');
    searchInput.type = 'search';
    searchInput.className = 'neo-select-search';
    searchInput.placeholder = 'Buscar opção ou código IBGE...';
    searchInput.setAttribute('autocomplete', 'off');
    searchInput.setAttribute('aria-label', 'Filtrar opções');
    searchWrap.append(searchIcon, searchInput);

    const listEl = document.createElement('div');
    listEl.id = `${uid}-list`;
    listEl.className = 'neo-select-list neo-scroll';
    listEl.setAttribute('role', 'listbox');

    popover.append(searchWrap, listEl);
    wrap.append(trigger, popover);

    selectEl.insertAdjacentElement('afterend', wrap);

    let items = [];
    let filteredItems = [];
    let highlightedIdx = -1;
    let isOpen = false;

    function readOptions() {
      items = Array.from(selectEl.options).map((opt, index) => {
        const { title, sub } = parseOptionDisplay(opt);
        return {
          index,
          value: opt.value,
          title,
          sub,
          disabled: opt.disabled,
          searchKey: normalizeText(`${title} ${sub} ${opt.value}`),
        };
      });

      const showSearch = items.length >= SEARCH_THRESHOLD;
      searchWrap.style.display = showSearch ? '' : 'none';
      if (showSearch) {
        const hasIbge = items.some((it) => /\b\d{7}\b/.test(it.searchKey));
        searchInput.placeholder = hasIbge ? 'Buscar município ou código IBGE...' : 'Buscar opção...';
      }
      updateTriggerLabel();
    }

    function updateTriggerLabel() {
      const selectedOpt = selectEl.options[selectEl.selectedIndex];
      if (selectedOpt) {
        const { title, sub } = parseOptionDisplay(selectedOpt);
        triggerText.textContent = sub && /^\d{7}$/.test(selectedOpt.value)
          ? `${title} · ${sub}`
          : title;
      } else {
        triggerText.textContent = 'Selecionar...';
      }
      trigger.disabled = Boolean(selectEl.disabled);
    }

    function renderList(query = '') {
      const norm = normalizeText(query);
      filteredItems = norm
        ? items.filter((it) => it.searchKey.includes(norm))
        : items.slice();

      listEl.innerHTML = '';

      if (filteredItems.length === 0) {
        highlightedIdx = -1;
        const empty = document.createElement('div');
        empty.className = 'neo-select-empty';
        empty.textContent = 'Nenhuma opção encontrada.';
        listEl.appendChild(empty);
        return;
      }

      const currentVal = selectEl.value;
      let selectedVisibleIdx = -1;

      const frag = document.createDocumentFragment();
      filteredItems.forEach((it, idx) => {
        const isSelected = it.value === currentVal;
        if (isSelected) selectedVisibleIdx = idx;

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'neo-select-option';
        btn.setAttribute('role', 'option');
        btn.setAttribute('aria-selected', isSelected ? 'true' : 'false');
        btn.dataset.value = it.value;
        btn.dataset.idx = String(idx);
        if (it.disabled) btn.disabled = true;

        const main = document.createElement('span');
        main.className = 'neo-select-option__main';

        const titleEl = document.createElement('span');
        titleEl.className = 'neo-select-option__title';
        titleEl.textContent = it.title;
        main.appendChild(titleEl);

        if (it.sub) {
          const subEl = document.createElement('span');
          subEl.className = 'neo-select-option__sub';
          subEl.textContent = it.sub;
          main.appendChild(subEl);
        }

        btn.appendChild(main);

        if (isSelected) {
          const check = document.createElement('span');
          check.className = 'neo-select-option__check';
          check.setAttribute('aria-hidden', 'true');
          check.textContent = '✓';
          btn.appendChild(check);
        }

        btn.addEventListener('mouseenter', () => setHighlight(idx, false));
        btn.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          if (!it.disabled) selectValue(it.value);
        });

        frag.appendChild(btn);
      });

      listEl.appendChild(frag);
      highlightedIdx = selectedVisibleIdx >= 0 ? selectedVisibleIdx : 0;
      applyHighlight(false);
    }

    function applyHighlight(scrollIntoView = true) {
      const nodes = listEl.querySelectorAll('.neo-select-option');
      nodes.forEach((node, idx) => {
        const active = idx === highlightedIdx;
        node.dataset.highlighted = active ? 'true' : 'false';
        if (active && scrollIntoView) {
          node.scrollIntoView({ block: 'nearest' });
        }
      });
    }

    function setHighlight(nextIdx, scroll = true) {
      if (filteredItems.length === 0) return;
      const len = filteredItems.length;
      highlightedIdx = ((nextIdx % len) + len) % len;
      applyHighlight(scroll);
    }

    function selectValue(val) {
      const changed = selectEl.value !== val;
      selectEl.value = val;
      updateTriggerLabel();
      closeActivePopover(true);
      if (changed) {
        selectEl.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }

    const controller = {
      wrap,
      popover,
      close(returnFocus = false) {
        if (!isOpen) return;
        isOpen = false;
        popover.classList.remove('is-open');
        trigger.setAttribute('aria-expanded', 'false');
        if (returnFocus && document.contains(trigger)) {
          trigger.focus();
        }
      },
    };

    function openPopover() {
      if (selectEl.disabled) return;
      if (isOpen) {
        closeActivePopover(true);
        return;
      }
      closeActivePopover(false);
      readOptions();
      searchInput.value = '';
      renderList('');

      isOpen = true;
      activeController = controller;
      popover.classList.add('is-open');
      trigger.setAttribute('aria-expanded', 'true');
      positionPopover(wrap, popover);

      const selectedNode = listEl.querySelector('.neo-select-option[aria-selected="true"]');
      if (selectedNode) {
        selectedNode.scrollIntoView({ block: 'nearest' });
      }

      if (items.length >= SEARCH_THRESHOLD) {
        requestAnimationFrame(() => searchInput.focus());
      }
    }

    function handleKeyNavigation(e) {
      if (!isOpen) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openPopover();
        }
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlight(highlightedIdx + 1, true);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlight(highlightedIdx - 1, true);
      } else if (e.key === 'Home') {
        e.preventDefault();
        setHighlight(0, true);
      } else if (e.key === 'End') {
        e.preventDefault();
        setHighlight(filteredItems.length - 1, true);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const chosen = filteredItems[highlightedIdx];
        if (chosen && !chosen.disabled) selectValue(chosen.value);
      }
    }

    trigger.addEventListener('click', (e) => {
      e.preventDefault();
      openPopover();
    });
    trigger.addEventListener('keydown', handleKeyNavigation);

    searchInput.addEventListener('input', () => {
      renderList(searchInput.value);
    });
    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter') {
        handleKeyNavigation(e);
      }
    });

    // Sincroniza se o valor do <select> mudar externamente ou ao focar via label/JS
    selectEl.addEventListener('change', () => updateTriggerLabel());
    selectEl.addEventListener('focus', () => {
      if (document.contains(trigger)) trigger.focus();
    });

    if (selectEl.id) {
      const label = root.querySelector?.(`label[for="${CSS.escape(selectEl.id)}"]`) ||
        document.querySelector(`label[for="${CSS.escape(selectEl.id)}"]`);
      if (label && !label.dataset.neoSelectLabelBound) {
        label.dataset.neoSelectLabelBound = '1';
        label.addEventListener('click', (e) => {
          e.preventDefault();
          trigger.focus();
          openPopover();
        });
      }
    }

    // Observa mudanças dinâmicas nas <option>
    const observer = new MutationObserver(() => {
      if (!document.contains(selectEl)) {
        observer.disconnect();
        return;
      }
      readOptions();
      if (isOpen) renderList(searchInput.value);
    });
    observer.observe(selectEl, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled'] });

    readOptions();
  });
}

/* ==========================================================================
   2. enhanceNeoPeriodPickers(root = document)
   ========================================================================== */

/** Detecta se o input month pertence a um par De → Até e retorna { role, deInput, ateInput }. */
function detectPeriodPair(inputEl, root) {
  // 1) Container explícito de intervalo (.period-range-group / .date-range-group)
  const rangeGroup = inputEl.closest('.period-range-group, .date-range-group');
  if (rangeGroup) {
    const months = Array.from(rangeGroup.querySelectorAll('input[type="month"]'));
    if (months.length === 2) {
      return {
        isRange: true,
        role: months[0] === inputEl ? 'de' : 'ate',
        deInput: months[0],
        ateInput: months[1],
      };
    }
  }

  // 2) Par por convenção de id / name no mesmo formulário ou bloco de filtros
  const scope = inputEl.closest('form, .context-bar, .filters-bar, .panel-card__body') || root;
  const id = inputEl.id || '';
  const name = inputEl.name || '';

  const pairCandidates = [
    [/(-de)$/i, '-ate', 'de'],
    [/(-ate)$/i, '-de', 'ate'],
    [/(-de-a)$/i, '-ate-a', 'de'],
    [/(-ate-a)$/i, '-de-a', 'ate'],
    [/(-de-b)$/i, '-ate-b', 'de'],
    [/(-ate-b)$/i, '-de-b', 'ate'],
    [/(deA)$/, 'ateA', 'de'],
    [/(ateA)$/, 'deA', 'ate'],
    [/(deB)$/, 'ateB', 'de'],
    [/(ateB)$/, 'deB', 'ate'],
  ];

  for (const [regex, replacement, role] of pairCandidates) {
    if (id && regex.test(id)) {
      const partnerId = id.replace(regex, replacement);
      const partner = scope.querySelector?.(`#${CSS.escape(partnerId)}`) || document.getElementById(partnerId);
      if (partner && partner.type === 'month' && partner !== inputEl) {
        return {
          isRange: true,
          role,
          deInput: role === 'de' ? inputEl : partner,
          ateInput: role === 'ate' ? inputEl : partner,
        };
      }
    }
  }

  if (name === 'de' || name === 'ate') {
    const partnerName = name === 'de' ? 'ate' : 'de';
    const partner = scope.querySelector?.(`input[type="month"][name="${partnerName}"]`);
    if (partner && partner !== inputEl) {
      return {
        isRange: true,
        role: name,
        deInput: name === 'de' ? inputEl : partner,
        ateInput: name === 'ate' ? inputEl : partner,
      };
    }
  }

  return {
    isRange: false,
    role: 'single',
    deInput: inputEl,
    ateInput: inputEl,
  };
}

export function enhanceNeoPeriodPickers(root = document) {
  if (!root || typeof root.querySelectorAll !== 'function') return;
  ensureGlobalListeners();

  const inputs = Array.from(root.querySelectorAll('input[type="month"]'));

  inputs.forEach((inputEl) => {
    if (inputEl.dataset.neoEnhanced === '1') return;

    inputEl.dataset.neoEnhanced = '1';
    inputEl.classList.add('neo-period-native');
    inputEl.tabIndex = -1;

    const minYear = inputEl.min && /^\d{4}/.test(inputEl.min) ? Number(inputEl.min.slice(0, 4)) : DEFAULT_MIN_YEAR;
    const maxYear = inputEl.max && /^\d{4}/.test(inputEl.max) ? Number(inputEl.max.slice(0, 4)) : DEFAULT_MAX_YEAR;
    const todayYm = getTodayYm();

    const wrap = document.createElement('div');
    wrap.className = 'neo-period-wrap';

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'neo-period-trigger neo-focus';
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-expanded', 'false');
    if (inputEl.getAttribute('aria-label')) {
      trigger.setAttribute('aria-label', inputEl.getAttribute('aria-label'));
    }

    const triggerLabel = document.createElement('span');
    triggerLabel.className = 'neo-period-trigger__label';
    const triggerIcon = document.createElement('span');
    triggerIcon.className = 'neo-period-trigger__icon';
    triggerIcon.innerHTML = CALENDAR_SVG;
    trigger.append(triggerLabel, triggerIcon);

    const popover = document.createElement('div');
    popover.className = 'neo-period-popover';
    popover.setAttribute('role', 'dialog');
    popover.setAttribute('aria-label', 'Selecionar período');

    // Cabeçalho: navegador de ano + presets rápidos
    const head = document.createElement('div');
    head.className = 'neo-period-head';

    const yearNav = document.createElement('div');
    yearNav.className = 'neo-period-year-nav';
    const prevYearBtn = document.createElement('button');
    prevYearBtn.type = 'button';
    prevYearBtn.className = 'neo-period-year-btn';
    prevYearBtn.setAttribute('aria-label', 'Ano anterior');
    prevYearBtn.textContent = '‹';

    const yearLabel = document.createElement('span');
    yearLabel.className = 'neo-period-year-label';

    const nextYearBtn = document.createElement('button');
    nextYearBtn.type = 'button';
    nextYearBtn.className = 'neo-period-year-btn';
    nextYearBtn.setAttribute('aria-label', 'Próximo ano');
    nextYearBtn.textContent = '›';

    yearNav.append(prevYearBtn, yearLabel, nextYearBtn);

    const presetsWrap = document.createElement('div');
    presetsWrap.className = 'neo-period-presets';

    const presetDefs = [
      { key: '2025', label: 'Ano 2025' },
      { key: '2026', label: 'Ano 2026' },
      { key: 'last12', label: 'Últ. 12m' },
      { key: 'all', label: 'Tudo' },
    ];
    const presetButtons = presetDefs.map((p) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'neo-period-preset-btn';
      btn.dataset.preset = p.key;
      btn.textContent = p.label;
      presetsWrap.appendChild(btn);
      return btn;
    });

    head.append(yearNav, presetsWrap);

    // Grade 4x3 de meses
    const grid = document.createElement('div');
    grid.className = 'neo-period-grid';

    const monthButtons = MONTH_LABELS.map((label, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'neo-period-month';
      btn.dataset.month = String(idx + 1).padStart(2, '0');
      btn.textContent = label;
      grid.appendChild(btn);
      return btn;
    });

    // Rodapé: resumo do intervalo + Aplicar
    const footer = document.createElement('div');
    footer.className = 'neo-period-footer';

    const summaryEl = document.createElement('span');
    summaryEl.className = 'neo-period-summary';

    const applyBtn = document.createElement('button');
    applyBtn.type = 'button';
    applyBtn.className = 'neo-btn neo-btn--gold neo-btn--sm neo-period-apply-btn';
    applyBtn.textContent = 'Aplicar';

    footer.append(summaryEl, applyBtn);
    popover.append(head, grid, footer);
    wrap.append(trigger, popover);

    inputEl.insertAdjacentElement('afterend', wrap);

    let isOpen = false;
    let viewYear = 2025;
    let draftDe = '';
    let draftAte = '';
    let activePreset = '';
    let pairInfo = detectPeriodPair(inputEl, root);

    function syncTriggerLabel() {
      triggerLabel.textContent = formatYm(inputEl.value);
      trigger.disabled = Boolean(inputEl.disabled);
    }

    periodSyncMap.set(inputEl, syncTriggerLabel);

    function computeLast12() {
      const baseYm = todayYm > toYm(maxYear, 12) ? toYm(maxYear, 12) : todayYm;
      const baseTotal = ymToMonths(baseYm);
      const startTotal = Math.max(ymToMonths(toYm(minYear, 1)), baseTotal - 11);
      const sY = Math.floor(startTotal / 12);
      const sM = (startTotal % 12) + 1;
      return { de: toYm(sY, sM), ate: baseYm };
    }

    function updateSummaryAndGrid() {
      yearLabel.textContent = String(viewYear);
      prevYearBtn.disabled = viewYear <= minYear;
      nextYearBtn.disabled = viewYear >= maxYear;

      const lo = pairInfo.isRange
        ? (draftDe && draftAte ? (draftDe <= draftAte ? draftDe : draftAte) : draftDe || draftAte)
        : draftDe;
      const hi = pairInfo.isRange
        ? (draftDe && draftAte ? (draftDe <= draftAte ? draftAte : draftDe) : draftAte || draftDe)
        : draftDe;

      monthButtons.forEach((btn, idx) => {
        const ym = toYm(viewYear, idx + 1);
        const isEdge = ym === lo || ym === hi;
        const isInRange = Boolean(pairInfo.isRange && lo && hi && ym > lo && ym < hi);
        const isToday = ym === todayYm;

        btn.classList.toggle('is-edge', isEdge);
        btn.classList.toggle('is-in-range', isInRange);
        btn.classList.toggle('is-today', isToday);
        btn.setAttribute('aria-pressed', isEdge ? 'true' : 'false');
        btn.textContent = isToday && !isEdge ? `${MONTH_LABELS[idx]} ★` : MONTH_LABELS[idx];
      });

      presetButtons.forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.preset === activePreset);
      });

      if (pairInfo.isRange) {
        if (lo && hi) {
          const count = Math.max(1, ymToMonths(hi) - ymToMonths(lo) + 1);
          summaryEl.textContent =
            lo === hi
              ? `${formatYm(lo)} (1 mês)`
              : `${formatYm(lo)} → ${formatYm(hi)} (${count} meses)`;
        } else {
          summaryEl.textContent = 'Selecione o intervalo';
        }
      } else {
        summaryEl.textContent = lo ? `Mês: ${formatYm(lo)}` : 'Qualquer mês';
      }
    }

    const controller = {
      wrap,
      popover,
      close(returnFocus = false) {
        if (!isOpen) return;
        isOpen = false;
        popover.classList.remove('is-open');
        trigger.setAttribute('aria-expanded', 'false');
        if (returnFocus && document.contains(trigger)) {
          trigger.focus();
        }
      },
    };

    function openPopover() {
      if (inputEl.disabled) return;
      if (isOpen) {
        closeActivePopover(true);
        return;
      }
      closeActivePopover(false);
      pairInfo = detectPeriodPair(inputEl, root);

      draftDe = pairInfo.deInput?.value || '';
      draftAte = pairInfo.ateInput?.value || '';
      activePreset = '';

      const focusYm = inputEl.value || draftDe || draftAte || '2025-07';
      const parsedYear = Number(focusYm.slice(0, 4));
      viewYear = Number.isInteger(parsedYear) && parsedYear >= minYear && parsedYear <= maxYear ? parsedYear : 2025;

      updateSummaryAndGrid();

      isOpen = true;
      activeController = controller;
      popover.classList.add('is-open');
      trigger.setAttribute('aria-expanded', 'true');
      positionPopover(wrap, popover);
    }

    function applyDraft() {
      let finalDe = draftDe;
      let finalAte = draftAte;

      if (pairInfo.isRange && finalDe && finalAte && finalDe > finalAte) {
        [finalDe, finalAte] = [finalAte, finalDe];
      }

      if (pairInfo.isRange) {
        const deChanged = pairInfo.deInput.value !== finalDe;
        const ateChanged = pairInfo.ateInput.value !== finalAte;

        pairInfo.deInput.value = finalDe;
        pairInfo.ateInput.value = finalAte;

        periodSyncMap.get(pairInfo.deInput)?.();
        periodSyncMap.get(pairInfo.ateInput)?.();
        closeActivePopover(true);

        if (deChanged || ateChanged) {
          // Dispara 1 único change no input aberto (views leem ambos de/ate no mesmo handler)
          inputEl.dispatchEvent(new Event('change', { bubbles: true }));
        }
      } else {
        const changed = inputEl.value !== finalDe;
        inputEl.value = finalDe;
        syncTriggerLabel();
        closeActivePopover(true);
        if (changed) {
          inputEl.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
    }

    trigger.addEventListener('click', (e) => {
      e.preventDefault();
      openPopover();
    });

    prevYearBtn.addEventListener('click', () => {
      if (viewYear > minYear) {
        viewYear -= 1;
        activePreset = '';
        updateSummaryAndGrid();
      }
    });

    nextYearBtn.addEventListener('click', () => {
      if (viewYear < maxYear) {
        viewYear += 1;
        activePreset = '';
        updateSummaryAndGrid();
      }
    });

    monthButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const clickedYm = toYm(viewYear, Number(btn.dataset.month));
        activePreset = '';

        if (!pairInfo.isRange) {
          draftDe = clickedYm;
          draftAte = clickedYm;
        } else if (pairInfo.role === 'de') {
          draftDe = clickedYm;
          if (!draftAte || draftDe > draftAte) {
            draftAte = clickedYm;
          }
        } else {
          draftAte = clickedYm;
          if (!draftDe || draftAte < draftDe) {
            draftDe = clickedYm;
          }
        }
        updateSummaryAndGrid();
      });
    });

    presetButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.preset;
        activePreset = key;

        if (key === '2025') {
          viewYear = 2025;
          draftDe = '2025-01';
          draftAte = '2025-12';
        } else if (key === '2026') {
          viewYear = Math.min(2026, maxYear);
          draftDe = `${viewYear}-01`;
          draftAte = `${viewYear}-12`;
        } else if (key === 'last12') {
          const { de, ate } = computeLast12();
          draftDe = de;
          draftAte = ate;
          viewYear = Number(ate.slice(0, 4));
        } else if (key === 'all') {
          draftDe = toYm(minYear, 1);
          draftAte = toYm(maxYear, 12);
          viewYear = maxYear;
        }

        if (!pairInfo.isRange) {
          draftDe = key === '2025' ? '2025-07' : draftAte;
        }
        updateSummaryAndGrid();
      });
    });

    applyBtn.addEventListener('click', (e) => {
      e.preventDefault();
      applyDraft();
    });

    // Sincroniza se o valor mudar externamente ou ao focar via app.js / label
    inputEl.addEventListener('change', () => syncTriggerLabel());
    inputEl.addEventListener('focus', () => {
      if (document.contains(trigger)) trigger.focus();
    });

    if (inputEl.id) {
      const label = root.querySelector?.(`label[for="${CSS.escape(inputEl.id)}"]`) ||
        document.querySelector(`label[for="${CSS.escape(inputEl.id)}"]`);
      if (label && !label.dataset.neoPeriodLabelBound) {
        label.dataset.neoPeriodLabelBound = '1';
        label.addEventListener('click', (e) => {
          e.preventDefault();
          trigger.focus();
          openPopover();
        });
      }
    }

    syncTriggerLabel();
  });
}
