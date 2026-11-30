/*
   ADMIN SIGN-IN (auth) - who is signed in to the admin pages
   ==========================================================
   Like store.js this file has two "backends", picked by the site mode:

   - demo: pretend accounts kept in this browser. Two accounts exist from the
           start (both with the password "demo", which is fine because nothing
           in demo mode is real):
             owner@example.com  (role "owner": can add and remove admins)
             staff@example.com  (role "staff")
           The list of admins is kept in localStorage ("hai_demo_admins"), and
           so is the sign-in ("hai_demo_session"), so receipts opened in a new
           tab work too. It lasts until Sign out.
   - live: Supabase Auth (email + password, or an emailed sign-in link). The
           login token is kept in sessionStorage. Roles come from an "admins"
           table in the database.
           TODO(milestone-4): create the "admins" table (email, name, role)
           with row-level security so only signed-in owners can change it and
           only admins can read it; refresh the login token before it expires
           (it currently just signs the admin out); test this whole backend
           against a test project. Never put a service-role key in this file.

   Every function is "async": call it with `await auth.signIn(...)`.
   A signed-in user looks like: { email, name, role: 'owner' | 'staff' }

   Errors have a `code` that the admin page turns into a translated message:
     bad_login, not_signed_in, owner_only, invalid_email, invalid_name,
     invalid_role, duplicate_admin, last_owner, remove_self, not_admin,
     not_found, network, not_available
*/
(function () {
  'use strict';

  const SITE = window.HAI_SITE || {};
  const MODE = (window.store && window.store.mode) || 'demo';

  // Browser storage key names
  const KEYS = {
    demoAdmins: 'hai_demo_admins',
    demoSession: 'hai_demo_session',
    liveSession: 'hai_live_session'
  };

  // Demo accounts (made up; the password is shown on the demo sign-in page)
  const DEMO_PASSWORD = 'demo';
  const DEMO_ADMINS = [
    { email: 'owner@example.com', name: 'Demo Owner', role: 'owner' },
    { email: 'staff@example.com', name: 'Demo Staff', role: 'staff' }
  ];

  const ROLES = ['owner', 'staff'];
  const NAME_LIMIT = 100;
  const EMAIL_LIMIT = 254;

  // --- SMALL HELPERS ---
  function authError(code, message) {
    const error = new Error(message || code);
    error.code = code;
    return error;
  }

  function cleanEmail(value) {
    return String(value ?? '').trim().toLowerCase();
  }

  function isEmail(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= EMAIL_LIMIT;
  }

  // Read/write JSON in localStorage or sessionStorage, never throwing
  function readJson(storage, key, fallback) {
    try {
      const raw = window[storage].getItem(key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (err) {
      return fallback;
    }
  }

  function writeJson(storage, key, value) {
    try {
      window[storage].setItem(key, JSON.stringify(value));
    } catch (err) {
      console.warn(`Could not save "${key}" in the browser.`, err);
    }
  }

  function removeKey(storage, key) {
    try {
      window[storage].removeItem(key);
    } catch (err) {
      // Storage is blocked; nothing to remove
    }
  }

  // Write an entry in the history log (store.js), if the store supports it
  function logHistory(action, summary, details) {
    if (window.store && window.store.logHistory) {
      return window.store.logHistory(action, '', summary, details);
    }
    return Promise.resolve();
  }

  // ===========================================================================
  // DEMO BACKEND - pretend accounts in this browser
  // ===========================================================================
  const demoBackend = {
    async listAdmins() {
      const saved = readJson('localStorage', KEYS.demoAdmins, null);
      return Array.isArray(saved) ? saved : DEMO_ADMINS.map(a => Object.assign({}, a));
    },

    async saveAdmins(admins) {
      writeJson('localStorage', KEYS.demoAdmins, admins);
    },

    async signIn(email, password) {
      const admins = await demoBackend.listAdmins();
      const admin = admins.find(a => a.email === cleanEmail(email));
      if (!admin || password !== DEMO_PASSWORD) throw authError('bad_login');
      writeJson('localStorage', KEYS.demoSession, { email: admin.email });
      return Object.assign({}, admin);
    },

    async sendMagicLink() {
      throw authError('not_available', 'Sign-in links are not sent in demo mode.');
    },

    async signOut() {
      removeKey('localStorage', KEYS.demoSession);
    },

    // The signed-in admin, or null. Someone removed from the admin list is
    // signed out straight away.
    async currentUser() {
      const session = readJson('localStorage', KEYS.demoSession, null);
      if (!session || !session.email) return null;
      const admins = await demoBackend.listAdmins();
      const admin = admins.find(a => a.email === session.email);
      return admin ? Object.assign({}, admin) : null;
    },

    async addAdmin(admin) {
      const admins = await demoBackend.listAdmins();
      admins.push(admin);
      await demoBackend.saveAdmins(admins);
    },

    async removeAdmin(email) {
      const admins = await demoBackend.listAdmins();
      await demoBackend.saveAdmins(admins.filter(a => a.email !== email));
    }
  };

  // ===========================================================================
  // LIVE BACKEND - Supabase Auth through its web (REST) addresses
  // Untested until Milestone 4 (see the TODO at the top of this file).
  // ===========================================================================
  function liveSession() {
    return readJson('sessionStorage', KEYS.liveSession, null);
  }

  function liveHeaders(token, extra) {
    return Object.assign({
      'apikey': SITE.supabaseKey,
      'Authorization': `Bearer ${token || SITE.supabaseKey}`,
      'Content-Type': 'application/json'
    }, extra || {});
  }

  // Send a request to Supabase and return the JSON answer (or null)
  async function liveRequest(path, options) {
    let response;
    try {
      response = await fetch(`${SITE.supabaseUrl}${path}`, options);
    } catch (err) {
      throw authError('network', 'Could not reach the database.');
    }
    if (response.status === 400 || response.status === 401) throw authError('bad_login');
    if (!response.ok) throw authError('network', `Database answered ${response.status}.`);
    const text = await response.text();
    return text ? JSON.parse(text) : null;
  }

  // Keep a login token from Supabase in this browser tab
  function saveLiveSession(data) {
    const session = {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresAt: Date.now() + (Number(data.expires_in) || 3600) * 1000,
      email: cleanEmail(data.user && data.user.email)
    };
    writeJson('sessionStorage', KEYS.liveSession, session);
    if (window.store) window.store.setAccessToken(session.accessToken);
    return session;
  }

  // --- SIGN-IN LINKS (emailed "magic links") ---
  // The link always returns to admin.html in the same folder as this page,
  // with no query string, e.g. https://example.org/hai/admin.html
  function magicLinkRedirect(loc) {
    const folder = loc.pathname.replace(/[^/]*$/, '');
    return `${loc.origin}${folder}admin.html`;
  }

  // The token from a sign-in link in the address, or null. Only accepted on
  // admin.html (some hosts show it as "/admin") and only with
  // type=magiclink, so other kinds of tokens are never used to sign in.
  function tokenFromAddress(loc) {
    if (!/\/admin(\.html)?$/.test(loc.pathname)) return null;
    const hash = new URLSearchParams(String(loc.hash || '').replace(/^#/, ''));
    if (hash.get('type') !== 'magiclink' || !hash.get('access_token')) return null;
    return {
      access_token: hash.get('access_token'),
      refresh_token: hash.get('refresh_token'),
      expires_in: hash.get('expires_in')
    };
  }

  // A sign-in link from the email returns here with the token in the address
  // (#access_token=...&type=magiclink). Save it, and always remove it from
  // the address bar, even if it is refused or checking it fails.
  async function readTokenFromAddress() {
    if (!String(window.location.hash).includes('access_token')) return;
    try {
      const token = tokenFromAddress(window.location);
      if (!token) return;
      const user = await liveRequest('/auth/v1/user', { headers: liveHeaders(token.access_token) });
      saveLiveSession(Object.assign({}, token, { user: user }));
    } finally {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }

  const liveBackend = {
    async listAdmins() {
      const session = liveSession();
      const rows = await liveRequest('/rest/v1/admins?select=email,name,role',
        { headers: liveHeaders(session && session.accessToken) });
      return (rows || []).map(r => ({ email: cleanEmail(r.email), name: r.name || '', role: r.role }));
    },

    async signIn(email, password) {
      const data = await liveRequest('/auth/v1/token?grant_type=password', {
        method: 'POST',
        headers: liveHeaders(null),
        body: JSON.stringify({ email: cleanEmail(email), password: String(password ?? '') })
      });
      saveLiveSession(data);
      const user = await liveBackend.currentUser();
      if (!user) {
        await liveBackend.signOut();
        throw authError('not_admin');
      }
      return user;
    },

    async sendMagicLink(email) {
      const back = encodeURIComponent(magicLinkRedirect(window.location));
      await liveRequest(`/auth/v1/otp?redirect_to=${back}`, {
        method: 'POST',
        headers: liveHeaders(null),
        body: JSON.stringify({ email: cleanEmail(email), create_user: false })
      });
    },

    async signOut() {
      const session = liveSession();
      removeKey('sessionStorage', KEYS.liveSession);
      if (window.store) window.store.setAccessToken(null);
      if (!session) return;
      try {
        await fetch(`${SITE.supabaseUrl}/auth/v1/logout`, { method: 'POST', headers: liveHeaders(session.accessToken) });
      } catch (err) {
        // Offline: the token is forgotten in this browser anyway
      }
    },

    async currentUser() {
      await readTokenFromAddress();
      const session = liveSession();
      if (!session || !session.accessToken) return null;
      if (Date.now() > session.expiresAt) {
        // TODO(milestone-4): use the refresh token instead of signing out
        await liveBackend.signOut();
        return null;
      }
      if (window.store) window.store.setAccessToken(session.accessToken);
      const admins = await liveBackend.listAdmins();
      return admins.find(a => a.email === session.email) || null;
    },

    async addAdmin(admin) {
      const session = liveSession();
      await liveRequest('/rest/v1/admins', {
        method: 'POST',
        headers: liveHeaders(session && session.accessToken, { 'Prefer': 'return=minimal' }),
        body: JSON.stringify(admin)
      });
    },

    async removeAdmin(email) {
      const session = liveSession();
      await liveRequest(`/rest/v1/admins?email=eq.${encodeURIComponent(email)}`, {
        method: 'DELETE',
        headers: liveHeaders(session && session.accessToken)
      });
    }
  };

  const backend = MODE === 'live' ? liveBackend : demoBackend;

  // ===========================================================================
  // CHECKS - the same rules in both modes
  // ===========================================================================
  // Throw unless the signed-in admin is an owner; returns that owner
  async function requireOwner() {
    const user = await backend.currentUser();
    if (!user) throw authError('not_signed_in');
    if (user.role !== 'owner') throw authError('owner_only');
    return user;
  }

  // Check a new admin's details; returns the cleaned-up admin
  function checkNewAdmin(details, admins) {
    const admin = {
      email: cleanEmail(details.email),
      name: String(details.name ?? '').trim(),
      role: details.role
    };
    if (!isEmail(admin.email)) throw authError('invalid_email');
    if (admin.name.length > NAME_LIMIT) throw authError('invalid_name');
    if (!ROLES.includes(admin.role)) throw authError('invalid_role');
    if (admins.some(a => a.email === admin.email)) throw authError('duplicate_admin');
    return admin;
  }

  function forgetSessionData() {
    try {
      Object.keys(window.sessionStorage).filter(key => key.startsWith('hai_')).forEach(key => removeKey('sessionStorage', key));
    } catch (err) {
      // Storage is blocked; nothing was kept
    }
    if (window.store && window.store.forgetPrivateData) window.store.forgetPrivateData();
  }

  // ===========================================================================
  // PUBLIC AUTH - the only thing the admin pages use
  // ===========================================================================
  window.auth = {
    mode: MODE,
    demoPassword: MODE === 'demo' ? DEMO_PASSWORD : null,
    demoAccounts: MODE === 'demo' ? DEMO_ADMINS.map(a => a.email) : [],
    roles: ROLES,

    signIn: (email, password) => backend.signIn(email, password),

    // Demo only: one-click sign-in as the demo owner or demo staff member
    signInDemo: async (role) => {
      if (MODE !== 'demo') throw authError('not_available');
      const account = DEMO_ADMINS.find(a => a.role === role);
      return backend.signIn(account.email, DEMO_PASSWORD);
    },

    sendMagicLink: (email) => {
      if (!isEmail(cleanEmail(email))) return Promise.reject(authError('invalid_email'));
      return backend.sendMagicLink(email);
    },

    // Sign out, and forget everything with personal details kept for this
    // tab: every "hai_" key in sessionStorage and the store's memory copy
    signOut: async () => {
      await backend.signOut();
      forgetSessionData();
    },
    currentUser: () => backend.currentUser(),

    listAdmins: async () => {
      if (!(await backend.currentUser())) throw authError('not_signed_in');
      return backend.listAdmins();
    },

    // Owner only. details: { email, name, role: 'owner' | 'staff' }
    addAdmin: async (details) => {
      const owner = await requireOwner();
      const admin = checkNewAdmin(details, await backend.listAdmins());
      await backend.addAdmin(admin);
      await logHistory('admin_added', `${admin.email} (${admin.role}) added by ${owner.email}`, { email: admin.email, role: admin.role });
      return admin;
    },

    // Owner only. Nobody can remove themselves or the last owner.
    removeAdmin: async (email) => {
      const owner = await requireOwner();
      const target = cleanEmail(email);
      const admins = await backend.listAdmins();
      const admin = admins.find(a => a.email === target);
      if (!admin) throw authError('not_found');
      if (target === owner.email) throw authError('remove_self');
      if (admin.role === 'owner' && admins.filter(a => a.role === 'owner').length <= 1) throw authError('last_owner');
      await backend.removeAdmin(target);
      await logHistory('admin_removed', `${target} (${admin.role}) removed by ${owner.email}`, { email: target, role: admin.role });
    },

    limits: { name: NAME_LIMIT, email: EMAIL_LIMIT },

    // Only for tests.js: the sign-in link helpers
    forTests: { magicLinkRedirect, tokenFromAddress, readTokenFromAddress }
  };
})();
