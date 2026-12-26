/* ==========================================================================
   HER Club · Student Profile View (views/profile/script.js)
   Supports /profile (own profile, requires auth) & /profile/:studentId.
   Hides owner actions (Write New Blog, Edit Profile, Logout) on other profiles.
   ========================================================================== */
import { mountViewStyles } from '../../lib/view-styles.js';
import { mountTagPicker, mountVerticalPicker } from '../../lib/tag-picker.js';
import { showAlertModal } from '../../lib/dialog.js';

const IIIT_ROLL_EMAIL_RE = /^([a-zA-Z]\d{6})@iiit-bh\.ac\.in$/i;

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getInitials(fullName) {
  if (!fullName) return 'HC';
  return fullName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase() || '')
    .join('') || 'HC';
}

const BRANCH_CODE_MAP = {
  1: 'Computer Science & Engg.',
  2: 'Electronics & Telecomm. Engg.',
  3: 'Electrical & Electronics Engg.',
  4: 'Information Technology',
  5: 'Computer Engg.',
  CSE: 'Computer Science & Engg.',
  ETC: 'Electronics & Telecomm. Engg.',
  EEE: 'Electrical & Electronics Engg.',
  IT: 'Information Technology',
  CE: 'Computer Engg.'
};

const BRANCH_SHORT_MAP = {
  1: 'CSE',
  2: 'ETC',
  3: 'EEE',
  4: 'IT',
  5: 'CE',
  'COMPUTER SCIENCE & ENGG.': 'CSE',
  'ELECTRONICS & TELECOMM. ENGG.': 'ETC',
  'ELECTRICAL & ELECTRONICS ENGG.': 'EEE',
  'INFORMATION TECHNOLOGY': 'IT',
  'COMPUTER ENGG.': 'CE'
};

function toBranchCode(raw) {
  const clean = String(raw || '').trim().toUpperCase();
  if (!clean) return '';
  if (['CSE', 'ETC', 'EEE', 'IT', 'CE'].includes(clean)) return clean;
  return BRANCH_SHORT_MAP[clean] || '';
}

function normalizeBranchName(raw) {
  const clean = String(raw || '').trim();
  if (!clean) return '';
  return BRANCH_CODE_MAP[clean.toUpperCase()] || clean;
}

function parseStudentID(studentId) {
  if (!studentId) return null;
  const courseMap = { B: 'B.Tech' };
  const match = String(studentId).trim().toUpperCase().match(/^([a-zA-Z])(\d)(\d{2})(\d{3})$/);
  if (!match) return null;
  const [, courseCode, branchCode, batchYr, rollNo] = match;
  const startYear = 2000 + parseInt(batchYr, 10);
  const endYear = startYear + 4;
  return {
    course: courseMap[courseCode] || courseCode,
    branch: BRANCH_CODE_MAP[branchCode] || branchCode,
    batch: `Batch of ${endYear} (${startYear}–${endYear})`,
    rollNo
  };
}

export default class ProfileView {
  constructor({ basePath = '/', container = null, route = '/profile', params = {}, router = null } = {}) {
    this.basePath = String(basePath || '/').endsWith('/') ? String(basePath || '/') : `${basePath}/`;
    this.container = container || document.getElementById('app');
    this.route = route;
    this.params = params || {};
    this.router = router;

    this._abortController = null;
    this._unmountStyles = null;
    this._blogFeed = null;
    this._profileState = {};
    this._draftLinks = [];
    this._verticalPicker = null;
    this._tagPicker = null;
    this._isOwnProfile = true;
    this._destroyed = false;
  }

  $(sel) {
    return this.container ? this.container.querySelector(sel) : null;
  }

  _getAuthUser() {
    if (window.HerAuth && typeof window.HerAuth.getUser === 'function') {
      return window.HerAuth.getUser();
    }
    try {
      const raw = localStorage.getItem('herclub_user') || localStorage.getItem('her-auth-user');
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  _syncOwnerActionsVisibility() {
    const actionsWrap = this.$('#heroOwnerActions');
    const sideCol = this.$('#heroSideActions');
    if (!actionsWrap) return;

    if (this._isOwnProfile) {
      actionsWrap.style.display = '';
      actionsWrap.removeAttribute('aria-hidden');
      if (sideCol) sideCol.style.display = '';
    } else {
      actionsWrap.style.display = 'none';
      actionsWrap.setAttribute('aria-hidden', 'true');
      if (sideCol) sideCol.style.display = 'none';
    }
  }

  _renderProfile() {
    const p = this._profileState;
    if (!p || !p.name) return;

    document.title = `${p.name} (${p.student_id || 'Profile'}) · HER Club`;
    if (this.$('#viewAvatar')) this.$('#viewAvatar').textContent = getInitials(p.name);
    if (this.$('#viewName')) this.$('#viewName').textContent = p.name;
    if (this.$('#viewId')) this.$('#viewId').textContent = p.student_id || '';
    if (this.$('#viewDesignation')) {
      this.$('#viewDesignation').textContent = (p.verticals || []).join(' · ') || 'Member';
    }
    if (this.$('#viewBio')) {
      this.$('#viewBio').textContent = p.desc || 'No bio added yet. Click Edit Profile to write something about yourself.';
    }
    if (this.$('#viewEmail')) this.$('#viewEmail').textContent = p.email || 'Not provided';

    const parsed = parseStudentID(p.student_id);
    if (this.$('#viewBranch')) this.$('#viewBranch').textContent = normalizeBranchName(p.branch) || (parsed ? parsed.branch : 'Invalid ID Format');
    if (this.$('#viewBatch')) this.$('#viewBatch').textContent = parsed ? parsed.batch : 'Invalid ID Format';

    const portfolioEl = this.$('#viewPortfolioLinks');
    if (portfolioEl) {
      const links = p.profile_link || [];
      portfolioEl.innerHTML = links.length
        ? links.map(item => `
            <a href="${escapeHtml(item.link)}" target="_blank" rel="noopener noreferrer" class="portfolio-inline-link">
              <span style="display:flex;align-items:center;gap:0.35rem"><i class="bi bi-link" aria-hidden="true"></i> ${escapeHtml(item.name)}</span>
              <i class="bi bi-arrow-up-right" style="color:var(--muted)" aria-hidden="true"></i>
            </a>
          `).join('')
        : '<span class="empty-state-note" style="padding:0.25rem 0.45rem;">No links added.</span>';
    }

    const tagsEl = this.$('#viewTags');
    if (tagsEl) {
      tagsEl.innerHTML = (p.tags || []).length
        ? p.tags.map(tag => `<span>${escapeHtml(tag)}</span>`).join('')
        : '<p class="empty-state-note">No tags added yet.</p>';
    }

    const articlesEl = this.$('#viewArticles');
    const isBackendFeed = Boolean(window.HERApi && window.HERApi.isConfigured());
    const authorId = isBackendFeed
      ? (p.id || p.student_id)
      : (p.studentId || p.student_id || p.id);
    if (articlesEl && authorId && window.BlogFeed) {
      if (!this._blogFeed) {
        this._blogFeed = new window.BlogFeed(articlesEl, {
          autoLoad: false,
          limit: 5,
          pagination: true,
          basePath: this.basePath
        });
      }
      this._blogFeed.load({ authorId });
    } else if (articlesEl) {
      articlesEl.innerHTML = '<p class="empty-state-note">No blog articles published yet.</p>';
    }
  }

  _renderModalPortfolioList() {
    const list = this.$('#modalPortfolioList');
    if (!list) return;
    list.innerHTML = this._draftLinks.length
      ? this._draftLinks.map((item, idx) => `
          <div class="portfolio-editor-row">
            <div class="portfolio-editor-info">
              <strong>${escapeHtml(item.name)}</strong>
              <span style="color:var(--muted);font-size:0.7rem">${escapeHtml(item.link)}</span>
            </div>
            <button type="button" class="mini-remove-btn" data-remove-port="${idx}">Remove</button>
          </div>
        `).join('')
      : '<p class="empty-state-note">No links added yet. Use the form below to add one.</p>';
  }

  _openEditModal() {
    if (!this._isOwnProfile || !this._profileState.name) return;
    const inputName = this.$('#inputName');
    const inputId = this.$('#inputId');
    const inputEmail = this.$('#inputEmail');
    const inputDesc = this.$('#inputDesc');
    const idHint = this.$('#editStudentIdHint');

    const cleanEmail = String(this._profileState.email || '').trim().toLowerCase();
    const rollMatch = cleanEmail.match(IIIT_ROLL_EMAIL_RE);

    if (inputName) inputName.value = this._profileState.name || '';
    if (inputEmail) {
      inputEmail.value = this._profileState.email || '';
      inputEmail.disabled = true;
    }
    const inputBranch = this.$('#inputBranch');
    if (inputBranch) {
      const parsedCode = toBranchCode(parseStudentID(this._profileState.student_id)?.branch);
      const resolvedCode = toBranchCode(this._profileState.branch) || parsedCode;
      if (resolvedCode) inputBranch.value = resolvedCode;
    }
    if (inputId) {
      if (rollMatch) {
        inputId.value = rollMatch[1].toUpperCase();
        inputId.disabled = true;
        if (idHint) idHint.textContent = 'Auto-extracted & locked from @iiit-bh.ac.in mail';
      } else {
        inputId.value = this._profileState.student_id || '';
        inputId.disabled = false;
        if (idHint) idHint.textContent = 'Format: e.g. B126116';
      }
    }
    this._verticalPicker?.setVerticals(this._profileState.verticals || []);
    if (inputDesc) inputDesc.value = this._profileState.desc || '';
    this._tagPicker?.setVerticalIds(this._verticalPicker ? this._verticalPicker.getVerticalIds() : []);
    this._tagPicker?.setTags(this._profileState.tags || []);

    this._draftLinks = (this._profileState.profile_link || []).map(p => ({ ...p }));
    this._renderModalPortfolioList();

    this.$('#editModalBackdrop')?.classList.add('open');
    this.$('#editProfileModal')?.classList.add('open');
  }

  _closeEditModal() {
    this.$('#editModalBackdrop')?.classList.remove('open');
    this.$('#editProfileModal')?.classList.remove('open');
  }

  async _loadProfileData() {
    const requestedId = String(this.params?.studentId || '').trim().toUpperCase();
    const authUser = this._getAuthUser();

    if (!requestedId && !authUser) {
      this.router?.navigate('/', false);
      return;
    }

    if (requestedId) {
      const authStudentId = authUser && authUser.student_id ? String(authUser.student_id).toUpperCase() : '';
      const authUid = authUser && authUser.id ? String(authUser.id).toUpperCase() : '';
      this._isOwnProfile = Boolean(authUser && (requestedId === authStudentId || requestedId === authUid));
    } else {
      this._isOwnProfile = true;
    }

    if (!this._isOwnProfile && requestedId) {
      let foundProfile = null;

      if (window.HERApi && window.HERApi.isConfigured()) {
        // 0. If signed in, try dedicated GET /api/users/{student_id} first
        if (window.HerAuth && window.HerAuth.hasBackendSession && window.HerAuth.hasBackendSession()) {
          try {
            const pub = await window.HERApi.getUserByStudentId(requestedId, this._abortController?.signal);
            if (this._destroyed) return;
            if (pub && pub.student_id) {
              foundProfile = {
                id: pub.id,
                name: pub.name || `HER Club Member (${pub.student_id})`,
                email: `${String(pub.student_id).toLowerCase()}@iiit-bh.ac.in`,
                student_id: pub.student_id,
                desc: pub.desc || 'HER Club student researcher at IIIT Bhubaneswar.',
                profile_link: Array.isArray(pub.profile_link) ? pub.profile_link : [],
                tags: Array.isArray(pub.tags) ? pub.tags : [],
                verticals: Array.isArray(pub.verticals) && pub.verticals.length ? pub.verticals : ['HER Club Member']
              };
            }
          } catch (err) {
            if (err && err.name === 'AbortError') return;
            console.warn(`[HER Club] Could not fetch GET /api/users/${requestedId}:`, err?.message || err);
          }
        }

        // 1. Fallback: try matching from live backend blogs to resolve real author id, name & tags
        if (!foundProfile) {
          try {
            const blogRes = await window.HERApi.listBlogs({ limit: 50 }, this._abortController?.signal);
          if (this._destroyed) return;
          const items = Array.isArray(blogRes?.items) ? blogRes.items : [];
          const matchedBlog = items.find(b => b.author && (
            String(b.author.student_id || '').toUpperCase() === requestedId ||
            String(b.author.id || '').toUpperCase() === requestedId
          ));
          if (matchedBlog && matchedBlog.author) {
            const sid = String(matchedBlog.author.student_id || requestedId).toUpperCase();
            foundProfile = {
              id: matchedBlog.author.id,
              name: matchedBlog.author.name || `HER Club Member (${sid})`,
              email: `${sid.toLowerCase()}@iiit-bh.ac.in`,
              student_id: sid,
              desc: 'HER Club student researcher at IIIT Bhubaneswar.',
              profile_link: [],
              tags: Array.isArray(matchedBlog.tags) ? [...matchedBlog.tags] : [],
              verticals: ['HER Club Member']
            };
          }
          } catch (err) {
            if (err && err.name === 'AbortError') return;
          }
        }

        // 2. If still not found, enrich from public GET /api/verticals/{id}/students
        if (!foundProfile) {
          try {
            const verticals = await window.HERApi.listVerticals(false, this._abortController?.signal);
            if (this._destroyed) return;
            for (const v of (Array.isArray(verticals) ? verticals : [])) {
              const students = await window.HERApi.listVerticalStudents(v.id, this._abortController?.signal);
              if (this._destroyed) return;
              const match = (Array.isArray(students) ? students : []).find(s =>
                String(s.student_id || '').toUpperCase() === requestedId ||
                String(s.id || '').toUpperCase() === requestedId
              );
              if (match) {
                foundProfile = {
                  ...(foundProfile || {}),
                  id: match.id,
                  name: match.name || foundProfile?.name || `HER Club Member (${requestedId})`,
                  email: match.email || foundProfile?.email || `${requestedId.toLowerCase()}@iiit-bh.ac.in`,
                  student_id: match.student_id || requestedId,
                  desc: foundProfile?.desc || 'HER Club student researcher at IIIT Bhubaneswar.',
                  profile_link: foundProfile?.profile_link || [],
                  tags: Array.isArray(match.tags) && match.tags.length ? match.tags : (foundProfile?.tags || []),
                  verticals: Array.isArray(match.verticals) && match.verticals.length ? match.verticals : (foundProfile?.verticals || ['HER Club Member'])
                };
                break;
              }
            }
          } catch (err) {
            if (err && err.name === 'AbortError') return;
          }
        }

        if (!foundProfile) {
          console.warn(`[HER Club] Backend has no public GET /api/users/${requestedId} endpoint and no matching vertical/blog record — checking sample profiles.`);
        }
      }

      if (!foundProfile) {
        try {
          const res = await fetch(`${this.basePath}data/profiles_sample.json`, { cache: 'no-cache' });
          if (res.ok) {
            const list = await res.json();
            if (Array.isArray(list)) {
              foundProfile = list.find(p =>
                String(p.student_id || '').toUpperCase() === requestedId ||
                String(p.id || '').toUpperCase() === requestedId
              ) || null;
            }
          }
        } catch (_) {}
      }

      if (this._destroyed) return;

      if (foundProfile) {
        this._profileState = structuredClone(foundProfile);
      } else {
        this._profileState = {
          id: 'usr_' + requestedId.toLowerCase(),
          name: `HER Club Member (${requestedId})`,
          email: `${requestedId.toLowerCase()}@iiit-bh.ac.in`,
          student_id: requestedId,
          desc: 'HER Club student researcher at IIIT Bhubaneswar.',
          profile_link: [],
          tags: [],
          verticals: ['HER Club Member']
        };
        try {
          const blogsRes = await fetch(`${this.basePath}data/blogs_sample.json`, { cache: 'no-cache' });
          if (blogsRes.ok) {
            const allBlogs = await blogsRes.json();
            const matched = Array.isArray(allBlogs)
              ? allBlogs.find(b => b.author && (
                  String(b.author.student_id || '').toUpperCase() === requestedId ||
                  String(b.author.id || '').toUpperCase() === requestedId
                ))
              : null;
            if (matched && matched.author) {
              this._profileState.name = matched.author.name || this._profileState.name;
              this._profileState.student_id = matched.author.student_id || this._profileState.student_id;
              this._profileState.email = `${(this._profileState.student_id || requestedId).toLowerCase()}@iiit-bh.ac.in`;
              this._profileState.tags = Array.isArray(matched.tags) ? [...matched.tags] : [];
              this._profileState.verticals = matched.vertical
                ? [matched.vertical.replace(/_/g, ' ').toUpperCase()]
                : this._profileState.verticals;
            }
          }
        } catch (_) {}
      }

      if (this._destroyed) return;
      this._syncOwnerActionsVisibility();
      this._renderProfile();
      return;
    }

    // Own profile: fetch live profile from GET /api/auth/me when backend + token exist
    let liveUser = authUser;
    if (window.HERApi && window.HERApi.isConfigured() && window.HerAuth && window.HerAuth.getToken()) {
      liveUser = await window.HerAuth.refreshMe();
      if (this._destroyed) return;
      if (!liveUser) {
        this.router?.navigate('/', false);
        return;
      }
    }

    this._profileState = {
      id: '',
      name: '',
      email: '',
      student_id: '',
      desc: '',
      profile_link: [],
      tags: [],
      verticals: []
    };

    if (liveUser && liveUser.email) {
      if (liveUser.id) this._profileState.id = liveUser.id;
      if (liveUser.name) this._profileState.name = liveUser.name;
      if (liveUser.email) this._profileState.email = liveUser.email;
      if (liveUser.student_id) this._profileState.student_id = liveUser.student_id;
      this._profileState.desc = String(liveUser.desc || liveUser.bio || '');
      if (Array.isArray(liveUser.verticals)) this._profileState.verticals = liveUser.verticals;
      if (Array.isArray(liveUser.tags)) this._profileState.tags = liveUser.tags;
      if (Array.isArray(liveUser.profile_link)) this._profileState.profile_link = liveUser.profile_link;
    }

    this._syncOwnerActionsVisibility();
    this._renderProfile();
  }

  async init() {
    this._destroyed = false;
    this._abortController = new AbortController();
    const { signal } = this._abortController;

    this._unmountStyles = await mountViewStyles(
      this.basePath,
      ['styles/profile.css', 'components/blog_feed.css'],
      'profile'
    );
    if (this._destroyed) return;

    this.router?.hydrateLinks(this.container);

    this.$('#btnEditProfile')?.addEventListener('click', () => this._openEditModal(), { signal });
    this.$('#btnCloseEditModal')?.addEventListener('click', () => this._closeEditModal(), { signal });
    this.$('#btnCancelEditModal')?.addEventListener('click', () => this._closeEditModal(), { signal });
    this.$('#editModalBackdrop')?.addEventListener('click', () => this._closeEditModal(), { signal });

    this.$('#btnProfileLogout')?.addEventListener('click', () => {
      this._closeEditModal();
      window.HerAuth?.logout();
      this.router?.navigate('/', true);
    }, { signal });

    this._tagPicker = mountTagPicker(this.$('#editTagPicker'), {
      signal,
      initialTags: []
    });
    this._verticalPicker = mountVerticalPicker(this.$('#editVerticalPicker'), {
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

    this.$('#btnAddPortLink')?.addEventListener('click', () => {
      const urlEl = this.$('#newPortUrl');
      const name = resolvePortLabel();
      const link = String(urlEl?.value || '').trim();
      if (!name || !link) return;
      this._draftLinks.push({ name, link });
      if (portLabelCustom) portLabelCustom.value = '';
      if (urlEl) urlEl.value = '';
      this._renderModalPortfolioList();
    }, { signal });

    this.$('#modalPortfolioList')?.addEventListener('click', e => {
      const rmBtn = e.target.closest('[data-remove-port]');
      if (!rmBtn) return;
      const idx = Number(rmBtn.getAttribute('data-remove-port'));
      if (!Number.isNaN(idx)) {
        this._draftLinks.splice(idx, 1);
        this._renderModalPortfolioList();
      }
    }, { signal });

    this.$('#editProfileForm')?.addEventListener('submit', async e => {
      e.preventDefault();
      if (!this._isOwnProfile) return;

      const pendingLabel = resolvePortLabel();
      const pendingUrl = String(this.$('#newPortUrl')?.value || '').trim();
      if (pendingLabel && pendingUrl) {
        this._draftLinks.push({ name: pendingLabel, link: pendingUrl });
        if (portLabelCustom) portLabelCustom.value = '';
        if (this.$('#newPortUrl')) this.$('#newPortUrl').value = '';
      }

      const nextName = String(this.$('#inputName')?.value || '').trim();
      const nextStudentId = String(this.$('#inputId')?.value || '').trim().toUpperCase();
      const nextEmail = String(this.$('#inputEmail')?.value || '').trim();
      const nextBranch = String(this.$('#inputBranch')?.value || '').trim();
      const nextVerticals = this._verticalPicker ? this._verticalPicker.getVerticals() : [];
      const nextDesc = String(this.$('#inputDesc')?.value || '').trim();
      const nextTags = this._tagPicker ? this._tagPicker.getTags() : [];
      const normalizedLinks = this._draftLinks
        .map(item => {
          const n = String(item.name || '').trim();
          let l = String(item.link || '').trim();
          if (l && !/^https?:\/\//i.test(l)) l = `https://${l}`;
          return { name: n, link: l };
        })
        .filter(item => item.name && item.link);

      const editForm = this.$('#editProfileForm');
      const submitBtn = editForm?.querySelector('button[type="submit"]');
      let backendUpdated = null;

      if (window.HERApi && window.HERApi.isConfigured() && window.HerAuth && window.HerAuth.hasBackendSession && window.HerAuth.hasBackendSession()) {
        if (submitBtn) submitBtn.disabled = true;
        try {
          backendUpdated = await window.HERApi.updateMe({
            name: nextName || undefined,
            branch: nextBranch || null,
            desc: nextDesc || null,
            verticals: nextVerticals.length ? nextVerticals : null,
            tags: nextTags.length ? nextTags : null,
            profile_link: normalizedLinks.length ? normalizedLinks : null
          }, signal);
          if (this._destroyed) return;
        } catch (err) {
          if (this._destroyed || err?.name === 'AbortError') return;
          if (submitBtn) submitBtn.disabled = false;
          await showAlertModal({
            title: 'Profile Update Failed',
            message: (err && err.message) || 'Could not update profile on backend.',
            danger: true
          });
          return;
        } finally {
          if (submitBtn) submitBtn.disabled = false;
        }
      }

      this._profileState.name = backendUpdated?.name ?? nextName;
      this._profileState.student_id = backendUpdated?.student_id ?? nextStudentId;
      this._profileState.email = backendUpdated?.email ?? nextEmail;
      this._profileState.branch = backendUpdated?.branch ?? nextBranch;
      this._profileState.verticals = Array.isArray(backendUpdated?.verticals) ? backendUpdated.verticals : nextVerticals;
      this._profileState.desc = backendUpdated?.desc ?? nextDesc;
      this._profileState.tags = Array.isArray(backendUpdated?.tags) ? backendUpdated.tags : nextTags;
      this._profileState.profile_link = Array.isArray(backendUpdated?.profile_link) ? backendUpdated.profile_link : normalizedLinks;

      this._renderProfile();
      this._closeEditModal();

      const authUser = this._getAuthUser();
      if (authUser && window.HerAuth && typeof window.HerAuth.login === 'function') {
        window.HerAuth.login({
          ...authUser,
          ...(backendUpdated && typeof backendUpdated === 'object' ? backendUpdated : {}),
          name: this._profileState.name,
          student_id: this._profileState.student_id,
          email: this._profileState.email,
          verticals: this._profileState.verticals,
          tags: this._profileState.tags,
          desc: this._profileState.desc,
          bio: this._profileState.desc,
          profile_link: this._profileState.profile_link
        });
      }
    }, { signal });

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && this.$('#editProfileModal')?.classList.contains('open')) {
        this._closeEditModal();
      }
    }, { signal });

    window.addEventListener('herclub:auth-changed', () => {
      if (this._destroyed) return;
      const requestedId = String(this.params?.studentId || '').trim().toUpperCase();
      const authUser = this._getAuthUser();
      if (requestedId) {
        const authStudentId = authUser && authUser.student_id ? String(authUser.student_id).toUpperCase() : '';
        const authUid = authUser && authUser.id ? String(authUser.id).toUpperCase() : '';
        this._isOwnProfile = Boolean(authUser && (requestedId === authStudentId || requestedId === authUid));
        this._syncOwnerActionsVisibility();
      }
    }, { signal });

    await this._loadProfileData();
  }

  destroy() {
    this._destroyed = true;
    this._closeEditModal();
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
}
