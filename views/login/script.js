/* ==========================================================================
   HER Club · Member Login & Onboarding View (views/login/script.js)
   Step 1: Google OAuth selection -> Step 2: Create Profile matching Edit Profile
   ========================================================================== */
import { mountViewStyles } from '../../lib/view-styles.js';
import { mountTagPicker, mountVerticalPicker } from '../../lib/tag-picker.js';

const IIIT_ROLL_EMAIL_RE = /^([a-zA-Z]\d{6})@iiit-bh\.ac\.in$/i;

function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export default class LoginView {
  constructor({ basePath = '/', container = null, route = '/login', router = null } = {}) {
    this.basePath = String(basePath || '/').endsWith('/') ? String(basePath || '/') : `${basePath}/`;
    this.container = container || document.getElementById('app');
    this.route = route;
    this.router = router;

    this._abortController = null;
    this._unmountStyles = null;
    this._timers = [];
    this._googleLinked = false;
    this._needsOnboarding = false;
    this._draftLinks = [];
    this._verticalPicker = null;
    this._tagPicker = null;
    this._knownProfiles = null;
    this._destroyed = false;
  }

  $(sel) {
    return this.container ? this.container.querySelector(sel) : null;
  }

  async _loadKnownProfiles() {
    if (this._knownProfiles) return this._knownProfiles;
    try {
      const res = await fetch(`${this.basePath}data/profiles_sample.json`, { cache: 'no-cache' });
      if (res.ok) {
        const list = await res.json();
        if (Array.isArray(list)) {
          this._knownProfiles = list;
          return list;
        }
      }
    } catch (_) {}
    this._knownProfiles = [];
    return [];
  }

  _renderPortfolioList() {
    const listEl = this.$('#loginPortfolioList');
    if (!listEl) return;

    if (!this._draftLinks.length) {
      listEl.innerHTML = '<span class="form-hint">No portfolio links added yet. Use the fields below to add one.</span>';
      return;
    }

    listEl.innerHTML = this._draftLinks.map((item, idx) => `
      <div class="portfolio-editor-row">
        <div class="portfolio-editor-info">
          <strong>${escapeHtml(item.name)}</strong>
          <span style="color:var(--muted);font-size:0.7rem">${escapeHtml(item.link)}</span>
        </div>
        <button type="button" class="mini-remove-btn" data-remove-port="${idx}">Remove</button>
      </div>
    `).join('');
  }

  async _applyGoogleAccount(email, displayName, backendUser = null) {
    const inputName = this.$('#inputName');
    const inputStudentId = this.$('#inputStudentId');
    const studentIdHint = this.$('#studentIdHint');
    const inputEmail = this.$('#inputEmail');
    const inputBranch = this.$('#inputBranch');
    const inputDesc = this.$('#inputDesc');

    const BRANCH_CODE_MAP = {
      1: 'CSE',
      2: 'ETC',
      3: 'EEE',
      4: 'IT',
      5: 'CE',
      CSE: 'CSE',
      ETC: 'ETC',
      EEE: 'EEE',
      IT: 'IT',
      CE: 'CE',
      'COMPUTER SCIENCE & ENGG.': 'CSE',
      'ELECTRONICS & TELECOMM. ENGG.': 'ETC',
      'ELECTRICAL & ELECTRONICS ENGG.': 'EEE',
      'INFORMATION TECHNOLOGY': 'IT',
      'COMPUTER ENGG.': 'CE'
    };
    const resolveBranch = (raw, roll) => {
      const clean = String(raw || '').trim().toUpperCase();
      if (clean && BRANCH_CODE_MAP[clean]) return BRANCH_CODE_MAP[clean];
      const m = String(roll || '').trim().toUpperCase().match(/^[A-Z](\d)\d{5}$/);
      return m ? (BRANCH_CODE_MAP[m[1]] || '') : '';
    };

    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanName = String(displayName || '').trim();

    if (inputEmail) {
      inputEmail.value = cleanEmail;
      inputEmail.disabled = true;
    }
    if (inputName && cleanName) {
      inputName.value = cleanName;
    }

    const rollMatch = cleanEmail.match(IIIT_ROLL_EMAIL_RE);
    const derivedRoll = rollMatch ? rollMatch[1].toUpperCase() : '';
    if (inputStudentId) {
      if (derivedRoll) {
        inputStudentId.value = derivedRoll;
        inputStudentId.disabled = true;
        if (studentIdHint) studentIdHint.textContent = 'Auto-extracted & locked from @iiit-bh.ac.in mail';
      } else {
        inputStudentId.value = '';
        inputStudentId.disabled = false;
        if (studentIdHint) studentIdHint.textContent = 'Enter your Student ID (e.g. B126116)';
      }
    }

    if (inputBranch) {
      const autoBranch = resolveBranch(backendUser?.branch, derivedRoll);
      if (autoBranch) inputBranch.value = autoBranch;
    }

    let matched = backendUser;
    if (!matched) {
      const profiles = await this._loadKnownProfiles();
      if (this._destroyed) return;
      matched = profiles.find(p =>
        String(p.email || '').toLowerCase() === cleanEmail ||
        (derivedRoll && String(p.student_id || '').toUpperCase() === derivedRoll)
      );
    }

    if (matched) {
      if (this._verticalPicker && Array.isArray(matched.verticals)) {
        this._verticalPicker.setVerticals(matched.verticals);
        this._tagPicker?.setVerticalIds(this._verticalPicker.getVerticalIds());
      }
      if (inputDesc) {
        inputDesc.value = matched.desc || matched.description || '';
      }
      if (this._tagPicker && Array.isArray(matched.tags)) {
        this._tagPicker.setTags(matched.tags);
      }
      this._draftLinks = Array.isArray(matched.profile_link)
        ? matched.profile_link.map(l => ({ name: String(l.name || l.label || ''), link: String(l.link || l.url || '') })).filter(l => l.name && l.link)
        : [];
    } else {
      this._verticalPicker?.setVerticals([]);
      this._tagPicker?.setTags([]);
      if (inputDesc) inputDesc.value = '';
      this._draftLinks = [];
    }

    this._renderPortfolioList();
  }

  _renderSessionState() {
    const user = window.HerAuth && window.HerAuth.getUser ? window.HerAuth.getUser() : null;
    const heading = this.$('#loginHeading');
    const sub = this.$('#loginSub');
    const stepGoogle = this.$('#stepGoogle');
    const form = this.$('#onboardingForm');
    const sessionCard = this.$('#activeSessionCard');
    const sessionMeta = this.$('#sessionMeta');

    if (user && !this._needsOnboarding) {
      this.router?.navigate('/profile', true);
      return;
    } else if (this._googleLinked) {
      if (heading) heading.textContent = 'Create Student Profile';
      if (sub) sub.textContent = 'Step 2: Complete your HER Club profile details. Fields extracted from your Google mail are locked.';
      stepGoogle?.classList.add('is-hidden');
      form?.classList.remove('is-hidden');
      sessionCard?.classList.remove('is-visible');
      this._renderPortfolioList();
    } else {
      if (heading) heading.textContent = 'Member Sign In';
      if (sub) sub.textContent = 'Step 1: Sign in with your institute Google account. Step 2: Confirm your student profile details to unlock Matchmaking, Resources, Blog Editor, and your Student Profile.';
      stepGoogle?.classList.remove('is-hidden');
      form?.classList.add('is-hidden');
      sessionCard?.classList.remove('is-visible');
    }
  }

  async _refreshBackendSyncStatus() {
    const box = this.$('#backendSyncBox');
    const statusEl = this.$('#backendSyncStatus');
    const seedBtn = this.$('#btnSeedVerticals');
    if (!box || !statusEl) return;

    const hasBackend = Boolean(window.HERApi && window.HERApi.isConfigured());
    if (!hasBackend) {
      box.style.display = 'none';
      return;
    }

    box.style.display = 'flex';
    const hasJwt = Boolean(window.HerAuth && window.HerAuth.hasBackendSession && window.HerAuth.hasBackendSession());
    statusEl.textContent = 'Checking backend database...';

    try {
      const [verticals, blogsRes] = await Promise.all([
        window.HERApi.listVerticals(true, this._abortController?.signal),
        window.HERApi.listBlogs({ limit: 1 }, this._abortController?.signal)
      ]);
      if (this._destroyed) return;
      const vCount = Array.isArray(verticals) ? verticals.length : 0;
      const bCount = typeof blogsRes?.total === 'number' ? blogsRes.total : (blogsRes?.items?.length || 0);
      statusEl.textContent = `Connected: ${vCount} vertical(s) · ${bCount} blog(s) in backend DB.` +
        (hasJwt ? '' : ' Sign in with Google to obtain a JWT before pushing data.');
      if (seedBtn) {
        seedBtn.style.display = hasJwt && vCount < 7 ? 'inline-flex' : 'none';
      }
    } catch (err) {
      if (this._destroyed || err?.name === 'AbortError') return;
      statusEl.textContent = `Backend check failed: ${err.message}`;
      if (seedBtn) seedBtn.style.display = 'none';
    }
  }

  async _seedDefaultVerticals() {
    const statusEl = this.$('#backendSyncStatus');
    const seedBtn = this.$('#btnSeedVerticals');
    if (!window.HERApi?.isConfigured() || !window.HerAuth?.hasBackendSession?.()) return;

    const domains = window.HER_DOMAINS ? Object.values(window.HER_DOMAINS) : [];
    const tagMap = {
      quantum: ['Quantum Cryptography', 'IBM Qiskit', 'PQC', 'Quantum Simulation'],
      ai_vision: ['Computer Vision', 'Deep Learning', 'Image Fusion'],
      remote_sensing: ['Remote Sensing', 'Satellite Data', 'Disaster'],
      hardware_security: ['Hardware Security', 'PUFs', 'Side-channel', 'TRNG', 'Hardware Trojans'],
      nanoelectronics_vlsi: ['VLSI', 'Chip Design', 'AI Hardware', '2D Materials'],
      spintronics: ['Spintronics', 'MRAM', 'Quantum Materials', 'Spin Logic'],
      robotics: ['Robotics', 'ROS2', 'SLAM', 'Autonomous Systems', 'Aerial']
    };

    if (seedBtn) seedBtn.disabled = true;
    let createdCount = 0;
    let skippedCount = 0;

    for (const d of domains) {
      if (this._destroyed) return;
      const payload = {
        name: String(d.heading || d.shortLabel || d.slug).replace(/&amp;/g, '&'),
        gradient: String(d.gradient || 'var(--g-h)'),
        icon_name: String(d.icon || 'bi-cpu'),
        lead: String(d.kicker || 'HER Club Coordinator').replace(/^Lead:\s*/i, ''),
        lead_profile: null,
        description: String(d.overview || 'HER Club research vertical.'),
        tags: tagMap[d.slug] || [d.shortLabel || d.slug]
      };
      try {
        await window.HERApi.createVertical(payload, this._abortController?.signal);
        createdCount++;
      } catch (err) {
        if (err && err.status === 409) {
          skippedCount++;
        } else {
          if (statusEl) statusEl.textContent = `Error seeding "${payload.name}": ${err.message}`;
          if (seedBtn) seedBtn.disabled = false;
          return;
        }
      }
    }

    if (seedBtn) seedBtn.disabled = false;
    if (statusEl) statusEl.textContent = `Seeded ${createdCount} vertical(s) (${skippedCount} already existed).`;
    await this._refreshBackendSyncStatus();
  }

  async _waitForGoogleIdentity(timeoutMs = 4000) {
    const start = Date.now();
    while (!this._destroyed && Date.now() - start < timeoutMs) {
      if (window.google?.accounts?.id) return true;
      await new Promise(r => setTimeout(r, 120));
    }
    return Boolean(window.google?.accounts?.id);
  }

  async _handleGoogleCredential(idToken) {
    const googleAuthErr = this.$('#googleAuthError');
    const googleBadgeText = this.$('#googleConnectedText');
    googleAuthErr?.classList.remove('is-visible');
    this._authInProgress = true;
    try {
      const user = await window.HerAuth.loginWithGoogleToken(idToken);
      if (this._destroyed) return;

      const hasBackendDetails = Boolean(
        user &&
        (String(user.desc || user.description || '').trim() ||
         (Array.isArray(user.verticals) && user.verticals.length))
      );
      if (!hasBackendDetails) {
        this._needsOnboarding = true;
        this._googleLinked = true;
        await this._applyGoogleAccount(user?.email || '', user?.name || '', user);
        if (this._destroyed) return;
        if (googleBadgeText && user?.email) {
          googleBadgeText.textContent = `Connected as ${user.email}`;
        }
        this._renderSessionState();
      } else {
        this._needsOnboarding = false;
        this.router?.navigate('/profile', true);
      }
    } catch (err) {
      if (!this._destroyed && googleAuthErr) {
        googleAuthErr.textContent = (err && err.message) || 'Backend authentication failed.';
        googleAuthErr.classList.add('is-visible');
      }
    } finally {
      this._authInProgress = false;
    }
  }

  async init() {
    this._destroyed = false;
    this._abortController = new AbortController();
    const { signal } = this._abortController;

    this._unmountStyles = await mountViewStyles(this.basePath, 'styles/login.css', 'login');
    if (this._destroyed) return;

    this.router?.hydrateLinks(this.container);

    const googleBtn = this.$('#googleSignInBtn');
    const switchGoogleBtn = this.$('#switchGoogleBtn');
    const googleChooserBackdrop = this.$('#googleChooserBackdrop');
    const closeGoogleChooserBtn = this.$('#closeGoogleChooserBtn');
    const googleBadgeText = this.$('#googleConnectedText');
    const form = this.$('#onboardingForm');
    const errorBox = this.$('#formError');
    const sessionLogoutBtn = this.$('#sessionLogoutBtn');
    const addPortBtn = this.$('#btnAddLoginPort');
    const portfolioList = this.$('#loginPortfolioList');

    const openChooser = () => googleChooserBackdrop?.classList.add('open');
    const closeChooser = () => googleChooserBackdrop?.classList.remove('open');
    const googleAuthErr = this.$('#googleAuthError');
    const gisWrap = this.$('#gisButtonWrap');
    const gisConfigHint = this.$('#gisConfigHint');
    const tokenAuthDetails = this.$('#tokenAuthDetails');
    const tokenInput = this.$('#googleTokenInput');
    const verifyTokenBtn = this.$('#btnVerifyToken');
    const googleBtnLabel = this.$('#googleSignInBtnLabel');

    // Configure live Google Identity Services or Token / Offline Demo UI
    const clientId = window.HERApi && window.HERApi.getGoogleClientId ? window.HERApi.getGoogleClientId() : '';
    const hasBackend = Boolean(window.HERApi && window.HERApi.isConfigured());

    if (hasBackend) {
      if (tokenAuthDetails) tokenAuthDetails.style.display = 'none';
      if (clientId) {
        if (googleBtn) googleBtn.style.display = 'none';
        const gisReady = await this._waitForGoogleIdentity(4500);
        if (this._destroyed) return;
        if (gisReady && gisWrap) {
          window.google.accounts.id.initialize({
            client_id: clientId,
            hosted_domain: 'iiit-bh.ac.in',
            auto_select: false,
            callback: response => this._handleGoogleCredential(response.credential)
          });
          const gisWidth = Math.max(220, Math.min(350, Math.floor(gisWrap.clientWidth || (window.innerWidth - 56))));
          window.google.accounts.id.renderButton(gisWrap, {
            theme: 'outline',
            size: 'large',
            width: gisWidth,
            text: 'signin_with'
          });
        } else if (gisConfigHint) {
          gisConfigHint.style.display = 'block';
          gisConfigHint.textContent = 'Google Sign-In failed to load. Please check your internet connection or disable ad-blockers for accounts.google.com.';
        }
      } else {
        if (gisConfigHint) gisConfigHint.style.display = 'block';
        if (googleBtnLabel) googleBtnLabel.textContent = 'Offline Demo Sign-In (No Backend JWT)';
      }
    }

    verifyTokenBtn?.addEventListener('click', async () => {
      const tok = String(tokenInput?.value || '').trim();
      if (!tok) {
        if (googleAuthErr) {
          googleAuthErr.textContent = 'Paste a valid Google OAuth id_token first.';
          googleAuthErr.classList.add('is-visible');
        }
        return;
      }
      verifyTokenBtn.disabled = true;
      await this._handleGoogleCredential(tok);
      verifyTokenBtn.disabled = false;
    }, { signal });

    this.$('#btnSeedVerticals')?.addEventListener('click', () => this._seedDefaultVerticals(), { signal });
    this.$('#btnRefreshBackendStatus')?.addEventListener('click', () => this._refreshBackendSyncStatus(), { signal });

    googleBtn?.addEventListener('click', openChooser, { signal });
    closeGoogleChooserBtn?.addEventListener('click', closeChooser, { signal });
    googleChooserBackdrop?.addEventListener('click', e => {
      if (e.target === googleChooserBackdrop) closeChooser();
    }, { signal });

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') closeChooser();
    }, { signal });

    this.container?.querySelectorAll('.google-account-option').forEach(btn => {
      btn.addEventListener('click', () => {
        const email = btn.getAttribute('data-g-email') || '';
        const displayName = btn.getAttribute('data-g-name') || '';
        closeChooser();
        if (googleBtn) {
          googleBtn.disabled = true;
          const sp = googleBtn.querySelector('span');
          if (sp) sp.textContent = 'Signing in with Google...';
        }
        const tId = setTimeout(async () => {
          if (this._destroyed) return;
          if (googleBtn) {
            googleBtn.disabled = false;
            const sp = googleBtn.querySelector('span');
            if (sp) sp.textContent = 'Continue with Google';
          }
          this._googleLinked = true;
          await this._applyGoogleAccount(email, displayName);
          if (this._destroyed) return;
          if (googleBadgeText) googleBadgeText.textContent = `Connected as ${email}`;
          this._renderSessionState();
          const inputStudentId = this.$('#inputStudentId');
          const inputName = this.$('#inputName');
          (inputStudentId && inputStudentId.disabled ? inputName : inputStudentId)?.focus();
        }, 220);
        this._timers.push(tId);
      }, { signal });
    });

    switchGoogleBtn?.addEventListener('click', () => {
      this._googleLinked = false;
      errorBox?.classList.remove('is-visible');
      this._renderSessionState();
    }, { signal });

    const existingSession = window.HerAuth && window.HerAuth.getUser ? window.HerAuth.getUser() : null;
    if (existingSession && !this._needsOnboarding) {
      this.router?.navigate('/profile', false);
      return;
    }

    this._tagPicker = mountTagPicker(this.$('#loginTagPicker'), {
      signal,
      initialTags: []
    });
    this._verticalPicker = mountVerticalPicker(this.$('#loginVerticalPicker'), {
      signal,
      initialVerticals: [],
      onChange: (_verts, vertIds) => {
        this._tagPicker?.setVerticalIds(vertIds);
      }
    });

    const portLabelSelect = this.$('#newPortLabelSelect');
    const portLabelCustom = this.$('#newPortLabelCustom');
    const resolvePortLabel = () => {
      const sel = String(portLabelSelect?.value || '').trim();
      return sel === '__custom__' ? String(portLabelCustom?.value || '').trim() : sel;
    };
    portLabelSelect?.addEventListener('change', () => {
      if (!portLabelCustom) return;
      const isCustom = portLabelSelect.value === '__custom__';
      portLabelCustom.style.display = isCustom ? 'block' : 'none';
      if (isCustom) portLabelCustom.focus();
    }, { signal });

    addPortBtn?.addEventListener('click', () => {
      const urlEl = this.$('#newPortUrl');
      const name = resolvePortLabel();
      const link = String(urlEl?.value || '').trim();
      if (!name || !link) return;
      this._draftLinks.push({ name, link });
      if (portLabelCustom) portLabelCustom.value = '';
      if (urlEl) urlEl.value = '';
      this._renderPortfolioList();
    }, { signal });

    portfolioList?.addEventListener('click', e => {
      const rmBtn = e.target.closest('[data-remove-port]');
      if (!rmBtn) return;
      const idx = Number(rmBtn.getAttribute('data-remove-port'));
      if (!Number.isNaN(idx)) {
        this._draftLinks.splice(idx, 1);
        this._renderPortfolioList();
      }
    }, { signal });

    form?.addEventListener('submit', async e => {
      e.preventDefault();
      errorBox?.classList.remove('is-visible');

      const name = String(this.$('#inputName')?.value || '').trim();
      const studentId = String(this.$('#inputStudentId')?.value || '').trim().toUpperCase();
      const email = String(this.$('#inputEmail')?.value || '').trim();
      const verticals = this._verticalPicker ? this._verticalPicker.getVerticals() : [];
      const desc = String(this.$('#inputDesc')?.value || '').trim();
      const tags = this._tagPicker ? this._tagPicker.getTags() : [];

      // Flush any unsaved inline link input automatically if both filled
      const pendingLabel = resolvePortLabel();
      const pendingUrl = String(this.$('#newPortUrl')?.value || '').trim();
      if (pendingLabel && pendingUrl) {
        this._draftLinks.push({ name: pendingLabel, link: pendingUrl });
        if (portLabelCustom) portLabelCustom.value = '';
        if (this.$('#newPortUrl')) this.$('#newPortUrl').value = '';
      }

      if (!name || !email || !studentId || !desc) {
        if (errorBox) {
          errorBox.textContent = 'Please complete your Full Name, Student ID, Email, and Bio.';
          errorBox.classList.add('is-visible');
        }
        return;
      }

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        if (errorBox) {
          errorBox.textContent = 'Please sign in with a valid @iiit-bh.ac.in Google account.';
          errorBox.classList.add('is-visible');
        }
        return;
      }

      const normalizedLinks = this._draftLinks
        .map(item => {
          const n = String(item.name || '').trim();
          let l = String(item.link || '').trim();
          if (l && !/^https?:\/\//i.test(l)) l = `https://${l}`;
          return { name: n, link: l };
        })
        .filter(item => item.name && item.link);

      const existingUser = window.HerAuth && window.HerAuth.getUser ? window.HerAuth.getUser() : null;
      let payload = {
        ...(existingUser && typeof existingUser === 'object' ? existingUser : {}),
        id: (existingUser && existingUser.id) || ('usr_' + studentId.toLowerCase()),
        name,
        student_id: studentId,
        email,
        branch: String(this.$('#inputBranch')?.value || '').trim(),
        verticals: verticals.length ? verticals : ['HER Club Member'],
        tags,
        desc,
        bio: desc,
        profile_link: normalizedLinks
      };

      const submitBtn = form.querySelector('button[type="submit"]');
      if (window.HERApi && window.HERApi.isConfigured() && window.HerAuth && window.HerAuth.hasBackendSession && window.HerAuth.hasBackendSession()) {
        if (submitBtn) submitBtn.disabled = true;
        try {
          const updated = await window.HERApi.updateMe({
            name,
            branch: String(this.$('#inputBranch')?.value || '').trim() || null,
            desc: desc || null,
            verticals: verticals.length ? verticals : null,
            tags: tags.length ? tags : null,
            profile_link: normalizedLinks.length ? normalizedLinks : null
          }, signal);
          if (this._destroyed) return;
          if (updated && typeof updated === 'object') {
            payload = { ...updated, provider: 'google-backend' };
          }
        } catch (err) {
          if (this._destroyed || err?.name === 'AbortError') return;
          if (errorBox) {
            errorBox.textContent = (err && err.message) || 'Could not save profile to backend.';
            errorBox.classList.add('is-visible');
          }
          if (submitBtn) submitBtn.disabled = false;
          return;
        } finally {
          if (submitBtn) submitBtn.disabled = false;
        }
      }

      this._needsOnboarding = false;
      if (window.HerAuth && typeof window.HerAuth.login === 'function') {
        window.HerAuth.login(payload);
      }

      if (this.router) {
        this.router.navigate('/profile', true);
      }
    }, { signal });

    sessionLogoutBtn?.addEventListener('click', () => {
      this._googleLinked = false;
      this._draftLinks = [];
      window.HerAuth?.logout();
      this._renderSessionState();
    }, { signal });

    const onAuthChanged = () => {
      if (!this._destroyed && !this._authInProgress) this._renderSessionState();
    };
    window.addEventListener('herclub:auth-changed', onAuthChanged, { signal });
    window.addEventListener('her-auth-change', onAuthChanged, { signal });

    this._renderSessionState();
  }

  destroy() {
    this._destroyed = true;
    if (this._abortController) {
      this._abortController.abort();
      this._abortController = null;
    }
    this._timers.forEach(id => clearTimeout(id));
    this._timers = [];
    if (typeof this._unmountStyles === 'function') {
      this._unmountStyles();
      this._unmountStyles = null;
    }
  }
}
