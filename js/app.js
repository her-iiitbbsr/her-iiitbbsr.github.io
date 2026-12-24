/* ==========================================================================
   HER Club · SPA Bootstrap Entrypoint (js/app.js)
   Imports the runtime `basePath` and initializes the vanilla History Router
   with clean, query-parameter-free routes mapped 1-to-1 to views/.
   ========================================================================== */
import { basePath } from './base-path.js';
import Router from '../components/router.js';

export const ROUTES = {
  '/': {
    view: 'home',
    title: 'HER Club · IIIT Bhubaneswar — Higher Studies, Entrepreneurship, Research',
    navKey: 'home'
  },
  '/about': {
    view: 'about',
    title: 'About Us · HER Club — IIIT Bhubaneswar',
    navKey: 'about'
  },
  '/search': {
    view: 'search',
    title: 'Search Blogs · HER Club',
    navKey: 'search'
  },
  '/login': {
    view: 'login',
    title: 'Member Sign In · HER Club',
    navKey: 'login'
  },
  '/profile': {
    view: 'profile',
    title: 'Student Profile · HER Club',
    navKey: 'profile',
    requiresAuth: true
  },
  '/profile/:studentId': {
    view: 'profile',
    title: 'Student Profile · HER Club',
    navKey: 'profile',
    requiresAuth: false
  },
  '/matchmaking': {
    view: 'matchmaking',
    title: 'R&D Internship Matchmaking · HER Club',
    navKey: 'matchmaking',
    requiresAuth: true
  },
  '/resources': {
    view: 'resources',
    title: 'Resource Folder · HER Club',
    navKey: 'resources',
    requiresAuth: true
  },
  '/blog': {
    view: 'blog',
    title: 'Research Blog · HER Club',
    navKey: 'blogs'
  },
  '/blog/:slug': {
    view: 'blog',
    title: 'Research Blog · HER Club',
    navKey: 'blogs'
  },
  '/blog-editor': {
    view: 'blog-editor',
    title: 'Blog Studio · HER Club',
    navKey: 'editor',
    requiresAuth: true
  },
  '/higher-studies': {
    view: 'higher-studies',
    title: 'Higher Studies · HER Club',
    navKey: 'channels'
  },
  '/entrepreneurship': {
    view: 'entrepreneurship',
    title: 'Entrepreneurship · HER Club',
    navKey: 'channels'
  },
  '/research-and-dev': {
    view: 'research-and-dev',
    title: 'Research & Development · HER Club',
    navKey: 'channels'
  },
  '/quantum': {
    view: 'quantum',
    title: 'Quantum Information & Computation · HER Club',
    navKey: 'domains'
  },
  '/ai-vision': {
    view: 'ai-vision',
    title: 'AI & Computer Vision · HER Club',
    navKey: 'domains'
  },
  '/remote-sensing': {
    view: 'remote-sensing',
    title: 'Geoscience & Remote Sensing · HER Club',
    navKey: 'domains'
  },
  '/hardware-security': {
    view: 'hardware-security',
    title: 'Hardware Security & Cybersecurity · HER Club',
    navKey: 'domains'
  },
  '/nanoelectronics-vlsi': {
    view: 'nanoelectronics-vlsi',
    title: 'Nanoelectronics & VLSI · HER Club',
    navKey: 'domains'
  },
  '/spintronics': {
    view: 'spintronics',
    title: 'Spintronics & Quantum Materials · HER Club',
    navKey: 'domains'
  },
  '/robotics': {
    view: 'robotics',
    title: 'Robotics, Drones & Autonomous Systems · HER Club',
    navKey: 'domains'
  }
};

function bootstrapApp() {
  const container = document.getElementById('app') || document.querySelector('main');
  if (!container) {
    throw new Error('HER Club SPA: mount container (#app or <main>) not found.');
  }

  const router = new Router({
    basePath,
    container,
    routes: ROUTES,
    notFoundView: {
      view: 'not-found',
      title: '404 · Page Not Found · HER Club',
      navKey: ''
    },
    isAuthenticated: () => Boolean(window.HerAuth && window.HerAuth.isLoggedIn()),
    authEventName: 'herclub:auth-changed',
    authFallbackRoute: '/login'
  });

  window.herApp = { basePath, router };

  const navbar = document.querySelector('her-navbar');
  if (navbar) {
    navbar.setAttribute('base-path', basePath);
  }

  router.init();

  // Verify stored session + Ed25519 signing key on startup; auto-logout if invalid
  if (window.HerAuth && typeof window.HerAuth.hasBackendSession === 'function' && window.HerAuth.hasBackendSession()) {
    window.HerAuth.refreshMe().catch(() => {});
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrapApp, { once: true });
} else {
  bootstrapApp();
}
