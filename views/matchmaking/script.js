/* ==========================================================================
   HER Club · R&D Internship Matchmaking View (views/matchmaking/script.js)
   Class-based view implementing the standard SPA lifecycle: init() / destroy().
   All listeners are bound through a single AbortController so destroy()
   removes every window, document, and DOM handler cleanly without leaks.
   ========================================================================== */

import { showConfirmModal, showAlertModal } from '../../lib/dialog.js';
import { findSmartTagMatches } from '../../lib/tag-picker.js';

const OFFICIAL_TAGS = [];

const OFFICIAL_LOOKUP = new Map();

const STICKY_TOP_OFFSET = 56;

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function highlightMatch(text, query) {
  const safeText = escapeHtml(text);
  if (!query) return safeText;
  const escapedQ = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return safeText.replace(new RegExp(`(${escapedQ})`, 'ig'), '<mark>$1</mark>');
}

function normalizeTag(raw) {
  return String(raw || '').replace(/\s+/g, ' ').trim();
}

export default class MatchmakingView {
  constructor({ basePath = '/', container = null, route = '/matchmaking', router = null } = {}) {
    this.basePath = basePath.endsWith('/') ? basePath : `${basePath}/`;
    this.container = container || document.getElementById('app') || document;
    this.route = route;
    this.router = router;

    this._abortController = null;
    this._resizeObserver = null;
    this._rafId = null;
    this._styleEl = null;
    this._destroyed = false;

    // View state
    this.selectedTags = [];
    this._professors = [];
    this._myRequestsByPi = new Map();
    this.statusFilter = 'all';
    this.sortMode = 'best-match';
    this.viewMode = 'cards';
    this.highlightedIndex = -1;
    this.currentDropdownItems = [];
    this.activeModalProf = null;

    // Sticky console measurement state
    this.slotTop = 0;
    this.isStuck = false;
    this.lastScrollY = 0;
    this.directionAnchorY = 0;
    this.scrollTicking = false;
    this.openedAtScrollY = null;

    this._dom = {};
  }

  _getUserDefaultTags() {
    const user = (typeof window !== 'undefined' && window.HerAuth && typeof window.HerAuth.getUser === 'function')
      ? window.HerAuth.getUser()
      : null;
    const rawTags = Array.isArray(user?.tags) ? user.tags.map(t => String(t || '').trim()).filter(Boolean) : [];
    if (!rawTags.length) {
      return [];
    }
    const seen = new Set();
    const out = [];
    rawTags.forEach(name => {
      const lower = name.toLowerCase();
      if (seen.has(lower)) return;
      seen.add(lower);
      const official = OFFICIAL_LOOKUP.get(lower);
      out.push(official
        ? { name: official.name, official: true, vertical: official.vertical }
        : { name, official: false, vertical: 'Custom' });
    });
    return out;
  }

  async init() {
    this._destroyed = false;
    this._abortController = new AbortController();

    this._cacheElements();
    await this._ensureStylesheet();
    if (this._destroyed) return;

    this._restoreSavedViewMode();
    this._bindEvents();

    this._syncTagRowPlacement(false);
    this._renderSelectedTags();
    this._renderQuickTrending();
    this._renderExtensionContent();
    this._renderProfessors();
    this._syncSlotMetrics();
    this._loadBackendMatchmaking();

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        if (!this._destroyed) this._syncSlotMetrics();
      });
    }
  }

  destroy() {
    this._destroyed = true;

    if (this._abortController) {
      this._abortController.abort();
      this._abortController = null;
    }

    if (this._resizeObserver) {
      this._resizeObserver.disconnect();
      this._resizeObserver = null;
    }

    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }

    this._closePitchModal();
    this._closeDropdown();
    this._closeConsoleExtension();

    if (this._styleEl && this._styleEl.parentNode) {
      this._styleEl.parentNode.removeChild(this._styleEl);
      this._styleEl = null;
    }

    this.activeModalProf = null;
    this.currentDropdownItems = [];
    this._dom = {};
  }

  /* --------------------------------------------------------------------------
     DOM & Lifecycle Helpers
     -------------------------------------------------------------------------- */
  $(selector, root = this.container) {
    return root ? root.querySelector(selector) : null;
  }

  $$(selector, root = this.container) {
    return root ? [...root.querySelectorAll(selector)] : [];
  }

  _cacheElements() {
    this._dom = {
      stickySlot: this.$('#consoleStickySlot'),
      consoleBox: this.$('#tagConsoleBox'),
      selectedTagsRow: this.$('#selectedTagsRow'),
      consoleTopRow: this.$('.console-top-row', this.$('#tagConsoleBox')),
      extensionBody: this.$('#consoleExtensionBody'),
      searchInput: this.$('#unifiedTagSearch'),
      dropdownEl: this.$('#tagDropdown'),
      searchContainer: this.$('#tagSearchContainer'),
      stickyExpandBtn: this.$('#stickyExpandBtn'),
      extSearchInput: this.$('#extTagSearch'),
      extSuggestionsWrap: this.$('#extSuggestionsWrap'),
      extActiveTags: this.$('#extActiveTags'),
      quickTrendStrip: this.$('#quickTrendStrip'),
      statusFilterGroup: this.$('#statusFilterGroup'),
      stickyStatusSelect: this.$('#stickyStatusSelect'),
      stickySortSelect: this.$('#stickySortSelect'),
      sortFacultySelect: this.$('#sortFacultySelect'),
      viewToggleGroup: this.$('#viewToggleGroup'),
      professorsGrid: this.$('#professorsGrid'),
      emptyMatchBox: this.$('#emptyMatchBox'),
      resultsSummaryText: this.$('#resultsSummaryText'),
      pitchModal: this.$('#pitchModal'),
      pitchBackdrop: this.$('#pitchModalBackdrop'),
      pitchNoteInput: this.$('#pitchNoteInput'),
      pitchStatusMsg: this.$('#pitchStatusMsg'),
      pitchModalKicker: this.$('#pitchModalKicker'),
      pitchModalTitle: this.$('#pitchModalTitle'),
      pitchModalInfo: this.$('#pitchModalInfo'),
      pitchNoteLabel: this.$('#pitchNoteLabel'),
      pitchSubmitBtn: this.$('#pitchSubmitBtn')
    };
  }

  async _ensureStylesheet() {
    const href = `${this.basePath}styles/matchmaking.css`;
    const existing = document.querySelector('link[data-view-style="matchmaking"]');
    if (existing) {
      this._styleEl = existing;
      return;
    }

    await new Promise(resolve => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      link.setAttribute('data-view-style', 'matchmaking');
      link.addEventListener('load', resolve, { once: true });
      link.addEventListener('error', resolve, { once: true });
      document.head.appendChild(link);
      this._styleEl = link;
    });
  }

  _restoreSavedViewMode() {
    try {
      const savedView = localStorage.getItem('her-match-view');
      if (savedView === 'list' || savedView === 'cards') {
        this._setViewMode(savedView);
      }
    } catch (_) {}
  }

  _bindEvents() {
    const { signal } = this._abortController;
    const d = this._dom;

    if ('ResizeObserver' in window && d.stickySlot && d.consoleBox) {
      this._resizeObserver = new ResizeObserver(() => {
        if (!this._destroyed && !this.isStuck) {
          this._syncSlotMetrics();
        }
      });
      this._resizeObserver.observe(d.consoleBox);
      if (document.body) {
        this._resizeObserver.observe(document.body);
      }
    }

    this.lastScrollY = window.scrollY;
    this.directionAnchorY = window.scrollY;

    window.addEventListener(
      'scroll',
      () => {
        if (!this.scrollTicking && !this._destroyed) {
          this.scrollTicking = true;
          this._rafId = requestAnimationFrame(() => this._handleScrollFrame());
        }
      },
      { passive: true, signal }
    );

    window.addEventListener(
      'resize',
      () => {
        if (this._destroyed) return;
        this._syncTagRowPlacement(this.isStuck);
        this._syncSlotMetrics();
      },
      { passive: true, signal }
    );

    window.addEventListener('her-theme-change', e => {
      const next = e.detail && e.detail.theme;
      if (next === 'dark' || next === 'light') {
        this._syncThemeButton(next);
      }
    }, { signal });

    d.dropdownEl?.addEventListener('click', e => {
      const btn = e.target.closest('.dropdown-option[data-tag]');
      if (btn) this._selectTag(btn.dataset.tag, false);
    }, { signal });

    d.searchInput?.addEventListener('focus', () => this._openDropdown(), { signal });
    d.searchInput?.addEventListener('input', () => this._openDropdown(), { signal });
    d.searchInput?.addEventListener('keydown', e => this._handleSearchKeydown(e), { signal });

    d.extSuggestionsWrap?.addEventListener('click', e => {
      const chip = e.target.closest('[data-tag]');
      if (chip) this._selectTag(chip.dataset.tag, true);
    }, { signal });

    d.extActiveTags?.addEventListener('click', e => {
      const chip = e.target.closest('[data-remove-tag]');
      if (chip) this._removeSelectedTag(chip.dataset.removeTag);
    }, { signal });

    d.extSearchInput?.addEventListener('input', () => this._renderExtensionContent(), { signal });
    d.extSearchInput?.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (d.extSearchInput.value.trim()) {
          this._selectTag(d.extSearchInput.value, true);
        }
      } else if (e.key === 'Escape') {
        this._closeConsoleExtension();
      }
    }, { signal });

    d.stickyExpandBtn?.addEventListener('click', () => this._toggleConsoleExtension(), { signal });

    document.addEventListener('pointerdown', e => {
      if (d.searchContainer && !d.searchContainer.contains(e.target)) {
        this._closeDropdown();
      }
      if (d.consoleBox && d.consoleBox.classList.contains('is-expanded') && !d.consoleBox.contains(e.target)) {
        this._closeConsoleExtension();
      }
    }, { signal });

    d.selectedTagsRow?.addEventListener('click', e => {
      const chip = e.target.closest('[data-remove-tag]');
      if (chip) this._removeSelectedTag(chip.dataset.removeTag);
    }, { signal });

    d.quickTrendStrip?.addEventListener('click', e => {
      const btn = e.target.closest('[data-tag]');
      if (btn) this._selectTag(btn.dataset.tag, false);
    }, { signal });

    d.viewToggleGroup?.addEventListener('click', e => {
      const btn = e.target.closest('[data-view]');
      if (btn) this._setViewMode(btn.dataset.view);
    }, { signal });

    d.statusFilterGroup?.addEventListener('click', e => {
      const btn = e.target.closest('[data-status]');
      if (btn) this._setStatusFilter(btn.dataset.status);
    }, { signal });

    d.stickyStatusSelect?.addEventListener('change', e => this._setStatusFilter(e.target.value), { signal });
    d.stickySortSelect?.addEventListener('change', e => this._setSortMode(e.target.value), { signal });
    d.sortFacultySelect?.addEventListener('change', e => this._setSortMode(e.target.value), { signal });

    this.$('#resetTagsBtn')?.addEventListener('click', () => this._resetProfileTags(), { signal });
    this.$('#clearTagsBtn')?.addEventListener('click', () => this._clearAllTags(), { signal });
    this.$('#extResetBtn')?.addEventListener('click', () => this._resetProfileTags(), { signal });
    this.$('#extClearBtn')?.addEventListener('click', () => this._clearAllTags(), { signal });
    this.$('#emptyResetBtn')?.addEventListener('click', () => this._resetAllFilters(), { signal });

    d.professorsGrid?.addEventListener('click', e => {
      const btn = e.target.closest('[data-prof-id]');
      if (btn) this._openPitchModal(btn.dataset.profId);
    }, { signal });

    this.$('#pitchSubmitBtn')?.addEventListener('click', () => this._submitPitchRequest(), { signal });
    this.$('#closePitchBtn')?.addEventListener('click', () => this._closePitchModal(), { signal });
    this.$('#cancelPitchBtn')?.addEventListener('click', () => this._closePitchModal(), { signal });
    d.pitchBackdrop?.addEventListener('click', () => this._closePitchModal(), { signal });

    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      if (d.dropdownEl?.classList.contains('open')) this._closeDropdown();
      if (d.consoleBox?.classList.contains('is-expanded')) this._closeConsoleExtension();
      if (d.pitchModal?.classList.contains('open')) this._closePitchModal();
    }, { signal });
  }

  /* --------------------------------------------------------------------------
     Sticky Console Architecture
     -------------------------------------------------------------------------- */
  _syncTagRowPlacement(stuck) {
    const { selectedTagsRow, consoleTopRow, consoleBox, extensionBody } = this._dom;
    if (!selectedTagsRow || !consoleTopRow || !consoleBox) return;

    const isDesktop = window.innerWidth >= 920;
    if (stuck && isDesktop) {
      if (selectedTagsRow.parentElement !== consoleTopRow) {
        consoleTopRow.insertBefore(selectedTagsRow, this.$('.console-tag-actions', consoleTopRow));
      }
    } else if (selectedTagsRow.parentElement !== consoleBox) {
      consoleBox.insertBefore(selectedTagsRow, extensionBody);
    }
  }

  _syncSlotMetrics() {
    const { stickySlot, consoleBox } = this._dom;
    if (!stickySlot || !consoleBox) return;
    this.slotTop = stickySlot.getBoundingClientRect().top + window.scrollY;
    if (!this.isStuck) {
      stickySlot.style.minHeight = `${consoleBox.offsetHeight}px`;
    }
  }

  _handleScrollFrame() {
    this.scrollTicking = false;
    this._rafId = null;
    if (this._destroyed) return;

    const { consoleBox } = this._dom;
    if (!consoleBox) return;

    const y = window.scrollY;
    const diffFromAnchor = y - this.directionAnchorY;

    if (consoleBox.classList.contains('is-expanded') && this.openedAtScrollY !== null) {
      if (Math.abs(y - this.openedAtScrollY) > 12) {
        this._closeConsoleExtension();
      }
    }

    if (!this.isStuck && y >= this.slotTop - STICKY_TOP_OFFSET + 8) {
      this.isStuck = true;
      this._syncTagRowPlacement(true);
      consoleBox.classList.add('is-stuck');
      this.directionAnchorY = y;
    } else if (this.isStuck && y <= this.slotTop - STICKY_TOP_OFFSET) {
      this.isStuck = false;
      consoleBox.classList.remove('is-stuck', 'is-scrolling-up');
      this._closeConsoleExtension();
      this._syncTagRowPlacement(false);
      this._syncSlotMetrics();
    }

    if (this.isStuck && !consoleBox.classList.contains('is-expanded')) {
      if (diffFromAnchor <= -16) {
        consoleBox.classList.add('is-scrolling-up');
        this.directionAnchorY = y;
      } else if (diffFromAnchor >= 16) {
        consoleBox.classList.remove('is-scrolling-up');
        this.directionAnchorY = y;
      } else if ((y > this.lastScrollY && diffFromAnchor < 0) || (y < this.lastScrollY && diffFromAnchor > 0)) {
        this.directionAnchorY = y;
      }
    }

    this.lastScrollY = y;
  }

  /* --------------------------------------------------------------------------
     Tag Search, Autocomplete & Inline Extension
     -------------------------------------------------------------------------- */
  _isTagSelected(name) {
    const lower = name.toLowerCase();
    return this.selectedTags.some(tag => tag.name.toLowerCase() === lower);
  }

  _getSmartOfficialMatches(query, limit = 0) {
    const unselected = OFFICIAL_TAGS.filter(tag => !this._isTagSelected(tag.name));
    const { matches, isFuzzy } = findSmartTagMatches(unselected, query, tag => tag.name);
    return {
      matches: limit > 0 ? matches.slice(0, limit) : matches,
      isFuzzy
    };
  }

  _renderRemovableChip(tag) {
    return `
      <button type="button"
        class="tag-toggle-chip ${tag.official ? '' : 'is-custom'}"
        data-remove-tag="${escapeHtml(tag.name)}"
        title="Remove ${escapeHtml(tag.name)}">
        <span>${escapeHtml(tag.name)}</span>
        <span class="chip-cross" aria-hidden="true">&times;</span>
      </button>`;
  }

  _refreshTagViews() {
    this._renderSelectedTags();
    this._renderQuickTrending();
    this._renderExtensionContent();
    this._renderProfessors();
    this._syncSlotMetrics();
    this._loadBackendMatchmaking();
  }

  async _selectTag(rawName, keepExtensionOpen = false) {
    const clean = normalizeTag(rawName);
    const { searchInput, extSearchInput } = this._dom;

    if (!clean || this._isTagSelected(clean)) {
      if (searchInput) searchInput.value = '';
      if (extSearchInput) extSearchInput.value = '';
      this._closeDropdown();
      return;
    }

    const officialMatch = OFFICIAL_LOOKUP.get(clean.toLowerCase());
    if (!officialMatch) {
      this._closeDropdown();
      const confirmed = await showConfirmModal({
        title: 'Create New Tag?',
        message: `"${clean}" is not in the existing tag list. Create and save this tag to the database?`,
        confirmText: 'Create & Add',
        cancelText: 'Cancel'
      });
      if (!confirmed || this._destroyed) return;

      if (window.HERApi?.isConfigured?.() && window.HerAuth?.hasBackendSession?.()) {
        try {
          await window.HERApi.createTag({ name: clean, vertical_ids: [] }, this._abortController?.signal);
        } catch (err) {
          if (err && err.name === 'AbortError') return;
          if (!err || err.status !== 409) {
            console.warn(`[HER Club] Could not persist custom tag "${clean}" to /api/tags:`, err?.message || err);
            await showAlertModal({
              title: 'Could Not Save Tag',
              message: (err && err.message) || `Failed to save "${clean}" to the database.`,
              danger: true
            });
            return;
          }
        }
      }

      if (!OFFICIAL_LOOKUP.has(clean.toLowerCase())) {
        const entry = { name: clean, vertical: 'Backend', trending: false };
        OFFICIAL_TAGS.push(entry);
        OFFICIAL_LOOKUP.set(clean.toLowerCase(), entry);
      }
    }

    this.selectedTags.push(
      officialMatch
        ? { name: officialMatch.name, official: true, vertical: officialMatch.vertical }
        : { name: clean, official: true, vertical: 'Backend' }
    );

    if (searchInput) searchInput.value = '';
    if (extSearchInput) extSearchInput.value = '';
    this.highlightedIndex = -1;

    this._refreshTagViews();

    if (!keepExtensionOpen && dropdownEl?.classList.contains('open')) {
      this._openDropdown();
    }
  }

  _removeSelectedTag(name) {
    const lower = name.toLowerCase();
    this.selectedTags = this.selectedTags.filter(tag => tag.name.toLowerCase() !== lower);
    this._refreshTagViews();
  }

  async _resetProfileTags() {
    const profileTags = this._getUserDefaultTags();
    if (!profileTags.length) {
      await showAlertModal({
        title: 'No Profile Tags',
        message: 'You have not added any research tags to your profile yet. Add tags in Edit Profile or search above.'
      });
      return;
    }
    this.selectedTags = profileTags;
    this._refreshTagViews();
  }

  _clearAllTags() {
    this.selectedTags = [];
    this._refreshTagViews();
  }

  _getRecommendedTags() {
    const related = OFFICIAL_TAGS
      .filter(tag => !this._isTagSelected(tag.name))
      .sort((a, b) => a.name.localeCompare(b.name));
    return { related, trending: [] };
  }

  _renderDropdownOption(item, query = '') {
    const idx = this.currentDropdownItems.length;
    this.currentDropdownItems.push({ type: 'official', name: item.name });
    const labelHtml = query ? highlightMatch(item.name, query) : escapeHtml(item.name);

    return `
      <button type="button" class="dropdown-option is-official" data-idx="${idx}" data-tag="${escapeHtml(item.name)}">
        <span class="opt-left">
          <span>+</span>
          <span class="opt-tag-name">${labelHtml}</span>
        </span>
      </button>`;
  }

  _openDropdown() {
    const { searchInput, dropdownEl } = this._dom;
    if (!searchInput || !dropdownEl) return;

    const q = normalizeTag(searchInput.value);
    this.currentDropdownItems = [];
    this.highlightedIndex = -1;
    let html = '';

    if (!q) {
      const { related } = this._getRecommendedTags();
      if (related.length > 0) {
        html += '<div class="dropdown-section-head">Available Tags</div>';
        html += related.map(item => this._renderDropdownOption(item)).join('');
      }
      if (!html) {
        html = '<div class="dropdown-section-head">Type any tag name to add</div>';
      }
    } else {
      const lowerQ = q.toLowerCase();
      const { matches, isFuzzy } = this._getSmartOfficialMatches(q);
      const exactOfficialExists = OFFICIAL_LOOKUP.has(lowerQ);
      const alreadySelected = this._isTagSelected(q);

      if (matches.length > 0) {
        html += `<div class="dropdown-section-head">${isFuzzy ? 'Closest Matches' : 'Matching Tags'}</div>`;
        html += matches.map(item => this._renderDropdownOption(item, isFuzzy ? '' : q)).join('');
      }

      if (!exactOfficialExists && !alreadySelected) {
        const idx = this.currentDropdownItems.length;
        this.currentDropdownItems.push({ type: 'custom', name: q });
        html += `
          <button type="button" class="dropdown-option is-custom" data-idx="${idx}" data-tag="${escapeHtml(q)}">
            <span class="opt-left">
              <span>+</span>
              <span class="opt-tag-name">Add &ldquo;${escapeHtml(q)}&rdquo;</span>
            </span>
            <span class="opt-vertical"><i class="bi bi-plus-circle"></i></span>
          </button>`;
      } else if (alreadySelected && matches.length === 0) {
        html += `<div class="dropdown-section-head">&ldquo;${escapeHtml(q)}&rdquo; is already selected</div>`;
      }
    }

    if (!html) {
      this._closeDropdown();
      return;
    }

    dropdownEl.innerHTML = html;
    dropdownEl.classList.add('open');
    searchInput.setAttribute('aria-expanded', 'true');
  }

  _closeDropdown() {
    const { dropdownEl, searchInput } = this._dom;
    dropdownEl?.classList.remove('open');
    searchInput?.setAttribute('aria-expanded', 'false');
    this.highlightedIndex = -1;
  }

  _updateHighlightedOption() {
    const opts = this.$$('.dropdown-option', this._dom.dropdownEl);
    opts.forEach((btn, idx) => {
      const isHighlighted = idx === this.highlightedIndex;
      btn.classList.toggle('highlighted', isHighlighted);
      if (isHighlighted) {
        btn.scrollIntoView({ block: 'nearest' });
      }
    });
  }

  _handleSearchKeydown(e) {
    const { dropdownEl, searchInput } = this._dom;
    if (e.key === 'ArrowDown') {
      if (!dropdownEl?.classList.contains('open')) this._openDropdown();
      if (this.currentDropdownItems.length > 0) {
        e.preventDefault();
        this.highlightedIndex = (this.highlightedIndex + 1) % this.currentDropdownItems.length;
        this._updateHighlightedOption();
      }
    } else if (e.key === 'ArrowUp') {
      if (this.currentDropdownItems.length > 0) {
        e.preventDefault();
        this.highlightedIndex = (this.highlightedIndex - 1 + this.currentDropdownItems.length) % this.currentDropdownItems.length;
        this._updateHighlightedOption();
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (this.highlightedIndex >= 0 && this.currentDropdownItems[this.highlightedIndex]) {
        this._selectTag(this.currentDropdownItems[this.highlightedIndex].name);
      } else if (searchInput?.value.trim()) {
        this._selectTag(searchInput.value);
      }
    } else if (e.key === 'Escape') {
      this._closeDropdown();
    }
  }

  _toggleConsoleExtension() {
    const { consoleBox, stickyExpandBtn, extSearchInput } = this._dom;
    if (!consoleBox) return;

    const willOpen = !consoleBox.classList.contains('is-expanded');
    if (willOpen) {
      this._closeDropdown();
      consoleBox.classList.add('is-expanded');
      stickyExpandBtn?.setAttribute('aria-expanded', 'true');
      this.openedAtScrollY = window.scrollY;
      this._renderExtensionContent();
      extSearchInput?.focus();
    } else {
      this._closeConsoleExtension();
    }
  }

  _closeConsoleExtension() {
    const { consoleBox, stickyExpandBtn } = this._dom;
    consoleBox?.classList.remove('is-expanded');
    stickyExpandBtn?.setAttribute('aria-expanded', 'false');
    this.openedAtScrollY = null;
  }

  _renderExtensionContent() {
    const { extSuggestionsWrap, extActiveTags, extSearchInput } = this._dom;
    if (!extSuggestionsWrap || !extActiveTags) return;

    const q = normalizeTag(extSearchInput?.value || '');
    let chipsHtml = '';

    if (!q) {
      const { related, trending } = this._getRecommendedTags();
      const combined = [...related, ...trending].slice(0, 8);
      chipsHtml = combined
        .map(tag => `
          <button type="button" class="ext-suggest-chip" data-tag="${escapeHtml(tag.name)}">
            <span>+</span><span>${escapeHtml(tag.name)}</span>
          </button>`)
        .join('');
    } else {
      const lowerQ = q.toLowerCase();
      const { matches } = this._getSmartOfficialMatches(q, 8);
      chipsHtml = matches
        .map(tag => `
          <button type="button" class="ext-suggest-chip" data-tag="${escapeHtml(tag.name)}">
            <span>+</span><span>${escapeHtml(tag.name)}</span>
          </button>`)
        .join('');

      if (!OFFICIAL_LOOKUP.has(lowerQ) && !this._isTagSelected(q)) {
        chipsHtml += `
          <button type="button" class="ext-suggest-chip is-custom-add" data-tag="${escapeHtml(q)}">
            <span>+</span><span>Add &ldquo;${escapeHtml(q)}&rdquo;</span>
          </button>`;
      }
    }

    extSuggestionsWrap.innerHTML = chipsHtml || '<span class="no-tags-placeholder">No matching suggestions</span>';
    extActiveTags.innerHTML = this.selectedTags.length
      ? this.selectedTags.map(tag => this._renderRemovableChip(tag)).join('')
      : '<span class="no-tags-placeholder">No active tags selected.</span>';
  }

  _renderSelectedTags() {
    const { selectedTagsRow } = this._dom;
    if (!selectedTagsRow) return;

    selectedTagsRow.innerHTML = this.selectedTags.length
      ? this.selectedTags.map(tag => this._renderRemovableChip(tag)).join('')
      : '<span class="no-tags-placeholder">No active tags — showing all faculty.</span>';
  }

  _renderQuickTrending() {
    return;
  }

  /* --------------------------------------------------------------------------
     Matching, Filtering, Sorting & View Modes
     -------------------------------------------------------------------------- */
  _setViewMode(mode) {
    this.viewMode = mode === 'list' ? 'list' : 'cards';
    const { professorsGrid } = this._dom;
    if (professorsGrid) {
      professorsGrid.classList.toggle('is-list-view', this.viewMode === 'list');
    }
    this.$$('.view-toggle-btn').forEach(btn => {
      const isActive = btn.dataset.view === this.viewMode;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
    });
    try {
      localStorage.setItem('her-match-view', this.viewMode);
    } catch (_) {}
  }

  _setStatusFilter(status) {
    this.statusFilter = status;
    this.$$('.status-filter-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.status === status);
    });
    if (this._dom.stickyStatusSelect) {
      this._dom.stickyStatusSelect.value = status;
    }
    this._renderProfessors();
  }

  _setSortMode(mode) {
    this.sortMode = mode;
    if (this._dom.sortFacultySelect) this._dom.sortFacultySelect.value = mode;
    if (this._dom.stickySortSelect) this._dom.stickySortSelect.value = mode;
    this._renderProfessors();
  }

  _resetAllFilters() {
    this.selectedTags = [];
    if (this._dom.searchInput) this._dom.searchInput.value = '';
    this._setSortMode('best-match');
    this._setStatusFilter('all');
    this._renderSelectedTags();
    this._renderQuickTrending();
    this._renderExtensionContent();
    this._syncSlotMetrics();
  }

  _computeMatch(prof) {
    if (this.selectedTags.length === 0) {
      return { matchedTags: [], matchCount: 0 };
    }
    const lowerActive = this.selectedTags.map(tag => tag.name.toLowerCase());
    const matchedTags = prof.tags.filter(profTag =>
      lowerActive.some(activeTag => profTag.toLowerCase().includes(activeTag) || activeTag.includes(profTag.toLowerCase()))
    );
    return { matchedTags, matchCount: matchedTags.length };
  }

  _renderProfessors() {
    const { professorsGrid, emptyMatchBox, resultsSummaryText } = this._dom;
    if (!professorsGrid || !emptyMatchBox || !resultsSummaryText) return;

    const statusFiltered = this._professors
      .map(prof => ({ ...prof, match: this._computeMatch(prof) }))
      .filter(prof => {
        if (this.statusFilter === 'open' && !prof.isOpen) return false;
        if (this.statusFilter === 'closed' && prof.isOpen) return false;
        return true;
      });

    let candidates = statusFiltered;
    if (this.selectedTags.length > 0) {
      const tagMatched = statusFiltered.filter(prof => prof.match.matchCount > 0);
      if (tagMatched.length > 0) {
        candidates = tagMatched;
      } else {
        const SCORE_TIERS = [0.95, 0.90, 0.85, 0.80, 0.75, 0.70, 0.65, 0.60, 0.55, 0.50, 0.40, 0.30, 0.20, 0.01];
        candidates = [];
        for (const threshold of SCORE_TIERS) {
          const tierMatches = statusFiltered.filter(
            prof => typeof prof.backendScore === 'number' && prof.backendScore >= threshold
          );
          if (tierMatches.length > 0) {
            candidates = tierMatches;
            break;
          }
        }
      }
    }

    const enriched = candidates.sort((a, b) => {
        if (this.sortMode === 'open-first') {
          if (Number(b.isOpen) !== Number(a.isOpen)) return Number(b.isOpen) - Number(a.isOpen);
          return b.match.matchCount - a.match.matchCount;
        }
        if (this.sortMode === 'most-slots') {
          if (b.slots !== a.slots) return b.slots - a.slots;
          return b.match.matchCount - a.match.matchCount;
        }
        if (this.sortMode === 'name-asc') {
          return a.name.localeCompare(b.name);
        }
        if (b.match.matchCount !== a.match.matchCount) {
          return b.match.matchCount - a.match.matchCount;
        }
        if (typeof b.backendScore === 'number' && typeof a.backendScore === 'number' && b.backendScore !== a.backendScore) {
          return b.backendScore - a.backendScore;
        }
        return Number(b.isOpen) - Number(a.isOpen);
      });

    const openCount = enriched.filter(prof => prof.isOpen).length;
    const closedCount = enriched.length - openCount;
    resultsSummaryText.innerHTML = `Showing <strong>${enriched.length}</strong> Faculty (${openCount} Open &middot; ${closedCount} Not Open)`;

    if (enriched.length === 0) {
      professorsGrid.innerHTML = '';
      emptyMatchBox.hidden = false;
      return;
    }

    emptyMatchBox.hidden = true;
    professorsGrid.innerHTML = enriched.map(prof => this._renderProfessorCard(prof)).join('');
  }

  _renderProfessorCard(prof) {
    const lowerMatched = new Set(prof.match.matchedTags.map(tag => tag.toLowerCase()));
    const statusMarkup = prof.isOpen
      ? `<span class="status-pill open"><span class="dot-open"></span> Open &middot; ${prof.slots} Slot${prof.slots > 1 ? 's' : ''}</span>`
      : '<span class="status-pill closed"><span class="dot-closed"></span> Not Open</span>';

    const actionBtn = prof.isOpen
      ? `<button type="button" class="prof-action-btn open-btn" data-prof-id="${prof.id}">
           Apply / Pitch <i class="bi bi-arrow-up-right"></i>
         </button>`
      : `<button type="button" class="prof-action-btn closed-btn" data-prof-id="${prof.id}">
           Notify When Open <i class="bi bi-bell"></i>
         </button>`;

    const profNameHtml = prof.profileLink
      ? `<a href="${escapeHtml(prof.profileLink)}" target="_blank" rel="noopener noreferrer" class="pi-profile-link"><span>${escapeHtml(prof.name)}</span><i class="bi bi-arrow-up-right" style="font-size:0.75em;opacity:0.75;" aria-hidden="true"></i></a>`
      : `<a href="#" class="pi-profile-link is-placeholder" aria-disabled="true" onclick="return false;"><span>${escapeHtml(prof.name)}</span><i class="bi bi-arrow-up-right" style="font-size:0.75em;opacity:0.55;" aria-hidden="true"></i></a>`;

    return `
      <article class="prof-card ${prof.isOpen ? '' : 'is-closed'}" style="--prof-g:${prof.grad}; --prof-glow:${prof.glow};">
        <div class="prof-card-top">
          <div class="prof-id-wrap">
            <div class="prof-monogram">${escapeHtml(prof.initials)}</div>
            <div>
              <h2 class="prof-name">${profNameHtml}</h2>
              <span class="prof-dept">${escapeHtml(prof.dept)}</span>
            </div>
          </div>
          ${statusMarkup}
        </div>

        <div class="vertical-strip">
          <i class="bi bi-diagram-3"></i>
          <span>${escapeHtml(prof.vertical)}</span>
        </div>

        <p class="prof-bio">${escapeHtml(prof.bio)}</p>

        <div class="prof-tags">
          ${prof.tags
            .map(tag => `<span class="prof-tag ${lowerMatched.has(tag.toLowerCase()) ? 'matched' : ''}">${escapeHtml(tag)}</span>`)
            .join('')}
        </div>

        <div class="prof-card-foot">
          <span class="prof-meta-note">
            <i class="bi ${prof.isOpen ? 'bi-clock' : 'bi-lock'}"></i>
            ${escapeHtml(prof.duration)}
          </span>
          ${actionBtn}
        </div>
      </article>`;
  }

  /* --------------------------------------------------------------------------
     Pitch / Waitlist Modal & Theme Sync
     -------------------------------------------------------------------------- */
  _mapPiToProfessor(pi, idx = 0) {
    const name = String(pi?.name || 'Faculty PI').trim();
    const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('') || 'PI';
    const grads = ['var(--g-h)', 'var(--g-r)', 'var(--g-e)'];
    const glows = [
      'radial-gradient(320px circle at 16% 16%, rgba(74, 163, 184, 0.14), rgba(249, 210, 122, 0.07) 48%, transparent 74%)',
      'radial-gradient(320px circle at 16% 16%, rgba(248, 87, 208, 0.13), rgba(107, 63, 192, 0.08) 48%, transparent 74%)',
      'radial-gradient(320px circle at 16% 16%, rgba(179, 24, 47, 0.12), rgba(255, 194, 171, 0.09) 48%, transparent 74%)'
    ];
    return {
      id: `pi-${pi.id}`,
      backendPiId: Number(pi.id),
      initials,
      name,
      dept: pi.institution || 'Research Personnel',
      vertical: (Array.isArray(pi.vertical) && pi.vertical.length) ? pi.vertical.join(' · ') : (pi.institution || 'HER Club PI'),
      grad: grads[idx % grads.length],
      glow: glows[idx % glows.length],
      isOpen: Boolean(pi.accepting),
      slots: pi.accepting ? 1 : 0,
      duration: pi.accepting ? 'Open for R&D Matchmaking' : 'Not Currently Accepting',
      prereq: pi.email ? `Contact: ${pi.email}` : (pi.profile_link || 'See faculty profile'),
      bio: pi.description || 'Research faculty listed in HER Club matchmaking.',
      tags: Array.isArray(pi.tags) ? pi.tags : [],
      backendScore: typeof pi.score === 'number' ? pi.score : null,
      profileLink: pi.profile_link || '',
      email: pi.email || ''
    };
  }

  async _loadBackendMatchmaking() {
    if (!window.HERApi || !window.HERApi.isConfigured()) return;
    const signal = this._abortController?.signal;

    if (typeof window.HERApi.listTags === 'function') {
      window.HERApi.listTags(undefined, signal)
        .then(rows => {
          if (this._destroyed || !Array.isArray(rows) || !rows.length) return;
          let added = false;
          rows.forEach(r => {
            const name = String(r?.name || r || '').trim();
            if (!name) return;
            const key = name.toLowerCase();
            if (!OFFICIAL_LOOKUP.has(key)) {
              const entry = { name, vertical: 'Backend', trending: false };
              OFFICIAL_TAGS.push(entry);
              OFFICIAL_LOOKUP.set(key, entry);
              added = true;
            }
          });
          if (added) {
            this._renderExtensionContent();
            this._renderQuickTrending();
          }
        })
        .catch(err => {
          if (err && err.name !== 'AbortError') {
            console.warn('[HER Club] Could not fetch /api/tags for Matchmaking:', err?.message || err);
          }
        });
    }

    if (window.HerAuth && typeof window.HerAuth.hasBackendSession === 'function' && window.HerAuth.hasBackendSession()) {
      if (typeof window.HERApi.listMyPiRequests === 'function') {
        window.HERApi.listMyPiRequests(signal)
          .then(reqs => {
            if (this._destroyed || !Array.isArray(reqs)) return;
            this._myRequestsByPi = new Map(reqs.map(r => [Number(r.pi_id), r]));
            this._renderProfessors();
          })
          .catch(() => {});
      }
      const activeTags = this.selectedTags
        .map(tag => String(tag?.name || '').trim())
        .filter(Boolean)
        .slice(0, 20);
      if (activeTags.length > 0) {
        try {
          const matched = await window.HERApi.matchPIs({ t: activeTags, accepting_only: false, limit: 50 }, signal);
          if (this._destroyed) return;
          if (Array.isArray(matched) && matched.length) {
            this._professors = matched.map((pi, idx) => this._mapPiToProfessor(pi, idx));
            this._renderProfessors();
            return;
          }
          console.warn('[HER Club] Backend /api/pi/match returned 0 matches — trying /api/pi.');
        } catch (matchErr) {
          if (matchErr && matchErr.name === 'AbortError') return;
          console.warn('[HER Club] Backend /api/match unavailable — trying /api/pi.', matchErr?.message || matchErr);
        }
      }
    }

    try {
      const pis = await window.HERApi.listPIs({}, signal);
      if (this._destroyed) return;
      if (Array.isArray(pis) && pis.length) {
        this._professors = pis.map((pi, idx) => this._mapPiToProfessor(pi, idx));
        this._renderProfessors();
      } else {
        console.warn('[HER Club] Backend /api/pi returned 0 PIs.');
        this._professors = [];
        this._renderProfessors();
      }
    } catch (piErr) {
      if (piErr && piErr.name === 'AbortError') return;
      console.warn('[HER Club] Could not fetch /api/pi from backend.', piErr?.message || piErr);
      this._professors = [];
      this._renderProfessors();
    }
  }

  _openPitchModal(profId) {
    const prof = this._professors.find(item => item.id === profId);
    const {
      pitchModal, pitchBackdrop, pitchNoteInput, pitchStatusMsg,
      pitchModalKicker, pitchModalTitle, pitchModalInfo, pitchNoteLabel, pitchSubmitBtn
    } = this._dom;

    if (!prof || !pitchModal || !pitchBackdrop) return;
    this.activeModalProf = prof;

    pitchModal.style.setProperty('--modal-g', prof.grad);
    if (pitchModalKicker) {
      pitchModalKicker.textContent = prof.isOpen
        ? `OPEN FOR INTERNS · ${prof.slots} SLOT(S) AVAILABLE`
        : 'CURRENTLY NOT OPEN · WAITLIST REQUEST';
    }
    if (pitchModalTitle) pitchModalTitle.textContent = prof.name;
    if (pitchModalInfo) {
      pitchModalInfo.innerHTML = `
        <strong>Department:</strong> ${escapeHtml(prof.dept)}<br/>
        <strong>Prerequisites:</strong> ${escapeHtml(prof.prereq)}<br/>
        <strong>Timeline:</strong> ${escapeHtml(prof.duration)}
      `;
    }

    const existingReq = this.activeModalProf.backendPiId
      ? this._myRequestsByPi.get(Number(this.activeModalProf.backendPiId))
      : null;

    if (pitchSubmitBtn) {
      pitchSubmitBtn.style.setProperty('--g', prof.grad);
      pitchSubmitBtn.disabled = Boolean(existingReq && existingReq.status === 'pending');
      pitchSubmitBtn.innerHTML = existingReq
        ? `Request ${escapeHtml(String(existingReq.status || 'pending').toUpperCase())}`
        : (prof.isOpen
          ? 'Send Internship Pitch <i class="bi bi-send"></i>'
          : 'Join Lab Waitlist <i class="bi bi-bell"></i>');
    }
    if (pitchNoteLabel) {
      pitchNoteLabel.textContent = prof.isOpen
        ? 'Short Research Pitch (Attached with your HER Club Profile)'
        : 'Optional Note for Next Cohort Waitlist';
    }

    if (pitchNoteInput) pitchNoteInput.value = '';
    pitchStatusMsg?.classList.remove('show', 'err');

    pitchBackdrop.classList.add('open');
    pitchModal.classList.add('open');
    pitchNoteInput?.focus();
  }

  _closePitchModal() {
    this._dom.pitchBackdrop?.classList.remove('open');
    this._dom.pitchModal?.classList.remove('open');
  }

  async _submitPitchRequest() {
    if (!this.activeModalProf) return;
    const { pitchNoteInput, pitchStatusMsg, pitchSubmitBtn } = this._dom;
    const note = (pitchNoteInput?.value || '').trim();

    if (this.activeModalProf.isOpen && !note) {
      pitchStatusMsg?.classList.add('err', 'show');
      if (pitchStatusMsg) {
        pitchStatusMsg.innerHTML = '<i class="bi bi-exclamation-circle-fill me-1"></i> Please add a brief pitch note before sending.';
      }
      pitchNoteInput?.focus();
      return;
    }

    if (
      this.activeModalProf.backendPiId &&
      window.HERApi?.isConfigured?.() &&
      window.HerAuth?.hasBackendSession?.() &&
      typeof window.HERApi.createPiRequest === 'function'
    ) {
      if (pitchSubmitBtn) pitchSubmitBtn.disabled = true;
      try {
        const created = await window.HERApi.createPiRequest({
          pi_id: Number(this.activeModalProf.backendPiId),
          request_details: {
            note,
            tags: this.selectedTags.map(t => t.name)
          }
        }, this._abortController?.signal);
        if (this._destroyed) return;
        this._myRequestsByPi.set(Number(this.activeModalProf.backendPiId), created);
        pitchStatusMsg?.classList.remove('err');
        if (pitchStatusMsg) {
          pitchStatusMsg.innerHTML = `<i class="bi bi-check-circle-fill me-1"></i> Request submitted to <strong>${escapeHtml(this.activeModalProf.name)}</strong> (Status: <strong>${escapeHtml(created.status || 'pending')}</strong>).`;
          pitchStatusMsg.classList.add('show');
        }
        return;
      } catch (err) {
        if (this._destroyed || err?.name === 'AbortError') return;
        pitchStatusMsg?.classList.add('err', 'show');
        if (pitchStatusMsg) {
          pitchStatusMsg.innerHTML = `<i class="bi bi-exclamation-circle-fill me-1"></i> ${escapeHtml(err?.message || 'Could not submit request.')}`;
        }
        if (pitchSubmitBtn) pitchSubmitBtn.disabled = false;
        return;
      }
    }

    pitchStatusMsg?.classList.remove('err');
    if (pitchStatusMsg) {
      pitchStatusMsg.innerHTML = this.activeModalProf.isOpen
        ? `<i class="bi bi-check-circle-fill me-1"></i> Pitch sent to <strong>${escapeHtml(this.activeModalProf.name)}</strong> with your matched tags!`
        : `<i class="bi bi-check-circle-fill me-1"></i> Added to <strong>${escapeHtml(this.activeModalProf.name)}</strong>'s next cohort alert list!`;
      pitchStatusMsg.classList.add('show');
    }
  }
}
