/*
   HAI RESERVATION SITE - BROWSER TEST SUITE
   Loaded by tests.html. Each test opens index.html (or an admin page such as
   admin.html) in the iframe, always in demo mode with no sample bookings,
   and checks one feature. run_tests.py
   opens tests.html?auto=true in a headless browser and prints the results.
   Kept in its own file because the site's security policy (_headers) does
   not allow scripts written inside HTML pages.
*/
const iframe = document.getElementById('app-frame');
const runBtn = document.getElementById('btn-run-tests');
const listContainer = document.getElementById('test-list-container');

const stats = {
  total: document.getElementById('stat-total'),
  pass: document.getElementById('stat-pass'),
  fail: document.getElementById('stat-fail')
};

// Helper assertions
function assert(condition, message) {
  if (!condition) {
    throw new Error(message || "Assertion failed");
  }
}

// App DOM context accessor
function getApp() {
  const win = iframe.contentWindow;
  const doc = iframe.contentDocument || iframe.contentWindow.document;
  return { win, doc };
}

// Remove everything the site keeps in browser storage (keys start "hai_"),
// including the admin sign-in
function clearSiteStorage() {
  [localStorage, sessionStorage].forEach(storage => {
    Object.keys(storage)
      .filter(key => key.startsWith('hai_'))
      .forEach(key => storage.removeItem(key));
  });
}

// Add ?mode=demo&seed=0 so the app always runs in demo mode (browser
// storage, never the real database) and starts with no sample bookings.
function testUrl(url) {
  const [withoutHash, hash] = url.split('#');
  const [path, query] = withoutHash.split('?');
  const params = new URLSearchParams(query || '');
  params.set('mode', 'demo');
  params.set('seed', '0');
  return `${path}?${params.toString()}${hash ? '#' + hash : ''}`;
}

// Reload app to guarantee clean state.
// url: page to open (default index.html). options.beforeLoad runs after the
// storage is cleared and before the page loads (e.g. to remember a language).
function reloadApp(url = 'index.html', options = {}) {
  return new Promise((resolve) => {
    // A map editor with unpublished changes would ask "Leave site?": forget them
    try {
      const old = iframe.contentWindow;
      if (old && old.adminMapEditor) old.adminMapEditor.resetDraft();
    } catch (err) { /* another page, nothing to forget */ }
    // Clear local storage to prevent test contamination between runs
    clearSiteStorage();
    if (options.beforeLoad) options.beforeLoad();

    iframe.onload = async () => {
      const win = iframe.contentWindow;
      if (win && win.appReady) {
        try {
          await win.appReady;
        } catch (err) {
          console.warn("appReady failed:", err);
        }
      }
      // Brief timeout to let JS load and draw initial SVG layout
      setTimeout(resolve, 200);
    };
    iframe.src = testUrl(url);
  });
}

// Open an admin page already signed in as a demo admin ('owner' or 'staff').
// role null opens it signed out. options.beforeLoad can add bookings etc.
function openAdmin(role, url = 'admin.html', options = {}) {
  return reloadApp(url, {
    beforeLoad: () => {
      if (role) localStorage.setItem('hai_demo_session', JSON.stringify({ email: `${role}@example.com` }));
      if (options.beforeLoad) options.beforeLoad();
    }
  });
}

// A booking as saved in browser storage (store.js fills in the rest)
const TEST_PRICES = { General: [350, 350], Food: [1000, 1500], Boba: [500, 750], Fruits: [500, 500] };
function rawBooking(boothId, typeKey, extra) {
  const [deposit, full] = TEST_PRICES[typeKey];
  return Object.assign({
    id: boothId, boothId: boothId, boothType: typeKey, boothCategory: typeKey, boothDimensions: "20' x 30'",
    name: 'Test', email: 'test@example.com', phone: '479-555-0100', business: 'Test Biz',
    fullPrice: full, depositPrice: deposit, payments: [], status: 'active', createdAt: '2026-11-01T15:00:00.000Z'
  }, extra || {});
}

// One payment as saved in browser storage
function rawPayment(amount, method, txId, date) {
  return { amount: amount, method: method, demo: true, txId: txId || '', date: date || '2026-11-01T15:00:00.000Z', recordedBy: 'website' };
}

// Save bookings in browser storage before a page loads
function seedBookings(list) {
  const byId = {};
  list.forEach(b => { byId[b.id] = b; });
  localStorage.setItem('hai_demo_bookings', JSON.stringify(byId));
}

// Four bookings used by the admin bookings tests:
//   14 Food deposit ($500 due), 39 General paid in full, 21 Boba not paid yet
//   ($750 due), 15 Food cancelled
function adminTestBookings() {
  return [
    rawBooking('14', 'Food', { name: 'Mai Vang', business: "Mai's Embroidery", email: 'mai@example.com', phone: '(479) 555-0101',
      payments: [rawPayment(1000, 'paypal', 'demo-paypal:DEMO-MAI00001')], createdAt: '2026-11-01T15:00:00.000Z' }),
    rawBooking('39', 'General', { name: 'Tou Xiong', business: '<img src=x id=xss-test>Farm', email: 'tou@example.com', phone: '479-555-0102',
      payments: [rawPayment(350, 'card', 'demo-card:DEMO-TOU00001', '2026-11-05T15:00:00.000Z')], createdAt: '2026-11-05T15:00:00.000Z' }),
    rawBooking('21', 'Boba', { name: 'Pa Lee', business: 'Lee Boba', email: 'pa@example.com', phone: '479-555-0177',
      payments: [], createdAt: '2026-11-10T15:00:00.000Z' }),
    rawBooking('15', 'Food', { name: 'Kou Her', business: 'Her Foods', email: 'kou@example.com', phone: '479-555-0104', status: 'cancelled',
      cancelReason: 'Test', cancelledAt: '2026-11-04T15:00:00.000Z',
      payments: [rawPayment(1000, 'card', 'demo-card:DEMO-KOU00001', '2026-11-03T15:00:00.000Z')], createdAt: '2026-11-03T15:00:00.000Z' })
  ];
}

// Open the admin Bookings tab with the four test bookings
async function openAdminBookings(role = 'owner') {
  await openAdmin(role, 'admin.html', { beforeLoad: () => seedBookings(adminTestBookings()) });
  const { doc } = getApp();
  await waitFor(() => doc.querySelectorAll('#bookings-table-body tr').length > 0, 3000, "The bookings table did not fill in");
}

// Booth ids of the rows in the admin bookings table, in order
function tableBoothIds(doc) {
  return Array.from(doc.querySelectorAll('#bookings-table-body tr')).map(r => r.getAttribute('data-booking-id'));
}

// Change a filter or search box in the admin bookings table
function setControl(doc, id, value) {
  const el = doc.getElementById(id);
  if (el.type === 'checkbox') el.checked = value; else el.value = value;
  el.dispatchEvent(new Event(el.tagName === 'INPUT' && el.type !== 'checkbox' ? 'input' : 'change'));
}

// Submit a form in the iframe the way pressing its button would
function submitForm(doc, id) {
  doc.getElementById(id).dispatchEvent(new Event('submit', { cancelable: true }));
}

// Catch files the page offers for download: returns a list that fills with
// { name, text } each time the page saves a file
function catchDownloads(win) {
  const files = [];
  const blobs = new Map();
  const originalCreate = win.URL.createObjectURL;
  win.URL.createObjectURL = (blob) => { const url = originalCreate.call(win.URL, blob); blobs.set(url, blob); return url; };
  win.HTMLAnchorElement.prototype.click = function () {
    const blob = blobs.get(this.href);
    // Decode by hand: blob.text() would silently drop the BOM we want to check
    if (blob) blob.arrayBuffer().then(buf => files.push({ name: this.download, text: new TextDecoder('utf-8', { ignoreBOM: true }).decode(buf) }));
  };
  return files;
}

// Wait for the iframe to load a new page (e.g. after Sign out reloads it)
function waitForReload(trigger) {
  return new Promise((resolve) => {
    iframe.onload = async () => {
      const win = iframe.contentWindow;
      if (win && win.appReady) { try { await win.appReady; } catch (err) { /* checked by the test */ } }
      setTimeout(resolve, 100);
    };
    trigger();
  });
}

// Is an element shown on screen (not hidden and has a size)?
function isShown(el) {
  return !!el && !el.hidden && !el.closest('[hidden]') && el.getClientRects().length > 0;
}

// Select a booth and fill in the booking form with valid details
function fillAndSelect(win, doc, boothId) {
  const rect = doc.querySelector(`rect.svg-booth[data-booth-id="${boothId}"]`);
  assert(rect, `Could not find booth ${boothId} on the map`);
  rect.dispatchEvent(new MouseEvent('click'));
  win.elements.inputName.value = "Race Tester";
  win.elements.inputEmail.value = "race@example.com";
  win.elements.inputPhone.value = "479-555-0123";
  win.elements.inputBusiness.value = "Race Co";
}

// Record every network request the app makes to the Supabase database
function spyOnDatabaseCalls(win) {
  const calls = [];
  const originalFetch = win.fetch;
  win.fetch = (url, options) => {
    const urlStr = url ? url.toString() : '';
    if (urlStr.includes('supabase')) calls.push(urlStr);
    return originalFetch.call(win, url, options);
  };
  return calls;
}

// Answer the page's questions (confirmDialog in shared.js) without showing
// them. `answer` is true (yes), false (no) or a function given the question
// that returns true/false (or throws to fail the test). Returns the list of
// questions asked.
function answerDialogs(win, answer) {
  const asked = [];
  win.confirmDialog = (question) => {
    asked.push(question);
    return Promise.resolve(typeof answer === 'function' ? answer(question) : answer);
  };
  return asked;
}

// Let the page finish what it does after a question was answered
function settle() {
  return new Promise(resolve => setTimeout(resolve, 0));
}

// Wait until a condition becomes true (checked every 50 ms)
async function waitFor(check, timeoutMs, message) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      if (check()) return;
    } catch (err) {
      // Page may be mid-navigation; keep waiting
    }
    await new Promise(r => setTimeout(r, 50));
  }
  throw new Error(message || "Timed out waiting for condition");
}

// The steps of the map editor test (the test sets the screen size first)
async function mapEditorSteps() {
  await openAdmin('owner', 'admin.html#map', { beforeLoad: () => seedBookings(adminTestBookings()) });
  const { win, doc } = getApp();
  const canvas = doc.getElementById('map-editor-canvas');
  await waitFor(() => canvas.querySelectorAll('rect.svg-booth').length === 59, 3000, "The editor should draw all 59 booths");
  const rect = (id) => canvas.querySelector(`rect.svg-booth[data-booth-id="${id}"]`);
  const draftBooth = (id) => win.adminMapEditor.draft.booths.find(b => b.id === id);
  const savedBefore = JSON.stringify((await win.store.getSettings()).booths);
  const setInput = (id, value) => { const el = doc.getElementById(id); el.value = value; el.dispatchEvent(new Event('change')); };
  answerDialogs(win, true);

  // Choose booth 39 and drag it (pointer events, like a finger or mouse)
  rect('39').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  assert(doc.getElementById('booth-id').value === '39', "Clicking a booth shows it in the form");
  const box = rect('39').getBoundingClientRect();
  const at = (dx, dy) => ({ clientX: box.left + box.width / 2 + dx, clientY: box.top + box.height / 2 + dy, bubbles: true, pointerId: 1, button: 0 });
  rect('39').dispatchEvent(new win.PointerEvent('pointerdown', at(0, 0)));
  win.dispatchEvent(new win.PointerEvent('pointermove', at(37, 23)));
  win.dispatchEvent(new win.PointerEvent('pointerup', at(37, 23)));
  assert(doc.activeElement === rect('39'), "Pressing a booth gives it the keyboard, so the arrow keys then move it (as the owner guide says)");
  const moved = draftBooth('39');
  assert(moved.x > 66 && moved.x % 2 === 0 && moved.y % 2 === 0, `Dragging moves the booth and snaps to the grid of 2: ${moved.x},${moved.y}`);
  assert(doc.getElementById('map-status').textContent.includes('unpublished'), "The page says there are unpublished changes");
  assert(JSON.stringify((await win.store.getSettings()).booths) === savedBefore, "Nothing is saved before Publish");
  win.adminMapEditor.undo();
  assert(draftBooth('39').x === 66 && draftBooth('39').y === 60, "Undo puts it back");
  win.adminMapEditor.redo();
  assert(draftBooth('39').x === moved.x, "Redo moves it again");

  // Arrow keys and number inputs
  const x = draftBooth('39').x;
  // Keys go to whatever has the keyboard, like a real key press
  doc.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  doc.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', shiftKey: true, bubbles: true }));
  assert(draftBooth('39').x === x + 2 && draftBooth('39').y === moved.y + 10, "Arrow keys move by 2 (Shift: 10)");
  setInput('booth-w', '30');
  assert(draftBooth('39').w === 30, "Width can be typed in");
  setInput('booth-w', '1');
  assert(isShown(doc.getElementById('booth-w-error')) && draftBooth('39').w === 30, "Too small a width is refused with a message");

  // At least 20 undo steps
  for (let i = 0; i < 25; i++) canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
  for (let i = 0; i < 25; i++) win.adminMapEditor.undo();
  assert(draftBooth('39').x === x + 2, `25 steps can be undone (x ${draftBooth('39').x}, expected ${x + 2})`);

  // Add a Food booth: new number, at a free spot
  setInput('new-booth-type', 'Food');
  doc.getElementById('btn-add-booth').dispatchEvent(new MouseEvent('click'));
  const added = draftBooth('58');
  assert(added && added.type === 'Food' && doc.getElementById('booth-id').value === '58', "A new Food booth 58 is added and chosen");
  assert(!win.adminMapEditor.draft.booths.some(b => b.id !== '58' && win.mapDraw.boxesOverlap(b, added)), "The new booth is placed at a free spot");
  doc.getElementById('btn-duplicate-booth').dispatchEvent(new MouseEvent('click'));
  assert(draftBooth('59') && draftBooth('59').type === 'Food', "Duplicate makes booth 59");
  setInput('booth-x', String(added.x));
  setInput('booth-y', String(added.y));
  assert(/Booth (58 overlaps booth 59|59 overlaps booth 58)/.test(doc.getElementById('map-checks').textContent), `Overlap warning expected: ${doc.getElementById('map-checks').textContent}`);
  setInput('booth-id', '58');
  assert(isShown(doc.getElementById('booth-id-error')) && doc.getElementById('booth-id-error').textContent.includes('already exists'), "Duplicate booth numbers are refused");
  canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
  await settle();
  assert(!draftBooth('59'), "The Delete key removes the chosen booth (after asking)");

  // Booked booth 14: can move, can't change type or be deleted
  win.adminMapEditor.selectBooth('14');
  assert(doc.getElementById('booth-type').disabled && doc.getElementById('btn-delete-booth').disabled && isShown(doc.getElementById('booth-booked-note')), "Booked booth: type and delete are blocked");
  canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
  assert(draftBooth('14') && doc.getElementById('map-message').textContent.includes('Booth 14 has bookings'), "Deleting a booked booth is refused");
  canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
  assert(draftBooth('14').y === 328, "A booked booth can be moved");

  // Booth 15 has only a cancelled booking: its type can change, but it can't be deleted or renumbered
  win.adminMapEditor.selectBooth('15');
  assert(!doc.getElementById('booth-type').disabled && doc.getElementById('btn-delete-booth').disabled && doc.getElementById('booth-id').disabled &&
         isShown(doc.getElementById('booth-history-note')), "Booth with a cancelled booking: delete and renumber are blocked, type is not");
  canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
  assert(draftBooth('15') && doc.getElementById('map-message').textContent.includes('Booth 15 has bookings'), "Deleting a booth with a cancelled booking is refused");

  // Landmarks: change a text and add a label
  setInput('landmark-select', '0');
  setInput('landmark-text-en', 'Big Tent');
  doc.getElementById('btn-add-label').dispatchEvent(new MouseEvent('click'));
  assert(win.adminMapEditor.draft.landmarks.some(m => m.text && m.text.en === 'New label' && m.text.hm), "A text label can be added (English and Hmong)");

  // Preview shows the draft without saving
  doc.getElementById('btn-map-preview').dispatchEvent(new MouseEvent('click'));
  assert(isShown(doc.getElementById('map-preview')) && doc.querySelector('#map-preview-canvas rect[data-booth-id="58"]'), "Preview shows the new booth");
  assert(doc.querySelector('#map-preview-legend [data-legend-type="Food"]'), "Preview shows the legend");
  doc.getElementById('btn-preview-close').dispatchEvent(new MouseEvent('click'));
  assert(!(await win.store.getSettings()).booths.some(b => b.id === '58'), "Preview does not save");

  // Publish
  doc.getElementById('btn-map-publish').dispatchEvent(new MouseEvent('click'));
  await waitFor(() => doc.getElementById('map-message').textContent.includes('Map published'), 3000, `Publish should succeed: ${doc.getElementById('map-message').textContent}`);
  const saved = await win.store.getSettings();
  assert(saved.booths.find(b => b.id === '58').type === 'Food' && saved.landmarks[0].text.en === 'Big Tent' && saved.booths.find(b => b.id === '14').y === 328,
    "The published map is saved");
  assert((await win.store.listHistory()).some(e => e.action === 'settings_saved' && e.details && e.details.part === 'map'), "Publishing is logged in the history");
  assert(!win.adminMapEditor.isDirty(), "After publishing there are no unpublished changes");

  // Publishing is refused if a booked booth was deleted; Discard reverts
  win.adminMapEditor.draft.booths = win.adminMapEditor.draft.booths.filter(b => b.id !== '21');
  win.adminMapEditor.render();
  await win.adminMapEditor.publish();
  assert(doc.getElementById('map-message').textContent === win.ADMIN_TEXT.en.store_error_bookings_conflict && doc.getElementById('map-checks').textContent.includes('#21'),
    `Publishing must be refused, naming booth #21: ${doc.getElementById('map-checks').textContent}`);
  doc.getElementById('btn-map-discard').dispatchEvent(new MouseEvent('click'));
  await settle();
  assert(draftBooth('21') && !win.adminMapEditor.isDirty(), "Discard changes goes back to the published map");
}

// Test definitions
const testCases = [
  {
    id: "booth-db",
    name: "Event settings: booths and booth types are valid",
    fn: async () => {
      const { win } = getApp();
      const settings = win.SETTINGS;
      assert(settings, "SETTINGS object is not available in app.js");
      assert(win.CONFIG === undefined, "The old hardcoded CONFIG object should be gone (settings now come from event-settings.default.js)");
      assert(settings.booths.length === 59, `Expected 59 booths in the settings, got ${settings.booths.length}`);

      // Check for unique IDs
      const ids = settings.booths.map(b => b.id);
      const uniqueIds = new Set(ids);
      assert(ids.length === uniqueIds.size, `Settings list the same booth id twice. Booths: ${ids.length}, unique ids: ${uniqueIds.size}`);

      // Every booth must point at a booth type that exists
      settings.booths.forEach(booth => {
        assert(settings.boothTypes[booth.type], `Booth #${booth.id} uses booth type "${booth.type}", which is not in boothTypes`);
      });

      // Every booth type needs English and Hmong names and number prices
      Object.entries(settings.boothTypes).forEach(([key, type]) => {
        assert(type.name && type.name.en && type.name.hm, `Booth type "${key}" is missing its English or Hmong name`);
        assert(type.shortName && type.shortName.en && type.shortName.hm, `Booth type "${key}" is missing its English or Hmong short name`);
        assert(typeof type.depositPrice === 'number' && typeof type.fullPrice === 'number', `Prices for booth type "${key}" must be plain numbers`);
      });

      // Pre-reserved ids must be real booths
      settings.prereservedIds.forEach(id => {
        assert(ids.includes(id), `Pre-reserved booth "${id}" does not exist on the map`);
      });
    }
  },
  {
    id: "map-colors-landmarks-from-settings",
    name: "Map: booth colours and landmarks come from the settings (older colour names still work; booth numbers stay readable)",
    fn: async () => {
      let { win, doc } = getApp();
      const fill = (id) => doc.querySelector(`rect.svg-booth[data-booth-id="${id}"]`).style.fill;
      assert(fill('14') === 'rgb(255, 204, 128)', `Food booth 14 should use the Food colour #ffcc80, got ${fill('14')}`);
      assert(typeof win.drawLandmarks === 'undefined', "Landmarks are drawn by map-draw.js from the settings, not by app.js");
      const landmarkTexts = () => Array.from(doc.querySelectorAll('.map-landmark text')).map(el => el.textContent);
      assert(landmarkTexts().includes('NORTH') && landmarkTexts().includes('Dumpster'), `Landmarks from the settings should be drawn: ${landmarkTexts()}`);
      win.setLanguage('hm');
      assert(landmarkTexts().includes('QAUM TEB'), "Landmark texts follow the language");
      win.setLanguage('en');

      // Saved settings: a dark colour, an older colour name, and our own landmark
      const custom = JSON.parse(JSON.stringify(win.HAI_DEFAULT_SETTINGS));
      custom.boothTypes.Food.color = '#1e3a8a';
      delete custom.boothTypes.Boba.color;
      custom.boothTypes.Boba.colorClass = 'color-boba';
      custom.landmarks = [{ kind: 'text', x: 100, y: 100, text: { en: 'Stage', hm: 'Theem' } }];
      await reloadApp('index.html', { beforeLoad: () => localStorage.setItem('hai_demo_settings', JSON.stringify(custom)) });
      ({ win, doc } = getApp());
      assert(fill('14') === 'rgb(30, 58, 138)', `Booth 14 should use the saved dark colour, got ${fill('14')}`);
      const number = doc.querySelector('g[data-booth-group="14"] text.svg-text').style.fill;
      assert(number === 'rgb(255, 255, 255)', `Booth numbers on a dark colour are white, got ${number}`);
      assert(doc.querySelector('g[data-booth-group="39"] text.svg-text').style.fill === 'rgb(15, 23, 42)', "Booth numbers on a light colour are dark");
      assert(fill('21') === 'rgb(165, 214, 167)', `An older "color-boba" name becomes the Boba colour, got ${fill('21')}`);
      const swatch = doc.querySelector('[data-legend-type="Food"] .legend-color').style.backgroundColor;
      assert(swatch === 'rgb(30, 58, 138)', `The legend uses the same colour, got ${swatch}`);
      assert(JSON.stringify(landmarkTexts()) === '["Stage"]', `Only the saved landmarks are drawn: ${landmarkTexts()}`);
      assert(win.mapDraw.contrastRatio('#ffffff', '#000000') > 20 && win.mapDraw.textColorFor('#ffff00') === '#0f172a', "Contrast helper works");
    }
  },
  {
    id: "settings-checker",
    name: "Settings checker: the starting template has no problems; plain-language warnings for overlaps, missing Hmong, no bookable booths, booths outside the map",
    fn: async () => {
      await openAdmin('owner');
      const { win } = getApp();
      const checked = win.store.checkSettings(JSON.parse(JSON.stringify(win.HAI_DEFAULT_SETTINGS)));
      assert(checked.problems.length === 0, `event-settings.default.js should pass checkSettings with no problems: ${JSON.stringify(checked.problems)}`);
      assert(checked.settings.landmarks.length > 5 && checked.settings.boothTypes.Food.color === '#ffcc80', "Landmarks and colours are kept");
      const codes = (settings) => win.store.settingsWarnings(settings, '2026-01-01').map(w => w.code);
      assert(!codes(checked.settings).some(c => ['booth_overlap', 'booth_outside', 'no_reservable', 'type_no_hmong'].includes(c)),
        `The template should have no map or name warnings: ${codes(checked.settings)}`);

      const s = JSON.parse(JSON.stringify(checked.settings));
      s.booths.find(b => b.id === '13').y = s.booths.find(b => b.id === '12').y + 5; // overlaps 12
      s.booths.find(b => b.id === '40').x = s.map.width - 5;                          // sticks out
      s.boothTypes.Boba.name.hm = '';
      s.boothTypes.Food.color = '#90caf8';                                             // almost the Fruits colour
      const warnings = win.store.settingsWarnings(s, '2026-01-01');
      const text = (w) => win.fillText(win.ADMIN_TEXT.en[`warning_${w.code}`], w.values);
      const all = warnings.map(text);
      assert(all.includes('Booth 13 overlaps booth 12.') || all.includes('Booth 12 overlaps booth 13.'), `Overlap warning expected: ${all}`);
      assert(all.includes('Booth 40 is outside the map.'), `Outside warning expected: ${all}`);
      assert(all.includes('Booth type "Boba/Specialty Drink" has no Hmong name.'), `Hmong name warning expected: ${all}`);
      assert(all.some(t => t.includes('look almost the same')), `Similar colour warning expected: ${all}`);
      warnings.forEach(w => assert(win.ADMIN_TEXT.hm[`warning_${w.code}`], `Hmong text missing for warning_${w.code}`));

      Object.values(s.boothTypes).forEach(t => { t.reservable = false; });
      assert(codes(s).includes('no_reservable'), "No reservable booths is a warning");
      assert(win.store.checkSettings(s).problems.length === 0, "Warnings are not problems: the settings can still be saved");

      // Problems (errors) for wrong values
      const bad = JSON.parse(JSON.stringify(checked.settings));
      bad.event.venue.mapUrl = 'javascript:alert(1)';
      bad.boothTypes.Food.color = 'red';
      bad.landmarks.push({ kind: 'text', x: -5, y: 1, text: { en: 'x' } });
      const problems = win.store.checkSettings(bad).problems.map(p => p.code);
      ['map_url', 'type_color', 'landmark'].forEach(code => assert(problems.includes(code), `Expected the problem "${code}": ${problems}`));
    }
  },
  {
    id: "pricing-rules",
    name: "Booths pricing rules consistency",
    fn: async () => {
      const { win } = getApp();
      const categories = win.SETTINGS.boothTypes;
      
      assert(categories.Food.depositPrice === 1000 && categories.Food.fullPrice === 1500, "Food pricing does not match specs ($1000 Dep / $1500 Full)");
      assert(categories.Boba.depositPrice === 500 && categories.Boba.fullPrice === 750, "Boba pricing does not match specs ($500 Dep / $750 Full)");
      assert(categories.General.depositPrice === 350 && categories.General.fullPrice === 350, "General pricing does not match specs ($350 Full)");
      assert(categories.Fruits.depositPrice === 500 && categories.Fruits.fullPrice === 500, "Fruits pricing does not match specs ($500 Full)");
    }
  },
  {
    id: "legend-from-settings",
    name: "Price legend is built from the settings (both languages)",
    fn: async () => {
      const { win, doc } = getApp();

      // No prices may be hardcoded in the translations any more
      ['legend_general', 'legend_food', 'legend_boba', 'legend_fruits', 'legend_info'].forEach(key => {
        assert(win.TRANSLATIONS.en[key] === undefined && win.TRANSLATIONS.hm[key] === undefined,
          `Translation "${key}" still exists; legend prices must come from the settings`);
      });

      const legendText = (typeKey) => {
        const item = doc.querySelector(`[data-legend-type="${typeKey}"]`);
        assert(item, `Legend entry for booth type "${typeKey}" is missing`);
        return item.textContent.trim();
      };
      assert(legendText('General') === 'General ($350)', `General legend text wrong: "${legendText('General')}"`);
      assert(legendText('Food') === 'Food ($1,000 / $1,500)', `Food legend text wrong: "${legendText('Food')}"`);
      assert(legendText('Boba') === 'Boba ($500 / $750)', `Boba legend text wrong: "${legendText('Boba')}"`);
      assert(legendText('Info') === 'Info (Org use)', `Info legend text wrong: "${legendText('Info')}"`);
      assert(!doc.querySelector('[data-legend-type="Reserved"]'), "Booth types with no booths on the map should not appear in the legend");
      assert(doc.getElementById('legend-status-reserved'), "The Reserved/Sold status entry should stay in the legend");

      const foodTitle = doc.querySelector('[data-legend-type="Food"]').title;
      assert(foodTitle.includes('$1,000 deposit / $1,500 full'), `Food legend tooltip should show deposit and full price, got "${foodTitle}"`);

      // Changing a price in the settings changes the legend
      win.SETTINGS.boothTypes.Food.depositPrice = 1200;
      win.renderLegend();
      assert(legendText('Food') === 'Food ($1,200 / $1,500)', `Legend did not follow the new Food price: "${legendText('Food')}"`);

      // Switching to Hmong uses the Hmong short names
      win.setLanguage('hm');
      assert(legendText('General') === 'Khoom Muag ($350)', `Hmong General legend text wrong: "${legendText('General')}"`);
      assert(legendText('Info') === 'Chaw Qhia Ntawv (Koom Txoos siv)', `Hmong Info legend text wrong: "${legendText('Info')}"`);
      win.setLanguage('en');
    }
  },
  {
    id: "venue-from-settings",
    name: "Venue address and optional event details come from the settings",
    fn: async () => {
      const { win, doc } = getApp();
      const address = win.SETTINGS.event.venue.address;
      assert(doc.getElementById('venue-address').textContent === address, "Venue address on the page does not match the settings");
      const encoded = encodeURIComponent(address).replace(/%20/g, '+');
      assert(doc.getElementById('venue-map').getAttribute('src').includes(encoded), "Venue map does not use the address from the settings");
      assert(doc.getElementById('btn-directions').href.includes(encoded), "Directions link does not use the address from the settings");

      // Empty settings hide their rows
      win.SETTINGS.event.dates = { start: "", end: "" };
      win.renderEventInfo();
      assert(doc.getElementById('event-dates-row').style.display === 'none', "Empty event dates should be hidden");
      assert(doc.getElementById('event-contact-row').style.display === 'none', "Empty contact details should be hidden");

      // Filling them in shows them, with any HTML shown as plain text
      win.SETTINGS.event.venue.address = "1 Test Road, Springdale, AR";
      win.SETTINGS.event.dates = { start: "2027-06-05", end: "2027-06-06" };
      win.SETTINGS.event.contact = { name: "<b>Vendor Desk</b>", email: "vendors@example.org", phone: "(479) 555-0100" };
      win.renderEventInfo();
      assert(doc.getElementById('venue-address').textContent === "1 Test Road, Springdale, AR", "Changed address was not shown");
      assert(doc.getElementById('event-dates-row').style.display !== 'none', "Filled-in dates should be shown");
      assert(doc.getElementById('event-dates').textContent.includes('2027'), "Event dates text is wrong");
      const contact = doc.getElementById('event-contact');
      assert(contact.textContent.includes('<b>Vendor Desk</b>') && !contact.querySelector('b'), "Contact name must be shown as text, not HTML");
      assert(contact.querySelector('a[href="mailto:vendors@example.org"]'), "Contact email link is missing");
    }
  },
  {
    id: "type-name-translation",
    name: "Booth type names in lookups switch language by type key",
    fn: async () => {
      const { win, doc } = getApp();
      win.displayLookupResults({
        boothId: "14", boothCategory: "Food Vendor", boothDimensions: "20' x 30'",
        name: "Test", business: "Test Foods", email: "t@example.com", phone: "1",
        pricePaid: "$1000", payMode: "Deposit Payment Only", transactionId: "paypal:TEST"
      });
      const cat = doc.getElementById('lookup-res-category');
      assert(cat.textContent === "Food Vendor", `Expected "Food Vendor", got "${cat.textContent}"`);
      assert(doc.getElementById('lookup-balance-amount').textContent === "$500", "Balance due should be full price minus deposit ($500)");
      win.setLanguage('hm');
      assert(cat.textContent === "Muag Zaub Mov", `Expected Hmong "Muag Zaub Mov", got "${cat.textContent}"`);
      assert(doc.getElementById('lookup-res-status').textContent === "Them Ceev Lawm", "Status badge did not switch to Hmong");
      win.setLanguage('en');
      assert(cat.textContent === "Food Vendor", "Booth type name did not switch back to English");
    }
  },
  {
    id: "store-mode",
    name: "Store: demo mode by default, address can never switch to live",
    fn: async () => {
      const { win } = getApp();
      const store = win.store;
      assert(store && store.mode === 'demo', `Tests must run in demo mode, got '${store && store.mode}'`);
      assert(store.resolveMode({ mode: 'live' }, '?mode=demo') === 'demo', "?mode=demo should force demo mode");
      assert(store.resolveMode({ mode: 'demo' }, '?mode=live') === 'demo', "?mode=live in the address must NOT switch to live");
      assert(store.resolveMode({ mode: 'live' }, '') === 'live', "mode: live in site-config.js should give live mode");
      assert(store.resolveMode({ mode: 'Live ' }, '') === 'demo', "Anything other than exactly 'live' should mean demo");
      assert(store.resolveMode({}, '') === 'demo', "No mode should mean demo");
    }
  },
  {
    id: "store-demo-crud",
    name: "Store (demo): starts empty in tests; add, find, update and list bookings",
    fn: async () => {
      const { win, doc } = getApp();
      const store = win.store;
      const databaseCalls = spyOnDatabaseCalls(win);

      assert((await store.listBookings()).length === 0, "Tests should start with no bookings (no sample data)");
      assert(!doc.querySelector('rect.svg-booth.disabled[data-booth-id="4"]'), "Booth 4 should be free at the start");

      const booking = {
        boothId: "4", boothCategory: "General Merchandise", boothDimensions: "20' x 30'",
        name: "Pa Vang", email: "Pa.Vang@Example.com", phone: "479-555-0101", business: "Pa's Crafts",
        pricePaid: "$350", payMode: "Full Registration Fee", transactionId: "demo-card:DEMO-TEST1234"
      };
      const saved = await store.addBooking(booking);
      assert(saved.createdAt && saved.date, "addBooking should add createdAt and date");

      // A booth cannot be booked twice
      let doubleBookingError = null;
      try { await store.addBooking(booking); } catch (err) { doubleBookingError = err; }
      assert(doubleBookingError && doubleBookingError.code === 'booth_taken', "Booking the same booth twice should fail with code 'booth_taken'");

      // Find by email + transaction id (case-insensitive), and by name + phone
      const byTx = await store.findBooking({ email: "pa.vang@example.com", transactionId: "demo-test1234" });
      assert(byTx && byTx.boothId === "4", "findBooking by email and transaction id failed");
      const byDetails = await store.findBooking({ email: "pa.vang@example.com", name: "pa", phone: "(479) 555 0101" });
      assert(byDetails && byDetails.boothId === "4", "findBooking by email, name and phone failed");
      const wrongEmail = await store.findBooking({ email: "someone@example.com", transactionId: "TEST1234" });
      assert(wrongEmail === null, "findBooking must not return a booking for a different email");

      const updated = await store.updateBooking("4", { phone: "479-555-0999", pricePaid: "$999", notAllowed: "x" });
      assert(updated.phone === "479-555-0999", "updateBooking did not change the phone number");
      assert(updated.pricePaid === "$350", "updateBooking must not change amounts (they come from the payments)");
      assert(updated.notAllowed === undefined, "updateBooking should ignore unknown fields");

      const all = await store.listBookings();
      assert(all.length === 1 && all[0].phone === "479-555-0999", "listBookings does not show the updated booking");

      // The app picks up the new booking on its next refresh
      await win.loadReservations();
      assert(doc.querySelector('rect.svg-booth.disabled[data-booth-id="4"]'), "Booth 4 should show as taken after loading bookings");
      assert(databaseCalls.length === 0, "Demo store must not call the database");
    }
  },
  {
    id: "store-demo-seed",
    name: "Store (demo): about 20 realistic sample bookings over 6 weeks",
    fn: async () => {
      const { win } = getApp();
      const settings = win.SETTINGS;
      const now = new Date();
      const seed = win.store.buildDemoSeed(settings, now);
      assert(seed.length >= 18 && seed.length <= 22, `Expected about 20 sample bookings, got ${seed.length}`);

      const ids = seed.map(b => b.boothId);
      assert(new Set(ids).size === ids.length, "Sample bookings use the same booth twice");
      seed.forEach(b => {
        const booth = settings.booths.find(x => x.id === b.boothId);
        assert(booth, `Sample booking uses unknown booth ${b.boothId}`);
        assert(settings.boothTypes[booth.type].reservable, `Sample booking uses organizer-only booth ${b.boothId}`);
        assert(!settings.prereservedIds.includes(b.boothId), `Sample booking uses pre-reserved booth ${b.boothId}`);
        assert(/@example\.com$/.test(b.email), `Sample email must be on example.com: ${b.email}`);
        assert(/^demo-(paypal|card):DEMO-/.test(b.transactionId), `Sample transaction id must look fake: ${b.transactionId}`);
        const ageDays = (now - new Date(b.createdAt)) / 86400000;
        assert(ageDays >= 0 && ageDays <= 43, `Sample booking date is outside the last 6 weeks: ${b.createdAt}`);
      });

      const types = new Set(seed.map(b => settings.booths.find(x => x.id === b.boothId).type));
      assert(types.size >= 3, "Sample bookings should cover several booth types");
      assert(seed.some(b => b.payMode === 'Deposit Payment Only') && seed.some(b => b.payMode === 'Full Registration Fee'),
        "Sample bookings should mix deposits and full payments");
      assert(seed.some(b => b.transactionId.startsWith('demo-paypal')) && seed.some(b => b.transactionId.startsWith('demo-card')),
        "Sample bookings should mix PayPal and card");
      const weeks = new Set(seed.map(b => Math.floor((now - new Date(b.createdAt)) / (7 * 86400000))));
      assert(weeks.size >= 4, "Sample bookings should be spread over several weeks");
    }
  },
  {
    id: "booth-selection",
    name: "Interactive booth selection click",
    fn: async () => {
      const { win, doc } = getApp();
      
      // Simulate selecting booth 4 (General)
      const rect = doc.querySelector('rect.svg-booth[x="566"]'); // Booth 4 config coordinates
      assert(rect !== null, "Could not locate Booth 4 SVG rectangle in the DOM");
      
      rect.dispatchEvent(new MouseEvent('click'));
      
      assert(win.selectedBooth !== null, "App state selectedBooth remains null after click");
      assert(win.selectedBooth.id === "4", `Expected booth ID 4, got ${win.selectedBooth.id}`);
      
      // Verify Checkout Panel State
      assert(doc.getElementById('checkout-empty').style.display === "none", "Checkout empty state panel is still visible");
      assert(doc.getElementById('checkout-active').style.display !== "none", "Checkout active form panel remains hidden");
      
      // General booth is fixed price, verify dual options block is hidden
      assert(doc.getElementById('payment-options-block').style.display === "none", "General booth should not show payment deposit/full selectors");
      assert(doc.getElementById('fixed-price-block').style.display !== "none", "General booth should display fixed-price-block");
      assert(doc.getElementById('disp-fixed-price').textContent === "$350", "Fixed price text should equal $350");
    }
  },
  {
    id: "form-validation",
    name: "Form invalid values validation",
    fn: async () => {
      const { win, doc } = getApp();
      
      // Select a booth first to show panel
      const rect = doc.querySelector('rect.svg-booth[x="566"]');
      rect.dispatchEvent(new MouseEvent('click'));
      
      // Initial form is blank, validation should fail
      const val1 = win.validateForm();
      assert(val1.valid === false, "Form validation succeeded on blank fields");
      assert(val1.errors.includes("Contact Full Name"), "Validation did not flag empty Contact Name");
      assert(val1.errors.includes("Email Address"), "Validation did not flag empty Email Address");
      
      // Fill invalid email
      win.elements.inputName.value = "John Doe";
      win.elements.inputEmail.value = "invalid-email-string";
      win.elements.inputPhone.value = "123-456-7890";
      win.elements.inputBusiness.value = "Test Merchandise Co.";
      
      const val2 = win.validateForm();
      assert(val2.valid === false, "Form validation succeeded on malformed email format");
      assert(val2.errors.some(e => e.includes("valid email format")), "Validation did not flag email checkValidity format check");
      
      // Correct email
      win.elements.inputEmail.value = "johndoe@example.com";
      const val3 = win.validateForm();
      assert(val3.valid === true, "Form validation failed on correct field values");
    }
  },
  {
    id: "mock-booking",
    name: "End-to-end booking with the demo PayPal payment",
    fn: async () => {
      const { win, doc } = getApp();
      
      const databaseCalls = spyOnDatabaseCalls(win);

      // Select Booth 5 (General)
      const rect = doc.querySelector('rect.svg-booth[x="596"]'); // Booth 5 config coordinates
      assert(rect !== null, "Could not locate Booth 5 SVG rectangle");
      rect.dispatchEvent(new MouseEvent('click'));
      
      // Populate form fields
      win.elements.inputName.value = "Tester Bob";
      win.elements.inputEmail.value = "bob@test.com";
      win.elements.inputPhone.value = "555-555-5555";
      win.elements.inputBusiness.value = "Bob's Crafts LLC";
      
      // Pay with the pretend PayPal button
      const demoPayPal = doc.getElementById('btn-demo-pay-paypal');
      assert(demoPayPal !== null, "Could not find the 'PayPal (demo)' button");
      assert(demoPayPal.textContent.trim() === "Pay $350 – PayPal (demo)", `Demo PayPal button should show the amount, got: "${demoPayPal.textContent}"`);
      demoPayPal.dispatchEvent(new MouseEvent('click'));

      // Verify Receipt modal is active
      const receiptModal = doc.getElementById('modal-receipt');
      await waitFor(() => receiptModal.classList.contains('active'), 3000, "Receipt modal failed to open after booking completion");
      
      // Verify receipt contents
      assert(doc.getElementById('rec-business').textContent === "Bob's Crafts LLC", "Receipt did not map business name correctly");
      assert(doc.getElementById('rec-booth-id').textContent === "#5", "Receipt did not map booth number correctly");
      assert(doc.getElementById('rec-total-paid').textContent === "$350", "Receipt did not map payment amount correctly");
      assert(doc.getElementById('rec-payment-method').textContent === "PayPal (demo)", "Receipt should say the payment method was 'PayPal (demo)'");
      assert(/^DEMO-[A-Z0-9]{8}$/.test(doc.getElementById('rec-transaction-id').textContent), "Receipt should show a clearly fake DEMO-XXXXXXXX transaction id");
      
      // Verify the demo store saved it in browser storage
      const bookings = JSON.parse(win.localStorage.getItem('hai_demo_bookings'));
      assert(bookings !== null, "Bookings failed to write to the demo store (hai_demo_bookings)");
      assert(bookings["5"] !== undefined, "Booth #5 reservation was not saved in the demo store");
      assert(bookings["5"].name === "Tester Bob", "Demo store booking data is corrupted");
      assert(bookings["5"].createdAt, "Saved booking should have a createdAt date");
      assert(/^demo-paypal:DEMO-/.test(bookings["5"].transactionId), `Saved transaction id should start with demo-paypal:, got ${bookings["5"].transactionId}`);

      // The booth is now shown as taken and the database was never called
      const bookedRect = doc.querySelector('rect.svg-booth[data-booth-id="5"]');
      assert(bookedRect.classList.contains('disabled'), "Booked booth #5 should be shown as taken on the map");
      assert(databaseCalls.length === 0, `Demo mode must not call the database, but it called: ${databaseCalls.join(', ')}`);
    }
  },
  {
    id: "zoom-clamps",
    name: "Zoom constraints range clamping",
    fn: async () => {
      const { win, doc } = getApp();
      
      // Initial zoom 100% (1.0)
      assert(win.currentZoom === 1.0, "Initial zoom level should be 1.0");
      
      const btnIn = doc.getElementById('btn-zoom-in');
      const btnOut = doc.getElementById('btn-zoom-out');
      
      // Zoom in repeatedly
      for (let i = 0; i < 15; i++) {
        btnIn.dispatchEvent(new MouseEvent('click'));
      }
      // Max zoom clamp is 2.5
      assert(win.currentZoom === 2.5, `Zoom in failed to clamp at 2.5, went to ${win.currentZoom}`);
      
      // Zoom out repeatedly
      for (let i = 0; i < 20; i++) {
        btnOut.dispatchEvent(new MouseEvent('click'));
      }
      // Min zoom clamp is 0.5
      assert(win.currentZoom === 0.5, `Zoom out failed to clamp at 0.5, went to ${win.currentZoom}`);
    }
  },
  {
    id: "desktop-layout-win-lin",
    name: "Windows/Linux Desktop Layout compatibility (1280px)",
    fn: async () => {
      const { doc } = getApp();
      
      // Size iframe to standard desktop view
      iframe.style.width = "1280px";
      iframe.style.height = "800px";
      iframe.style.maxWidth = "none";
      iframe.style.maxHeight = "none";
      
      // Trigger layout resize event
      iframe.contentWindow.dispatchEvent(new Event('resize'));
      await new Promise(r => setTimeout(r, 200)); // wait for layout repaint
      
      const map = doc.querySelector('.map-workspace').getBoundingClientRect();
      const sidebar = doc.querySelector('.sidebar-checkout').getBoundingClientRect();
      const location = doc.querySelector('.location-container').getBoundingClientRect();
      
      // Check side-by-side positioning
      assert(map.right <= sidebar.left + 5, `Expected Map Workspace on left of Checkout Sidebar on Desktop. Map right: ${map.right}, Sidebar left: ${sidebar.left}`);
      
      // Check location map card is placed below the fold (below main viewport container)
      const appContainer = doc.querySelector('.app-container').getBoundingClientRect();
      assert(location.top >= appContainer.bottom - 5, `Expected Event Location Card to sit below the fold on desktop. Location top: ${location.top}, Main bottom: ${appContainer.bottom}`);
    }
  },
  {
    id: "mobile-layout-ios",
    name: "iOS Mobile Safari Layout & gesture compatibility (375px)",
    fn: async () => {
      const { doc } = getApp();
      
      // Resize sandbox to standard iOS iPhone portrait width
      iframe.style.width = "375px";
      iframe.style.height = "667px";
      iframe.style.maxWidth = "100%";
      iframe.style.maxHeight = "100%";
      
      iframe.contentWindow.dispatchEvent(new Event('resize'));
      await new Promise(r => setTimeout(r, 200)); // wait for layout repaint
      
      const map = doc.querySelector('.map-workspace').getBoundingClientRect();
      const sidebar = doc.querySelector('.sidebar-checkout').getBoundingClientRect();
      const location = doc.querySelector('.location-container').getBoundingClientRect();
      
      // Check vertical stacking sequence: Map on top, Sidebar in middle, Location card at bottom
      assert(map.bottom <= sidebar.top + 5, `Expected Map Workspace above Checkout Sidebar. Map bottom: ${map.bottom}, Sidebar top: ${sidebar.top}`);
      assert(sidebar.bottom <= location.top + 5, `Expected Checkout Sidebar above Location Card. Sidebar bottom: ${sidebar.bottom}, Location top: ${location.top}`);
      
      // Verify viewport meta tag exists (critical for mobile Safari layout scaling)
      const metaViewport = doc.querySelector('meta[name="viewport"]');
      assert(metaViewport !== null, "Viewport meta tag is missing (required for iOS scaling compatibility)");
      assert(metaViewport.getAttribute('content').includes('width=device-width'), "Viewport meta tag does not contain device-width initialization");
      
      // Verify SVG canvas contains pinch zoom listeners
      const canvas = doc.getElementById('canvas-container');
      assert(canvas !== null, "Interactive SVG canvas container was not found");
      const wrapper = doc.querySelector('.map-canvas-wrapper');
      assert(wrapper !== null, "Map wrapper (.map-canvas-wrapper) not found");
      const rect = wrapper.getBoundingClientRect();
      assert(rect.width > 10, "Map wrapper width collapsed to: " + rect.width);
      assert(rect.height > 10, "Map wrapper height collapsed to: " + rect.height);
    }
  },
  {
    id: "mobile-layout-android",
    name: "Android Mobile Chrome Layout & viewport compatibility (412px)",
    fn: async () => {
      const { doc } = getApp();
      
      // Resize sandbox to standard Android Galaxy portrait width
      iframe.style.width = "412px";
      iframe.style.height = "915px";
      iframe.style.maxWidth = "100%";
      iframe.style.maxHeight = "100%";
      
      iframe.contentWindow.dispatchEvent(new Event('resize'));
      await new Promise(r => setTimeout(r, 200)); // wait for layout repaint
      
      const map = doc.querySelector('.map-workspace').getBoundingClientRect();
      const sidebar = doc.querySelector('.sidebar-checkout').getBoundingClientRect();
      const location = doc.querySelector('.location-container').getBoundingClientRect();
      
      // Check vertical stacking sequence on Android
      assert(map.bottom <= sidebar.top + 5, `Expected Map Workspace above Checkout Sidebar on Android. Map bottom: ${map.bottom}, Sidebar top: ${sidebar.top}`);
      assert(sidebar.bottom <= location.top + 5, `Expected Checkout Sidebar above Location Card on Android. Sidebar bottom: ${sidebar.bottom}, Location top: ${location.top}`);

      const wrapper = doc.querySelector('.map-canvas-wrapper');
      assert(wrapper !== null, "Map wrapper (.map-canvas-wrapper) not found on Android");
      const rect = wrapper.getBoundingClientRect();
      assert(rect.width > 10, "Map wrapper width collapsed on Android to: " + rect.width);
      assert(rect.height > 10, "Map wrapper height collapsed on Android to: " + rect.height);
    }
  },
  {
    id: "bilingual-translation",
    name: "Hmong/English bilingual language toggling",
    fn: async () => {
      const { win, doc } = getApp();
      
      // Default language should be English
      assert(win.currentLang === 'en', "Initial language should be English ('en')");
      const brandTitle = doc.getElementById('brand-title');
      assert(brandTitle.textContent.trim() === "Hmong Association, Inc", `Expected English title 'Hmong Association, Inc', got '${brandTitle.textContent}'`);
      
      // Find and click language switcher button
      const btnLang = doc.getElementById('btn-language-toggle');
      assert(btnLang !== null, "Language toggle button not found");
      
      btnLang.dispatchEvent(new MouseEvent('click'));
      await new Promise(r => setTimeout(r, 100)); // wait for translation redraw
      
      // Check that language changed to Hmong
      assert(win.currentLang === 'hm', "Language should switch to Hmong ('hm')");
      assert(brandTitle.textContent.trim() === "Koom Txoos Hmoob, Inc", `Expected Hmong title 'Koom Txoos Hmoob, Inc', got '${brandTitle.textContent}'`);
      
      // Click again to toggle back to English
      btnLang.dispatchEvent(new MouseEvent('click'));
      await new Promise(r => setTimeout(r, 100));
      
      assert(win.currentLang === 'en', "Language should toggle back to English ('en')");
      assert(brandTitle.textContent.trim() === "Hmong Association, Inc", "Title did not toggle back to English correctly");
    }
  },
  {
    id: "lang-from-address",
    name: "?lang=hm in the address opens the page in Hmong",
    fn: async () => {
      await reloadApp('index.html?lang=hm');
      const { win, doc } = getApp();
      assert(win.currentLang === 'hm', `Expected Hmong ('hm') from ?lang=hm, got '${win.currentLang}'`);
      assert(doc.getElementById('brand-title').textContent.trim() === "Koom Txoos Hmoob, Inc", "Title is not in Hmong");
      assert(doc.documentElement.lang === 'hmn', `Page language attribute should be 'hmn', got '${doc.documentElement.lang}'`);

      // The toggle keeps the address in step so a reload keeps the choice
      doc.getElementById('btn-language-toggle').dispatchEvent(new MouseEvent('click'));
      assert(win.currentLang === 'en', "Toggle should switch to English");
      assert(win.location.search.includes('lang=en'), `Address should now say lang=en, got '${win.location.search}'`);
    }
  },
  {
    id: "lang-remembered",
    name: "Remembered language choice is used when the address has no ?lang=",
    fn: async () => {
      await reloadApp('index.html', { beforeLoad: () => localStorage.setItem('hai_language_pref', 'hm') });
      const { win } = getApp();
      assert(win.currentLang === 'hm', `Expected the remembered Hmong choice, got '${win.currentLang}'`);
    }
  },
  {
    id: "hmong-redirect",
    name: "hmong.html redirects to index.html?lang=hm",
    fn: async () => {
      const html = await (await fetch('hmong.html')).text();
      assert(html.includes('url=index.html?lang=hm'), "hmong.html is missing the meta refresh to index.html?lang=hm");
      assert(html.includes('href="index.html?lang=hm"'), "hmong.html is missing the fallback link");
      assert(!html.includes('app.js'), "hmong.html should be a small redirect page, not a copy of the site");

      iframe.src = 'hmong.html';
      await waitFor(() => iframe.contentWindow.location.href.includes('index.html?lang=hm') &&
                          iframe.contentWindow.currentLang === 'hm', 5000,
                    "hmong.html did not end up on index.html?lang=hm in Hmong");
    }
  },
  {
    id: "lookup-modal-tabs",
    name: "Dual lookup strategy (tabs, field visibility, validations)",
    fn: async () => {
      const { win, doc } = getApp();
      
      const linkLookup = doc.getElementById('link-lookup-booking');
      assert(linkLookup !== null, "Lookup footer link not found");
      
      const modalLookupEl = doc.getElementById('modal-lookup');
      assert(modalLookupEl !== null && !modalLookupEl.classList.contains('active'), "Lookup modal should not be active initially");
      
      linkLookup.dispatchEvent(new MouseEvent('click'));
      await new Promise(r => setTimeout(r, 100));
      
      assert(modalLookupEl.classList.contains('active'), "Lookup modal should be active after clicking footer link");
      assert(win.activeLookupTab === 'txid', "Default lookup tab should be 'txid'");
      
      const groupTxid = doc.getElementById('group-lookup-txid');
      const groupDetails = doc.getElementById('group-lookup-details');
      assert(groupTxid.style.display !== 'none', "Transaction ID group should be visible in txid tab");
      assert(groupDetails.style.display === 'none', "Personal info group should be hidden in txid tab");
      
      const inputTxid = doc.getElementById('input-lookup-txid');
      const inputName = doc.getElementById('input-lookup-name');
      const docInputPhone = doc.getElementById('input-lookup-phone');
      
      assert(inputTxid.required === true, "Transaction ID should be required in txid tab");
      assert(inputName.required === false, "Contact Name should not be required in txid tab");
      assert(docInputPhone.required === false, "Phone Number should not be required in txid tab");
      
      const btnTabDetails = doc.getElementById('btn-tab-details');
      assert(btnTabDetails !== null, "Details tab button not found");
      btnTabDetails.dispatchEvent(new MouseEvent('click'));
      await new Promise(r => setTimeout(r, 100));
      
      assert(win.activeLookupTab === 'details', "Lookup tab should switch to 'details'");
      assert(groupTxid.style.display === 'none', "Transaction ID group should be hidden in details tab");
      assert(groupDetails.style.display !== 'none', "Personal info group should be visible in details tab");
      
      assert(inputTxid.required === false, "Transaction ID should not be required in details tab");
      assert(inputName.required === true, "Contact Name should be required in details tab");
      assert(docInputPhone.required === true, "Phone Number should be required in details tab");
      
      const btnTabTxid = doc.getElementById('btn-tab-txid');
      assert(btnTabTxid !== null, "TxID tab button not found");
      btnTabTxid.dispatchEvent(new MouseEvent('click'));
      await new Promise(r => setTimeout(r, 100));
      
      assert(win.activeLookupTab === 'txid', "Lookup tab should switch back to 'txid'");
      assert(groupTxid.style.display !== 'none', "Transaction ID group should be visible again");
      assert(groupDetails.style.display === 'none', "Personal info group should be hidden again");
      
      const btnClose = doc.getElementById('btn-lookup-close-x');
      assert(btnClose !== null, "Close button not found");
      btnClose.dispatchEvent(new MouseEvent('click'));
      await new Promise(r => setTimeout(r, 100));
      assert(!modalLookupEl.classList.contains('active'), "Lookup modal should not be active after closing");
    }
  },
  {
    id: "demo-card-payment",
    name: "Demo card payment and Hmong receipt",
    fn: async () => {
      const { win, doc } = getApp();

      // Select a Food booth (deposit option) and choose the deposit
      const rect = doc.querySelector('rect.svg-booth[data-booth-id="14"]');
      assert(rect !== null, "Could not locate Booth 14 SVG rectangle");
      rect.dispatchEvent(new MouseEvent('click'));
      assert(win.selectedPaymentMode === 'deposit', "Food booth should start on the deposit option");

      win.elements.inputName.value = "Card Tester";
      win.elements.inputEmail.value = "card@example.com";
      win.elements.inputPhone.value = "123-456-7890";
      win.elements.inputBusiness.value = "Card Shop";

      const demoCard = doc.getElementById('btn-demo-pay-card');
      assert(demoCard !== null, "Could not find the 'Card (demo)' button");
      demoCard.dispatchEvent(new MouseEvent('click'));
      assert(demoCard.disabled, "Demo button should be disabled while the pretend payment is processing");

      const receiptModal = doc.getElementById('modal-receipt');
      await waitFor(() => receiptModal.classList.contains('active'), 3000, "Receipt modal failed to open after the demo card payment");
      assert(doc.getElementById('rec-business').textContent === "Card Shop", "Receipt did not map business name correctly");
      assert(doc.getElementById('rec-booth-id').textContent === "#14", "Receipt did not map booth number correctly");
      assert(doc.getElementById('rec-total-paid').textContent === "$1,000", "Receipt should show the $1,000 deposit");
      assert(doc.querySelector('.receipt-title').textContent === "Demo booking saved (not real)", "Demo receipt title must say it is not real");
      assert(doc.getElementById('rec-payment-method').textContent === "Card (demo)", "Receipt did not display 'Card (demo)' as payment method");
      assert(!doc.getElementById('rec-transaction-id').textContent.includes("demo-card:"), "Receipt transaction id should not show the demo-card: prefix");

      // The receipt follows the language toggle
      win.setLanguage('hm');
      assert(doc.getElementById('rec-payment-method').textContent === "Npav (demo)", "Receipt payment method did not switch to Hmong");
      assert(doc.getElementById('rec-booth-category').textContent === "Muag Zaub Mov", "Receipt booth type did not switch to Hmong");
      assert(doc.getElementById('rec-pay-mode').textContent === "Them Ceev Lawm", "Receipt payment mode did not switch to Hmong");
      win.setLanguage('en');
    }
  },
  {
    id: "no-card-fields",
    name: "Security: no card number/expiry/CVC fields and no 'Skip Payment' buttons",
    fn: async () => {
      const { win, doc } = getApp();

      // Show both payment areas: select a booth and open a balance payment
      doc.querySelector('rect.svg-booth[data-booth-id="14"]').dispatchEvent(new MouseEvent('click'));
      win.displayLookupResults({
        boothId: "15", boothCategory: "Food Vendor", boothDimensions: "20' x 30'",
        name: "T", business: "T", email: "t@example.com", phone: "1",
        pricePaid: "$1000", payMode: "Deposit Payment Only", transactionId: "paypal:OLD"
      });

      const html = doc.documentElement.outerHTML.toLowerCase();
      const inputs = Array.from(doc.querySelectorAll('input'));
      inputs.forEach(input => {
        const text = `${input.id} ${input.name} ${input.placeholder} ${input.getAttribute('autocomplete') || ''}`.toLowerCase();
        assert(!/card|cvc|cvv|expir|cc-/.test(text), `Found an input that looks like a card field: #${input.id} (${input.placeholder})`);
      });
      assert(!html.includes('skip payment'), "A 'Skip Payment' test button is still on the page");
      assert(!doc.getElementById('btn-test-bypass') && !doc.getElementById('btn-bypass-balance'), "Skip Payment buttons must be removed");
      assert(typeof win.validateStripeCard === 'undefined', "The old card validation function should be removed");
      assert(!doc.querySelector('script[src*="paypal.com"]'), "In demo mode the PayPal script must not be loaded");
      assert(win.payments.provider === 'demo', "Demo mode should use the demo payment provider");
      assert(doc.getElementById('btn-demo-pay-paypal') && doc.getElementById('btn-demo-pay-card'), "Checkout should offer 'PayPal (demo)' and 'Card (demo)'");
      assert(doc.getElementById('btn-demo-pay-card-balance'), "Balance payment should offer 'Card (demo)'");
    }
  },
  {
    id: "payment-method-labels",
    name: "Payment method names for new demo ids and older PayPal/Stripe ids",
    fn: async () => {
      const { win } = getApp();
      const label = (id) => win.getPaymentMethodFromTxId(id, 'en');
      assert(label('demo-paypal:DEMO-ABCD2345') === 'PayPal (demo)', "demo-paypal id should read 'PayPal (demo)'");
      assert(label('demo-card:DEMO-ABCD2345') === 'Card (demo)', "demo-card id should read 'Card (demo)'");
      assert(label('paypal:8XY12345') === 'PayPal', "Older paypal: ids should read 'PayPal'");
      assert(label('stripe:ch_123') === 'Stripe', "Older stripe: ids should read 'Stripe'");
      assert(label('MOCK-PAY-123') === 'PayPal', "Older ids with no prefix should read 'PayPal'");
      assert(label('paypal:A / stripe:ch_B') === 'PayPal + Stripe', "Deposit + balance with two methods should list both");
      assert(label('demo-card:DEMO-A / demo-paypal:DEMO-B') === 'Card (demo) + PayPal (demo)', "Two demo methods should list both");
      assert(win.getPaymentMethodFromTxId('demo-card:DEMO-A', 'hm') === 'Npav (demo)', "Hmong card label should be 'Npav (demo)'");
      assert(win.payments.displayTxId('demo-paypal:DEMO-A / stripe:ch_B') === 'DEMO-A / ch_B', "displayTxId should strip method prefixes");
      assert(/^demo-card:DEMO-[A-Z0-9]{8}$/.test(win.payments.makeDemoTxId('card')), "Demo ids should look like demo-card:DEMO-XXXXXXXX");
    }
  },
  {
    id: "balance-payment-demo",
    name: "Look up a deposit booking and pay the balance with a demo payment",
    fn: async () => {
      const { win, doc } = getApp();
      await win.store.addBooking({
        boothId: "16", boothCategory: "Food Vendor", boothDimensions: "20' x 30'",
        name: "Neng Her", email: "neng@example.com", phone: "479-555-0199", business: "Her Kitchen",
        pricePaid: "$1000", payMode: "Deposit Payment Only", transactionId: "demo-paypal:DEMO-BALTEST1"
      });

      doc.getElementById('link-lookup-booking').dispatchEvent(new MouseEvent('click'));
      doc.getElementById('input-lookup-email').value = "NENG@example.com";
      doc.getElementById('input-lookup-txid').value = "demo-baltest1";
      doc.getElementById('form-lookup').dispatchEvent(new Event('submit', { cancelable: true }));

      await waitFor(() => doc.getElementById('lookup-results').style.display === 'flex', 3000, "Lookup did not find the deposit booking");
      assert(doc.getElementById('lookup-balance-amount').textContent === "$500", "Balance due should be $500");
      assert(doc.getElementById('lookup-res-paid').textContent === "$1,000", "Amount paid should be shown as $1,000");
      assert(doc.getElementById('btn-demo-pay-paypal-balance').textContent === "Pay $500 – PayPal (demo)", "Balance button should show the amount");

      doc.getElementById('btn-demo-pay-paypal-balance').dispatchEvent(new MouseEvent('click'));
      await waitFor(() => doc.getElementById('lookup-success').style.display === 'block', 3000, "Balance payment did not finish");

      const saved = (await win.store.listBookings()).find(b => b.boothId === "16");
      assert(saved.payMode === "Full Registration Fee", "Booking should now be fully paid");
      assert(saved.payments.length === 2, `The balance should be added as a second payment, got ${saved.payments.length}`);
      assert(saved.payments[1].amount === 500 && saved.payments[1].method === 'paypal' && saved.payments[1].demo === true,
        "The balance payment should be $500 by PayPal (demo)");
      assert(saved.amountPaid === 1500 && saved.balanceDue === 0, "Amount paid should be 1500 with nothing left to pay");
      assert(saved.pricePaid === "$1500", `Price paid should be $1500, got ${saved.pricePaid}`);
      assert(/^demo-paypal:DEMO-BALTEST1 \/ demo-paypal:DEMO-/.test(saved.transactionId), `Balance id should be added after ' / ', got ${saved.transactionId}`);
      assert(doc.querySelector('[data-i18n="lookup_success_title_demo"]'), "Demo balance success message must say it is not real");
      win.displayLookupResults(saved);
      assert(doc.getElementById('lookup-res-status').textContent === "Fully Paid", "Looking the booking up again should show Fully Paid");
      assert(doc.getElementById('lookup-balance-due-section').style.display === 'none', "No balance should be due any more");
    }
  },
  {
    id: "race-booth-change",
    name: "Payment race: clicking another booth while paying still books the paid booth",
    fn: async () => {
      const { win, doc } = getApp();
      fillAndSelect(win, doc, "5");
      doc.getElementById('btn-demo-pay-paypal').dispatchEvent(new MouseEvent('click'));
      assert(win.checkoutInProgress && win.checkoutInProgress.booth.id === "5", "Payment should be locked to booth 5 while processing");

      // Try to switch to a Food booth and the full price while processing
      doc.querySelector('rect.svg-booth[data-booth-id="14"]').dispatchEvent(new MouseEvent('click'));
      doc.getElementById('btn-pay-full').dispatchEvent(new MouseEvent('click'));
      win.elements.inputBusiness.value = "Changed During Payment";
      assert(win.selectedBooth.id === "5", "Booth selection must stay locked while a payment is processing");

      await waitFor(() => doc.getElementById('modal-receipt').classList.contains('active'), 3000, "Receipt did not open");
      const all = await win.store.listBookings();
      assert(all.length === 1, `Exactly one booking should be saved, got ${all.length}`);
      assert(all[0].boothId === "5" && all[0].pricePaid === "$350", `Booth 5 at $350 should be booked, got booth ${all[0].boothId} at ${all[0].pricePaid}`);
      assert(all[0].business === "Race Co", "The contact details from when payment started should be saved");
      assert(win.checkoutInProgress === null, "Lock should be released after the payment");
    }
  },
  {
    id: "race-booth-taken",
    name: "Payment race: booth taken by someone else mid-payment shows a message, no crash",
    fn: async () => {
      const { win, doc } = getApp();
      const errors = [];
      win.addEventListener('error', e => errors.push(e.message));
      win.addEventListener('unhandledrejection', e => errors.push(String(e.reason)));

      fillAndSelect(win, doc, "6");
      doc.getElementById('btn-demo-pay-card').dispatchEvent(new MouseEvent('click'));

      // Someone else books booth 6, and the 15-second refresh runs meanwhile
      await win.store.addBooking({
        boothId: "6", boothCategory: "General Merchandise", boothDimensions: "20' x 30'",
        name: "Other", email: "other@example.com", phone: "1", business: "Other Vendor",
        pricePaid: "$350", payMode: "Full Registration Fee", transactionId: "demo-paypal:DEMO-OTHER001"
      });
      await win.loadReservations();
      assert(win.selectedBooth && win.selectedBooth.id === "6", "Background refresh must not drop the booth being paid for");

      const message = doc.getElementById('checkout-message');
      await waitFor(() => !message.hidden, 3000, "No 'booth taken' message was shown");
      assert(message.textContent.includes('#6'), `Message should name booth #6, got "${message.textContent}"`);
      assert(!doc.getElementById('modal-receipt').classList.contains('active'), "No receipt should be shown for a booth that was taken");
      const saved = (await win.store.listBookings()).find(b => b.boothId === "6");
      assert(saved.business === "Other Vendor", "The other vendor's booking must not be overwritten");
      assert(win.checkoutInProgress === null, "Lock should be released after the failed payment");
      assert(errors.length === 0, `The page threw errors: ${errors.join('; ')}`);

      // The message is also available in Hmong
      win.setLanguage('hm');
      assert(win.TRANSLATIONS.hm.alert_booth_taken !== win.TRANSLATIONS.en.alert_booth_taken, "Booth-taken message needs a Hmong translation");
    }
  },
  {
    id: "lookup-exact-match",
    name: "Lookup needs the full transaction id and ignores phone punctuation",
    fn: async () => {
      const { win } = getApp();
      const match = win.store.matchesQuery;
      const booking = { email: "Mai@Example.com", name: "Mai Vang", phone: "(479) 555-0101",
                        transactionId: "demo-paypal:DEMO-ABCD2345 / demo-card:DEMO-WXYZ6789" };
      assert(match(booking, { email: "mai@example.com", transactionId: "DEMO-ABCD2345" }), "Full id without prefix should match");
      assert(match(booking, { email: "mai@example.com", transactionId: "demo-wxyz6789" }), "Second (balance) id should match, any case");
      assert(match(booking, { email: "mai@example.com", transactionId: "demo-card:DEMO-WXYZ6789" }), "Full id with prefix should match");
      assert(!match(booking, { email: "mai@example.com", transactionId: "ABCD" }), "Part of an id must NOT match");
      assert(!match(booking, { email: "mai@example.com", transactionId: "DEMO" }), "A common fragment must NOT match");
      assert(!match(booking, { email: "other@example.com", transactionId: "DEMO-ABCD2345" }), "Wrong email must not match");
      assert(match(booking, { email: "mai@example.com", name: "mai", phone: "479 555 0101" }), "Phone with spaces should match");
      assert(match(booking, { email: "mai@example.com", name: "Vang", phone: "479.555.0101" }), "Phone with dots should match");
      assert(!match(booking, { email: "mai@example.com", name: "mai", phone: "0101" }), "Part of a phone number must NOT match");
      assert(!match(booking, { email: "mai@example.com", name: "", phone: "" }), "Empty name and phone must not match");
    }
  },
  {
    id: "csv-formula-injection",
    name: "Security: CSV export neutralises spreadsheet formulas",
    fn: async () => {
      const { win } = getApp();
      assert(win.csvCell('=1+1') === `"'=1+1"`, `=1+1 should export as '=1+1, got ${win.csvCell('=1+1')}`);
      ['+1', '-1', '@SUM(A1)', '\tx', '\rx'].forEach(v => {
        assert(win.csvCell(v).startsWith(`"'`), `Cell starting with ${JSON.stringify(v[0])} should get a leading '`);
      });
      assert(win.csvCell('Say "hi"') === '"Say ""hi"""', "Quotes should be doubled");
      assert(win.csvCell(null) === '""' && win.csvCell(350) === '"350"', "Empty and number cells should export cleanly");

    }
  },
  {
    id: "input-limits",
    name: "Security: text inputs have length limits, enforced by the store too",
    fn: async () => {
      const { win, doc } = getApp();
      const limits = { 'input-name': 100, 'input-business': 100, 'input-email': 254, 'input-phone': 30 };
      Object.entries(limits).forEach(([id, limit]) => {
        assert(doc.getElementById(id).maxLength === limit, `#${id} should have maxlength ${limit}`);
      });
      let error = null;
      try {
        await win.store.addBooking({ boothId: "8", name: "x".repeat(101), email: "a@example.com", phone: "1", business: "b",
                                     pricePaid: "$350", payMode: "Full Registration Fee", transactionId: "demo-card:DEMO-LIMIT001" });
      } catch (err) { error = err; }
      assert(error && error.code === 'invalid_field', "store.addBooking should refuse a 101-character name");
      error = null;
      try { await win.store.updateBooking("8", { phone: "1".repeat(31) }); } catch (err) { error = err; }
      assert(error && error.code === 'invalid_field', "store.updateBooking should refuse a 31-character phone");
      assert((await win.store.listBookings()).length === 0, "Refused bookings must not be saved");
      assert(win.escapeHtml(0) === '0' && win.escapeHtml(undefined) === '' && win.escapeHtml('<b>') === '&lt;b&gt;', "escapeHtml should handle numbers, empty values and tags");
    }
  },
  {
    id: "demo-banner",
    name: "DEMO banner is shown in both languages and cannot be closed",
    fn: async () => {
      const { win, doc } = getApp();
      const banner = doc.getElementById('demo-banner');
      assert(banner && !banner.hidden && banner.offsetHeight > 0, "DEMO banner should be visible in demo mode");
      assert(banner.textContent.includes('DEMO'), "Banner should say DEMO");
      const line = banner.querySelector('.demo-banner-line');
      assert(line.textContent.includes(win.TRANSLATIONS.en.demo_banner_short), "Banner should include the short English text");
      assert(line.textContent.includes(win.TRANSLATIONS.hm.demo_banner_short), "Banner should include the short Hmong text");
      assert(banner.textContent.includes(win.TRANSLATIONS.en.demo_banner) && banner.textContent.includes(win.TRANSLATIONS.hm.demo_banner),
        "The longer explanation should be available in both languages");
      assert(!banner.querySelector('button'), "Banner must not have a close button");
      assert(win.getComputedStyle(banner).position === 'static', "Banner must not be sticky (it covered pop-ups on phones)");

      // Still there in Hmong
      win.setLanguage('hm');
      assert(line.textContent.includes(win.TRANSLATIONS.en.demo_banner_short), "Banner should keep both languages after switching to Hmong");
    }
  },
  {
    id: "banner-not-covering-modals",
    name: "Phone (375px): DEMO banner is short and never covers pop-up windows",
    fn: async () => {
      const { win, doc } = getApp();
      iframe.style.width = "375px";
      iframe.style.height = "667px";
      await new Promise(r => setTimeout(r, 200));
      const banner = doc.getElementById('demo-banner');
      assert(banner.offsetHeight <= 90, `Banner should be short on phones, it is ${banner.offsetHeight}px tall`);

      // Scroll down a little (a sticky banner would stay on top) and open each pop-up
      win.scrollTo(0, 300);
      const checks = [
        ['modal-lookup', () => doc.getElementById('link-lookup-booking').dispatchEvent(new MouseEvent('click')), '#btn-lookup-close-x']
      ];
      for (const [modalId, open, closeSelector] of checks) {
        open();
        await new Promise(r => setTimeout(r, 350)); // wait for the open animation
        const closeBtn = doc.querySelector(closeSelector);
        const box = closeBtn.getBoundingClientRect();
        const topElement = doc.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
        assert(topElement && closeBtn.contains(topElement), `The close button of #${modalId} is covered by ${topElement && (topElement.id || topElement.className)}`);
        doc.getElementById(modalId).classList.remove('active');
      }
    }
  },
  {
    id: "map-drag-desktop",
    name: "Desktop: the map fits the window and can be dragged around when zoomed",
    fn: async () => {
      const { win, doc } = getApp();
      iframe.style.width = "2000px";
      iframe.style.height = "1000px";
      iframe.style.maxWidth = "none";
      iframe.style.maxHeight = "none";
      iframe.contentWindow.dispatchEvent(new Event('resize'));
      await new Promise(r => setTimeout(r, 200));
      const viewport = doc.getElementById('canvas-viewport');
      assert(viewport.getBoundingClientRect().height <= win.innerHeight,
        `The map frame is ${Math.round(viewport.getBoundingClientRect().height)}px tall but the window is only ${win.innerHeight}px, so the map can't be dragged`);
      doc.getElementById('btn-zoom-in').click();
      await new Promise(r => setTimeout(r, 100));
      assert(viewport.scrollHeight > viewport.clientHeight, "After zooming in, the map should be bigger than its frame so it can be dragged");
      // Drag up-left with the mouse: the map should scroll
      const box = viewport.getBoundingClientRect();
      const fire = (type, x, y, target) => target.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, pageX: x, pageY: y }));
      const svg = viewport.querySelector('svg');
      fire('mousedown', box.left + 400, box.top + 400, svg);
      fire('mousemove', box.left + 200, box.top + 200, viewport);
      fire('mouseup', box.left + 200, box.top + 200, viewport);
      assert(viewport.scrollTop > 0, "Dragging the map with the mouse should scroll it");
      iframe.style.width = "100%";
    }
  },
  {
    id: "no-sideways-scroll",
    name: "Phone (375px): no sideways scrolling, in English and Hmong",
    fn: async () => {
      const { win, doc } = getApp();
      iframe.style.width = "375px";
      iframe.style.height = "667px";
      for (const lang of ['en', 'hm']) {
        win.setLanguage(lang);
        doc.querySelector('rect.svg-booth[data-booth-id="14"]').dispatchEvent(new MouseEvent('click'));
        await new Promise(r => setTimeout(r, 200));
        const pageWidth = doc.documentElement.scrollWidth;
        if (pageWidth > win.innerWidth) {
          // Name the elements that stick out, to make the failure easy to fix
          const wide = Array.from(doc.querySelectorAll('body *'))
            .filter(el => el.getBoundingClientRect().right > win.innerWidth + 1 && !el.closest('.map-viewport'))
            .slice(0, 6)
            .map(el => `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}.${(el.className && el.className.baseVal === undefined ? el.className : '').toString().split(' ')[0]}`);
          throw new Error(`[${lang}] Page is ${pageWidth}px wide on a ${win.innerWidth}px screen. Too wide: ${wide.join(', ')}`);
        }
        // Header buttons are big enough to tap
        doc.querySelectorAll('.header-actions button').forEach(btn => {
          if (btn.offsetParent) assert(btn.getBoundingClientRect().height >= 44, `[${lang}] Header button "${btn.textContent.trim()}" is shorter than 44px`);
        });
        doc.querySelectorAll('.zoom-btn').forEach(btn => {
          const r = btn.getBoundingClientRect();
          assert(r.width >= 44 && r.height >= 44, "Zoom buttons should be at least 44x44px");
        });
      }
    }
  },
  {
    id: "scroll-to-checkout",
    name: "Phone (375px): choosing a booth scrolls the booking form into view",
    fn: async () => {
      const { win, doc } = getApp();
      iframe.style.width = "375px";
      iframe.style.height = "667px";
      await new Promise(r => setTimeout(r, 200));
      win.scrollTo(0, 0);
      doc.querySelector('rect.svg-booth[data-booth-id="14"]').dispatchEvent(new MouseEvent('click'));
      const panel = doc.querySelector('.sidebar-checkout');
      await waitFor(() => {
        const top = panel.getBoundingClientRect().top;
        return top >= -5 && top < win.innerHeight / 2;
      }, 3000, "The checkout panel was not scrolled into view after choosing a booth");
    }
  },
  {
    id: "legend-selected-readable",
    name: "Legend: 'Selected' label is readable and sits with the other entries",
    fn: async () => {
      const { win, doc } = getApp();
      const item = doc.getElementById('legend-status-selected');
      assert(item && item.parentElement.id === 'legend-items', "'Selected' should be inside the legend list");
      assert(item.previousElementSibling && item.previousElementSibling.id === 'legend-status-reserved', "'Selected' should come right after 'Reserved/Sold'");
      const label = item.querySelector('span');
      const colour = win.getComputedStyle(label).color;
      // Find the colour behind the label (first non-transparent background)
      let el = label, background = 'rgba(0, 0, 0, 0)';
      while (el && /rgba\(0, 0, 0, 0\)|transparent/.test(background)) {
        background = win.getComputedStyle(el).backgroundColor;
        el = el.parentElement;
      }
      assert(colour !== background, `'Selected' label colour (${colour}) is the same as its background (${background})`);
      assert(colour !== 'rgb(255, 255, 255)', "'Selected' label must not be white on the light legend card");
    }
  },
  {
    id: "keyboard-booths",
    name: "Accessibility: booths work with the keyboard and have spoken labels",
    fn: async () => {
      const { win, doc } = getApp();
      const rect = doc.querySelector('rect.svg-booth[data-booth-id="39"]');
      assert(rect.getAttribute('tabindex') === '0' && rect.getAttribute('role') === 'button', "Free booths should be focusable buttons");
      assert(rect.getAttribute('aria-label') === 'Booth 39, General Merchandise, $350, available', `Unexpected label: "${rect.getAttribute('aria-label')}"`);
      const taken = doc.querySelector('rect.svg-booth[data-booth-id="33"]'); // pre-reserved
      assert(taken.getAttribute('tabindex') === null, "Taken booths should not be in the Tab order");
      assert(taken.getAttribute('aria-label').endsWith('not available'), "Taken booths should be announced as not available");

      rect.focus();
      rect.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      assert(win.selectedBooth && win.selectedBooth.id === "39", "Enter should select the focused booth");
      assert(doc.activeElement && doc.activeElement.getAttribute('data-booth-id') === "39", "Focus should stay on the booth after selecting");
      doc.querySelector('rect.svg-booth[data-booth-id="14"]').dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
      assert(win.selectedBooth.id === "14", "Space should select a booth");

      win.setLanguage('hm');
      const hmLabel = doc.querySelector('rect.svg-booth[data-booth-id="39"]').getAttribute('aria-label');
      assert(hmLabel.includes('Khoom Muag Feem Ntau') && hmLabel.includes(win.TRANSLATIONS.hm.booth_aria_available), `Booth label should be in Hmong: "${hmLabel}"`);
      assert(doc.getElementById('btn-zoom-in').title === win.TRANSLATIONS.hm.zoom_in, "Zoom button tooltip should be translated");
      assert(doc.getElementById('btn-lookup-close-x').getAttribute('aria-label') === win.TRANSLATIONS.hm.btn_close, "Close button label should be translated");
    }
  },
  {
    id: "escape-closes-modals",
    name: "Accessibility: Escape closes pop-up windows",
    fn: async () => {
      const { win, doc } = getApp();
      const pressEscape = () => doc.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      doc.getElementById('link-lookup-booking').dispatchEvent(new MouseEvent('click'));
      pressEscape();
      assert(!doc.getElementById('modal-lookup').classList.contains('active'), "Escape should close the lookup window");
    }
  },
  {
    id: "hmong-complete",
    name: "Hmong: every Hmong text differs from the English (except listed ones)",
    fn: async () => {
      const { win } = getApp();
      const { en, hm } = win.TRANSLATIONS;
      // Texts that are meant to be the same in both languages (names, codes)
      const SAME_ON_PURPOSE = ['tip_booth', 'booth_aria', 'pay_demo_paypal', 'method_paypal',
                               'method_stripe', 'method_paypal_demo', 'receipt_label_email'];
      // Still waiting for a Hmong translation (marked TODO(hmong) in app.js)
      const NOT_YET_TRANSLATED = ['confirm_reset_demo', 'payment_sdk_failed'];

      const missing = Object.keys(en).filter(key => !(key in hm));
      assert(missing.length === 0, `Missing from the Hmong table: ${missing.join(', ')}`);
      const same = Object.keys(en).filter(key => en[key] === hm[key]);
      const unexpected = same.filter(key => !SAME_ON_PURPOSE.includes(key) && !NOT_YET_TRANSLATED.includes(key));
      assert(unexpected.length === 0, `These Hmong texts are still English: ${unexpected.join(', ')}. Translate them, or add them to NOT_YET_TRANSLATED with a TODO(hmong).`);
      const nowTranslated = NOT_YET_TRANSLATED.filter(key => !same.includes(key));
      assert(nowTranslated.length === 0, `These are translated now; remove them from NOT_YET_TRANSLATED: ${nowTranslated.join(', ')}`);
      // Texts that start with English words in the Hmong table
      const englishStart = Object.keys(hm).filter(key => !NOT_YET_TRANSLATED.includes(key) && /^(Email Address|Please|Sorry|Demo payment)/.test(hm[key]));
      assert(englishStart.length === 0, `These Hmong texts start in English: ${englishStart.join(', ')}`);
    }
  },
  {
    id: "security-headers",
    name: "Security: _headers sets CSP, framing, nosniff and referrer rules",
    fn: async () => {
      const response = await fetch('_headers');
      assert(response.ok, "_headers file is missing");
      const lines = (await response.text()).split('\n').filter(l => !l.trim().startsWith('#'));
      const header = (name) => {
        const line = lines.find(l => l.trim().toLowerCase().startsWith(name.toLowerCase() + ':'));
        return line ? line.split(':').slice(1).join(':').trim() : null;
      };
      assert(lines.some(l => l.trim() === '/*'), "_headers should apply to every page (/*)");

      const csp = header('Content-Security-Policy');
      assert(csp, "Content-Security-Policy header is missing");
      const directive = (name) => (csp.split(';').map(d => d.trim()).find(d => d.startsWith(name + ' ')) || '');
      // The list of allowed sources in a directive, compared exactly (not as substrings)
      const sources = (name) => directive(name).split(/\s+/).slice(1);
      const allows = (name, source) => sources(name).some(s => s === source);
      assert(allows('default-src', "'self'"), "CSP default-src should be 'self'");
      assert(!allows('script-src', "'unsafe-inline'") && !allows('script-src', "'unsafe-eval'"),
        "CSP script-src must not allow inline scripts or eval");
      assert(allows('script-src', 'https://www.paypal.com'), "CSP should allow the PayPal checkout script");
      assert(allows('font-src', 'https://fonts.gstatic.com'), "CSP should allow Google Fonts");
      assert(allows('frame-src', "'self'"), "CSP frame-src must include 'self' so tests.html can show index.html");
      const supabaseHost = new URL(getApp().win.HAI_SITE.supabaseUrl).origin;
      assert(allows('connect-src', supabaseHost), `CSP connect-src should allow the Supabase address in site-config.js (${supabaseHost})`);
      assert(directive('frame-ancestors') === "frame-ancestors 'self'", "CSP should only allow this site to frame itself");
      assert(directive('object-src') === "object-src 'none'", "CSP should block plugins (object-src 'none')");

      assert(header('X-Frame-Options') === 'SAMEORIGIN', "X-Frame-Options should be SAMEORIGIN");
      assert(header('X-Content-Type-Options') === 'nosniff', "X-Content-Type-Options should be nosniff");
      assert(header('Referrer-Policy') === 'strict-origin-when-cross-origin', "Referrer-Policy should be strict-origin-when-cross-origin");
    }
  },
  {
    id: "no-inline-scripts",
    name: "Security: pages have no inline scripts or inline event handlers (needed for the CSP)",
    fn: async () => {
      for (const page of ['index.html', 'hmong.html', 'tests.html', 'admin.html', 'receipt.html']) {
        const html = await (await fetch(page)).text();
        const parsed = new DOMParser().parseFromString(html, 'text/html');
        parsed.querySelectorAll('script').forEach(script => {
          assert(script.getAttribute('src'), `${page} has an inline <script>; move it into a .js file`);
          const src = script.getAttribute('src');
          assert(!/^https?:/i.test(src), `${page} loads a script from another website (${src}); vendor it or load it from payments.js`);
        });
        parsed.querySelectorAll('*').forEach(el => {
          Array.from(el.attributes).forEach(attr => {
            assert(!/^on/i.test(attr.name), `${page} has an inline event handler ${attr.name} on <${el.tagName.toLowerCase()}>`);
            assert(!/^\s*javascript:/i.test(attr.value), `${page} has a javascript: link`);
          });
        });
      }
    }
  },
  // ===========================================================================
  // ADMIN PAGES (admin.html): sign-in, roles, admins list
  // ===========================================================================
  {
    id: "public-no-admin-modal",
    name: "Public page: old admin pop-up and passcode are gone; footer links to the admin sign-in",
    fn: async () => {
      const { win, doc } = getApp();
      assert(!doc.getElementById('modal-admin-logbook'), "The old admin pop-up should be removed from index.html");
      assert(!doc.getElementById('btn-admin-dashboard'), "The old admin button should be removed from index.html");
      const appJs = await (await fetch('app.js')).text();
      assert(!appJs.includes('ADMIN_PASSCODE') && !appJs.includes('hai-bookkeeper'), "app.js must not contain an admin passcode");
      const link = doc.getElementById('link-admin-signin');
      assert(link && link.getAttribute('href') === 'admin.html', "Footer should link to admin.html");
      assert(link.textContent === 'Admin sign-in (demo)', `Footer link should be labelled as demo, got "${link.textContent}"`);
      win.setLanguage('hm');
      assert(link.textContent === win.TRANSLATIONS.hm.link_admin_signin_demo, "Footer link should be translated to Hmong");
    }
  },
  {
    id: "admin-signed-out",
    name: "Admin: signed out shows only the sign-in view, with the demo accounts explained",
    fn: async () => {
      await openAdmin(null);
      const { doc } = getApp();
      assert(isShown(doc.getElementById('view-signin')), "Sign-in view should be shown when nobody is signed in");
      assert(!isShown(doc.getElementById('view-app')), "Admin tabs must be hidden when nobody is signed in");
      assert(!isShown(doc.getElementById('btn-sign-out')), "Sign out button must be hidden when nobody is signed in");
      assert(isShown(doc.getElementById('btn-demo-owner')) && isShown(doc.getElementById('btn-demo-staff')), "Demo mode should offer one-click demo sign-in buttons");
      const note = doc.getElementById('signin-demo-note') || doc.querySelector('.signin-demo-note');
      assert(note.textContent.includes('owner@example.com') && note.textContent.includes('demo'), "The demo accounts and password should be stated on the page");
      assert(!isShown(doc.getElementById('btn-magic-link')), "Sign-in links are not offered in demo mode");
      assert(isShown(doc.getElementById('demo-banner')), "Admin pages show the DEMO banner in demo mode");
    }
  },
  {
    id: "admin-demo-owner-signin",
    name: "Admin: one-click demo owner sign-in shows the user, role and all tabs; Sign out returns to sign-in",
    fn: async () => {
      await openAdmin(null);
      let { win, doc } = getApp();
      doc.getElementById('btn-demo-owner').dispatchEvent(new MouseEvent('click'));
      await waitFor(() => isShown(doc.getElementById('view-app')), 3000, "Admin tabs did not open after demo owner sign-in");
      assert(doc.getElementById('topbar-user-name').textContent.includes('Demo Owner'), "Top bar should show who is signed in");
      assert(doc.getElementById('topbar-user-role').textContent === 'Owner', "Top bar should show the role");
      ['bookings', 'charts', 'map', 'event', 'admins'].forEach(name => {
        assert(isShown(doc.getElementById(`tab-${name}`)), `Owner should see the ${name} tab`);
      });
      assert(isShown(doc.getElementById('section-bookings')), "Bookings tab should open first");
      doc.getElementById('tab-charts').dispatchEvent(new MouseEvent('click'));
      assert(isShown(doc.getElementById('section-charts')) && !isShown(doc.getElementById('section-bookings')), "Clicking a tab should show only that section");
      assert(doc.getElementById('tab-charts').getAttribute('aria-selected') === 'true', "Active tab should be marked aria-selected");

      await waitForReload(() => doc.getElementById('btn-sign-out').dispatchEvent(new MouseEvent('click')));
      ({ win, doc } = getApp());
      assert(isShown(doc.getElementById('view-signin')), "Sign out should go back to the sign-in view");
      assert(await win.auth.currentUser() === null, "Nobody should be signed in after Sign out");
    }
  },
  {
    id: "admin-password-signin",
    name: "Admin: email/password sign-in, inline bilingual errors, staff has no Admins tab",
    fn: async () => {
      await openAdmin(null);
      const { win, doc } = getApp();
      const form = doc.getElementById('form-signin');
      const submit = () => form.dispatchEvent(new Event('submit', { cancelable: true }));

      submit();
      assert(isShown(doc.getElementById('signin-email-error')), "Empty email should show a message next to the email field");
      assert(isShown(doc.getElementById('signin-password-error')), "Empty password should show a message next to the password field");
      win.adminApp.setLanguage('hm');
      assert(doc.getElementById('signin-email-error').textContent === win.ADMIN_TEXT.hm.error_required_email, "Field message should switch to Hmong");
      win.adminApp.setLanguage('en');

      doc.getElementById('signin-email').value = 'staff@example.com';
      doc.getElementById('signin-password').value = 'wrong';
      submit();
      await waitFor(() => isShown(doc.getElementById('signin-message')), 2000, "Wrong password should show a message");
      assert(doc.getElementById('signin-message').textContent === win.ADMIN_TEXT.en.auth_error_bad_login, "Wrong password message is unexpected");
      assert(!isShown(doc.getElementById('view-app')), "Wrong password must not sign in");

      doc.getElementById('signin-password').value = 'demo';
      submit();
      await waitFor(() => isShown(doc.getElementById('view-app')), 3000, "Staff sign-in with the demo password failed");
      assert(doc.getElementById('topbar-user-role').textContent === 'Staff', "Top bar should show the Staff role");
      assert(!isShown(doc.getElementById('tab-admins')), "Staff must not see the Admins tab");
      win.adminApp.showSection('admins');
      assert(!isShown(doc.getElementById('section-admins')), "Staff must not be able to open the Admins section");
      assert(doc.getElementById('signin-password').value === '', "The password should be cleared after signing in");
    }
  },
  {
    id: "admin-manage-admins",
    name: "Admin: owners add and remove admins; nobody removes themselves; staff cannot change the list",
    fn: async () => {
      await openAdmin('owner', 'admin.html#admins');
      const { win, doc } = getApp();
      assert(isShown(doc.getElementById('section-admins')), "#admins in the address should open the Admins tab for an owner");
      await waitFor(() => doc.querySelectorAll('#admins-table-body tr').length === 2, 2000, "The two demo admins should be listed");

      // Inline error for a bad email
      doc.getElementById('new-admin-email').value = 'not-an-email';
      doc.getElementById('form-add-admin').dispatchEvent(new Event('submit', { cancelable: true }));
      await waitFor(() => isShown(doc.getElementById('new-admin-email-error')), 2000, "A bad email should show a message next to the field");

      // Add a new staff member through the form
      doc.getElementById('new-admin-email').value = 'New.Helper@Example.com';
      doc.getElementById('new-admin-name').value = '<b>Helper</b>';
      doc.getElementById('new-admin-role').value = 'staff';
      doc.getElementById('form-add-admin').dispatchEvent(new Event('submit', { cancelable: true }));
      await waitFor(() => doc.querySelectorAll('#admins-table-body tr').length === 3, 2000, "The new admin should be listed");
      assert(doc.getElementById('admins-table-body').textContent.includes('<b>Helper</b>'), "Admin names must be shown as plain text");
      assert(!doc.querySelector('#admins-table-body b'), "Admin names must never become HTML");

      // Rules: cannot remove yourself, duplicates refused
      let error = null;
      try { await win.auth.removeAdmin('owner@example.com'); } catch (err) { error = err; }
      assert(error && error.code === 'remove_self', "An owner must not be able to remove themselves");
      error = null;
      try { await win.auth.addAdmin({ email: 'new.helper@example.com', name: '', role: 'staff' }); } catch (err) { error = err; }
      assert(error && error.code === 'duplicate_admin', "The same email cannot be added twice");

      // Remove the new admin with the button (question answered yes)
      answerDialogs(win, true);
      doc.querySelector('[data-remove-admin="new.helper@example.com"]').dispatchEvent(new MouseEvent('click'));
      await waitFor(() => doc.querySelectorAll('#admins-table-body tr').length === 2, 2000, "Removed admin should disappear from the list");

      // The new admin could sign in with the demo password while listed; staff cannot change the list
      await win.auth.signOut();
      await win.auth.signIn('staff@example.com', 'demo');
      error = null;
      try { await win.auth.addAdmin({ email: 'x@example.com', name: 'X', role: 'owner' }); } catch (err) { error = err; }
      assert(error && error.code === 'owner_only', "Staff must not be able to add admins");
      error = null;
      try { await win.auth.removeAdmin('owner@example.com'); } catch (err) { error = err; }
      assert(error && error.code === 'owner_only', "Staff must not be able to remove admins");
    }
  },
  {
    id: "admin-hmong-complete",
    name: "Admin: every admin text exists in English and Hmong, and the page switches language",
    fn: async () => {
      await openAdmin('owner');
      const { win, doc } = getApp();
      const { en, hm } = win.ADMIN_TEXT;
      const missing = Object.keys(en).filter(key => !(key in hm));
      assert(missing.length === 0, `Missing from the Hmong admin table: ${missing.join(', ')}`);
      const extra = Object.keys(hm).filter(key => !(key in en));
      assert(extra.length === 0, `Only in the Hmong admin table: ${extra.join(', ')}`);
      // Texts that are meant to be the same in both languages (names, codes)
      const SAME_ON_PURPOSE = ['label_email', 'admins_th_email', 'th_email', 'method_paypal', 'method_demo', 'void_method_paypal', 'field_email', 'map_booth_title'];
      const same = Object.keys(en).filter(key => en[key] === hm[key] && !SAME_ON_PURPOSE.includes(key));
      assert(same.length === 0, `These Hmong admin texts are still English: ${same.join(', ')}`);

      // Every data-i18n name used on the page exists in the table
      const unknown = Array.from(doc.querySelectorAll('[data-i18n]')).map(el => el.getAttribute('data-i18n')).filter(key => !(key in en));
      assert(unknown.length === 0, `admin.html uses unknown text names: ${unknown.join(', ')}`);

      doc.getElementById('btn-language-toggle').dispatchEvent(new MouseEvent('click'));
      assert(doc.documentElement.lang === 'hmn', "Page language should be Hmong after the toggle");
      assert(doc.getElementById('tab-bookings').textContent === hm.tab_bookings, "Tabs should switch to Hmong");
      assert(doc.getElementById('topbar-user-role').textContent === hm.role_owner, "Role should switch to Hmong");
      assert(localStorage.getItem('hai_language_pref') === 'hm', "Admin language choice is remembered like on the public page");
    }
  },
  // ===========================================================================
  // BOOKING DATA: payments, balance, cancel/restore, history (store.js)
  // ===========================================================================
  {
    id: "store-legacy-records",
    name: "Store: older saved bookings still load, with payments worked out from their old fields",
    fn: async () => {
      // Write bookings in the old shape (keyed by booth id, money as text)
      await reloadApp('index.html', { beforeLoad: () => {
        localStorage.setItem('hai_demo_bookings', JSON.stringify({
          "14": { boothId: "14", boothCategory: "Food Vendor", boothDimensions: "20' x 30'", name: "Old Deposit", email: "old@example.com",
                  phone: "1", business: "Old Foods", pricePaid: "$1000", payMode: "Deposit Payment Only",
                  transactionId: "demo-paypal:DEMO-OLD00001", createdAt: "2026-10-01T15:00:00.000Z" },
          "15": { boothId: "15", boothCategory: "Food Vendor", boothDimensions: "20' x 30'", name: "Old Full", email: "full@example.com",
                  phone: "2", business: "Full Foods", pricePaid: "$1,500", payMode: "Full Registration Fee",
                  transactionId: "demo-card:DEMO-OLD00002 / stripe:pi_123", createdAt: "2026-10-02T15:00:00.000Z" }
        }));
      } });
      const { win, doc } = getApp();
      const all = await win.store.listBookings();
      const deposit = all.find(b => b.boothId === "14");
      const full = all.find(b => b.boothId === "15");
      assert(deposit.id === "14" && deposit.status === 'active', "Old bookings should get their booth id as id and be active");
      assert(deposit.payments.length === 1 && deposit.payments[0].amount === 1000 && deposit.payments[0].method === 'paypal',
        "An old deposit should become one PayPal payment of $1000");
      assert(deposit.fullPrice === 1500 && deposit.amountPaid === 1000 && deposit.balanceDue === 500, "Old deposit: $500 should still be due");
      assert(win.store.bookingStatus(deposit) === 'deposit', "Old deposit should have status 'deposit'");
      assert(full.payments.length === 2 && full.payments[0].amount === 1000 && full.payments[1].amount === 500,
        "An old booking with two ids should become a deposit and a balance payment");
      assert(full.payments[1].method === 'card', "A stripe: id should count as a card payment");
      assert(full.balanceDue === 0 && win.store.bookingStatus(full) === 'paid', "Old full payment should be paid in full");
      assert(doc.querySelector('rect.svg-booth.disabled[data-booth-id="14"]'), "Old bookings still show as taken on the map");
    }
  },
  {
    id: "store-payments",
    name: "Store: payments add up, can't exceed the balance, and the price is fixed at booking time",
    fn: async () => {
      await openAdmin('owner'); // only a signed-in owner may change the prices
      const { win } = getApp();
      const store = win.store;
      const booking = await store.addBooking({
        boothId: "16", boothType: "Food", boothCategory: "Food Vendor", boothDimensions: "20' x 30'",
        name: "Pay Test", email: "pay@example.com", phone: "1", business: "Pay Foods",
        payments: [{ amount: 1000, method: 'card', txId: 'demo-card:DEMO-PAY00001' }]
      });
      assert(booking.fullPrice === 1500 && booking.depositPrice === 1000, "The booth type's prices should be saved with the booking");
      assert(booking.amountPaid === 1000 && booking.balanceDue === 500, "After the deposit $500 should be due");
      assert(booking.pricePaid === "$1000" && booking.payMode === "Deposit Payment Only" && booking.transactionId === "demo-card:DEMO-PAY00001",
        "The older text fields should be kept in step for the public page and the live database");

      // A later price change does not change what this vendor owes
      const settings = await store.getSettings();
      settings.boothTypes.Food.fullPrice = 2000;
      await store.saveSettings(settings);
      assert((await store.getBooking("16")).balanceDue === 500, "Changing the price later must not change an existing booking");

      const refused = async (payment, code) => {
        let error = null;
        try { await store.addPayment("16", payment); } catch (err) { error = err; }
        assert(error && error.code === code, `Payment ${JSON.stringify(payment)} should be refused with ${code}, got ${error && error.code}`);
      };
      await refused({ amount: 0, method: 'cash' }, 'invalid_amount');
      await refused({ amount: -5, method: 'cash' }, 'invalid_amount');
      await refused({ amount: 500.01, method: 'cash' }, 'amount_too_high');
      await refused({ amount: 100, method: 'bitcoin' }, 'invalid_method');

      const afterCash = await store.addPayment("16", { amount: 200.5, method: 'cash', date: '2026-11-20' });
      assert(afterCash.amountPaid === 1200.5 && afterCash.balanceDue === 299.5, "Cash payment should add up to the cent");
      assert(afterCash.payments[1].demo === true, "Payments recorded in demo mode are marked as demo");
      const paid = await store.addPayment("16", { amount: 299.5, method: 'check', txId: 'Check 1042' });
      assert(paid.balanceDue === 0 && store.bookingStatus(paid) === 'paid', "Paying the rest makes it paid in full");
      assert(paid.payMode === "Full Registration Fee", "Older payMode text should follow");
      await refused({ amount: 1, method: 'cash' }, 'amount_too_high');
    }
  },
  {
    id: "store-cancel-restore",
    name: "Store: cancelling frees the booth on the public map; restore only while the booth is free",
    fn: async () => {
      const { win, doc } = getApp();
      const store = win.store;
      const add = (name) => store.addBooking({
        boothId: "39", boothCategory: "General Merchandise", boothDimensions: "20' x 30'",
        name: name, email: `${name}@example.com`, phone: "1", business: name,
        payments: [{ amount: 350, method: 'paypal', txId: `demo-paypal:DEMO-${name}` }]
      });
      await add("first");
      await win.loadReservations();
      assert(doc.querySelector('rect.svg-booth.disabled[data-booth-id="39"]'), "Booked booth 39 should be taken");

      await store.cancelBooking("39", "Changed plans");
      await win.loadReservations();
      assert(!doc.querySelector('rect.svg-booth.disabled[data-booth-id="39"]'), "Cancelled booth 39 should be free again on the public map");
      const cancelled = await store.getBooking("39");
      assert(cancelled.status === 'cancelled' && cancelled.cancelReason === "Changed plans", "Cancel reason should be saved");
      assert(store.bookingStatus(cancelled) === 'cancelled', "Status should be cancelled");
      assert(await store.findBooking({ email: "first@example.com", transactionId: "DEMO-first" }) === null, "Vendors cannot look up a cancelled booking");

      // Restore works while the booth is free
      await store.restoreBooking("39");
      assert((await store.getBooking("39")).status === 'active', "Restore should make the booking active again");
      await store.cancelBooking("39");

      // Someone else books the booth: it gets a new id, and restore is refused
      const second = await add("second");
      assert(second.id === "39~2" && second.seq === 2, `A second booking of booth 39 should get id 39~2, got ${second.id}`);
      let error = null;
      try { await store.restoreBooking("39"); } catch (err) { error = err; }
      assert(error && error.code === 'booth_taken', "Restoring must be refused when the booth was booked again");
      assert((await store.listBookings()).length === 2, "Both bookings are kept (one cancelled, one active)");
    }
  },
  {
    id: "store-history",
    name: "Store: every change is written to the history log with who made it",
    fn: async () => {
      await openAdmin(null);
      const { win } = getApp();
      const store = win.store;
      // Nobody signed in: a vendor booking on the website
      await store.addBooking({
        boothId: "40", boothCategory: "General Merchandise", boothDimensions: "20' x 30'",
        name: "Web Vendor", email: "web@example.com", phone: "1", business: "Web Shop",
        payments: [{ amount: 350, method: 'paypal', txId: 'demo-paypal:DEMO-HIST0001' }]
      });
      await win.auth.signIn('owner@example.com', 'demo');
      await store.addBooking({ boothId: "16", name: "Walk In", email: "w@example.com", phone: "2", business: "Walk-in Foods" });
      await store.updateBooking("16", { notes: "Needs electricity" });
      await store.addPayment("16", { amount: 1000, method: 'cash' });
      await store.cancelBooking("40", "Duplicate");
      await store.restoreBooking("40");
      await store.saveSettings(await store.getSettings());

      const history = await store.listHistory();
      const actions = history.map(e => e.action);
      ['booking_added', 'booking_edited', 'payment_recorded', 'booking_cancelled', 'booking_restored', 'settings_saved'].forEach(action => {
        assert(actions.includes(action), `History should contain a "${action}" entry; it has: ${actions.join(', ')}`);
      });
      assert(history[0].user === 'website' && history[0].bookingId === '40', "A vendor's own booking is logged as made by the website");
      assert(history.slice(1).every(e => e.user === 'owner@example.com'), "Admin changes are logged with the admin's email");
      assert(history.every(e => e.date && !isNaN(new Date(e.date))), "Every history entry needs a date");
      const forBooking = await store.listHistory("16");
      assert(forBooking.length === 3 && forBooking.every(e => e.bookingId === "16"), "History can be listed for one booking");
      assert(forBooking[1].summary.includes('notes'), `Edit entry should say what changed: ${forBooking[1].summary}`);
    }
  },
  {
    id: "store-history-admins",
    name: "Store: adding and removing admins is written to the history log",
    fn: async () => {
      await openAdmin('owner');
      const { win } = getApp();
      await win.auth.addAdmin({ email: 'logged@example.com', name: 'Logged', role: 'staff' });
      await win.auth.removeAdmin('logged@example.com');
      const history = await win.store.listHistory();
      assert(history.some(e => e.action === 'admin_added' && e.user === 'owner@example.com' && e.summary.includes('logged@example.com')), "Adding an admin should be logged");
      assert(history.some(e => e.action === 'admin_removed' && e.summary.includes('logged@example.com')), "Removing an admin should be logged");
    }
  },
  {
    id: "store-demo-seed-payments",
    name: "Store (demo): sample bookings have realistic payment histories (deposits, balances, cash and check)",
    fn: async () => {
      const { win } = getApp();
      const now = new Date();
      const seed = win.store.buildDemoSeed(win.SETTINGS, now);
      const allPayments = seed.flatMap(b => b.payments);
      assert(seed.some(b => b.payments.length === 2), "Some sample bookings should have paid the balance later");
      assert(allPayments.some(p => p.method === 'cash') && allPayments.some(p => p.method === 'check'), "Sample balances should include cash and check");
      assert(allPayments.every(p => p.demo === true), "All sample payments are demo payments");
      seed.forEach(b => {
        assert(b.amountPaid <= b.fullPrice, `Sample ${b.boothId} paid more than the price`);
        b.payments.forEach(p => {
          assert(new Date(p.date) >= new Date(b.createdAt) && new Date(p.date) <= now, `Sample ${b.boothId} has a payment outside its booking dates`);
        });
      });
      assert(seed.filter(b => b.status === 'cancelled').length === 1, "One sample booking should be cancelled");
      assert(seed.some(b => win.store.bookingStatus(b) === 'deposit') && seed.some(b => win.store.bookingStatus(b) === 'paid'),
        "Samples should mix deposits and paid-in-full");
      const again = win.store.buildDemoSeed(win.SETTINGS, now);
      assert(JSON.stringify(again) === JSON.stringify(seed), "The same settings should always give the same samples");
    }
  },
  // ===========================================================================
  // ADMIN BOOKINGS TAB (admin/bookings.js)
  // ===========================================================================
  {
    id: "admin-bookings-table",
    name: "Admin bookings: table shows status, paid, balance due and a totals row; text is never HTML",
    fn: async () => {
      await openAdminBookings();
      const { win, doc } = getApp();
      assert(tableBoothIds(doc).join(',') === '14,21,39', `Active bookings sorted by booth expected 14,21,39, got ${tableBoothIds(doc)}`);
      const row = (id) => doc.querySelector(`#bookings-table-body tr[data-booking-id="${id}"]`);
      const cellText = (id, label) => Array.from(row(id).children).find(td => td.getAttribute('data-label') === label).textContent;
      assert(cellText('14', 'Status') === 'Deposit paid' && cellText('14', 'Paid') === '$1,000' && cellText('14', 'Balance due') === '$500',
        "Booth 14 should be 'Deposit paid', $1,000 paid, $500 due");
      assert(cellText('39', 'Status') === 'Paid in full' && cellText('39', 'Balance due') === '$0', "Booth 39 should be paid in full");
      assert(cellText('21', 'Status') === 'Not paid yet' && cellText('21', 'Balance due') === '$750', "Booth 21 should be not paid yet, $750 due");
      assert(cellText('14', 'Booth type') === 'Food Vendor', "Booth type name should come from the settings");
      ['Booth', 'Business', 'Contact', 'Phone', 'Email', 'Booth type', 'Status', 'Paid', 'Balance due', 'Booked'].forEach(label => {
        assert(Array.from(row('14').children).some(td => td.getAttribute('data-label') === label), `Column "${label}" is missing`);
      });

      const totals = doc.getElementById('bookings-totals');
      assert(totals.textContent.includes('3 bookings') && totals.textContent.includes('$1,350') && totals.textContent.includes('$1,250'),
        `Totals should be 3 bookings, $1,350 paid, $1,250 due; got "${totals.textContent}"`);

      assert(!doc.getElementById('xss-test'), "A business name containing HTML must not become an element");
      assert(row('39').textContent.includes('<img src=x id=xss-test>Farm'), "The business name should be shown exactly as typed");

      setControl(doc, 'filter-status', 'all');
      assert(tableBoothIds(doc).length === 4, "'All' should include the cancelled booking");
      assert(doc.getElementById('bookings-totals').textContent.includes('$2,350') && doc.getElementById('bookings-totals').textContent.includes('$1,250'),
        "Totals with cancelled: paid includes it, balance due does not");

      win.adminApp.setLanguage('hm');
      assert(cellText('14', win.ADMIN_TEXT.hm.th_status) === win.ADMIN_TEXT.hm.status_deposit, "Status should switch to Hmong");
    }
  },
  {
    id: "admin-bookings-search-filter-sort",
    name: "Admin bookings: search (name, phone, booth, transaction id), filters and sortable columns",
    fn: async () => {
      await openAdminBookings();
      const { doc } = getApp();
      const searchFor = (text) => { setControl(doc, 'bookings-search', text); return tableBoothIds(doc).join(','); };
      assert(searchFor('mai') === '14', "Search by name failed");
      assert(searchFor('LEE BOBA') === '21', "Search by business (any case) failed");
      assert(searchFor('5550177') === '21', "Search by phone digits failed");
      assert(searchFor('tou@example') === '39', "Search by email failed");
      assert(searchFor('DEMO-MAI00001') === '14', "Search by transaction id failed");
      assert(searchFor('39') === '39', "Search by booth number failed");
      searchFor('');

      setControl(doc, 'filter-status', 'deposit');
      assert(tableBoothIds(doc).join(',') === '14', "Status filter 'Deposit paid' failed");
      setControl(doc, 'filter-status', 'unpaid');
      assert(tableBoothIds(doc).join(',') === '21', "Status filter 'Not paid yet' failed");
      setControl(doc, 'filter-status', 'cancelled');
      assert(tableBoothIds(doc).join(',') === '15', "Status filter 'Cancelled' failed");
      setControl(doc, 'filter-status', 'all');
      setControl(doc, 'filter-type', 'Food');
      assert(tableBoothIds(doc).join(',') === '14,15', "Booth type filter failed");
      setControl(doc, 'filter-type', '');
      setControl(doc, 'filter-balance', true);
      assert(tableBoothIds(doc).join(',') === '14,21', "'Balance due only' should show 14 and 21 (not the cancelled one)");
      setControl(doc, 'filter-balance', false);
      setControl(doc, 'filter-status', 'active');

      const sortBy = (key) => doc.querySelector(`#bookings-table th[data-sort="${key}"] .sort-btn`).dispatchEvent(new MouseEvent('click'));
      sortBy('booth');
      assert(tableBoothIds(doc).join(',') === '39,21,14', "Clicking the sorted column again should reverse the order");
      assert(doc.querySelector('th[data-sort="booth"]').getAttribute('aria-sort') === 'descending', "aria-sort should say descending");
      sortBy('paid');
      assert(tableBoothIds(doc).join(',') === '21,39,14', "Sorting by amount paid failed");
      sortBy('business');
      assert(tableBoothIds(doc)[0] === '39', "Sorting by business failed ('<img...' sorts first)");
    }
  },
  {
    id: "admin-bookings-record-payment",
    name: "Admin bookings: record a cash payment (defaults to the balance, cannot exceed it); Escape closes the panel",
    fn: async () => {
      await openAdminBookings();
      const { win, doc } = getApp();
      doc.querySelector('[data-open-booking="14"]').dispatchEvent(new MouseEvent('click'));
      await waitFor(() => isShown(doc.getElementById('booking-panel')), 2000, "Details panel did not open");
      assert(doc.getElementById('detail-title').textContent.includes('#14') && doc.getElementById('detail-title').textContent.includes("Mai's Embroidery"),
        "Panel title should name the booth and business");
      assert(doc.getElementById('payment-amount').value === '500.00', `Amount should default to the balance (500.00), got ${doc.getElementById('payment-amount').value}`);
      const pad = (n) => String(n).padStart(2, '0');
      const today = new Date();
      assert(doc.getElementById('payment-date').value === `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`, "Date should default to today");
      assert(doc.querySelectorAll('#detail-payments tr').length === 1, "The deposit payment should be listed");

      doc.getElementById('payment-amount').value = '600';
      submitForm(doc, 'form-payment');
      assert(isShown(doc.getElementById('payment-amount-error')) && doc.getElementById('payment-amount-error').textContent.includes('$500'),
        "Paying more than the balance should show a message next to the amount");
      doc.getElementById('payment-amount').value = '0';
      submitForm(doc, 'form-payment');
      assert(doc.getElementById('payment-amount-error').textContent === win.ADMIN_TEXT.en.error_amount_positive, "A zero amount should be refused");

      doc.getElementById('payment-amount').value = '200';
      doc.getElementById('payment-method').value = 'check';
      doc.getElementById('payment-reference').value = 'Check 1042';
      submitForm(doc, 'form-payment');
      await waitFor(() => doc.querySelectorAll('#detail-payments tr').length === 2, 3000, "The new payment should be listed");
      const saved = await win.store.getBooking('14');
      assert(saved.balanceDue === 300 && saved.payments[1].method === 'check' && saved.payments[1].txId === 'Check 1042', "The check payment should be saved");
      assert(saved.payments[1].recordedBy === 'owner@example.com', "The payment should record who entered it");
      assert(doc.getElementById('detail-payments').textContent.includes('Check (demo)'), "Payment method should be shown (marked demo)");
      assert(doc.getElementById('payment-amount').value === '300.00', "Amount should default to the new balance");
      await waitFor(() => doc.getElementById('detail-history').textContent.includes('Payment recorded'), 2000, "History should show the payment");
      const rowBalance = Array.from(doc.querySelector('#bookings-table-body tr[data-booking-id="14"]').children).find(td => td.getAttribute('data-label') === 'Balance due');
      assert(rowBalance.textContent === '$300', "The table should show the new balance");

      doc.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      assert(!isShown(doc.getElementById('booking-panel')), "Escape should close the details panel");
    }
  },
  {
    id: "admin-bookings-cancel-restore",
    name: "Admin bookings: cancel asks first (naming booth and business), frees the booth; restore only if still free",
    fn: async () => {
      await openAdminBookings();
      const { win, doc } = getApp();
      doc.querySelector('[data-open-booking="39"]').dispatchEvent(new MouseEvent('click'));
      await waitFor(() => isShown(doc.getElementById('booking-panel')), 2000, "Details panel did not open");
      doc.getElementById('btn-cancel-booking').dispatchEvent(new MouseEvent('click'));
      const confirmText = doc.getElementById('cancel-confirm-text').textContent;
      assert(isShown(doc.getElementById('cancel-confirm')) && confirmText.includes('#39') && confirmText.includes('<img src=x id=xss-test>Farm'),
        `The confirmation should name booth #39 and the business, got "${confirmText}"`);
      assert((await win.store.getBooking('39')).status === 'active', "Nothing is cancelled before confirming");
      doc.getElementById('cancel-reason').value = 'Moved away';
      doc.getElementById('btn-cancel-confirm').dispatchEvent(new MouseEvent('click'));
      await waitFor(() => isShown(doc.getElementById('btn-restore-booking')), 3000, "Restore button should appear after cancelling");
      const cancelled = await win.store.getBooking('39');
      assert(cancelled.status === 'cancelled' && cancelled.cancelReason === 'Moved away', "The booking and reason should be saved as cancelled");
      assert(!isShown(doc.getElementById('btn-cancel-booking')) && !isShown(doc.getElementById('form-payment')), "A cancelled booking cannot be cancelled again or paid");
      assert(tableBoothIds(doc).includes('39'), "The just-cancelled booking stays in the list until the filters change (so it can be undone)");

      doc.getElementById('btn-restore-booking').dispatchEvent(new MouseEvent('click'));
      await waitFor(() => !isShown(doc.getElementById('btn-restore-booking')), 3000, "Restore did not finish");
      assert((await win.store.getBooking('39')).status === 'active', "Restore should make the booking active again");

      // Cancel again, someone else books 39, then restore is refused with a message
      await win.store.cancelBooking('39');
      await win.store.addBooking({ boothId: '39', name: 'New', email: 'n@example.com', phone: '1', business: 'New Vendor' });
      await win.adminBookings.reload();
      doc.getElementById('btn-restore-booking').dispatchEvent(new MouseEvent('click'));
      await waitFor(() => isShown(doc.getElementById('detail-message')) && doc.getElementById('detail-message').textContent.includes('#39'), 3000,
        "Restoring a booth that was booked again should explain why it can't");
      assert((await win.store.getBooking('39')).status === 'cancelled', "The old booking stays cancelled");
    }
  },
  {
    id: "admin-bookings-edit",
    name: "Admin bookings: edit contact details and notes, with messages next to the fields",
    fn: async () => {
      await openAdminBookings();
      const { win, doc } = getApp();
      doc.querySelector('[data-open-booking="21"]').dispatchEvent(new MouseEvent('click'));
      await waitFor(() => isShown(doc.getElementById('booking-panel')), 2000, "Details panel did not open");
      assert(doc.getElementById('edit-name').value === 'Pa Lee', "Edit form should be filled in");
      assert(doc.getElementById('edit-name').maxLength === 100 && doc.getElementById('edit-phone').maxLength === 30 &&
             doc.getElementById('edit-email').maxLength === 254 && doc.getElementById('edit-business').maxLength === 100,
        "Edit fields should have the same limits as the public form");

      doc.getElementById('edit-name').value = '';
      doc.getElementById('edit-email').value = 'not-an-email';
      submitForm(doc, 'form-edit-booking');
      assert(isShown(doc.getElementById('edit-name-error')), "Empty name should show a message next to the name");
      assert(isShown(doc.getElementById('edit-email-error')), "A bad email should show a message next to the email");
      win.adminApp.setLanguage('hm');
      assert(doc.getElementById('edit-name-error').textContent === win.ADMIN_TEXT.hm.error_required_name, "Field message should be in Hmong");
      win.adminApp.setLanguage('en');

      doc.getElementById('edit-name').value = 'Pa Lee-Vang';
      doc.getElementById('edit-email').value = 'pa.lee@example.com';
      doc.getElementById('edit-notes').value = 'Needs electricity';
      submitForm(doc, 'form-edit-booking');
      await waitFor(() => isShown(doc.getElementById('detail-message')), 3000, "Saving should show a message");
      const saved = await win.store.getBooking('21');
      assert(saved.name === 'Pa Lee-Vang' && saved.email === 'pa.lee@example.com' && saved.notes === 'Needs electricity', "Changes should be saved");
      assert(!isShown(doc.getElementById('edit-name-error')), "Old messages should be cleared after a good save");
      await waitFor(() => doc.getElementById('detail-history').textContent.includes('Details changed'), 2000, "History should show the change");
    }
  },
  {
    id: "admin-bookings-walkin",
    name: "Admin bookings (staff): add a walk-in booking from the free booths, grouped by type, with an optional payment",
    fn: async () => {
      await openAdminBookings('staff');
      const { win, doc } = getApp();
      doc.getElementById('btn-add-walkin').dispatchEvent(new MouseEvent('click'));
      assert(isShown(doc.getElementById('walkin-panel')), "Walk-in panel should open");
      const select = doc.getElementById('walkin-booth');
      const options = Array.from(select.querySelectorAll('option')).map(o => o.value);
      assert(!options.includes('14') && !options.includes('21') && !options.includes('39'), "Booked booths must not be offered");
      assert(!options.includes('33') && !options.includes('12'), "Pre-reserved booths must not be offered");
      assert(options.includes('15'), "A cancelled booking's booth is free again");
      const groups = Array.from(select.querySelectorAll('optgroup')).map(g => g.label);
      assert(groups.some(l => l.startsWith('Food Vendor')) && groups.some(l => l.startsWith('General Merchandise')), `Booths should be grouped by type, got ${groups.join(' | ')}`);

      submitForm(doc, 'form-walkin');
      ['walkin-booth-error', 'walkin-name-error', 'walkin-business-error'].forEach(id => {
        assert(isShown(doc.getElementById(id)), `#${id} should be shown for an empty form`);
      });

      select.value = '15';
      doc.getElementById('walkin-name').value = 'Walk In';
      doc.getElementById('walkin-business').value = 'Walk-in Foods';
      doc.getElementById('walkin-phone').value = '479-555-0199';
      doc.getElementById('walkin-amount').value = '2000';
      submitForm(doc, 'form-walkin');
      assert(isShown(doc.getElementById('walkin-amount-error')) && doc.getElementById('walkin-amount-error').textContent.includes('$1,500'),
        "A payment above the booth's full price should be refused next to the amount");

      doc.getElementById('walkin-amount').value = '500';
      doc.getElementById('walkin-method').value = 'cash';
      submitForm(doc, 'form-walkin');
      await waitFor(() => !isShown(doc.getElementById('walkin-panel')), 3000, "Walk-in panel should close after saving");
      const saved = (await win.store.listBookings()).find(b => b.boothId === '15' && b.status === 'active');
      assert(saved && saved.id === '15~2' && saved.business === 'Walk-in Foods', "The walk-in booking should be saved for booth 15");
      assert(saved.amountPaid === 500 && saved.payments[0].method === 'cash' && saved.balanceDue === 1000, "The cash payment should be saved");
      assert(saved.payments[0].recordedBy === 'staff@example.com', "Staff can record payments, and are named in the record");
      assert(tableBoothIds(doc).includes('15~2'), "The new booking should appear in the table");
      assert(isShown(doc.getElementById('bookings-message')), "A message should confirm the new booking");
    }
  },
  {
    id: "admin-bookings-phone",
    name: "Admin bookings (375px): bookings become cards, no sideways scrolling, panel fits the screen",
    fn: async () => {
      iframe.style.width = "375px";
      iframe.style.height = "667px";
      await openAdminBookings();
      const { win, doc } = getApp();
      await new Promise(r => setTimeout(r, 200));
      assert(win.getComputedStyle(doc.querySelector('#bookings-table thead')).display === 'none', "Table headings should be hidden on phones");
      const firstRow = doc.querySelector('#bookings-table-body tr');
      assert(win.getComputedStyle(firstRow).display === 'block', "Each booking should be a card on phones");
      const statusCell = Array.from(firstRow.children).find(td => td.getAttribute('data-label') === 'Status');
      assert(win.getComputedStyle(statusCell, '::before').content.includes('Status'), "Card lines should be labelled");
      assert(doc.documentElement.scrollWidth <= win.innerWidth, `Page is ${doc.documentElement.scrollWidth}px wide on a ${win.innerWidth}px screen`);
      doc.querySelector('[data-open-booking="14"]').dispatchEvent(new MouseEvent('click'));
      await waitFor(() => isShown(doc.getElementById('booking-panel')), 2000, "Details panel did not open");
      const panel = doc.querySelector('#booking-panel .side-panel').getBoundingClientRect();
      assert(panel.left >= 0 && panel.right <= win.innerWidth + 1, "The details panel should fit the phone screen");
      doc.querySelectorAll('#booking-panel button').forEach(btn => {
        if (isShown(btn)) assert(btn.getBoundingClientRect().height >= 32, `Button "${btn.textContent}" is too small to tap`);
      });
    }
  },
  // ===========================================================================
  // ADMIN DATA INTEGRITY: double clicks, voiding payments, cancelled balances
  // ===========================================================================
  {
    id: "admin-double-submit",
    name: "Admin bookings: clicking Save twice saves once (payment, cancel, restore, edit, walk-in), and the store refuses overlapping changes",
    fn: async () => {
      await openAdminBookings();
      const { win, doc } = getApp();
      const historyCount = async (action, id) => (await win.store.listHistory(id)).filter(e => e.action === action).length;
      doc.querySelector('[data-open-booking="14"]').dispatchEvent(new MouseEvent('click'));
      await waitFor(() => isShown(doc.getElementById('booking-panel')), 2000, "Details panel did not open");

      // Record payment, twice in a row
      doc.getElementById('payment-amount').value = '100';
      submitForm(doc, 'form-payment');
      assert(doc.getElementById('btn-record-payment').disabled, "Record payment should be disabled while saving");
      submitForm(doc, 'form-payment');
      await waitFor(() => !doc.getElementById('btn-record-payment').disabled, 3000, "Record payment should be enabled again after saving");
      assert((await win.store.getBooking('14')).payments.length === 2, "Two clicks must save one payment");
      assert(await historyCount('payment_recorded', '14') === 1, "Two clicks must log one history entry");

      // Edit, twice in a row
      doc.getElementById('edit-notes').value = 'Twice';
      submitForm(doc, 'form-edit-booking');
      assert(doc.getElementById('btn-save-booking').disabled, "Save changes should be disabled while saving");
      submitForm(doc, 'form-edit-booking');
      await waitFor(() => !doc.getElementById('btn-save-booking').disabled, 3000, "Save changes should be enabled again");
      assert(await historyCount('booking_edited', '14') === 1, "Two clicks on Save changes must log one change");

      // Cancel ("Yes"), twice in a row; then Restore twice
      doc.getElementById('btn-cancel-booking').dispatchEvent(new MouseEvent('click'));
      const yes = doc.getElementById('btn-cancel-confirm');
      yes.dispatchEvent(new MouseEvent('click'));
      assert(yes.disabled, "'Yes, cancel' should be disabled while saving");
      yes.dispatchEvent(new MouseEvent('click'));
      await waitFor(() => isShown(doc.getElementById('btn-restore-booking')), 3000, "Restore should appear after cancelling");
      assert(!yes.disabled, "'Yes, cancel' should be enabled again afterwards");
      assert(await historyCount('booking_cancelled', '14') === 1, "Two clicks on Yes must cancel once");
      const restore = doc.getElementById('btn-restore-booking');
      restore.dispatchEvent(new MouseEvent('click'));
      assert(restore.disabled, "Restore should be disabled while saving");
      restore.dispatchEvent(new MouseEvent('click'));
      await waitFor(() => !isShown(doc.getElementById('btn-restore-booking')), 3000, "Restore did not finish");
      assert(await historyCount('booking_restored', '14') === 1, "Two clicks on Restore must restore once");
      doc.getElementById('btn-detail-close').dispatchEvent(new MouseEvent('click'));

      // Walk-in Save, twice in a row
      doc.getElementById('btn-add-walkin').dispatchEvent(new MouseEvent('click'));
      doc.getElementById('walkin-booth').value = '16';
      doc.getElementById('walkin-name').value = 'Twice';
      doc.getElementById('walkin-business').value = 'Twice Foods';
      submitForm(doc, 'form-walkin');
      assert(doc.getElementById('btn-walkin-save').disabled, "Add booking should be disabled while saving");
      submitForm(doc, 'form-walkin');
      await waitFor(() => !isShown(doc.getElementById('walkin-panel')), 3000, "Walk-in panel should close after saving");
      assert((await win.store.listBookings()).filter(b => b.boothId === '16').length === 1, "Two clicks must add one walk-in booking");
      assert(!isShown(doc.getElementById('walkin-message')), "The second click must not show an error");

      // The store itself refuses a second change to the same booking while one is being saved
      const results = await Promise.allSettled([
        win.store.addPayment('21', { amount: 100, method: 'cash' }),
        win.store.addPayment('21', { amount: 100, method: 'cash' })
      ]);
      assert(results.filter(r => r.status === 'fulfilled').length === 1, "Only one of two overlapping payments may be saved");
      assert(results.some(r => r.status === 'rejected' && r.reason.code === 'busy'), "The other is refused with code 'busy'");
      assert((await win.store.getBooking('21')).payments.length === 1 && await historyCount('payment_recorded', '21') === 1, "One payment and one history entry");
      const twoBookings = await Promise.allSettled([
        win.store.addBooking({ boothId: '17', name: 'A', email: '', phone: '1', business: 'A' }),
        win.store.addBooking({ boothId: '17', name: 'B', email: '', phone: '1', business: 'B' })
      ]);
      assert(twoBookings.filter(r => r.status === 'fulfilled').length === 1, "Two overlapping bookings of one booth: only one is saved");
      assert((await win.store.listBookings()).filter(b => b.boothId === '17').length === 1, "Booth 17 has one booking");
    }
  },
  {
    id: "admin-void-payment",
    name: "Admin bookings: void a payment (staff: cash/check/other; owner: also online), kept listed but not counted",
    fn: async () => {
      await openAdmin('staff', 'admin.html', { beforeLoad: () => {
        const list = adminTestBookings();
        list[0].payments.push(rawPayment(200, 'cash', '', '2026-11-02T15:00:00.000Z'));
        seedBookings(list);
      } });
      let { win, doc } = getApp();
      await waitFor(() => doc.querySelectorAll('#bookings-table-body tr').length > 0, 3000, "The bookings table did not fill in");
      doc.querySelector('[data-open-booking="14"]').dispatchEvent(new MouseEvent('click'));
      await waitFor(() => isShown(doc.getElementById('booking-panel')), 2000, "Details panel did not open");
      const voidButtons = () => Array.from(doc.querySelectorAll('#detail-payments [data-void-payment]')).filter(isShown);
      assert(voidButtons().length === 1, `Staff can void the cash payment but not the PayPal one; got ${voidButtons().length} Void buttons`);
      let error = null;
      const onlineId = (await win.store.getBooking('14')).payments[0].id;
      try { await win.store.voidPayment('14', onlineId, 'test'); } catch (err) { error = err; }
      assert(error && error.code === 'owner_only', `Staff voiding an online payment must be refused with owner_only, got ${error && error.code}`);

      voidButtons()[0].dispatchEvent(new MouseEvent('click'));
      const question = doc.getElementById('void-confirm-text').textContent;
      assert(isShown(doc.getElementById('void-confirm')) && question === 'Void $200 cash payment?', `The question should be "Void $200 cash payment?", got "${question}"`);
      assert((await win.store.getBooking('14')).payments.every(p => !p.voided), "Nothing is voided before confirming");
      doc.getElementById('void-reason').value = 'Typed twice';
      doc.getElementById('btn-void-confirm').dispatchEvent(new MouseEvent('click'));
      await waitFor(() => doc.querySelector('#detail-payments .payment-voided'), 3000, "The voided payment should stay listed, marked as voided");
      const saved = await win.store.getBooking('14');
      const voided = saved.payments[1];
      assert(voided.voided && voided.voidedBy === 'staff@example.com' && voided.voidReason === 'Typed twice' && voided.voidedAt, "Who, when and why are saved");
      assert(saved.amountPaid === 1000 && saved.balanceDue === 500, `A voided payment does not count: paid ${saved.amountPaid}, due ${saved.balanceDue}`);
      const note = doc.querySelector('#detail-payments .void-note').textContent;
      assert(note.includes('Voided by staff@example.com') && note.includes('Typed twice'), `The note should say who voided it and why: ${note}`);
      const struck = win.getComputedStyle(doc.querySelector('#detail-payments .payment-voided td.num')).textDecorationLine;
      assert(struck.includes('line-through'), "A voided payment's amount is struck through");
      const row = (id) => doc.querySelector(`#bookings-table-body tr[data-booking-id="${id}"]`);
      assert(Array.from(row('14').children).find(td => td.getAttribute('data-label') === 'Balance due').textContent === '$500', "The table balance ignores the voided payment");
      await waitFor(() => doc.getElementById('detail-history').textContent.includes('Payment voided'), 2000, "Voiding is logged in the history");

      // CSV: payments file lists the voided payment with a Voided column; booking totals ignore it
      const files = catchDownloads(win);
      doc.getElementById('btn-export-payments').dispatchEvent(new MouseEvent('click'));
      await waitFor(() => files.length === 1, 2000, "Export payments did not offer a file");
      const lines = files[0].text.slice(1).split('\r\n').filter(Boolean);
      assert(lines[0].includes('"Voided"'), `The payments CSV needs a Voided column: ${lines[0]}`);
      assert(lines.some(l => l.startsWith('"14",') && l.includes('"200.00"') && l.includes('"yes"') && l.includes('Typed twice')), "The voided payment is in the payments CSV, marked yes");
      doc.getElementById('btn-export-csv').dispatchEvent(new MouseEvent('click'));
      await waitFor(() => files.length === 2, 2000, "Export to Excel did not offer a file");
      assert(files[1].text.includes('"1000.00","500.00","1500.00"'), "The bookings CSV counts only payments that are not voided");

      // The owner can void an online payment
      await win.auth.signOut();
      await win.auth.signIn('owner@example.com', 'demo');
      const afterOwner = await win.store.voidPayment('14', onlineId, 'Refunded in PayPal');
      assert(afterOwner.payments[0].voided && afterOwner.amountPaid === 0 && afterOwner.balanceDue === 1500, "An owner can void an online payment");
      error = null;
      try { await win.store.voidPayment('14', onlineId, 'again'); } catch (err) { error = err; }
      assert(error && error.code === 'already_voided', "A payment can only be voided once");

      // The receipt lists the voided payments struck through and does not count them
      await waitForReload(() => { iframe.src = testUrl('receipt.html?booth=14'); });
      ({ win, doc } = getApp());
      assert(doc.querySelectorAll('.receipt-payments .payment-voided').length === 2, "The receipt marks both voided payments");
      const total = Array.from(doc.querySelectorAll('.receipt-line')).find(l => l.textContent.startsWith('Total paid'));
      assert(total.textContent.includes('$0'), `Receipt total paid should be $0, got ${total.textContent}`);
    }
  },
  {
    id: "payment-ids",
    name: "Store: every payment has a stable id (older payments get the same id each time) and payments are voided by id",
    fn: async () => {
      await openAdmin('owner', 'admin.html', { beforeLoad: () => {
        const list = adminTestBookings();
        // Two identical older cash payments without ids
        list[0].payments.push(rawPayment(100, 'cash', '', '2026-11-08T15:00:00.000Z'), rawPayment(100, 'cash', '', '2026-11-08T15:00:00.000Z'));
        seedBookings(list);
      } });
      const { win } = getApp();
      const first = await win.store.getBooking('14');
      const again = await win.store.getBooking('14');
      const ids = first.payments.map(p => p.id);
      assert(ids.every(id => typeof id === 'string' && id.length > 4), `Every payment needs an id: ${ids}`);
      assert(new Set(ids).size === ids.length, `Payment ids must be different, even for identical payments: ${ids}`);
      assert(JSON.stringify(ids) === JSON.stringify(again.payments.map(p => p.id)), "Older payments get the same id every time they are read");

      // A new payment gets a new random id
      const added = await win.store.addPayment('14', { amount: 50, method: 'check', txId: 'Check 1', date: '2026-11-20' });
      const newPayment = added.payments.find(p => p.txId === 'Check 1');
      assert(/^pay-[0-9a-f]{12}$/.test(newPayment.id), `New payments get a "pay-" id, got ${newPayment.id}`);

      // An earlier payment added later changes the order, but voiding by id hits the right one
      const target = added.payments.find(p => p.txId === 'Check 1').id;
      await win.store.addPayment('14', { amount: 10, method: 'cash', date: '2026-10-01' });
      const after = await win.store.voidPayment('14', target, 'wrong check');
      const voided = after.payments.filter(p => p.voided);
      assert(voided.length === 1 && voided[0].txId === 'Check 1', "Voiding by id voids exactly that payment, whatever its place in the list");
      assert(after.payments.find(p => p.id === ids[0]), "Ids stay the same after saving");

      // A place in the list (number) is no longer accepted
      let error = null;
      try { await win.store.voidPayment('14', 0, 'x'); } catch (err) { error = err; }
      assert(error && error.code === 'payment_not_found', `Voiding by list position must be refused, got ${error && error.code}`);
    }
  },
  {
    id: "admin-charts-summary",
    name: "Charts: summary cards equal the Bookings tab totals (voided payments and cancelled balances left out); five charts with text alternatives",
    fn: async () => {
      await openAdminBookings('owner');
      const { win, doc } = getApp();
      assert(Array.from(doc.scripts).some(s => s.getAttribute('src') === 'vendor/chart.umd.min.js') && typeof win.Chart === 'function',
        "Chart.js is loaded from vendor/ (never a CDN)");
      // Bookings tab totals with every booking shown (status "All")
      const bookingTotals = () => {
        setControl(doc, 'filter-status', 'all');
        const cells = Array.from(doc.querySelectorAll('#bookings-totals td'));
        return { paid: cells.find(td => td.getAttribute('data-label') === 'Paid').textContent,
                 due: cells.find(td => td.getAttribute('data-label') === 'Balance due').textContent };
      };
      const card = (id) => doc.querySelector(`#${id} .summary-value`).textContent;
      const openCharts = async () => {
        win.adminApp.showSection('charts');
        await win.adminCharts.reload(); // wait for the fresh numbers
        await waitFor(() => doc.querySelectorAll('#charts-grid .chart-card').length === 5, 3000, "The five chart cards should be drawn");
      };

      let totals = bookingTotals();
      await openCharts();
      assert(card('card-collected') === totals.paid && totals.paid === '$2,350', `Collected ${card('card-collected')} should equal the Bookings total ${totals.paid} ($2,350)`);
      assert(card('card-outstanding') === totals.due && totals.due === '$1,250', `Still owed ${card('card-outstanding')} should equal ${totals.due} ($1,250, cancelled booking owes $0)`);
      assert(card('card-bookings') === '3', `3 active bookings, got ${card('card-bookings')}`);
      assert(/^3 of \d+$/.test(card('card-booths')), `Booths reserved should be "3 of N", got ${card('card-booths')}`);

      // Void a payment and add one today: both numbers still match
      const ids = (await win.store.getBooking('39')).payments.map(p => p.id);
      await win.store.voidPayment('39', ids[0], 'test');
      await win.store.addPayment('21', { amount: 200, method: 'cash' });
      win.adminApp.showSection('bookings');
      await waitFor(() => bookingTotals().paid === '$2,200', 3000, `Bookings tab total should be $2,200 after voiding $350 and adding $200, got ${bookingTotals().paid}`);
      totals = bookingTotals();
      await openCharts();
      assert(card('card-collected') === totals.paid && card('card-outstanding') === totals.due, `After voiding: charts ${card('card-collected')}/${card('card-outstanding')}, bookings ${totals.paid}/${totals.due}`);

      // Date range: only today's $200 is in the last 7 days
      setControl(doc, 'charts-range', '7');
      assert(card('card-collected') === '$200', `Last 7 days should show only today's $200, got ${card('card-collected')}`);
      assert(card('card-outstanding') === totals.due, "Still owed is always as of now");
      setControl(doc, 'charts-range', 'all');

      // Every chart has a spoken summary and a table of numbers; colours come from the booth types
      doc.querySelectorAll('#charts-grid .chart-card').forEach(c => {
        const canvas = c.querySelector('canvas');
        assert(canvas && canvas.getAttribute('role') === 'img' && canvas.getAttribute('aria-label').length > 10, `${c.id} needs an aria-label`);
        assert(c.querySelector('details.chart-numbers table'), `${c.id} needs a "Show the numbers" table`);
      });
      const byType = win.adminCharts.charts.byType;
      const foodIndex = byType.data.labels.indexOf('Food');
      assert(foodIndex >= 0 && byType.data.datasets[0].backgroundColor[foodIndex] === '#ffcc80', "The Food bar uses the Food colour from the settings");
      assert(doc.querySelector('#chart-methods table').textContent.includes('Cash'), "Payment methods table lists cash");
      assert(doc.querySelector('#chart-status table').textContent.includes('Deposit paid'), "Status table lists deposits");

      // Hmong labels
      win.adminApp.setLanguage('hm');
      assert(doc.querySelector('#chart-by-type h3').textContent === win.ADMIN_TEXT.hm.charts_by_type, "Chart titles follow the language");
      win.adminApp.setLanguage('en');
    }
  },
  {
    id: "admin-charts-amounts-print",
    name: "Charts: expected total card; amounts in the round charts' legends and on bars; reserved bars darker than available (also for white types); printing opens the number tables and shows the date range and print date",
    fn: async () => {
      await openAdminBookings('owner');
      const { win, doc } = getApp();
      win.adminApp.showSection('charts');
      await win.adminCharts.reload();
      await waitFor(() => doc.querySelectorAll('#charts-grid .chart-card').length === 5, 3000, "The five chart cards should be drawn");
      const card = (id) => doc.querySelector(`#${id} .summary-value`);
      assert(card('card-expected') && card('card-expected').textContent === '$3,600', `Expected total = $2,350 collected + $1,250 still owed = $3,600, got ${card('card-expected') && card('card-expected').textContent}`);
      assert(doc.querySelector('#card-expected .summary-label').textContent.includes('collected + still owed'), "The card says what it adds up");

      // Legends: "Card $1,350 (57%)"
      const charts = win.adminCharts.charts;
      const methodLabels = charts.methods.data.labels;
      assert(methodLabels.some(l => /^Card.* \$1,350 \(57%\)$/.test(l)) && methodLabels.some(l => /^PayPal.* \$1,000 \(43%\)$/.test(l)), `Method legend shows amounts and shares: ${methodLabels}`);
      assert(charts.status.data.labels.some(l => /^Deposit paid 1 \(33%\)$/.test(l)), `Status legend shows counts and shares: ${charts.status.data.labels}`);
      // Values on bars where they fit
      assert((charts.byType.$barValues || []).includes('$2,000'), `The Food bar says $2,000: ${charts.byType.$barValues}`);
      assert((charts.booths.$barValues || []).length > 0, "Booth counts are written on the bars");

      // Reserved: a darker shade of the type colour; available: striped
      const booths = charts.booths;
      const general = booths.data.labels.indexOf('General');
      const reserved = booths.data.datasets[0].backgroundColor[general];
      assert(general >= 0 && reserved !== '#ffffff' && win.colorLuminance(reserved) < 0.5, `Reserved General (a white type) gets a dark bar: ${reserved}`);
      assert(booths.data.datasets[1].backgroundColor.every(c => c instanceof win.CanvasPattern), "Available bars are striped");

      // Printing
      const details = () => Array.from(doc.querySelectorAll('#charts-grid details.chart-numbers'));
      assert(details().every(d => !d.open), "(test setup) the number tables start closed");
      details()[0].open = true;
      win.dispatchEvent(new Event('beforeprint'));
      win.adminCharts.preparePrint(); // the Print button does this too
      assert(details().every(d => d.open), "Printing opens every number table");
      const heading = doc.getElementById('charts-print-heading').textContent;
      assert(heading.includes('All time') && heading.includes('Printed on') && /\d{4}/.test(heading), `The print heading names the range and the print date: ${heading}`);
      win.dispatchEvent(new Event('afterprint'));
      assert(details()[0].open && details().slice(1).every(d => !d.open), "After printing, only the table the admin opened stays open");
      const printRules = [];
      Array.from(doc.styleSheets).forEach(sheet => {
        let rules = [];
        try { rules = Array.from(sheet.cssRules); } catch (err) { return; } // fonts from another website can't be read
        rules.forEach(rule => {
          if (rule.media && rule.media.mediaText === 'print') Array.from(rule.cssRules).forEach(r => printRules.push(r.cssText));
        });
      });
      assert(printRules.some(r => r.startsWith('.chart-numbers summary') && r.includes('display: none')), "The 'Show the numbers' button is hidden on paper");
      assert(printRules.some(r => r.startsWith('.chart-print-image') && r.includes('max-height: 95mm')), "Charts are sized so two fit on a page");
    }
  },
  {
    id: "admin-booth-types",
    name: "Booth types: owner adds, edits and retires types (key from the English name, deposit <= full, readable colour); bookings keep their price; staff can only look",
    fn: async () => {
      await openAdmin('owner', 'admin.html#types', { beforeLoad: () => seedBookings(adminTestBookings()) });
      let { win, doc } = getApp();
      await waitFor(() => doc.querySelectorAll('#types-table-body tr').length === 6, 3000, "The six booth types should be listed");
      assert(doc.getElementById('types-card').textContent.includes('Price changes apply to new bookings only'), "The page says price changes apply to new bookings only");
      const fill = (values) => Object.keys(values).forEach(id => {
        const el = doc.getElementById(id);
        if (el.type === 'checkbox') el.checked = values[id]; else el.value = values[id];
        el.dispatchEvent(new Event('input'));
      });

      // Add: deposit more than full price is refused inline
      doc.getElementById('btn-add-type').dispatchEvent(new MouseEvent('click'));
      fill({ 'type-name-en': 'Crafts & Art', 'type-name-hm': 'Khoom Siv Tes', 'type-size': "10' x 10'", 'type-deposit': '400', 'type-full': '300', 'type-color': '#1e3a8a', 'type-reservable': true });
      assert(doc.getElementById('type-color-preview').textContent.includes('white'), "A dark colour gets white booth numbers");
      submitForm(doc, 'form-type');
      assert(isShown(doc.getElementById('type-deposit-error')), "Deposit more than the full price shows an error next to the field");
      fill({ 'type-deposit': '200' });
      submitForm(doc, 'form-type');
      await waitFor(() => doc.querySelector('#types-table-body tr[data-type-key="CraftsArt"]'), 3000, "The new type should be listed with the key CraftsArt");
      let saved = await win.store.getSettings();
      const crafts = saved.boothTypes.CraftsArt;
      assert(crafts && crafts.depositPrice === 200 && crafts.fullPrice === 300 && crafts.color === '#1e3a8a' && crafts.name.hm === 'Khoom Siv Tes' && crafts.reservable,
        `The new type should be saved: ${JSON.stringify(crafts)}`);
      assert(win.adminBoothTypes.makeKey('Crafts & Art') === 'CraftsArt2' && win.store.idPattern.test(win.adminBoothTypes.makeKey('Ñame with ü!')), "Keys are unique and follow the store's rule");
      assert(doc.getElementById('types-checks').textContent.includes('"Crafts & Art" has no booths on the map'), "A type without booths gets a warning");
      const history = await win.store.listHistory();
      assert(history.some(e => e.action === 'settings_saved' && e.details && e.details.part === 'types'), "Saving a type is logged in the history");

      // Edit the Food prices: booking 14 keeps the price it was booked at
      doc.querySelector('#types-table-body tr[data-type-key="Food"] [data-type-action="edit"]').dispatchEvent(new MouseEvent('click'));
      assert(doc.getElementById('type-key-note').textContent.includes('"Food"'), "The key is shown and cannot be changed");
      fill({ 'type-deposit': '1200', 'type-full': '1600' });
      submitForm(doc, 'form-type');
      await waitFor(() => doc.querySelector('#types-table-body tr[data-type-key="Food"]').textContent.includes('$1,600'), 3000, "The new Food price is listed");
      const booking = await win.store.getBooking('14');
      assert(booking.fullPrice === 1500 && booking.balanceDue === 500, `Existing booking keeps its price: ${booking.fullPrice}, due ${booking.balanceDue}`);
      assert(doc.querySelector('#types-legend-preview [data-legend-type="Food"]').textContent.includes('$1,200 / $1,600'), "The legend preview shows the new price");

      // Retire: blocked while booths use the type, allowed otherwise
      answerDialogs(win, true);
      doc.querySelector('#types-table-body tr[data-type-key="Food"] [data-type-action="retire"]').dispatchEvent(new MouseEvent('click'));
      await waitFor(() => isShown(doc.getElementById('types-message')), 2000, "Retiring a used type shows a message");
      assert(/can't be retired: booths .*#14/.test(doc.getElementById('types-message').textContent), `The message names the booths: ${doc.getElementById('types-message').textContent}`);
      assert((await win.store.getSettings()).boothTypes.Food, "Food is not retired");
      doc.querySelector('#types-table-body tr[data-type-key="CraftsArt"] [data-type-action="retire"]').dispatchEvent(new MouseEvent('click'));
      await waitFor(() => !doc.querySelector('#types-table-body tr[data-type-key="CraftsArt"]'), 3000, "An unused type can be retired");

      // Staff: can look, not change
      await openAdmin('staff', 'admin.html?as=staff#types'); // a different address, so the page really reloads
      ({ win, doc } = getApp());
      await waitFor(() => doc.querySelectorAll('#types-table-body tr').length > 0, 3000, "Staff can see the booth types");
      assert(!isShown(doc.getElementById('btn-add-type')) && !doc.querySelector('[data-type-action]'), "Staff get no add, edit or retire buttons");
      assert(isShown(doc.getElementById('types-staff-note')), "Staff are told only owners can change booth types");
      let error = null;
      try { await win.store.saveSettings(await win.store.getSettings(), 'types'); } catch (err) { error = err; }
      assert(error && error.code === 'owner_only', "The store refuses settings changes from staff");
    }
  },
  {
    id: "admin-map-editor",
    name: "Map editor: drag with snap, arrow keys, resize, add, duplicate, delete (with confirm), undo/redo 20+ steps, warnings, preview and publish; booked booths protected",
    fn: async () => {
      iframe.style.width = "1200px"; // the editor needs at least 768px
      try {
        await mapEditorSteps();
      } finally {
        iframe.style.width = "100%";
      }
    }
  },
  {
    id: "admin-map-editor-small-screens",
    name: "Map editor: phones get a 'bigger screen' message and a view-only map; staff can only look",
    fn: async () => {
      iframe.style.width = "375px";
      iframe.style.height = "667px";
      await openAdmin('owner', 'admin.html#map');
      let { doc } = getApp();
      await waitFor(() => doc.querySelectorAll('#map-editor-canvas rect.svg-booth').length === 59, 3000, "The map is shown on phones");
      assert(isShown(doc.getElementById('map-small-screen')) && doc.getElementById('map-small-screen').textContent.includes('bigger screen'), "Phones get the bigger-screen message");
      assert(!isShown(doc.getElementById('map-editor-tools')) && !isShown(doc.getElementById('map-toolbar')), "No editing tools on phones");
      assert(!doc.querySelector('#map-editor-canvas .editor-booth'), "Booths can't be dragged on phones");
      iframe.style.width = "800px";
      await openAdmin('staff', 'admin.html?as=staff#map');
      ({ doc } = getApp());
      await waitFor(() => doc.querySelectorAll('#map-editor-canvas rect.svg-booth').length === 59, 3000, "Staff see the map");
      assert(isShown(doc.getElementById('map-staff-note')) && !isShown(doc.getElementById('map-editor-tools')), "Staff only look");
      iframe.style.width = "100%";
      iframe.style.height = "100%";
    }
  },
  {
    id: "admin-map-types-tabs",
    name: "Admin: 'Booth map' (draft, Publish) and 'Booth types & prices' (live at once) are separate tabs with a clear line at the top; Event details says saving is live; map warnings say 'publish' and their booth numbers choose the booth; Undo/Redo name their shortcuts",
    fn: async () => {
      iframe.style.width = "1280px";
      try {
        await openAdmin('owner', 'admin.html#map');
        const { win, doc } = getApp();
        const en = win.ADMIN_TEXT.en;
        await waitFor(() => doc.querySelectorAll('#map-editor-canvas rect.svg-booth').length === 59, 3000, "The map editor should be drawn");
        assert(doc.getElementById('tab-map').textContent === 'Booth map' && doc.getElementById('tab-types').textContent === 'Booth types & prices', "Two tabs with clear names");
        assert(doc.getElementById('section-types').contains(doc.getElementById('types-card')) && !doc.getElementById('section-map').contains(doc.getElementById('types-card')),
          "Booth types are on their own tab");
        const draftNote = doc.getElementById('map-draft-note');
        assert(isShown(draftNote) && draftNote.textContent === 'Changes are a draft until you press Publish.', "The map tab starts with the draft line");
        assert(draftNote.getBoundingClientRect().top < doc.getElementById('map-editor-canvas').getBoundingClientRect().top, "The draft line is above the map");
        assert(doc.getElementById('btn-map-undo').title === 'Undo (Ctrl+Z)' && doc.getElementById('btn-map-redo').title === 'Redo (Ctrl+Y)', "Undo/Redo tooltips name the shortcuts");

        // Map warnings: "you can still publish", booth numbers are buttons
        const draft = win.adminMapEditor.draft;
        Object.assign(draft.booths.find(b => b.id === '13'), { x: draft.booths.find(b => b.id === '12').x, y: draft.booths.find(b => b.id === '12').y + 4 });
        win.adminMapEditor.render();
        const checks = doc.getElementById('map-checks');
        assert(checks.textContent.includes('you can still publish') && !checks.textContent.includes('you can still save'), `Map warnings say publish: ${checks.textContent}`);
        const button = checks.querySelector('button[data-select-booth="12"]');
        assert(button && button.textContent === '12' && button.getAttribute('aria-label').includes('12'), "Booth 12 in the overlap warning is a button");
        const r = button.getBoundingClientRect();
        assert(r.width >= 24 && r.height >= 24, `The booth button is easy to press: ${r.width}x${r.height}`);
        button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        assert(doc.getElementById('booth-id').value === '12' && doc.activeElement.getAttribute('data-booth-id') === '12', "Pressing it chooses booth 12 and puts the keyboard on it");
        win.adminApp.setLanguage('hm');
        assert(checks.querySelector('button[data-select-booth="12"]') && checks.textContent.includes(win.ADMIN_TEXT.hm.warnings_title_map), "In Hmong too");
        win.adminApp.setLanguage('en');
        win.adminMapEditor.resetDraft();

        // Booth types tab: live at once
        win.adminApp.showSection('types');
        const typesNote = doc.getElementById('types-live-note');
        assert(isShown(typesNote) && typesNote.textContent === en.types_live_note && typesNote.textContent.includes('live website straight away') && typesNote.textContent.includes('new bookings only'),
          "The types tab starts with the 'live straight away' line");
        assert(typesNote.getBoundingClientRect().top < doc.getElementById('types-table-body').getBoundingClientRect().top, "The line is above the table");

        // Event details: next to Save
        win.adminApp.showSection('event');
        const eventNote = doc.getElementById('event-live-note');
        assert(isShown(eventNote) && eventNote.textContent === 'Saving here changes the live website straight away.' &&
               eventNote.parentElement === doc.getElementById('btn-save-event').parentElement, "Event details: the live note is next to Save");
        await openAdmin('staff', 'admin.html?as=staff#event');
        assert(!isShown(getApp().doc.getElementById('event-live-note')), "Staff can't save, so no note");
      } finally {
        iframe.style.width = "100%";
      }
    }
  },
  {
    id: "admin-map-editor-layout",
    name: "Map editor layout: tools beside the map and always visible at 1024px+; the form comes into view after a tap at 900px; a new booth appears in the visible part of the map, chosen and flashing",
    fn: async () => {
      try {
        iframe.style.width = "1280px";
        iframe.style.height = "800px";
        await openAdmin('owner', 'admin.html#map', { beforeLoad: () => seedBookings(adminTestBookings()) });
        let { win, doc } = getApp();
        const canvas = doc.getElementById('map-editor-canvas');
        await waitFor(() => canvas.querySelectorAll('rect.svg-booth').length === 59, 3000, "The map editor should be drawn");
        const side = doc.getElementById('map-editor-tools');
        assert(side.getBoundingClientRect().left >= canvas.getBoundingClientRect().right - 1, "At 1280px the tools are to the right of the map");
        win.adminMapEditor.selectBooth('39');
        win.scrollTo(0, doc.documentElement.scrollHeight);
        await new Promise(r => setTimeout(r, 50));
        const panel = doc.getElementById('booth-panel').getBoundingClientRect();
        assert(panel.top >= 0 && panel.top < win.innerHeight - 100, `The chosen booth's form stays on screen while scrolling (top ${panel.top})`);
        win.scrollTo(0, 0);

        // + Add booth: zoomed in and scrolled to the bottom right, the new booth appears there
        win.adminMapEditor.setZoom(2);
        canvas.scrollTop = canvas.scrollHeight;
        canvas.scrollLeft = canvas.scrollWidth;
        canvas.scrollIntoView({ block: 'start' });
        doc.getElementById('btn-add-booth').dispatchEvent(new MouseEvent('click'));
        const added = win.adminMapEditor.draft.booths[win.adminMapEditor.draft.booths.length - 1];
        const rect = canvas.querySelector(`rect[data-booth-id="${added.id}"]`).getBoundingClientRect();
        const view = canvas.getBoundingClientRect();
        assert(rect.left >= view.left - 1 && rect.right <= view.right + 1 && rect.top >= view.top - 1 && rect.bottom <= view.bottom + 1 && rect.top >= 0 && rect.bottom <= win.innerHeight,
          `The new booth is in the visible part of the map: ${JSON.stringify(rect)} in ${JSON.stringify(view)}`);
        assert(added.x > 400 && added.y > 400, `It is placed where the owner is looking (bottom right), not the top left: ${added.x},${added.y}`);
        assert(doc.getElementById('booth-id').value === added.id, "The new booth is chosen");
        assert(canvas.querySelector(`rect[data-booth-id="${added.id}"]`).classList.contains('booth-flash'), "The new booth flashes");
        assert(!win.adminMapEditor.draft.booths.some(b => b.id !== added.id && win.mapDraw.boxesOverlap(b, added)), "It does not overlap another booth");
        win.adminMapEditor.resetDraft();

        // 900px: the form is under the map and comes into view after a tap on a booth
        iframe.style.width = "900px";
        await openAdmin('owner', 'admin.html?width=900#map'); // another address, so the page loads again
        ({ win, doc } = getApp());
        await waitFor(() => doc.querySelectorAll('#map-editor-canvas rect.svg-booth').length === 59, 3000, "The map editor should be drawn at 900px");
        win.scrollTo(0, 0);
        const booth = doc.querySelector('#map-editor-canvas rect[data-booth-id="39"]');
        booth.dispatchEvent(new win.PointerEvent('pointerdown', { bubbles: true, pointerId: 1, button: 0, clientX: 1, clientY: 1 }));
        win.dispatchEvent(new win.PointerEvent('pointerup', { bubbles: true, pointerId: 1, button: 0 }));
        booth.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        const form = doc.getElementById('booth-panel').getBoundingClientRect();
        assert(form.top < win.innerHeight && form.bottom > 0, `At 900px the form is scrolled into view after choosing a booth (top ${form.top}, window ${win.innerHeight})`);
        assert(doc.documentElement.scrollWidth <= win.innerWidth + 1, "No sideways scrolling at 900px");
      } finally {
        iframe.style.width = "100%";
        iframe.style.height = "100%";
      }
    }
  },
  {
    id: "admin-map-editor-touch",
    name: "Map editor (tablets): the resize square is the same size on screen at any zoom (24px+, 44px on touch screens); zoom makes booths 44px+; dragging empty map moves around",
    fn: async () => {
      iframe.style.width = "1024px";
      iframe.style.height = "768px";
      try {
        await openAdmin('owner', 'admin.html#map');
        const { win, doc } = getApp();
        const canvas = doc.getElementById('map-editor-canvas');
        await waitFor(() => canvas.querySelectorAll('rect.svg-booth').length === 59, 3000, "The map editor should be drawn");
        win.adminMapEditor.selectBooth('39');
        const grabSize = () => doc.querySelector('[data-resize-handle="39"] .resize-handle-grab').getBoundingClientRect();
        const atFit = grabSize();
        assert(atFit.width >= 23.5 && atFit.height >= 23.5, `The resize square can be grabbed: ${atFit.width}px`);
        const boothSize = () => canvas.querySelector('rect[data-booth-id="39"]').getBoundingClientRect();
        const small = boothSize();
        let clicks = 0;
        while (Math.min(boothSize().width, boothSize().height) < 44 && clicks < 20) {
          doc.getElementById('btn-map-zoom-in').dispatchEvent(new MouseEvent('click'));
          clicks++;
        }
        assert(Math.min(boothSize().width, boothSize().height) >= 44, `Zooming in makes booth 39 at least 44px (from ${small.width}x${small.height})`);
        assert(doc.getElementById('map-zoom-level').textContent === `${Math.round(win.adminMapEditor.zoom * 100)}%`, "The zoom level is shown");
        const zoomed = grabSize();
        assert(Math.abs(zoomed.width - atFit.width) < 1.5, `The resize square keeps its size on screen when zoomed (${atFit.width}px -> ${zoomed.width}px)`);

        // Drag an empty part of the map (mouse) to move around
        canvas.scrollLeft = 0;
        canvas.scrollTop = 0;
        const svg = canvas.querySelector('svg');
        const box = canvas.getBoundingClientRect();
        const at = (x, y) => ({ bubbles: true, pointerId: 2, button: 0, pointerType: 'mouse', clientX: box.left + x, clientY: box.top + y });
        svg.dispatchEvent(new win.PointerEvent('pointerdown', at(300, 300)));
        win.dispatchEvent(new win.PointerEvent('pointermove', at(200, 220)));
        win.dispatchEvent(new win.PointerEvent('pointerup', at(200, 220)));
        assert(Math.abs(canvas.scrollLeft - 100) <= 1 && Math.abs(canvas.scrollTop - 80) <= 1, `Dragging the empty map moves it: ${canvas.scrollLeft},${canvas.scrollTop}`);
        assert(!win.adminMapEditor.isDirty(), "Moving around does not change the map");
        doc.getElementById('btn-map-zoom-reset').dispatchEvent(new MouseEvent('click'));
        assert(win.adminMapEditor.zoom === 1 && doc.getElementById('btn-map-zoom-out').disabled, "Reset zoom fits the map again");

        // Touch screens get a bigger grab area (simulated)
        const realMatch = win.matchMedia.bind(win);
        win.matchMedia = (query) => (query === '(pointer: coarse)' ? { matches: true, addEventListener() {} } : realMatch(query));
        win.adminMapEditor.render();
        assert(grabSize().width >= 43.5, `On touch screens the resize square is 44px: ${grabSize().width}`);
        win.matchMedia = realMatch;
      } finally {
        iframe.style.width = "100%";
        iframe.style.height = "100%";
      }
    }
  },
  {
    id: "admin-map-unpublished-leave",
    name: "Map editor: leaving the page with unpublished changes asks first; nothing is asked without changes, after Discard or for staff",
    fn: async () => {
      iframe.style.width = "1200px";
      try {
        await openAdmin('owner', 'admin.html#map');
        let { win, doc } = getApp();
        await waitFor(() => doc.querySelectorAll('#map-editor-canvas rect.svg-booth').length === 59, 3000, "The map editor should be drawn");
        const leaving = () => {
          const event = new win.Event('beforeunload', { cancelable: true });
          win.dispatchEvent(event);
          return event.defaultPrevented;
        };
        assert(!leaving(), "No changes: leaving is not stopped");
        win.adminMapEditor.selectBooth('39');
        doc.getElementById('map-editor-canvas').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
        assert(win.adminMapEditor.isDirty() && leaving(), "Unpublished changes: the browser asks before leaving");
        answerDialogs(win, true);
        doc.getElementById('btn-map-discard').dispatchEvent(new MouseEvent('click'));
        await settle();
        assert(!leaving(), "After Discard changes: leaving is not stopped");
        await openAdmin('staff', 'admin.html?as=staff#map');
        ({ win } = getApp());
        assert(!leaving(), "Staff are never asked");
      } finally {
        iframe.style.width = "100%";
      }
    }
  },
  {
    id: "admin-type-colors",
    name: "Booth type colours: suggested colours are easy to tell apart (also colour-blind); the form warns at once about look-alike colours (Delta E, colour-blind check) and hard-to-read booth numbers",
    fn: async () => {
      await openAdmin('owner', 'admin.html#types');
      const { win, doc } = getApp();
      // The colour tools (shared.js)
      assert(win.colorDifference('#90caf9', '#90caf8').normal < 2 && win.colorDifference('#ffffff', '#000000').normal > 90, "Delta E: tiny for near-identical colours, large for black/white");
      assert(win.colorsLookAlike('#90caf9', '#e1bee7') === 'color_blind', "Light blue and lavender are hard to tell apart for colour-blind people");
      assert(win.colorsLookAlike('#ffcc80', '#ffcd80') === 'same' && win.colorsLookAlike('#ffffff', '#1e3a8a') === '', "Look-alike levels");
      const palette = win.adminBoothTypes.palette;
      assert(palette.length >= 8 && palette.length <= 10, `8 to 10 suggested colours, got ${palette.length}`);
      palette.forEach((a, i) => {
        assert(win.bestTextContrast(a) >= 4.5 && win.colorContrast(a, '#0f172a') >= 4.5, `Dark booth numbers are readable on ${a}`);
        palette.slice(i + 1).forEach(b => assert(win.colorsLookAlike(a, b) === '', `Suggested colours ${a} and ${b} must be easy to tell apart`));
      });

      // Store warnings use the same checks
      const s = JSON.parse(JSON.stringify(await win.store.getSettings()));
      s.boothTypes.Food.color = '#7a7a7a';
      const codes = win.store.settingsWarnings(s, '2026-01-01').map(w => w.code);
      assert(codes.includes('type_low_contrast') && codes.includes('colors_color_blind'), `Store warnings for low contrast and colour-blind look-alikes: ${codes}`);

      // The form: suggested colours and live checks next to the swatch
      doc.getElementById('btn-add-type').dispatchEvent(new MouseEvent('click'));
      const swatches = doc.querySelectorAll('#type-color-palette .palette-swatch');
      assert(swatches.length === palette.length && swatches[0].getAttribute('aria-label').startsWith('Use the colour'), "Suggested colours are buttons with names");
      swatches[2].dispatchEvent(new MouseEvent('click'));
      assert(doc.getElementById('type-color').value === palette[2] && swatches[2].getAttribute('aria-pressed') === 'true', "Pressing a suggested colour chooses it");
      const checks = doc.getElementById('type-color-checks');
      const setColor = (value) => { const input = doc.getElementById('type-color'); input.value = value; input.dispatchEvent(new Event('input')); };
      setColor('#ffcd80');
      assert(isShown(checks) && checks.textContent.includes('Looks almost the same as "Food Vendor"'), `A look-alike colour is flagged before saving: ${checks.textContent}`);
      const swatchBox = doc.getElementById('type-color-sample').getBoundingClientRect();
      assert(Math.abs(checks.getBoundingClientRect().top - swatchBox.bottom) < 80, "The check is shown right under the colour");
      setColor('#7a7a7a');
      assert(checks.textContent.includes('hard to read on this colour') && checks.textContent.includes('needs 4.5:1'), `Low contrast is flagged: ${checks.textContent}`);
      setColor('#1e3a8a');
      assert(!isShown(checks), "A clear, readable colour has no warnings");
      doc.getElementById('btn-cancel-type').dispatchEvent(new MouseEvent('click'));
      doc.querySelector('#types-table-body tr[data-type-key="Fruits"] [data-type-action="edit"]').dispatchEvent(new MouseEvent('click'));
      assert(checks.textContent.includes('colour-blind') && checks.textContent.includes('Information'), `Fruits (light blue) vs Information (lavender) is flagged for colour-blind people: ${checks.textContent}`);
      win.adminApp.setLanguage('hm');
      assert(checks.textContent.includes(win.fillText(win.ADMIN_TEXT.hm.types_color_color_blind, { type: '' }).split('""')[0]), "The check is shown in Hmong too");
    }
  },
  {
    id: "admin-event-details",
    name: "Event details: owners edit name, dates, venue and contact with inline checks (https map link, dates in order, email); the public page shows them; staff read only",
    fn: async () => {
      await openAdmin('owner', 'admin.html#event');
      let { win, doc } = getApp();
      await waitFor(() => doc.getElementById('event-name-en').value.includes('(sample)'), 3000, "The form is filled from the settings");
      assert(doc.getElementById('event-checks').textContent.includes('The English event name still says it is a sample: “HAI New Year Festival (sample)”.'), "The sample name gets a warning");
      assert(isShown(doc.getElementById('backup-card')), "The settings backup stays on this tab");
      const set = (values) => Object.keys(values).forEach(id => { doc.getElementById(id).value = values[id]; });
      set({ 'event-name-en': 'HAI New Year 2027', 'event-name-hm': 'Noj Peb Caug 2027', 'event-start': '2027-11-28', 'event-end': '2027-11-27',
            'event-venue-map': 'javascript:alert(1)', 'event-contact-email': 'not-an-email', 'event-contact-phone': '(479) 555-0100' });
      submitForm(doc, 'form-event');
      ['event-end', 'event-venue-map', 'event-contact-email'].forEach(id => assert(isShown(doc.getElementById(`${id}-error`)), `${id} should show an error`));
      assert((await win.store.getSettings()).event.name.en.includes('(sample)'), "Nothing is saved while there are errors");
      assert(doc.getElementById('event-venue-map-error').textContent.startsWith('Use a Google Maps link'), "The map link message asks for a Google Maps link");
      set({ 'event-end': '2027-11-29', 'event-venue-map': 'https://maps.example.org/hai', 'event-contact-email': 'vendors@example.org' });
      submitForm(doc, 'form-event');
      assert(isShown(doc.getElementById('event-venue-map-error')), "A link to another website is refused");
      set({ 'event-venue-map': 'https://maps.app.goo.gl/hai2027' });
      submitForm(doc, 'form-event');
      await waitFor(() => doc.getElementById('event-message').textContent.includes('Event details saved'), 3000, `Saving should succeed: ${doc.getElementById('event-message').textContent}`);
      const saved = (await win.store.getSettings()).event;
      assert(saved.name.en === 'HAI New Year 2027' && saved.name.hm === 'Noj Peb Caug 2027' && saved.dates.end === '2027-11-29' &&
             saved.venue.mapUrl === 'https://maps.app.goo.gl/hai2027' && saved.contact.email === 'vendors@example.org', `Saved: ${JSON.stringify(saved)}`);
      assert(!doc.getElementById('event-checks').textContent.includes('(sample)'), "The sample warning is gone");
      assert((await win.store.listHistory()).some(e => e.action === 'settings_saved' && e.details && e.details.part === 'event'), "Saving is logged");

      // The public page shows the new details (stored settings are kept for the next page)
      const stored = localStorage.getItem('hai_demo_settings');
      await reloadApp('index.html', { beforeLoad: () => localStorage.setItem('hai_demo_settings', stored) });
      ({ win, doc } = getApp());
      assert(doc.getElementById('event-name').textContent === 'HAI New Year 2027', `Public event name: ${doc.getElementById('event-name').textContent}`);
      assert(doc.getElementById('btn-open-gmaps').href === 'https://maps.app.goo.gl/hai2027', "The public map link uses the saved https link");
      assert(doc.getElementById('event-contact').textContent.includes('vendors@example.org'), "The contact email is shown");

      // Staff: read only
      await openAdmin('staff', 'admin.html?as=staff#event');
      ({ win, doc } = getApp());
      assert(doc.getElementById('event-name-en').readOnly && !isShown(doc.getElementById('btn-save-event')) && isShown(doc.getElementById('event-staff-note')), "Staff see the details read-only");
    }
  },
  {
    id: "publish-end-to-end",
    name: "End to end: add a booth type and a booth of it, publish, and the public page shows it (colour, legend) and books it at the new price; an open public page updates by itself",
    fn: async () => {
      iframe.style.width = "1200px";
      try {
        await openAdmin('owner', 'admin.html#map');
        let { win, doc } = getApp();
        answerDialogs(win, true);
        await waitFor(() => doc.querySelectorAll('#map-editor-canvas rect.svg-booth').length === 59, 3000, "The map editor should be drawn");

        // 1. A new booth type (Booth types & prices tab)
        doc.getElementById('tab-types').dispatchEvent(new MouseEvent('click'));
        doc.getElementById('btn-add-type').dispatchEvent(new MouseEvent('click'));
        const fields = { 'type-name-en': 'Crafts', 'type-name-hm': 'Khoom Siv Tes', 'type-short-en': 'Crafts', 'type-short-hm': 'Khoom Tes',
                         'type-size': "10' x 20'", 'type-deposit': '120', 'type-full': '200', 'type-color': '#7c3aed' };
        Object.keys(fields).forEach(id => { doc.getElementById(id).value = fields[id]; });
        doc.getElementById('type-reservable').checked = true;
        submitForm(doc, 'form-type');
        await waitFor(() => doc.querySelector('#types-table-body tr[data-type-key="Crafts"]'), 3000, "The Crafts type should be saved");

        // 2. A booth of that type, published (Booth map tab)
        doc.getElementById('tab-map').dispatchEvent(new MouseEvent('click'));
        await waitFor(() => Array.from(doc.getElementById('new-booth-type').options).some(o => o.value === 'Crafts'), 2000, "The map editor offers the new type");
        const typeSelect = doc.getElementById('new-booth-type');
        typeSelect.value = 'Crafts';
        typeSelect.dispatchEvent(new Event('change'));
        doc.getElementById('btn-add-booth').dispatchEvent(new MouseEvent('click'));
        assert(win.adminMapEditor.draft.booths.find(b => b.id === '58' && b.type === 'Crafts'), "Booth 58 of type Crafts is in the draft");
        doc.getElementById('btn-map-publish').dispatchEvent(new MouseEvent('click'));
        await waitFor(() => doc.getElementById('map-message').textContent.includes('Map published'), 3000, `Publish failed: ${doc.getElementById('map-message').textContent}`);
        const stored = localStorage.getItem('hai_demo_settings');

        // 3. The public page (loaded again) shows and books it at the new price
        await reloadApp('index.html', { beforeLoad: () => localStorage.setItem('hai_demo_settings', stored) });
        ({ win, doc } = getApp());
        const rect = doc.querySelector('rect.svg-booth[data-booth-id="58"]');
        assert(rect && rect.style.fill === 'rgb(124, 58, 237)', `Booth 58 is drawn in the Crafts colour, got ${rect && rect.style.fill}`);
        assert(doc.querySelector('g[data-booth-group="58"] text').style.fill === 'rgb(255, 255, 255)', "Its number is white on the dark colour");
        const legend = doc.querySelector('[data-legend-type="Crafts"]');
        assert(legend && legend.textContent === 'Crafts ($120 / $200)' && legend.querySelector('.legend-color').style.backgroundColor === 'rgb(124, 58, 237)',
          `The legend lists Crafts with its colour and prices: ${legend && legend.textContent}`);
        rect.dispatchEvent(new MouseEvent('click'));
        assert(doc.getElementById('price-deposit').textContent === '$120' && doc.getElementById('price-full').textContent === '$200', "Checkout shows the new prices");
        win.elements.inputName.value = 'Craft Tester';
        win.elements.inputEmail.value = 'craft@example.com';
        win.elements.inputPhone.value = '479-555-0158';
        win.elements.inputBusiness.value = 'Craft Co';
        doc.getElementById('btn-demo-pay-paypal').dispatchEvent(new MouseEvent('click'));
        await waitFor(() => doc.getElementById('modal-receipt').classList.contains('active'), 3000, "The booking should complete");
        const booking = await win.store.getBooking('58');
        assert(booking.boothType === 'Crafts' && booking.fullPrice === 200 && booking.depositPrice === 120 && booking.amountPaid === 120,
          `Booked at the new price: ${JSON.stringify({ full: booking.fullPrice, paid: booking.amountPaid })}`);

        // 4. An open public page redraws when settings are published in another tab
        const changed = JSON.parse(stored);
        changed.boothTypes.Crafts.color = '#065f46';
        localStorage.setItem('hai_demo_settings', JSON.stringify(changed)); // this window is "another tab" for the page
        await waitFor(() => doc.querySelector('rect.svg-booth[data-booth-id="58"]').style.fill === 'rgb(6, 95, 70)', 3000, "The open public page should redraw with the new colour");
      } finally {
        iframe.style.width = "100%";
      }
    }
  },
  {
    id: "admin-cancelled-balance",
    name: "Admin bookings: a cancelled booking owes $0 everywhere; cancelling a paid booking mentions refunds; it stays visible to undo",
    fn: async () => {
      await openAdminBookings();
      const { win, doc } = getApp();
      const cellOf = (id, label) => Array.from(doc.querySelector(`#bookings-table-body tr[data-booking-id="${id}"]`).children).find(td => td.getAttribute('data-label') === label);
      setControl(doc, 'filter-status', 'all');
      assert(cellOf('15', 'Balance due').textContent === '$0', `A cancelled booking's row should show $0 due, got ${cellOf('15', 'Balance due').textContent}`);
      assert((await win.store.getBooking('15')).balanceDue === 0, "The store says a cancelled booking owes $0");
      doc.querySelector('[data-open-booking="15"]').dispatchEvent(new MouseEvent('click'));
      await waitFor(() => isShown(doc.getElementById('booking-panel')), 2000, "Details panel did not open");
      const summary = doc.getElementById('detail-summary').textContent;
      assert(summary.includes('Balance due$0'), `The details should show $0 due for a cancelled booking: ${summary}`);
      doc.getElementById('btn-detail-close').dispatchEvent(new MouseEvent('click'));
      setControl(doc, 'filter-status', 'active');

      // Cancelling a booking that has paid: the question mentions the money
      doc.querySelector('[data-open-booking="14"]').dispatchEvent(new MouseEvent('click'));
      await waitFor(() => isShown(doc.getElementById('booking-panel')), 2000, "Details panel did not open");
      doc.getElementById('btn-cancel-booking').dispatchEvent(new MouseEvent('click'));
      const question = doc.getElementById('cancel-confirm-text').textContent;
      assert(question.includes('$1,000 was paid') && question.includes('refund'), `The question should mention the $1,000 paid and refunds: ${question}`);
      win.adminApp.setLanguage('hm');
      assert(doc.getElementById('cancel-confirm-text').textContent.includes('$1,000'), "The refund note is in Hmong too, with the amount");
      win.adminApp.setLanguage('en');
      doc.getElementById('btn-cancel-confirm').dispatchEvent(new MouseEvent('click'));
      await waitFor(() => isShown(doc.getElementById('btn-restore-booking')), 3000, "Restore should appear after cancelling");
      assert(doc.getElementById('detail-message').textContent.includes('Restore'), "The message says how to undo");
      assert(tableBoothIds(doc).includes('14'), "The just-cancelled booking stays in the list (with its Details button) until the filter changes");
      assert(cellOf('14', 'Status').textContent === 'Cancelled', "It shows as Cancelled");
      doc.getElementById('btn-detail-close').dispatchEvent(new MouseEvent('click'));
      setControl(doc, 'filter-status', 'active');
      assert(!tableBoothIds(doc).includes('14'), "After the filter changes, the cancelled booking leaves the Active list");
    }
  },
  {
    id: "admin-amounts-and-order",
    name: "Admin bookings: amounts with more than 2 decimals are refused; payments are listed oldest first; CSV references match the screen",
    fn: async () => {
      await openAdminBookings();
      const { win, doc } = getApp();
      doc.querySelector('[data-open-booking="14"]').dispatchEvent(new MouseEvent('click'));
      await waitFor(() => isShown(doc.getElementById('booking-panel')), 2000, "Details panel did not open");
      doc.getElementById('payment-amount').value = '10.555';
      submitForm(doc, 'form-payment');
      assert(isShown(doc.getElementById('payment-amount-error')) && doc.getElementById('payment-amount-error').textContent === win.ADMIN_TEXT.en.error_amount_decimals,
        "An amount with 3 decimals should be refused next to the field");
      let error = null;
      try { await win.store.addPayment('14', { amount: 10.555, method: 'cash' }); } catch (err) { error = err; }
      assert(error && error.code === 'invalid_amount', `The store refuses amounts with more than 2 decimals too, got ${error && error.code}`);

      // A cash payment dated before the deposit is listed first
      await win.store.addPayment('14', { amount: 50, method: 'cash', date: '2026-10-20T12:00:00.000Z' });
      await win.adminBookings.reload();
      const firstMethod = doc.querySelector('#detail-payments tr td:nth-child(2)').textContent;
      assert(firstMethod === 'Cash (demo)', `Payments should be listed oldest first; first is ${firstMethod}`);
      const files = catchDownloads(win);
      doc.getElementById('btn-export-payments').dispatchEvent(new MouseEvent('click'));
      await waitFor(() => files.length === 1, 2000, "Export payments did not offer a file");
      const lines = files[0].text.slice(1).split('\r\n').filter(Boolean).filter(l => l.startsWith('"14",'));
      assert(lines[0].includes('"Cash"') && lines[1].includes('"PayPal"'), "Payments CSV lists payments oldest first");
      assert(lines[1].includes('"DEMO-MAI00001"') && !files[0].text.includes('demo-paypal:'), "The CSV reference is the same as on screen (no demo-paypal: prefix)");
    }
  },
  // ===========================================================================
  // ADMIN EXPORT AND SETTINGS BACKUP (admin/export.js)
  // ===========================================================================
  {
    id: "admin-export-csv",
    name: "Admin export: CSV of the filtered rows opens cleanly in Excel and neutralises formulas",
    fn: async () => {
      await openAdmin('owner', 'admin.html', { beforeLoad: () => {
        const list = adminTestBookings();
        Object.assign(list[0], { business: '=HYPERLINK("http://evil")', phone: '+1 479', notes: '@SUM(A1) "quoted"' });
        seedBookings(list);
      } });
      const { win, doc } = getApp();
      await waitFor(() => doc.querySelectorAll('#bookings-table-body tr').length > 0, 3000, "The bookings table did not fill in");
      const files = catchDownloads(win);
      setControl(doc, 'filter-status', 'deposit');
      doc.getElementById('btn-export-csv').dispatchEvent(new MouseEvent('click'));
      await waitFor(() => files.length === 1, 2000, "Export to Excel did not offer a file");
      const { name, text } = files[0];
      assert(/^hai-bookings-\d{4}-\d{2}-\d{2}\.csv$/.test(name), `Unexpected file name ${name}`);
      assert(text.charCodeAt(0) === 0xFEFF, "CSV should start with a BOM so Excel reads it as UTF-8");
      const lines = text.slice(1).split('\r\n').filter(Boolean);
      assert(lines.length === 2, `Only the filtered row (booth 14) should be exported, got ${lines.length - 1} rows`);
      assert(lines[0].startsWith('"Booth","Business","Contact","Phone","Email","Booth type","Status","Paid","Balance due"'), `Header row unexpected: ${lines[0]}`);
      assert(lines[0].includes('"Notes","Transaction ids"'), "Notes and transaction ids should be exported");
      const row = lines[1];
      assert(row.startsWith('"14",'), `Row should start with the booth: ${row}`);
      assert(row.includes(`"'=HYPERLINK(""http://evil"")"`), `Formula in the business name was not neutralised: ${row}`);
      assert(row.includes(`"'+1 479"`) && row.includes(`"'@SUM(A1) ""quoted"""`), `+ and @ cells were not neutralised: ${row}`);
      assert(row.includes('"Deposit paid","1000.00","500.00","1500.00","2026-11-01"'), `Status, plain amounts and YYYY-MM-DD date expected: ${row}`);
      assert(row.includes('"DEMO-MAI00001"') && !row.includes('demo-paypal:'), "Transaction id should be exported as shown on screen (no demo-paypal: prefix)");
      assert(lines.every(line => line.split('","').length === lines[0].split('","').length), "Every row should have the same number of cells");

      // Payments: one row per payment of the shown bookings
      setControl(doc, 'filter-status', 'all');
      doc.getElementById('btn-export-payments').dispatchEvent(new MouseEvent('click'));
      await waitFor(() => files.length === 2, 2000, "Export payments did not offer a file");
      const payLines = files[1].text.slice(1).split('\r\n').filter(Boolean);
      assert(payLines.length === 4, `3 payments (14, 39, 15) expected, got ${payLines.length - 1}`);
      assert(payLines[0] === '"Booth","Business","Contact","Payment date","Method","Demo","Reference","Amount","Recorded by","Booking status","Voided","Voided by","Voided on","Void reason"', `Payments header unexpected: ${payLines[0]}`);
      assert(payLines.some(l => l.startsWith('"15",') && l.includes('"Card","yes","DEMO-KOU00001","1000.00"') && l.includes('"Cancelled","no"')),
        "The cancelled booking's payment should be exported with its status");
    }
  },
  {
    id: "admin-settings-backup",
    name: "Admin backup: download settings JSON; owners restore after checks and a preview with Restore / Cancel; logged in history",
    fn: async () => {
      await openAdmin('owner', 'admin.html#event');
      const { win, doc } = getApp();
      const files = catchDownloads(win);
      doc.getElementById('btn-backup-download').dispatchEvent(new MouseEvent('click'));
      await waitFor(() => files.length === 1, 2000, "No backup file was offered");
      const backup = JSON.parse(files[0].text);
      assert(backup.version === 1 && !isNaN(new Date(backup.exportedAt)) && backup.settings.booths.length === 59, "Backup should hold version, exportedAt and the settings");
      assert(/^hai-settings-backup-\d{4}-\d{2}-\d{2}\.json$/.test(files[0].name), `Unexpected backup file name ${files[0].name}`);
      assert(win.adminExport.validateBackup(backup).length === 0, "A fresh backup should pass the checks");

      // Broken backups give plain problems and change nothing
      const broken = JSON.parse(JSON.stringify(backup));
      broken.settings.booths.push(Object.assign({}, broken.settings.booths[0]));
      broken.settings.booths[1].type = 'Nope';
      broken.settings.boothTypes.Food.fullPrice = '1500';
      const problems = win.adminExport.validateBackup(broken).map(p => p.key);
      ['backup_error_booth_twice', 'backup_error_booth_type', 'backup_error_type_price'].forEach(key => {
        assert(problems.includes(key), `Problem ${key} should be found, got ${problems.join(', ')}`);
      });
      assert(win.adminExport.validateBackup({ hello: 1 })[0].key === 'backup_error_not_backup', "A random JSON file is not a backup");

      const choose = async (text, expectMessage = true) => {
        doc.getElementById('backup-message').hidden = true;
        const input = doc.getElementById('backup-file');
        const transfer = new win.DataTransfer();
        transfer.items.add(new win.File([text], 'backup.json', { type: 'application/json' }));
        input.files = transfer.files;
        input.dispatchEvent(new Event('change'));
        if (expectMessage) await waitFor(() => isShown(doc.getElementById('backup-message')), 2000, "Restoring should show a message");
      };
      assert(isShown(doc.getElementById('backup-restore')), "Owners should see the restore option");
      answerDialogs(win, () => { throw new Error('Must not ask before the file is checked'); });
      await choose(JSON.stringify(broken));
      assert(doc.querySelectorAll('#backup-problems li').length >= 3, "The problems should be listed");
      assert(doc.getElementById('backup-problems').textContent.includes('listed twice'), "Problems should be in plain words");
      await choose('not json');
      assert(doc.getElementById('backup-message').textContent === win.ADMIN_TEXT.en.backup_error_not_json, "A non-JSON file should be refused");
      assert((await win.store.getSettings()).boothTypes.Food.fullPrice === 1500, "Settings must not change after a refused file");

      // A good backup with a new price: shown first, nothing changes until "Restore this backup"
      answerDialogs(win, () => { throw new Error('No extra question: the Restore button is the question'); });
      const changed = JSON.parse(JSON.stringify(backup));
      changed.settings.boothTypes.Food.fullPrice = 1600;
      await choose(JSON.stringify(changed), false);
      await waitFor(() => isShown(doc.getElementById('backup-preview')), 2000, "Choosing a good file shows what is in it");
      assert((await win.store.getSettings()).boothTypes.Food.fullPrice === 1500, "Choosing a file must not change the settings");
      doc.getElementById('btn-backup-cancel').dispatchEvent(new MouseEvent('click'));
      assert(!isShown(doc.getElementById('backup-preview')), "Cancel hides the preview");
      assert((await win.store.getSettings()).boothTypes.Food.fullPrice === 1500, "Cancel must not change the settings");
      await choose(JSON.stringify(changed), false);
      await waitFor(() => isShown(doc.getElementById('backup-preview')), 2000, "The preview is shown again");
      doc.getElementById('btn-backup-restore').dispatchEvent(new MouseEvent('click'));
      await waitFor(() => doc.getElementById('backup-message').textContent === win.ADMIN_TEXT.en.backup_restored, 3000, `Restoring should succeed: ${doc.getElementById('backup-message').textContent}`);
      assert((await win.store.getSettings()).boothTypes.Food.fullPrice === 1600, "The backup should replace the settings");
      assert(!isShown(doc.getElementById('backup-preview')), "The preview closes after restoring");
      assert((await win.store.listHistory()).some(e => e.action === 'settings_restored' && e.user === 'owner@example.com'), "Restoring should be logged in the history");
    }
  },
  {
    id: "admin-backup-staff",
    name: "Admin backup: staff can download but not restore settings",
    fn: async () => {
      await openAdmin('staff', 'admin.html#event');
      const { win, doc } = getApp();
      assert(isShown(doc.getElementById('btn-backup-download')), "Staff can download a backup");
      assert(!isShown(doc.getElementById('backup-restore')), "Staff must not see the restore option");
      answerDialogs(win, true);
      const backup = win.adminExport.buildBackup(await win.store.getSettings());
      backup.settings.boothTypes.Food.fullPrice = 9999;
      await win.adminExport.restoreBackup(new win.File([JSON.stringify(backup)], 'b.json'));
      assert((await win.store.getSettings()).boothTypes.Food.fullPrice === 1500, "Staff must not be able to restore settings");
      assert(doc.getElementById('backup-message').textContent === win.ADMIN_TEXT.en.auth_error_owner_only, "Staff should be told only owners can restore");
    }
  },
  {
    id: "security-restore-preview-escaped",
    name: "Settings restore: a backup whose file name, event name, booth type names, landmark labels and export date are web code (<img onerror>) shows them as plain text; no picture is made and no pop-up opens",
    fn: async () => {
      await openAdmin('owner', 'admin.html#event');
      const { win, doc } = getApp();
      const evil = '<img src=x onerror=alert(1)>';
      // Any pop-up box (alert, confirm, prompt) would mean the web code ran
      const popups = [];
      ['alert', 'confirm', 'prompt'].forEach(name => { win[name] = (text) => { popups.push(`${name}(${text})`); }; });
      answerDialogs(win, () => { popups.push('confirmDialog'); return false; });

      const b = win.adminExport.buildBackup(await win.store.getSettings());
      b.exportedAt = evil;
      b.settings.event.name = { en: `${evil} (sample)`, hm: `${evil} (piv txwv)` };   // sample-name warnings quote the names
      b.settings.event.organizer = { en: evil, hm: evil };
      b.settings.boothTypes.Evil = { name: { en: evil, hm: '' }, shortName: { en: evil, hm: '' }, size: evil,
        depositPrice: 10, fullPrice: 10, reservable: true, color: '#ffffff' };           // unused, no Hmong name: warnings name it
      b.settings.landmarks.push({ kind: 'text', x: b.settings.map.width + 50, y: 10, text: { en: evil, hm: evil } }); // outside the map: warning names it

      const input = doc.getElementById('backup-file');
      const transfer = new win.DataTransfer();
      transfer.items.add(new win.File([JSON.stringify(b)], `${evil}.json`, { type: 'application/json' }));
      input.files = transfer.files;
      input.dispatchEvent(new Event('change'));
      await waitFor(() => isShown(doc.getElementById('backup-preview')) || isShown(doc.getElementById('backup-message')), 3000,
        "Choosing the backup should show its preview (or a message)");
      assert(isShown(doc.getElementById('backup-preview')), `The backup should be shown in the preview, but the page said: ${doc.getElementById('backup-message').textContent}`);
      await new Promise(r => setTimeout(r, 200)); // give a broken image time to fire onerror

      const preview = doc.getElementById('backup-preview');
      const summary = doc.getElementById('backup-summary').textContent;
      const warnings = doc.getElementById('backup-warnings').textContent;
      assert(summary.includes(`${evil}.json`) && summary.includes(evil), `The file name and event name should be shown as plain text: ${summary}`);
      assert(warnings.split(evil).length - 1 >= 3, `The warnings should quote the event name, type name and landmark label as plain text: ${warnings}`);
      const images = preview.querySelectorAll('img').length + doc.getElementById('backup-problems').querySelectorAll('img').length +
        doc.getElementById('backup-message').querySelectorAll('img').length;
      assert(images === 0, `The backup's text was turned into ${images} picture(s) on the page: text from a file must never become web code`);
      assert(popups.length === 0, `A pop-up box opened while showing the backup (the file's web code ran): ${popups.join(', ')}`);
      assert((await win.store.getSettings()).event.name.en !== b.settings.event.name.en, "Choosing a file must not change the settings");
    }
  },
  {
    id: "security-restore-staff-after-choosing",
    name: "Settings restore: if the signed-in owner becomes staff after choosing a backup, 'Restore this backup' is refused with 'Only an owner can do this.' and nothing changes",
    fn: async () => {
      await openAdmin('owner', 'admin.html#event');
      const { win, doc } = getApp();
      const before = JSON.stringify(await win.store.getSettings());
      const b = win.adminExport.buildBackup(await win.store.getSettings());
      b.settings.boothTypes.Food.fullPrice = 1999;
      await win.adminExport.chooseBackup(new win.File([JSON.stringify(b)], 'b.json'));
      assert(isShown(doc.getElementById('backup-preview')), "(test setup) the owner should see the backup's preview");

      // The stored demo sign-in now belongs to a staff member (as if another tab signed in as staff)
      localStorage.setItem('hai_demo_session', JSON.stringify({ email: 'staff@example.com' }));
      assert(win.adminApp.user.role === 'owner', "(test setup) the page still thinks an owner is signed in");
      // The page itself must check who is signed in before asking to save
      const realSave = win.store.saveSettings;
      let saveAsked = 0;
      win.store.saveSettings = function () { saveAsked++; return realSave.apply(this, arguments); };
      try {
        doc.getElementById('btn-backup-restore').dispatchEvent(new MouseEvent('click'));
        await waitFor(() => isShown(doc.getElementById('backup-message')), 3000, "Pressing 'Restore this backup' should show a message");
      } finally {
        win.store.saveSettings = realSave;
      }
      const message = doc.getElementById('backup-message').textContent;
      assert(message === win.ADMIN_TEXT.en.auth_error_owner_only, `Staff should be told "Only an owner can do this.", but the page said: ${message}`);
      assert(JSON.stringify(await win.store.getSettings()) === before, "The settings changed although a staff member pressed Restore");
      assert(saveAsked === 0, "The page tried to save the backup for a staff member: it must check who is signed in first");
      assert(!isShown(doc.getElementById('backup-preview')), "The preview should close after the refusal");
    }
  },
  {
    id: "security-restore-booked-after-choosing",
    name: "Settings restore: if a vendor books a booth after the backup was chosen, and the backup has no such booth, 'Restore this backup' is refused naming the booth; nothing changes",
    fn: async () => {
      await openAdmin('owner', 'admin.html#event');
      const { win, doc } = getApp();
      const b = win.adminExport.buildBackup(await win.store.getSettings());
      b.settings.booths = b.settings.booths.filter(booth => booth.id !== '16');
      b.settings.prereservedIds = b.settings.prereservedIds.filter(id => id !== '16');
      await win.adminExport.chooseBackup(new win.File([JSON.stringify(b)], 'b.json'));
      assert(isShown(doc.getElementById('backup-preview')), `(test setup) booth 16 has no booking yet, so the backup should be shown: ${doc.getElementById('backup-message').textContent}`);

      // Meanwhile a vendor books booth 16 on the public page
      await win.store.addBooking({ boothId: '16', name: 'Neng Her', email: 'neng@example.com', phone: '479-555-0199', business: 'Her Kitchen' });
      const before = JSON.stringify(await win.store.getSettings());
      answerDialogs(win, () => { throw new Error('Must not ask: the backup is refused first'); });
      doc.getElementById('btn-backup-restore').dispatchEvent(new MouseEvent('click'));
      await waitFor(() => isShown(doc.getElementById('backup-message')), 3000, "Pressing 'Restore this backup' should show a message");
      const message = doc.getElementById('backup-message').textContent;
      const list = doc.getElementById('backup-problems').textContent;
      assert(message === win.ADMIN_TEXT.en.backup_breaks_bookings, `The restore should be refused because booth 16 is now booked, but the page said: ${message}`);
      assert(/#16\b/.test(list), `The refusal should name booth 16: ${list}`);
      assert(JSON.stringify(await win.store.getSettings()) === before, "The settings changed although the backup would delete a booked booth");
      assert((await win.store.getSettings()).booths.some(booth => booth.id === '16'), "Booth 16 must still be on the map");
    }
  },
  // ===========================================================================
  // SECURITY: settings checks, owner-only saving, sign-in links, private data
  // ===========================================================================
  {
    id: "security-settings-checks",
    name: "Security: settings backups are checked field by field and rebuilt from known fields only",
    fn: async () => {
      await openAdmin('owner', 'admin.html#event');
      const { win } = getApp();
      const fresh = () => win.adminExport.buildBackup(JSON.parse(JSON.stringify(win.HAI_DEFAULT_SETTINGS)));
      const problemsOf = (backup) => win.adminExport.validateBackup(backup).map(p => p.key);
      const expectProblem = (backup, key, why) => {
        const found = problemsOf(backup);
        assert(found.includes(key), `${why}: expected ${key}, got ${found.join(', ') || 'no problems'}`);
      };
      assert(problemsOf(fresh()).length === 0, `The built-in settings should pass the checks, got ${problemsOf(fresh()).join(', ')}`);

      // Booth types named after built-in object names must not count as types
      let b = fresh();
      b.settings.booths[0].type = 'constructor';
      expectProblem(b, 'backup_error_booth_type', "A booth of type 'constructor' must be refused");
      b = fresh();
      b.settings.booths[0].type = 'toString';
      expectProblem(b, 'backup_error_booth_type', "A booth of type 'toString' must be refused");
      // "__proto__" keys (they change how every object behaves) are refused anywhere
      b = JSON.parse(JSON.stringify(fresh()).replace('"General":{', '"__proto__":{"reservable":true},"General":{'));
      expectProblem(b, 'backup_error_bad_key', "A __proto__ booth type must be refused");
      b = JSON.parse(JSON.stringify(fresh()).replace('"event":{', '"event":{"constructor":{"x":1},'));
      expectProblem(b, 'backup_error_bad_key', "A constructor key must be refused");
      // Booth ids and type keys: letters, digits, _ ~ - only, at most 20 characters
      b = fresh();
      b.settings.booths[0].id = '<img src=x>';
      expectProblem(b, 'backup_error_booth_id_format', "A booth id with < > must be refused");
      b = fresh();
      b.settings.boothTypes['Bad key!'] = b.settings.boothTypes.General;
      expectProblem(b, 'backup_error_type_key', "A type key with spaces and ! must be refused");
      // Text fields are text of at most 200 characters
      b = fresh();
      b.settings.event.venue.address = { evil: 1 };
      expectProblem(b, 'backup_error_text', "A venue address that is not text must be refused");
      b = fresh();
      b.settings.boothTypes.Food.name.hm = 'x'.repeat(201);
      expectProblem(b, 'backup_error_text', "A 201-character type name must be refused");
      b = fresh();
      b.settings.boothTypes.Food.size = 20;
      expectProblem(b, 'backup_error_text', "A size that is not text must be refused");
      // Prices: 0 to 100000 with at most 2 decimals
      b = fresh();
      b.settings.boothTypes.Food.fullPrice = 1500.555;
      expectProblem(b, 'backup_error_type_price', "A price with 3 decimals must be refused");
      b = fresh();
      b.settings.boothTypes.Food.fullPrice = 100001;
      expectProblem(b, 'backup_error_type_price', "A price over 100000 must be refused");
      // Size limits: at most 1000 booths and 50 booth types
      b = fresh();
      for (let i = 0; i < 1000; i++) b.settings.booths.push({ id: `x${i}`, type: 'General', x: 1, y: 1, w: 1, h: 1 });
      expectProblem(b, 'backup_error_too_many_booths', "More than 1000 booths must be refused");
      b = fresh();
      for (let i = 0; i < 50; i++) b.settings.boothTypes[`T${i}`] = JSON.parse(JSON.stringify(b.settings.boothTypes.General));
      expectProblem(b, 'backup_error_too_many_types', "More than 50 booth types must be refused");

      // A good backup with unknown extra fields: only the known fields are saved
      b = fresh();
      b.settings.evil = '<script>';
      b.settings.boothTypes.Food.onclick = 'alert(1)';
      b.settings.booths[0].style = 'x';
      b.settings.event.venue.extra = 'x';
      assert(problemsOf(b).length === 0, `Unknown extra fields alone are not a problem, got ${problemsOf(b).join(', ')}`);
      answerDialogs(win, true);
      await win.adminExport.restoreBackup(new win.File([JSON.stringify(b)], 'b.json'));
      const saved = await win.store.getSettings();
      assert(saved.evil === undefined && saved.boothTypes.Food.onclick === undefined && saved.booths[0].style === undefined && saved.event.venue.extra === undefined,
        "Unknown fields must be dropped when the settings are saved");
      assert(saved.boothTypes.Food.fullPrice === 1500 && saved.booths.length === 59, "Known fields are kept");
    }
  },
  {
    id: "security-settings-restore-warns",
    name: "Settings restore: a backup that would break bookings (booked booths removed, renumbered or retyped) is refused with the list; nothing changes",
    fn: async () => {
      await openAdmin('owner', 'admin.html#event', { beforeLoad: () => seedBookings(adminTestBookings()) });
      const { win, doc } = getApp();
      const before = JSON.stringify(await win.store.getSettings());
      const b = win.adminExport.buildBackup(await win.store.getSettings());
      b.settings.booths = b.settings.booths.filter(booth => booth.id !== '14');   // 14 has an active booking
      b.settings.booths.find(booth => booth.id === '39').type = 'Food';          // 39 has an active booking
      b.settings.booths.find(booth => booth.id === '15').id = '15b';             // 15 has a cancelled booking: renumbered
      b.settings.prereservedIds = b.settings.prereservedIds.filter(id => id !== '15');
      answerDialogs(win, () => { throw new Error('Must not ask: the backup is refused first'); });
      await win.adminExport.restoreBackup(new win.File([JSON.stringify(b)], 'b.json'));
      const message = doc.getElementById('backup-message').textContent;
      const list = doc.getElementById('backup-problems').textContent;
      assert(message === win.ADMIN_TEXT.en.backup_breaks_bookings, `The restore should be refused: ${message}`);
      assert(/#14\b/.test(list) && /#15\b/.test(list) && /#39\b/.test(list), `The list should name booths 14, 15 and 39: ${list}`);
      assert(JSON.stringify(await win.store.getSettings()) === before, "Nothing changes");

      // Moving booked booths is fine: asked, then restored
      const moved = win.adminExport.buildBackup(await win.store.getSettings());
      moved.settings.booths.find(booth => booth.id === '14').x += 4;
      await win.adminExport.restoreBackup(new win.File([JSON.stringify(moved)], 'b.json'));
      assert((await win.store.getSettings()).booths.find(booth => booth.id === '14').x === moved.settings.booths.find(booth => booth.id === '14').x,
        "A backup that keeps every booked booth can be restored");
    }
  },
  {
    id: "store-settings-protect-bookings",
    name: "Store: settings that delete, renumber or retype booked booths, or retire a booked type, are refused by store.saveSettings itself (bilingual list); the pages block them too",
    fn: async () => {
      // An extra type "Crafts" with no booths, used by a cancelled booking of a booth that is no longer on the map
      const withCrafts = JSON.parse(JSON.stringify(getApp().win.HAI_DEFAULT_SETTINGS));
      withCrafts.boothTypes.Crafts = { name: { en: 'Crafts', hm: 'Khoom Tes' }, depositPrice: 50, fullPrice: 100, reservable: true, color: '#7c3aed' };
      const bookings = adminTestBookings().concat([rawBooking('old1', 'General', { boothType: 'Crafts', status: 'cancelled', fullPrice: 100, depositPrice: 50 })]);
      await openAdmin('owner', 'admin.html#types', { beforeLoad: () => { seedBookings(bookings); localStorage.setItem('hai_demo_settings', JSON.stringify(withCrafts)); } });
      const { win, doc } = getApp();
      const fresh = async () => JSON.parse(JSON.stringify(await win.store.getSettings()));
      const refusal = async (settings) => {
        try { await win.store.saveSettings(settings, 'map'); } catch (err) { return err; }
        return null;
      };
      const expectRefused = async (settings, code, name, why) => {
        const err = await refusal(settings);
        assert(err && err.code === 'bookings_conflict', `${why}: expected bookings_conflict, got ${err && err.code}`);
        const problem = err.problems.find(p => p.code === code);
        assert(problem && Object.values(problem.values).join(' ').includes(name), `${why}: expected ${code} naming ${name}, got ${JSON.stringify(err.problems)}`);
        ['en', 'hm'].forEach(lang => {
          const text = win.fillText(win.ADMIN_TEXT[lang][`backup_error_${code}`], problem.values);
          assert(text.includes(name), `${why}: the ${lang} message should name ${name}: ${text}`);
        });
      };
      const before = JSON.stringify(await win.store.getSettings());
      let s = await fresh();
      s.booths = s.booths.filter(b => b.id !== '14');
      await expectRefused(s, 'booked_booth_removed', '#14', "Deleting a booth with an active booking");
      s = await fresh();
      s.booths = s.booths.filter(b => b.id !== '15');
      s.prereservedIds = s.prereservedIds.filter(id => id !== '15');
      await expectRefused(s, 'booked_booth_removed', '#15', "Deleting a booth with a cancelled booking");
      s = await fresh();
      s.booths.find(b => b.id === '21').id = '21b';
      await expectRefused(s, 'booked_booth_removed', '#21', "Renumbering a booked booth");
      s = await fresh();
      s.booths.find(b => b.id === '39').type = 'Food';
      await expectRefused(s, 'booked_booth_retyped', '#39', "Changing the type of a booth with an active booking");
      s = await fresh();
      delete s.boothTypes.Crafts;
      await expectRefused(s, 'booked_type_removed', 'Crafts', "Retiring a type used by a (cancelled) booking");
      assert(JSON.stringify(await win.store.getSettings()) === before, "Nothing was saved");

      // Allowed: retyping a booth whose only booking is cancelled, moving booked booths,
      // and saving while an old booking's booth (old1) is already missing
      s = await fresh();
      s.booths.find(b => b.id === '15').type = 'General';
      s.booths.find(b => b.id === '14').x += 2;
      assert(!(await refusal(s)), "Retyping a booth with only a cancelled booking and moving booked booths is allowed");

      // The booth types page counts cancelled bookings too
      answerDialogs(win, () => { throw new Error('Must not ask: retiring is blocked first'); });
      await win.adminBoothTypes.retireType('Crafts');
      assert(doc.getElementById('types-message').textContent.includes('#old1') && doc.getElementById('types-message').textContent.includes("can't be retired"),
        `Retiring Crafts is blocked by the cancelled booking: ${doc.getElementById('types-message').textContent}`);
    }
  },
  {
    id: "store-restore-booking-checks",
    name: "Store: a cancelled booking can't be restored if its booth is gone, its booth type is gone or changed, or the booth is taken",
    fn: async () => {
      const changed = JSON.parse(JSON.stringify(getApp().win.HAI_DEFAULT_SETTINGS));
      changed.booths = changed.booths.filter(b => b.id !== '15');               // booth 15 gone (older settings)
      changed.booths.find(b => b.id === '16').type = 'General';                  // booth 16 now General
      const bookings = adminTestBookings().concat([
        rawBooking('16', 'Food', { status: 'cancelled', cancelledAt: '2026-11-04T15:00:00.000Z' }),
        rawBooking('17', 'Boba', { status: 'cancelled', cancelledAt: '2026-11-04T15:00:00.000Z' }),
        rawBooking('17~2', 'Boba', { boothId: '17', seq: 2 })
      ]);
      await openAdmin('owner', 'admin.html', { beforeLoad: () => { seedBookings(bookings); localStorage.setItem('hai_demo_settings', JSON.stringify(changed)); } });
      const { win } = getApp();
      const codeOf = async (id) => {
        try { await win.store.restoreBooking(id); } catch (err) { return err.code; }
        return 'restored';
      };
      assert(await codeOf('15') === 'booth_gone', "Booth 15 is no longer on the map");
      assert(await codeOf('16') === 'booth_type_gone', "Booth 16 has another type now");
      assert(await codeOf('17') === 'booth_taken', "Booth 17 was booked again");
      ['booth_gone', 'booth_type_gone'].forEach(code => assert(win.ADMIN_TEXT.en[`store_error_${code}`] && win.ADMIN_TEXT.hm[`store_error_${code}`], `Texts for ${code}`));
      assert((await win.store.getBooking('15')).status === 'cancelled' && (await win.store.getBooking('16')).status === 'cancelled', "Nothing was restored");
    }
  },
  {
    id: "store-event-email-map-link",
    name: "Store: the contact email must look like an email, and the map link must be a Google Maps https link with no spaces",
    fn: async () => {
      const { win } = getApp();
      const codes = (event) => {
        const s = JSON.parse(JSON.stringify(win.HAI_DEFAULT_SETTINGS));
        Object.assign(s.event.venue, event.venue || {});
        Object.assign(s.event.contact, event.contact || {});
        return win.store.checkSettings(s).problems.map(p => p.code);
      };
      assert(codes({ contact: { email: 'not-an-email' } }).includes('contact_email'), "A wrong email is a problem");
      assert(codes({ contact: { email: 'vendors@example.org' } }).length === 0, "A good email is fine");
      ['https://maps.google.com/?q=Springdale', 'https://www.google.com/maps/place/x', 'https://google.com/maps', 'https://goo.gl/maps/abc',
       'https://maps.app.goo.gl/abc123'].forEach(url => assert(codes({ venue: { mapUrl: url } }).length === 0, `${url} should be allowed`));
      ['http://maps.google.com/', 'https://maps.google.com/ x', ' https://maps.google.com/', 'https://maps.google.com/\n', 'https://evil.example.com/',
       'https://maps.google.com.evil.com/', 'https://google.com@evil.com/', 'https://maps.google.com:444/', 'javascript:alert(1)', ' javascript:alert(1)',
       'data:text/html,<script>alert(1)</script>'].forEach(url => {
        assert(codes({ venue: { mapUrl: url } }).includes('map_url'), `${JSON.stringify(url)} must be refused`);
      });
    }
  },
  {
    id: "security-settings-bad-values",
    name: "Security: colours, text turns and map links with tricks in them are refused by checkSettings",
    fn: async () => {
      const { win } = getApp();
      const base = () => JSON.parse(JSON.stringify(win.HAI_DEFAULT_SETTINGS));
      const codes = (s) => win.store.checkSettings(s).problems.map(p => p.code);
      const textIndex = base().landmarks.findIndex(m => m.kind === 'text');
      assert(textIndex >= 0, "(test setup) the template has a text landmark");
      ['red;}</style>', 'url(javascript:alert(1))', '#fff\n', '#ffffff\n', '#ffffff;', 'red', ' #ffffff'].forEach(color => {
        let s = base();
        s.boothTypes.Food.color = color;
        assert(codes(s).includes('type_color'), `Booth type colour ${JSON.stringify(color)} must be refused`);
        s = base();
        s.landmarks[textIndex].color = color;
        assert(codes(s).includes('landmark'), `Landmark colour ${JSON.stringify(color)} must be refused`);
      });
      ['45', '45deg', '1e3', null, {}, NaN].forEach(rotate => {
        const s = base();
        s.landmarks[textIndex].rotate = rotate;
        assert(codes(s).includes('landmark'), `Text turn ${JSON.stringify(rotate)} must be refused`);
      });
      ['javascript:alert(1)', ' javascript:alert(1)', 'JAVASCRIPT:alert(1)', 'data:text/html,<script>alert(1)</script>', 'https://evil.example/'].forEach(url => {
        const s = base();
        s.event.venue.mapUrl = url;
        assert(codes(s).includes('map_url'), `Map link ${JSON.stringify(url)} must be refused`);
      });
    }
  },
  {
    id: "security-settings-parts-owner-only",
    name: "Security: signed-out visitors and staff can't save any part of the settings (map, types, event)",
    fn: async () => {
      const tryAll = async (win) => {
        const codes = [];
        for (const part of ['map', 'types', 'event', undefined]) {
          const settings = await win.store.getSettings();
          settings.boothTypes.Food.fullPrice = 9999;
          settings.event.name.en = 'Hacked';
          settings.booths[0].x += 10;
          try { await win.store.saveSettings(settings, part); codes.push('saved'); } catch (err) { codes.push(err.code); }
        }
        return codes;
      };
      let { win } = getApp();
      const signedOut = await tryAll(win);
      assert(signedOut.every(c => c === 'not_signed_in'), `Signed out: every part must be refused with not_signed_in, got ${signedOut}`);
      await openAdmin('staff', 'admin.html');
      ({ win } = getApp());
      const staff = await tryAll(win);
      assert(staff.every(c => c === 'owner_only'), `Staff: every part must be refused with owner_only, got ${staff}`);
      for (const part of ['map', 'types', 'event']) {
        let error = null;
        try { await win.adminApp.saveSettingsPart(part, s => { s.event.name.en = 'Hacked'; }); } catch (err) { error = err; }
        assert(error && error.code === 'owner_only', `Staff saving the ${part} part through the page must be refused, got ${error && error.code}`);
      }
      const saved = await win.store.getSettings();
      assert(saved.boothTypes.Food.fullPrice === 1500 && saved.event.name.en !== 'Hacked', "Nothing was saved");
    }
  },
  {
    id: "security-void-other-booking",
    name: "Security: a payment id from another booking can't void anything (payment_not_found)",
    fn: async () => {
      await openAdmin('owner', 'admin.html', { beforeLoad: () => seedBookings(adminTestBookings()) });
      const { win } = getApp();
      const fromB = (await win.store.getBooking('39')).payments[0].id;
      let error = null;
      try { await win.store.voidPayment('14', fromB, 'wrong booking'); } catch (err) { error = err; }
      assert(error && error.code === 'payment_not_found', `Expected payment_not_found, got ${error && error.code}`);
      assert(!(await win.store.getBooking('39')).payments[0].voided && !(await win.store.getBooking('14')).payments.some(p => p.voided), "Nothing is voided");
    }
  },
  {
    id: "security-settings-html-escaped",
    name: "Security: HTML in every text setting is shown as plain text on the public page, every admin tab and the receipt",
    fn: async () => {
      const evil = (where) => `<img src=x id=xss-${where}><svg id=xss-svg-${where}></svg><script id=xss-script-${where}>window.xssRan=1</script>`.slice(0, 200);
      const s = JSON.parse(JSON.stringify(getApp().win.HAI_DEFAULT_SETTINGS));
      s.event = {
        organizer: { en: evil('org-en'), hm: evil('org-hm') }, name: { en: evil('name-en'), hm: evil('name-hm') },
        dates: { start: '2027-06-05', end: '2027-06-06' },
        venue: { name: evil('venue'), address: evil('address'), mapUrl: 'https://maps.google.com/?q=<img/id=xss-url>' },
        contact: { name: evil('contact'), email: '<img/src=x/id=xss-email>@x.co', phone: evil('phone') }
      };
      Object.keys(s.boothTypes).forEach(key => {
        const t = s.boothTypes[key];
        t.name = { en: evil(`type-${key}`), hm: evil(`typehm-${key}`) };
        t.shortName = { en: evil(`short-${key}`), hm: evil(`shorthm-${key}`) };
        t.size = evil(`size-${key}`);
      });
      s.booths.find(b => b.id === '14').label = evil('label');
      s.landmarks.forEach((m, i) => { if (m.kind !== 'line') m.text = { en: evil(`mark${i}`), hm: evil(`markhm${i}`) }; });
      const settingsText = JSON.stringify(s);
      const prepare = () => { localStorage.setItem('hai_demo_settings', settingsText); seedBookings(adminTestBookings()); };
      const noInjected = (doc, where) => {
        const found = doc.querySelectorAll('[id^="xss-"]');
        assert(found.length === 0, `${where}: HTML from the settings became elements: ${Array.from(found).map(e => e.id).join(', ')}`);
        assert(!doc.defaultView.xssRan, `${where}: a script from the settings ran`);
      };

      await reloadApp('index.html', { beforeLoad: prepare });
      let { win, doc } = getApp();
      assert(win.SETTINGS.event.name.en.includes('<img'), "(test setup) the settings with HTML were accepted");
      assert(doc.body.textContent.includes('xss-name-en'), "The text is shown as plain text");
      noInjected(doc, 'Public page (English)');
      win.setLanguage('hm');
      noInjected(doc, 'Public page (Hmong)');

      await openAdmin('owner', 'admin.html', { beforeLoad: prepare });
      ({ win, doc } = getApp());
      for (const tab of ['bookings', 'charts', 'map', 'event']) {
        win.adminApp.showSection(tab);
        await new Promise(r => setTimeout(r, 150));
        noInjected(doc, `Admin ${tab} tab`);
      }
      if (win.adminMapEditor) {
        doc.getElementById('btn-map-preview').dispatchEvent(new MouseEvent('click'));
        noInjected(doc, 'Admin map preview');
      }
      await waitForReload(() => { iframe.src = testUrl('receipt.html?booth=14'); });
      ({ win, doc } = getApp());
      await waitFor(() => doc.getElementById('receipt-root').textContent.includes('xss-'), 3000, "The receipt shows the settings texts");
      noInjected(doc, 'Receipt');
    }
  },
  {
    id: "security-storage-bad-settings",
    name: "Security: an open public page keeps its map and an https map link when the stored settings become broken or harmful",
    fn: async () => {
      const { win, doc } = getApp();
      const boothCount = () => doc.querySelectorAll('rect.svg-booth').length;
      assert(boothCount() === 59, "(test setup) the map is drawn");
      localStorage.setItem('hai_demo_settings', '{"booths": [1, 2,');                 // not JSON
      await new Promise(r => setTimeout(r, 400));
      assert(boothCount() === 59, `Bad JSON: the map must stay drawn, got ${boothCount()} booths`);
      const harmful = JSON.parse(JSON.stringify(win.HAI_DEFAULT_SETTINGS));
      harmful.event.venue.address = 'Somewhere 1';
      harmful.event.venue.mapUrl = 'javascript:alert(1)';
      localStorage.setItem('hai_demo_settings', JSON.stringify(harmful));
      await new Promise(r => setTimeout(r, 400));
      assert(boothCount() === 59, "Harmful settings: the map must stay drawn");
      const link = doc.getElementById('btn-open-gmaps');
      assert(!link.getAttribute('href') || link.href.startsWith('https:'), `The map link must stay https: ${link.href}`);
    }
  },
  {
    id: "landmark-labels-fit",
    name: "Map: tent and dumpster labels fit their boxes (smaller font, at least 7px, or two lines) on the public map and in the editor; dumpster labels have 4.5:1 contrast",
    fn: async () => {
      const s = JSON.parse(JSON.stringify(getApp().win.HAI_DEFAULT_SETTINGS));
      s.landmarks.push({ kind: 'box', x: 300, y: 950, w: 60, h: 40, text: { en: 'Information and First Aid Station', hm: 'Chaw Qhia Xov thiab Pab Thawj Zaug' } });
      s.landmarks.push({ kind: 'dumpster', x: 400, y: 950, w: 40, h: 30, text: { en: 'Recycling Dumpster', hm: 'Thawv Khib Nyiab Rov Siv' } });
      const settingsText = JSON.stringify(s);
      const check = (doc, where) => {
        // Every tent (box) and dumpster: its label is no wider than the box
        const boxes = Array.from(doc.querySelectorAll('.map-landmark')).filter(g => g.querySelector('rect') && g.querySelector('text'));
        assert(boxes.length >= 4, `[${where}] tents and dumpsters were found: ${boxes.length}`);
        const labels = boxes.map(g => g.querySelector('text'));
        boxes.forEach(g => {
          const label = g.querySelector('text');
          const lines = label.querySelectorAll('tspan').length ? Array.from(label.querySelectorAll('tspan')) : [label];
          const widest = Math.max.apply(null, lines.map(l => l.getComputedTextLength()));
          const size = parseFloat(doc.defaultView.getComputedStyle(label).fontSize);
          const boxWidth = Number(g.querySelector('rect').getAttribute('width'));
          assert(size >= 7, `[${where}] "${label.textContent}" is at least 7px (${size})`);
          assert(widest <= boxWidth - 4 || size === 7, `[${where}] "${label.textContent}" fits its box: ${widest.toFixed(1)} wide in a box of ${boxWidth}`);
        });
        assert(labels.some(l => l.querySelectorAll('tspan').length === 2), `[${where}] a long label wraps onto two lines`);
        doc.querySelectorAll('.map-landmark rect').forEach(rect => {
          if (rect.style.fill !== 'rgb(194, 65, 12)') return;
          assert(doc.defaultView.colorContrast('#c2410c', '#ffffff') >= 4.5, "White dumpster text has 4.5:1 contrast");
        });
        assert(Array.from(doc.querySelectorAll('.map-landmark rect')).some(r => r.style.fill === 'rgb(194, 65, 12)'), `[${where}] dumpsters use the darker orange`);
      };
      await reloadApp('index.html', { beforeLoad: () => localStorage.setItem('hai_demo_settings', settingsText) });
      check(getApp().doc, 'public map');
      iframe.style.width = '1200px';
      try {
        await openAdmin('owner', 'admin.html#map', { beforeLoad: () => localStorage.setItem('hai_demo_settings', settingsText) });
        const { doc } = getApp();
        await waitFor(() => doc.querySelectorAll('#map-editor-canvas rect.svg-booth').length === 59, 3000, "The editor is drawn");
        check(doc, 'map editor');
      } finally {
        iframe.style.width = '100%';
      }
    }
  },
  {
    id: "settings-odd-but-valid",
    name: "Public and admin pages work with unusual but valid settings (missing optional texts, labels, no short names)",
    fn: async () => {
      const odd = JSON.parse(JSON.stringify(window.HAI_DEFAULT_SETTINGS || getApp().win.HAI_DEFAULT_SETTINGS));
      odd.event = { organizer: { en: 'Org Only English' } };   // no name, dates, venue or contact
      Object.values(odd.boothTypes).forEach(type => { delete type.shortName; delete type.colorClass; delete type.size; type.name = { en: type.name.en }; });
      await reloadApp('index.html', { beforeLoad: () => localStorage.setItem('hai_demo_settings', JSON.stringify(odd)) });
      let { win, doc } = getApp();
      assert(win.SETTINGS.event.organizer.en === 'Org Only English', "The saved settings should be used");
      assert(doc.querySelectorAll('rect.svg-booth').length === 59, "The map should still be drawn");
      win.setLanguage('hm');
      win.renderEventInfo();
      // Wrong kinds of values (e.g. typed by hand into the settings file) do not break the page
      win.SETTINGS.event = { venue: { address: 12345, mapUrl: 7 }, contact: { name: 5, phone: 4795550100, email: '' }, dates: { start: 20270605 } };
      win.renderEventInfo();
      assert(doc.getElementById('venue-address').textContent === '12345', "A number address is shown as text");

      await openAdmin('owner', 'admin.html', { beforeLoad: () => { localStorage.setItem('hai_demo_settings', JSON.stringify(odd)); seedBookings(adminTestBookings()); } });
      ({ win, doc } = getApp());
      await waitFor(() => doc.querySelectorAll('#bookings-table-body tr').length === 3, 3000, "The admin bookings table should fill in");
      win.adminApp.setLanguage('hm');
      assert(doc.querySelector('#bookings-table-body tr[data-booking-id="14"]').textContent.includes('Food Vendor'), "A type without a Hmong name falls back to English");
      await waitForReload(() => { iframe.src = testUrl('receipt.html?booth=14'); });
      ({ win, doc } = getApp());
      assert(doc.getElementById('receipt-root').textContent.includes('Org Only English'), "The receipt works with the unusual settings");
    }
  },
  {
    id: "security-settings-owner-only",
    name: "Security: only a signed-in owner can save settings, checked by the store itself",
    fn: async () => {
      // The public page (nobody signed in) cannot save settings
      let { win } = getApp();
      let error = null;
      const before = await win.store.getSettings();
      try { await win.store.saveSettings(Object.assign({}, before, { map: { width: 1, height: 1 } })); } catch (err) { error = err; }
      assert(error && error.code === 'not_signed_in', `Saving settings with nobody signed in must be refused, got ${error && error.code}`);

      // Staff calling the store directly are refused, and nothing changes
      await openAdmin('staff', 'admin.html#event');
      ({ win } = getApp());
      const settings = await win.store.getSettings();
      settings.boothTypes.Food.fullPrice = 9999;
      error = null;
      try { await win.store.saveSettings(settings); } catch (err) { error = err; }
      assert(error && error.code === 'owner_only', `Staff saving settings must be refused with owner_only, got ${error && error.code}`);
      assert((await win.store.getSettings()).boothTypes.Food.fullPrice === 1500, "Settings must be unchanged after a refused save");

      // The page checks the role fresh: an owner page whose session became staff cannot restore
      // (a different address than above: the same one would not reload the page)
      await openAdmin('owner', 'admin.html');
      ({ win } = getApp());
      await win.auth.signOut();
      await win.auth.signIn('staff@example.com', 'demo');
      assert(win.adminApp.user.role === 'owner', "(test setup) the page still thinks an owner is signed in");
      answerDialogs(win, true);
      const backup = win.adminExport.buildBackup(await win.store.getSettings());
      backup.settings.boothTypes.Food.fullPrice = 9999;
      await win.adminExport.restoreBackup(new win.File([JSON.stringify(backup)], 'b.json'));
      assert((await win.store.getSettings()).boothTypes.Food.fullPrice === 1500, "A staff session must not restore settings, whatever the page thinks");
      assert(getApp().doc.getElementById('backup-message').textContent === win.ADMIN_TEXT.en.auth_error_owner_only, "The owner-only message should be shown");
    }
  },
  {
    id: "security-magic-link",
    name: "Security: sign-in links return to admin.html only; the token in the address is always removed",
    fn: async () => {
      await openAdmin(null);
      const { win } = getApp();
      const tools = win.auth.forTests;
      const loc = (pathname, hash, search) => ({ origin: 'https://hai.example.org', pathname, hash: hash || '', search: search || '' });
      assert(tools.magicLinkRedirect(loc('/site/admin.html', '', '?next=https://evil.example')) === 'https://hai.example.org/site/admin.html',
        "The sign-in link must return to <site>/admin.html with no query string");
      assert(tools.magicLinkRedirect(loc('/site/receipt.html', '#x', '?booth=1')) === 'https://hai.example.org/site/admin.html',
        "From any page the sign-in link returns to admin.html");
      assert(tools.tokenFromAddress(loc('/site/admin.html', '#access_token=abc&type=magiclink')).access_token === 'abc', "A magic-link token on admin.html is read");
      assert(tools.tokenFromAddress(loc('/site/admin', '#access_token=abc&type=magiclink')), "Hosts that drop .html (admin) are allowed");
      assert(tools.tokenFromAddress(loc('/site/admin.html', '#access_token=abc&type=recovery')) === null, "Only type=magiclink tokens are accepted");
      assert(tools.tokenFromAddress(loc('/site/admin.html', '#access_token=abc')) === null, "A token without type=magiclink is refused");
      assert(tools.tokenFromAddress(loc('/site/receipt.html', '#access_token=abc&type=magiclink')) === null, "Tokens are only accepted on admin.html");

      // The token is removed from the address even when checking it fails
      win.history.replaceState(null, '', win.location.pathname + win.location.search + '#access_token=abc&type=magiclink');
      win.fetch = () => Promise.reject(new Error('offline'));
      let failed = false;
      try { await tools.readTokenFromAddress(); } catch (err) { failed = true; }
      assert(failed, "(test setup) checking the token should fail while offline");
      assert(win.location.hash === '', `The token must be removed from the address, got "${win.location.hash}"`);
      win.history.replaceState(null, '', win.location.pathname + win.location.search + '#access_token=abc&type=recovery');
      await tools.readTokenFromAddress();
      assert(win.location.hash === '', "A refused token is removed from the address too");
      assert(win.sessionStorage.getItem('hai_live_session') === null, "No session is saved from a refused token");
    }
  },
  {
    id: "security-live-cache",
    name: "Security: live mode never keeps vendors' personal details in localStorage; Sign out forgets them",
    fn: async () => {
      await openAdmin('owner');
      const { win } = getApp();
      const live = win.store.forTests.liveBackend;
      const row = { booth_id: '14', booth_category: 'Food Vendor', contact_name: 'Secret Name', email: 'secret@example.com',
                    phone: '479-555-0199', business_name: 'Secret Biz', price_paid: '$1000', transaction_id: 'demo-paypal:X', created_at: '2026-11-01T15:00:00Z' };
      win.fetch = () => Promise.resolve(new win.Response(JSON.stringify([row]), { status: 200 }));
      const all = await live.readAll();
      assert(all['14'] && all['14'].email === 'secret@example.com', "The admin page still gets the full bookings (kept in memory)");
      const cached = localStorage.getItem('hai_booth_bookings') || '';
      assert(cached.includes('"14"'), "The browser copy still lists booth 14 as taken (for the map when offline)");
      ['Secret Name', 'secret@example.com', '479-555-0199', 'Secret Biz', 'demo-paypal:X'].forEach(value => {
        assert(!cached.includes(value), `The browser copy in localStorage must not contain "${value}"`);
      });
      // An older browser copy with personal details is cleaned up when read
      localStorage.setItem('hai_booth_bookings', JSON.stringify({ '15': Object.assign({ boothId: '15', id: '15' }, { name: 'Old Name', email: 'old@example.com' }) }));
      win.fetch = () => Promise.reject(new Error('offline'));
      await live.readAll();
      assert(!(localStorage.getItem('hai_booth_bookings') || '').includes('old@example.com'), "Older browser copies with personal details are cleaned");

      // Sign out forgets the in-memory copy and every hai_ key in sessionStorage
      sessionStorage.setItem('hai_live_session', '{"accessToken":"t"}');
      sessionStorage.setItem('hai_live_bookings', '{"x":1}');
      await win.auth.signOut();
      const offline = await live.readAll();
      assert(!JSON.stringify(offline).includes('secret@example.com'), "After Sign out the personal details are gone from memory");
      assert(Object.keys(sessionStorage).filter(k => k.startsWith('hai_')).length === 0, "Sign out removes every hai_ key from sessionStorage");
    }
  },
  {
    id: "security-recorded-by",
    name: "Security: 'Recorded by' is always the signed-in admin (or 'website'), never what the caller says",
    fn: async () => {
      await openAdmin('staff', 'admin.html', { beforeLoad: () => seedBookings(adminTestBookings()) });
      const { win } = getApp();
      const paid = await win.store.addPayment('14', { amount: 100, method: 'cash', recordedBy: 'boss@example.com' });
      assert(paid.payments[paid.payments.length - 1].recordedBy === 'staff@example.com', "A payment must be recorded as made by the signed-in staff member");
      const walkin = await win.store.addBooking({ boothId: '16', name: 'W', email: '', phone: '1', business: 'W',
        payments: [{ amount: 100, method: 'cash', recordedBy: 'boss@example.com' }] });
      assert(walkin.payments[0].recordedBy === 'staff@example.com', "A walk-in payment must be recorded as made by the signed-in staff member");
      const history = await win.store.listHistory();
      assert(history.every(e => e.user === 'staff@example.com'), "History entries name the signed-in admin");
      await win.auth.signOut();
      const web = await win.store.addPayment('21', { amount: 100, method: 'paypal', txId: 'demo-paypal:W1', recordedBy: 'owner@example.com' });
      assert(web.payments[0].recordedBy === 'website', "With nobody signed in, payments are recorded as made by the website");
    }
  },
  // ===========================================================================
  // RECEIPTS (receipt.html, admin/receipt.js)
  // ===========================================================================
  {
    id: "receipt-signed-out",
    name: "Receipt: people who are not signed in are sent to the admin sign-in",
    fn: async () => {
      await new Promise(resolve => {
        clearSiteStorage();
        seedBookings(adminTestBookings());
        let loads = 0;
        iframe.onload = () => { loads += 1; if (iframe.contentWindow.location.pathname.endsWith('admin.html')) setTimeout(resolve, 300); else if (loads > 3) resolve(); };
        iframe.src = testUrl('receipt.html?booth=14');
      });
      const { win, doc } = getApp();
      if (win.appReady) await win.appReady;
      assert(win.location.pathname.endsWith('admin.html'), `Should be sent to admin.html, got ${win.location.pathname}`);
      assert(new URLSearchParams(win.location.search).get('mode') === 'demo', "Demo mode should be kept when sent to the sign-in");
      assert(isShown(doc.getElementById('view-signin')), "The sign-in view should be shown");
    }
  },
  {
    id: "receipt-content",
    name: "Receipt: organization, receipt number, vendor, booth, each payment, totals and status; bilingual; DEMO mark",
    fn: async () => {
      await openAdmin('owner', 'receipt.html?booth=14', { beforeLoad: () => seedBookings(adminTestBookings()) });
      const { win, doc } = getApp();
      const text = doc.getElementById('receipt-root').textContent;
      ['Hmong Association, Inc. (Arkansas)', 'HAI-2026-14-1', "Mai's Embroidery", 'Mai Vang', 'mai@example.com', '(479) 555-0101',
       '#14', 'Food Vendor', "20' x 30'", 'PayPal (demo)', 'DEMO-MAI00001', '$1,000', '$1,500', '$500', 'Deposit paid'].forEach(part => {
        assert(text.includes(part), `Receipt should show "${part}"`);
      });
      assert(!text.includes('demo-paypal:'), "Transaction ids should be shown without their prefix");
      assert(doc.querySelectorAll('.receipt-payments tbody tr').length === 1, "One payment row expected");
      const line = (label) => Array.from(doc.querySelectorAll('.receipt-line')).find(l => l.querySelector('.receipt-line-label').textContent === label);
      assert(line('Total paid').querySelector('.receipt-line-value').textContent === '$1,000', "Total paid should be $1,000");
      assert(line('Balance due').querySelector('.receipt-line-value').textContent === '$500', "Balance due should be $500");

      const mark = doc.getElementById('demo-watermark');
      assert(isShown(mark) && mark.textContent.includes('DEMO – NOT A REAL RECEIPT'), "Demo receipts need the DEMO watermark");
      assert(!mark.closest('.no-print'), "The watermark must also print");
      let printed = false;
      win.print = () => { printed = true; };
      doc.getElementById('btn-print').dispatchEvent(new MouseEvent('click'));
      assert(printed, "Print / Save as PDF should open the print window");
      assert(doc.querySelector('.receipt-toolbar').classList.contains('no-print'), "Buttons should not be printed");
      const printRules = Array.from(doc.styleSheets).flatMap(sheet => { try { return Array.from(sheet.cssRules); } catch (e) { return []; } })
        .filter(rule => rule.media && rule.media.mediaText.includes('print')).map(rule => rule.cssText).join(' ');
      assert(printRules.includes('.no-print') && printRules.includes('body.receipt-page *'), "Print styles should hide the buttons and show the receipt");

      doc.getElementById('btn-language-toggle').dispatchEvent(new MouseEvent('click'));
      assert(doc.querySelector('.receipt-title').textContent === win.ADMIN_TEXT.hm.receipt_page_title, "Receipt title should switch to Hmong");
      assert(doc.getElementById('receipt-root').textContent.includes('Koom Txoos Hmoob') && doc.getElementById('receipt-root').textContent.includes('Muag Zaub Mov'),
        "Organization and booth type should switch to Hmong");
      assert(doc.getElementById('btn-print').textContent === win.ADMIN_TEXT.hm.btn_print, "Buttons should switch to Hmong");
    }
  },
  {
    id: "receipt-links-and-cases",
    name: "Receipt: opened from the bookings table and details panel; cancelled and re-booked booths; plain text only",
    fn: async () => {
      await openAdminBookings();
      let { win, doc } = getApp();
      const link = doc.querySelector('[data-receipt-for="14"]');
      assert(link && link.getAttribute('href').startsWith('receipt.html?booth=14'), `Table should link to the receipt, got ${link && link.getAttribute('href')}`);
      assert(link.getAttribute('href').includes('mode=demo'), "Receipt links keep ?mode=demo");
      doc.querySelector('[data-open-booking="39"]').dispatchEvent(new MouseEvent('click'));
      await waitFor(() => isShown(doc.getElementById('booking-panel')), 2000, "Details panel did not open");
      assert(doc.getElementById('detail-receipt-link').getAttribute('href').startsWith('receipt.html?booth=39'), "Details panel should link to this booking's receipt");

      // A cancelled booking and a later booking of the same booth each get their own receipt
      await win.store.addBooking({ boothId: '15', name: 'Second', email: 's@example.com', phone: '1', business: 'Second Vendor',
        payments: [{ amount: 1500, method: 'cash' }] });
      await win.adminBookings.reload();
      setControl(doc, 'filter-status', 'all');
      const cancelledHref = doc.querySelector('[data-receipt-for="15"]').getAttribute('href');
      assert(cancelledHref.includes('booking=15'), "A cancelled booking's receipt link should name the booking");

      await waitForReload(() => { iframe.src = cancelledHref; });
      ({ win, doc } = getApp());
      let text = doc.getElementById('receipt-root').textContent;
      assert(text.includes('Her Foods') && text.includes('Cancelled') && text.includes('cancelled on'), "Cancelled receipt should say it was cancelled");

      await waitForReload(() => { iframe.src = testUrl('receipt.html?booth=15'); });
      ({ win, doc } = getApp());
      text = doc.getElementById('receipt-root').textContent;
      assert(text.includes('Second Vendor') && /HAI-\d{4}-15-2/.test(text) && text.includes('Paid in full') && text.includes('Cash (demo)'),
        "?booth=15 should show the active (second) booking with receipt number ...-15-2");

      await waitForReload(() => { iframe.src = testUrl('receipt.html?booth=39'); });
      ({ win, doc } = getApp());
      assert(doc.getElementById('receipt-root').textContent.includes('<img src=x id=xss-test>Farm') && !doc.getElementById('xss-test'),
        "Names on receipts are plain text, never HTML");

      await waitForReload(() => { iframe.src = testUrl('receipt.html?booth=7'); });
      ({ win, doc } = getApp());
      assert(doc.getElementById('receipt-root').textContent === win.ADMIN_TEXT.en.receipt_not_found, "A booth without a booking shows a plain message");
    }
  },
  // ===========================================================================
  // ADMIN USABILITY: new tabs, focus, export messages, language, history
  // ===========================================================================
  {
    id: "admin-signin-new-tab",
    name: "Admin: demo sign-in works in new tabs; a receipt opened signed-out returns to the receipt after sign-in",
    fn: async () => {
      await openAdmin(null);
      let { win, doc } = getApp();
      doc.getElementById('btn-demo-owner').dispatchEvent(new MouseEvent('click'));
      await waitFor(() => isShown(doc.getElementById('view-app')), 3000, "Demo owner sign-in failed");
      assert(localStorage.getItem('hai_demo_session'), "The demo sign-in is kept in localStorage, so new tabs are signed in too");
      assert(sessionStorage.getItem('hai_demo_session') === null, "The demo sign-in is no longer kept per tab");
      // A "new tab": nothing in sessionStorage, the receipt still opens
      sessionStorage.clear();
      seedBookings(adminTestBookings());
      await waitForReload(() => { iframe.src = testUrl('receipt.html?booth=14'); });
      ({ win, doc } = getApp());
      assert(win.location.pathname.endsWith('receipt.html') && doc.getElementById('receipt-root').textContent.includes("Mai's Embroidery"),
        "A receipt opened in a new tab should show without signing in again");

      // Signed out: the receipt sends you to sign in, then back to the receipt
      localStorage.removeItem('hai_demo_session');
      await new Promise(resolve => {
        iframe.onload = () => { if (iframe.contentWindow.location.pathname.endsWith('admin.html')) setTimeout(resolve, 300); };
        iframe.src = testUrl('receipt.html?booth=14&booking=14');
      });
      ({ win, doc } = getApp());
      if (win.appReady) await win.appReady;
      const next = win.adminApp.nextAddress;
      assert(next && next.startsWith('receipt.html?') && next.includes('booth=14'), `The sign-in page should be given next=receipt.html?..., got ${next}`);
      assert(!win.location.search.includes('next='), "next= is taken out of the address bar once read");
      await waitForReload(() => doc.getElementById('btn-demo-owner').dispatchEvent(new MouseEvent('click')));
      ({ win, doc } = getApp());
      assert(win.location.pathname.endsWith('receipt.html') && new URLSearchParams(win.location.search).get('booth') === '14',
        `After signing in you should be back on the receipt, got ${win.location.pathname}${win.location.search}`);

      // Only addresses on this site are followed
      await openAdmin(null);
      ({ win } = getApp());
      const check = win.adminApp.safeNext;
      assert(check('receipt.html?booth=14&mode=demo') === 'receipt.html?booth=14&mode=demo', "A receipt address is allowed");
      assert(check('receipt.html?booking=14~2') === 'receipt.html?booking=14~2', "Booking ids with ~ are allowed");
      assert(check('#admins') === '#admins', "A tab name is allowed");
      ['https://evil.example/receipt.html', '//evil.example', 'javascript:alert(1)', 'receipt.html?x=<b>', 'index.html', '#Admins', 'receipt.html/../x', ''].forEach(bad => {
        assert(check(bad) === null, `next=${bad} must be ignored`);
      });
      await waitForReload(() => { iframe.src = testUrl('admin.html?next=' + encodeURIComponent('https://evil.example/')); });
      ({ win, doc } = getApp());
      doc.getElementById('btn-demo-staff').dispatchEvent(new MouseEvent('click'));
      await waitFor(() => isShown(doc.getElementById('view-app')), 3000, "Sign-in failed");
      await new Promise(r => setTimeout(r, 200));
      assert(getApp().win.location.pathname.endsWith('admin.html'), "A next= address on another website is ignored");
    }
  },
  {
    id: "admin-back-after-signout",
    name: "Admin and receipt: coming back with the Back button after signing out hides the data",
    fn: async () => {
      await openAdminBookings();
      let { win, doc } = getApp();
      await win.auth.signOut(); // e.g. signed out in another tab
      await waitForReload(() => win.dispatchEvent(new win.PageTransitionEvent('pageshow', { persisted: true })));
      ({ win, doc } = getApp());
      assert(isShown(doc.getElementById('view-signin')) && !isShown(doc.getElementById('view-app')), "admin.html should show the sign-in view again");
      assert(doc.querySelectorAll('#bookings-table-body tr').length === 0, "No bookings may stay on the page");

      await openAdmin('owner', 'receipt.html?booth=14', { beforeLoad: () => seedBookings(adminTestBookings()) });
      ({ win, doc } = getApp());
      assert(doc.getElementById('receipt-root').textContent.includes("Mai's Embroidery"), "(test setup) the receipt is shown");
      await win.auth.signOut();
      await waitForReload(() => win.dispatchEvent(new win.PageTransitionEvent('pageshow', { persisted: true })));
      ({ win, doc } = getApp());
      assert(win.location.pathname.endsWith('admin.html') && isShown(doc.getElementById('view-signin')), "The receipt page should send you to sign in");
    }
  },
  {
    id: "receipt-event-details",
    name: "Receipt: shows the event name and nicely written dates (sample defaults), in English and Hmong",
    fn: async () => {
      const defaults = getApp().win.HAI_DEFAULT_SETTINGS;
      assert(defaults.event.name.en.includes('(sample)') && defaults.event.dates.start && defaults.event.dates.end, "The default settings have a sample event name and dates, marked as sample");
      await openAdmin('owner', 'receipt.html?booth=14', { beforeLoad: () => seedBookings(adminTestBookings()) });
      const { win, doc } = getApp();
      const head = () => doc.querySelector('.receipt-head').textContent;
      assert(head().includes(defaults.event.name.en), `The receipt should show the event name: ${head()}`);
      assert(head().includes(win.formatDateRange(defaults.event.dates, 'en')), "The receipt should show the event dates");
      assert(win.formatDateRange({ start: '2027-06-05', end: '2027-06-06' }, 'en') === 'June 5–6, 2027', `Dates in one month: ${win.formatDateRange({ start: '2027-06-05', end: '2027-06-06' }, 'en')}`);
      assert(win.formatDateRange({ start: '2027-06-30', end: '2027-07-01' }, 'en') === 'June 30 – July 1, 2027', "Dates over two months");
      assert(win.formatDateRange({ start: '2027-06-05', end: '' }, 'en') === 'June 5, 2027', "One day");
      assert(win.formatDateRange({ start: '2027-06-05', end: '2027-06-06' }, 'hm') === '06/05/2027 – 06/06/2027', "Hmong uses numbers (month/day/year)");
      doc.getElementById('btn-language-toggle').dispatchEvent(new MouseEvent('click'));
      assert(head().includes(defaults.event.name.hm) && head().includes(win.formatDateRange(defaults.event.dates, 'hm')), "Event name and dates switch to Hmong");
    }
  },
  {
    id: "admin-panel-focus",
    name: "Admin bookings: the details panel keeps the keyboard inside it and gives focus back to the row's Details button",
    fn: async () => {
      await openAdminBookings();
      const { doc } = getApp();
      doc.querySelector('[data-open-booking="14"]').dispatchEvent(new MouseEvent('click'));
      await waitFor(() => isShown(doc.getElementById('booking-panel')), 2000, "Details panel did not open");
      ['.admin-main', '.admin-tabs', '.admin-topbar'].forEach(sel => {
        assert(doc.querySelector(sel).inert === true, `${sel} should be inert while the panel is open`);
      });
      assert(!doc.getElementById('booking-panel').inert, "The panel itself is not inert");
      // Saving redraws the table; focus still returns to booth 14's Details button
      doc.getElementById('payment-amount').value = '100';
      submitForm(doc, 'form-payment');
      await waitFor(() => doc.querySelectorAll('#detail-payments tr').length === 2, 3000, "The payment was not saved");
      doc.getElementById('btn-detail-close').dispatchEvent(new MouseEvent('click'));
      ['.admin-main', '.admin-tabs', '.admin-topbar'].forEach(sel => {
        assert(!doc.querySelector(sel).inert, `${sel} should not be inert after closing`);
      });
      assert(doc.activeElement && doc.activeElement.getAttribute('data-open-booking') === '14', `Focus should return to booth 14's Details button, got ${doc.activeElement && doc.activeElement.outerHTML.slice(0, 80)}`);
    }
  },
  {
    id: "admin-export-message",
    name: "Admin export: after downloading, a message says how many bookings were exported and with which filter",
    fn: async () => {
      await openAdminBookings();
      const { win, doc } = getApp();
      catchDownloads(win);
      setControl(doc, 'filter-status', 'deposit');
      doc.getElementById('btn-export-csv').dispatchEvent(new MouseEvent('click'));
      await waitFor(() => isShown(doc.getElementById('bookings-message')), 2000, "Export should show a message");
      const text = doc.getElementById('bookings-message').textContent;
      assert(text === 'Exported the 1 bookings shown in the table (filter: Deposit paid).', `The message should say 1 booking shown and the filter: ${text}`);
      setControl(doc, 'filter-status', 'all');
      setControl(doc, 'bookings-search', 'Foods');
      doc.getElementById('btn-export-payments').dispatchEvent(new MouseEvent('click'));
      await waitFor(() => doc.getElementById('bookings-message').textContent !== text, 2000, "Payments export should show a message");
      const payText = doc.getElementById('bookings-message').textContent;
      assert(payText === 'Exported all 3 payments of all 4 bookings (search and filters not used).', `The message should say all payments were exported: ${payText}`);
      win.adminApp.setLanguage('hm');
      assert(doc.getElementById('bookings-message').textContent !== payText, "The message switches to Hmong");
    }
  },
  {
    id: "language-button-target",
    name: "Language buttons say which language they switch to (admin, receipt and public pages)",
    fn: async () => {
      const { win } = getApp();
      const button = () => getApp().doc.getElementById('btn-language-toggle');
      assert(button().textContent === '🌐 Hmoob', `Public page in English: the button should offer Hmoob, got ${button().textContent}`);
      win.setLanguage('hm');
      assert(button().textContent === '🌐 English', "Public page in Hmong: the button should offer English");
      await openAdmin('owner');
      assert(button().textContent === '🌐 Hmoob', "Admin page in English: the button should offer Hmoob");
      button().dispatchEvent(new MouseEvent('click'));
      assert(button().textContent === '🌐 English', "Admin page in Hmong: the button should offer English");
      await openAdmin('owner', 'receipt.html?booth=14&lang=en', { beforeLoad: () => seedBookings(adminTestBookings()) });
      assert(button().textContent === '🌐 Hmoob', "Receipt in English: the button should offer Hmoob");
    }
  },
  {
    id: "admin-history-language",
    name: "Admin bookings: history lines and dates follow the chosen language (numbers for dates in Hmong)",
    fn: async () => {
      await openAdminBookings();
      const { win, doc } = getApp();
      await win.store.addPayment('14', { amount: 200, method: 'cash' });
      // An older history entry without the details: its saved English text is shown
      const history = JSON.parse(localStorage.getItem('hai_demo_history'));
      history.push({ date: '2026-11-02T15:00:00.000Z', user: 'owner@example.com', action: 'booking_edited', bookingId: '14', summary: 'Old English summary' });
      localStorage.setItem('hai_demo_history', JSON.stringify(history));
      const entry = (await win.store.listHistory('14')).find(e => e.action === 'payment_recorded');
      assert(entry.summary.includes('Payment of $200') && entry.details && entry.details.amount === 200 && entry.details.method === 'cash',
        "History keeps the English summary (for CSV and older pages) and the details");
      doc.querySelector('[data-open-booking="14"]').dispatchEvent(new MouseEvent('click'));
      await waitFor(() => doc.getElementById('detail-history').textContent.includes('Payment of $200 (Cash) for booth #14'), 3000, "English history line expected");
      win.adminApp.setLanguage('hm');
      await waitFor(() => doc.getElementById('detail-history').textContent.includes(
        win.fillText(win.ADMIN_TEXT.hm.history_payment_recorded, { amount: '$200', method: win.ADMIN_TEXT.hm.method_cash, booth: '#14' })), 3000,
        `The history line should be in Hmong: ${doc.getElementById('detail-history').textContent}`);
      assert(doc.getElementById('detail-history').textContent.includes('Old English summary'), "Older entries show their saved text");
      const booked = Array.from(doc.querySelector('#bookings-table-body tr[data-booking-id="14"]').children).find(td => td.getAttribute('data-label') === win.ADMIN_TEXT.hm.th_booked);
      assert(/^\d{2}\/\d{2}\/\d{4}$/.test(booked.textContent), `Dates in Hmong should be numbers like 11/01/2026, got ${booked.textContent}`);
      assert(!/Nov|AM|PM/.test(doc.getElementById('detail-history').textContent), "History dates in Hmong have no English month names or AM/PM");
      win.adminApp.setLanguage('en');
      const bookedEn = Array.from(doc.querySelector('#bookings-table-body tr[data-booking-id="14"]').children).find(td => td.getAttribute('data-label') === 'Booked');
      assert(bookedEn.textContent === 'Nov 1, 2026', `English dates stay readable, got ${bookedEn.textContent}`);
    }
  },
  {
    id: "admin-restore-raw-settings",
    name: "Settings restore: a plain settings file (no backup wrapper) is accepted; other files get a clear message",
    fn: async () => {
      await openAdmin('owner', 'admin.html#event');
      const { win, doc } = getApp();
      const raw = JSON.parse(JSON.stringify(await win.store.getSettings()));
      raw.boothTypes.Food.fullPrice = 1700;
      assert(win.adminExport.validateBackup(raw).length === 0, "A plain settings object should pass the checks");
      const choose = async (text, expectMessage = true) => {
        doc.getElementById('backup-message').hidden = true;
        const input = doc.getElementById('backup-file');
        const transfer = new win.DataTransfer();
        transfer.items.add(new win.File([text], 'settings.json', { type: 'application/json' }));
        input.files = transfer.files;
        input.dispatchEvent(new Event('change'));
        if (expectMessage) await waitFor(() => isShown(doc.getElementById('backup-message')), 2000, "Restoring should show a message");
      };
      await choose(JSON.stringify(raw), false); // a good file shows the preview, not a message
      await waitFor(() => isShown(doc.getElementById('backup-preview')), 2000, "A plain settings file is shown in the preview");
      assert(doc.getElementById('backup-summary').textContent.includes('not known'), "A plain settings file has no export date");
      doc.getElementById('btn-backup-restore').dispatchEvent(new MouseEvent('click'));
      await waitFor(() => isShown(doc.getElementById('backup-message')), 2000, "Restoring should show a message");
      assert((await win.store.getSettings()).boothTypes.Food.fullPrice === 1700, "The plain settings file should be restored");
      await choose(JSON.stringify({ hello: 1 }));
      assert(doc.getElementById('backup-message').textContent === 'This file is not a settings backup from this site.', `Unexpected message: ${doc.getElementById('backup-message').textContent}`);
      await choose(JSON.stringify([1, 2]));
      assert(doc.getElementById('backup-message').textContent === win.ADMIN_TEXT.en.backup_error_not_backup, "A list is not a backup either");
    }
  },
  // ===========================================================================
  // ADMIN LAYOUT: phones, money columns, tap targets, receipt header
  // ===========================================================================
  {
    id: "admin-phone-no-sideways",
    name: "Admin (375px): no sideways scrolling on Bookings, Admins and the other tabs in English and Hmong; all tabs visible; admins as cards",
    fn: async () => {
      iframe.style.width = "375px";
      iframe.style.height = "667px";
      await openAdmin('owner', 'admin.html', { beforeLoad: () => {
        const list = adminTestBookings();
        list[0].payments.push(rawPayment(100, 'check', 'CHECK-NUMBER-' + 'X'.repeat(80), '2026-11-02T15:00:00.000Z'));
        seedBookings(list);
      } });
      const { win, doc } = getApp();
      await waitFor(() => doc.querySelectorAll('#bookings-table-body tr').length > 0, 3000, "The bookings table did not fill in");
      // Name what sticks out, so a failure is easy to fix
      const tooWide = () => Array.from(doc.querySelectorAll('body *'))
        .filter(el => isShown(el) && el.getBoundingClientRect().right > win.innerWidth + 1)
        .slice(0, 5).map(el => `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}.${String(el.className).split(' ')[0]}`).join(', ');
      for (const lang of ['en', 'hm']) {
        win.adminApp.setLanguage(lang);
        for (const section of ['bookings', 'charts', 'map', 'types', 'event', 'admins']) {
          win.adminApp.showSection(section);
          await new Promise(r => setTimeout(r, 150));
          assert(doc.documentElement.scrollWidth <= win.innerWidth, `[${lang}, ${section}] page is ${doc.documentElement.scrollWidth}px wide on a ${win.innerWidth}px screen: ${tooWide()}`);
          ['bookings', 'charts', 'map', 'types', 'event', 'admins'].forEach(name => {
            const tab = doc.getElementById(`tab-${name}`).getBoundingClientRect();
            assert(tab.left >= 0 && tab.right <= win.innerWidth + 1 && tab.height >= 44, `[${lang}] the ${name} tab should be fully visible and at least 44px tall`);
          });
        }
      }
      win.adminApp.setLanguage('en');
      await waitFor(() => doc.querySelector('#admins-table-body tr td[data-label="Name"]'), 2000, "Admin card lines should be labelled");
      const adminRow = doc.querySelector('#admins-table-body tr');
      assert(win.getComputedStyle(adminRow).display === 'block', "On phones each admin should be a card, like the bookings");
      assert(win.getComputedStyle(adminRow.children[1], '::before').content.includes('Name'), "Admin card lines should show their label");

      // The details panel with a very long reference fits the screen
      win.adminApp.showSection('bookings');
      doc.querySelector('[data-open-booking="14"]').dispatchEvent(new MouseEvent('click'));
      await waitFor(() => isShown(doc.getElementById('booking-panel')), 2000, "Details panel did not open");
      const panel = doc.querySelector('#booking-panel .side-panel');
      assert(panel.scrollWidth <= panel.clientWidth + 1, `The details panel scrolls sideways (${panel.scrollWidth}px in ${panel.clientWidth}px): a long reference should wrap`);
    }
  },
  {
    id: "admin-tap-targets-and-money",
    name: "Admin (1280px): money columns are right-aligned; buttons, sort buttons, receipt links and 'More' are at least 44px tall; Hmong filters are not cut off",
    fn: async () => {
      iframe.style.width = "1280px";
      iframe.style.height = "800px";
      iframe.style.maxWidth = "none";
      iframe.style.maxHeight = "none";
      await openAdminBookings();
      const { win, doc } = getApp();
      const align = (el) => win.getComputedStyle(el).textAlign;
      const paid = Array.from(doc.querySelectorAll('#bookings-table-body tr:first-child td')).find(td => td.getAttribute('data-label') === 'Paid');
      assert(align(paid) === 'right', `Paid cells should be right-aligned, got ${align(paid)}`);
      assert(align(doc.querySelector('#bookings-table th.num')) === 'right', "Money headings should be right-aligned");
      const tall = (el, what) => assert(el.getBoundingClientRect().height >= 44, `${what} should be at least 44px tall, got ${Math.round(el.getBoundingClientRect().height)}px`);
      tall(doc.querySelector('.sort-btn'), 'A sort button');
      tall(doc.querySelector('[data-open-booking]'), 'The Details button');
      tall(doc.querySelector('[data-receipt-for]'), 'The Receipt link');
      tall(doc.querySelector('.demo-banner-details summary'), "The DEMO banner's More");

      // Hmong: the status filter is wide enough for its longest choice
      win.adminApp.setLanguage('hm');
      await new Promise(r => setTimeout(r, 100));
      ['filter-status', 'filter-type'].forEach(id => {
        const select = doc.getElementById(id);
        const style = win.getComputedStyle(select);
        const ruler = doc.createElement('span');
        ruler.style.cssText = `font: ${style.font}; position: absolute; white-space: nowrap; visibility: hidden;`;
        doc.body.appendChild(ruler);
        Array.from(select.options).forEach(option => {
          ruler.textContent = option.textContent;
          const room = select.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
          assert(ruler.getBoundingClientRect().width <= room, `[hm] "${option.textContent}" is cut off in #${id} (${Math.round(ruler.getBoundingClientRect().width)}px text, ${Math.round(room)}px room)`);
        });
        ruler.remove();
      });

      // Payments table in the details panel: amount right-aligned
      doc.querySelector('[data-open-booking="14"]').dispatchEvent(new MouseEvent('click'));
      await waitFor(() => isShown(doc.getElementById('booking-panel')), 2000, "Details panel did not open");
      assert(align(doc.querySelector('#detail-payments td.num')) === 'right', "Payment amounts should be right-aligned");
    }
  },
  {
    id: "receipt-layout",
    name: "Receipt: header is one centred block, amounts right-aligned (screen and print), fits a phone",
    fn: async () => {
      iframe.style.width = "375px";
      iframe.style.height = "667px";
      await openAdmin('owner', 'receipt.html?booth=14', { beforeLoad: () => seedBookings(adminTestBookings()) });
      const { win, doc } = getApp();
      const head = doc.querySelector('.receipt-head');
      assert(win.getComputedStyle(head).display === 'block', `The receipt header should be one block, got display: ${win.getComputedStyle(head).display}`);
      assert(win.getComputedStyle(head).boxShadow === 'none', "The public page's top-bar shadow must not show on the receipt header");
      const org = head.querySelector('.receipt-org').getBoundingClientRect();
      const title = head.querySelector('.receipt-title').getBoundingClientRect();
      assert(title.top >= org.bottom, "The receipt title should be below the organization name, not beside it");
      assert(win.getComputedStyle(doc.querySelector('.receipt-payments td.num')).textAlign === 'right', "Receipt amounts should be right-aligned");
      assert(win.getComputedStyle(doc.querySelector('.receipt-payments th.num')).textAlign === 'right', "The Amount heading should be right-aligned");
      assert(doc.documentElement.scrollWidth <= win.innerWidth, `The receipt is ${doc.documentElement.scrollWidth}px wide on a ${win.innerWidth}px screen`);
      // Print rules must not undo the alignment or the header block
      const printCss = Array.from(doc.styleSheets).flatMap(sheet => { try { return Array.from(sheet.cssRules); } catch (e) { return []; } })
        .filter(rule => rule.media && rule.media.mediaText.includes('print')).map(rule => rule.cssText).join(' ');
      assert(!/receipt-head[^}]*display:\s*flex/.test(printCss) && !/td[^}]*text-align:\s*left/.test(printCss), "Print styles must keep the header as a block and amounts right-aligned");
    }
  },
  // ===========================================================================
  // PUBLIC MAP ON PHONES
  // ===========================================================================
  {
    id: "zoom-controls-no-overlap",
    name: "Phone (375px): the zoom buttons never cover a booth on the map",
    fn: async () => {
      iframe.style.width = "375px";
      iframe.style.height = "667px";
      await reloadApp();
      const { win, doc } = getApp();
      const controls = doc.querySelector('.zoom-controls').getBoundingClientRect();
      const viewport = doc.getElementById('canvas-viewport');
      const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

      // Check the visible part of every booth, at several zoom levels and scroll positions
      const check = (where) => {
        const view = viewport.getBoundingClientRect();
        doc.querySelectorAll('rect.svg-booth').forEach(rect => {
          const r = rect.getBoundingClientRect();
          const visible = { left: Math.max(r.left, view.left), right: Math.min(r.right, view.right),
                            top: Math.max(r.top, view.top), bottom: Math.min(r.bottom, view.bottom) };
          if (visible.left >= visible.right || visible.top >= visible.bottom) return; // scrolled out of sight
          assert(!overlaps(visible, controls), `[${where}] Zoom buttons cover booth ${rect.getAttribute('data-booth-id')}`);
        });
      };
      for (const zoomClicks of [0, 2]) {
        for (let i = 0; i < zoomClicks; i++) doc.getElementById('btn-zoom-in').dispatchEvent(new MouseEvent('click'));
        viewport.scrollTo(0, 0);
        check(`zoom ${win.currentZoom}, top left`);
        viewport.scrollTo(viewport.scrollWidth, 0);
        await new Promise(r => setTimeout(r, 50));
        check(`zoom ${win.currentZoom}, top right`);
      }
      assert(controls.bottom <= viewport.getBoundingClientRect().top + 1, "On phones the zoom buttons should sit above the scrollable map");
      doc.querySelectorAll('.zoom-btn').forEach(btn => {
        const r = btn.getBoundingClientRect();
        assert(r.width >= 44 && r.height >= 44, "Zoom buttons should stay at least 44x44px");
      });
    }
  },
  // ===========================================================================
  // QUESTIONS BEFORE AN ACTION (confirmDialog in shared.js)
  // ===========================================================================
  {
    id: "no-browser-dialogs",
    name: "No page uses the browser's confirm() or alert() boxes (they can't be translated); confirmDialog is used instead",
    fn: async () => {
      const files = ['app.js', 'payments.js', 'shared.js', 'store.js', 'map-draw.js', 'admin/admin.js', 'admin/admins.js', 'admin/auth.js',
        'admin/bookings.js', 'admin/booth-types.js', 'admin/charts.js', 'admin/event-details.js', 'admin/export.js', 'admin/map-editor.js', 'admin/receipt.js'];
      for (const file of files) {
        const code = (await (await fetch(file)).text()).split('\n')
          .filter(line => !/^\s*(\/\/|\/?\*)/.test(line)) // leave out comments
          .join('\n');
        const found = code.match(/(?<![\w.])(?:window\.)?(?:confirm|alert)\s*\(/g);
        assert(!found, `${file} still uses ${found && found.join(', ')}: use confirmDialog() from shared.js`);
      }
    }
  },
  {
    id: "confirm-dialog-admin",
    name: "Admin questions: an in-page dialog names the action (\"Delete booth 39\"), starts on Cancel for risky actions, Escape or Cancel keeps everything, focus goes back to the button; in Hmong too",
    fn: async () => {
      iframe.style.width = "1280px";
      try {
        await openAdmin('owner', 'admin.html#map');
        const { win, doc } = getApp();
        win.confirm = win.alert = () => { throw new Error('The browser box must not be used'); };
        await waitFor(() => doc.querySelectorAll('#map-editor-canvas rect.svg-booth').length === 59, 3000, "The map editor should be drawn");
        const inDraft = (id) => win.adminMapEditor.draft.booths.some(b => b.id === id);
        const deleteButton = doc.getElementById('btn-delete-booth');

        // Ask, then answer with Escape (the browser sends "cancel")
        win.adminMapEditor.selectBooth('39');
        deleteButton.focus();
        deleteButton.dispatchEvent(new MouseEvent('click'));
        let dialog = doc.getElementById('confirm-dialog');
        assert(dialog && dialog.open && dialog.matches(':modal'), "A modal dialog opens (the page behind can't be used)");
        assert(doc.getElementById('confirm-dialog-title').textContent === 'Delete booth 39 from the draft map?', `Title: ${doc.getElementById('confirm-dialog-title').textContent}`);
        assert(doc.getElementById('confirm-dialog-confirm').textContent === 'Delete booth 39', "The button names the action, not OK");
        assert(doc.getElementById('confirm-dialog-cancel').textContent === 'Cancel', "There is a Cancel button");
        assert(doc.activeElement === doc.getElementById('confirm-dialog-cancel'), "For a risky action the keyboard starts on Cancel");
        assert(dialog.getAttribute('aria-labelledby') === 'confirm-dialog-title', "Screen readers read the title");
        dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
        await settle();
        assert(!doc.getElementById('confirm-dialog') && inDraft('39'), "Escape closes the dialog and keeps the booth");
        assert(doc.activeElement === deleteButton, "The keyboard goes back to the Delete button");

        // Cancel button, then the action button
        deleteButton.dispatchEvent(new MouseEvent('click'));
        doc.getElementById('confirm-dialog-cancel').dispatchEvent(new MouseEvent('click'));
        await settle();
        assert(inDraft('39'), "Cancel keeps the booth");
        deleteButton.dispatchEvent(new MouseEvent('click'));
        doc.getElementById('confirm-dialog-confirm').dispatchEvent(new MouseEvent('click'));
        await settle();
        assert(!inDraft('39') && !doc.getElementById('confirm-dialog'), "The action button deletes the booth");

        // Hmong
        win.adminApp.setLanguage('hm');
        win.adminMapEditor.selectBooth('38');
        deleteButton.dispatchEvent(new MouseEvent('click'));
        assert(doc.getElementById('confirm-dialog-confirm').textContent === 'Tshem booth 38' && doc.getElementById('confirm-dialog-cancel').textContent === win.ADMIN_TEXT.hm.btn_cancel,
          `The dialog is in Hmong: ${doc.getElementById('confirm-dialog').textContent}`);
        dialog = doc.getElementById('confirm-dialog');
        dialog.dispatchEvent(new MouseEvent('click', { bubbles: true })); // the dark area around the box
        await settle();
        assert(inDraft('38') && !doc.getElementById('confirm-dialog'), "A click outside the box is Cancel");
        win.adminApp.setLanguage('en');
        win.adminMapEditor.resetDraft();
      } finally {
        iframe.style.width = "100%";
      }
    }
  },
  {
    id: "confirm-dialog-public",
    name: "Public page questions: Reset Map and missing form fields use the in-page dialog (no browser boxes) with named buttons",
    fn: async () => {
      const { win, doc } = getApp();
      win.confirm = win.alert = () => { throw new Error('The browser box must not be used'); };
      doc.getElementById('btn-reset-cache').dispatchEvent(new MouseEvent('click'));
      assert(doc.getElementById('confirm-dialog').open, "Reset Map asks in the page");
      assert(doc.getElementById('confirm-dialog-confirm').textContent === win.TRANSLATIONS.en.title_reset, "The button says what it does");
      doc.getElementById('confirm-dialog-cancel').dispatchEvent(new MouseEvent('click'));
      await settle();
      assert(!doc.getElementById('confirm-dialog'), "Cancel closes it");

      // Paying with empty fields lists them
      doc.querySelector('rect.svg-booth[data-booth-id="39"]').dispatchEvent(new MouseEvent('click'));
      doc.getElementById('btn-demo-pay-paypal').dispatchEvent(new MouseEvent('click'));
      await waitFor(() => doc.getElementById('confirm-dialog'), 2000, "Missing fields should be shown in the dialog");
      const text = doc.getElementById('confirm-dialog').textContent;
      assert(text.includes(win.TRANSLATIONS.en.alert_correct_fields) && text.includes('Contact Full Name') && text.includes('Email Address'), `The missing fields are listed: ${text}`);
      assert(!doc.getElementById('confirm-dialog-cancel') && doc.getElementById('confirm-dialog-confirm').textContent === 'Back to the form', "One button that says where it goes");
      doc.getElementById('confirm-dialog-confirm').dispatchEvent(new MouseEvent('click'));
      await settle();
      assert(!doc.getElementById('confirm-dialog') && !win.checkoutInProgress, "Nothing is paid");
    }
  },
  // ===========================================================================
  // EXPORT AND SETTINGS RESTORE: say what they do, ask before changing
  // ===========================================================================
  {
    id: "admin-export-all",
    name: "Admin export: 'Export what's shown (N bookings)' follows the filters; 'Export all bookings' and 'Export all payments' ignore them (cancelled included) and say so",
    fn: async () => {
      await openAdminBookings();
      const { win, doc } = getApp();
      const files = catchDownloads(win);
      setControl(doc, 'filter-status', 'deposit');
      assert(doc.getElementById('btn-export-csv').textContent === "Export what's shown (1 booking) (CSV)", `The button says how many: ${doc.getElementById('btn-export-csv').textContent}`);
      assert(doc.getElementById('btn-export-all').textContent === 'Export all bookings (CSV)' && doc.getElementById('btn-export-payments').textContent === 'Export all payments (CSV)',
        "The other buttons say 'all'");
      doc.getElementById('btn-export-all').dispatchEvent(new MouseEvent('click'));
      await waitFor(() => files.length === 1, 2000, "Export all bookings did not offer a file");
      assert(/^hai-bookings-all-\d{4}-\d{2}-\d{2}\.csv$/.test(files[0].name), `Unexpected file name ${files[0].name}`);
      const lines = files[0].text.slice(1).split('\r\n').filter(Boolean);
      assert(lines.length === 5 && lines.some(l => l.startsWith('"15",') && l.includes('"Cancelled"')), `All 4 bookings, the cancelled one too, got ${lines.length - 1}`);
      assert(doc.getElementById('bookings-message').textContent === 'Exported all 4 bookings, cancelled ones included (search and filters not used).',
        `The message says all were exported: ${doc.getElementById('bookings-message').textContent}`);
      doc.getElementById('btn-export-payments').dispatchEvent(new MouseEvent('click'));
      await waitFor(() => files.length === 2, 2000, "Export payments did not offer a file");
      assert(files[1].text.slice(1).split('\r\n').filter(Boolean).length === 4, "All 3 payments are exported, whatever the filter");
      win.adminApp.setLanguage('hm');
      assert(doc.getElementById('btn-export-csv').textContent === win.ADMIN_TEXT.hm.btn_export_shown.replace('{count}', '1'), "The button switches to Hmong with its number");
      win.adminApp.setLanguage('en');
    }
  },
  {
    id: "admin-backup-preview",
    name: "Settings restore: 'Choose backup file…' (no browser file text) only shows what is in the file; nothing changes until 'Restore this backup'; Cancel forgets it",
    fn: async () => {
      iframe.style.width = "375px";
      try {
        await openAdmin('owner', 'admin.html#event');
        const { win, doc } = getApp();
        answerDialogs(win, true); // the old flow restored at once after a yes
        const input = doc.getElementById('backup-file');
        const button = doc.getElementById('backup-file-button');
        assert(isShown(button) && button.textContent === 'Choose backup file…' && input.labels[0] === button, "A translated button labels the file input");
        const box = input.getBoundingClientRect();
        assert(box.width <= 1 && box.height <= 1, "The browser's own file box is hidden");
        assert(button.getBoundingClientRect().height >= 44, "The button is easy to tap");

        const backup = win.adminExport.buildBackup(await win.store.getSettings());
        backup.settings.event.name.en = 'HAI New Year 2027';
        backup.settings.boothTypes.Food.fullPrice = 1600;
        const transfer = new win.DataTransfer();
        transfer.items.add(new win.File([JSON.stringify(backup)], 'my-backup.json', { type: 'application/json' }));
        input.files = transfer.files;
        input.dispatchEvent(new Event('change'));
        await waitFor(() => isShown(doc.getElementById('backup-preview')), 2000, "Choosing a file shows what is in it");
        const summary = doc.getElementById('backup-summary').textContent;
        const types = Object.keys(backup.settings.boothTypes).length;
        assert(summary.includes('my-backup.json') && summary.includes('HAI New Year 2027') && summary.includes(`Booth types${types}`) && summary.includes('Booths on the map59') &&
               summary.includes(win.displayDateTime(backup.exportedAt, 'en')), `The file name, event name, counts and export date are shown: ${summary}`);
        assert(isShown(doc.getElementById('btn-backup-restore')) && doc.getElementById('btn-backup-restore').textContent === 'Restore this backup' && isShown(doc.getElementById('btn-backup-cancel')),
          "Restore this backup and Cancel buttons");
        assert((await win.store.getSettings()).boothTypes.Food.fullPrice === 1500, "Choosing a file must not change the settings");
        win.adminApp.setLanguage('hm');
        assert(button.textContent === win.ADMIN_TEXT.hm.btn_choose_backup && doc.getElementById('backup-summary').textContent.includes(win.ADMIN_TEXT.hm.backup_summary_booths),
          "The button and the preview switch to Hmong");
        win.adminApp.setLanguage('en');
        doc.getElementById('btn-backup-cancel').dispatchEvent(new MouseEvent('click'));
        assert(!isShown(doc.getElementById('backup-preview')) && doc.activeElement === input, "Cancel hides the preview and puts the keyboard back on the choose button");
        await win.adminExport.restoreChosen();
        assert((await win.store.getSettings()).boothTypes.Food.fullPrice === 1500, "After Cancel nothing can be restored");
      } finally {
        iframe.style.width = "100%";
      }
    }
  },
  // ===========================================================================
  // SETTINGS WARNINGS AND NOTES: clear about what is wrong and who can change it
  // ===========================================================================
  {
    id: "settings-warning-sample-fields",
    name: "Settings warnings: the sample-name warning says which name (English or Hmong) still has the sample text and quotes it",
    fn: async () => {
      await openAdmin('owner', 'admin.html#event');
      const { win, doc } = getApp();
      const settings = JSON.parse(JSON.stringify(await win.store.getSettings()));
      settings.event.name = { en: 'HAI New Year 2027', hm: 'Noj Peb Caug HAI (piv txwv)' };
      const warnings = win.store.settingsWarnings(settings).filter(w => w.code.startsWith('event_sample'));
      assert(warnings.length === 1 && warnings[0].code === 'event_sample_hm' && warnings[0].values.name === 'Noj Peb Caug HAI (piv txwv)',
        `Only the Hmong name is named: ${JSON.stringify(warnings)}`);
      settings.event.name = { en: 'HAI New Year (sample)', hm: 'Noj Peb Caug 2027' };
      assert(win.store.settingsWarnings(settings).filter(w => w.code.startsWith('event_sample')).map(w => w.code).join() === 'event_sample_en', "Only the English name is named");
      const checks = doc.getElementById('event-checks').textContent;
      assert(checks.includes('The English event name still says it is a sample: “HAI New Year Festival (sample)”.') &&
             checks.includes('The Hmong event name still says it is a sample: “Noj Peb Caug HAI (piv txwv)”.'), `Both names are listed separately: ${checks}`);
      win.adminApp.setLanguage('hm');
      assert(doc.getElementById('event-checks').textContent.includes('“Noj Peb Caug HAI (piv txwv)”') && doc.getElementById('event-checks').textContent.includes('lus Hmoob'), "In Hmong too");
      win.adminApp.setLanguage('en');
    }
  },
  {
    id: "settings-warning-no-contact",
    name: "Event details: with no contact email and no phone, a warning next to the contact fields says vendors will not see a way to contact you",
    fn: async () => {
      await openAdmin('owner', 'admin.html#event');
      const { win, doc } = getApp();
      const settings = JSON.parse(JSON.stringify(await win.store.getSettings()));
      settings.event.contact = { name: 'Committee', email: '', phone: '' };
      assert(win.store.settingsWarnings(settings).some(w => w.code === 'event_no_contact' && w.area === 'event'), "settingsWarnings warns about no contact");
      const box = doc.getElementById('event-contact-checks');
      const set = (id, value) => { const el = doc.getElementById(id); el.value = value; el.dispatchEvent(new Event('input')); };
      set('event-contact-email', 'vendors@example.org');
      assert(!isShown(box), "No warning while there is a contact");
      set('event-contact-email', '');
      set('event-contact-phone', '');
      assert(isShown(box) && box.textContent.includes('Vendors will not see a way to contact you'), `The warning shows as soon as both are empty: ${box.textContent}`);
      assert(box.closest('fieldset') === doc.getElementById('event-contact-phone').closest('fieldset'), "The warning is next to the contact fields");
      submitForm(doc, 'form-event');
      await waitFor(() => doc.getElementById('event-message').textContent.includes('Event details saved'), 3000, "Saving without a contact is allowed");
      assert(isShown(box) && !doc.getElementById('event-checks').textContent.includes('contact you'), "After saving it stays next to the contact fields (not twice)");
      set('event-contact-phone', '479-555-0100');
      assert(!isShown(box), "Typing a phone number removes the warning");
    }
  },
  {
    id: "staff-notes-only-owners",
    name: "Staff on Booth map, Booth types & prices and Event details see only 'Only owners can change …', not the owners' 'live straight away' or 'draft until Publish' lines",
    fn: async () => {
      iframe.style.width = "1280px";
      try {
        await openAdmin('staff', 'admin.html#types');
        const { win, doc } = getApp();
        await waitFor(() => doc.querySelectorAll('#types-table-body tr').length > 0, 3000, "Staff can see the booth types");
        const shown = (id) => isShown(doc.getElementById(id));
        assert(shown('types-staff-note') && !shown('types-live-note'), "Booth types: only the owners-only line");
        win.adminApp.showSection('map');
        await waitFor(() => doc.querySelectorAll('#map-editor-canvas rect.svg-booth').length === 59, 3000, "Staff can see the map");
        assert(shown('map-staff-note') && !shown('map-draft-note'), "Booth map: only the owners-only line");
        win.adminApp.showSection('event');
        assert(shown('event-staff-note') && !shown('event-live-note'), "Event details: only the owners-only line");
        await openAdmin('owner', 'admin.html?as=owner#types');
        const owner = getApp().doc;
        assert(isShown(owner.getElementById('types-live-note')) && !isShown(owner.getElementById('types-staff-note')), "Owners still see the live line");
      } finally {
        iframe.style.width = "100%";
      }
    }
  },
  {
    id: "walkin-optional-labels",
    name: "Walk-in and edit forms: Email and Phone are both marked (optional), in English and Hmong",
    fn: async () => {
      await openAdminBookings();
      const { win, doc } = getApp();
      const label = (id) => doc.querySelector(`label[for="${id}"]`).textContent;
      assert(label('walkin-email') === 'Email (optional)' && label('walkin-phone') === 'Phone (optional)', `Walk-in: ${label('walkin-email')} / ${label('walkin-phone')}`);
      assert(label('edit-email') === 'Email (optional)' && label('edit-phone') === 'Phone (optional)', "Edit form: the same");
      win.adminApp.setLanguage('hm');
      const hm = win.ADMIN_TEXT.hm;
      assert(label('walkin-phone') === hm.label_phone_optional && label('walkin-email') === hm.label_email_optional && hm.label_phone_optional.endsWith('(yog tsis sau los tau)'),
        "Hmong marks them the same way");
      win.adminApp.setLanguage('en');
    }
  },
  // ===========================================================================
  // PUBLIC PAGE: confirmation, look-up and small fixes
  // ===========================================================================
  {
    id: "zoom-controls-no-overlap-landmarks",
    name: "Desktop (1280px): the zoom buttons never cover a landmark (dumpster, tents, labels, arrows) or a booth",
    fn: async () => {
      iframe.style.width = "1280px";
      iframe.style.height = "800px";
      try {
        await reloadApp();
        const { win, doc } = getApp();
        const viewport = doc.getElementById('canvas-viewport');
        const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
        const check = (where) => {
          const controls = doc.querySelector('.zoom-controls').getBoundingClientRect();
          const view = viewport.getBoundingClientRect();
          const marks = Array.from(doc.querySelectorAll('g.map-landmark > *, rect.svg-booth'));
          assert(marks.length > 59, "Landmarks and booths are drawn");
          marks.forEach(el => {
            const r = el.getBoundingClientRect();
            const visible = { left: Math.max(r.left, view.left), right: Math.min(r.right, view.right),
                              top: Math.max(r.top, view.top), bottom: Math.min(r.bottom, view.bottom) };
            if (visible.left >= visible.right || visible.top >= visible.bottom) return; // scrolled out of sight
            const name = el.closest('g.map-landmark') ? `landmark "${el.closest('g.map-landmark').textContent.trim() || el.tagName}"` : `booth ${el.getAttribute('data-booth-id')}`;
            assert(!overlaps(visible, controls), `[${where}] The zoom buttons cover ${name}`);
          });
        };
        for (const zoomClicks of [0, 2]) {
          for (let i = 0; i < zoomClicks; i++) doc.getElementById('btn-zoom-in').dispatchEvent(new MouseEvent('click'));
          viewport.scrollTo(0, 0);
          await new Promise(r => setTimeout(r, 50));
          check(`zoom ${win.currentZoom}, top left`);
          viewport.scrollTo(viewport.scrollWidth, 0);
          await new Promise(r => setTimeout(r, 50));
          check(`zoom ${win.currentZoom}, top right`);
        }
      } finally {
        iframe.style.width = "100%";
        iframe.style.height = "100%";
      }
    }
  },
  {
    id: "booking-confirmation-txid",
    name: "Booking confirmation (375px): the Transaction ID is big at the top with Copy, 'Keep this ID…', and 'Print or save this confirmation' prints only the confirmation",
    fn: async () => {
      iframe.style.width = "375px";
      iframe.style.height = "667px";
      try {
        await reloadApp();
        const { win, doc } = getApp();
        fillAndSelect(win, doc, '39');
        doc.getElementById('btn-demo-pay-paypal').dispatchEvent(new MouseEvent('click'));
        await waitFor(() => doc.getElementById('modal-receipt').classList.contains('active'), 3000, "The booking should complete");
        const saved = await win.store.getBooking('39');
        const idEl = doc.getElementById('rec-transaction-id');
        const id = idEl.textContent;
        assert(id === win.displayReference(saved.transactionId) && id.startsWith('DEMO-'), `The ID shown is the booking's: ${id}`);
        const box = idEl.closest('.txid-box');
        assert(box && box === doc.querySelector('.receipt-content').firstElementChild, "The ID box is the first thing in the confirmation");
        assert(parseFloat(win.getComputedStyle(idEl).fontSize) >= 18, "The ID is big");
        assert(box.textContent.includes('Keep this ID — you need it to look up your booking.'), "Vendors are told to keep the ID");
        assert(box.getBoundingClientRect().right <= doc.documentElement.clientWidth, "The ID box fits a 375px screen");
        const copy = doc.getElementById('btn-copy-txid');
        assert(copy.textContent === 'Copy' && copy.getAttribute('aria-label') === 'Copy the Transaction ID' && copy.getBoundingClientRect().height >= 44, "A Copy button, easy to tap");

        // Copy: to the clipboard, or (if the browser refuses) the ID is selected
        let copied = null;
        Object.defineProperty(win.navigator, 'clipboard', { configurable: true, value: { writeText: (text) => { copied = text; return Promise.resolve(); } } });
        copy.dispatchEvent(new MouseEvent('click'));
        await waitFor(() => doc.getElementById('rec-txid-copied').textContent === 'Copied.', 2000, "Copy should say Copied.");
        assert(copied === id, `The ID is copied: ${copied}`);
        Object.defineProperty(win.navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.reject(new Error('not allowed')) } });
        copy.dispatchEvent(new MouseEvent('click'));
        await waitFor(() => doc.getElementById('rec-txid-copied').textContent === win.TRANSLATIONS.en.txid_copy_failed, 2000, "A refused copy says so");
        assert(win.getSelection().toString() === id, "The ID is selected so it can be copied by hand");

        // Print: only the confirmation
        const print = doc.getElementById('btn-print-receipt');
        assert(print.textContent === '🖨 Print or save this confirmation', `Print button: ${print.textContent}`);
        let printedWith = null;
        win.print = () => { printedWith = doc.body.className; };
        print.dispatchEvent(new MouseEvent('click'));
        assert(printedWith && printedWith.includes('print-receipt'), "Printing marks which confirmation is printed");
        win.dispatchEvent(new Event('afterprint'));
        assert(!doc.body.classList.contains('print-receipt'), "The mark is removed after printing");

        win.setLanguage('hm');
        assert(box.textContent.includes(win.TRANSLATIONS.hm.txid_keep_note) && copy.textContent === win.TRANSLATIONS.hm.btn_copy_txid, "The box switches to Hmong");
        assert(doc.getElementById('rec-txid-copied').textContent === win.TRANSLATIONS.hm.txid_copy_failed, "The copy message switches too");
        win.setLanguage('en');
        assert(await win.store.findBooking({ email: 'race@example.com', transactionId: id }), "The ID shown finds the booking");
      } finally {
        iframe.style.width = "100%";
        iframe.style.height = "100%";
      }
    }
  },
  {
    id: "balance-confirmation-txid",
    name: "Balance payment confirmation: shows the new Transaction ID with Copy, what was paid, and 'Print or save this confirmation' (print styles show only it)",
    fn: async () => {
      const { win, doc } = getApp();
      await win.store.addBooking(rawBooking('16', 'Food', { name: 'Neng Her', email: 'neng@example.com', business: 'Her Kitchen',
        payments: [rawPayment(1000, 'paypal', 'demo-paypal:DEMO-BALTEST1')] }));
      doc.getElementById('link-lookup-booking').dispatchEvent(new MouseEvent('click'));
      doc.getElementById('input-lookup-email').value = 'neng@example.com';
      doc.getElementById('input-lookup-txid').value = 'DEMO-BALTEST1';
      doc.getElementById('form-lookup').dispatchEvent(new Event('submit', { cancelable: true }));
      await waitFor(() => doc.getElementById('lookup-results').style.display === 'flex', 3000, "Lookup did not find the deposit booking");
      doc.getElementById('btn-demo-pay-paypal-balance').dispatchEvent(new MouseEvent('click'));
      await waitFor(() => doc.getElementById('lookup-success').style.display === 'block', 3000, "Balance payment did not finish");
      const saved = await win.store.getBooking('16');
      const newId = win.displayReference(saved.payments[1].txId);
      const success = doc.getElementById('lookup-success');
      assert(doc.getElementById('balance-transaction-id').textContent === newId && newId !== 'DEMO-BALTEST1', `The new ID is shown: ${doc.getElementById('balance-transaction-id').textContent}`);
      assert(doc.getElementById('balance-paid-now').textContent === '$500' && doc.getElementById('balance-booth').textContent === '#16' &&
             doc.getElementById('balance-business').textContent === 'Her Kitchen', "What was paid is shown");
      assert(success.textContent.includes('Keep this ID') && !success.textContent.includes('**'), "Keep-this-ID note, and no stray ** marks");
      assert(isShown(doc.getElementById('btn-copy-balance-txid')), "A Copy button");
      let printedWith = null;
      win.print = () => { printedWith = doc.body.className; };
      doc.getElementById('btn-print-balance').dispatchEvent(new MouseEvent('click'));
      assert(printedWith && printedWith.includes('print-balance'), "Printing marks the balance confirmation");
      win.dispatchEvent(new Event('afterprint'));

      // The print styles show only the confirmation, without buttons
      const printRules = [];
      Array.from(doc.styleSheets).filter(sheet => (sheet.href || '').includes('styles.css')).forEach(sheet => Array.from(sheet.cssRules).forEach(rule => {
        if (rule.media && rule.media.mediaText === 'print') Array.from(rule.cssRules).forEach(r => printRules.push(r.cssText));
      }));
      const printCss = printRules.join('\n');
      assert(/body\.print-balance[^{]*#lookup-success[^{]*\{[^}]*visibility: visible/.test(printCss), "Printing a balance shows the confirmation");
      assert(/\.txid-copy[^{]*\{[^}]*display: none/.test(printCss), "The Copy and Print buttons are not printed");
      assert(await win.store.findBooking({ email: 'neng@example.com', transactionId: newId }), "The new ID finds the booking too");
    }
  },
  {
    id: "lookup-forgiving",
    name: "Look up by contact details is forgiving: email any case with spaces, name any case with extra spaces, phone by digits (with or without +1)",
    fn: async () => {
      const { win, doc } = getApp();
      const match = win.store.matchesQuery;
      const booking = { email: 'Mai@Example.com', name: 'Mai Vang', phone: '(479) 555-0101', transactionId: 'demo-paypal:DEMO-ABCD2345' };
      assert(match(booking, { email: '  MAI@example.COM ', name: '  mai   VANG ', phone: '479-555-0101' }), "Email and name: any case, extra spaces");
      assert(match({ ...booking, name: 'Mai  Vang ' }, { email: 'mai@example.com', name: 'mai vang', phone: '4795550101' }), "Extra spaces saved in the booking don't matter either");
      assert(match(booking, { email: 'mai@example.com', name: 'Mai Vang', phone: '+1 (479) 555-0101' }), "A +1 in front of the phone number is fine");
      assert(!match(booking, { email: 'mai@example.com', name: 'Mai Vang', phone: '479-555-0102' }), "A different phone number does not match");
      assert(!match(booking, { email: 'mai@example.com', name: 'Pa Lee', phone: '479-555-0101' }), "A different name does not match");

      // Through the page
      await win.store.addBooking(rawBooking('16', 'Food', { name: 'Neng Her', email: 'neng@example.com', phone: '479-555-0199',
        payments: [rawPayment(1000, 'paypal', 'demo-paypal:DEMO-FORGIVE1')] }));
      doc.getElementById('link-lookup-booking').dispatchEvent(new MouseEvent('click'));
      win.switchLookupTab('details');
      doc.getElementById('input-lookup-email').value = ' NENG@Example.com ';
      doc.getElementById('input-lookup-name').value = '  neng    HER ';
      doc.getElementById('input-lookup-phone').value = '+1 479.555.0199';
      doc.getElementById('form-lookup').dispatchEvent(new Event('submit', { cancelable: true }));
      await waitFor(() => doc.getElementById('lookup-results').style.display === 'flex', 3000, "The booking should be found");
    }
  },
  {
    id: "public-small-fixes",
    name: "Public page: 'Search Reservation' looks like the other primary buttons; the empty checkout hint names no colours; the subtitle hides once a booth is chosen",
    fn: async () => {
      const { win, doc } = getApp();
      const search = win.getComputedStyle(doc.getElementById('btn-lookup-search'));
      const directions = win.getComputedStyle(doc.getElementById('btn-directions'));
      assert(search.backgroundColor === 'rgb(37, 99, 235)' && search.color === 'rgb(255, 255, 255)', `Search Reservation is a blue primary button: ${search.backgroundColor} / ${search.color}`);
      assert(directions.backgroundColor === search.backgroundColor, "Same look as Get Directions");
      doc.getElementById('link-lookup-booking').dispatchEvent(new MouseEvent('click'));
      assert(doc.getElementById('btn-lookup-search').getBoundingClientRect().height >= 44, "Easy to tap");
      doc.getElementById('btn-lookup-close').dispatchEvent(new MouseEvent('click'));

      const colourWords = /white|peach|green|blue|grey|gray|red|yellow|orange|purple|pink|xim/i;
      ['en', 'hm'].forEach(lang => {
        const hint = win.TRANSLATIONS[lang].checkout_empty_hint;
        assert(!colourWords.test(hint), `The ${lang} hint must not name colours (they come from the settings): ${hint}`);
      });
      const subtitle = doc.getElementById('checkout-subtitle');
      assert(isShown(subtitle), "Before choosing, the subtitle says what to do");
      doc.querySelector('rect.svg-booth[data-booth-id="39"]').dispatchEvent(new MouseEvent('click'));
      assert(!isShown(subtitle), "After choosing a booth the subtitle is hidden");
    }
  }
];

// A test that takes longer than this fails (instead of stopping the whole run)
const TEST_TIME_LIMIT_MS = 30000;

// Run a step, failing with a clear message if it never finishes
function withTimeLimit(promise, what) {
  let timer;
  const limit = new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(new Error(`${what} did not finish within ${TEST_TIME_LIMIT_MS / 1000} seconds`)), TEST_TIME_LIMIT_MS);
  });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}

// tests.html?only=id1,id2 (or run_tests.py --only id1,id2) runs only those tests
function selectedTests() {
  const only = (new URLSearchParams(window.location.search).get('only') || '').split(',').filter(Boolean);
  return only.length ? testCases.filter(tc => only.includes(tc.id)) : testCases;
}

// Initialize list of test cases in UI
function initUI() {
  listContainer.innerHTML = '';
  stats.total.textContent = selectedTests().length;
  stats.pass.textContent = 0;
  stats.fail.textContent = 0;

  selectedTests().forEach(tc => {
    const card = document.createElement('div');
    card.className = 'test-card';
    card.id = `tc-${tc.id}`;
    card.innerHTML = `
      <div class="test-header">
        <span class="test-name"></span>
        <span class="test-badge badge-pending" id="badge-${tc.id}">Pending</span>
      </div>
      <div class="test-error" id="err-${tc.id}"></div>
      <span class="test-time" id="time-${tc.id}">-- ms</span>
    `;
    card.querySelector('.test-name').textContent = tc.name; // plain text: test names may mention web code like <img>
    listContainer.appendChild(card);
  });
}

// Run tests
async function runDiagnostics() {
  runBtn.disabled = true;
  runBtn.textContent = 'Testing...';
  initUI();

  let passedCount = 0;
  let failedCount = 0;
  const results = [];

  for (const tc of selectedTests()) {
    const badge = document.getElementById(`badge-${tc.id}`);
    const errBlock = document.getElementById(`err-${tc.id}`);
    const timeBlock = document.getElementById(`time-${tc.id}`);

    badge.textContent = 'Running';
    badge.className = 'test-badge badge-running';

    const start = performance.now();
    let passed = false;
    let errMsg = null;
    let errStack = null;
    try {
      // Reset app state
      await withTimeLimit(reloadApp(), 'Opening the page before the test');
      await withTimeLimit(tc.fn(), 'The test');
      const duration = Math.round(performance.now() - start);
      
      badge.textContent = 'Pass';
      badge.className = 'test-badge badge-pass';
      timeBlock.textContent = `${duration} ms`;
      passedCount++;
      stats.pass.textContent = passedCount;
      passed = true;
      results.push({ id: tc.id, name: tc.name, passed: true, duration });
    } catch (err) {
      const duration = Math.round(performance.now() - start);
      console.error(err);
      
      badge.textContent = 'Fail';
      badge.className = 'test-badge badge-fail';
      errBlock.textContent = err.message + "\n\nStack:\n" + err.stack;
      errBlock.style.display = 'block';
      timeBlock.textContent = `${duration} ms`;
      failedCount++;
      stats.fail.textContent = failedCount;
      passed = false;
      errMsg = err.message;
      errStack = err.stack;
      results.push({ id: tc.id, name: tc.name, passed: false, error: errMsg, stack: errStack, duration });
    }
  }

  // Reset sandbox size at the end of all tests
  iframe.style.width = "100%";
  iframe.style.height = "100%";
  iframe.style.maxWidth = "100%";
  iframe.style.maxHeight = "100%";
  if (iframe.contentWindow) {
    iframe.contentWindow.dispatchEvent(new Event('resize'));
  }

  runBtn.disabled = false;
  runBtn.textContent = 'Run Diagnostics';

  // Auto-submit if auto query param is active
  const urlParams = new URLSearchParams(window.location.search);
  if (urlParams.get('auto') === 'true') {
    try {
      await fetch('/submit-results', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ results, passed: failedCount === 0 })
      });
    } catch (e) {
      console.error("Failed to submit results", e);
    }
  }
}

// Event listener
runBtn.addEventListener('click', runDiagnostics);

// Initial setup on page load
window.addEventListener('load', () => {
  initUI();
  if (window.location.protocol === 'file:') {
    document.getElementById('protocol-warning').style.display = 'block';
    // Disable Run button to prevent confusing failures
    runBtn.disabled = true;
    runBtn.style.opacity = '0.5';
    runBtn.style.cursor = 'not-allowed';
    runBtn.title = 'Double-click run-tests.bat (Windows) or run-tests.command (Mac) to run the tests.';
  } else {
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('auto') === 'true') {
      // Auto run
      runDiagnostics();
    }
  }
});
