/* ==========================================================================
   HER Club · Shared Domain View Factory (lib/domain-view-factory.js)
   Powers all 7 flattened views/<domain-slug>/script.js modules cleanly
   without duplicating DOM setup or BlogFeed filtering logic.
   ========================================================================== */
import { mountViewStyles } from './view-styles.js';

export function createDomainViewClass(slug) {
  return class DomainView {
    constructor({ basePath = '/', container = null, route = '/', router = null } = {}) {
      this.slug = slug;
      this.basePath = String(basePath || '/').endsWith('/') ? String(basePath || '/') : `${basePath}/`;
      this.container = container || document.getElementById('app');
      this.route = route;
      this.router = router;
      this._abortController = null;
      this._unmountStyles = null;
      this._blogFeed = null;
      this._destroyed = false;
    }

    async init() {
      this._destroyed = false;
      this._abortController = new AbortController();
      const { signal } = this._abortController;

      this._unmountStyles = await mountViewStyles(
        this.basePath,
        ['styles/domain.css', 'components/blog_feed.css'],
        `domain-${this.slug}`
      );
      if (this._destroyed) return;

      const domains = window.HER_DOMAINS || {};
      const domain = domains[this.slug];
      const pageMain = this.container?.querySelector('#domainPageMain');
      const splitGrid = this.container?.querySelector('#domainSplitGrid');
      const notFoundBox = this.container?.querySelector('#domainNotFound');
      const filterRow = this.container?.querySelector('#blogFilterRow');

      if (!domain) {
        splitGrid?.classList.add('d-none');
        notFoundBox?.classList.remove('d-none');
        document.title = 'Domain Not Found · HER Club';
        return;
      }

      splitGrid?.classList.remove('d-none');
      notFoundBox?.classList.add('d-none');

      document.title = domain.title.replace(/&amp;/g, '&');
      if (pageMain) pageMain.style.setProperty('--g-domain', domain.gradient);
      document.documentElement.style.setProperty('--g-domain', domain.gradient);

      const bannerImg = this.container?.querySelector('#domainBannerImg');
      if (bannerImg) {
        bannerImg.style.display = '';
        bannerImg.addEventListener('error', () => { bannerImg.style.display = 'none'; }, { once: true, signal });
        bannerImg.src = `${this.basePath}${String(domain.banner || '').replace(/^\/+/, '')}`;
        bannerImg.alt = domain.heading.replace(/&amp;/g, '&');
      }

      const iconEl = this.container?.querySelector('#domainTitleIcon');
      const titleEl = this.container?.querySelector('#domainMainTitle');
      const kickerEl = this.container?.querySelector('#domainKicker');
      const overviewEl = this.container?.querySelector('#domainOverviewText');
      const facCountEl = this.container?.querySelector('#facultyCount');
      const facGridEl = this.container?.querySelector('#facultyGrid');
      const stuCountEl = this.container?.querySelector('#studentsCount');
      const stuGridEl = this.container?.querySelector('#memberGrid');
      const feedContainer = this.container?.querySelector('#domainBlogFeed');

      if (iconEl) iconEl.className = `bi ${domain.icon}`;
      if (titleEl) titleEl.innerHTML = domain.heading;
      if (kickerEl) kickerEl.textContent = domain.kicker;
      if (overviewEl) overviewEl.textContent = domain.overview;

      if (facCountEl) facCountEl.textContent = '00 Faculty';
      if (facGridEl) facGridEl.innerHTML = '';

      if (stuCountEl) stuCountEl.textContent = '00 Members';
      if (stuGridEl) stuGridEl.innerHTML = '';

      if (feedContainer && window.BlogFeed) {
        this._blogFeed = new window.BlogFeed(feedContainer, {
          autoLoad: false,
          limit: 5,
          pagination: true,
          basePath: this.basePath
        });
        this._blogFeed.load({ v: [this.slug], t: [], page: 1 });
      }

      if (filterRow) {
        filterRow.innerHTML = '';
        filterRow.style.display = 'none';
      }

      if (window.HERApi && window.HERApi.isConfigured()) {
        this._syncFromBackend({ titleEl, kickerEl, overviewEl, facCountEl, facGridEl, stuCountEl, stuGridEl, signal });
      }
    }

    _escapeHtml(str) {
      return String(str ?? '').replace(/[&<>"']/g, c => (
        { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
      ));
    }

    async _syncFromBackend({ titleEl, kickerEl, overviewEl, facCountEl, facGridEl, stuCountEl, stuGridEl, signal }) {
      const slugHints = {
        quantum: ['quantum'],
        ai_vision: ['ai', 'vision'],
        remote_sensing: ['remote', 'sensing', 'geoscience'],
        hardware_security: ['hardware', 'security', 'cyber'],
        nanoelectronics_vlsi: ['nano', 'vlsi'],
        spintronics: ['spintronics'],
        robotics: ['robotics', 'drones', 'autonomous']
      };

      try {
        const verticals = await window.HERApi.listVerticals(false, signal);
        if (this._destroyed) return;
        const hints = slugHints[this.slug] || [this.slug.replace(/_/g, ' ')];
        const matched = Array.isArray(verticals)
          ? verticals.find(v => hints.some(h => String(v.name || '').toLowerCase().includes(h)))
          : null;

        if (!matched) {
          console.warn(`[HER Club] Backend /api/verticals has no matching entry for "${this.slug}".`);
          return;
        }

        if (titleEl && matched.name) titleEl.textContent = matched.name;
        if (kickerEl && matched.lead) {
          const leadName = this._escapeHtml(matched.lead);
          const rawProfile = String(matched.lead_profile || '').trim();
          if (rawProfile.startsWith('/')) {
            const cleanRoute = rawProfile;
            const fullHref = `${this.basePath}${cleanRoute.replace(/^\/+/, '')}`;
            kickerEl.innerHTML = `Lead: <a href="${this._escapeHtml(fullHref)}" data-route="${this._escapeHtml(cleanRoute)}" class="pi-profile-link">${leadName} <i class="bi bi-arrow-up-right" aria-hidden="true"></i></a>`;
            this.router?.hydrateLinks(kickerEl);
          } else if (/^https?:\/\//i.test(rawProfile)) {
            kickerEl.innerHTML = `Lead: <a href="${this._escapeHtml(rawProfile)}" target="_blank" rel="noopener noreferrer" class="pi-profile-link">${leadName} <i class="bi bi-arrow-up-right" aria-hidden="true"></i></a>`;
          } else if (/^mailto:/i.test(rawProfile)) {
            kickerEl.innerHTML = `Lead: <a href="${this._escapeHtml(rawProfile)}" class="pi-profile-link">${leadName} <i class="bi bi-envelope" aria-hidden="true"></i></a>`;
          } else {
            kickerEl.textContent = `Lead: ${matched.lead}`;
          }
        }
        if (overviewEl && matched.description) {
          if (window.marked && typeof window.marked.parse === 'function') {
            const rawHtml = window.marked.parse(String(matched.description));
            overviewEl.innerHTML = window.DOMPurify && typeof window.DOMPurify.sanitize === 'function'
              ? window.DOMPurify.sanitize(rawHtml)
              : rawHtml;
          } else {
            overviewEl.textContent = matched.description;
          }
        }

        if (typeof window.HERApi.listPIs === 'function' && facGridEl) {
          try {
            const pis = await window.HERApi.listPIs({}, signal);
            if (this._destroyed) return;
            const targetVertical = String(matched.name || '').trim().toLowerCase();
            const domainPis = Array.isArray(pis)
              ? pis.filter(pi =>
                  Array.isArray(pi.vertical) &&
                  pi.vertical.some(v => String(v || '').trim().toLowerCase() === targetVertical)
                )
              : [];
            if (domainPis.length) {
              if (facCountEl) facCountEl.textContent = `${String(domainPis.length).padStart(2, '0')} Faculty`;
              facGridEl.innerHTML = domainPis.map(pi => {
                const name = pi.name || 'Faculty PI';
                const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('') || 'PI';
                const piTags = (Array.isArray(pi.tags) ? pi.tags : []).slice(0, 4)
                  .map(t => `<span>${this._escapeHtml(t)}</span>`).join('');
                const nameHtml = pi.profile_link
                  ? `<a href="${this._escapeHtml(pi.profile_link)}" target="_blank" rel="noopener noreferrer" class="pi-profile-link"><span>${this._escapeHtml(name)}</span><i class="bi bi-arrow-up-right" style="font-size:0.78em;opacity:0.75;" aria-hidden="true"></i></a>`
                  : `<a href="#" class="pi-profile-link is-placeholder" aria-disabled="true" onclick="return false;"><span>${this._escapeHtml(name)}</span><i class="bi bi-arrow-up-right" style="font-size:0.78em;opacity:0.55;" aria-hidden="true"></i></a>`;
                return `
                  <article class="faculty-card">
                    <div class="member-card-top">
                      <div class="member-id-group">
                        <span class="member-monogram">${this._escapeHtml(initials)}</span>
                        <div>
                          <h3 class="member-name">${nameHtml}</h3>
                          <span class="faculty-role">${this._escapeHtml(pi.institution || 'Research Personnel')}</span>
                        </div>
                      </div>
                    </div>
                    <p class="faculty-bio">${this._escapeHtml(pi.description || '')}</p>
                    <div class="pill-tags">${piTags}</div>
                  </article>`;
              }).join('');
            } else {
              console.warn(`[HER Club] Backend /api/pi returned 0 entries for "${matched.name}".`);
            }
          } catch (piErr) {
            if (piErr && piErr.name === 'AbortError') return;
            console.warn('[HER Club] Could not fetch /api/pi from backend.', piErr?.message || piErr);
          }
        }

        try {
          const students = await window.HERApi.listVerticalStudents(matched.id, signal);
          if (this._destroyed) return;
          if (Array.isArray(students) && students.length && stuGridEl) {
            if (stuCountEl) stuCountEl.textContent = `${String(students.length).padStart(2, '0')} Members`;
            stuGridEl.innerHTML = students.map(s => {
              const name = s.name || s.student_id || 'Student';
              const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('') || 'ST';
              const sid = s.student_id || s.id;
              const cleanRoute = `/profile/${encodeURIComponent(sid)}`;
              const yrMatch = String(s.year || '').match(/(\d{4})\s*$/);
              const shortYr = yrMatch ? `'${yrMatch[1].slice(-2)}` : '';
              const batchLabel = [s.branch, shortYr].filter(Boolean).join(' ') || sid;
              const tagsHtml = (Array.isArray(s.tags) ? s.tags : []).slice(0, 3)
                .map(t => `<span>${this._escapeHtml(t)}</span>`).join('');
              const studentNameHtml = `<a href="${this._escapeHtml(`${this.basePath}profile/${encodeURIComponent(sid)}`)}" data-route="${this._escapeHtml(cleanRoute)}" class="pi-profile-link"><span>${this._escapeHtml(name)}</span><i class="bi bi-arrow-up-right" style="font-size:0.78em;opacity:0.75;" aria-hidden="true"></i></a>`;
              return `
                <article class="member-card">
                  <div class="member-card-top">
                    <div class="member-id-group">
                      <span class="member-monogram">${this._escapeHtml(initials)}</span>
                      <div>
                        <h3 class="member-name">${studentNameHtml}</h3>
                        <span class="member-batch">${this._escapeHtml(batchLabel)}</span>
                      </div>
                    </div>
                  </div>
                  <div class="pill-tags">${tagsHtml}</div>
                </article>`;
            }).join('');
            this.router?.hydrateLinks(stuGridEl);
          } else {
            console.warn(`[HER Club] Backend /api/verticals/${matched.id}/students returned 0 core members.`);
          }
        } catch (stuErr) {
          if (stuErr && stuErr.name === 'AbortError') return;
          console.warn(`[HER Club] Could not fetch /api/verticals/${matched.id}/students.`, stuErr?.message || stuErr);
        }
      } catch (err) {
        if (err && err.name === 'AbortError') return;
        console.warn('[HER Club] Could not fetch /api/verticals from backend.', err?.message || err);
      }
    }

    destroy() {
      this._destroyed = true;
      if (this._abortController) {
        this._abortController.abort();
        this._abortController = null;
      }
      if (this._blogFeed && this._blogFeed._abortController) {
        this._blogFeed._abortController.abort();
      }
      this._blogFeed = null;
      if (typeof this._unmountStyles === 'function') {
        this._unmountStyles();
        this._unmountStyles = null;
      }
    }
  };
}
