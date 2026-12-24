/* ==========================================================================
   HER Club · Home View (views/home/script.js)
   Implements clean SPA lifecycle: init() / destroy() with full teardown of
   observers, intervals, timers, animation frames, tilt instances, & events.
   ========================================================================== */

function formatAnnouncementDateTime(raw) {
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return String(raw || '');
  return dt.toLocaleString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

const DOMAINS = [
  { slug: 'quantum', route: '/quantum', name: 'Quantum Information and Computation', short: 'Quantum', icon: 'bi-cpu', pos: [0, 0],
    grad: 'linear-gradient(135deg,#00122b,#003a7a 45%,#4aa3b8 75%,#f9d27a)', accent: '#003a7a',
    desc: 'Quantum networks, secure communication and algorithms, from simulating protocols in Qiskit to testing how cryptography holds up against quantum attacks.',
    tags: ['Quantum Simulation', 'PQC', 'QML', 'IBM Qiskit Platform', 'Quantum Cryptography', 'Quantum RNG'] },
  { slug: 'ai_vision', route: '/ai-vision', name: 'AI and Computer Vision', short: 'AI & Vision', icon: 'bi-eye', pos: [0, -0.866],
    grad: 'linear-gradient(135deg,#06281c,#1db954 55%,#ffff8a)', accent: '#1a9d4a',
    desc: 'Vision systems that work in hard conditions: surveillance, underwater scenes, infrared-visible fusion and assistive tools for the visually impaired.',
    tags: ['Object Tracking', 'Underwater Vision', 'Image Fusion', 'Assistive Vision', 'Deep Learning'] },
  { slug: 'remote_sensing', route: '/remote-sensing', name: 'Geoscience and Remote Sensing', short: 'Remote Sensing', icon: 'bi-globe-americas', pos: [0.75, -0.433],
    grad: 'linear-gradient(135deg,#12151f,#34456b 40%,#b3182f 70%,#ffc2ab)', accent: '#b3182f',
    desc: 'Satellite and aerial data turned into answers for environmental monitoring, earth observation and disaster management.',
    tags: ['Satellite Data', 'Earth Observation', 'Disaster Management', 'Environmental Monitoring'] },
  { slug: 'hardware_security', route: '/hardware-security', name: 'Hardware Security and Cybersecurity', short: 'Security', icon: 'bi-shield-lock', pos: [0.75, 0.433],
    grad: 'linear-gradient(135deg,#1c2a10,#7d8a12 55%,#f1e27a)', accent: '#7d8a12',
    desc: 'Trustworthy chips and secure systems: from hardware fingerprints and random number generators to network and data privacy.',
    tags: ['PUFs', 'Hardware Trojans', 'Side-channel Analysis', 'TRNG', 'Data Privacy'] },
  { slug: 'nanoelectronics_vlsi', route: '/nanoelectronics-vlsi', name: 'Nanoelectronics and VLSI', short: 'VLSI', icon: 'bi-motherboard', pos: [0, 0.866],
    grad: 'linear-gradient(135deg,#4a1050,#b3345f 40%,#f9a35a 72%,#ffd7bf)', accent: '#d9693a',
    desc: 'Atomically engineered devices and chip design for smaller, faster and more efficient computing, including hardware for AI.',
    tags: ['2D Materials', 'Nanoscale Transistors', 'Chip Design', 'Hardware for AI'] },
  { slug: 'spintronics', route: '/spintronics', name: 'Spintronics and Quantum Materials', short: 'Spintronics', icon: 'bi-magnet', pos: [-0.75, 0.433],
    grad: 'linear-gradient(135deg,#1a1450,#6b3fc0 40%,#f857d0 75%,#ffc2c8)', accent: '#b13fc0',
    desc: 'Using electron spin and exotic materials for next-generation memory, sensing and quantum devices.',
    tags: ['MRAM', 'Topological Materials', 'Superconductors', 'Spin Logic', 'Quantum Devices'] },
  { slug: 'robotics', route: '/robotics', name: 'Robotics, Drones and Autonomous Systems', short: 'Robotics', icon: 'bi-robot', pos: [-0.75, -0.433],
    grad: 'linear-gradient(135deg,#3b2414,#a8842c 55%,#fdeeb4)', accent: '#a8842c',
    desc: 'Aerial and ground robots that perceive, plan and act, built for mapping, monitoring and real-world deployment.',
    tags: ['Aerial Robotics', 'Perception and Control', 'Autonomous Systems', 'Remote Mapping'] }
];

const ICON = {
  match: '<svg viewBox="0 0 200 160" aria-hidden="true"><rect x="52" y="26" width="96" height="112" rx="10" fill="#fff" fill-opacity=".35" transform="rotate(-8 100 80)"/><rect x="52" y="20" width="96" height="112" rx="10" fill="#fff"/><rect x="66" y="34" width="68" height="40" fill="#1b1b1b" fill-opacity=".85"/><path d="M78 54h44M100 42v24" stroke="#fff" stroke-width="3"/><path d="M66 90h68M66 102h46" stroke="#1b1b1b" stroke-opacity=".35" stroke-width="4"/><circle cx="76" cy="150" r="14" fill="#fff"/><path d="m70 144 12 12m0-12L70 156" stroke="#b3182f" stroke-width="3" stroke-linecap="round"/><path d="M124 150c-12-9-16-14-12-20 4-5 10-3 12 1 2-4 8-6 12-1 4 6 0 11-12 20Z" fill="#fff"/></svg>',
  globe: '<svg viewBox="0 0 200 160" aria-hidden="true"><g fill="none" stroke="#fff" stroke-width="2.5"><circle cx="100" cy="80" r="58"/><ellipse cx="100" cy="80" rx="24" ry="58"/><path d="M42 80h116M50 54h100M50 106h100"/></g><g fill="#fff"><circle cx="58" cy="52" r="6"/><circle cx="146" cy="62" r="6"/><circle cx="122" cy="116" r="6"/></g><path d="M58 52Q100 20 146 62M146 62Q150 100 122 116" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="4 5"/></svg>',
  rocket: '<svg viewBox="0 0 200 160" aria-hidden="true"><path d="M30 148Q80 140 120 92" stroke="#fff" stroke-opacity=".5" stroke-width="2.5" fill="none" stroke-dasharray="4 6"/><g transform="translate(96 14) rotate(38 34 56)"><path d="M34 0c18 16 22 42 18 74H16C12 42 16 16 34 0Z" fill="#fff"/><circle cx="34" cy="38" r="9" fill="#1b1b1b" fill-opacity=".85"/><path d="M16 58 0 80l18-4ZM52 58l16 22-18-4Z" fill="#fff" fill-opacity=".75"/><path d="M25 74h18l-9 28Z" fill="#fff" fill-opacity=".6"/></g><rect x="28" y="120" width="12" height="28" fill="#fff" fill-opacity=".55"/><rect x="46" y="104" width="12" height="44" fill="#fff" fill-opacity=".75"/><rect x="64" y="128" width="12" height="20" fill="#fff" fill-opacity=".55"/></svg>',
  cap: '<svg viewBox="0 0 200 160" aria-hidden="true"><path d="M100 28 172 56 100 84 28 56Z" fill="#fff"/><path d="M60 72v32c0 12 18 22 40 22s40-10 40-22V72l-40 16Z" fill="#fff" fill-opacity=".8"/><path d="M172 56v42" stroke="#fff" stroke-width="4"/><circle cx="172" cy="102" r="6" fill="#fff"/><path d="M40 146h120" stroke="#fff" stroke-opacity=".5" stroke-width="3" stroke-dasharray="3 6"/></svg>'
};

const PERKS = [
  { tab: 'Matchmaking', title: 'R&D project and internship matchmaking portal', grad: 'var(--g-e)', icon: ICON.match, route: '/matchmaking',
    desc: 'Browse faculty-led, industry and student-proposed projects, shortlist the ones that fit, and get matched on your skills and interests.',
    list: ['Curated pool of short and long-term projects', 'Student profiles built from your real work', 'Connect, discuss and form teams'] },
  { tab: 'Global pathways', title: 'Global pathways from MoUs to admission chairs', grad: 'var(--g-h)', icon: ICON.globe, route: '/higher-studies',
    desc: 'International partnerships open doors to exchanges, internships and direct conversations with graduate admissions.',
    list: ['MoU with a UK-based cybersecurity company', 'First-in-India MoU with a Dutch semiconductor company', 'Direct links to US graduate school admission chairs'] },
  { tab: 'Incubation', title: 'Incubation and funding for deep-tech ideas', grad: 'var(--g-r)', icon: ICON.rocket, route: '/entrepreneurship',
    desc: 'An approved institutional incubation cell backs student ideas, from first prototype toward a product and a company.',
    list: ['Start-up hosting, prototyping and labs', 'Mentoring from experts and industry leaders', 'Seed support, grants and investor connect'] },
  { tab: 'Higher studies', title: 'Higher-studies desk for MS, PhD, GRE and SOPs', grad: 'linear-gradient(135deg,#06281c,#1db954 55%,#ffff8a)', icon: ICON.cap, route: '/higher-studies',
    desc: 'Plan your route years ahead: which groups to target, what a strong application needs, and who can write about your actual work.',
    list: ['MS/PhD guidance in India and abroad', 'GRE/TOEFL resources and SOP support', 'Conversations with alumni and faculty'] }
];

const PEOPLE = [
  { name: 'Deepak Ku Rout', role: 'Faculty mentor', initials: 'DR', photo: 'images/peopleatfront/DKRout.jpeg', grad: 'var(--g-h)', pos: '48% 22%', scale: 1.08, desc: 'Computer vision, image processing and intelligent sensing.', mail: 'mailto:deepakkumar@iiit-bh.ac.in' },
  { name: 'Sambit Mohapatra', role: 'Faculty mentor', initials: 'SM', photo: 'images/peopleatfront/SMohapatra.jpeg', grad: 'var(--g-r)', pos: '46% 24%', scale: 1.22, desc: 'Spintronics, nanoelectronics, quantum materials and hardware security.', mail: 'mailto:sambit@iiit-bh.ac.in' },
  { name: 'Arman Rath', role: 'Student lead', initials: 'AR', photo: 'images/peopleatfront/ARath.jpeg', grad: 'var(--g-e)', pos: '50% 18%', scale: 1.08, desc: 'Quantum computing, information security and robotics.', mail: 'mailto:b525012@iiit-bh.ac.in' }
];

const PARTNERS = [
  ['C-DAC', 'Centre for Development of Advanced Computing', 'Bengaluru', 'images/logos/cdac_bangalore.png'],
  ['FZ Jülich', 'Forschungszentrum Jülich', 'Germany', 'images/logos/fz_juelich.png'],
  ['IIIT-Delhi', 'Indraprastha Institute of Information Technology', 'Delhi', 'images/logos/iiit_delhi.png'],
  ['IIIT Hyderabad', 'International Institute of Information Technology', 'Hyderabad', 'images/logos/iiit_hyderabad.png'],
  ['IIT Delhi', 'Indian Institute of Technology', 'Delhi', 'images/logos/iit_delhi.png'],
  ['IIT Jammu', 'Indian Institute of Technology', 'Jammu', 'images/logos/iit_jammu.png'],
  ['IIT Kharagpur', 'Indian Institute of Technology', 'Kharagpur', 'images/logos/iit_kharagpur.png'],
  ['IIT Madras', 'Indian Institute of Technology', 'Madras', 'images/logos/iit_madras.png'],
  ['IPR', 'Institute for Plasma Research', 'Gandhinagar', 'images/logos/ipr_gandhinagar.png'],
  ['MPG', 'Max-Planck-Gesellschaft', 'Hamburg', 'images/logos/mpi_hamburg.png']
];

const HOME_PIS = [
  { name: 'Dr. Ayushi Singhania', institute: 'Deloitte, USA', photo: 'images/PI/AYUSHI-SINGHANIA.jpeg' },
  { name: 'Dr. Mriganka Mandal', institute: 'ISI Calcutta', photo: 'images/PI/Mriganka-Mandal.webp' },
  { name: 'Dr. Ritajit Majumdar', institute: 'IBM Quantum', photo: 'images/PI/RITAJIT-MAJUMDAR.jpeg' },
  { name: 'Dr. Rajgowrav Cheenikundil', institute: 'University of Oulu, Finland', photo: 'images/PI/RAJGOWRAV.jpeg' },
  { name: 'Dr. Satyajit Rath', institute: 'CSIR-IMMT', photo: 'images/PI/SATYAJIT-RATH.png' },
  { name: 'Dr. Anita Pahi', institute: 'QNu Labs', photo: 'images/PI/ANITA-PAHI.jpeg' }
];

const HERO_LINES = [
  'From being placed to being <span class="grad-text">irreplaceable.</span>',
  'Why pursue an <span class="grad-text">MS or PhD abroad?</span>',
  'Where to find <span class="grad-text">internships abroad?</span>',
  'How to build a <span class="grad-text">funded deep-tech startup?</span>'
];

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

export default class HomeView {
  constructor({ basePath = '/', container = null, route = '/', router = null } = {}) {
    this.basePath = String(basePath || '/').endsWith('/') ? String(basePath || '/') : `${basePath}/`;
    this.container = container || document.getElementById('app');
    this.route = route;
    this.router = router;

    this._abortController = null;
    this._observers = [];
    this._intervals = [];
    this._timeouts = [];
    this._rafs = [];
    this._tiltInstances = [];
    this._bsCollapse = null;
    this._destroyed = false;
  }

  $(sel, root = this.container) {
    return root ? root.querySelector(sel) : null;
  }

  $$(sel, root = this.container) {
    return root ? [...root.querySelectorAll(sel)] : [];
  }

  _asset(relPath) {
    const clean = String(relPath || '').replace(/^\/+/, '');
    return `${this.basePath}assets/${clean}`;
  }

  _fullRouteHref(cleanRoute) {
    return this.router && typeof this.router.buildFullPath === 'function'
      ? this.router.buildFullPath(cleanRoute)
      : cleanRoute;
  }

  _setTimeout(fn, ms) {
    const id = setTimeout(() => {
      if (!this._destroyed) fn();
    }, ms);
    this._timeouts.push(id);
    return id;
  }

  async init() {
    this._destroyed = false;
    this._abortController = new AbortController();
    const { signal } = this._abortController;
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // 1. Hydrate static image assets relative to basePath
    this.$$('img[data-asset]').forEach(img => {
      img.src = this._asset(img.getAttribute('data-asset'));
    });

    this.router?.hydrateLinks(this.container);

    // 2. Announcement Marquee & Collapse
    const annTrack = this.$('#announcementTrack');
    const annList = this.$('#announcementList');
    const annBar = this.$('#announcementBar');
    const annToggle = this.$('#announcementToggle');
    const annDrawer = this.$('#announcementDrawer');

    const escapeAnn = (s) => String(s ?? '').replace(/[&<>"']/g, c => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));

    const renderAnnouncements = (items) => {
      if (!annTrack || !annList || !Array.isArray(items) || !items.length) return;
      const tickerHTML = items.map(a => `
        <span class="ann-item">
          <span class="ann-item-title">${escapeAnn(a.title)}</span>
        </span>`).join('');
      annTrack.innerHTML = tickerHTML + tickerHTML;

      annList.innerHTML = items.map(a => {
        const dtRaw = a.datetime || a.date || '';
        const formattedDt = formatAnnouncementDateTime(dtRaw);
        const linkHtml = a.link
          ? `<a class="announcement-item-link" href="${escapeAnn(a.link)}" target="_blank" rel="noopener noreferrer">Open Link <i class="bi bi-box-arrow-up-right" aria-hidden="true"></i></a>`
          : '';
        return `
          <li>
            <div class="announcement-list-top">
              <h3 class="announcement-item-title">${escapeAnn(a.title)}</h3>
              <time class="announcement-date" datetime="${escapeAnn(dtRaw)}">
                <i class="bi bi-calendar3" aria-hidden="true"></i> ${escapeAnn(formattedDt)}
              </time>
            </div>
            <p class="announcement-item-desc">${escapeAnn(a.desc || a.description || '')}</p>
            ${linkHtml}
          </li>`;
      }).join('');
    };

    const renderEmptyAnnouncements = (text) => {
      if (annTrack) {
        annTrack.innerHTML = `<span class="ann-item"><span class="ann-item-desc">${escapeAnn(text)}</span></span>`;
      }
      if (annList) {
        annList.innerHTML = `<li><p class="announcement-item-desc">${escapeAnn(text)}</p></li>`;
      }
    };

    if (annTrack && annList) {
      if (window.HERApi?.isConfigured?.()) {
        window.HERApi.listAnnouncements(signal)
          .then(rows => {
            if (Array.isArray(rows) && rows.length) {
              renderAnnouncements(rows);
            } else {
              console.warn('[HER Club] Backend /api/announcement returned 0 items.');
              renderEmptyAnnouncements('No announcements at this time.');
            }
          })
          .catch(err => {
            if (err && err.name === 'AbortError') return;
            console.warn('[HER Club] Could not fetch /api/announcement from backend.', err?.message || err);
            renderEmptyAnnouncements('Could not load announcements from backend.');
          });
      } else {
        renderEmptyAnnouncements('No announcements at this time.');
      }
    }

    if (annBar && annToggle && annDrawer && window.bootstrap?.Collapse) {
      this._bsCollapse = window.bootstrap.Collapse.getOrCreateInstance(annDrawer, { toggle: false });
      const annBarInner = annBar.querySelector('.announcement-bar-inner');

      // Open/close announcements on click anywhere in the marquee bar (no hover effect)
      if (annBarInner) {
        annBarInner.addEventListener('click', e => {
          if (e.target.closest('.announcement-ticker') || e.target.closest('#announcementToggle')) return;
          this._bsCollapse?.toggle();
        }, { signal });
      }

      const handleDrawerScrollLock = e => {
        if (!annDrawer.classList.contains('show')) return;
        if (annDrawer.contains(e.target)) {
          if (!annList || !annList.contains(e.target)) {
            e.preventDefault();
            return;
          }
          const canScroll = annList.scrollHeight > annList.clientHeight;
          if (!canScroll) {
            e.preventDefault();
            return;
          }
          if (e.type === 'wheel') {
            const atTop = annList.scrollTop <= 0 && e.deltaY < 0;
            const atBottom = annList.scrollTop + annList.clientHeight >= annList.scrollHeight - 1 && e.deltaY > 0;
            if (atTop || atBottom) {
              e.preventDefault();
            }
          }
          return;
        }
        // Keep body scrollbar visible, just block background scrolling
        e.preventDefault();
      };

      window.addEventListener('wheel', handleDrawerScrollLock, { passive: false, signal });
      window.addEventListener('touchmove', handleDrawerScrollLock, { passive: false, signal });

      annDrawer.addEventListener('wheel', e => {
        e.stopPropagation();
        if (!annList) {
          e.preventDefault();
          return;
        }
        const canScroll = annList.scrollHeight > annList.clientHeight;
        if (!canScroll) {
          e.preventDefault();
          return;
        }
        const atTop = annList.scrollTop <= 0 && e.deltaY < 0;
        const atBottom = annList.scrollTop + annList.clientHeight >= annList.scrollHeight - 1 && e.deltaY > 0;
        if (atTop || atBottom) {
          e.preventDefault();
        }
      }, { passive: false, signal });

      document.addEventListener('click', e => {
        if (!annDrawer.classList.contains('show') && !annDrawer.classList.contains('collapsing')) return;
        if (!annBar.contains(e.target)) {
          this._bsCollapse?.hide();
        }
      }, { capture: true, signal });
      document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && annDrawer.classList.contains('show')) {
          this._bsCollapse?.hide();
        }
      }, { signal });
    }

    // 3. Scroll Reveal Observer
    const rv = new IntersectionObserver(es => {
      es.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('in');
          rv.unobserve(entry.target);
        }
      });
    }, { threshold: 0.05, rootMargin: '120px 0px 120px 0px' });
    this._observers.push(rv);

    const revealVisibleAndAbove = () => {
      const triggerBottom = window.innerHeight + 120;
      this.$$('.reveal:not(.in)').forEach(el => {
        if (el.getBoundingClientRect().top <= triggerBottom) {
          el.classList.add('in');
          rv.unobserve(el);
        }
      });
    };

    const observeReveals = elements => {
      elements.forEach(el => rv.observe(el));
      revealVisibleAndAbove();
    };
    observeReveals(this.$$('.reveal'));

    // 4. Carry H, E, R from Hero onto Channel Cards + Glide
    const herDockPairs = [
      { hero: this.$('#heroLetterH'), slot: this.$('#her-slot-h'), svg: this.$('#her-slot-h .channel-her-svg'), dx: 0, dy: 0, scale: 1 },
      { hero: this.$('#heroLetterE'), slot: this.$('#her-slot-e'), svg: this.$('#her-slot-e .channel-her-svg'), dx: 0, dy: 0, scale: 1 },
      { hero: this.$('#heroLetterR'), slot: this.$('#her-slot-r'), svg: this.$('#her-slot-r .channel-her-svg'), dx: 0, dy: 0, scale: 1 }
    ];
    const heroFadeItems = this.$$('.hero-fade');
    const cornerMarks = this.$$('.corner-scatter');
    const heroTiltEls = this.$$('.her-tilt');
    const channelsSec = this.$('#channels');
    let heroTiltDestroyed = false;
    let cachedChannelsTop = 0;

    const getDocBox = el => {
      let x = 0, y = 0;
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      let cur = el;
      while (cur) {
        x += cur.offsetLeft;
        y += cur.offsetTop;
        cur = cur.offsetParent;
      }
      return { cx: x + w * 0.5, cy: y + h * 0.5, w, h, top: y };
    };

    const measureHerGeometry = () => {
      if (!channelsSec) return;
      cachedChannelsTop = getDocBox(channelsSec).top;
      herDockPairs.forEach(item => {
        if (!item.hero || !item.slot) return;
        const hBox = getDocBox(item.hero);
        const sBox = getDocBox(item.slot);
        if (hBox.h > 0 && sBox.h > 0) {
          item.dx = sBox.cx - hBox.cx;
          item.dy = sBox.cy - hBox.cy;
          item.scale = sBox.h / hBox.h;
        }
      });
    };

    const updateHerCarry = () => {
      if (!channelsSec || reduced || window.innerWidth <= 991) {
        herDockPairs.forEach(({ hero, svg }) => {
          if (hero) {
            hero.style.opacity = '1';
            hero.style.transform = '';
          }
          svg?.classList.add('visible');
        });
        heroFadeItems.forEach(el => {
          el.style.opacity = '1';
          el.style.visibility = 'visible';
        });
        cornerMarks.forEach(el => {
          el.style.opacity = '0.34';
          el.style.visibility = 'visible';
          el.style.transform = '';
        });
        return;
      }

      const vh = window.innerHeight;
      const chromeH = 94;
      const currentTop = cachedChannelsTop - window.scrollY;
      const t = clamp(((vh - currentTop) / (vh - chromeH)) * 1.35, 0, 1);
      const eased = 1 - Math.pow(1 - t, 2.4);

      const fadeOpacity = clamp(1 - t * 3.2, 0, 1);
      heroFadeItems.forEach(el => {
        el.style.opacity = fadeOpacity.toFixed(3);
        el.style.visibility = fadeOpacity <= 0.02 ? 'hidden' : 'visible';
      });

      cornerMarks.forEach(el => {
        el.style.opacity = (fadeOpacity * 0.34).toFixed(3);
        el.style.visibility = fadeOpacity <= 0.02 ? 'hidden' : 'visible';
        el.style.transform = `translateY(${((1 - fadeOpacity) * 14).toFixed(1)}px)`;
      });

      if (t > 0.01 && !heroTiltDestroyed) {
        heroTiltEls.forEach(el => el.vanillaTilt?.destroy());
        heroTiltDestroyed = true;
      }

      herDockPairs.forEach(item => {
        const { hero, svg, dx, dy, scale } = item;
        if (!hero) return;
        if (t > 0.005) hero.classList.add('is-moving');

        if (t >= 0.96) {
          hero.style.opacity = '0';
          hero.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`;
          svg?.classList.add('visible');
        } else {
          hero.style.opacity = '1';
          svg?.classList.remove('visible');
          hero.style.transform = `translate3d(${(dx * eased).toFixed(1)}px, ${(dy * eased).toFixed(1)}px, 0) scale(${(1 + (scale - 1) * eased).toFixed(4)})`;
        }
      });
    };

    let glideTargetY = window.scrollY;
    let glideCurrentY = window.scrollY;
    let isGliding = false;
    const stopGlide = () => { isGliding = false; };

    window.addEventListener('touchstart', stopGlide, { passive: true, signal });
    window.addEventListener('keydown', stopGlide, { passive: true, signal });
    window.addEventListener('mousedown', stopGlide, { passive: true, signal });

    const runGlideLoop = () => {
      if (!isGliding || this._destroyed) return;
      const diff = glideTargetY - glideCurrentY;
      if (Math.abs(diff) < 0.6) {
        window.scrollTo({ top: glideTargetY, behavior: 'instant' });
        isGliding = false;
        return;
      }
      glideCurrentY += diff * 0.24;
      window.scrollTo({ top: glideCurrentY, behavior: 'instant' });
      const raf = requestAnimationFrame(runGlideLoop);
      this._rafs.push(raf);
    };

    if (!reduced) {
      window.addEventListener('wheel', e => {
        if (!channelsSec || window.innerWidth < 992 || e.ctrlKey) return;
        if (annDrawer?.classList.contains('show') || annBar?.contains(e.target)) {
          isGliding = false;
          return;
        }
        const channelsSnapTop = Math.max(0, cachedChannelsTop - 94);
        const y = window.scrollY;
        const inTransitionZone = (y < channelsSnapTop - 2) || (y <= channelsSnapTop + 12 && e.deltaY < 0);
        if (!inTransitionZone) {
          isGliding = false;
          return;
        }
        e.preventDefault();
        if (!isGliding) {
          glideCurrentY = y;
          glideTargetY = y;
        }
        const unitScale = e.deltaMode === 1 ? 36 : (e.deltaMode === 2 ? window.innerHeight : 1);
        glideTargetY = clamp(glideTargetY + e.deltaY * unitScale * 2.4, 0, channelsSnapTop);
        if (!isGliding) {
          isGliding = true;
          this._rafs.push(requestAnimationFrame(runGlideLoop));
        }
      }, { passive: false, signal });
    }

    let scrollTicking = false;
    const renderFrame = () => {
      scrollTicking = false;
      if (this._destroyed) return;
      updateHerCarry();
      revealVisibleAndAbove();
    };
    const onScroll = () => {
      if (!scrollTicking && !this._destroyed) {
        scrollTicking = true;
        this._rafs.push(requestAnimationFrame(renderFrame));
      }
    };
    const syncLayout = () => {
      if (this._destroyed) return;
      measureHerGeometry();
      renderFrame();
    };

    window.addEventListener('scroll', onScroll, { passive: true, signal });
    window.addEventListener('resize', syncLayout, { passive: true, signal });
    document.fonts?.ready.then(syncLayout);
    this._setTimeout(syncLayout, 150);
    this._setTimeout(() => this.$$('.reveal:not(.in)').forEach(el => el.classList.add('in')), 650);
    syncLayout();

    // Navbar scrollspy
    const spy = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) {
        document.querySelectorAll('.site-nav .nav-link').forEach(a => {
          const scrollTarget = a.getAttribute('data-scroll') || (a.getAttribute('href') || '').replace(/^.*#/, '');
          a.classList.toggle('active', scrollTarget === e.target.id);
        });
      }
    }), { rootMargin: '-45% 0px -50% 0px' });
    this._observers.push(spy);
    ['channels', 'partners', 'domains', 'perks', 'people'].forEach(id => {
      const el = this.$(`#${id}`);
      if (el) spy.observe(el);
    });

    // 5. Hero Cursor Glow & Rotating Question
    const hero = this.$('.hero');
    const glow = this.$('#heroGlow');
    if (hero && glow && !reduced && window.matchMedia('(pointer:fine)').matches) {
      hero.addEventListener('pointermove', e => {
        const r = hero.getBoundingClientRect();
        glow.style.setProperty('--mx', (e.clientX - r.left) + 'px');
        glow.style.setProperty('--my', (e.clientY - r.top) + 'px');
      }, { signal });
    }

    const heroQEl = this.$('#heroQuestion');
    if (heroQEl && !reduced) {
      let qIdx = 0;
      const intervalId = setInterval(() => {
        if (this._destroyed || window.scrollY > window.innerHeight * 0.6) return;
        heroQEl.classList.add('is-swapping');
        this._setTimeout(() => {
          qIdx = (qIdx + 1) % HERO_LINES.length;
          heroQEl.innerHTML = HERO_LINES[qIdx];
          heroQEl.classList.remove('is-swapping');
        }, 140);
      }, 2600);
      this._intervals.push(intervalId);
    }

    // 6. VanillaTilt helper
    const initTilt = (elements, opts = {}) => {
      if (reduced || !window.VanillaTilt || !elements.length || !window.matchMedia('(pointer:fine)').matches) return;
      window.VanillaTilt.init(elements, Object.assign({ max: 4, speed: 450, scale: 1.02, glare: false }, opts));
      elements.forEach(el => this._tiltInstances.push(el));
    };
    initTilt(this.$$('.tilt'));
    if (window.scrollY <= 10) {
      initTilt(heroTiltEls, { max: 6, speed: 400, scale: 1.03 });
    } else {
      heroTiltDestroyed = true;
    }

    // 7. Domains Honeycomb + Mobile Domain Scroller
    const grid = this.$('#hexgrid');
    const P = {
      t: this.$('#dTitle'),
      c: this.$('#dCount'),
      d: this.$('#dDesc'),
      g: this.$('#dTags'),
      panel: this.$('#domainPanel'),
      fill: this.$('#autoBar'),
      btn: this.$('#dBtn')
    };
    const DWELL = 7000;
    let dIdx = 0;
    let dTimer = null;
    let dPaused = false;

    const selectDomain = i => {
      dIdx = i;
      const d = DOMAINS[i];
      if (!grid || !P.t) return;
      this.$$('.hexwrap', grid).forEach((w, k) => {
        w.classList.toggle('active', k === i);
        w.firstElementChild.setAttribute('aria-selected', String(k === i));
      });
      P.t.textContent = d.name;
      P.c.textContent = `${i + 1}/${DOMAINS.length}`;
      P.d.textContent = d.desc;
      P.g.innerHTML = d.tags.map(t => `<span>${t}</span>`).join('');
      P.panel.style.setProperty('--accent', d.accent);
      if (P.btn && d.route) {
        P.btn.setAttribute('data-route', d.route);
        P.btn.setAttribute('href', this._fullRouteHref(d.route));
      }
      [P.t, P.d, P.g].forEach(n => {
        n.classList.remove('swap');
        void n.offsetWidth;
        n.classList.add('swap');
      });
    };

    const restartAuto = () => {
      clearTimeout(dTimer);
      if (!P.fill) return;
      P.fill.classList.remove('run');
      void P.fill.offsetWidth;
      if (reduced || dPaused || this._destroyed) return;
      P.fill.style.setProperty('--dur', `${DWELL}ms`);
      P.fill.classList.add('run');
      dTimer = this._setTimeout(() => {
        selectDomain((dIdx + 1) % DOMAINS.length);
        restartAuto();
      }, DWELL);
    };

    if (grid) {
      grid.innerHTML = '';
      DOMAINS.forEach((d, i) => {
        const w = document.createElement('div');
        w.className = 'hexwrap';
        w.style.setProperty('--dx', d.pos[0]);
        w.style.setProperty('--dy', d.pos[1]);
        w.innerHTML = `<button type="button" class="hex" role="tab" aria-selected="false" aria-label="${d.name}" style="--hg:${d.grad}"><span class="hex-inner"><i class="bi ${d.icon}" aria-hidden="true"></i><span class="mt-1" style="font-size: 15px;">${d.short}</span></span></button>`;
        w.firstElementChild.addEventListener('click', () => { selectDomain(i); restartAuto(); }, { signal });
        w.firstElementChild.addEventListener('keydown', e => {
          if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { selectDomain((dIdx + 1) % DOMAINS.length); restartAuto(); }
          if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { selectDomain((dIdx - 1 + DOMAINS.length) % DOMAINS.length); restartAuto(); }
        }, { signal });
        grid.appendChild(w);
      });

      const dSection = this.$('#domains');
      if (dSection) {
        dSection.addEventListener('pointerenter', () => {
          dPaused = true;
          clearTimeout(dTimer);
          P.fill?.classList.remove('run');
        }, { signal });
        dSection.addEventListener('pointerleave', () => {
          dPaused = false;
          restartAuto();
        }, { signal });
      }
      selectDomain(0);
      restartAuto();
    }

    const mFilters = this.$('#mobileDomainFilters');
    const mCards = this.$('#mobileDomainCards');
    if (mFilters && mCards) {
      mFilters.innerHTML = DOMAINS.map((d, i) => `
        <button type="button" class="mobile-filter-btn ${i === 0 ? 'active' : ''}" data-didx="${i}" style="--df-grad:${d.grad}">
          <i class="bi ${d.icon}" aria-hidden="true"></i>
          <span>${d.short}</span>
        </button>`).join('');

      mCards.innerHTML = DOMAINS.map((d, i) => `
        <article class="mobile-domain-card" id="m-domain-card-${i}" style="--df-grad:${d.grad}">
          <div>
            <div class="mobile-domain-head">
              <span class="mobile-domain-icon"><i class="bi ${d.icon}" aria-hidden="true"></i></span>
              <span class="counter" style="font-size:1.35rem">${i + 1}/${DOMAINS.length}</span>
            </div>
            <h3>${d.name}</h3>
            <p>${d.desc}</p>
            <div class="tags">${d.tags.map(t => `<span>${t}</span>`).join('')}</div>
          </div>
          <a href="${this._fullRouteHref(d.route)}" data-route="${d.route}" class="btn-block">Understand more <i class="bi bi-arrow-right ms-2" aria-hidden="true"></i></a>
        </article>`).join('');

      const filterBtns = this.$$('.mobile-filter-btn', mFilters);
      const setActiveMobileFilter = idx => {
        filterBtns.forEach((btn, k) => btn.classList.toggle('active', k === idx));
        filterBtns[idx]?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
      };

      filterBtns.forEach(btn => {
        btn.addEventListener('click', () => {
          const idx = +btn.dataset.didx;
          setActiveMobileFilter(idx);
          this.$(`#m-domain-card-${idx}`, mCards)?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
        }, { signal });
      });

      let mScrollTimer = null;
      mCards.addEventListener('scroll', () => {
        clearTimeout(mScrollTimer);
        mScrollTimer = this._setTimeout(() => {
          const center = mCards.scrollLeft + mCards.clientWidth * 0.5;
          let closestIdx = 0;
          let bestDist = Infinity;
          this.$$('.mobile-domain-card', mCards).forEach((card, idx) => {
            const dist = Math.abs(center - (card.offsetLeft + card.offsetWidth * 0.5));
            if (dist < bestDist) { bestDist = dist; closestIdx = idx; }
          });
          setActiveMobileFilter(closestIdx);
        }, 90);
      }, { passive: true, signal });
    }

    // 8. Perks Carousel
    const tabs = this.$('#perkTabs');
    let pIdx = 0;
    const showPerk = i => {
      pIdx = (i + PERKS.length) % PERKS.length;
      const p = PERKS[pIdx];
      const card = this.$('#perkCard');
      if (!card || !tabs) return;
      this.$$('.perk-tab', tabs).forEach((b, k) => b.setAttribute('aria-selected', String(k === pIdx)));
      card.setAttribute('aria-labelledby', `perk-tab-${pIdx}`);
      card.style.setProperty('--g', p.grad);
      const art = this.$('#perkArt');
      if (art) {
        art.innerHTML = p.icon;
        art.style.background = p.grad;
      }
      const pTitle = this.$('#perkTitle');
      const pDesc = this.$('#perkDesc');
      const pList = this.$('#perkList');
      const pBtn = this.$('#perkBtn');
      if (pTitle) pTitle.textContent = p.title;
      if (pDesc) pDesc.textContent = p.desc;
      if (pList) pList.innerHTML = p.list.map(t => `<li>${t}</li>`).join('');
      if (pBtn) {
        pBtn.style.setProperty('--g', p.grad);
        if (p.route) {
          pBtn.setAttribute('data-route', p.route);
          pBtn.setAttribute('href', this._fullRouteHref(p.route));
        }
      }
      this.$$('#perkCard .perk-art, #perkCard .perk-body').forEach(n => {
        n.classList.remove('perk-anim');
        void n.offsetWidth;
        n.classList.add('perk-anim');
      });
    };

    if (tabs) {
      tabs.innerHTML = '';
      PERKS.forEach((p, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'perk-tab';
        b.role = 'tab';
        b.textContent = p.tab;
        b.id = `perk-tab-${i}`;
        b.addEventListener('click', () => showPerk(i), { signal });
        tabs.appendChild(b);
      });
      this.$('#perkPrev')?.addEventListener('click', () => showPerk(pIdx - 1), { signal });
      this.$('#perkNext')?.addEventListener('click', () => showPerk(pIdx + 1), { signal });
      tabs.addEventListener('keydown', e => {
        if (e.key === 'ArrowRight') { showPerk(pIdx + 1); this.$$('.perk-tab')[pIdx]?.focus(); }
        if (e.key === 'ArrowLeft') { showPerk(pIdx - 1); this.$$('.perk-tab')[pIdx]?.focus(); }
      }, { signal });

      let sx = null;
      const pc = this.$('#perkCard');
      pc?.addEventListener('touchstart', e => { sx = e.touches[0].clientX; }, { passive: true, signal });
      pc?.addEventListener('touchend', e => {
        if (sx === null) return;
        const dx = e.changedTouches[0].clientX - sx;
        if (Math.abs(dx) > 50) showPerk(pIdx + (dx < 0 ? 1 : -1));
        sx = null;
      }, { signal });
      showPerk(0);
    }

    // 9. People / Leads
    const peopleRow = this.$('#peopleRow');
    if (peopleRow) {
      peopleRow.innerHTML = PEOPLE.map(p => `
        <div class="person-col reveal">
          <div class="person">
            <div class="person-card tilt" style="--pg:${p.grad}">
              <div class="person-photo-wrap" style="--pg:${p.grad}">
                <img class="avatar-img" src="${this._asset(p.photo)}" alt="${p.name}" data-initials="${p.initials}" style="--img-pos:${p.pos || 'center top'};--img-scale:${p.scale || 1}">
              </div>
              <div class="person-meta-head">
                <h3>${p.name}</h3>
                <span class="role">${p.role}</span>
              </div>
              <p>${p.desc}</p>
              <a class="btn-block" href="${p.mail}">Contact <i class="bi bi-envelope ms-2" aria-hidden="true"></i></a>
            </div>
          </div>
        </div>`).join('');

      peopleRow.querySelectorAll('.avatar-img').forEach(img => {
        img.addEventListener('error', () => {
          img.parentElement?.classList.add('fallback');
          const b = document.createElement('b');
          b.textContent = img.getAttribute('data-initials') || 'HC';
          img.replaceWith(b);
        }, { once: true });
      });

      observeReveals(this.$$('#peopleRow .reveal'));
      initTilt(this.$$('#peopleRow .tilt'));
    }

    // 10. Partners Marquee
    const marquee = this.$('#marquee');
    if (marquee) {
      const pHTML = PARTNERS.map(([s, n, sub, logo]) => `
        <div class="partner" title="${n} — ${sub}">
          <div class="partner-logo-box">
            <img src="${this._asset(logo)}" alt="${n} logo" loading="lazy" data-seal="${s}">
          </div>
          <span class="partner-name">${n}${sub ? `, ${sub}` : ''}</span>
        </div>`).join('');
      marquee.innerHTML = pHTML + pHTML;

      marquee.querySelectorAll('img[data-seal]').forEach(img => {
        img.addEventListener('error', () => {
          const sp = document.createElement('span');
          sp.className = 'seal';
          sp.textContent = img.getAttribute('data-seal') || '';
          img.replaceWith(sp);
        }, { once: true });
      });
    }

    // 10b. Featured PIs Marquee
    const piMarquee = this.$('#piMarquee');
    if (piMarquee) {
      const escPi = (s) => String(s ?? '').replace(/[&<>"']/g, c => (
        { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
      ));
      const piHTML = HOME_PIS.map(pi => {
        const photoHtml = pi.photo
          ? `<img src="${escPi(this._asset(pi.photo))}" alt="${escPi(pi.name)}">`
          : `<svg class="pi-marquee-avatar-svg" viewBox="0 0 64 64" fill="none" aria-hidden="true">
               <circle cx="32" cy="23" r="11" fill="currentColor" opacity="0.92"/>
               <path d="M12 56c0-11.046 8.954-18 20-18s20 6.954 20 18" fill="currentColor" opacity="0.92"/>
             </svg>`;
        return `
          <article class="pi-marquee-card">
            <div class="pi-marquee-photo">${photoHtml}</div>
            <div class="pi-marquee-meta">
              <span class="pi-marquee-name">${escPi(pi.name)}</span>
              <span class="pi-marquee-inst">${escPi(pi.institute)}</span>
            </div>
          </article>`;
      }).join('');
      piMarquee.innerHTML = piHTML + piHTML;
      piMarquee.querySelectorAll('.pi-marquee-photo img').forEach(img => {
        img.addEventListener('error', () => {
          img.outerHTML = `<svg class="pi-marquee-avatar-svg" viewBox="0 0 64 64" fill="none" aria-hidden="true">
            <circle cx="32" cy="23" r="11" fill="currentColor" opacity="0.92"/>
            <path d="M12 56c0-11.046 8.954-18 20-18s20 6.954 20 18" fill="currentColor" opacity="0.92"/>
          </svg>`;
        }, { once: true });
      });
    }

    // 11. Sign-up Form (POST /api/mail when backend configured)
    const form = this.$('#signup');
    const email = this.$('#email');
    const msg = this.$('#formMsg');
    form?.addEventListener('submit', async e => {
      e.preventDefault();
      if (!email || !msg) return;
      const v = email.value.trim();
      const ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
      const iiit = /@[^\s@]*iiit[^\s@]*\./i.test(v);
      msg.className = 'form-msg';
      if (!ok || !iiit) {
        email.classList.remove('invalid');
        void email.offsetWidth;
        email.classList.add('invalid');
        msg.classList.add('err');
        msg.textContent = ok ? 'Please use your IIIT email address.' : 'Enter a valid email address, like name@iiit-bh.ac.in.';
        email.focus();
        return;
      }
      email.classList.remove('invalid');

      if (window.HERApi && window.HERApi.isConfigured()) {
        const submitBtn = form.querySelector('button[type="submit"]');
        if (submitBtn) submitBtn.disabled = true;
        msg.textContent = 'Submitting...';
        try {
          const res = await window.HERApi.subscribeMail(v, signal);
          if (this._destroyed) return;
          msg.classList.add('ok');
          msg.textContent = (res && res.message) || 'You\u2019re on the list. We\u2019ll email you the next steps.';
          form.reset();
        } catch (err) {
          if (this._destroyed || (err && err.name === 'AbortError')) return;
          msg.classList.add('err');
          msg.textContent = (err && err.message) || 'Could not register email right now.';
        } finally {
          if (submitBtn) submitBtn.disabled = false;
        }
        return;
      }

      msg.classList.add('ok');
      msg.textContent = 'You\u2019re on the list. We\u2019ll email you the next steps.';
      form.reset();
    }, { signal });

    // 12. Desktop Micro-Snap
    if (!reduced) {
      const lightSnapEls = this.$$('.light-snap');
      const chromeOffset = 94;
      const captureRadius = 48;
      let isNudging = false;
      let fallbackTimer = null;

      const getTargetY = el => (el.id === 'top' ? 0 : Math.max(0, getDocBox(el).top - chromeOffset));
      const cancelNudge = () => { isNudging = false; };
      window.addEventListener('wheel', cancelNudge, { passive: true, signal });
      window.addEventListener('touchstart', cancelNudge, { passive: true, signal });
      window.addEventListener('keydown', cancelNudge, { passive: true, signal });

      const microAlign = () => {
        if (this._destroyed || isNudging || isGliding || window.innerWidth < 992 || window.innerHeight < 661) return;
        const y = window.scrollY;
        let nearest = null;
        let minDist = Infinity;
        for (const el of lightSnapEls) {
          const target = getTargetY(el);
          const dist = Math.abs(target - y);
          if (dist < minDist) { minDist = dist; nearest = target; }
        }
        if (nearest !== null && minDist > 2 && minDist <= captureRadius) {
          isNudging = true;
          window.scrollTo({ top: nearest, behavior: 'smooth' });
          this._setTimeout(() => { isNudging = false; }, 220);
        }
      };

      if ('onscrollend' in window) {
        window.addEventListener('scrollend', microAlign, { passive: true, signal });
      } else {
        window.addEventListener('scroll', () => {
          if (isNudging || isGliding) return;
          clearTimeout(fallbackTimer);
          fallbackTimer = this._setTimeout(microAlign, 75);
        }, { passive: true, signal });
      }
    }
  }

  destroy() {
    this._destroyed = true;

    if (this._abortController) {
      this._abortController.abort();
      this._abortController = null;
    }

    this._observers.forEach(obs => obs.disconnect());
    this._observers = [];

    this._intervals.forEach(id => clearInterval(id));
    this._intervals = [];

    this._timeouts.forEach(id => clearTimeout(id));
    this._timeouts = [];

    this._rafs.forEach(id => cancelAnimationFrame(id));
    this._rafs = [];

    this._tiltInstances.forEach(el => {
      try { el.vanillaTilt?.destroy(); } catch (_) {}
    });
    this._tiltInstances = [];

    try { this._bsCollapse?.dispose(); } catch (_) {}
    this._bsCollapse = null;
    document.documentElement.style.overflow = '';
    document.body.style.overflow = '';
  }
}
