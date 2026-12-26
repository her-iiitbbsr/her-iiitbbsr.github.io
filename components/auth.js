/* ==========================================================================
   HER Club · Shared Frontend Auth State (components/auth.js)
   Persists dummy Google login + student onboarding state in localStorage (`herclub_user`)
   and broadcasts `herclub:auth-changed` on login/logout.
   ========================================================================== */
(function (global) {
  'use strict';

  const AUTH_KEY = 'herclub_user';
  const TOKEN_KEY = 'herclub_token';
  const TOKEN_EXP_KEY = 'herclub_token_exp';
  const CRYPTO_DB_NAME = 'herclub_crypto_db';
  const CRYPTO_STORE = 'keys';
  const CRYPTO_KEY_ID = 'ed25519_signing_key';

  let _keyPairCache = null;

  function bytesToBase64(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) {
      bin += String.fromCharCode(bytes[i]);
    }
    return btoa(bin);
  }

  function bytesToHex(bytes) {
    let out = '';
    for (let i = 0; i < bytes.length; i++) {
      out += bytes[i].toString(16).padStart(2, '0');
    }
    return out;
  }

  function openCryptoDb() {
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);
    return new Promise(resolve => {
      try {
        const req = indexedDB.open(CRYPTO_DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(CRYPTO_STORE)) {
            db.createObjectStore(CRYPTO_STORE);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });
  }

  async function readKeyPairFromIdb() {
    const db = await openCryptoDb();
    if (!db) return null;
    return new Promise(resolve => {
      try {
        const tx = db.transaction(CRYPTO_STORE, 'readonly');
        const req = tx.objectStore(CRYPTO_STORE).get(CRYPTO_KEY_ID);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });
  }

  async function writeKeyPairToIdb(entry) {
    const db = await openCryptoDb();
    if (!db) return;
    await new Promise(resolve => {
      try {
        const tx = db.transaction(CRYPTO_STORE, 'readwrite');
        tx.objectStore(CRYPTO_STORE).put(entry, CRYPTO_KEY_ID);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch (_) {
        resolve();
      }
    });
  }

  async function deleteKeyPairFromIdb() {
    const db = await openCryptoDb();
    if (!db) return;
    await new Promise(resolve => {
      try {
        const tx = db.transaction(CRYPTO_STORE, 'readwrite');
        tx.objectStore(CRYPTO_STORE).delete(CRYPTO_KEY_ID);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch (_) {
        resolve();
      }
    });
  }
  const LEGACY_AUTH_KEY = 'her-auth-user';
  const PROFILE_KEY = 'her-student-profile-auth';

  function safeGet(key) {
    try {
      const raw = global.localStorage && global.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function safeSet(key, val) {
    try {
      if (!global.localStorage) return false;
      if (val === null || val === undefined) {
        global.localStorage.removeItem(key);
      } else {
        global.localStorage.setItem(key, JSON.stringify(val));
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  function emitAuthChanged(user) {
    if (typeof global.dispatchEvent !== 'function' || typeof global.CustomEvent !== 'function') return;
    global.dispatchEvent(new global.CustomEvent('herclub:auth-changed', { detail: { user } }));
    global.dispatchEvent(new global.CustomEvent('her-auth-change', { detail: { user } }));
  }

  const HerAuth = {
    STORAGE_KEY: AUTH_KEY,

    getToken() {
      try {
        if (!global.localStorage) return null;
        const tok = global.localStorage.getItem(TOKEN_KEY);
        if (!tok) return null;
        const expRaw = global.localStorage.getItem(TOKEN_EXP_KEY);
        if (expRaw && Date.now() >= Number(expRaw)) {
          this.logout();
          return null;
        }
        return tok;
      } catch (_) {
        return null;
      }
    },

    setToken(token, expiresInSeconds) {
      try {
        if (!global.localStorage) return false;
        if (!token) {
          global.localStorage.removeItem(TOKEN_KEY);
          global.localStorage.removeItem(TOKEN_EXP_KEY);
        } else {
          global.localStorage.setItem(TOKEN_KEY, String(token));
          if (typeof expiresInSeconds === 'number' && expiresInSeconds > 0) {
            global.localStorage.setItem(TOKEN_EXP_KEY, String(Date.now() + expiresInSeconds * 1000));
          }
        }
        return true;
      } catch (_) {
        return false;
      }
    },

    getUser() {
      let user = safeGet(AUTH_KEY);
      if (!user) {
        const legacy = safeGet(LEGACY_AUTH_KEY);
        if (legacy && typeof legacy === 'object' && legacy.email) {
          safeSet(AUTH_KEY, legacy);
          user = legacy;
        }
      }
      if (!user || typeof user !== 'object' || !user.email) return null;
      return user;
    },

    isLoggedIn() {
      return Boolean(this.getUser());
    },

    hasBackendSession() {
      return Boolean(this.getUser() && this.getToken());
    },

    login(userData) {
      const verticals = Array.isArray(userData.verticals)
        ? userData.verticals
        : String(userData.verticals || userData.vertical || '')
            .split(',')
            .map(s => s.trim())
            .filter(Boolean);
      const tags = Array.isArray(userData.tags)
        ? userData.tags
        : String(userData.tags || userData.interests || '')
            .split(',')
            .map(s => s.trim())
            .filter(Boolean);
      const profileLinks = Array.isArray(userData.profile_link) ? userData.profile_link : [];
      const bio = String(userData.desc || userData.bio || '').trim();

      const normalized = {
        id: userData.id || 'usr_' + Math.random().toString(36).slice(2, 8),
        name: String(userData.name || 'HER Club Member').trim(),
        email: String(userData.email || '').trim(),
        student_id: String(userData.student_id || '').trim().toUpperCase(),
        branch: String(userData.branch || '').trim(),
        channel: String(userData.channel || '').trim(),
        vertical: String(userData.vertical || '').trim(),
        verticals,
        tags,
        profile_link: profileLinks,
        year: String(userData.year || '').trim(),
        bio,
        desc: bio,
        avatar: String(userData.avatar || '').trim(),
        provider: userData.provider || (this.getToken() ? 'google-backend' : 'google-dummy'),
        loggedInAt: userData.loggedInAt || new Date().toISOString()
      };
      safeSet(AUTH_KEY, normalized);
      safeSet(LEGACY_AUTH_KEY, normalized);
      safeSet(PROFILE_KEY, normalized);
      emitAuthChanged(normalized);
      return normalized;
    },

    async ensureSigningKeyPair(forceNew = false) {
      if (!forceNew && _keyPairCache && _keyPairCache.privateKey && _keyPairCache.publicKeyB64) {
        return _keyPairCache;
      }
      if (!forceNew) {
        const stored = await readKeyPairFromIdb();
        if (stored && stored.privateKey && stored.publicKeyB64) {
          _keyPairCache = stored;
          return stored;
        }
      }
      const subtle = global.crypto && global.crypto.subtle;
      if (!subtle || typeof subtle.generateKey !== 'function') {
        throw new Error('Web Crypto Ed25519 is required for backend authentication.');
      }
      const keyPair = await subtle.generateKey({ name: 'Ed25519' }, false, ['sign', 'verify']);
      const spki = await subtle.exportKey('spki', keyPair.publicKey);
      const entry = {
        privateKey: keyPair.privateKey,
        publicKey: keyPair.publicKey,
        publicKeyB64: bytesToBase64(new Uint8Array(spki))
      };
      _keyPairCache = entry;
      await writeKeyPairToIdb(entry);
      return entry;
    },

    async signRequestHeaders(method, pathname, rawBody = '') {
      const subtle = global.crypto && global.crypto.subtle;
      if (!subtle || typeof subtle.sign !== 'function') {
        throw new Error('Web Crypto Ed25519 is unavailable to sign request.');
      }
      let keyPair = (_keyPairCache && _keyPairCache.privateKey && _keyPairCache.publicKeyB64)
        ? _keyPairCache
        : await readKeyPairFromIdb();
      if (!keyPair || !keyPair.privateKey) {
        if (this.hasBackendSession() || this.isLoggedIn()) {
          this.logout();
        }
        const err = new Error('Session signing key is missing or expired. Please sign in again.');
        err.status = 401;
        throw err;
      }
      _keyPairCache = keyPair;
      const tsStr = String(Math.floor(Date.now() / 1000));
      const nonce = (global.crypto.randomUUID && global.crypto.randomUUID()) ||
        `${tsStr}-${Math.random().toString(36).slice(2, 14)}`;
      const encoder = new TextEncoder();
      const bodyHashBuf = await subtle.digest('SHA-256', encoder.encode(rawBody || ''));
      const bodyHash = bytesToHex(new Uint8Array(bodyHashBuf));
      const canonical = `${String(method || 'GET').toUpperCase()}\n${pathname}\n${tsStr}\n${nonce}\n${bodyHash}`;
      const sigBuf = await subtle.sign('Ed25519', keyPair.privateKey, encoder.encode(canonical));
      return {
        'X-Timestamp': tsStr,
        'X-Nonce': nonce,
        'X-Signature': bytesToBase64(new Uint8Array(sigBuf))
      };
    },

    async loginWithGoogleToken(idToken) {
      if (!global.HERApi || !global.HERApi.isConfigured()) {
        throw new Error('Backend URL is not configured in js/api-config.js');
      }
      const { publicKeyB64 } = await this.ensureSigningKeyPair(true);
      const res = await global.HERApi.loginWithGoogleToken(idToken, publicKeyB64);
      if (res && res.access_token) {
        this.setToken(res.access_token, res.expires_in);
      }
      return this.login({
        ...(res && res.user ? res.user : {}),
        provider: 'google-backend'
      });
    },

    async refreshMe() {
      const token = this.getToken();
      if (!token || !global.HERApi || !global.HERApi.isConfigured()) return this.getUser();
      try {
        const profile = await global.HERApi.getMe();
        if (profile && profile.email) {
          return this.login({ ...profile, provider: 'google-backend' });
        }
      } catch (err) {
        console.warn(`[HER Club] Could not fetch GET /api/auth/me (${err?.status ? `HTTP ${err.status}` : 'network error'}): ${err?.message || err}`);
        if (err && (err.status === 401 || err.status === 403)) {
          this.logout();
          return null;
        }
      }
      return this.getUser();
    },

    logout() {
      _keyPairCache = null;
      deleteKeyPairFromIdb().catch(() => {});
      this.setToken(null);
      safeSet(AUTH_KEY, null);
      safeSet(LEGACY_AUTH_KEY, null);
      emitAuthChanged(null);
    }
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = HerAuth;
  } else {
    global.HerAuth = HerAuth;
  }
})(typeof window !== 'undefined' ? window : globalThis);
