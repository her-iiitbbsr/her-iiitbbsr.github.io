/* ==========================================================================
   HER Club · View Stylesheet Loader Utility (lib/view-styles.js)
   Dynamically attaches and cleans up view-specific CSS files with basePath
   so view styles load before layout measurement and never leak across views.
   ========================================================================== */

export async function mountViewStyles(basePath, paths = [], scopeKey = 'view') {
  const cleanBase = String(basePath || '/').endsWith('/') ? String(basePath || '/') : `${basePath}/`;
  const list = Array.isArray(paths) ? paths : [paths];
  const created = [];

  await Promise.all(
    list.map(relPath => new Promise(resolve => {
      const cleanRel = String(relPath || '').replace(/^\/+/, '');
      const fullHref = `${cleanBase}${cleanRel}`;
      const selector = `link[data-view-style="${scopeKey}"][data-rel="${cleanRel}"]`;
      const existing = document.querySelector(selector);
      if (existing) {
        created.push(existing);
        resolve();
        return;
      }

      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = fullHref;
      link.setAttribute('data-view-style', scopeKey);
      link.setAttribute('data-rel', cleanRel);
      link.addEventListener('load', resolve, { once: true });
      link.addEventListener('error', resolve, { once: true });
      document.head.appendChild(link);
      created.push(link);
    }))
  );

  return () => {
    created.forEach(el => {
      if (el && el.parentNode) {
        el.parentNode.removeChild(el);
      }
    });
  };
}
