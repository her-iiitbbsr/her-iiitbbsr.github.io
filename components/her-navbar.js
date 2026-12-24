/* ==========================================================================
   HER Club · Light-DOM Fixed <her-navbar> Web Component (components/her-navbar.js)
   Renders directly in Light DOM (no Shadow DOM) so style.css & Bootstrap apply.
   Supports clean SPA routing ([data-route]) with runtime basePath resolution
   across root and GitHub Pages subpath deployments.
   ========================================================================== */
(function (global) {
  'use strict';

  function detectBasePath() {
    if (global.herApp && global.herApp.basePath) {
      return global.herApp.basePath;
    }
    if (typeof document !== 'undefined') {
      const scriptEl = document.currentScript ||
        document.querySelector('script[src*="components/her-navbar.js"]');
      if (scriptEl && scriptEl.src) {
        try {
          const path = new URL('..', scriptEl.src).pathname;
          return path.endsWith('/') ? path : `${path}/`;
        } catch (_) {}
      }
    }
    return '/';
  }

  const DEFAULT_BASE_PATH = detectBasePath();

  const CHANNEL_ITEMS = [
    { label: 'Higher Studies', icon: 'bi-mortarboard', route: '/higher-studies' },
    { label: 'Entrepreneurship', icon: 'bi-rocket-takeoff', route: '/entrepreneurship' },
    { label: 'Research & Dev', icon: 'bi-journal-code', route: '/research-and-dev' }
  ];

  const DOMAIN_ITEMS = [
    { label: 'Quantum Technology', icon: 'bi-cpu', route: '/quantum' },
    { label: 'AI & Computer Vision', icon: 'bi-eye', route: '/ai-vision' },
    { label: 'Geoscience & Remote Sensing', icon: 'bi-globe-americas', route: '/remote-sensing' },
    { label: 'Hardware Security', icon: 'bi-shield-lock', route: '/hardware-security' },
    { label: 'Nanoelectronics & VLSI', icon: 'bi-motherboard', route: '/nanoelectronics-vlsi' },
    { label: 'Spintronics', icon: 'bi-magnet', route: '/spintronics' },
    { label: 'Robotics & Drones', icon: 'bi-robot', route: '/robotics' }
  ];

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getInitials(name) {
    return String(name || 'HC')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map(p => (p[0] || '').toUpperCase())
      .join('') || 'HC';
  }

  function getStoredUser() {
    if (global.HerAuth && typeof global.HerAuth.getUser === 'function') {
      return global.HerAuth.getUser();
    }
    try {
      const raw = global.localStorage &&
        (global.localStorage.getItem('herclub_user') || global.localStorage.getItem('her-auth-user'));
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function performLogout() {
    if (global.HerAuth && typeof global.HerAuth.logout === 'function') {
      global.HerAuth.logout();
      return;
    }
    try {
      global.localStorage && global.localStorage.removeItem('herclub_user');
      global.localStorage && global.localStorage.removeItem('her-auth-user');
    } catch (_) {}
    if (typeof global.dispatchEvent === 'function' && typeof global.CustomEvent === 'function') {
      global.dispatchEvent(new global.CustomEvent('herclub:auth-changed', { detail: { user: null } }));
      global.dispatchEvent(new global.CustomEvent('her-auth-change', { detail: { user: null } }));
    }
  }

  function getSavedTheme() {
    try {
      return (global.localStorage && global.localStorage.getItem('her-theme')) ||
        (global.matchMedia && global.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    } catch (_) {
      return 'light';
    }
  }

  function applyTheme(theme, emitEvent = false) {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', theme);
      if (document.body && document.body.hasAttribute('data-theme')) {
        document.body.setAttribute('data-theme', theme);
      }
      document.querySelectorAll('[data-her-theme-icon]').forEach(icon => {
        icon.className = theme === 'dark' ? 'bi bi-sun-fill' : 'bi bi-moon-stars-fill';
      });
      document.querySelectorAll('[data-her-theme-toggle]').forEach(btn => {
        btn.setAttribute('aria-label', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
      });
    }
    if (emitEvent && typeof global.dispatchEvent === 'function' && typeof global.CustomEvent === 'function') {
      global.dispatchEvent(new global.CustomEvent('her-theme-change', { detail: { theme } }));
    }
  }

  function ensureGlobalScrollProgress() {
    if (typeof document === 'undefined' || !document.body) return;
    if (!document.getElementById('progress') && !document.querySelector('.scroll-progress-track')) {
      const track = document.createElement('div');
      track.className = 'scroll-progress-track';
      track.setAttribute('aria-hidden', 'true');
      track.innerHTML = '<div class="scroll-progress" id="progress"></div>';
      document.body.insertAdjacentElement('afterbegin', track);
    }
  }

  function updateScrollProgress() {
    if (typeof document === 'undefined') return;
    const doc = document.documentElement;
    const y = global.scrollY || doc.scrollTop || 0;
    const denom = Math.max(1, doc.scrollHeight - doc.clientHeight);
    const pct = Math.max(0, Math.min(100, (y / denom) * 100));
    doc.style.setProperty('--scroll-pct', `${pct.toFixed(2)}%`);

    document.querySelectorAll('.site-nav.her-navbar-shell.is-transparent').forEach(navEl => {
      navEl.classList.toggle('is-scrolled', y > 24);
    });
  }

  class HerNavbar extends HTMLElement {
    static get observedAttributes() {
      return ['active-page', 'active', 'base-path', 'transparent', 'no-theme-toggle'];
    }

    constructor() {
      super();
      this._navHidden = false;
      this._lastScrollY = 0;
      this._scrollStopTimer = null;

      this._onAuthChange = () => this.render();
      this._onThemeChange = (e) => {
        if (e && e.detail && e.detail.theme) applyTheme(e.detail.theme, false);
      };
      this._onStorage = (e) => {
        if (!e || e.key === 'herclub_user' || e.key === 'her-auth-user' || e.key === 'her-theme') {
          if (e && e.key === 'her-theme') applyTheme(getSavedTheme(), false);
          this.render();
        }
      };
      this._onScroll = () => this._handleScroll();
      this._onScrollEnd = () => this._handleScrollStop();
      this._onResize = () => this._handleResize();
      this._onDocPointerDown = (e) => {
        const userMenu = this.querySelector('.her-user-menu');
        if (userMenu && !userMenu.contains(e.target)) {
          userMenu.classList.remove('is-open');
          userMenu.querySelector('.her-profile-trigger')?.setAttribute('aria-expanded', 'false');
        }
      };
    }

    connectedCallback() {
      ensureGlobalScrollProgress();
      this._syncBodyOffset();
      this.render();
      this._lastScrollY = global.scrollY || 0;

      global.addEventListener('herclub:auth-changed', this._onAuthChange);
      global.addEventListener('her-auth-change', this._onAuthChange);
      global.addEventListener('her-theme-change', this._onThemeChange);
      global.addEventListener('storage', this._onStorage);
      global.addEventListener('scroll', this._onScroll, { passive: true });
      global.addEventListener('scrollend', this._onScrollEnd, { passive: true });
      global.addEventListener('resize', this._onResize, { passive: true });
      document.addEventListener('pointerdown', this._onDocPointerDown);

      applyTheme(getSavedTheme(), false);
      updateScrollProgress();
    }

    disconnectedCallback() {
      global.removeEventListener('herclub:auth-changed', this._onAuthChange);
      global.removeEventListener('her-auth-change', this._onAuthChange);
      global.removeEventListener('her-theme-change', this._onThemeChange);
      global.removeEventListener('storage', this._onStorage);
      global.removeEventListener('scroll', this._onScroll);
      global.removeEventListener('scrollend', this._onScrollEnd);
      global.removeEventListener('resize', this._onResize);
      document.removeEventListener('pointerdown', this._onDocPointerDown);
      if (this._scrollStopTimer) {
        clearTimeout(this._scrollStopTimer);
        this._scrollStopTimer = null;
      }
      if (typeof document !== 'undefined' && document.body) {
        document.body.classList.remove('has-fixed-navbar', 'has-nav-hidden');
      }
    }

    attributeChangedCallback() {
      if (this.isConnected) {
        this._syncBodyOffset();
        this.render();
      }
    }

    _syncBodyOffset() {
      if (typeof document === 'undefined' || !document.body) return;
      const isHeroOverlay = this.hasAttribute('transparent') || Boolean(document.querySelector('.announcement-bar'));
      document.body.classList.toggle('has-fixed-navbar', !isHeroOverlay);
    }

    _isMobileViewport() {
      return (global.innerWidth || 1024) <= 991;
    }

    _hasOpenMenu() {
      const collapse = this.querySelector('#herNavMenu');
      const dropdownOpen = this.querySelector('.her-nav-item.is-open');
      return Boolean((collapse && collapse.classList.contains('is-open')) || dropdownOpen);
    }

    _setNavHidden(hidden) {
      const next = Boolean(hidden) && this._isMobileViewport() && !this._hasOpenMenu();
      if (this._navHidden === next) return;
      this._navHidden = next;
      this.classList.toggle('is-nav-hidden', next);
      if (typeof document !== 'undefined' && document.body) {
        document.body.classList.toggle('has-nav-hidden', next);
      }
    }

    _handleScrollStop() {
      if (this._scrollStopTimer) {
        clearTimeout(this._scrollStopTimer);
        this._scrollStopTimer = null;
      }
      this._setNavHidden(false);
    }

    _handleResize() {
      updateScrollProgress();
      if (!this._isMobileViewport()) {
        if (this._scrollStopTimer) {
          clearTimeout(this._scrollStopTimer);
          this._scrollStopTimer = null;
        }
        this._setNavHidden(false);
      }
    }

    _handleScroll() {
      updateScrollProgress();
      const y = global.scrollY || (typeof document !== 'undefined' && document.documentElement.scrollTop) || 0;

      if (!this._isMobileViewport()) {
        this._setNavHidden(false);
        this._lastScrollY = y;
        return;
      }

      if (this._hasOpenMenu() || y <= 72) {
        if (this._scrollStopTimer) {
          clearTimeout(this._scrollStopTimer);
          this._scrollStopTimer = null;
        }
        this._setNavHidden(false);
        this._lastScrollY = y;
        return;
      }

      const delta = y - this._lastScrollY;
      this._lastScrollY = y;

      if (delta < -4) {
        if (this._scrollStopTimer) {
          clearTimeout(this._scrollStopTimer);
          this._scrollStopTimer = null;
        }
        this._setNavHidden(false);
      } else if (delta > 4) {
        this._setNavHidden(true);
      }

      if (this._scrollStopTimer) clearTimeout(this._scrollStopTimer);
      this._scrollStopTimer = setTimeout(() => {
        this._scrollStopTimer = null;
        this._setNavHidden(false);
      }, 280);
    }

    _getBasePath() {
      const attr = this.getAttribute('base-path');
      if (attr !== null && attr.trim() !== '') {
        const raw = attr.trim();
        if (raw.startsWith('/')) return raw.endsWith('/') ? raw : `${raw}/`;
      }
      if (global.herApp && global.herApp.basePath) {
        return global.herApp.basePath;
      }
      return DEFAULT_BASE_PATH;
    }

    _resolveAsset(assetPath) {
      const base = this._getBasePath();
      const clean = String(assetPath || '').replace(/^\/+/, '');
      return `${base}${clean}`;
    }

    _routeHref(route) {
      const base = this._getBasePath();
      const clean = String(route || '/').trim();
      if (clean === '/') return base;
      return `${base}${clean.replace(/^\/+/, '')}`;
    }

    _getLinks(isLoggedIn, isHomePage) {
      const channelDropdown = CHANNEL_ITEMS.map(c => ({
        label: c.label,
        icon: c.icon,
        route: c.route,
        href: this._routeHref(c.route)
      }));

      const domainDropdown = DOMAIN_ITEMS.map(d => ({
        label: d.label,
        icon: d.icon,
        route: d.route,
        href: this._routeHref(d.route)
      }));

      const homeSectionItem = (key, label, sectionId) => ({
        key,
        label,
        route: '/',
        href: this._routeHref('/'),
        scrollTarget: sectionId
      });

      if (isLoggedIn) {
        return [
          homeSectionItem('home', 'Home', isHomePage ? 'top' : ''),
          { key: 'about', label: 'About', route: '/about', href: this._routeHref('/about') },
          {
            key: 'channels',
            label: 'Channels',
            route: '',
            href: '#',
            noNavigate: true,
            dropdown: channelDropdown
          },
          {
            key: 'domains',
            label: 'Domains',
            route: '',
            href: '#',
            noNavigate: true,
            dropdown: domainDropdown
          },
          { key: 'resources', label: 'Resources', route: '/resources', href: this._routeHref('/resources') }
        ];
      }

      return [
        homeSectionItem('home', 'Home', 'top'),
        { key: 'about', label: 'About', route: '/about', href: this._routeHref('/about') },
        {
          key: 'channels',
          label: 'Channels',
          route: '',
          href: '#',
          noNavigate: true,
          dropdown: channelDropdown
        },
        {
          key: 'domains',
          label: 'Domains',
          route: '',
          href: '#',
          noNavigate: true,
          dropdown: domainDropdown
        },
        homeSectionItem('partners', 'Partners', 'partners'),
        homeSectionItem('perks', 'Perks', 'perks'),
        homeSectionItem('people', 'People', 'people')
      ];
    }

    render() {
      const active = (this.getAttribute('active-page') || this.getAttribute('active') || '').trim().toLowerCase();
      const isTransparent = this.hasAttribute('transparent');
      const hideThemeToggle = this.hasAttribute('no-theme-toggle');
      const isHomePage = active === 'home' || this.getAttribute('mode') === 'home';
      const user = getStoredUser();
      const isLoggedIn = Boolean(user);
      const links = this._getLinks(isLoggedIn, isHomePage);
      const isDark = getSavedTheme() === 'dark';

      const transpClass = isTransparent ? ' is-transparent' : '';

      const navLinksHtml = links.map(item => {
        const hasDropdown = Array.isArray(item.dropdown) && item.dropdown.length > 0;
        const dropdownHtml = hasDropdown
          ? `<ul class="her-nav-dropdown">
              ${item.dropdown.map(sub => `
                <li>
                  <a class="her-dropdown-link" href="${escapeHtml(sub.href)}" data-route="${escapeHtml(sub.route)}">
                    <i class="bi ${escapeHtml(sub.icon)}" aria-hidden="true"></i>
                    <span>${escapeHtml(sub.label)}</span>
                  </a>
                </li>
              `).join('')}
            </ul>`
          : '';

        const scrollAttr = item.scrollTarget ? ` data-scroll="${escapeHtml(item.scrollTarget)}"` : '';
        const routeAttr = item.noNavigate ? '' : ` data-route="${escapeHtml(item.route)}"`;
        return `
          <li class="nav-item her-nav-item${hasDropdown ? ' has-dropdown' : ''}">
            <a class="nav-link${active === item.key ? ' active' : ''}" href="${escapeHtml(item.href)}"${routeAttr}${scrollAttr}${hasDropdown ? ' aria-haspopup="true" aria-expanded="false"' : ''}>
              <span>${escapeHtml(item.label)}</span>
              ${hasDropdown ? '<i class="bi bi-chevron-down her-nav-caret" aria-hidden="true"></i>' : ''}
            </a>
            ${dropdownHtml}
          </li>
        `;
      }).join('');

      const themeButtonHtml = hideThemeToggle
        ? ''
        : `
          <button type="button" class="theme-toggle-btn her-theme-btn" data-her-theme-toggle="true"
            aria-label="${isDark ? 'Switch to light mode' : 'Switch to dark mode'}"
            title="Toggle light/dark theme">
            <i class="bi ${isDark ? 'bi-sun-fill' : 'bi-moon-stars-fill'}" data-her-theme-icon="true" aria-hidden="true"></i>
          </button>
        `;

      const displayName = user ? (user.name ? user.name.split(' ')[0] : user.student_id || 'Profile') : '';
      const initials = user ? getInitials(user.name || user.student_id) : '';
      const editorHref = this._routeHref('/blog-editor');
      const searchHref = this._routeHref('/search');
      const matchmakingHref = this._routeHref('/matchmaking');
      const profileHref = this._routeHref('/profile');
      const loginHref = this._routeHref('/login');

      const searchButtonHtml = `
        <a href="${escapeHtml(searchHref)}"
           data-route="/search"
           class="her-icon-action-btn has-label${active === 'search' ? ' active' : ''}"
           aria-label="Search Blogs"
           title="Search Blogs">
          <i class="bi bi-search" aria-hidden="true"></i>
          <span>Blogs</span>
        </a>
      `;

      const desktopMatchmakingHtml = isLoggedIn
        ? `
          <a href="${escapeHtml(matchmakingHref)}"
             data-route="/matchmaking"
             class="her-nav-link-featured her-desktop-auth${active === 'matchmaking' ? ' active' : ''}"
             title="R&amp;D Internship Matchmaking">
            <i class="bi bi-intersect" aria-hidden="true"></i>
            <span>Matchmaking</span>
          </a>
        `
        : '';

      const desktopWriteBlogHtml = isLoggedIn
        ? `
          <a href="${escapeHtml(editorHref)}"
             data-route="/blog-editor"
             class="her-icon-action-btn has-label her-desktop-auth${active === 'editor' ? ' active' : ''}"
             aria-label="Write Blog"
             title="Write Blog">
            <i class="bi bi-pencil-square" aria-hidden="true"></i>
            <span>Write Blog</span>
          </a>
        `
        : '';

      // Desktop: Profile button with Dropdown (View Profile + Logout)
      const desktopAuthHtml = isLoggedIn
        ? `
          <div class="her-nav-item has-dropdown her-user-menu her-desktop-auth">
            <button type="button"
               class="her-user-pill her-profile-trigger${active === 'profile' ? ' active' : ''}"
               aria-haspopup="true"
               aria-expanded="false"
               title="Account menu (${escapeHtml(user.student_id || '')})">
              <span class="her-user-avatar" aria-hidden="true">${escapeHtml(initials)}</span>
              <span>${escapeHtml(displayName)}</span>
              <i class="bi bi-chevron-down her-nav-caret" aria-hidden="true"></i>
            </button>
            <ul class="her-nav-dropdown her-user-dropdown">
              <li>
                <a class="her-dropdown-link" href="${escapeHtml(profileHref)}" data-route="/profile">
                  <i class="bi bi-person-badge" aria-hidden="true"></i>
                  <span>Student Profile</span>
                </a>
              </li>
              <li>
                <button type="button" class="her-dropdown-link her-dropdown-logout" data-her-logout="true">
                  <i class="bi bi-box-arrow-right" aria-hidden="true"></i>
                  <span>Logout</span>
                </button>
              </li>
            </ul>
          </div>
        `
        : `
          <a href="${escapeHtml(loginHref)}" data-route="/login" class="btn nav-cta her-desktop-auth">
            <span>Sign In / Join</span>
          </a>
        `;

      // Mobile: keep inline Create Blog icon + Profile pill + explicit Logout button inside drawer
      const mobileAuthHtml = isLoggedIn
        ? `
          <div class="her-mobile-auth">
            <a href="${escapeHtml(matchmakingHref)}"
               data-route="/matchmaking"
               class="her-nav-link-featured${active === 'matchmaking' ? ' active' : ''}">
              <i class="bi bi-intersect" aria-hidden="true"></i>
              <span>Matchmaking</span>
            </a>
            <a href="${escapeHtml(editorHref)}"
               data-route="/blog-editor"
               class="her-icon-action-btn has-label${active === 'editor' ? ' active' : ''}"
               aria-label="Write Blog"
               title="Write Blog">
              <i class="bi bi-pencil-square" aria-hidden="true"></i>
              <span>Write Blog</span>
            </a>
            <a href="${escapeHtml(profileHref)}" data-route="/profile" class="her-user-pill">
              <span class="her-user-avatar" aria-hidden="true">${escapeHtml(initials)}</span>
              <span>${escapeHtml(user.name || 'Profile')} (${escapeHtml(user.student_id || '')})</span>
            </a>
            <button type="button" class="her-logout-btn" data-her-logout="true">
              <i class="bi bi-box-arrow-right" aria-hidden="true"></i>
              <span>Logout</span>
            </button>
          </div>
        `
        : `
          <div class="her-mobile-auth">
            <a href="${escapeHtml(loginHref)}" data-route="/login" class="btn nav-cta">
              <span>Sign In / Join</span>
            </a>
          </div>
        `;

      this.innerHTML = `
        <nav class="navbar navbar-expand-lg site-nav her-navbar-shell${transpClass}" id="nav" aria-label="Primary navigation">
          <div class="container-fluid px-2 px-sm-3 px-lg-4 her-navbar-inner">
            <a class="navbar-brand brand" href="${escapeHtml(this._routeHref('/'))}" data-route="/" data-scroll="top" aria-label="HER Club home">
              <img src="${escapeHtml(this._resolveAsset('assets/images/iiitbbsr_logo.png'))}" alt="IIIT Bhubaneswar" class="nav-iiit-logo">
              <span class="nav-logo-sep" aria-hidden="true"></span>
              <span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i></span>
              <span>HER</span>
              <span class="brand-sub">club</span>
            </a>

            <div class="her-nav-collapse" id="herNavMenu">
              <ul class="her-nav-list">
                ${navLinksHtml}
              </ul>
              ${mobileAuthHtml}
            </div>

            <div class="her-nav-actions">
              ${desktopMatchmakingHtml}
              ${searchButtonHtml}
              ${desktopWriteBlogHtml}
              ${themeButtonHtml}
              ${desktopAuthHtml}
              <button class="her-nav-toggler" type="button" aria-controls="herNavMenu" aria-expanded="false" aria-label="Toggle navigation">
                <i class="bi bi-list" aria-hidden="true"></i>
              </button>
            </div>
          </div>
        </nav>
      `;

      this._bindEvents();
      updateScrollProgress();
    }

    _bindEvents() {
      const toggler = this.querySelector('.her-nav-toggler');
      const collapse = this.querySelector('#herNavMenu');
      const syncMenuState = (open) => {
        if (!collapse) return;
        collapse.classList.toggle('is-open', open);
        if (toggler) {
          toggler.setAttribute('aria-expanded', String(open));
          toggler.setAttribute('aria-label', open ? 'Close navigation' : 'Toggle navigation');
          const icon = toggler.querySelector('i');
          if (icon) {
            icon.className = open ? 'bi bi-x-lg' : 'bi bi-list';
          }
        }
        if (open) this._setNavHidden(false);
      };

      if (toggler && collapse) {
        toggler.addEventListener('click', (e) => {
          e.stopPropagation();
          syncMenuState(!collapse.classList.contains('is-open'));
        });
      }

      if (!this._outsideClickBound) {
        this._outsideClickBound = true;
        document.addEventListener('click', (e) => {
          const menu = this.querySelector('#herNavMenu');
          const btn = this.querySelector('.her-nav-toggler');
          if (!menu || !menu.classList.contains('is-open')) return;
          if (!menu.contains(e.target) && (!btn || !btn.contains(e.target))) {
            menu.classList.remove('is-open');
            if (btn) {
              btn.setAttribute('aria-expanded', 'false');
              btn.setAttribute('aria-label', 'Toggle navigation');
              const icon = btn.querySelector('i');
              if (icon) icon.className = 'bi bi-list';
            }
            this.querySelectorAll('.her-nav-item.is-open').forEach(li => li.classList.remove('is-open'));
          }
        });
      }

      const themeBtn = this.querySelector('[data-her-theme-toggle]');
      if (themeBtn) {
        themeBtn.addEventListener('click', () => {
          const cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
          const next = cur === 'dark' ? 'light' : 'dark';
          try { global.localStorage && global.localStorage.setItem('her-theme', next); } catch (_) {}
          applyTheme(next, true);
        });
      }

      this.querySelectorAll('[data-her-logout="true"]').forEach(btn => {
        btn.addEventListener('click', () => {
          const userMenu = this.querySelector('.her-user-menu');
          userMenu?.classList.remove('is-open');
          syncMenuState(false);
          performLogout();
        });
      });

      const userMenu = this.querySelector('.her-user-menu');
      const userTrigger = this.querySelector('.her-profile-trigger');
      if (userMenu && userTrigger) {
        userTrigger.addEventListener('click', (e) => {
          e.stopPropagation();
          const open = userMenu.classList.toggle('is-open');
          userTrigger.setAttribute('aria-expanded', String(open));
        });
      }

      this.querySelectorAll('.her-nav-list > .her-nav-item.has-dropdown > .nav-link').forEach(link => {
        link.addEventListener('click', (e) => {
          e.preventDefault();
          if (global.innerWidth <= 991) {
            const li = link.parentElement;
            if (li) {
              const willOpen = !li.classList.contains('is-open');
              this.querySelectorAll('.her-nav-item.is-open').forEach(other => {
                if (other !== li) other.classList.remove('is-open');
              });
              li.classList.toggle('is-open', willOpen);
              link.setAttribute('aria-expanded', String(willOpen));
            }
          }
        });
      });

      this.querySelectorAll('.her-dropdown-link, .her-nav-item:not(.has-dropdown) > .nav-link, .her-user-pill[data-route], .her-mobile-auth a[data-route]').forEach(link => {
        link.addEventListener('click', () => {
          syncMenuState(false);
          this.querySelectorAll('.her-nav-item.is-open').forEach(li => li.classList.remove('is-open'));
        });
      });
    }
  }

  if (typeof customElements !== 'undefined' && !customElements.get('her-navbar')) {
    customElements.define('her-navbar', HerNavbar);
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = HerNavbar;
  } else {
    global.HerNavbar = HerNavbar;
  }
})(typeof window !== 'undefined' ? window : globalThis);
