/* ==========================================================================
   HER Club · Full-Text Blog Search View (views/search/script.js)
   Indexes blog summaries + full markdown articles (title, headings, content,
   tags, author) from the backend with scope filters and highlighted snippets.
   ========================================================================== */
import { mountViewStyles } from '../../lib/view-styles.js';
import { findSmartTagMatches } from '../../lib/tag-picker.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function highlightText(text, query) {
  const safe = escapeHtml(text);
  const q = String(query || '').trim();
  if (!q) return safe;
  const re = new RegExp(`(${escapeRegExp(q)})`, 'ig');
  return safe.replace(re, '<mark>$1</mark>');
}

function formatDate(raw) {
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
}

function extractHeadings(markdown) {
  const lines = String(markdown || '').split(/\r?\n/);
  const headings = [];
  let inCodeFence = false;
  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      inCodeFence = !inCodeFence;
      continue;
    }
    if (inCodeFence) continue;
    const m = line.match(/^\s{0,3}(#{1,6})\s+(.+?)\s*#*$/);
    if (m && m[2]) {
      headings.push(m[2].replace(/[*_`~]/g, '').trim());
    }
  }
  return headings;
}

function stripMarkdown(markdown) {
  return String(markdown || '')
    .replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/m, ' ')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/~~~[\s\S]*?~~~/g, ' ')
    .replace(/\$\$[\s\S]*?\$\$/g, ' ')
    .replace(/\\\[[\s\S]*?\\\]/g, ' ')
    .replace(/\\\([\s\S]*?\\\)/g, ' ')
    .replace(/\$(?:\\.|[^$\n])+\$/g, ' ')
    .replace(/^\s*\[TOC\]\s*$/gim, ' ')
    .replace(/^\s*>?\s*\[![A-Z0-9_-]+\]\s*/gim, ' ')
    .replace(/^\s*\[\^[^\]]+\]:.*$/gm, ' ')
    .replace(/\[\^[^\]]+\]/g, '')
    .replace(/^\s*\|?(?:\s*:?-{3,}:?\s*\|)+\s*$/gm, ' ')
    .replace(/^\s*[-*_]{3,}\s*$/gm, ' ')
    .replace(/!\[[^\]]*\]\([^)]+\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*(?:[-*+]|\d+\.)\s+/gm, '')
    .replace(/==/g, '')
    .replace(/[`*_~>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildSnippet(plainText, query, maxLen = 175) {
  const text = String(plainText || '');
  if (!text) return '';
  const q = String(query || '').trim().toLowerCase();
  if (!q) {
    return text.length > maxLen ? `${text.slice(0, maxLen).trim()}…` : text;
  }
  const idx = text.toLowerCase().indexOf(q);
  if (idx === -1) {
    return text.length > maxLen ? `${text.slice(0, maxLen).trim()}…` : text;
  }
  const start = Math.max(0, idx - 55);
  const end = Math.min(text.length, idx + q.length + 110);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < text.length ? '…' : '';
  return `${prefix}${text.slice(start, end).trim()}${suffix}`;
}

export default class SearchView {
  constructor({ basePath = '/', container = null, route = '/search', router = null } = {}) {
    this.basePath = String(basePath || '/').endsWith('/') ? String(basePath || '/') : `${basePath}/`;
    this.container = container || document.getElementById('app');
    this.route = route;
    this.router = router;

    this._abortController = null;
    this._unmountStyles = null;
    this._destroyed = false;
    this._debounceTimer = null;

    this._blogs = [];
    this._allTags = [];
    this._selectedFilterTags = [];
    this._authorFilter = '';
    this._dateFilter = 'all';
    this._indexedCount = 0;
    this._activeScope = 'all';
    this._sortMode = 'relevance';
  }

  $(sel) {
    return this.container ? this.container.querySelector(sel) : null;
  }

  async init() {
    this._destroyed = false;
    this._abortController = new AbortController();
    const { signal } = this._abortController;

    this._unmountStyles = await mountViewStyles(this.basePath, 'styles/search.css?v=2', 'search');
    if (this._destroyed) return;

    this._bindEvents(signal);
    this.router?.hydrateLinks(this.container);

    const input = this.$('#blogSearchInput');
    if (input) input.focus();

    await this._loadAndIndexBlogs(signal);
  }

  _bindEvents(signal) {
    const form = this.$('#blogSearchForm');
    const input = this.$('#blogSearchInput');
    const clearBtn = this.$('#blogSearchClear');
    const sortSel = this.$('#blogSearchSort');

    form?.addEventListener('submit', e => {
      e.preventDefault();
      clearTimeout(this._debounceTimer);
      this._renderResults();
    }, { signal });

    input?.addEventListener('input', () => {
      if (clearBtn) clearBtn.hidden = !input.value;
      clearTimeout(this._debounceTimer);
      this._debounceTimer = setTimeout(() => {
        if (!this._destroyed) this._renderResults();
      }, 150);
    }, { signal });

    clearBtn?.addEventListener('click', () => {
      if (input) {
        input.value = '';
        input.focus();
      }
      clearBtn.hidden = true;
      this._renderResults();
    }, { signal });

    this.container?.querySelectorAll('.search-scope-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this._activeScope = btn.dataset.scope || 'all';
        this.container?.querySelectorAll('.search-scope-btn').forEach(b => {
          b.classList.toggle('active', b === btn);
        });
        this._renderResults();
      }, { signal });
    });

    sortSel?.addEventListener('change', () => {
      this._sortMode = sortSel.value || 'relevance';
      this._renderResults();
    }, { signal });

    const authorSel = this.$('#blogFilterAuthor');
    const dateSel = this.$('#blogFilterDate');
    const tagInput = this.$('#blogFilterTagInput');
    const tagDropdown = this.$('#blogFilterTagDropdown');
    const resetBtn = this.$('#blogResetFilters');

    authorSel?.addEventListener('change', () => {
      this._authorFilter = authorSel.value || '';
      this._renderResults();
    }, { signal });

    dateSel?.addEventListener('change', () => {
      this._dateFilter = dateSel.value || 'all';
      this._renderResults();
    }, { signal });

    tagInput?.addEventListener('focus', () => this._renderTagDropdown(), { signal });
    tagInput?.addEventListener('input', () => this._renderTagDropdown(), { signal });
    tagInput?.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        tagDropdown?.classList.remove('open');
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const firstOpt = tagDropdown?.querySelector('[data-filter-tag]');
        if (firstOpt) {
          this._addFilterTag(firstOpt.dataset.filterTag);
        }
      }
    }, { signal });

    tagDropdown?.addEventListener('click', e => {
      const btn = e.target.closest('[data-filter-tag]');
      if (btn) this._addFilterTag(btn.dataset.filterTag);
    }, { signal });

    this.$('#blogActiveFilterTags')?.addEventListener('click', e => {
      const btn = e.target.closest('[data-remove-filter-tag]');
      if (btn) {
        const lower = String(btn.dataset.removeFilterTag || '').toLowerCase();
        this._selectedFilterTags = this._selectedFilterTags.filter(t => t.toLowerCase() !== lower);
        this._renderActiveFilterTags();
        this._renderTagDropdown();
        this._renderResults();
      }
    }, { signal });

    document.addEventListener('click', e => {
      const wrap = this.container?.querySelector('.search-filter-group.is-tags');
      if (wrap && !wrap.contains(e.target)) {
        tagDropdown?.classList.remove('open');
      }
    }, { signal });

    resetBtn?.addEventListener('click', () => {
      if (input) input.value = '';
      if (clearBtn) clearBtn.hidden = true;
      this._activeScope = 'all';
      this.container?.querySelectorAll('.search-scope-btn').forEach(b => {
        b.classList.toggle('active', b.dataset.scope === 'all');
      });
      this._authorFilter = '';
      if (authorSel) authorSel.value = '';
      this._dateFilter = 'all';
      if (dateSel) dateSel.value = 'all';
      this._selectedFilterTags = [];
      if (tagInput) tagInput.value = '';
      this._sortMode = 'relevance';
      if (sortSel) sortSel.value = 'relevance';
      this._renderActiveFilterTags();
      this._renderResults();
    }, { signal });
  }

  _populateFilterOptions() {
    const authorSel = this.$('#blogFilterAuthor');
    const authors = [...new Set(this._blogs.map(b => b.authorName).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b));
    if (authorSel) {
      authorSel.innerHTML = '<option value="">All Authors</option>' +
        authors.map(a => `<option value="${escapeHtml(a)}">${escapeHtml(a)}</option>`).join('');
      authorSel.value = this._authorFilter;
    }

    const tagSet = new Set();
    this._blogs.forEach(b => b.tags.forEach(t => tagSet.add(t)));
    this._allTags = [...tagSet].sort((a, b) => a.localeCompare(b));
  }

  _addFilterTag(tag) {
    const clean = String(tag || '').trim();
    if (!clean) return;
    if (!this._selectedFilterTags.some(t => t.toLowerCase() === clean.toLowerCase())) {
      this._selectedFilterTags.push(clean);
    }
    const tagInput = this.$('#blogFilterTagInput');
    if (tagInput) tagInput.value = '';
    this.$('#blogFilterTagDropdown')?.classList.remove('open');
    this._renderActiveFilterTags();
    this._renderResults();
  }

  _renderActiveFilterTags() {
    const wrap = this.$('#blogActiveFilterTags');
    if (!wrap) return;
    wrap.innerHTML = this._selectedFilterTags.map(t => `
      <span class="search-active-tag-chip">
        <span>${escapeHtml(t)}</span>
        <button type="button" data-remove-filter-tag="${escapeHtml(t)}" aria-label="Remove ${escapeHtml(t)}">&times;</button>
      </span>
    `).join('');
  }

  _renderTagDropdown() {
    const tagInput = this.$('#blogFilterTagInput');
    const dropdown = this.$('#blogFilterTagDropdown');
    if (!tagInput || !dropdown) return;

    const q = tagInput.value.trim();
    const selectedLower = new Set(this._selectedFilterTags.map(t => t.toLowerCase()));
    const available = this._allTags.filter(t => !selectedLower.has(t.toLowerCase()));
    const { matches, isFuzzy } = findSmartTagMatches(available, q);

    if (!matches.length) {
      dropdown.innerHTML = `<div class="search-tag-dropdown-head">${q ? 'No matching tags' : 'No tags available'}</div>`;
      dropdown.classList.add('open');
      return;
    }

    const head = `<div class="search-tag-dropdown-head">${!q ? 'Available Tags' : (isFuzzy ? 'Closest Matches' : 'Matching Tags')}</div>`;
    dropdown.innerHTML = head + matches.map(t => `
      <button type="button" class="search-tag-opt" data-filter-tag="${escapeHtml(t)}">${escapeHtml(t)}</button>
    `).join('');
    dropdown.classList.add('open');
  }

  async _loadAndIndexBlogs(signal) {
    const statusEl = this.$('#searchStatusText');
    const indexStatEl = this.$('#searchIndexStat');

    if (!window.HERApi || !window.HERApi.isConfigured()) {
      if (statusEl) statusEl.textContent = 'Backend API is not configured.';
      return;
    }

    try {
      const summaries = [];
      let page = 1;
      let hasNext = true;
      while (hasNext && page <= 10) {
        const res = await window.HERApi.listBlogs({ page, limit: 20 }, signal);
        if (this._destroyed) return;
        const items = Array.isArray(res?.items) ? res.items : [];
        summaries.push(...items);
        hasNext = Boolean(res?.has_next) && items.length > 0;
        page++;
      }

      this._blogs = summaries.map(b => ({
        id: b.id,
        title: String(b.title || 'Untitled Article'),
        image: b.image || (Array.isArray(b.images) && b.images[0]) || '',
        tags: Array.isArray(b.tags) ? b.tags.map(t => (typeof t === 'string' ? t : t?.name)).filter(Boolean) : [],
        authorName: (b.author && (b.author.name || b.author.student_id)) || 'HER Club',
        createdAt: b.created_at || '',
        timestamp: b.created_at ? new Date(b.created_at).getTime() || 0 : 0,
        headings: [],
        plainText: '',
        loadedFull: false
      }));

      this._populateFilterOptions();
      this._renderResults();

      if (!this._blogs.length) {
        if (indexStatEl) indexStatEl.textContent = '';
        return;
      }

      // Fetch full article content in small parallel batches for headings & body search
      const BATCH_SIZE = 5;
      for (let i = 0; i < this._blogs.length; i += BATCH_SIZE) {
        if (this._destroyed) return;
        const batch = this._blogs.slice(i, i + BATCH_SIZE);
        await Promise.all(batch.map(async (blog) => {
          try {
            const detail = await window.HERApi.getBlog(blog.id, signal);
            if (this._destroyed || !detail) return;
            const rawMd = String(detail.article || '');
            blog.headings = extractHeadings(rawMd);
            blog.plainText = stripMarkdown(rawMd);
            blog.loadedFull = true;
          } catch (err) {
            if (err && err.name === 'AbortError') return;
          } finally {
            this._indexedCount++;
          }
        }));

        if (indexStatEl) {
          indexStatEl.textContent = this._indexedCount < this._blogs.length
            ? `Indexing content: ${this._indexedCount}/${this._blogs.length}`
            : `Indexed ${this._blogs.length} article${this._blogs.length === 1 ? '' : 's'}`;
        }
        this._renderResults();
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      console.warn('[HER Club] Blog search failed to load /api/blogs:', err?.message || err);
      if (statusEl) statusEl.textContent = 'Could not load articles from backend.';
    }
  }

  _scoreBlog(blog, query) {
    const q = query.toLowerCase();
    const scope = this._activeScope;
    const matchedIn = [];
    const matchedHeadings = [];
    let score = 0;

    if (!q) {
      return { matched: true, score: 0, matchedIn, matchedHeadings };
    }

    const checkTitle = scope === 'all' || scope === 'title';
    const checkHeadings = scope === 'all' || scope === 'headings';
    const checkContent = scope === 'all' || scope === 'content';
    const checkTags = scope === 'all' || scope === 'tags';
    const checkAuthor = scope === 'all' || scope === 'author';

    if (checkTitle && blog.title.toLowerCase().includes(q)) {
      matchedIn.push('Title');
      score += blog.title.toLowerCase().startsWith(q) ? 100 : 75;
    }

    if (checkHeadings && blog.headings.length) {
      for (const h of blog.headings) {
        if (h.toLowerCase().includes(q)) {
          matchedHeadings.push(h);
        }
      }
      if (matchedHeadings.length) {
        matchedIn.push('Heading');
        score += 55 + Math.min(20, matchedHeadings.length * 5);
      }
    }

    if (checkContent && blog.plainText.toLowerCase().includes(q)) {
      matchedIn.push('Content');
      score += 30;
    }

    if (checkTags && blog.tags.some(t => t.toLowerCase().includes(q))) {
      matchedIn.push('Tag');
      score += 45;
    }

    if (checkAuthor && blog.authorName.toLowerCase().includes(q)) {
      matchedIn.push('Author');
      score += 40;
    }

    return {
      matched: matchedIn.length > 0,
      score,
      matchedIn,
      matchedHeadings: matchedHeadings.slice(0, 3)
    };
  }

  _renderResults() {
    const listEl = this.$('#searchResultsList');
    const statusEl = this.$('#searchStatusText');
    const input = this.$('#blogSearchInput');
    if (!listEl || !statusEl) return;

    const query = (input?.value || '').trim();
    const resetBtn = this.$('#blogResetFilters');
    const hasFilters = Boolean(
      query ||
      this._activeScope !== 'all' ||
      this._authorFilter ||
      this._dateFilter !== 'all' ||
      this._selectedFilterTags.length > 0
    );
    if (resetBtn) resetBtn.hidden = !hasFilters;

    const nowMs = Date.now();
    const maxAgeMs = this._dateFilter !== 'all' ? Number(this._dateFilter) * 86400000 : 0;
    const reqTagsLower = this._selectedFilterTags.map(t => t.toLowerCase());
    const results = [];

    for (const blog of this._blogs) {
      if (this._authorFilter && blog.authorName !== this._authorFilter) continue;
      if (maxAgeMs > 0 && (!blog.timestamp || nowMs - blog.timestamp > maxAgeMs)) continue;
      if (reqTagsLower.length > 0) {
        const blogTagsLower = new Set(blog.tags.map(t => t.toLowerCase()));
        if (!reqTagsLower.every(rt => blogTagsLower.has(rt))) continue;
      }
      const evalRes = this._scoreBlog(blog, query);
      if (evalRes.matched) {
        results.push({ blog, ...evalRes });
      }
    }

    results.sort((a, b) => {
      if (this._sortMode === 'newest') return b.blog.timestamp - a.blog.timestamp;
      if (this._sortMode === 'oldest') return a.blog.timestamp - b.blog.timestamp;
      if (this._sortMode === 'title-asc') return a.blog.title.localeCompare(b.blog.title);
      if (this._sortMode === 'title-desc') return b.blog.title.localeCompare(a.blog.title);
      if (query && b.score !== a.score) return b.score - a.score;
      return b.blog.timestamp - a.blog.timestamp;
    });

    if (!this._blogs.length) {
      statusEl.textContent = '0 articles available.';
      listEl.innerHTML = '<div class="search-empty-box">No published blogs found in the database yet.</div>';
      return;
    }

    const scopeLabel = this._activeScope === 'all' ? 'all fields' : this._activeScope;
    statusEl.textContent = query
      ? `Found ${results.length} result${results.length === 1 ? '' : 's'} for "${query}" in ${scopeLabel}`
      : `Showing all ${results.length} published article${results.length === 1 ? '' : 's'}`;

    if (!results.length) {
      listEl.innerHTML = `<div class="search-empty-box">No matches found for &ldquo;${escapeHtml(query)}&rdquo; in ${escapeHtml(scopeLabel)}. Try another keyword or switch to <strong>All</strong>.</div>`;
      return;
    }

    listEl.innerHTML = results.map(({ blog, matchedIn, matchedHeadings }) => {
      const thumbHtml = blog.image
        ? `<img class="search-result-thumb" src="${escapeHtml(blog.image)}" alt="${escapeHtml(blog.title)}" loading="lazy" />`
        : `<div class="search-result-thumb-placeholder" aria-hidden="true"><i class="bi bi-journal-text"></i></div>`;

      const badgesHtml = matchedIn.length
        ? `<div class="search-match-badges">${matchedIn.map(m => `<span class="search-match-badge">${escapeHtml(m)}</span>`).join('')}</div>`
        : '';

      const headingsHtml = matchedHeadings.length
        ? `<div class="search-result-headings">${matchedHeadings.map(h => `<span># ${highlightText(h, query)}</span>`).join('')}</div>`
        : '';

      const snippetRaw = buildSnippet(blog.plainText, query);
      const snippetHtml = snippetRaw
        ? `<p class="search-result-snippet">${highlightText(snippetRaw, query)}</p>`
        : '';

      const tagsHtml = blog.tags.length
        ? `<div class="search-result-tags">${blog.tags.slice(0, 5).map(t => `<span class="search-result-tag">${highlightText(t, query)}</span>`).join('')}</div>`
        : '';

      const href = `${this.basePath}blog/${encodeURIComponent(blog.id)}`;
      return `
        <a class="search-result-card" href="${escapeHtml(href)}" data-route="/blog/${encodeURIComponent(blog.id)}">
          ${thumbHtml}
          <div class="search-result-body">
            <div class="search-result-meta">
              <span>${highlightText(blog.authorName, query)}${blog.createdAt ? ` &middot; ${escapeHtml(formatDate(blog.createdAt))}` : ''}</span>
              ${badgesHtml}
            </div>
            <h2 class="search-result-title">${highlightText(blog.title, query)}</h2>
            ${headingsHtml}
            ${snippetHtml}
            ${tagsHtml}
          </div>
        </a>`;
    }).join('');

    this.router?.hydrateLinks(listEl);
  }

  destroy() {
    this._destroyed = true;
    clearTimeout(this._debounceTimer);
    if (this._abortController) {
      this._abortController.abort();
      this._abortController = null;
    }
    if (typeof this._unmountStyles === 'function') {
      this._unmountStyles();
      this._unmountStyles = null;
    }
  }
}
