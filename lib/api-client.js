/* ==========================================================================
   HER Club · Backend API Client (lib/api-client.js)
   Connects to xerolabs-io/her_test FastAPI endpoints using window.HER_CONFIG.API_BASE_URL
   ========================================================================== */
(function (global) {
  'use strict';

  function getBaseUrl() {
    const raw = (global.HER_CONFIG && global.HER_CONFIG.API_BASE_URL) || '';
    return String(raw)
      .trim()
      .replace(/\/+$/, '')
      .replace(/\/api(?:\/health)?$/i, '');
  }

  function getGoogleClientId() {
    const raw = (global.HER_CONFIG && global.HER_CONFIG.GOOGLE_CLIENT_ID) || '';
    return String(raw).trim();
  }

  function isConfigured() {
    return /^https?:\/\//i.test(getBaseUrl());
  }

  function buildUrl(path, query) {
    const base = getBaseUrl();
    const cleanPath = String(path || '').startsWith('/') ? path : `/${path}`;
    const url = new URL(`${base}${cleanPath}`);

    if (query && typeof query === 'object') {
      Object.entries(query).forEach(([key, val]) => {
        if (val === undefined || val === null || val === '') return;
        if (Array.isArray(val)) {
          val.forEach(item => {
            if (item !== undefined && item !== null && String(item).trim() !== '') {
              url.searchParams.append(key, String(item));
            }
          });
        } else {
          url.searchParams.set(key, String(val));
        }
      });
    }
    return url.toString();
  }

  async function request(path, options = {}) {
    if (!isConfigured()) {
      const err = new Error('Backend API_BASE_URL is not configured in js/api-config.js');
      err.code = 'BACKEND_NOT_CONFIGURED';
      throw err;
    }

    const {
      method = 'GET',
      body = undefined,
      auth = false,
      query = undefined,
      signal = undefined
    } = options;

    const fullUrl = buildUrl(path, query);
    const bodyStr = body !== undefined ? JSON.stringify(body) : undefined;
    const headers = {};
    if (bodyStr !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (auth) {
      const token = global.HerAuth && typeof global.HerAuth.getToken === 'function'
        ? global.HerAuth.getToken()
        : null;
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      if (global.HerAuth && typeof global.HerAuth.signRequestHeaders === 'function') {
        const sigHeaders = await global.HerAuth.signRequestHeaders(
          method,
          new URL(fullUrl).pathname,
          bodyStr || ''
        );
        Object.assign(headers, sigHeaders);
      }
    }

    let res;
    try {
      res = await fetch(fullUrl, {
        method,
        headers,
        body: bodyStr,
        signal
      });
    } catch (netErr) {
      if (netErr && netErr.name !== 'AbortError') {
        console.warn(`[HER Club API] Network/CORS unreachable for ${method} ${fullUrl}: ${netErr.message || netErr}`);
      }
      throw netErr;
    }

    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch (_) {
      data = text;
    }

    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      if (data && typeof data === 'object') {
        if (typeof data.detail === 'string') {
          msg = data.detail;
        } else if (Array.isArray(data.detail) && data.detail.length) {
          msg = data.detail.map(d => d.msg || JSON.stringify(d)).join('; ');
        } else if (data.message) {
          msg = data.message;
        }
      }
      console.warn(`[HER Club API] ${method} ${fullUrl} returned HTTP ${res.status}: ${msg}`);
      if (
        auth &&
        global.HerAuth &&
        typeof global.HerAuth.logout === 'function' &&
        (res.status === 401 || (res.status === 403 && /signature|token|unauthori[sz]ed|expired|invalid/i.test(msg)))
      ) {
        global.HerAuth.logout();
      }
      const err = new Error(msg);
      err.status = res.status;
      err.data = data;
      throw err;
    }

    return data;
  }

  let _verticalsCache = null;

  const HERApi = {
    getBaseUrl,
    getGoogleClientId,
    isConfigured,
    request,

    health(signal) {
      return request('/api/health', { signal });
    },

    subscribeMail(email, signal) {
      return request('/api/mail', {
        method: 'POST',
        body: { email },
        signal
      });
    },

    async loginWithGoogleToken(idToken, publicKey = undefined, signal = undefined) {
      let resolvedKey = publicKey;
      if (!resolvedKey && global.HerAuth && typeof global.HerAuth.ensureSigningKeyPair === 'function') {
        const pair = await global.HerAuth.ensureSigningKeyPair(true);
        resolvedKey = pair.publicKeyB64;
      }
      return request('/api/auth/login', {
        method: 'POST',
        body: { id_token: idToken, public_key: resolvedKey },
        signal
      });
    },

    getMe(signal) {
      return request('/api/auth/me', {
        auth: true,
        signal
      });
    },

    updateMe(payload, signal) {
      return request('/api/auth/me', {
        method: 'PATCH',
        auth: true,
        body: payload,
        signal
      });
    },

    listBlogs(params = {}, signal) {
      return request('/api/blogs', {
        query: {
          t: params.t,
          v: params.v,
          author_id: params.author_id,
          match: params.match,
          page: params.page,
          limit: params.limit
        },
        signal
      });
    },

    getBlog(blogId, signal) {
      return request(`/api/blogs/${encodeURIComponent(blogId)}`, { signal });
    },

    createBlog(payload, signal) {
      return request('/api/blogs', {
        method: 'POST',
        auth: true,
        body: payload,
        signal
      });
    },

    updateBlog(blogId, payload, signal) {
      return request(`/api/blogs/${encodeURIComponent(blogId)}`, {
        method: 'PATCH',
        auth: true,
        body: payload,
        signal
      });
    },

    deleteBlog(blogId, signal) {
      return request(`/api/blogs/${encodeURIComponent(blogId)}`, {
        method: 'DELETE',
        auth: true,
        signal
      });
    },

    async createVertical(payload, signal) {
      const created = await request('/api/verticals', {
        method: 'POST',
        auth: true,
        body: payload,
        signal
      });
      _verticalsCache = null;
      return created;
    },

    async listVerticals(force = false, signal = undefined) {
      if (_verticalsCache && !force) return _verticalsCache;
      const list = await request('/api/verticals', { signal });
      _verticalsCache = Array.isArray(list) ? list : [];
      return _verticalsCache;
    },

    listAnnouncements(signal) {
      return request('/api/announcement', { signal });
    },

    createAnnouncement(payload, signal) {
      return request('/api/announcement', {
        method: 'POST',
        auth: true,
        body: payload,
        signal
      });
    },

    deleteAnnouncement(announcementId, signal) {
      return request(`/api/announcement/${encodeURIComponent(announcementId)}`, {
        method: 'DELETE',
        auth: true,
        signal
      });
    },

    listTags(verticalId = undefined, signal = undefined) {
      return request('/api/tags', {
        query: verticalId !== undefined && verticalId !== null ? { v: verticalId } : undefined,
        signal
      });
    },

    createTag(payload, signal) {
      return request('/api/tags', {
        method: 'POST',
        auth: true,
        body: payload,
        signal
      });
    },

    listVerticalStudents(verticalId, signal) {
      return request(`/api/verticals/${encodeURIComponent(verticalId)}/students`, {
        signal
      });
    },

    listPIs(params = {}, signal = undefined) {
      return request('/api/pi', {
        query: {
          accepting_only: params && params.accepting_only !== undefined ? params.accepting_only : undefined
        },
        signal
      });
    },

    matchPIs(params = {}, signal = undefined) {
      return request('/api/match', {
        auth: true,
        query: {
          t: Array.isArray(params && params.t) ? params.t.slice(0, 20) : undefined,
          accepting_only: params && params.accepting_only !== undefined ? params.accepting_only : undefined,
          min_score: params && params.min_score !== undefined ? params.min_score : undefined,
          limit: params && params.limit !== undefined ? params.limit : undefined
        },
        signal
      });
    },

    createPI(payload, signal) {
      return request('/api/pi', {
        method: 'POST',
        auth: true,
        body: payload,
        signal
      });
    },

    createPiRequest(payload, signal) {
      return request('/api/pi/requests', {
        method: 'POST',
        auth: true,
        body: payload,
        signal
      });
    },

    listMyPiRequests(signal) {
      return request('/api/pi/requests/me', {
        auth: true,
        signal
      });
    },

    listResources(signal) {
      return request('/api/resources', { signal });
    },

    getUserByStudentId(studentId, signal) {
      return request(`/api/users/${encodeURIComponent(String(studentId || '').trim().toUpperCase())}`, {
        auth: true,
        signal
      });
    }
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = HERApi;
  } else {
    global.HERApi = HERApi;
  }
})(typeof window !== 'undefined' ? window : globalThis);
