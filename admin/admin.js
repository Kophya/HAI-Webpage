/*
   ADMIN PAGE - sign-in, top bar, tabs and language
   ================================================
   This file runs admin.html. It:
   - shows the sign-in view until someone signs in (admin/auth.js),
   - shows the top bar (who is signed in, role, Sign out, language),
   - switches between the tabs (Bookings, Charts, Booth map, Booth types &
     prices, Event details, Admins),
   - gives the other admin files a few shared tools through `adminApp`.

   Other admin files (bookings.js, admins.js, export.js) register themselves:
     adminApp.onReady(fn)            fn(user) runs once someone is signed in
     adminApp.onLanguage(fn)         fn(lang) runs when the language changes
     adminApp.onSection(name, fn)    fn() runs each time that tab is opened
*/
(function () {
  'use strict';

  const TEXT = window.ADMIN_TEXT;
  const SECTIONS = ['bookings', 'charts', 'map', 'types', 'event', 'admins'];
  const OWNER_ONLY_SECTIONS = ['admins'];

  // --- PAGE STATE ---
  let lang = 'en';          // 'en' or 'hm'
  let user = null;          // the signed-in admin { email, name, role }
  let settings = null;      // event settings (booth types, booths, event)
  let currentSection = null;
  const readyListeners = [];
  const languageListeners = [];
  const sectionListeners = {};

  // --- TEXTS ---
  // A text in the active language, with {placeholders} filled in
  function t(key, values) {
    const text = (TEXT[lang] && TEXT[lang][key]) || TEXT.en[key] || key;
    return values ? fillText(text, values) : text;
  }

  // Set an element's text from a text name and remember it, so it is
  // re-translated when the language changes
  function setText(el, key, values) {
    if (!el) return;
    el.setAttribute('data-text-key', key);
    if (values) el.setAttribute('data-text-values', JSON.stringify(values));
    else el.removeAttribute('data-text-values');
    el.textContent = t(key, values);
  }

  // Re-translate everything set with setText()
  function retranslateDynamicTexts() {
    document.querySelectorAll('[data-text-key]').forEach(el => {
      const raw = el.getAttribute('data-text-values');
      el.textContent = t(el.getAttribute('data-text-key'), raw ? JSON.parse(raw) : null);
    });
  }

  // Switch the admin page to English ('en') or Hmong ('hm')
  function setLanguage(newLang) {
    lang = newLang === 'hm' ? 'hm' : 'en';
    saveLanguagePref(lang);
    setDocumentLanguage(lang);
    applyTranslations(TEXT[lang]);
    retranslateDynamicTexts();
    const toggle = document.getElementById('btn-language-toggle');
    if (toggle) toggle.textContent = languageButtonText(lang); // names the language it switches to
    document.title = `${t('admin_page_title')} – HAI`;
    languageListeners.forEach(fn => fn(lang));
  }

  // --- FORM MESSAGES ---
  // Show a message next to a form field: the element "<inputId>-error".
  // The text is re-translated when the language changes.
  function showFieldError(inputId, key, values) {
    const input = document.getElementById(inputId);
    const box = document.getElementById(`${inputId}-error`);
    if (!box) return;
    setText(box, key, values);
    box.hidden = false;
    if (input) {
      input.setAttribute('aria-invalid', 'true');
      input.setAttribute('aria-describedby', box.id);
    }
  }

  // Hide all field messages inside a form (or other container)
  function clearFieldErrors(container) {
    container.querySelectorAll('.field-error').forEach(box => {
      box.hidden = true;
      box.textContent = '';
      box.removeAttribute('data-text-key');
    });
    container.querySelectorAll('[aria-invalid]').forEach(input => input.removeAttribute('aria-invalid'));
  }

  // Show a message box (role="alert"); kind is "error" or "success"
  function showMessage(boxId, key, values, kind) {
    const box = document.getElementById(boxId);
    if (!box) return;
    setText(box, key, values);
    box.className = `form-message form-message-${kind || 'error'}`;
    box.hidden = false;
  }

  function hideMessage(boxId) {
    const box = document.getElementById(boxId);
    if (box) box.hidden = true;
  }

  // --- SAVING ONCE ---
  // Run `work` (an async function) with the button disabled, so a double
  // click or pressing Enter twice saves only once. While it runs, further
  // calls with the same button do nothing. The button is enabled again
  // afterwards, also when saving fails.
  const savingButtons = new Set();

  async function whileSaving(buttonId, work) {
    if (savingButtons.has(buttonId)) return;
    savingButtons.add(buttonId);
    const button = document.getElementById(buttonId);
    if (button) {
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
    }
    try {
      await work();
    } finally {
      savingButtons.delete(buttonId);
      if (button) {
        button.disabled = false;
        button.removeAttribute('aria-busy');
      }
    }
  }

  // --- SETTINGS: SAVING ONE PART AND TELLING THE OTHER TABS ---
  // The map editor, booth types and event details each change only their
  // own part of the settings. saveSettingsPart reads the latest saved
  // settings, lets `change(copy)` change its part, and saves through the
  // store (owners only, checked there). Every tab that registered with
  // onSettings(fn) is then told about the new settings.
  const settingsListeners = [];

  function settingsSaved(saved) {
    settings = saved;
    settingsListeners.forEach(fn => fn(saved));
  }

  async function saveSettingsPart(part, change) {
    const copy = JSON.parse(JSON.stringify(await store.getSettings()));
    change(copy);
    const saved = await store.saveSettings(copy, part);
    settingsSaved(saved);
    return saved;
  }

  // --- PROBLEMS AND WARNINGS LISTS ---
  // Show settings problems (they stop saving) and warnings (they do not)
  // in a box: problems are { code, values } from store.checkSettings,
  // warnings come from store.settingsWarnings. Options (optional):
  //   publish  true on the map tab: the titles say "publish", not "save"
  //   restore  true for a backup file: the warnings say "restore"
  //   onBooth  fn(boothId): booth numbers in warnings become buttons that
  //            call it (the map editor selects that booth)
  function showChecks(boxId, problems, warnings, options) {
    const box = document.getElementById(boxId);
    if (!box) return;
    const opts = options || {};
    box.innerHTML = '';
    addCheckList(box, opts.publish ? 'errors_title_map' : 'errors_title', 'problem-list',
      (problems || []).map(p => ({ key: `backup_error_${p.code}`, values: p.values })), null);
    const warningsTitle = opts.publish ? 'warnings_title_map' : opts.restore ? 'warnings_title_restore' : 'warnings_title';
    addCheckList(box, warningsTitle, 'warning-list',
      (warnings || []).map(w => ({ key: `warning_${w.code}`, values: w.values })), opts.onBooth || null);
    box.hidden = !box.children.length;
  }

  function addCheckList(box, titleKey, className, items, onBooth) {
    if (!items.length) return;
    const title = makeEl('p', `${className}-title`);
    setText(title, titleKey);
    box.appendChild(title);
    const list = makeEl('ul', className);
    items.slice(0, 30).forEach(item => {
      const li = makeEl('li');
      const key = TEXT.en[item.key] ? item.key : 'error_unexpected';
      if (onBooth && item.values && (item.values.booth || item.values.other)) textWithBoothButtons(li, key, item.values, onBooth);
      else setText(li, key, item.values);
      list.appendChild(li);
    });
    box.appendChild(list);
  }

  // Fill `li` with a text whose {booth} and {other} are buttons, e.g.
  // "Booth [14] overlaps booth [15]." Pressing a number calls onBooth(id).
  // (Not re-translated by setText; the map editor redraws its list when
  // the language changes.)
  function textWithBoothButtons(li, key, values, onBooth) {
    t(key).split(/(\{[a-z]+\})/).forEach(part => {
      const name = /^\{([a-z]+)\}$/.test(part) ? part.slice(1, -1) : null;
      if (!name || values[name] === undefined) return li.appendChild(document.createTextNode(part));
      if (name !== 'booth' && name !== 'other') return li.appendChild(document.createTextNode(String(values[name])));
      const id = String(values[name]);
      const button = makeEl('button', 'booth-link', id);
      button.type = 'button';
      button.setAttribute('data-select-booth', id);
      button.setAttribute('aria-label', t('aria_select_booth', { booth: id }));
      button.addEventListener('click', () => onBooth(id));
      li.appendChild(button);
    });
  }

  // Text name for an error from auth.js or store.js (falls back to a general message)
  function errorKey(err, prefix) {
    const key = `${prefix || 'auth_error_'}${err && err.code}`;
    return TEXT.en[key] ? key : 'error_unexpected';
  }

  // --- DEMO BANNER ---
  // Shown in demo mode in both languages; it cannot be closed
  function showDemoBanner() {
    const banner = document.getElementById('demo-banner');
    if (!banner) return;
    banner.hidden = store.mode !== 'demo';
    document.getElementById('demo-banner-en').textContent = TEXT.en.demo_banner_short;
    document.getElementById('demo-banner-hm').textContent = TEXT.hm.demo_banner_short;
    document.getElementById('demo-banner-long-en').textContent = TEXT.en.demo_banner;
    document.getElementById('demo-banner-long-hm').textContent = TEXT.hm.demo_banner;
  }

  // ===========================================================================
  // WHERE TO GO AFTER SIGNING IN (?next=...)
  // A receipt opened while signed out sends you here with
  // ?next=receipt.html?booth=14..., and you go back there after signing in.
  // Only these two kinds of addresses are followed, so a link can never send
  // an admin to another website:
  //   receipt.html?<letters, digits, = & ~ _ ->   or   #<tab name>
  // ===========================================================================
  const NEXT_PATTERNS = [/^receipt\.html\?[A-Za-z0-9=&~_-]*$/, /^#[a-z]+$/];

  // The address to go to, or null if it is not allowed
  function safeNext(value) {
    const text = String(value || '');
    return NEXT_PATTERNS.some(pattern => pattern.test(text)) ? text : null;
  }

  // Read ?next= once, and take it out of the address bar
  function takeNextFromAddress() {
    const params = new URLSearchParams(window.location.search);
    const next = safeNext(params.get('next'));
    if (params.has('next') && window.history && window.history.replaceState) {
      params.delete('next');
      const query = params.toString();
      window.history.replaceState(null, '', `${window.location.pathname}${query ? '?' + query : ''}${window.location.hash}`);
    }
    return next;
  }
  let nextAddress = null; // set when the page starts

  // After signing in: go to the receipt (returns true) or stay here.
  // The address is rebuilt from a fixed "receipt.html?" plus the checked
  // receipt values, so nothing from the link can change where it goes.
  function followNext() {
    if (!nextAddress || nextAddress.startsWith('#')) return false;
    const given = new URLSearchParams(nextAddress.slice(nextAddress.indexOf('?') + 1));
    const query = new URLSearchParams();
    ['booth', 'booking', 'mode', 'seed', 'lang'].forEach(name => {
      const value = given.get(name);
      if (value && /^[A-Za-z0-9~_-]{1,40}$/.test(value)) query.set(name, value);
    });
    window.location.assign('receipt.html?' + query.toString());
    return true;
  }

  // ===========================================================================
  // SIGN-IN VIEW
  // ===========================================================================
  function showSignIn() {
    document.getElementById('view-app').hidden = true;
    document.getElementById('view-signin').hidden = false;
    document.getElementById('topbar-user').hidden = true;
    document.getElementById('btn-sign-out').hidden = true;
    document.getElementById('signin-demo').hidden = auth.mode !== 'demo';
    document.getElementById('btn-magic-link').hidden = auth.mode === 'demo';
  }

  // Read and check the sign-in form; returns { email, password } or null
  function readSignInForm(needPassword) {
    const form = document.getElementById('form-signin');
    clearFieldErrors(form);
    hideMessage('signin-message');
    const email = document.getElementById('signin-email').value.trim();
    const password = document.getElementById('signin-password').value;
    let ok = true;
    if (!email) { showFieldError('signin-email', 'error_required_email'); ok = false; }
    if (needPassword && !password) { showFieldError('signin-password', 'error_required_password'); ok = false; }
    return ok ? { email, password } : null;
  }

  // Run a sign-in attempt and open the admin pages if it works
  async function attemptSignIn(signInCall) {
    try {
      const signedIn = await signInCall();
      document.getElementById('signin-password').value = '';
      if (followNext()) return;
      await showApp(signedIn);
    } catch (err) {
      console.warn('Sign-in failed:', err);
      showMessage('signin-message', errorKey(err));
    }
  }

  function setupSignInEvents() {
    document.getElementById('form-signin').addEventListener('submit', (e) => {
      e.preventDefault();
      const values = readSignInForm(true);
      if (values) attemptSignIn(() => auth.signIn(values.email, values.password));
    });
    document.getElementById('btn-demo-owner').addEventListener('click', () => attemptSignIn(() => auth.signInDemo('owner')));
    document.getElementById('btn-demo-staff').addEventListener('click', () => attemptSignIn(() => auth.signInDemo('staff')));
    document.getElementById('btn-magic-link').addEventListener('click', async () => {
      const values = readSignInForm(false);
      if (!values) return;
      try {
        await auth.sendMagicLink(values.email);
        showMessage('signin-message', 'magic_link_sent', null, 'success');
      } catch (err) {
        showMessage('signin-message', errorKey(err));
      }
    });
  }

  // ===========================================================================
  // SIGNED-IN VIEW: top bar and tabs
  // ===========================================================================
  async function showApp(signedInUser) {
    user = signedInUser;
    document.getElementById('view-signin').hidden = true;
    document.getElementById('view-app').hidden = false;
    document.getElementById('btn-sign-out').hidden = false;
    document.getElementById('topbar-user').hidden = false;
    setText(document.getElementById('topbar-user-name'), 'signed_in_as', { name: user.name || user.email });
    setText(document.getElementById('topbar-user-role'), `role_${user.role}`);
    document.getElementById('tab-admins').hidden = user.role !== 'owner';

    for (const fn of readyListeners) await fn(user);
    const fromNext = nextAddress && nextAddress.startsWith('#') ? nextAddress.slice(1) : '';
    const fromAddress = fromNext || window.location.hash.replace('#', '');
    showSection(SECTIONS.includes(fromAddress) ? fromAddress : 'bookings');
  }

  // Open one tab and hide the others. Owner-only tabs fall back to Bookings.
  function showSection(name) {
    if (!SECTIONS.includes(name)) name = 'bookings';
    if (OWNER_ONLY_SECTIONS.includes(name) && (!user || user.role !== 'owner')) name = 'bookings';
    currentSection = name;
    SECTIONS.forEach(section => {
      const tab = document.getElementById(`tab-${section}`);
      const panel = document.getElementById(`section-${section}`);
      tab.setAttribute('aria-selected', section === name ? 'true' : 'false');
      tab.classList.toggle('active', section === name);
      panel.hidden = section !== name;
    });
    if (window.history && window.history.replaceState) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#${name}`);
    }
    (sectionListeners[name] || []).forEach(fn => fn());
  }

  // Sign out and reload, so no personal data stays on the screen
  async function signOut() {
    await auth.signOut();
    window.location.replace(`${window.location.pathname}${window.location.search}`);
  }

  // --- BACK BUTTON AFTER SIGNING OUT ---
  // Browsers can show a page again from memory (Back button) without
  // running it again. Then check who is signed in; if that changed (e.g.
  // signed out in another tab), hide everything at once and reload.
  function hidePrivateData() {
    document.getElementById('view-app').hidden = true;
    ['bookings-table-body', 'bookings-table-foot', 'admins-table-body', 'detail-payments', 'detail-history', 'detail-summary'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.innerHTML = '';
    });
    document.querySelectorAll('.panel-overlay').forEach(panel => { panel.hidden = true; });
  }

  async function recheckSession() {
    let current = null;
    try {
      current = await auth.currentUser();
    } catch (err) {
      current = null;
    }
    const unchanged = current && user ? current.email === user.email && current.role === user.role : !current && !user;
    if (unchanged) return;
    hidePrivateData();
    window.location.reload();
  }

  function setupAppEvents() {
    SECTIONS.forEach(section => {
      document.getElementById(`tab-${section}`).addEventListener('click', () => showSection(section));
    });
    document.getElementById('btn-sign-out').addEventListener('click', signOut);
    document.getElementById('btn-language-toggle').addEventListener('click', () => {
      setLanguage(lang === 'en' ? 'hm' : 'en');
    });
    window.addEventListener('pageshow', (event) => {
      if (event.persisted) recheckSession();
    });
  }

  // ===========================================================================
  // START
  // ===========================================================================
  async function start() {
    nextAddress = takeNextFromAddress();
    setupSignInEvents();
    setupAppEvents();
    setLanguage(detectStartLanguage());
    showDemoBanner();
    try {
      settings = await store.getSettings();
    } catch (err) {
      console.error('Could not load the event settings; using the built-in template.', err);
      settings = JSON.parse(JSON.stringify(window.HAI_DEFAULT_SETTINGS));
    }

    let signedIn = null;
    try {
      signedIn = await auth.currentUser();
    } catch (err) {
      console.warn('Could not check who is signed in:', err);
    }
    if (signedIn && followNext()) return;
    if (signedIn) await showApp(signedIn);
    else showSignIn();
  }

  // --- TOOLS FOR THE OTHER ADMIN FILES ---
  window.adminApp = {
    t: t,
    has: (key) => Object.prototype.hasOwnProperty.call(TEXT.en, key),
    setText: setText,
    showFieldError: showFieldError,
    clearFieldErrors: clearFieldErrors,
    showMessage: showMessage,
    hideMessage: hideMessage,
    errorKey: errorKey,
    whileSaving: whileSaving,
    saveSettingsPart: saveSettingsPart,
    settingsSaved: settingsSaved,
    onSettings: (fn) => settingsListeners.push(fn),
    showChecks: showChecks,
    safeNext: safeNext,
    get nextAddress() { return nextAddress; },
    showSection: showSection,
    setLanguage: setLanguage,
    onReady: (fn) => readyListeners.push(fn),
    onLanguage: (fn) => languageListeners.push(fn),
    onSection: (name, fn) => { (sectionListeners[name] = sectionListeners[name] || []).push(fn); },
    get lang() { return lang; },
    get user() { return user; },
    get settings() { return settings; },
    set settings(value) { settings = value; },
    get currentSection() { return currentSection; }
  };

  document.addEventListener('DOMContentLoaded', () => {
    window.appReady = start();
  });
})();
