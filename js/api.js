/**
 * KrishiSetu - Centralized API Service Wrapper & Client-Side Auth State
 * Handles communication with the Spring Boot backend, JWT token management,
 * graceful offline fallback, and guest-to-account synchronization.
 */

const KrishiApi = (function () {
  const config = window.KrishiConfig || {
    apiBaseUrl: 'http://localhost:8080/api',
    enableLocalFallback: true,
    tokenKey: 'krishi_auth_token',
    userKey: 'krishi_auth_user',
    demoUsersKey: 'krishi_demo_users',
    langKey: 'krishi_lang',
    savedSchemesKey: 'krishi_saved_schemes',
    progressKey: 'krishi_app_progress'
  };

  let backendAvailable = null;

  // Helper to get token
  function getToken() {
    try {
      return localStorage.getItem(config.tokenKey);
    } catch (e) {
      return null;
    }
  }

  // Helper to set token
  function setToken(token) {
    if (token) {
      localStorage.setItem(config.tokenKey, token);
    } else {
      localStorage.removeItem(config.tokenKey);
    }
  }

  // Get current stored user object
  function getCurrentUser() {
    try {
      const u = localStorage.getItem(config.userKey);
      return u ? JSON.parse(u) : null;
    } catch (e) {
      return null;
    }
  }

  // Set stored user object
  function setCurrentUser(user) {
    if (user) {
      localStorage.setItem(config.userKey, JSON.stringify(user));
    } else {
      localStorage.removeItem(config.userKey);
    }
  }

  function isLoggedIn() {
    return !!getToken() && !!getCurrentUser();
  }

  function isAdmin() {
    const u = getCurrentUser();
    return isLoggedIn() && u && u.role === 'ADMIN';
  }

  function readJsonStorage(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function writeJsonStorage(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {}
  }

  async function ensureSeededDemoAdmin() {
    const users = getDemoUsers();
    const hasAdmin = users.some(u => u.role === 'ADMIN');
    if (!hasAdmin) {
      const passwordHash = await hashDemoPassword('Admin@KrishiSetu2026!');
      users.push({
        id: 'demo-admin-1',
        fullName: 'KrishiSetu Official Admin',
        email: 'admin@krishisetu.in',
        mobile: '9876543210',
        state: 'Delhi',
        preferredLanguage: 'en',
        role: 'ADMIN',
        isActive: true,
        passwordHash,
        demoMode: true,
        createdAt: new Date().toISOString()
      });
      saveDemoUsers(users);
    }
    return getDemoUsers();
  }

  function appendLocalAudit(event, detail) {
    const key = config.adminAuditLogKey || 'krishi_admin_audit_log';
    const logs = readJsonStorage(key, []);
    const u = getCurrentUser();
    logs.unshift({
      id: 'audit-' + Date.now(),
      userId: u ? u.id : null,
      userName: u ? u.fullName : 'System',
      email: u ? u.email : '',
      event: detail ? `${event}:${detail}` : event,
      ip: 'local-browser',
      createdAt: new Date().toISOString()
    });
    writeJsonStorage(key, logs.slice(0, 50));
  }

  function isBackendUnavailable(res) {
    return !res || res.offline === true || res.status === 0 || [404, 405, 502, 503, 504].includes(res.status);
  }

  function isDemoSession() {
    const token = getToken();
    return typeof token === 'string' && token.startsWith('demo-local-');
  }

  async function hashDemoPassword(rawPassword) {
    const input = String(rawPassword || '');
    if (typeof window !== 'undefined' && window.crypto && window.crypto.subtle && typeof TextEncoder !== 'undefined') {
      const encoded = new TextEncoder().encode(input);
      const digest = await window.crypto.subtle.digest('SHA-256', encoded);
      return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
    }
    // Deterministic JS fallback when Web Crypto subtle is unavailable (e.g., Node/non-HTTPS test env)
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    for (let i = 0; i < input.length; i++) {
      const ch = input.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b) >>> 0;
    }
    return `fnv-${h1.toString(16).padStart(8, '0')}-${h2.toString(16).padStart(8, '0')}`;
  }

  function getDemoUsers() {
    try {
      const raw = localStorage.getItem(config.demoUsersKey || 'krishi_demo_users');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function saveDemoUsers(users) {
    try {
      localStorage.setItem(config.demoUsersKey || 'krishi_demo_users', JSON.stringify(users || []));
    } catch (e) {}
  }

  // Check if backend is reachable (cached with short TTL)
  async function checkBackendOnline() {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2000);
      const res = await fetch(`${config.apiBaseUrl}/categories`, {
        method: 'GET',
        signal: controller.signal
      });
      clearTimeout(timeoutId);
      backendAvailable = res.ok;
      return backendAvailable;
    } catch (e) {
      backendAvailable = false;
      return false;
    }
  }

  // Universal Request wrapper
  async function request(endpoint, options = {}) {
    const url = endpoint.startsWith('http') ? endpoint : `${config.apiBaseUrl}${endpoint.startsWith('/') ? endpoint : '/' + endpoint}`;
    const headers = {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      ...(options.headers || {})
    };

    const token = getToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    try {
      const response = await fetch(url, {
        ...options,
        headers
      });

      // Handle 401 Unauthorized
      if (response.status === 401) {
        setToken(null);
        setCurrentUser(null);
        // Only redirect to login if attempting a protected request
        if (endpoint.includes('/me') || endpoint.includes('/users/me')) {
          const currentPage = encodeURIComponent(window.location.pathname.split('/').pop() || 'index.html');
          window.location.href = `login.html?next=${currentPage}`;
        }
        return { success: false, status: 401, error: { message: 'Authentication required. Please log in.' } };
      }

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        const errorDetails = data && data.error ? data.error : { message: `Request failed with status ${response.status}` };
        return { success: false, status: response.status, error: errorDetails };
      }

      return data;
    } catch (err) {
      backendAvailable = false;
      return {
        success: false,
        offline: true,
        status: 0,
        error: { message: 'Network error: Backend server is not reachable.', original: err }
      };
    }
  }

  return {
    getToken,
    setToken,
    getCurrentUser,
    setCurrentUser,
    isLoggedIn,
    isAdmin,
    checkBackendOnline,
    isBackendOnline: () => backendAvailable,

    // Core HTTP Methods
    get: (endpoint, headers) => request(endpoint, { method: 'GET', headers }),
    post: (endpoint, body, headers) => request(endpoint, { method: 'POST', body: JSON.stringify(body), headers }),
    put: (endpoint, body, headers) => request(endpoint, { method: 'PUT', body: JSON.stringify(body), headers }),
    delete: (endpoint, body, headers) => request(endpoint, { method: 'DELETE', body: body ? JSON.stringify(body) : undefined, headers }),

    // Authentication Services
    async register(data) {
      const res = await request('/auth/register', { method: 'POST', body: JSON.stringify(data) });
      if (res.success && res.data && res.data.token) {
        setToken(res.data.token);
        setCurrentUser(res.data.user);
        return res;
      }

      if (config.enableLocalFallback && isBackendUnavailable(res)) {
        const fullName = (data && data.fullName ? String(data.fullName) : '').trim();
        const mobile = (data && data.mobile ? String(data.mobile) : '').trim();
        const email = (data && data.email ? String(data.email) : '').trim().toLowerCase();
        const users = getDemoUsers();

        const duplicate = users.find(u =>
          (mobile && u.mobile && u.mobile.trim() === mobile) ||
          (email && u.email && u.email.toLowerCase() === email)
        );
        if (duplicate) {
          return {
            success: false,
            error: { message: 'An account with this Contact ID or email already exists locally. Please sign in instead.' }
          };
        }

        const passwordHash = await hashDemoPassword(data && data.password ? data.password : '');
        const newUser = {
          id: 'demo-' + Date.now(),
          fullName,
          mobile,
          email,
          state: (data && data.state) || '',
          preferredLanguage: (data && data.preferredLanguage) || 'en',
          role: 'FARMER',
          passwordHash,
          demoMode: true,
          createdAt: new Date().toISOString()
        };
        users.push(newUser);
        saveDemoUsers(users);

        const { passwordHash: _stripped, ...safeUser } = newUser;
        const token = 'demo-local-' + Date.now();
        setToken(token);
        setCurrentUser(safeUser);
        return { success: true, data: { token, user: safeUser }, fallback: true };
      }

      return res;
    },

    async login(login, password, rememberMe = false) {
      const res = await request('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ login, password, rememberMe })
      });
      if (res.success && res.data && res.data.token) {
        setToken(res.data.token);
        setCurrentUser(res.data.user);
        return res;
      }

      if (config.enableLocalFallback && isBackendUnavailable(res)) {
        const rawIdentifier = (login || '').trim();
        const normalizedId = rawIdentifier.toLowerCase();
        const users = getDemoUsers();
        const matched = users.find(u =>
          (u.email && u.email.toLowerCase() === normalizedId) ||
          (u.mobile && u.mobile.trim() === rawIdentifier)
        );
        if (!matched) {
          return {
            success: false,
            error: { message: 'No local demo profile found for this Contact ID or email. Please create an account first.' }
          };
        }

        const candidateHash = await hashDemoPassword(password || '');
        if (candidateHash !== matched.passwordHash) {
          return {
            success: false,
            error: { message: 'Incorrect password. Please check your password and try again.' }
          };
        }

        const { passwordHash: _stripped, ...safeUser } = matched;
        const token = 'demo-local-' + Date.now();
        setToken(token);
        setCurrentUser(safeUser);
        return { success: true, data: { token, user: safeUser }, fallback: true };
      }

      return res;
    },

    async adminLogin(login, password, rememberMe = false) {
      const res = await request('/admin/login', {
        method: 'POST',
        body: JSON.stringify({ login, password, rememberMe })
      });
      if (res.success && res.data && res.data.token) {
        if (!res.data.user || res.data.user.role !== 'ADMIN') {
          return {
            success: false,
            error: { message: 'Access denied: Official / Admin privileges are required.' }
          };
        }
        setToken(res.data.token);
        setCurrentUser(res.data.user);
        return res;
      }

      if (config.enableLocalFallback && isBackendUnavailable(res)) {
        const rawIdentifier = (login || '').trim();
        const normalizedId = rawIdentifier.toLowerCase();
        const users = await ensureSeededDemoAdmin();
        const matched = users.find(u =>
          (u.email && u.email.toLowerCase() === normalizedId) ||
          (u.mobile && u.mobile.trim() === rawIdentifier)
        );
        if (!matched) {
          return {
            success: false,
            error: { message: 'Invalid official credentials. Account not found.' }
          };
        }
        if (matched.isActive === false) {
          return {
            success: false,
            error: { message: 'This official account has been suspended.' }
          };
        }
        const candidateHash = await hashDemoPassword(password || '');
        if (candidateHash !== matched.passwordHash) {
          return {
            success: false,
            error: { message: 'Invalid official credentials. Incorrect password.' }
          };
        }
        if (matched.role !== 'ADMIN') {
          return {
            success: false,
            error: { message: 'Access denied: This account has FARMER role. Official / Admin privileges required.' }
          };
        }
        const { passwordHash: _stripped, ...safeUser } = matched;
        const token = 'demo-local-admin-' + Date.now();
        setToken(token);
        setCurrentUser(safeUser);
        appendLocalAudit('ADMIN_LOGIN_OK', safeUser.email || safeUser.mobile);
        return { success: true, data: { token, user: safeUser }, fallback: true };
      }

      return res;
    },

    async logout() {
      if (!isDemoSession()) {
        try {
          await request('/auth/logout', { method: 'POST' });
        } catch (ignored) {}
      }
      setToken(null);
      setCurrentUser(null);
    },

    async fetchCurrentUser() {
      if (!getToken()) return null;
      if (isDemoSession()) {
        return getCurrentUser();
      }
      const res = await request('/auth/me', { method: 'GET' });
      if (res.success && res.data) {
        setCurrentUser(res.data);
        return res.data;
      }
      if (config.enableLocalFallback && isBackendUnavailable(res)) {
        return getCurrentUser();
      }
      return null;
    },

    async forgotPassword(login) {
      return request('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ login }) });
    },

    async resetPassword(token, newPassword) {
      return request('/auth/reset-password', { method: 'POST', body: JSON.stringify({ token, newPassword }) });
    },

    async updateProfile(profileData) {
      const applyLocalUpdate = () => {
        const current = getCurrentUser();
        if (!current) {
          return { success: false, error: { message: 'No active local demo session found.' } };
        }
        const updated = { ...current, ...(profileData || {}) };
        delete updated.passwordHash;
        const users = getDemoUsers();
        const idx = users.findIndex(u => u.id === current.id);
        if (idx >= 0) {
          users[idx] = { ...users[idx], ...(profileData || {}) };
          saveDemoUsers(users);
        }
        setCurrentUser(updated);
        return { success: true, data: updated, fallback: true };
      };

      if (isDemoSession()) {
        return applyLocalUpdate();
      }
      const res = await request('/users/me', { method: 'PUT', body: JSON.stringify(profileData) });
      if (res.success && res.data) {
        setCurrentUser(res.data);
        return res;
      }
      if (config.enableLocalFallback && isBackendUnavailable(res)) {
        return applyLocalUpdate();
      }
      return res;
    },

    async changePassword(currentPassword, newPassword) {
      const applyLocalPasswordChange = async () => {
        const current = getCurrentUser();
        if (!current) {
          return { success: false, error: { message: 'No active local demo session found.' } };
        }
        const users = getDemoUsers();
        const idx = users.findIndex(u => u.id === current.id);
        if (idx < 0) {
          return { success: false, error: { message: 'Local demo user record not found.' } };
        }
        const currentHash = await hashDemoPassword(currentPassword || '');
        if (currentHash !== users[idx].passwordHash) {
          return { success: false, error: { message: 'Current password is incorrect.' } };
        }
        users[idx].passwordHash = await hashDemoPassword(newPassword || '');
        saveDemoUsers(users);
        return { success: true, fallback: true };
      };

      if (isDemoSession()) {
        return applyLocalPasswordChange();
      }
      const res = await request('/users/me/password', { method: 'PUT', body: JSON.stringify({ currentPassword, newPassword }) });
      if (config.enableLocalFallback && isBackendUnavailable(res)) {
        return applyLocalPasswordChange();
      }
      return res;
    },

    // Schemes Directory with Offline Fallback
    async getSchemes(params = {}) {
      const query = new URLSearchParams(params).toString();
      const endpoint = `/schemes${query ? '?' + query : ''}`;
      const res = await request(endpoint, { method: 'GET' });

      if (res.success && Array.isArray(res.data)) {
        return res.data;
      }

      // Fallback to bundled js/schemes-data.js
      if (typeof window.SCHEMES_DATA !== 'undefined') {
        let list = [...window.SCHEMES_DATA];
        if (params.category && params.category !== 'all') {
          list = list.filter(s => s.category === params.category || (s.category && s.category.toLowerCase().includes(params.category.toLowerCase())));
        }
        if (params.q) {
          const q = params.q.toLowerCase().trim();
          list = list.filter(s =>
            s.name.toLowerCase().includes(q) ||
            (s.nameHi && s.nameHi.includes(q)) ||
            (s.tagline && s.tagline.toLowerCase().includes(q)) ||
            (s.keywords && s.keywords.some(k => k.toLowerCase().includes(q)))
          );
        }
        return list;
      }
      return [];
    },

    async getSchemeDetail(slug) {
      const res = await request(`/schemes/${slug}`, { method: 'GET' });
      if (res.success && res.data) {
        return res.data;
      }
      // Fallback
      if (typeof window.SCHEMES_DATA !== 'undefined') {
        return window.SCHEMES_DATA.find(s => s.id === slug || s.code === slug) || null;
      }
      return null;
    },

    // User Bookmarks (API when logged in, LocalStorage when guest)
    async getSavedSchemes() {
      if (isLoggedIn()) {
        const res = await request('/me/saved', { method: 'GET' });
        if (res.success && Array.isArray(res.data)) {
          return res.data.map(s => s.id);
        }
      }
      // Guest localStorage fallback
      try {
        const saved = localStorage.getItem(config.savedSchemesKey);
        return saved ? JSON.parse(saved) : [];
      } catch (e) {
        return [];
      }
    },

    async saveScheme(schemeId) {
      if (isLoggedIn()) {
        const res = await request(`/me/saved/${schemeId}`, { method: 'POST' });
        return res.success;
      }
      // Guest mode
      try {
        const saved = await this.getSavedSchemes();
        if (!saved.includes(schemeId)) {
          saved.push(schemeId);
          localStorage.setItem(config.savedSchemesKey, JSON.stringify(saved));
        }
        return true;
      } catch (e) {
        return false;
      }
    },

    async removeSavedScheme(schemeId) {
      if (isLoggedIn()) {
        const res = await request(`/me/saved/${schemeId}`, { method: 'DELETE' });
        return res.success;
      }
      // Guest mode
      try {
        let saved = await this.getSavedSchemes();
        saved = saved.filter(id => id !== schemeId);
        localStorage.setItem(config.savedSchemesKey, JSON.stringify(saved));
        return true;
      } catch (e) {
        return false;
      }
    },

    async mergeGuestSaved(schemeIds) {
      if (!isLoggedIn() || !schemeIds || !schemeIds.length) return;
      if (isDemoSession()) {
        return { success: true, fallback: true };
      }
      return request('/me/saved/merge', { method: 'POST', body: JSON.stringify({ schemeIds }) });
    },

    // Kanban Application Tracker (API when logged in, LocalStorage when guest)
    async getProgress() {
      if (isLoggedIn()) {
        const res = await request('/me/progress', { method: 'GET' });
        if (res.success && Array.isArray(res.data)) {
          return res.data;
        }
      }
      // Guest fallback
      try {
        const p = localStorage.getItem(config.progressKey);
        return p ? JSON.parse(p) : [];
      } catch (e) {
        return [];
      }
    },

    async updateProgress(schemeId, status, notes = '') {
      if (isLoggedIn()) {
        const res = await request(`/me/progress/${schemeId}`, {
          method: 'PUT',
          body: JSON.stringify({ status, notes })
        });
        return res.success;
      }
      // Guest mode
      try {
        const progressList = await this.getProgress();
        const existing = progressList.find(x => x.schemeId === schemeId);
        if (existing) {
          existing.status = status;
          if (notes) existing.notes = notes;
        } else {
          progressList.push({ schemeId, status, notes, updatedAt: new Date().toISOString() });
        }
        localStorage.setItem(config.progressKey, JSON.stringify(progressList));
        return true;
      } catch (e) {
        return false;
      }
    },

    async mergeGuestProgress(progressList) {
      if (!isLoggedIn() || !progressList || !progressList.length) return;
      return request('/me/progress/merge', { method: 'POST', body: JSON.stringify({ progressList }) });
    },

    // Eligibility History
    async recordEligibility(answers, matchedSchemeIds) {
      if (isLoggedIn()) {
        return request('/me/eligibility', { method: 'POST', body: JSON.stringify({ answers, matchedSchemeIds }) });
      }
      return null;
    },

    // AI Assistant Grounded Chat
    async sendChatMessage(message, sessionId, preferredLanguage, history = []) {
      return request('/assistant/chat', {
        method: 'POST',
        body: JSON.stringify({ message, sessionId, preferredLanguage, history })
      });
    },

    // =========================================================================
    // Agricultural Loans Services (Additive, with LocalStorage & LOANS_DATA Fallback)
    // =========================================================================
    async getLoans(params = {}) {
      const query = new URLSearchParams(params).toString();
      const endpoint = `/loans${query ? '?' + query : ''}`;
      const res = await request(endpoint, { method: 'GET' });

      if (res.success && Array.isArray(res.data)) {
        return res.data;
      }

      if (typeof window.LOANS_DATA !== 'undefined') {
        let list = [...window.LOANS_DATA];
        if (params.category && params.category !== 'all') {
          list = list.filter(l => l.category === params.category || (l.category && l.category.toLowerCase().includes(params.category.toLowerCase())));
        }
        if (params.q) {
          const q = params.q.toLowerCase().trim();
          list = list.filter(l =>
            l.name.toLowerCase().includes(q) ||
            (l.nameHi && l.nameHi.toLowerCase().includes(q)) ||
            (l.tagline && l.tagline.toLowerCase().includes(q)) ||
            (l.issuingBody && l.issuingBody.toLowerCase().includes(q)) ||
            (l.keywords && l.keywords.some(k => k.toLowerCase().includes(q)))
          );
        }
        return list;
      }
      return [];
    },

    async getLoanDetail(slug) {
      const res = await request(`/loans/${slug}`, { method: 'GET' });
      if (res.success && res.data) {
        return res.data;
      }
      if (typeof window.LOANS_DATA !== 'undefined') {
        return window.LOANS_DATA.find(l => l.id === slug || l.code === slug) || null;
      }
      return null;
    },

    async getSavedLoans() {
      const savedKey = 'krishi_saved_loans';
      if (isLoggedIn()) {
        const res = await request('/me/saved-loans', { method: 'GET' });
        if (res.success && Array.isArray(res.data)) {
          return res.data.map(l => l.id);
        }
      }
      try {
        const saved = localStorage.getItem(savedKey);
        return saved ? JSON.parse(saved) : [];
      } catch (e) {
        return [];
      }
    },

    async saveLoan(loanId) {
      const savedKey = 'krishi_saved_loans';
      if (isLoggedIn()) {
        const res = await request(`/me/saved-loans/${loanId}`, { method: 'POST' });
        if (res.success) return true;
      }
      try {
        const saved = JSON.parse(localStorage.getItem(savedKey) || '[]');
        if (!saved.includes(loanId)) {
          saved.push(loanId);
          localStorage.setItem(savedKey, JSON.stringify(saved));
        }
        return true;
      } catch (e) {
        return false;
      }
    },

    async removeSavedLoan(loanId) {
      const savedKey = 'krishi_saved_loans';
      if (isLoggedIn()) {
        const res = await request(`/me/saved-loans/${loanId}`, { method: 'DELETE' });
        if (res.success) return true;
      }
      try {
        let saved = JSON.parse(localStorage.getItem(savedKey) || '[]');
        saved = saved.filter(id => id !== loanId);
        localStorage.setItem(savedKey, JSON.stringify(saved));
        return true;
      } catch (e) {
        return false;
      }
    },

    async getLoanProgress() {
      try {
        const raw = localStorage.getItem('krishi_loan_tracker');
        return raw ? JSON.parse(raw) : {};
      } catch (e) {
        return {};
      }
    },

    async updateLoanProgress(loanId, status) {
      try {
        const tracker = await this.getLoanProgress();
        tracker[loanId] = status;
        localStorage.setItem('krishi_loan_tracker', JSON.stringify(tracker));
        return true;
      } catch (e) {
        return false;
      }
    },

    // =========================================================================
    // Admin / Official Portal Services (Backend + Local Fallback Overrides)
    // =========================================================================
    admin: {
      getSchemeOverrides() {
        return readJsonStorage(config.adminSchemeOverridesKey || 'krishi_admin_scheme_overrides', {
          updated: {},
          created: [],
          deletedIds: []
        });
      },

      saveSchemeOverrides(overrides) {
        writeJsonStorage(config.adminSchemeOverridesKey || 'krishi_admin_scheme_overrides', overrides);
      },

      getLoanOverrides() {
        return readJsonStorage(config.adminLoanOverridesKey || 'krishi_admin_loan_overrides', {
          updated: {},
          created: [],
          deletedIds: []
        });
      },

      saveLoanOverrides(overrides) {
        writeJsonStorage(config.adminLoanOverridesKey || 'krishi_admin_loan_overrides', overrides);
      },

      getLocalSiteSettings() {
        return readJsonStorage(config.adminSiteSettingsKey || 'krishi_admin_site_settings', {
          announcementText: '',
          announcementType: 'info',
          verifiedLabel: 'Directory Data · Updated December 2026',
          helplinePhone: '1800-180-1551',
          helplineEmail: 'support@krishisetu.in'
        });
      },

      async getOverview() {
        if (!isDemoSession()) {
          const res = await request('/admin/overview', { method: 'GET' });
          if (res.success) return res;
          if (!config.enableLocalFallback || !isBackendUnavailable(res)) return res;
        }
        const schemes = await this.getSchemes();
        const loans = await this.getLoans();
        const usersRes = await this.getUsers();
        const users = usersRes.success ? usersRes.data : [];
        const savedIds = readJsonStorage(config.savedSchemesKey || 'krishi_saved_schemes', []);
        const progress = readJsonStorage(config.progressKey || 'krishi_app_progress', {});
        const statusCounts = {};
        Object.values(progress).forEach(st => {
          statusCounts[st] = (statusCounts[st] || 0) + 1;
        });
        const applicationsByStatus = Object.entries(statusCounts).map(([status, count]) => ({ status, count }));
        const logs = readJsonStorage(config.adminAuditLogKey || 'krishi_admin_audit_log', []);
        return {
          success: true,
          fallback: true,
          data: {
            schemes: {
              total: schemes.length,
              active: schemes.filter(s => s.isActive !== false).length
            },
            loans: {
              total: loans.length,
              active: loans.filter(l => l.isActive !== false).length
            },
            users: {
              total: users.length,
              admins: users.filter(u => u.role === 'ADMIN').length,
              farmers: users.filter(u => u.role !== 'ADMIN').length,
              active: users.filter(u => u.isActive !== false).length
            },
            savedSchemesCount: Array.isArray(savedIds) ? savedIds.length : 0,
            applicationsByStatus,
            recentAuditLogs: logs
          }
        };
      },

      async getSchemes() {
        if (!isDemoSession()) {
          const res = await request('/admin/schemes', { method: 'GET' });
          if (res.success && Array.isArray(res.data)) return res.data;
        }
        const base = (typeof window !== 'undefined' && Array.isArray(window.SCHEMES_DATA))
          ? window.SCHEMES_DATA
          : (typeof SCHEMES_DATA !== 'undefined' ? SCHEMES_DATA : []);
        const ov = this.getSchemeOverrides();
        const deleted = new Set(ov.deletedIds || []);
        const merged = base
          .filter(s => !deleted.has(s.id))
          .map(s => (ov.updated && ov.updated[s.id] ? { ...s, ...ov.updated[s.id] } : { ...s, isActive: s.isActive !== false }));
        const created = Array.isArray(ov.created) ? ov.created.filter(s => !deleted.has(s.id)) : [];
        return [...created, ...merged];
      },

      async saveScheme(schemeData, isEdit = false) {
        if (!isDemoSession()) {
          const endpoint = isEdit ? `/admin/schemes/${encodeURIComponent(schemeData.id)}` : '/admin/schemes';
          const res = await request(endpoint, {
            method: isEdit ? 'PUT' : 'POST',
            body: JSON.stringify(schemeData)
          });
          if (res.success) return res;
          if (!config.enableLocalFallback || !isBackendUnavailable(res)) return res;
        }

        const ov = this.getSchemeOverrides();
        if (isEdit && schemeData.id) {
          const createdIdx = (ov.created || []).findIndex(s => s.id === schemeData.id);
          if (createdIdx >= 0) {
            ov.created[createdIdx] = { ...ov.created[createdIdx], ...schemeData };
          } else {
            ov.updated = ov.updated || {};
            ov.updated[schemeData.id] = { ...(ov.updated[schemeData.id] || {}), ...schemeData };
          }
          appendLocalAudit('ADMIN_UPDATE_SCHEME', schemeData.id);
        } else {
          const slugBase = String(schemeData.name || 'scheme').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'scheme';
          const id = schemeData.id || `${slugBase}-${Date.now().toString(36)}`;
          const newItem = {
            ...schemeData,
            id,
            code: schemeData.code || `KS-${Date.now().toString().slice(-4)}`,
            isActive: schemeData.isActive !== false,
            lastVerified: schemeData.lastVerified || 'December 2026'
          };
          ov.created = ov.created || [];
          ov.created.unshift(newItem);
          appendLocalAudit('ADMIN_CREATE_SCHEME', id);
        }
        this.saveSchemeOverrides(ov);
        return { success: true, fallback: true, data: schemeData };
      },

      async deleteScheme(schemeId) {
        if (!isDemoSession()) {
          const res = await request(`/admin/schemes/${encodeURIComponent(schemeId)}`, { method: 'DELETE' });
          if (res.success) return res;
          if (!config.enableLocalFallback || !isBackendUnavailable(res)) return res;
        }
        const ov = this.getSchemeOverrides();
        ov.created = (ov.created || []).filter(s => s.id !== schemeId);
        if (ov.updated && ov.updated[schemeId]) delete ov.updated[schemeId];
        ov.deletedIds = Array.from(new Set([...(ov.deletedIds || []), schemeId]));
        this.saveSchemeOverrides(ov);
        appendLocalAudit('ADMIN_DELETE_SCHEME', schemeId);
        return { success: true, fallback: true };
      },

      async getLoans() {
        const base = (typeof window !== 'undefined' && Array.isArray(window.LOANS_DATA))
          ? window.LOANS_DATA
          : (typeof LOANS_DATA !== 'undefined' ? LOANS_DATA : []);
        const ov = this.getLoanOverrides();
        const deleted = new Set(ov.deletedIds || []);
        const merged = base
          .filter(l => !deleted.has(l.id))
          .map(l => (ov.updated && ov.updated[l.id] ? { ...l, ...ov.updated[l.id] } : { ...l, isActive: l.isActive !== false }));
        const created = Array.isArray(ov.created) ? ov.created.filter(l => !deleted.has(l.id)) : [];
        return [...created, ...merged];
      },

      async saveLoan(loanData, isEdit = false) {
        const ov = this.getLoanOverrides();
        if (isEdit && loanData.id) {
          const createdIdx = (ov.created || []).findIndex(l => l.id === loanData.id);
          if (createdIdx >= 0) {
            ov.created[createdIdx] = { ...ov.created[createdIdx], ...loanData };
          } else {
            ov.updated = ov.updated || {};
            ov.updated[loanData.id] = { ...(ov.updated[loanData.id] || {}), ...loanData };
          }
          appendLocalAudit('ADMIN_UPDATE_LOAN', loanData.id);
        } else {
          const slugBase = String(loanData.name || 'loan').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'loan';
          const id = loanData.id || `${slugBase}-${Date.now().toString(36)}`;
          const newItem = {
            ...loanData,
            id,
            code: loanData.code || `LN-${Date.now().toString().slice(-4)}`,
            isActive: loanData.isActive !== false,
            lastVerified: loanData.lastVerified || 'December 2026'
          };
          ov.created = ov.created || [];
          ov.created.unshift(newItem);
          appendLocalAudit('ADMIN_CREATE_LOAN', id);
        }
        this.saveLoanOverrides(ov);
        return { success: true, fallback: true, data: loanData };
      },

      async deleteLoan(loanId) {
        const ov = this.getLoanOverrides();
        ov.created = (ov.created || []).filter(l => l.id !== loanId);
        if (ov.updated && ov.updated[loanId]) delete ov.updated[loanId];
        ov.deletedIds = Array.from(new Set([...(ov.deletedIds || []), loanId]));
        this.saveLoanOverrides(ov);
        appendLocalAudit('ADMIN_DELETE_LOAN', loanId);
        return { success: true, fallback: true };
      },

      async getUsers() {
        if (!isDemoSession()) {
          const res = await request('/admin/users', { method: 'GET' });
          if (res.success) return res;
          if (!config.enableLocalFallback || !isBackendUnavailable(res)) return res;
        }
        const users = await ensureSeededDemoAdmin();
        return {
          success: true,
          fallback: true,
          data: users.map(({ passwordHash: _p, ...safe }) => ({
            ...safe,
            isActive: safe.isActive !== false
          }))
        };
      },

      async createUser(userData) {
        if (!isDemoSession()) {
          const res = await request('/admin/users', {
            method: 'POST',
            body: JSON.stringify(userData)
          });
          if (res.success) return res;
          if (!config.enableLocalFallback || !isBackendUnavailable(res)) return res;
        }
        const users = await ensureSeededDemoAdmin();
        const email = (userData.email || '').trim().toLowerCase();
        const mobile = (userData.mobile || '').trim();
        if (users.some(u => (email && u.email === email) || (mobile && u.mobile === mobile))) {
          return { success: false, error: { message: 'A user with this email or mobile already exists.' } };
        }
        const passwordHash = await hashDemoPassword(userData.password || '');
        const newUser = {
          id: 'demo-' + Date.now(),
          fullName: (userData.fullName || '').trim(),
          email,
          mobile,
          state: (userData.state || '').trim(),
          role: userData.role === 'ADMIN' ? 'ADMIN' : 'FARMER',
          isActive: true,
          passwordHash,
          demoMode: true,
          createdAt: new Date().toISOString()
        };
        users.push(newUser);
        saveDemoUsers(users);
        appendLocalAudit('ADMIN_CREATE_USER', `${newUser.email || newUser.mobile}:${newUser.role}`);
        const { passwordHash: _p, ...safe } = newUser;
        return { success: true, fallback: true, data: safe };
      },

      async updateUser(userId, updates) {
        if (!isDemoSession()) {
          const res = await request(`/admin/users/${encodeURIComponent(userId)}`, {
            method: 'PUT',
            body: JSON.stringify(updates)
          });
          if (res.success) return res;
          if (!config.enableLocalFallback || !isBackendUnavailable(res)) return res;
        }
        const current = getCurrentUser();
        if (current && String(current.id) === String(userId) && (updates.role === 'FARMER' || updates.isActive === false)) {
          return { success: false, error: { message: 'You cannot demote or suspend your own active admin account.' } };
        }
        const users = await ensureSeededDemoAdmin();
        const idx = users.findIndex(u => String(u.id) === String(userId));
        if (idx < 0) return { success: false, error: { message: 'User not found.' } };
        if (updates.role) users[idx].role = updates.role === 'ADMIN' ? 'ADMIN' : 'FARMER';
        if (updates.isActive !== undefined) users[idx].isActive = Boolean(updates.isActive);
        saveDemoUsers(users);
        appendLocalAudit('ADMIN_UPDATE_USER', `${userId}:${users[idx].role}:${users[idx].isActive}`);
        const { passwordHash: _p, ...safe } = users[idx];
        return { success: true, fallback: true, data: safe };
      },

      async getApplications() {
        if (!isDemoSession()) {
          const res = await request('/admin/applications', { method: 'GET' });
          if (res.success) return res;
          if (!config.enableLocalFallback || !isBackendUnavailable(res)) return res;
        }
        const progress = readJsonStorage(config.progressKey || 'krishi_app_progress', {});
        const cur = getCurrentUser();
        const rows = Object.entries(progress).map(([schemeId, status], i) => ({
          id: i + 1,
          userId: cur ? cur.id : 'guest',
          farmerName: cur ? cur.fullName : 'Local Workspace Farmer',
          email: cur ? cur.email : '',
          schemeId,
          schemeName: schemeId,
          status,
          notes: '',
          updatedAt: new Date().toISOString()
        }));
        return { success: true, fallback: true, data: rows };
      },

      async updateApplication(appId, status, notes) {
        if (!isDemoSession()) {
          const res = await request(`/admin/applications/${encodeURIComponent(appId)}`, {
            method: 'PUT',
            body: JSON.stringify({ status, notes })
          });
          if (res.success) return res;
          if (!config.enableLocalFallback || !isBackendUnavailable(res)) return res;
        }
        return { success: true, fallback: true };
      },

      async getSettings() {
        if (!isDemoSession()) {
          const res = await request('/admin/settings', { method: 'GET' });
          if (res.success) return res;
          if (!config.enableLocalFallback || !isBackendUnavailable(res)) return res;
        }
        return { success: true, fallback: true, data: this.getLocalSiteSettings() };
      },

      async saveSettings(settings) {
        if (!isDemoSession()) {
          const res = await request('/admin/settings', {
            method: 'PUT',
            body: JSON.stringify(settings)
          });
          if (res.success) {
            writeJsonStorage(config.adminSiteSettingsKey || 'krishi_admin_site_settings', res.data);
            return res;
          }
          if (!config.enableLocalFallback || !isBackendUnavailable(res)) return res;
        }
        const merged = { ...this.getLocalSiteSettings(), ...(settings || {}), updatedAt: new Date().toISOString() };
        writeJsonStorage(config.adminSiteSettingsKey || 'krishi_admin_site_settings', merged);
        appendLocalAudit('ADMIN_UPDATE_SETTINGS', 'site_settings');
        return { success: true, fallback: true, data: merged };
      },

      resetLocalOverrides() {
        localStorage.removeItem(config.adminSchemeOverridesKey || 'krishi_admin_scheme_overrides');
        localStorage.removeItem(config.adminLoanOverridesKey || 'krishi_admin_loan_overrides');
        localStorage.removeItem(config.adminSiteSettingsKey || 'krishi_admin_site_settings');
        appendLocalAudit('ADMIN_RESET_LOCAL_OVERRIDES', 'all');
        return true;
      }
    }
  };
})();

if (typeof window !== 'undefined') {
  window.KrishiApi = KrishiApi;
}
