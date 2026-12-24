/* ==========================================================================
   HER Club · Runtime Base Path Utility (js/base-path.js)
   Implements Daniela Baron's `import.meta.url` pattern so History API
   routing and ES6 dynamic view imports work seamlessly at both root (`/`)
   and subpath deployments (e.g. `https://user.github.io/herclub/`).
   ========================================================================== */

const moduleDir = new URL('.', import.meta.url).pathname;
const normalizedDir = moduleDir.endsWith('/') ? moduleDir : `${moduleDir}/`;

/**
 * Application root path derived at runtime by stripping the `/js/` directory.
 * Always begins and ends with `/`.
 */
export const basePath = normalizedDir.replace(/\/js\/$/, '/');

export default basePath;
