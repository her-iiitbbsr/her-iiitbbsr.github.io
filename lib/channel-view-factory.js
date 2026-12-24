/* ==========================================================================
   HER Club · Shared Channel View Factory (lib/channel-view-factory.js)
   Powers views/higher-studies, views/entrepreneurship, and
   views/research-and-dev with a single class factory and clean teardown.
   ========================================================================== */
import { mountViewStyles } from './view-styles.js';

export function createChannelViewClass({ key, gradientVar, bannerAsset }) {
  return class ChannelView {
    constructor({ basePath = '/', container = null, route = '/', router = null } = {}) {
      this.basePath = String(basePath || '/').endsWith('/') ? String(basePath || '/') : `${basePath}/`;
      this.container = container || document.getElementById('app');
      this.route = route;
      this.router = router;
      this._unmountStyles = null;
      this._destroyed = false;
    }

    async init() {
      this._destroyed = false;
      this._unmountStyles = await mountViewStyles(this.basePath, 'styles/channels.css?v=5', `channel-${key}`);
      if (this._destroyed) return;

      const mainEl = this.container?.querySelector('.channel-page-main');
      if (mainEl && gradientVar) {
        mainEl.style.setProperty('--g-channel', gradientVar);
      }

      const img = this.container?.querySelector('.channel-hero-banner img');
      if (img && bannerAsset) {
        img.src = `${this.basePath}${bannerAsset.replace(/^\/+/, '')}`;
      }

      this.router?.hydrateLinks(this.container);
    }

    destroy() {
      this._destroyed = true;
      if (typeof this._unmountStyles === 'function') {
        this._unmountStyles();
        this._unmountStyles = null;
      }
    }
  };
}
