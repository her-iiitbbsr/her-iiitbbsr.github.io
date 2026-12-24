/* ==========================================================================
   HER Club · About Us View (views/about/script.js)
   ========================================================================== */
import { mountViewStyles } from '../../lib/view-styles.js';

export default class AboutView {
  constructor({ basePath = '/', container = null, route = '/about', router = null } = {}) {
    this.basePath = String(basePath || '/').endsWith('/') ? String(basePath || '/') : `${basePath}/`;
    this.container = container || document.getElementById('app');
    this.route = route;
    this.router = router;
    this._unmountStyles = null;
    this._destroyed = false;
  }

  async init() {
    this._destroyed = false;
    this._unmountStyles = await mountViewStyles(this.basePath, 'styles/about.css', 'about');
    if (this._destroyed) return;
    this.router?.hydrateLinks(this.container);
  }

  destroy() {
    this._destroyed = true;
    if (typeof this._unmountStyles === 'function') {
      this._unmountStyles();
      this._unmountStyles = null;
    }
  }
}
