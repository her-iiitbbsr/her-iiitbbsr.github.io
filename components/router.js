/* ==========================================================================
   HER Club · Vanilla History API SPA Router (components/router.js)
   Strictly follows Daniela Baron's "A Vanilla Routing Experiment":
     - Clean, query-parameter-free URL paths (e.g. /matchmaking, /quantum, /blog/id)
     - Flattened views/<route>/ architecture (template.html + class script.js)
     - Calls currentView.destroy() before loading the next view
     - ES6 dynamic import() of view class modules + lifecycle init()
     - Runtime basePath support for root & subpath (GitHub Pages) deploys
     - Distinguishes link clicks (pushState = true) vs popstate (pushState = false)
     - Generic auth route guards (requiresAuth) + automatic logout redirect
   ========================================================================== */

export default class Router {
  constructor({
    basePath = '/',
    container = null,
    routes = {},
    notFoundView = { view: 'not-found', title: '404 · Page Not Found · HER Club', navKey: '' },
    isAuthenticated = () => true,
    authEventName = 'herclub:auth-changed',
    authFallbackRoute = '/'
  } = {}) {
    this.basePath = this._normalizeBasePath(basePath);
    this.container = container || (typeof document !== 'undefined' ? document.getElementById('app') : null);
    this.routes = routes;
    this.notFoundView = notFoundView;
    this.isAuthenticated = typeof isAuthenticated === 'function' ? isAuthenticated : () => true;
    this.authEventName = authEventName;
    this.authFallbackRoute = authFallbackRoute;

    this.currentView = null;
    this.currentRoute = null;
    this.currentRouteConfig = null;
    this._started = false;
    this._navToken = 0;
    this._fetchController = null;
    this._pendingScrollId = null;

    this._onPopState = this.handlePopState.bind(this);
    this._onDocClick = this.handleLinkClick.bind(this);
    this._onAuthChange = this._handleAuthChanged.bind(this);
  }

  init() {
    if (this._started) return;
    this._started = true;

    window.addEventListener('popstate', this._onPopState);
    document.addEventListener('click', this._onDocClick);
    if (this.authEventName) {
      window.addEventListener(this.authEventName, this._onAuthChange);
    }

    const recovered = this._recoverRedirect();
    if (recovered !== null) {
      this._pendingScrollId = recovered.hash || null;
      this.navigate(recovered.route, false);
      return;
    }

    const initialHash = (window.location.hash || '').replace(/^#/, '');
    if (initialHash) this._pendingScrollId = initialHash;

    // Normalize index.html in root address bar to clean `/`
    const initialRoute = this.stripBasePath(window.location.pathname);
    const fullClean = this.buildFullPath(initialRoute);
    if (window.location.pathname !== fullClean && window.history?.replaceState) {
      try {
        window.history.replaceState({ route: initialRoute }, '', fullClean + (window.location.hash || ''));
      } catch (_) {}
    }

    this.navigate(initialRoute, false);
  }

  async destroy() {
    if (!this._started) return;
    this._started = false;

    window.removeEventListener('popstate', this._onPopState);
    document.removeEventListener('click', this._onDocClick);
    if (this.authEventName) {
      window.removeEventListener(this.authEventName, this._onAuthChange);
    }

    if (this._fetchController) {
      this._fetchController.abort();
      this._fetchController = null;
    }

    await this._destroyCurrentView();
  }

  _normalizeBasePath(rawBase) {
    let bp = String(rawBase || '/').trim();
    if (!bp.startsWith('/')) bp = `/${bp}`;
    if (!bp.endsWith('/')) bp = `${bp}/`;
    return bp;
  }

  normalizeRoutePath(rawPath) {
    let input = String(rawPath || '/').trim();

    if (/^https?:\/\//i.test(input) && typeof window !== 'undefined') {
      try {
        input = new URL(input, window.location.origin).pathname;
      } catch (_) {
        input = '/';
      }
    }

    // Drop any query parameters and hash fragments strictly (no ?page= or ?id= routing)
    const cleanPath = input.split(/[?#]/)[0] || '/';
    let stripped = this.stripBasePath(cleanPath);

    if (stripped === '/index.html') stripped = '/';
    if (stripped.length > 1) {
      stripped = stripped.replace(/\/+$/, '');
    }
    return stripped.startsWith('/') ? stripped : `/${stripped}`;
  }

  stripBasePath(pathname) {
    const raw = String(pathname || '/').split(/[?#]/)[0] || '/';
    if (this.basePath !== '/') {
      const baseNoTrailing = this.basePath.slice(0, -1);
      if (raw === baseNoTrailing || raw === this.basePath || raw === `${this.basePath}index.html`) {
        return '/';
      }
      if (raw.startsWith(this.basePath)) {
        const sub = raw.slice(this.basePath.length).replace(/^\/+/, '');
        return sub ? `/${sub}` : '/';
      }
    }
    if (raw === '/index.html') return '/';
    return raw.length > 1 ? raw.replace(/\/+$/, '') : '/';
  }

  buildFullPath(routePath) {
    const normalized = this.normalizeRoutePath(routePath);
    if (this.basePath === '/') return normalized;
    if (normalized === '/') return this.basePath;
    return `${this.basePath}${normalized.slice(1)}`;
  }

  /**
   * Matches exact routes first, then parameterized `:param` patterns (no query params).
   */
  matchRoute(cleanRoute) {
    if (Object.prototype.hasOwnProperty.call(this.routes, cleanRoute)) {
      return { config: this.routes[cleanRoute], params: {} };
    }

    const reqSegs = cleanRoute.split('/').filter(Boolean);
    for (const [pattern, config] of Object.entries(this.routes)) {
      if (!pattern.includes(':')) continue;
      const patSegs = pattern.split('/').filter(Boolean);
      if (patSegs.length !== reqSegs.length) continue;

      const params = {};
      let matched = true;
      for (let i = 0; i < patSegs.length; i++) {
        if (patSegs[i].startsWith(':')) {
          params[patSegs[i].slice(1)] = decodeURIComponent(reqSegs[i]);
        } else if (patSegs[i] !== reqSegs[i]) {
          matched = false;
          break;
        }
      }
      if (matched) return { config, params };
    }

    return null;
  }

  handleLinkClick(e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
      return;
    }

    const link = e.target && e.target.closest ? e.target.closest('[data-route]') : null;
    if (!link) return;
    if (link.target === '_blank' || link.hasAttribute('download')) return;

    const rawTarget = link.getAttribute('data-route') || link.getAttribute('href');
    if (!rawTarget) return;

    if (/^(?:https?:\/\/|mailto:|tel:|javascript:)/i.test(rawTarget)) {
      if (/^https?:\/\//i.test(rawTarget)) {
        try {
          const parsed = new URL(rawTarget);
          if (parsed.origin !== window.location.origin) return;
        } catch (_) {
          return;
        }
      } else {
        return;
      }
    }

    e.preventDefault();

    const scrollAttr = (link.getAttribute('data-scroll') || '').replace(/^#/, '');
    const hashPart = rawTarget.includes('#') ? rawTarget.split('#')[1] : '';
    const scrollTarget = scrollAttr || hashPart || null;

    this._pendingScrollId = scrollTarget;
    this.navigate(rawTarget, true);
  }

  handlePopState() {
    this._pendingScrollId = null;
    const route = this.stripBasePath(window.location.pathname);
    this.navigate(route, false);
  }

  _handleAuthChanged(e) {
    const loggedIn = e?.detail?.user ? true : this.isAuthenticated();
    if (!loggedIn && this.currentRouteConfig && this.currentRouteConfig.requiresAuth) {
      this._pendingScrollId = null;
      this.navigate(this.authFallbackRoute, true);
    }
  }

  async navigate(targetPath, pushState = true) {
    let cleanRoute = this.normalizeRoutePath(targetPath);
    let matched = this.matchRoute(cleanRoute);

    // Enforce authentication route guard
    if (matched && matched.config.requiresAuth && !this.isAuthenticated()) {
      cleanRoute = this.authFallbackRoute;
      matched = this.matchRoute(cleanRoute);
      this._pendingScrollId = null;

      const fallbackFull = this.buildFullPath(cleanRoute);
      if (window.history) {
        if (pushState && typeof window.history.pushState === 'function' && window.location.pathname !== fallbackFull) {
          window.history.pushState({ route: cleanRoute }, '', fallbackFull);
        } else if (typeof window.history.replaceState === 'function' && window.location.pathname !== fallbackFull) {
          window.history.replaceState({ route: cleanRoute }, '', fallbackFull);
        }
      }
      return this.loadRoute(cleanRoute, matched);
    }

    const fullPath = this.buildFullPath(cleanRoute);
    if (pushState && window.history && typeof window.history.pushState === 'function') {
      const currentFullPath = `${window.location.pathname}`;
      if (currentFullPath !== fullPath) {
        window.history.pushState({ route: cleanRoute }, '', fullPath);
      }
    }

    // Same-route scroll anchor jump without reloading the entire view
    if (cleanRoute === this.currentRoute && this.currentView && this._pendingScrollId) {
      this._performScrollTarget();
      return true;
    }

    return this.loadRoute(cleanRoute, matched);
  }

  async loadRoute(route, preMatched = undefined) {
    const token = ++this._navToken;
    if (typeof window !== 'undefined' && window.herLoader && this.currentRoute !== null) {
      window.herLoader.start();
    }

    try {
      if (this._fetchController) {
        this._fetchController.abort();
      }
      this._fetchController = typeof AbortController !== 'undefined' ? new AbortController() : null;

      await this._destroyCurrentView();
      if (token !== this._navToken) return false;

      const matched = preMatched !== undefined ? preMatched : this.matchRoute(route);
      const isNotFound = !matched;
      const routeConfig = matched ? matched.config : this.notFoundView;
      const routeParams = matched ? matched.params : {};
      const viewDir = routeConfig.view;

      const templateUrl = `${this.basePath}views/${viewDir}/template.html`;
      let templateHtml = '';

      try {
        const fetchOpts = this._fetchController ? { signal: this._fetchController.signal } : {};
        const res = await fetch(templateUrl, fetchOpts);
        if (token !== this._navToken) return false;
        if (!res.ok) {
          if (isNotFound) {
            this.currentRoute = route;
            this.currentRouteConfig = routeConfig;
            this._renderFallback404(route);
            this._syncShellMetadata(route, routeConfig);
            return false;
          }
          throw new Error(`HTTP ${res.status} loading template "${templateUrl}"`);
        }
        templateHtml = await res.text();
      } catch (err) {
        if (err && err.name === 'AbortError') return false;
        if (isNotFound) {
          this.currentRoute = route;
          this.currentRouteConfig = routeConfig;
          this._renderFallback404(route);
          this._syncShellMetadata(route, routeConfig);
          return false;
        }
        throw err;
      }

      if (token !== this._navToken) return false;

      if (this.container) {
        this.container.innerHTML = templateHtml;
        this.hydrateLinks(this.container);
      }
      this.hydrateLinks(document);

      const scriptUrl = (typeof window !== 'undefined' && window.location && /^https?:$/i.test(window.location.protocol))
        ? new URL(`${this.basePath}views/${viewDir}/script.js`, window.location.origin).href
        : new URL(`../views/${viewDir}/script.js`, import.meta.url).href;

      const viewModule = await import(scriptUrl);
      if (token !== this._navToken) return false;

      const ViewClass = viewModule && viewModule.default;
      if (typeof ViewClass !== 'function') {
        throw new TypeError(`View "${viewDir}/script.js" must export a default class.`);
      }

      const viewInstance = new ViewClass({
        basePath: this.basePath,
        container: this.container,
        route,
        params: routeParams,
        routeConfig,
        router: this
      });

      this.currentView = viewInstance;
      this.currentRoute = route;
      this.currentRouteConfig = routeConfig;

      if (typeof viewInstance.init === 'function') {
        await viewInstance.init();
      }

      if (token !== this._navToken) return false;

      this._syncShellMetadata(route, routeConfig, routeParams);
      this._performScrollTarget();

      return !isNotFound;
    } finally {
      if (token === this._navToken && typeof window !== 'undefined' && window.herLoader) {
        window.herLoader.done();
      }
    }
  }

  _performScrollTarget() {
    const targetId = this._pendingScrollId;
    this._pendingScrollId = null;

    if (targetId && typeof document !== 'undefined') {
      const targetEl = document.getElementById(targetId);
      if (targetEl && typeof targetEl.scrollIntoView === 'function') {
        setTimeout(() => targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' }), 40);
        return;
      }
    }
    window.scrollTo?.(0, 0);
  }

  async _destroyCurrentView() {
    if (!this.currentView) return;
    const prev = this.currentView;
    this.currentView = null;
    if (typeof prev.destroy === 'function') {
      await prev.destroy();
    }
  }

  hydrateLinks(root = document) {
    if (!root || typeof root.querySelectorAll !== 'function') return;
    root.querySelectorAll('a[data-route]').forEach(anchor => {
      const raw = anchor.getAttribute('data-route') || anchor.getAttribute('href');
      if (!raw) return;
      const clean = this.normalizeRoutePath(raw);
      anchor.setAttribute('href', this.buildFullPath(clean));
    });
  }

  _syncShellMetadata(route, routeConfig, routeParams = {}) {
    if (typeof document !== 'undefined') {
      if (routeConfig && routeConfig.title) {
        document.title = routeConfig.title;
      }
      const navbar = document.querySelector('her-navbar');
      if (navbar && routeConfig && routeConfig.navKey !== undefined) {
        navbar.setAttribute('active-page', routeConfig.navKey);
        if (routeConfig.navKey === 'home') {
          navbar.setAttribute('transparent', '');
        } else {
          navbar.removeAttribute('transparent');
        }
      }
    }

    if (typeof window.dispatchEvent === 'function' && typeof window.CustomEvent === 'function') {
      window.dispatchEvent(
        new window.CustomEvent('herclub:route-changed', {
          detail: { route, params: routeParams, config: routeConfig, basePath: this.basePath }
        })
      );
    }
  }

  _recoverRedirect() {
    try {
      if (!window.sessionStorage) return null;
      const saved = window.sessionStorage.getItem('redirect');
      if (!saved) return null;
      window.sessionStorage.removeItem('redirect');

      const hashPart = saved.includes('#') ? saved.split('#')[1] : '';
      const route = this.normalizeRoutePath(saved);
      const matched = this.matchRoute(route);

      if (matched && matched.config.requiresAuth && !this.isAuthenticated()) {
        const homeFull = this.buildFullPath(this.authFallbackRoute);
        window.history?.replaceState?.({ route: this.authFallbackRoute }, '', homeFull);
        return { route: this.authFallbackRoute, hash: '' };
      }

      const fullPath = this.buildFullPath(route);
      if (window.history && typeof window.history.replaceState === 'function') {
        window.history.replaceState({ route }, '', fullPath);
      }
      return { route, hash: hashPart };
    } catch (_) {
      return null;
    }
  }

  _renderFallback404(route) {
    if (!this.container) return;
    const safeRoute = String(route || '/')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    this.container.innerHTML = `
      <section class="container py-5" aria-label="Page Not Found">
        <div style="border:2px solid var(--line,#1b1b1b);background:var(--surface,#fff);padding:2rem;">
          <h1 style="font-family:var(--mono,monospace);font-size:1.5rem;margin:0 0 0.5rem;">404 &middot; Route Not Found</h1>
          <p style="font-family:var(--mono,monospace);margin:0 0 1.25rem;">No view is registered for <code>${safeRoute}</code>.</p>
          <a href="${this.buildFullPath('/')}" data-route="/" class="btn nav-cta">Back to Home</a>
        </div>
      </section>
    `;
    this.hydrateLinks(this.container);
  }
}
