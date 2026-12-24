/* ==========================================================================
   HER Club · Resource Folder View (views/resources/script.js)
   Class-based SPA view with AbortController teardown and modal handlers.
   ========================================================================== */
import { mountViewStyles } from '../../lib/view-styles.js';

const HEX_THEMES = {
  internship: {
    grad: 'linear-gradient(135deg, #06281c, #1db954 55%, #ffff8a)',
    glow: 'radial-gradient(240px circle at 50% 18%, rgba(29, 185, 84, 0.14), transparent 72%)',
    stops: ['#06281c', '#18864b', '#d9f99d'],
    iconPath: 'M60 32 24 46l36 14 29-11.3V64h6V46L60 32Zm-20 26.2v12.1c0 6.7 9 11.7 20 11.7s20-5 20-11.7V58.2L60 66 40 58.2Z'
  },
  lecture: {
    grad: 'var(--g-e)',
    glow: 'radial-gradient(240px circle at 50% 18%, rgba(179, 24, 47, 0.14), transparent 72%)',
    stops: ['#12151f', '#b3182f', '#ffc2ab'],
    iconPath: 'M60 22a30 30 0 1 0 0 60 30 30 0 0 0 0-60Zm0 53a23 23 0 1 1 0-46 23 23 0 0 1 0 46Zm-7-35 21 12-21 12V40Z'
  },
  reading: {
    grad: 'var(--g-h)',
    glow: 'radial-gradient(240px circle at 50% 18%, rgba(74, 163, 184, 0.15), transparent 72%)',
    stops: ['#00122b', '#004b93', '#f9d27a'],
    iconPath: 'M42 25h25l14 14v37a4 4 0 0 1-4 4H42a4 4 0 0 1-4-4V29a4 4 0 0 1 4-4Zm23 5v11h11L65 30ZM47 50v4h26v-4H47Zm0 9v4h26v-4H47Zm0 9v4h17v-4H47Z'
  },
  essential: {
    grad: 'var(--g-r)',
    glow: 'radial-gradient(240px circle at 50% 18%, rgba(248, 87, 208, 0.15), transparent 72%)',
    stops: ['#1a1450', '#9c36b5', '#ffc2c8'],
    iconPath: 'm60 23 8.8 17.8 19.7 2.9-14.3 13.9 3.4 19.6L60 68l-17.6 9.2 3.4-19.6-14.3-13.9 19.7-2.9L60 23Z'
  },
  amber: {
    grad: 'linear-gradient(135deg, #3b2414, #a8842c 55%, #fdeeb4)',
    glow: 'radial-gradient(240px circle at 50% 18%, rgba(168, 132, 44, 0.15), transparent 72%)',
    stops: ['#3b2414', '#a8842c', '#fdeeb4'],
    iconPath: 'M51 37 35 52l16 15 4-4-11-11 11-11-4-4Zm18 0-4 4 11 11-11 11 4 4 16-15-16-15Z'
  },
  crimson: {
    grad: 'linear-gradient(135deg, #4a1050, #b3345f 45%, #f9a35a)',
    glow: 'radial-gradient(240px circle at 50% 18%, rgba(179, 52, 95, 0.15), transparent 72%)',
    stops: ['#4a1050', '#b3345f', '#ffd7bf'],
    iconPath: 'M73 27c-9 1.2-18 6.8-24 14.8l-10 2.2-4.5 8 10.2 3.4 4.5 4.5 3.4 10.2 8-4.5 2.2-10c8-6 13.6-15 14.8-24L73 27Zm-8 16a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9ZM39 65l-4.5 11.5L46 72l-7-7Z'
  }
};

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildHexSvg(themeKey, uid) {
  const t = HEX_THEMES[themeKey] || HEX_THEMES.reading;
  const gradId = `hexGrad_${uid}`;
  return `
    <svg viewBox="0 0 120 104" aria-hidden="true">
      <defs>
        <linearGradient id="${gradId}" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${t.stops[0]}" />
          <stop offset="52%" stop-color="${t.stops[1]}" />
          <stop offset="100%" stop-color="${t.stops[2]}" />
        </linearGradient>
      </defs>
      <polygon points="30,2 90,2 118,52 90,102 30,102 2,52" fill="url(#${gradId})" />
      <path d="${t.iconPath}" fill="#ffffff" />
    </svg>
  `;
}

export default class ResourcesView {
  constructor({ basePath = '/', container = null, route = '/resources', router = null } = {}) {
    this.basePath = String(basePath || '/').endsWith('/') ? String(basePath || '/') : `${basePath}/`;
    this.container = container || document.getElementById('app');
    this.route = route;
    this.router = router;

    this._abortController = null;
    this._unmountStyles = null;
    this._resources = [];
    this._destroyed = false;
  }

  $(sel) {
    return this.container ? this.container.querySelector(sel) : null;
  }

  _renderGrid(emptyMessage = '') {
    const grid = this.$('#resourceGrid');
    const badge = this.$('#resCountBadge');
    if (badge) {
      badge.textContent = `${String(this._resources.length).padStart(2, '0')} RESOURCES`;
    }
    if (!grid) return;
    if (!this._resources.length) {
      grid.innerHTML = emptyMessage
        ? `<p style="grid-column:1/-1;opacity:.72;padding:2rem 0;text-align:center;">${escapeHtml(emptyMessage)}</p>`
        : '';
      return;
    }

    grid.innerHTML = this._resources.map((item, idx) => {
      const t = HEX_THEMES[item.theme] || HEX_THEMES.reading;
      return `
        <a class="res-box-card"
          href="${escapeHtml(item.url)}"
          target="_blank"
          rel="noopener noreferrer"
          style="--card-g:${t.grad}; --card-glow:${t.glow}; text-decoration:none;">
          <div class="res-hex-wrap">${buildHexSvg(item.theme, idx)}</div>
          <h2 class="res-box-title">${escapeHtml(item.title)}</h2>
          <p class="res-box-desc">${escapeHtml(item.text)}</p>
        </a>
      `;
    }).join('');
  }

  async _loadBackendResources(signal) {
    if (!window.HERApi || !window.HERApi.isConfigured() || typeof window.HERApi.listResources !== 'function') return;
    const themeKeys = Object.keys(HEX_THEMES);
    try {
      const rows = await window.HERApi.listResources(signal);
      if (this._destroyed) return;
      if (Array.isArray(rows) && rows.length) {
        this._resources = rows.map((r, idx) => {
          const iconLower = String(r.icon_name || '').toLowerCase();
          const matchedTheme = themeKeys.find(k => iconLower.includes(k)) || themeKeys[idx % themeKeys.length];
          return {
            id: String(r.id),
            theme: matchedTheme,
            title: String(r.name || 'RESOURCE').toUpperCase(),
            text: r.desc || '',
            sender: 'HER Club Admin',
            date: 'Updated',
            url: r.link || '#'
          };
        });
        this._renderGrid();
      } else {
        console.warn('[HER Club] Backend /api/resources returned 0 items.');
        this._resources = [];
        this._renderGrid('No resources available yet.');
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      console.warn('[HER Club] Could not fetch /api/resources from backend.', err?.message || err);
      this._resources = [];
      this._renderGrid('Could not load resources from backend.');
    }
  }

  async init() {
    this._destroyed = false;
    this._abortController = new AbortController();
    const { signal } = this._abortController;

    this._unmountStyles = await mountViewStyles(this.basePath, 'styles/resources.css', 'resources');
    if (this._destroyed) return;

    this.router?.hydrateLinks(this.container);
    this._renderGrid();
    this._loadBackendResources(signal);
  }

  destroy() {
    this._destroyed = true;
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
