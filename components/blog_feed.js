/* ==========================================================================
   HER Club · Reusable BlogFeed ES6 Component (components/blog_feed.js)
   Backed by GET /api/blogs with AbortController, tag filter binding & pagination
   ========================================================================== */

(function (global) {
  'use strict';

  // Switch between local mock JSON ('json') and live FastAPI backend ('api')
  const DEFAULT_SOURCE = 'json';
  const API_ENDPOINT = '/api/blogs';

  // Embedded fallback used only when fetch is unavailable (e.g. file://)
  const FALLBACK_SAMPLE_BLOGS = [
    { id: 'blog-qiskit-bb84-01', title: 'Simulating BB84 Quantum Key Distribution on IBM Qiskit', image: 'assets/images/domains/quantum_ban.png', tags: ['Quantum Cryptography', 'IBM Qiskit', 'PQC'], vertical: 'quantum', verticals: ['quantum'], author: { id: 'usr_8f72a9', name: 'Mouktik Panda', student_id: 'B126116' }, created_at: '2026-11-26T10:30:00Z' },
    { id: 'blog-pqc-lattice-02', title: 'Lattice-Based Cryptography & NIST PQC Migration', image: 'assets/images/blog/blogSamp.png', tags: ['Quantum Cryptography', 'PQC'], vertical: 'quantum', verticals: ['quantum'], author: { id: 'usr_4c19d2', name: 'Arman Rath', student_id: 'B125042' }, created_at: '2026-11-22T14:15:00Z' },
    { id: 'blog-qrng-hadamard-03', title: 'Quantum Random Number Generation Using Hadamard Gates', image: 'assets/images/domains/quantum_ban.png', tags: ['Quantum Cryptography', 'IBM Qiskit', 'PQC'], vertical: 'quantum', verticals: ['quantum'], author: { id: 'usr_8f72a9', name: 'Mouktik Panda', student_id: 'B126116' }, created_at: '2026-11-14T09:00:00Z' },
    { id: 'blog-vision-fusion-04', title: 'Multimodal Infrared & Visible Image Fusion for Night Surveillance', image: 'assets/images/domains/ai_vision_ban.png', tags: ['Image Fusion', 'Deep Learning', 'Computer Vision'], vertical: 'ai_vision', verticals: ['ai_vision'], author: { id: 'usr_8f72a9', name: 'Mouktik Panda', student_id: 'B126116' }, created_at: '2026-11-25T16:40:00Z' },
    { id: 'blog-vision-underwater-05', title: 'Correcting Color Cast & Turbidity in Underwater Vision Pipelines', image: 'assets/images/blog/blogSamp.png', tags: ['Computer Vision', 'Deep Learning'], vertical: 'ai_vision', verticals: ['ai_vision'], author: { id: 'usr_9a31e4', name: 'Ananya Mohanty', student_id: 'B125088' }, created_at: '2026-11-18T11:20:00Z' },
    { id: 'blog-vision-edge-06', title: 'Real-Time Assistive Scene Narration on Embedded Edge Devices', image: 'assets/images/domains/ai_vision_ban.png', tags: ['Computer Vision', 'Deep Learning'], vertical: 'ai_vision', verticals: ['ai_vision'], author: { id: 'usr_7b50f1', name: 'Rohan Patnaik', student_id: 'B126019' }, created_at: '2026-11-10T08:45:00Z' },
    { id: 'blog-hwsec-puf-07', title: 'Designing Noise-Resilient Arbiter PUFs on Xilinx FPGAs', image: 'assets/images/domains/hardware_security_ban.png', tags: ['PUFs', 'TRNG'], vertical: 'hardware_security', verticals: ['hardware_security'], author: { id: 'usr_2d88c3', name: 'Siddharth Nayak', student_id: 'B225034' }, created_at: '2026-11-24T13:10:00Z' },
    { id: 'blog-hwsec-cpa-08', title: 'Correlation Power Analysis on Unprotected AES Hardware Cores', image: 'assets/images/blog/blogSamp.png', tags: ['Side-channel', 'Data Privacy'], vertical: 'hardware_security', verticals: ['hardware_security'], author: { id: 'usr_5e41b7', name: 'Priya Sahoo', student_id: 'B226051' }, created_at: '2026-11-19T15:05:00Z' },
    { id: 'blog-hwsec-trojan-09', title: 'Detecting Triggered Hardware Trojans via Path-Delay Fingerprinting', image: 'assets/images/domains/hardware_security_ban.png', tags: ['PUFs', 'Side-channel', 'Hardware Trojans'], vertical: 'hardware_security', verticals: ['hardware_security'], author: { id: 'usr_2d88c3', name: 'Siddharth Nayak', student_id: 'B225034' }, created_at: '2026-11-11T17:30:00Z' },
    { id: 'blog-vlsi-openlane-10', title: 'From Verilog to Tapeout-Ready GDSII Using OpenLane & Sky130', image: 'assets/images/domains/nanoelectronics_vlsi_ban.png', tags: ['Chip Design', 'VLSI', 'ASIC Flow'], vertical: 'nanoelectronics_vlsi', verticals: ['nanoelectronics_vlsi'], author: { id: 'usr_6f12a8', name: 'Debashish Mishra', student_id: 'B225017' }, created_at: '2026-11-23T12:00:00Z' },
    { id: 'blog-vlsi-systolic-11', title: 'Quantized Matrix Multiplication on Custom RISC-V AI Accelerators', image: 'assets/images/blog/blogSamp.png', tags: ['AI Hardware', 'Chip Design', 'VLSI'], vertical: 'nanoelectronics_vlsi', verticals: ['nanoelectronics_vlsi'], author: { id: 'usr_6f12a8', name: 'Debashish Mishra', student_id: 'B225017' }, created_at: '2026-11-16T09:50:00Z' },
    { id: 'blog-vlsi-mos2-12', title: 'MoS2 & 2D-Channel Nanosheets Beyond Sub-3nm Silicon Scaling', image: 'assets/images/domains/nanoelectronics_vlsi_ban.png', tags: ['AI Hardware', 'VLSI', '2D Materials'], vertical: 'nanoelectronics_vlsi', verticals: ['nanoelectronics_vlsi'], author: { id: 'usr_3a74d9', name: 'Sneha Tripathy', student_id: 'B226073' }, created_at: '2026-11-08T18:10:00Z' },
    { id: 'blog-rs-sar-flood-13', title: 'Rapid Cyclone Flood Mapping with Sentinel-1 SAR Time Series', image: 'assets/images/domains/remote_sensing_ban.png', tags: ['Satellite Data', 'Disaster'], vertical: 'remote_sensing', verticals: ['remote_sensing'], author: { id: 'usr_1c93e5', name: 'Subham Behera', student_id: 'B125064' }, created_at: '2026-11-21T10:15:00Z' },
    { id: 'blog-rs-shoreline-14', title: 'Tracking Odisha Shoreline Erosion Using Multispectral Indices', image: 'assets/images/blog/blogSamp.png', tags: ['Satellite Data', 'Earth Observation'], vertical: 'remote_sensing', verticals: ['remote_sensing'], author: { id: 'usr_1c93e5', name: 'Subham Behera', student_id: 'B125064' }, created_at: '2026-11-15T14:25:00Z' },
    { id: 'blog-rs-uhi-15', title: 'Land Surface Temperature & Urban Heat Islands from Landsat-9', image: 'assets/images/domains/remote_sensing_ban.png', tags: ['Disaster', 'Satellite Data'], vertical: 'remote_sensing', verticals: ['remote_sensing'], author: { id: 'usr_8d26f0', name: 'Ritika Dash', student_id: 'B426028' }, created_at: '2026-11-05T07:40:00Z' },
    { id: 'blog-robotics-px4-16', title: 'Offboard Autonomous Waypoint Control with PX4 & ROS 2', image: 'assets/images/domains/robotics_ban.png', tags: ['Aerial', 'ROS2', 'Autonomous Systems'], vertical: 'robotics', verticals: ['robotics'], author: { id: 'usr_4e62c1', name: 'Ayushman Senapati', student_id: 'B325011' }, created_at: '2026-11-20T11:55:00Z' },
    { id: 'blog-robotics-vio-17', title: 'Visual-Inertial Odometry for GPS-Denied Indoor Rover Navigation', image: 'assets/images/blog/blogSamp.png', tags: ['SLAM', 'ROS2'], vertical: 'robotics', verticals: ['robotics'], author: { id: 'usr_4e62c1', name: 'Ayushman Senapati', student_id: 'B325011' }, created_at: '2026-11-13T16:05:00Z' },
    { id: 'blog-robotics-lidar-18', title: 'Real-Time 3D Terrain Reconstruction Using UAV LiDAR Payloads', image: 'assets/images/domains/robotics_ban.png', tags: ['Aerial', 'SLAM', 'ROS2'], vertical: 'robotics', verticals: ['robotics'], author: { id: 'usr_9f04a2', name: 'Tanvi Panda', student_id: 'B326045' }, created_at: '2026-11-04T12:35:00Z' },
    { id: 'blog-spin-mram-19', title: 'Micromagnetic Simulation of Spin-Orbit Torque MRAM Cells', image: 'assets/images/domains/spintronics_ban.png', tags: ['MRAM', 'Spin Logic'], vertical: 'spintronics', verticals: ['spintronics'], author: { id: 'usr_7c58b3', name: 'Pratiksha Swain', student_id: 'B225092' }, created_at: '2026-11-19T09:15:00Z' },
    { id: 'blog-spin-topo-20', title: 'Surface States in Topological Insulators for Spin-Charge Conversion', image: 'assets/images/blog/blogSamp.png', tags: ['Quantum Materials', 'Quantum Devices'], vertical: 'spintronics', verticals: ['spintronics'], author: { id: 'usr_7c58b3', name: 'Pratiksha Swain', student_id: 'B225092' }, created_at: '2026-11-12T15:45:00Z' },
    { id: 'blog-spin-cryo-21', title: 'Cryogenic Superconducting Spin Valves for Ultra-Low-Power Memory', image: 'assets/images/domains/spintronics_ban.png', tags: ['MRAM', 'Quantum Materials', 'Superconductors'], vertical: 'spintronics', verticals: ['spintronics'], author: { id: 'usr_5b17d6', name: 'Aditya Kar', student_id: 'B226014' }, created_at: '2026-11-02T10:00:00Z' }
  ];

  function detectBasePath() {
    if (global.herApp && global.herApp.basePath) {
      return global.herApp.basePath;
    }
    if (typeof document !== 'undefined') {
      const scriptEl = document.currentScript || document.querySelector('script[src*="components/blog_feed.js"]');
      if (scriptEl && scriptEl.src) {
        try {
          const path = new URL('..', scriptEl.src).pathname;
          return path.endsWith('/') ? path : `${path}/`;
        } catch (_) {}
      }
    }
    return '/';
  }

  const ROOT_BASE_PATH = detectBasePath();

  class BlogFeed {
    constructor(containerOrSelector, options = {}) {
      this.container = typeof containerOrSelector === 'string'
        ? document.querySelector(containerOrSelector)
        : containerOrSelector;

      if (!this.container) {
        throw new Error(`BlogFeed: container not found (${containerOrSelector})`);
      }

      const ds = this.container.dataset || {};
      const defaultSrc = (global.HERApi && global.HERApi.isConfigured()) ? 'api' : BlogFeed.DEFAULT_SOURCE;
      this.source = String(options.dataSource || options.source || ds.source || ds.dataSource || defaultSrc)
        .trim()
        .toLowerCase();
      this.endpoint = options.endpoint || ds.endpoint ||
        ((global.HERApi && global.HERApi.isConfigured())
          ? `${global.HERApi.getBaseUrl()}/api/blogs`
          : BlogFeed.API_ENDPOINT);
      const rawBasePath = options.basePath !== undefined
        ? options.basePath
        : (ds.basePath !== undefined ? ds.basePath : ((global.herApp && global.herApp.basePath) || ROOT_BASE_PATH));
      this.basePath = rawBasePath.endsWith('/') ? rawBasePath : `${rawBasePath}/`;

      this.state = {
        t: options.t || (ds.tags ? ds.tags.split(',').map(s => s.trim()).filter(Boolean) : []),
        v: options.v || (ds.vertical ? ds.vertical.split(',').map(s => s.trim()).filter(Boolean) : []),
        authorId: options.authorId || ds.authorId || '',
        match: options.match || ds.match || 'any',
        page: Number(options.page || ds.page || 1),
        limit: Number(options.limit || ds.limit || 5)
      };

      this.pagination = options.pagination !== undefined ? Boolean(options.pagination) : ds.pagination === 'true';
      this.autoLoad = options.autoLoad !== undefined ? Boolean(options.autoLoad) : ds.autoLoad !== 'false';
      this.filterRowSelector = options.filterRow || ds.filterRow || null;

      this._abortController = null;
      this._items = [];
      this._loadMoreWrap = null;

      if (this.filterRowSelector) {
        this._bindFilterRow(this.filterRowSelector);
      }

      if (this.autoLoad) {
        this.load();
      }
    }

    _escapeHtml(str) {
      return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    _sanitizeImageUrl(url) {
      let trimmed = String(url || '').trim();
      if (!trimmed) return '';
      const lower = trimmed.replace(/[\u0000-\u001F\u007F\s]+/g, '').toLowerCase();
      if (lower.startsWith('javascript:') || lower.startsWith('vbscript:') || lower.startsWith('data:text/html')) {
        return '';
      }
      if (/^(?:https?:)?\/\/|^data:|^blob:|^\.\.?\//i.test(trimmed)) {
        return trimmed;
      }
      if (trimmed.startsWith('/')) {
        if (this.basePath !== '/' && !trimmed.startsWith(this.basePath) && /^\/(?:assets|images)\//i.test(trimmed)) {
          trimmed = trimmed.slice(1);
        } else {
          return trimmed;
        }
      }
      if (trimmed.startsWith('domains/images/')) {
        trimmed = `assets/images/domains/${trimmed.slice('domains/images/'.length)}`;
      } else if (trimmed.startsWith('other_pages/blog/images/')) {
        trimmed = `assets/images/blog/${trimmed.slice('other_pages/blog/images/'.length)}`;
      } else if (trimmed.startsWith('images/')) {
        trimmed = `assets/${trimmed}`;
      }
      return `${this.basePath}${trimmed}`;
    }

    _formatDate(rawDate) {
      if (!rawDate) return '';
      const d = new Date(rawDate);
      if (Number.isNaN(d.getTime())) return String(rawDate);
      return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' });
    }

    _resolveBlogRoute(id) {
      const safeId = encodeURIComponent(String(id ?? ''));
      return `/blog/${safeId}`;
    }

    _resolveBlogUrl(id) {
      const safeId = encodeURIComponent(String(id ?? ''));
      return `${this.basePath}blog/${safeId}`;
    }

    _bindFilterRow(selectorOrEl) {
      const row = typeof selectorOrEl === 'string' ? document.querySelector(selectorOrEl) : selectorOrEl;
      if (!row) return;
      const chips = row.querySelectorAll('.blog-filter-chip');
      chips.forEach(chip => {
        chip.addEventListener('click', () => {
          chips.forEach(c => c.classList.remove('active'));
          chip.classList.add('active');
          const filter = (chip.dataset.filter || 'ALL').trim();
          this.load({
            t: filter.toUpperCase() === 'ALL' ? [] : [filter],
            page: 1
          });
        });
      });
    }

    async _resolveBackendVerticalIds(rawVerticals, signal) {
      const list = (rawVerticals || []).filter(Boolean);
      if (!list.length) return [];
      const numeric = list.filter(v => /^\d+$/.test(String(v))).map(v => Number(v));
      if (numeric.length === list.length) return numeric;
      if (!global.HERApi || !global.HERApi.isConfigured()) return [];

      try {
        const verticals = await global.HERApi.listVerticals(false, signal);
        const slugHints = {
          quantum: ['quantum'],
          ai_vision: ['ai', 'vision'],
          remote_sensing: ['remote', 'sensing', 'geoscience'],
          hardware_security: ['hardware', 'security', 'cyber'],
          nanoelectronics_vlsi: ['nano', 'vlsi'],
          spintronics: ['spintronics'],
          robotics: ['robotics', 'drones', 'autonomous']
        };
        const ids = [];
        list.forEach(raw => {
          if (/^\d+$/.test(String(raw))) {
            ids.push(Number(raw));
            return;
          }
          const key = String(raw).toLowerCase();
          const hints = slugHints[key] || [key.replace(/_/g, ' ')];
          const found = verticals.find(item => {
            const name = String(item.name || '').toLowerCase();
            return name === key || hints.some(h => name.includes(h));
          });
          if (found && found.id) ids.push(found.id);
        });
        return ids;
      } catch (err) {
        if (err && err.name !== 'AbortError') {
          console.warn('[HER Club] Could not resolve backend vertical IDs from /api/verticals:', err?.message || err);
        }
        return [];
      }
    }

    _buildQueryUrl(params, resolvedVerticalIds = null) {
      const url = new URL(this.endpoint, (global.location && global.location.origin !== 'null') ? global.location.origin : 'http://localhost');
      const sp = url.searchParams;

      (params.t || []).forEach(tag => { if (tag) sp.append('t', tag); });
      const verts = resolvedVerticalIds !== null ? resolvedVerticalIds : (params.v || []);
      verts.forEach(vert => { if (vert !== undefined && vert !== null && String(vert) !== '') sp.append('v', String(vert)); });
      if (params.authorId) sp.set('author_id', params.authorId);
      if (params.match) sp.set('match', params.match);
      sp.set('page', String(params.page || 1));
      sp.set('limit', String(params.limit || 5));

      return this.endpoint.startsWith('http') ? url.toString() : `${url.pathname}${url.search}`;
    }

    _renderStatus(message, isError = false) {
      this.container.innerHTML = '';
      const div = document.createElement('div');
      div.className = `blog-feed-status${isError ? ' is-error' : ''}`;
      div.setAttribute('role', 'status');
      div.textContent = message;
      this.container.appendChild(div);
    }

    _createCardElement(item) {
      const a = document.createElement('a');
      a.className = 'blog-entry';
      a.href = this._resolveBlogUrl(item.id);
      a.setAttribute('data-route', this._resolveBlogRoute(item.id));

      const cover = document.createElement('div');
      cover.className = 'blog-cover';
      const rawImg = item.image || (Array.isArray(item.images) && item.images[0]) || item.coverUrl || item.cover || '';
      const safeImg = this._sanitizeImageUrl(rawImg);
      if (safeImg) {
        const img = document.createElement('img');
        img.src = safeImg;
        img.alt = item.title || 'Blog cover';
        img.loading = 'lazy';
        img.addEventListener('error', () => {
          img.replaceWith(Object.assign(document.createElement('i'), {
            className: 'bi bi-journal-code blog-cover-icon',
            'aria-hidden': 'true'
          }));
        });
        cover.appendChild(img);
      } else {
        const icon = document.createElement('i');
        icon.className = 'bi bi-journal-code blog-cover-icon';
        icon.setAttribute('aria-hidden', 'true');
        cover.appendChild(icon);
      }

      const body = document.createElement('div');
      body.className = 'blog-entry-body';

      const title = document.createElement('h3');
      title.className = 'blog-entry-title';
      title.textContent = item.title || 'Untitled Article';

      const meta = document.createElement('div');
      meta.className = 'blog-entry-meta';
      const authorSpan = document.createElement('span');
      authorSpan.textContent = (item.author && item.author.name) || item.author_name || 'HER Club';
      const dateSpan = document.createElement('span');
      dateSpan.textContent = this._formatDate(item.created_at);
      meta.appendChild(authorSpan);
      meta.appendChild(dateSpan);

      const tagsWrap = document.createElement('div');
      tagsWrap.className = 'pill-tags';
      (Array.isArray(item.tags) ? item.tags : []).forEach(tag => {
        const sp = document.createElement('span');
        sp.textContent = tag;
        tagsWrap.appendChild(sp);
      });

      body.appendChild(title);
      body.appendChild(meta);
      if (tagsWrap.childElementCount > 0) body.appendChild(tagsWrap);

      a.appendChild(cover);
      a.appendChild(body);
      return a;
    }

    renderItems(items, hasMore = false) {
      this._items = Array.isArray(items) ? items : [];
      this.container.innerHTML = '';
      if (!this._items.length) {
        this._renderStatus('No articles found.');
        return [];
      }
      const frag = document.createDocumentFragment();
      this._items.forEach(item => frag.appendChild(this._createCardElement(item)));
      this.container.appendChild(frag);
      this._updateLoadMore(hasMore);
      return this._items;
    }

    _updateLoadMore(hasMore) {
      if (this._loadMoreWrap) {
        this._loadMoreWrap.remove();
        this._loadMoreWrap = null;
      }
      if (!this.pagination || !hasMore) return;

      const wrap = document.createElement('div');
      wrap.className = 'blog-load-more-wrap';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'blog-load-more-btn';
      btn.textContent = 'Load More';
      btn.addEventListener('click', () => {
        btn.disabled = true;
        btn.textContent = 'Loading...';
        this.load({ page: this.state.page + 1 }, { append: true });
      });
      wrap.appendChild(btn);
      this._loadMoreWrap = wrap;
      this.container.appendChild(wrap);
    }

    async _fetchSampleBlogs(signal) {
      if (Array.isArray(BlogFeed._sampleCache)) {
        return BlogFeed._sampleCache;
      }

      if (!BlogFeed._samplePromise) {
        const sampleUrl = `${this.basePath}data/blogs_sample.json`;
        BlogFeed._samplePromise = fetch(sampleUrl)
          .then(resp => {
            if (!resp.ok) {
              throw new Error(`HTTP ${resp.status}`);
            }
            return resp.json();
          })
          .then(data => {
            const list = Array.isArray(data)
              ? data
              : (Array.isArray(data.blogs) ? data.blogs : (Array.isArray(data.items) ? data.items : []));
            BlogFeed._sampleCache = list;
            return list;
          })
          .catch(err => {
            console.warn(`BlogFeed: could not fetch ${sampleUrl} (e.g. file:// CORS); using embedded sample fallback.`, err);
            BlogFeed._sampleCache = FALLBACK_SAMPLE_BLOGS;
            return BlogFeed._sampleCache;
          })
          .finally(() => {
            BlogFeed._samplePromise = null;
          });
      }

      const items = await BlogFeed._samplePromise;
      if (signal && signal.aborted) {
        const abortErr = new Error('The operation was aborted.');
        abortErr.name = 'AbortError';
        throw abortErr;
      }
      return items;
    }

    _filterSampleBlogs(allItems, params) {
      const targetVerticals = (params.v || []).map(v => String(v).trim().toLowerCase()).filter(Boolean);
      const targetTags = (params.t || []).map(t => String(t).trim().toLowerCase()).filter(Boolean);
      const matchMode = String(params.match || 'any').trim().toLowerCase();
      const targetAuthor = String(params.authorId || '').trim().toLowerCase();

      const filtered = (allItems || []).filter(item => {
        if (targetVerticals.length > 0) {
          const itemVerticals = [];
          if (Array.isArray(item.verticals)) {
            item.verticals.forEach(v => itemVerticals.push(String(v).trim().toLowerCase()));
          }
          if (item.vertical) {
            itemVerticals.push(String(item.vertical).trim().toLowerCase());
          }
          if (!targetVerticals.some(v => itemVerticals.includes(v))) {
            return false;
          }
        }

        if (targetTags.length > 0) {
          const itemTags = (Array.isArray(item.tags) ? item.tags : [])
            .map(t => String(t).trim().toLowerCase())
            .filter(Boolean);
          const tagMatch = matchMode === 'all'
            ? targetTags.every(t => itemTags.includes(t))
            : targetTags.some(t => itemTags.includes(t));
          if (!tagMatch) {
            return false;
          }
        }

        if (targetAuthor) {
          const candidates = [
            item.author && item.author.student_id,
            item.author && item.author.id,
            item.author_id,
            item.student_id
          ]
            .filter(Boolean)
            .map(val => String(val).trim().toLowerCase());
          if (!candidates.includes(targetAuthor)) {
            return false;
          }
        }

        return true;
      });

      filtered.sort((a, b) => {
        const tA = new Date(a && a.created_at ? a.created_at : 0).getTime() || 0;
        const tB = new Date(b && b.created_at ? b.created_at : 0).getTime() || 0;
        return tB - tA;
      });

      const page = Math.max(1, Number(params.page) || 1);
      const limit = Math.max(1, Number(params.limit) || 5);
      const start = (page - 1) * limit;
      const items = filtered.slice(start, start + limit);
      const hasMore = start + items.length < filtered.length;

      return { items, hasMore };
    }

    async load(overrides = {}, opts = {}) {
      const append = Boolean(opts.append);
      if (overrides.t !== undefined) this.state.t = Array.isArray(overrides.t) ? overrides.t : [overrides.t].filter(Boolean);
      if (overrides.v !== undefined) this.state.v = Array.isArray(overrides.v) ? overrides.v : [overrides.v].filter(Boolean);
      if (overrides.authorId !== undefined) this.state.authorId = overrides.authorId || '';
      if (overrides.author_id !== undefined) this.state.authorId = overrides.author_id || '';
      if (overrides.match !== undefined) this.state.match = overrides.match;
      if (overrides.page !== undefined) this.state.page = Number(overrides.page);
      if (overrides.limit !== undefined) this.state.limit = Number(overrides.limit);

      if (this._abortController) {
        this._abortController.abort();
      }
      this._abortController = new AbortController();

      if (!append) {
        this._items = [];
        this._renderStatus('Loading articles...');
      }

      try {
        let items = [];
        let hasMore = false;

        if (this.source === 'json') {
          const allItems = await this._fetchSampleBlogs(this._abortController.signal);
          const result = this._filterSampleBlogs(allItems, this.state);
          items = result.items;
          hasMore = result.hasMore;
        } else {
          try {
            const vertIds = await this._resolveBackendVerticalIds(this.state.v, this._abortController.signal);
            const url = this._buildQueryUrl(this.state, vertIds);
            const resp = await fetch(url, { signal: this._abortController.signal });
            if (!resp.ok) {
              throw new Error(`HTTP ${resp.status}`);
            }
            const data = await resp.json();
            items = Array.isArray(data) ? data : (Array.isArray(data.blogs) ? data.blogs : (Array.isArray(data.items) ? data.items : []));
            hasMore = Boolean(
              data.has_next ??
              data.has_more ??
              data.hasMore ??
              (typeof data.total_pages === 'number' ? this.state.page < data.total_pages : items.length >= this.state.limit)
            );
            if (!append && this.state.page === 1 && items.length === 0) {
              console.warn('[HER Club] Backend /api/blogs returned 0 articles.');
            }
          } catch (apiErr) {
            if (apiErr && apiErr.name === 'AbortError') throw apiErr;
            console.warn('[HER Club] Could not fetch /api/blogs from backend.', apiErr?.message || apiErr);
            throw apiErr;
          }
        }

        if (!append) {
          this.container.innerHTML = '';
        } else if (this._loadMoreWrap) {
          this._loadMoreWrap.remove();
          this._loadMoreWrap = null;
        }

        this._items = append ? this._items.concat(items) : items;

        if (!this._items.length) {
          this._renderStatus('No articles found.');
          return [];
        }

        const frag = document.createDocumentFragment();
        items.forEach(item => frag.appendChild(this._createCardElement(item)));
        this.container.appendChild(frag);
        this._updateLoadMore(hasMore);
        return this._items;
      } catch (err) {
        if (err && err.name === 'AbortError') return null;
        if (!append) {
          this._renderStatus('Could not load articles from server.', true);
        } else if (this._loadMoreWrap) {
          const btn = this._loadMoreWrap.querySelector('.blog-load-more-btn');
          if (btn) {
            btn.disabled = false;
            btn.textContent = 'Retry Load More';
          }
        }
        return null;
      }
    }
  }

  BlogFeed.DEFAULT_SOURCE = DEFAULT_SOURCE;
  BlogFeed.API_ENDPOINT = API_ENDPOINT;
  BlogFeed._sampleCache = null;
  BlogFeed._samplePromise = null;

  if (typeof document !== 'undefined') {
    const initBlogFeeds = () => {
      document.querySelectorAll('.blog-feed-container').forEach(el => {
        if (el.dataset.autoLoad === 'false') return;
        new BlogFeed(el);
      });
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initBlogFeeds);
    } else {
      initBlogFeeds();
    }
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = BlogFeed;
  } else {
    global.BlogFeed = BlogFeed;
  }
})(typeof window !== 'undefined' ? window : globalThis);
