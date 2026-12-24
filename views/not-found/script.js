/* ==========================================================================
   HER Club · 404 Not Found View (views/not-found/script.js)
   Renders error404.html layout inside <main id="app"> beneath <her-navbar>.
   ========================================================================== */
import { mountViewStyles } from '../../lib/view-styles.js';

export default class NotFoundView {
  constructor({ basePath = '/', container = null, route = '/', router = null } = {}) {
    this.basePath = String(basePath || '/').endsWith('/') ? String(basePath || '/') : `${basePath}/`;
    this.container = container || document.getElementById('app');
    this.route = route;
    this.router = router;
    this._abortController = null;
    this._unmountStyles = null;
    this._destroyed = false;
  }

  async init() {
    this._destroyed = false;
    this._abortController = new AbortController();
    const { signal } = this._abortController;

    this._unmountStyles = await mountViewStyles(this.basePath, 'styles/error404.css', 'error404');
    if (this._destroyed) return;

    document.title = '404 · Page Not Found — HER Club · IIIT Bhubaneswar';

    const pathEl = this.container?.querySelector('#missing-path');
    if (pathEl) {
      pathEl.textContent = (this.route || window.location.pathname || '/unknown');
    }

    const backBtn = this.container?.querySelector('#btn-back');
    backBtn?.addEventListener('click', () => {
      if (window.history.length > 1) {
        window.history.back();
      } else if (this.router) {
        this.router.navigate('/', true);
      } else {
        window.location.href = `${this.basePath}`;
      }
    }, { signal });

    document.addEventListener('pointermove', e => {
      const x = (e.clientX / window.innerWidth) * 100;
      const y = (e.clientY / window.innerHeight) * 100;
      document.documentElement.style.setProperty('--mx', `${x.toFixed(1)}%`);
      document.documentElement.style.setProperty('--my', `${y.toFixed(1)}%`);
    }, { signal });

    this.router?.hydrateLinks(this.container);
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
