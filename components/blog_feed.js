/* ==========================================================================
   HER Club · Reusable BlogFeed ES6 Component (components/blog_feed.js)
   Backed by GET /api/blogs with AbortController, tag filter binding & pagination
   ========================================================================== */

(function (global) {
  'use strict';

  const DEFAULT_SOURCE = 'api';
  const API_ENDPOINT = '/api/blogs';

  function detectBasePath() {
    if (global.herApp && global.herApp.basePath) {
      return global.herApp.basePath;
    }
    if (typeof document !== 'undefined') {
      const scriptEl = document.currentScript || document.querySelector('script[src*="components/blog_feed.js"]');
      if (scriptEl && scriptEl.src) {
        try {
          const path = new URL('..', scriptEl.src).pathname;
          return path.endsWith('/') ? path : `${path}/`;
        } catch (_) {}
      }
    }
    return '/';
  }

  const ROOT_BASE_PATH = detectBasePath();

  class BlogFeed {
    constructor(containerOrSelector, options = {}) {
      this.container = typeof containerOrSelector === 'string'
        ? document.querySelector(containerOrSelector)
        : containerOrSelector;

      if (!this.container) {
        throw new Error(`BlogFeed: container not found (${containerOrSelector})`);
      }

      const ds = this.container.dataset || {};
      this.source = String(options.dataSource || options.source || ds.source || ds.dataSource || BlogFeed.DEFAULT_SOURCE)
        .trim()
        .toLowerCase();
      this.endpoint = options.endpoint || ds.endpoint ||
        ((global.HERApi && global.HERApi.isConfigured())
          ? `${global.HERApi.getBaseUrl()}/api/blogs`
          : BlogFeed.API_ENDPOINT);
      const rawBasePath = options.basePath !== undefined
        ? options.basePath
        : (ds.basePath !== undefined ? ds.basePath : ((global.herApp && global.herApp.basePath) || ROOT_BASE_PATH));
      this.basePath = rawBasePath.endsWith('/') ? rawBasePath : `${rawBasePath}/`;

      this.state = {
        t: options.t || (ds.tags ? ds.tags.split(',').map(s => s.trim()).filter(Boolean) : []),
        v: options.v || (ds.vertical ? ds.vertical.split(',').map(s => s.trim()).filter(Boolean) : []),
        authorId: options.authorId || ds.authorId || '',
        match: options.match || ds.match || 'any',
        page: Number(options.page || ds.page || 1),
        limit: Number(options.limit || ds.limit || 5)
      };

      this.pagination = options.pagination !== undefined ? Boolean(options.pagination) : ds.pagination === 'true';
      this.autoLoad = options.autoLoad !== undefined ? Boolean(options.autoLoad) : ds.autoLoad !== 'false';
      this.filterRowSelector = options.filterRow || ds.filterRow || null;

      this._abortController = null;
      this._items = [];
      this._loadMoreWrap = null;

      if (this.filterRowSelector) {
        this._bindFilterRow(this.filterRowSelector);
      }

      if (this.autoLoad) {
        this.load();
      }
    }

    _escapeHtml(str) {
      return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    _sanitizeImageUrl(url) {
      let trimmed = String(url || '').trim();
      if (!trimmed) return '';
      const lower = trimmed.replace(/[\u0000-\u001F\u007F\s]+/g, '').toLowerCase();
      if (lower.startsWith('javascript:') || lower.startsWith('vbscript:') || lower.startsWith('data:text/html')) {
        return '';
      }
      if (/^(?:https?:)?\/\/|^data:|^blob:|^\.\.?\//i.test(trimmed)) {
        return trimmed;
      }
      if (trimmed.startsWith('/')) {
        if (this.basePath !== '/' && !trimmed.startsWith(this.basePath) && /^\/(?:assets|images)\//i.test(trimmed)) {
          trimmed = trimmed.slice(1);
        } else {
          return trimmed;
        }
      }
      if (trimmed.startsWith('domains/images/')) {
        trimmed = `assets/images/domains/${trimmed.slice('domains/images/'.length)}`;
      } else if (trimmed.startsWith('other_pages/blog/images/')) {
        trimmed = `assets/images/blog/${trimmed.slice('other_pages/blog/images/'.length)}`;
      } else if (trimmed.startsWith('images/')) {
        trimmed = `assets/${trimmed}`;
      }
      return `${this.basePath}${trimmed}`;
    }

    _formatDate(rawDate) {
      if (!rawDate) return '';
      const d = new Date(rawDate);
      if (Number.isNaN(d.getTime())) return String(rawDate);
      return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' });
    }

    _resolveBlogRoute(id) {
      const safeId = encodeURIComponent(String(id ?? ''));
      return `/blog/${safeId}`;
    }

    _resolveBlogUrl(id) {
      const safeId = encodeURIComponent(String(id ?? ''));
      return `${this.basePath}blog/${safeId}`;
    }

    _bindFilterRow(selectorOrEl) {
      const row = typeof selectorOrEl === 'string' ? document.querySelector(selectorOrEl) : selectorOrEl;
      if (!row) return;
      const chips = row.querySelectorAll('.blog-filter-chip');
      chips.forEach(chip => {
        chip.addEventListener('click', () => {
          chips.forEach(c => c.classList.remove('active'));
          chip.classList.add('active');
          const filter = (chip.dataset.filter || 'ALL').trim();
          this.load({
            t: filter.toUpperCase() === 'ALL' ? [] : [filter],
            page: 1
          });
        });
      });
    }

    async _resolveBackendVerticalIds(rawVerticals, signal) {
      const list = (rawVerticals || []).filter(Boolean);
      if (!list.length) return [];
      const numeric = list.filter(v => /^\d+$/.test(String(v))).map(v => Number(v));
      if (numeric.length === list.length) return numeric;
      if (!global.HERApi || !global.HERApi.isConfigured()) return [];

      try {
        const verticals = await global.HERApi.listVerticals(false, signal);
        const slugHints = {
          quantum: ['quantum'],
          ai_vision: ['ai', 'vision'],
          remote_sensing: ['remote', 'sensing', 'geoscience'],
          hardware_security: ['hardware', 'security', 'cyber'],
          nanoelectronics_vlsi: ['nano', 'vlsi'],
          spintronics: ['spintronics'],
          robotics: ['robotics', 'drones', 'autonomous']
        };
        const ids = [];
        list.forEach(raw => {
          if (/^\d+$/.test(String(raw))) {
            ids.push(Number(raw));
            return;
          }
          const key = String(raw).toLowerCase();
          const hints = slugHints[key] || [key.replace(/_/g, ' ')];
          const found = verticals.find(item => {
            const name = String(item.name || '').toLowerCase();
            return name === key || hints.some(h => name.includes(h));
          });
          if (found && found.id) ids.push(found.id);
        });
        return ids;
      } catch (err) {
        if (err && err.name !== 'AbortError') {
          console.warn('[HER Club] Could not resolve backend vertical IDs from /api/verticals:', err?.message || err);
        }
        return [];
      }
    }

    _buildQueryUrl(params, resolvedVerticalIds = null) {
      const url = new URL(this.endpoint, (global.location && global.location.origin !== 'null') ? global.location.origin : 'http://localhost');
      const sp = url.searchParams;

      (params.t || []).forEach(tag => { if (tag) sp.append('t', tag); });
      const verts = resolvedVerticalIds !== null ? resolvedVerticalIds : (params.v || []);
      verts.forEach(vert => { if (vert !== undefined && vert !== null && String(vert) !== '') sp.append('v', String(vert)); });
      if (params.authorId) sp.set('author_id', params.authorId);
      if (params.match) sp.set('match', params.match);
      sp.set('page', String(params.page || 1));
      sp.set('limit', String(params.limit || 5));

      return this.endpoint.startsWith('http') ? url.toString() : `${url.pathname}${url.search}`;
    }

    _renderStatus(message, isError = false) {
      this.container.innerHTML = '';
      const div = document.createElement('div');
      div.className = `blog-feed-status${isError ? ' is-error' : ''}`;
      div.setAttribute('role', 'status');
      div.textContent = message;
      this.container.appendChild(div);
    }

    _createCardElement(item) {
      const a = document.createElement('a');
      a.className = 'blog-entry';
      a.href = this._resolveBlogUrl(item.id);
      a.setAttribute('data-route', this._resolveBlogRoute(item.id));

      const cover = document.createElement('div');
      cover.className = 'blog-cover';
      const rawImg = item.image || (Array.isArray(item.images) && item.images[0]) || item.coverUrl || item.cover || '';
      const safeImg = this._sanitizeImageUrl(rawImg);
      if (safeImg) {
        const img = document.createElement('img');
        img.src = safeImg;
        img.alt = item.title || 'Blog cover';
        img.loading = 'lazy';
        img.addEventListener('error', () => {
          img.replaceWith(Object.assign(document.createElement('i'), {
            className: 'bi bi-journal-code blog-cover-icon',
            'aria-hidden': 'true'
          }));
        });
        cover.appendChild(img);
      } else {
        const icon = document.createElement('i');
        icon.className = 'bi bi-journal-code blog-cover-icon';
        icon.setAttribute('aria-hidden', 'true');
        cover.appendChild(icon);
      }

      const body = document.createElement('div');
      body.className = 'blog-entry-body';

      const title = document.createElement('h3');
      title.className = 'blog-entry-title';
      title.textContent = item.title || 'Untitled Article';

      const meta = document.createElement('div');
      meta.className = 'blog-entry-meta';
      const authorSpan = document.createElement('span');
      authorSpan.textContent = (item.author && item.author.name) || item.author_name || 'HER Club';
      const dateSpan = document.createElement('span');
      dateSpan.textContent = this._formatDate(item.created_at);
      meta.appendChild(authorSpan);
      meta.appendChild(dateSpan);

      const tagsWrap = document.createElement('div');
      tagsWrap.className = 'pill-tags';
      (Array.isArray(item.tags) ? item.tags : []).forEach(tag => {
        const sp = document.createElement('span');
        sp.textContent = tag;
        tagsWrap.appendChild(sp);
      });

      body.appendChild(title);
      body.appendChild(meta);
      if (tagsWrap.childElementCount > 0) body.appendChild(tagsWrap);

      a.appendChild(cover);
      a.appendChild(body);
      return a;
    }

    renderItems(items, hasMore = false) {
      this._items = Array.isArray(items) ? items : [];
      this.container.innerHTML = '';
      if (!this._items.length) {
        this._renderStatus('No articles found.');
        return [];
      }
      const frag = document.createDocumentFragment();
      this._items.forEach(item => frag.appendChild(this._createCardElement(item)));
      this.container.appendChild(frag);
      this._updateLoadMore(hasMore);
      return this._items;
    }

    _updateLoadMore(hasMore) {
      if (this._loadMoreWrap) {
        this._loadMoreWrap.remove();
        this._loadMoreWrap = null;
      }
      if (!this.pagination || !hasMore) return;

      const wrap = document.createElement('div');
      wrap.className = 'blog-load-more-wrap';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'blog-load-more-btn';
      btn.textContent = 'Load More';
      btn.addEventListener('click', () => {
        btn.disabled = true;
        btn.textContent = 'Loading...';
        this.load({ page: this.state.page + 1 }, { append: true });
      });
      wrap.appendChild(btn);
      this._loadMoreWrap = wrap;
      this.container.appendChild(wrap);
    }

    async load(overrides = {}, opts = {}) {
      const append = Boolean(opts.append);
      if (overrides.t !== undefined) this.state.t = Array.isArray(overrides.t) ? overrides.t : [overrides.t].filter(Boolean);
      if (overrides.v !== undefined) this.state.v = Array.isArray(overrides.v) ? overrides.v : [overrides.v].filter(Boolean);
      if (overrides.authorId !== undefined) this.state.authorId = overrides.authorId || '';
      if (overrides.author_id !== undefined) this.state.authorId = overrides.author_id || '';
      if (overrides.match !== undefined) this.state.match = overrides.match;
      if (overrides.page !== undefined) this.state.page = Number(overrides.page);
      if (overrides.limit !== undefined) this.state.limit = Number(overrides.limit);

      if (this._abortController) {
        this._abortController.abort();
      }
      this._abortController = new AbortController();

      if (!append) {
        this._items = [];
        this._renderStatus('Loading articles...');
      }

      try {
        let items = [];
        let hasMore = false;

        try {
          const vertIds = await this._resolveBackendVerticalIds(this.state.v, this._abortController.signal);
            const url = this._buildQueryUrl(this.state, vertIds);
            const resp = await fetch(url, { signal: this._abortController.signal });
            if (!resp.ok) {
              throw new Error(`HTTP ${resp.status}`);
            }
            const data = await resp.json();
            items = Array.isArray(data) ? data : (Array.isArray(data.blogs) ? data.blogs : (Array.isArray(data.items) ? data.items : []));
            hasMore = Boolean(
              data.has_next ??
              data.has_more ??
              data.hasMore ??
              (typeof data.total_pages === 'number' ? this.state.page < data.total_pages : items.length >= this.state.limit)
            );
            if (!append && this.state.page === 1 && items.length === 0) {
              console.warn('[HER Club] Backend /api/blogs returned 0 articles.');
            }
        } catch (apiErr) {
          if (apiErr && apiErr.name === 'AbortError') throw apiErr;
          console.warn('[HER Club] Could not fetch /api/blogs from backend.', apiErr?.message || apiErr);
          throw apiErr;
        }

        if (!append) {
          this.container.innerHTML = '';
        } else if (this._loadMoreWrap) {
          this._loadMoreWrap.remove();
          this._loadMoreWrap = null;
        }

        this._items = append ? this._items.concat(items) : items;

        if (!this._items.length) {
          this._renderStatus('No articles found.');
          return [];
        }

        const frag = document.createDocumentFragment();
        items.forEach(item => frag.appendChild(this._createCardElement(item)));
        this.container.appendChild(frag);
        this._updateLoadMore(hasMore);
        return this._items;
      } catch (err) {
        if (err && err.name === 'AbortError') return null;
        if (!append) {
          this._renderStatus('Could not load articles from server.', true);
        } else if (this._loadMoreWrap) {
          const btn = this._loadMoreWrap.querySelector('.blog-load-more-btn');
          if (btn) {
            btn.disabled = false;
            btn.textContent = 'Retry Load More';
          }
        }
        return null;
      }
    }
  }

  BlogFeed.DEFAULT_SOURCE = DEFAULT_SOURCE;
  BlogFeed.API_ENDPOINT = API_ENDPOINT;

  if (typeof document !== 'undefined') {
    const initBlogFeeds = () => {
      document.querySelectorAll('.blog-feed-container').forEach(el => {
        if (el.dataset.autoLoad === 'false') return;
        new BlogFeed(el);
      });
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initBlogFeeds);
    } else {
      initBlogFeeds();
    }
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = BlogFeed;
  } else {
    global.BlogFeed = BlogFeed;
  }
})(typeof window !== 'undefined' ? window : globalThis);
