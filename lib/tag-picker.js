/* ==========================================================================
   HER Club · Reusable Tag & Vertical Picker Components (lib/tag-picker.js)
   Provides searchable tag selection with custom tag persistence (POST /api/tags)
   and canonical vertical dropdown selection (GET /api/verticals).
   ========================================================================== */

import { showConfirmModal, showAlertModal } from './dialog.js';

export const DEFAULT_VERTICALS = [
  { id: 1, name: 'Quantum Information and Computation' },
  { id: 2, name: 'AI and Computer Vision' },
  { id: 3, name: 'Geoscience and Remote Sensing' },
  { id: 4, name: 'Hardware Security and Cybersecurity' },
  { id: 5, name: 'Nanoelectronics and VLSI' },
  { id: 6, name: 'Spintronics and Quantum Materials' },
  { id: 7, name: 'Robotics, Drones and Autonomous Systems' }
];

export const PROFILE_LINK_PRESETS = [
  'GitHub',
  'LinkedIn',
  'Google Scholar',
  'ORCID',
  'Portfolio',
  'Codeforces',
  'LeetCode',
  'X / Twitter'
];

function editDistance(a, b) {
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  let curr = new Array(n + 1);
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }
  return prev[n];
}

function scoreFuzzyTag(labelLower, qLower) {
  const words = labelLower.split(/[\s\-_/&,]+/).filter(Boolean);
  let best = 0;

  // Acronym / initials match (e.g. "qkd" -> "Quantum Key Distribution")
  const qCompact = qLower.replace(/[\s\-_/&,]+/g, '');
  if (qCompact.length >= 2 && words.length >= 2) {
    const initials = words.map(w => w[0]).join('');
    if (initials === qCompact) best = Math.max(best, 0.92);
    else if (initials.startsWith(qCompact)) best = Math.max(best, 0.84);
  }

  // Ordered subsequence match (e.g. "qml" -> "Quantum Machine Learning")
  if (qCompact.length >= 3) {
    let qi = 0;
    let firstIdx = -1;
    let lastIdx = -1;
    for (let i = 0; i < labelLower.length && qi < qCompact.length; i++) {
      if (labelLower[i] === qCompact[qi]) {
        if (firstIdx === -1) firstIdx = i;
        lastIdx = i;
        qi++;
      }
    }
    if (qi === qCompact.length) {
      const span = lastIdx - firstIdx + 1;
      if (span <= qCompact.length * 2.8) {
        best = Math.max(best, 0.54 + 0.22 * (qCompact.length / span));
      }
    }
  }

  // Full-string edit similarity
  const fullDist = editDistance(qLower, labelLower);
  best = Math.max(best, 1 - fullDist / Math.max(qLower.length, labelLower.length));

  // Individual word and prefix-of-word edit similarity
  for (const w of words) {
    if (w.length < 2) continue;
    const dist = editDistance(qLower, w);
    best = Math.max(best, (1 - dist / Math.max(qLower.length, w.length)) * 0.96);
    if (qLower.length >= 3 && w.length > qLower.length + 1) {
      const prefix = w.slice(0, qLower.length + 1);
      const pDist = editDistance(qLower, prefix);
      best = Math.max(best, (1 - pDist / Math.max(qLower.length, prefix.length)) * 0.9);
    }
  }

  // Multi-word query token similarity
  const qTokens = qLower.split(/[\s\-_/&,]+/).filter(t => t.length >= 2);
  if (qTokens.length > 1 && words.length > 0) {
    let tokenSum = 0;
    for (const qt of qTokens) {
      let tokenBest = 0;
      for (const w of words) {
        if (w.includes(qt)) {
          tokenBest = 1;
          break;
        }
        const dist = editDistance(qt, w);
        tokenBest = Math.max(tokenBest, 1 - dist / Math.max(qt.length, w.length));
      }
      tokenSum += tokenBest;
    }
    best = Math.max(best, tokenSum / qTokens.length);
  }

  return best;
}

/**
 * Ranks tag items by direct substring match first; when none match, falls back
 * to closest fuzzy matches (typos, initials/acronyms, and multi-word similarity).
 */
export function findSmartTagMatches(items, query, getLabel = x => x) {
  const qLower = String(query || '').trim().toLowerCase();
  if (!qLower) return { matches: [...items], isFuzzy: false };

  const direct = [];
  for (const item of items) {
    const label = String(getLabel(item) || '');
    const lower = label.toLowerCase();
    const idx = lower.indexOf(qLower);
    if (idx === -1) continue;
    let score = 700 - idx;
    if (lower === qLower) score = 1000;
    else if (idx === 0) score = 900;
    else if (/[\s\-_/&,]/.test(lower[idx - 1])) score = 800;
    direct.push({ item, label, score });
  }

  if (direct.length > 0) {
    direct.sort((a, b) => b.score - a.score || a.label.localeCompare(b.label));
    return { matches: direct.map(d => d.item), isFuzzy: false };
  }

  const fuzzy = [];
  for (const item of items) {
    const label = String(getLabel(item) || '');
    const score = scoreFuzzyTag(label.toLowerCase(), qLower);
    if (score >= 0.48) {
      fuzzy.push({ item, label, score });
    }
  }
  fuzzy.sort((a, b) => b.score - a.score || a.label.localeCompare(b.label));
  return { matches: fuzzy.slice(0, 12).map(f => f.item), isFuzzy: true };
}

function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function ensurePickerStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById('her-picker-styles')) return;
  const style = document.createElement('style');
  style.id = 'her-picker-styles';
  style.textContent = `
    .her-picker-wrap {
      display: flex;
      flex-direction: column;
      gap: 0.45rem;
      position: relative;
      width: 100%;
    }
    .her-picker-chips {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.42rem;
      min-height: 0;
    }
    .her-picker-chip {
      display: inline-flex;
      align-items: center;
      gap: 0.38rem;
      padding: 0.26rem 0.58rem;
      border: 1.5px solid var(--line, #1b1b1b);
      background-color: var(--btn-bg, #1b1b1b);
      color: var(--btn-fg, #ffffff);
      font-family: var(--mono, monospace);
      font-size: 0.71rem;
      font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
      flex-shrink: 0;
      transition: opacity 0.16s ease, transform 0.16s ease;
    }
    .her-picker-chip:hover {
      opacity: 0.88;
      transform: translateY(-1px);
    }
    .her-picker-chip button {
      background: transparent;
      border: none;
      color: inherit;
      cursor: pointer;
      padding: 0;
      line-height: 1;
      font-size: 0.85rem;
      opacity: 0.75;
    }
    .her-picker-chip button:hover { opacity: 1; }
    .her-picker-input-box {
      position: relative;
      width: 100%;
    }
    .her-picker-search-field {
      display: flex;
      align-items: center;
      border: 1.5px solid var(--line, #1b1b1b);
      background-color: var(--paper, #ffffff);
      padding: 0 0.6rem;
      gap: 0.45rem;
      height: 36px;
    }
    .her-picker-search-field:focus-within {
      outline: 2px solid #f857d0;
      outline-offset: 2px;
    }
    .her-picker-search-field i {
      color: var(--muted, #6f6f6f);
      font-size: 0.86rem;
      flex-shrink: 0;
    }
    .her-picker-search {
      flex: 1;
      min-width: 0;
      border: 0 !important;
      background: transparent !important;
      color: var(--ink, #1b1b1b);
      font-family: var(--mono, monospace);
      font-size: 0.78rem;
      height: 100%;
      padding: 0 !important;
    }
    .her-picker-search:focus { outline: none; }
    .her-picker-select {
      width: 100%;
      padding: 0.58rem 0.78rem;
      border: 1.5px solid var(--line, #1b1b1b);
      background: var(--surface, #ffffff);
      color: var(--ink, #1b1b1b);
      font-family: var(--mono, monospace);
      font-size: 0.8rem;
    }
    .her-picker-dropdown {
      position: absolute;
      top: calc(100% + 4px);
      left: 0;
      right: 0;
      background-color: var(--surface, #ffffff);
      color: var(--ink, #1b1b1b);
      border: 2px solid var(--line, #1b1b1b);
      z-index: 1200;
      max-height: 250px;
      overflow-y: auto;
      display: none;
    }
    .her-picker-dropdown.open {
      display: block;
    }
    .her-picker-sec-head {
      padding: 0.36rem 0.8rem;
      font-size: 0.63rem;
      font-weight: 700;
      letter-spacing: 0.09em;
      text-transform: uppercase;
      color: var(--muted, #6f6f6f);
      background-color: var(--paper, #ffffff);
      border-bottom: 1px solid var(--subtle-line, rgba(27,27,27,0.12));
    }
    .her-picker-opt {
      width: 100%;
      border: 0;
      border-left: 4px solid var(--ink, #1b1b1b);
      border-bottom: 1px solid var(--subtle-line, rgba(27,27,27,0.12));
      background-color: transparent;
      color: var(--ink, #1b1b1b);
      font-family: var(--mono, monospace);
      font-size: 0.75rem;
      padding: 0.5rem 0.8rem;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.8rem;
      text-align: left;
      cursor: pointer;
      transition: background-color 0.14s ease, color 0.14s ease;
    }
    .her-picker-opt:last-child { border-bottom: 0; }
    .her-picker-opt.is-custom {
      border-left-color: var(--ink, #1b1b1b);
      font-weight: 700;
    }
    .her-picker-opt:hover {
      background-color: var(--btn-bg, #1b1b1b);
      color: var(--btn-fg, #ffffff);
    }
    .her-picker-opt:hover .her-picker-badge {
      color: var(--btn-fg, #ffffff);
      opacity: 0.85;
    }
    .her-picker-opt mark {
      background: #f857d0;
      color: #ffffff;
      padding: 0 2px;
    }
    .her-picker-badge {
      font-size: 0.63rem;
      font-weight: 600;
      color: var(--muted, #6f6f6f);
      white-space: nowrap;
      flex-shrink: 0;
    }
  `;
  document.head.appendChild(style);
}

let _cachedBackendTags = null;
let _cachedVerticals = null;

async function fetchBackendTags(signal) {
  if (_cachedBackendTags) return _cachedBackendTags;
  if (!window.HERApi || !window.HERApi.isConfigured()) return [];
  try {
    const rows = await window.HERApi.listTags(undefined, signal);
    if (Array.isArray(rows)) {
      _cachedBackendTags = rows.map(r => String(r?.name || r || '').trim()).filter(Boolean);
      return _cachedBackendTags;
    }
  } catch (err) {
    if (err && err.name !== 'AbortError') {
      console.warn('[HER Club] Could not fetch /api/tags for tag picker:', err?.message || err);
    }
  }
  return [];
}

async function fetchCanonicalVerticals(signal) {
  if (_cachedVerticals) return _cachedVerticals;
  if (window.HERApi && window.HERApi.isConfigured()) {
    try {
      const rows = await window.HERApi.listVerticals(false, signal);
      if (Array.isArray(rows) && rows.length) {
        _cachedVerticals = rows.map(v => ({ id: v.id, name: v.name }));
        return _cachedVerticals;
      }
    } catch (err) {
      if (err && err.name !== 'AbortError') {
        console.warn('[HER Club] Could not fetch /api/verticals for vertical dropdown:', err?.message || err);
      }
    }
  }
  return DEFAULT_VERTICALS;
}

export function mountTagPicker(container, options = {}) {
  if (!container) return null;
  ensurePickerStyles();

  const ac = new AbortController();
  const signal = options.signal || ac.signal;
  const placeholder = options.placeholder || 'Search tags or type custom & press Enter...';
  const extraSuggestions = Array.isArray(options.extraSuggestions) ? options.extraSuggestions : [];

  let selected = [];
  let knownTags = [];
  let verticalIds = Array.isArray(options.verticalIds) ? [...options.verticalIds] : [];
  let destroyed = false;

  const mergeKnown = (list) => {
    const seen = new Set(knownTags.map(t => t.toLowerCase()));
    (list || []).forEach(raw => {
      const t = String(raw || '').trim();
      if (t && !seen.has(t.toLowerCase())) {
        seen.add(t.toLowerCase());
        knownTags.push(t);
      }
    });
  };
  mergeKnown(extraSuggestions);

  container.innerHTML = `
    <div class="her-picker-wrap">
      <div class="her-picker-input-box">
        <div class="her-picker-search-field">
          <i class="bi bi-search" aria-hidden="true"></i>
          <input type="text" class="her-picker-search" data-picker-input autocomplete="off" placeholder="${escapeHtml(placeholder)}" />
        </div>
        <div class="her-picker-dropdown" data-picker-dropdown role="listbox"></div>
      </div>
      <div class="her-picker-chips" data-picker-chips></div>
    </div>
  `;

  const chipsEl = container.querySelector('[data-picker-chips]');
  const inputEl = container.querySelector('[data-picker-input]');
  const dropdownEl = container.querySelector('[data-picker-dropdown]');

  const notify = () => {
    if (typeof options.onChange === 'function') {
      options.onChange([...selected]);
    }
  };

  const renderChips = () => {
    if (!chipsEl) return;
    chipsEl.innerHTML = selected.map((tag, idx) => `
      <span class="her-picker-chip">
        <span>${escapeHtml(tag)}</span>
        <button type="button" data-remove-tag="${idx}" aria-label="Remove ${escapeHtml(tag)}">&times;</button>
      </span>
    `).join('');
  };

  const renderDropdown = () => {
    if (!dropdownEl || !inputEl) return;
    const q = inputEl.value.trim();
    const qLower = q.toLowerCase();
    const selectedLower = new Set(selected.map(t => t.toLowerCase()));

    const available = knownTags.filter(t => !selectedLower.has(t.toLowerCase()));
    const { matches, isFuzzy } = findSmartTagMatches(available, q);

    const exactExists = knownTags.some(t => t.toLowerCase() === qLower) || selectedLower.has(qLower);
    const highlight = (text) => {
      if (!qLower || isFuzzy) return escapeHtml(text);
      const idx = text.toLowerCase().indexOf(qLower);
      if (idx === -1) return escapeHtml(text);
      return `${escapeHtml(text.slice(0, idx))}<mark>${escapeHtml(text.slice(idx, idx + q.length))}</mark>${escapeHtml(text.slice(idx + q.length))}`;
    };

    const headText = !q ? 'Available Tags' : (isFuzzy ? 'Closest Matches' : 'Matching Tags');
    const headHtml = matches.length
      ? `<div class="her-picker-sec-head">${headText}</div>`
      : '';
    const itemsHtml = matches.map(t => `
      <button type="button" class="her-picker-opt" data-pick-tag="${escapeHtml(t)}">
        <span>${highlight(t)}</span>
      </button>
    `).join('');

    const customHtml = (q && !exactExists)
      ? `<button type="button" class="her-picker-opt is-custom" data-create-tag="${escapeHtml(q)}">
           <span><i class="bi bi-plus-circle me-1" aria-hidden="true"></i> Add &ldquo;${escapeHtml(q)}&rdquo;</span>
         </button>`
      : '';

    dropdownEl.innerHTML = headHtml + itemsHtml + customHtml;
    dropdownEl.classList.toggle('open', Boolean(itemsHtml || customHtml));
  };

  const persistCustomTagToBackend = async (tagName) => {
    if (!window.HERApi || !window.HERApi.isConfigured()) return true;
    if (!window.HerAuth || !window.HerAuth.hasBackendSession || !window.HerAuth.hasBackendSession()) {
      await showAlertModal({
        title: 'Sign In Required',
        message: `Added "${tagName}" locally, but you must be signed in with Google to save new tags to the database.`
      });
      return true;
    }
    try {
      await window.HERApi.createTag({
        name: tagName,
        vertical_ids: verticalIds.length ? verticalIds : []
      }, signal);
      if (Array.isArray(_cachedBackendTags) && !_cachedBackendTags.some(t => t.toLowerCase() === tagName.toLowerCase())) {
        _cachedBackendTags.push(tagName);
      }
      return true;
    } catch (err) {
      if (err && err.name === 'AbortError') return false;
      if (err && err.status === 409) return true; // Already exists in tags table
      console.warn(`[HER Club] Could not persist custom tag "${tagName}" to /api/tags:`, err?.message || err);
      await showAlertModal({
        title: 'Could Not Save Tag',
        message: (err && err.message) || `Failed to save "${tagName}" to the database.`,
        danger: true
      });
      return false;
    }
  };

  const addTag = async (rawName, isCustomHint = false) => {
    const clean = String(rawName || '').trim().slice(0, 64);
    if (!clean) return;
    if (selected.some(t => t.toLowerCase() === clean.toLowerCase())) {
      if (inputEl) inputEl.value = '';
      dropdownEl?.classList.remove('open');
      return;
    }
    const existingKnown = knownTags.find(t => t.toLowerCase() === clean.toLowerCase());
    if (!existingKnown) {
      dropdownEl?.classList.remove('open');
      const confirmed = await showConfirmModal({
        title: 'Create New Tag?',
        message: `"${clean}" is not in the existing tag list. Create and save this tag to the database?`,
        confirmText: 'Create & Add',
        cancelText: 'Cancel'
      });
      if (!confirmed || destroyed) return;
      const saved = await persistCustomTagToBackend(clean);
      if (!saved || destroyed) return;
      mergeKnown([clean]);
    } else if (isCustomHint) {
      await persistCustomTagToBackend(existingKnown);
    }
    const finalTag = existingKnown || clean;
    selected.push(finalTag);
    if (inputEl) inputEl.value = '';
    renderChips();
    dropdownEl?.classList.remove('open');
    notify();
  };

  const setTags = (list) => {
    const seen = new Set();
    selected = [];
    (Array.isArray(list) ? list : []).forEach(raw => {
      const t = String(raw || '').trim();
      if (t && !seen.has(t.toLowerCase())) {
        seen.add(t.toLowerCase());
        selected.push(t);
      }
    });
    renderChips();
    renderDropdown();
  };

  setTags(options.initialTags || []);

  fetchBackendTags(signal).then(tags => {
    if (destroyed) return;
    mergeKnown(tags);
    if (document.activeElement === inputEl) renderDropdown();
  });

  chipsEl?.addEventListener('click', e => {
    const btn = e.target.closest('[data-remove-tag]');
    if (!btn) return;
    const idx = Number(btn.getAttribute('data-remove-tag'));
    if (!Number.isNaN(idx)) {
      selected.splice(idx, 1);
      renderChips();
      renderDropdown();
      notify();
    }
  }, { signal });

  inputEl?.addEventListener('focus', () => renderDropdown(), { signal });
  inputEl?.addEventListener('input', () => renderDropdown(), { signal });
  inputEl?.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      const val = inputEl.value.replace(/,/g, '').trim();
      if (val) addTag(val, !knownTags.some(t => t.toLowerCase() === val.toLowerCase()));
    } else if (e.key === 'Escape') {
      dropdownEl?.classList.remove('open');
    }
  }, { signal });

  dropdownEl?.addEventListener('click', e => {
    const pickBtn = e.target.closest('[data-pick-tag]');
    if (pickBtn) {
      addTag(pickBtn.getAttribute('data-pick-tag'), false);
      return;
    }
    const createBtn = e.target.closest('[data-create-tag]');
    if (createBtn) {
      addTag(createBtn.getAttribute('data-create-tag'), true);
    }
  }, { signal });

  document.addEventListener('click', e => {
    if (!container.contains(e.target)) {
      dropdownEl?.classList.remove('open');
    }
  }, { signal });

  return {
    getTags: () => [...selected],
    setTags,
    setVerticalIds: (ids) => {
      verticalIds = Array.isArray(ids) ? ids.filter(n => Number.isInteger(Number(n))).map(Number) : [];
    },
    destroy: () => {
      destroyed = true;
      if (!options.signal) ac.abort();
    }
  };
}

export function mountVerticalPicker(container, options = {}) {
  if (!container) return null;
  ensurePickerStyles();

  const ac = new AbortController();
  const signal = options.signal || ac.signal;
  let catalog = [...DEFAULT_VERTICALS];
  let selected = [];
  let destroyed = false;

  container.innerHTML = `
    <div class="her-picker-wrap">
      <div class="her-picker-chips" data-vert-chips></div>
      <select class="her-picker-select" data-vert-select aria-label="Select research vertical">
        <option value="">+ Select a HER Club vertical...</option>
      </select>
    </div>
  `;

  const chipsEl = container.querySelector('[data-vert-chips]');
  const selectEl = container.querySelector('[data-vert-select]');

  const notify = () => {
    if (typeof options.onChange === 'function') {
      options.onChange([...selected], getVerticalIds());
    }
  };

  const getVerticalIds = () => selected
    .map(name => catalog.find(v => v.name.toLowerCase() === name.toLowerCase())?.id)
    .filter(id => Number.isInteger(id));

  const renderSelect = () => {
    if (!selectEl) return;
    const chosenLower = new Set(selected.map(v => v.toLowerCase()));
    const available = catalog.filter(v => !chosenLower.has(v.name.toLowerCase()));
    selectEl.innerHTML = '<option value="">+ Select a HER Club vertical...</option>' +
      available.map(v => `<option value="${escapeHtml(v.name)}">${escapeHtml(v.name)}</option>`).join('');
  };

  const renderChips = () => {
    if (!chipsEl) return;
    chipsEl.innerHTML = selected.map((v, idx) => `
      <span class="her-picker-chip">
        <span>${escapeHtml(v)}</span>
        <button type="button" data-remove-vert="${idx}" aria-label="Remove ${escapeHtml(v)}">&times;</button>
      </span>
    `).join('');
  };

  const setVerticals = (list) => {
    const seen = new Set();
    selected = [];
    (Array.isArray(list) ? list : []).forEach(raw => {
      const clean = String(raw || '').trim();
      if (!clean) return;
      const canonical = catalog.find(v => v.name.toLowerCase() === clean.toLowerCase());
      const finalName = canonical ? canonical.name : clean;
      if (!seen.has(finalName.toLowerCase())) {
        seen.add(finalName.toLowerCase());
        selected.push(finalName);
      }
    });
    renderChips();
    renderSelect();
  };

  setVerticals(options.initialVerticals || []);

  fetchCanonicalVerticals(signal).then(rows => {
    if (destroyed) return;
    catalog = rows;
    setVerticals(selected);
  });

  selectEl?.addEventListener('change', () => {
    const val = String(selectEl.value || '').trim();
    if (!val) return;
    if (!selected.some(v => v.toLowerCase() === val.toLowerCase())) {
      selected.push(val);
      renderChips();
      renderSelect();
      notify();
    }
    selectEl.value = '';
  }, { signal });

  chipsEl?.addEventListener('click', e => {
    const btn = e.target.closest('[data-remove-vert]');
    if (!btn) return;
    const idx = Number(btn.getAttribute('data-remove-vert'));
    if (!Number.isNaN(idx)) {
      selected.splice(idx, 1);
      renderChips();
      renderSelect();
      notify();
    }
  }, { signal });

  return {
    getVerticals: () => [...selected],
    getVerticalIds,
    setVerticals,
    destroy: () => {
      destroyed = true;
      if (!options.signal) ac.abort();
    }
  };
}
