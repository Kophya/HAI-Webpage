/*
   DATA STORE - where bookings, settings and the history log are kept
   ==================================================================
   Every part of the site reads and saves data through this file, never
   directly. It has two "backends", picked by the mode in site-config.js:

   - demo: everything is kept in this browser only (localStorage, with key
           names starting "hai_demo_"). The first visit gets about 20 made-up
           sample bookings with payment histories, so the admin pages and
           charts look realistic.
   - live: bookings are kept in the Supabase database. Settings still come
           from event-settings.default.js; saving them to the database is
           planned for Milestone 4 (see the TODOs in the live backend).

   The booking rules (who may book, how much is still owed, what goes in the
   history log) are written once, in the "BOOKING RULES" section, and work
   the same with both backends. The backends only read and write.

   All functions are "async": call them with `await store.listBookings()`.

   A booking looks like this (the same shape in both modes):
     { id, seq, boothId, boothType, boothCategory, boothDimensions,
       name, email, phone, business, notes,
       status: 'active' | 'cancelled', cancelReason, cancelledAt,
       fullPrice, depositPrice,           price of the booth when it was booked
       payments: [ { id, amount, method, demo, txId, date, recordedBy,
                     voided, voidedBy, voidedAt, voidReason } ],   oldest first
       createdAt, date,
       amountPaid, balanceDue,            worked out from the payments that are
                                          not voided; a cancelled booking's
                                          balanceDue is always 0
       pricePaid, payMode, transactionId  older text fields, kept in step }

   `id` is the booth id for the first booking of a booth ("14"), and e.g.
   "14~2" if booth 14 was cancelled and booked again (`seq` is 2).
   Payment methods: paypal, card, cash, check, other. `demo` is true for
   pretend payments made in demo mode. Each payment has a stable `id`
   ("pay-..." for new payments; older payments get one worked out from their
   date, amount, method and reference, so it is the same every time).

   A history entry looks like: { date, user, action, bookingId, summary, details }
   `summary` is an English sentence (kept for spreadsheets and older pages);
   `details` holds the facts ({ booth, business, amount, method, reference,
   reason, fields, email, role }) so the admin page can show the entry in
   the language the admin chose. Older entries have no details.
*/
(function () {
  'use strict';

  const SITE = window.HAI_SITE || {};
  const PAGE_PARAMS = new URLSearchParams(window.location.search);

  // Browser storage key names
  const KEYS = {
    demoBookings: 'hai_demo_bookings',
    demoSettings: 'hai_demo_settings',
    demoHistory: 'hai_demo_history',
    // Live mode keeps a copy for the map when offline. It holds only which
    // booths are taken, never names, emails, phones or payments.
    liveCache: 'hai_booth_bookings'
  };

  // TODO(milestone-4): the live "bookings" table only has the older columns
  // (booth_id, booth_category, booth_dimensions, contact_name, business_name,
  // email, phone, price_paid, payment_mode, transaction_id, created_at).
  // Before admins use live mode, add these columns with a database migration:
  //   id text unique, seq int, booth_type text, status text, notes text,
  //   cancel_reason text, cancelled_at timestamptz, full_price numeric,
  //   deposit_price numeric, payments jsonb
  // and a "history" table (date, user_email, action, booking_id, summary,
  // details jsonb),
  // then change this to true. Until then live mode writes only the older
  // columns and refuses changes they cannot hold (cancelling, notes, cash
  // and check payments) with the error code "needs_migration".
  const LIVE_SCHEMA_HAS_ADMIN_COLUMNS = false;

  // How many history entries are kept in demo mode (oldest are dropped)
  const DEMO_HISTORY_LIMIT = 2000;

  // --- MODE ---
  // The address can force demo mode (?mode=demo) but can never turn on live
  // mode. Anything other than exactly "live" in site-config.js means demo.
  function resolveMode(siteConfig, search) {
    const params = new URLSearchParams(search || '');
    if (params.get('mode') === 'demo') return 'demo';
    return siteConfig && siteConfig.mode === 'live' ? 'live' : 'demo';
  }
  const MODE = resolveMode(SITE, window.location.search);

  // --- SMALL HELPERS ---
  function deepCopy(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  // An error with a code that pages can turn into a translated message
  function storeError(code, message) {
    const error = new Error(message || code);
    error.code = code;
    return error;
  }

  // Read JSON from browser storage; returns `fallback` if missing or unreadable
  function readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (err) {
      console.warn(`Could not read "${key}" from browser storage.`, err);
      return fallback;
    }
  }

  function writeJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      console.warn(`Could not save "${key}" to browser storage.`, err);
    }
  }

  function hasKey(key) {
    try {
      return localStorage.getItem(key) !== null;
    } catch (err) {
      return false;
    }
  }

  function removeKey(key) {
    try {
      localStorage.removeItem(key);
    } catch (err) {
      // Nothing to do: storage is blocked
    }
  }

  // Readable date text for an ISO date
  function displayDate(iso) {
    return iso ? new Date(iso).toLocaleString() : '';
  }

  // Money rounded to whole cents
  function cents(amount) {
    return Math.round((Number(amount) || 0) * 100) / 100;
  }

  // Number from a saved amount text, e.g. "$1,500" -> 1500
  function moneyFromText(text) {
    return parseFloat(String(text ?? '').replace(/[^0-9.]/g, '')) || 0;
  }

  // True when sample data must not be added: ?seed=0 in the address, or the
  // page is running inside the test suite (tests start with no bookings).
  function seedingDisabled() {
    if (PAGE_PARAMS.get('seed') === '0') return true;
    try {
      return window.parent !== window && window.parent.location.href.includes('tests.html');
    } catch (err) {
      return false; // parent is another website; not our test suite
    }
  }

  // Only the digits of a phone number: "(479) 555-0101" -> "4795550101".
  // A US country code in front is left out: "+1 479 555 0101" -> "4795550101".
  function phoneDigits(value) {
    const digits = (value || '').toString().replace(/\D/g, '');
    return digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits;
  }

  // Does a booking match a lookup query?
  //   { email, transactionId }  or  { email, name, phone }
  // Forgiving about how things are typed: upper/lower case and spaces at
  // the start or end never matter, several spaces in a row count as one
  // ("Mai   Vang" = "mai vang"), and phone numbers are compared by their
  // digits only (a leading US "1" is ignored).
  // The transaction id must be complete (one of the ids on the booking, with
  // or without its "demo-card:"-style prefix).
  function matchesQuery(booking, query) {
    const lower = (value) => (value || '').toString().trim().replace(/\s+/g, ' ').toLowerCase();
    if (!lower(query.email) || lower(booking.email) !== lower(query.email)) return false;
    if (query.transactionId) {
      const wanted = lower(query.transactionId);
      return lower(booking.transactionId).split('/').some(part => {
        const id = part.trim();
        return id === wanted || id.replace(/^[a-z-]+:/, '') === wanted;
      });
    }
    const digits = phoneDigits(query.phone);
    return lower(query.name) !== '' && lower(booking.name).includes(lower(query.name)) &&
           digits !== '' && phoneDigits(booking.phone) === digits;
  }

  // --- INPUT LIMITS ---
  // The same limits as the form fields (maxlength) on the pages.
  const FIELD_LIMITS = { name: 100, business: 100, email: 254, phone: 30, notes: 1000, cancelReason: 500, voidReason: 500, txId: 100 };

  // Throw an error if a text field is too long (code "invalid_field")
  function checkFieldLimits(fields) {
    Object.keys(FIELD_LIMITS).forEach(field => {
      if (fields[field] !== undefined && String(fields[field] ?? '').length > FIELD_LIMITS[field]) {
        const error = storeError('invalid_field', `${field} is longer than ${FIELD_LIMITS[field]} characters.`);
        error.field = field;
        throw error;
      }
    });
  }

  // ===========================================================================
  // SETTINGS CHECKS - used before any settings are saved (backups, editors)
  // checkSettings(raw) returns { problems, settings }:
  //   problems  a list of { code, values } (empty when everything is fine);
  //             the admin page shows them as "backup_error_<code>" texts
  //   settings  a clean copy built only from the fields listed below, so
  //             unknown or harmful extra fields are never saved
  // ===========================================================================
  const SETTINGS_LIMITS = { text: 200, booths: 1000, types: 50, landmarks: 200, price: 100000, mapSize: 100000 };
  const ID_PATTERN = /^[A-Za-z0-9_~-]{1,20}$/;          // booth ids and booth type keys
  const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;                // colours like "#ffcc80"
  // Older settings named a colour style ("color-food") instead of a colour.
  // These are the colours those styles had.
  const OLD_COLOR_STYLES = {
    'color-general': '#ffffff', 'color-food': '#ffcc80', 'color-boba': '#a5d6a7',
    'color-fruits': '#90caf9', 'color-info': '#e1bee7', 'color-reserved': '#64748b'
  };
  const DEFAULT_TYPE_COLOR = '#cbd5e1';                  // light grey, for types without a colour
  const LANDMARK_KINDS = ['box', 'dumpster', 'line', 'arrow', 'text'];
  const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;             // dates like 2027-06-05
  // Key names that change how every object behaves; never allowed anywhere
  const BAD_KEYS = ['__proto__', 'constructor', 'prototype'];

  const isPlainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
  const isFiniteNumber = (value) => typeof value === 'number' && isFinite(value);
  const hasOwn = (obj, key) => isPlainObject(obj) && Object.prototype.hasOwnProperty.call(obj, key);

  // True for a money amount with at most 2 decimals, e.g. 12.5 but not 12.555
  function hasCents(amount) {
    return Math.abs(amount * 100 - Math.round(amount * 100)) < 1e-6;
  }

  // Look for BAD_KEYS anywhere inside a value
  function findBadKey(value, depth) {
    if (depth > 20 || value === null || typeof value !== 'object') return null;
    for (const key of Object.keys(value)) {
      if (BAD_KEYS.includes(key)) return key;
      const inner = findBadKey(value[key], depth + 1);
      if (inner) return inner;
    }
    return null;
  }

  // A text setting: missing -> "", text of at most 200 characters is kept,
  // anything else is a problem (named by `field`, e.g. "event.venue.address")
  function cleanText(value, field, problems) {
    if (value === undefined || value === null) return '';
    if (typeof value !== 'string' || value.length > SETTINGS_LIMITS.text) {
      problems.push({ code: 'text', values: { field: field, limit: SETTINGS_LIMITS.text } });
      return '';
    }
    return value;
  }

  // A text in both languages: { en: "...", hm: "..." }
  function cleanTwoLanguages(value, field, problems) {
    if (value === undefined || value === null) return { en: '', hm: '' };
    if (!isPlainObject(value)) {
      problems.push({ code: 'text', values: { field: field, limit: SETTINGS_LIMITS.text } });
      return { en: '', hm: '' };
    }
    return { en: cleanText(value.en, `${field}.en`, problems), hm: cleanText(value.hm, `${field}.hm`, problems) };
  }

  function cleanEvent(event, problems) {
    const raw = isPlainObject(event) ? event : {};
    const part = (name) => (isPlainObject(raw[name]) ? raw[name] : {});
    const clean = {
      organizer: cleanTwoLanguages(raw.organizer, 'event.organizer', problems),
      name: cleanTwoLanguages(raw.name, 'event.name', problems),
      dates: { start: cleanText(part('dates').start, 'event.dates.start', problems),
               end: cleanText(part('dates').end, 'event.dates.end', problems) },
      venue: { name: cleanText(part('venue').name, 'event.venue.name', problems),
               address: cleanText(part('venue').address, 'event.venue.address', problems),
               mapUrl: cleanText(part('venue').mapUrl, 'event.venue.mapUrl', problems) },
      contact: { name: cleanText(part('contact').name, 'event.contact.name', problems),
                 email: cleanText(part('contact').email, 'event.contact.email', problems),
                 phone: cleanText(part('contact').phone, 'event.contact.phone', problems) }
    };
    ['start', 'end'].forEach(key => {
      if (clean.dates[key] && !DAY_PATTERN.test(clean.dates[key])) problems.push({ code: 'date', values: { field: `event.dates.${key}` } });
    });
    if (DAY_PATTERN.test(clean.dates.start) && DAY_PATTERN.test(clean.dates.end) && clean.dates.end < clean.dates.start) {
      problems.push({ code: 'date_order' });
    }
    if (clean.venue.mapUrl && !isGoogleMapsLink(clean.venue.mapUrl)) problems.push({ code: 'map_url' });
    if (clean.contact.email && !EMAIL_PATTERN.test(clean.contact.email)) problems.push({ code: 'contact_email' });
    return clean;
  }

  // Email addresses like "vendors@example.org" (the same rule as the
  // Event details form)
  const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  // The only websites a venue map link may point to (Google Maps)
  const MAP_LINK_HOSTS = ['google.com', 'www.google.com', 'maps.google.com', 'goo.gl', 'maps.app.goo.gl'];

  // A Google Maps web address: https://, no spaces, one of MAP_LINK_HOSTS,
  // no user name or port. Links on the public page may never be
  // "javascript:" or point to another website.
  function isGoogleMapsLink(text) {
    if (typeof text !== 'string' || /\s/.test(text) || !/^https:\/\//i.test(text)) return false;
    try {
      const url = new URL(text);
      return url.protocol === 'https:' && !url.username && !url.password && !url.port &&
        MAP_LINK_HOSTS.includes(url.hostname.toLowerCase());
    } catch (err) {
      return false;
    }
  }

  function isPrice(value) {
    return isFiniteNumber(value) && value >= 0 && value <= SETTINGS_LIMITS.price && hasCents(value);
  }

  function cleanBoothType(key, type, problems) {
    if (!isPlainObject(type)) {
      problems.push({ code: 'type_name', values: { type: key } });
      return null;
    }
    const clean = {
      name: cleanTwoLanguages(type.name, `boothTypes.${key}.name`, problems),
      shortName: cleanTwoLanguages(type.shortName, `boothTypes.${key}.shortName`, problems),
      depositPrice: type.depositPrice,
      fullPrice: type.fullPrice,
      size: cleanText(type.size, `boothTypes.${key}.size`, problems),
      reservable: type.reservable === true,
      color: typeColor(type)
    };
    if (type.color !== undefined && !(typeof type.color === 'string' && HEX_COLOR.test(type.color))) {
      problems.push({ code: 'type_color', values: { type: key } });
    }
    if (!clean.name.en) problems.push({ code: 'type_name', values: { type: key } });
    if (!isPrice(type.depositPrice) || !isPrice(type.fullPrice)) problems.push({ code: 'type_price', values: { type: key, limit: SETTINGS_LIMITS.price } });
    else if (type.depositPrice > type.fullPrice) problems.push({ code: 'type_deposit', values: { type: key } });
    if (type.reservable !== undefined && typeof type.reservable !== 'boolean') problems.push({ code: 'type_reservable', values: { type: key } });
    if (!clean.shortName.en) clean.shortName = { en: clean.name.en, hm: clean.shortName.hm || clean.name.hm };
    return clean;
  }

  // A booth type's colour: its "color", or the colour of its older colour
  // style name, or light grey
  function typeColor(type) {
    if (typeof type.color === 'string' && HEX_COLOR.test(type.color)) return type.color.toLowerCase();
    return OLD_COLOR_STYLES[type.colorClass] || DEFAULT_TYPE_COLOR;
  }

  function cleanBoothTypes(types, problems) {
    const clean = {};
    if (!isPlainObject(types) || !Object.keys(types).length) {
      problems.push({ code: 'no_types' });
      return clean;
    }
    const keys = Object.keys(types);
    if (keys.length > SETTINGS_LIMITS.types) problems.push({ code: 'too_many_types', values: { limit: SETTINGS_LIMITS.types } });
    keys.slice(0, SETTINGS_LIMITS.types).forEach(key => {
      if (!ID_PATTERN.test(key) || BAD_KEYS.includes(key)) {
        problems.push({ code: 'type_key', values: { type: key.slice(0, 40) } });
        return;
      }
      const type = cleanBoothType(key, types[key], problems);
      if (type) clean[key] = type;
    });
    return clean;
  }

  function cleanBooth(booth, index, types, seen, problems) {
    const name = isPlainObject(booth) && typeof booth.id === 'string' && booth.id ? booth.id.slice(0, 40) : `#${index + 1}`;
    if (!isPlainObject(booth) || typeof booth.id !== 'string' || !booth.id) {
      problems.push({ code: 'booth_id', values: { booth: name } });
      return null;
    }
    if (!ID_PATTERN.test(booth.id) || BAD_KEYS.includes(booth.id)) problems.push({ code: 'booth_id_format', values: { booth: name } });
    else if (seen.has(booth.id)) problems.push({ code: 'booth_twice', values: { booth: name } });
    seen.add(booth.id);
    if (!hasOwn(types, booth.type)) problems.push({ code: 'booth_type', values: { booth: name, type: String(booth.type).slice(0, 40) } });
    const inMap = (value) => isFiniteNumber(value) && value >= 0 && value <= SETTINGS_LIMITS.mapSize;
    if (!['x', 'y', 'w', 'h'].every(k => inMap(booth[k]))) problems.push({ code: 'booth_position', values: { booth: name } });
    const clean = { id: booth.id, type: booth.type, x: booth.x, y: booth.y, w: booth.w, h: booth.h };
    if (booth.label !== undefined) clean.label = cleanText(booth.label, `booths.${name}.label`, problems);
    return clean;
  }

  function cleanBooths(booths, types, problems) {
    if (!Array.isArray(booths) || !booths.length) {
      problems.push({ code: 'no_booths' });
      return [];
    }
    if (booths.length > SETTINGS_LIMITS.booths) {
      problems.push({ code: 'too_many_booths', values: { limit: SETTINGS_LIMITS.booths } });
      return [];
    }
    const seen = new Set();
    return booths.map((booth, index) => cleanBooth(booth, index, types, seen, problems)).filter(Boolean);
  }

  function cleanPrereserved(ids, booths, problems) {
    if (ids === undefined) return [];
    if (!Array.isArray(ids) || ids.length > SETTINGS_LIMITS.booths) {
      problems.push({ code: 'prereserved_list' });
      return [];
    }
    const known = new Set(booths.map(b => b.id));
    ids.forEach(id => {
      if (typeof id !== 'string' || !known.has(id)) problems.push({ code: 'prereserved', values: { booth: String(id).slice(0, 40) } });
    });
    return ids.filter(id => typeof id === 'string' && known.has(id));
  }

  // --- LANDMARKS (tents, arrows, text labels on the map) ---
  // Each kind keeps only its own fields. Missing landmarks (older settings)
  // get the ones from the starting template.
  const LANDMARK_FIELDS = {
    box: ['x', 'y', 'w', 'h'], dumpster: ['x', 'y', 'w', 'h'], line: ['x', 'y', 'x2', 'y2'],
    arrow: ['x', 'y'], text: ['x', 'y']
  };

  function cleanLandmark(mark, index, problems) {
    const where = { landmark: index + 1 };
    if (!isPlainObject(mark) || !LANDMARK_KINDS.includes(mark.kind)) {
      problems.push({ code: 'landmark', values: where });
      return null;
    }
    const inMap = (value) => isFiniteNumber(value) && value >= 0 && value <= SETTINGS_LIMITS.mapSize;
    const clean = { kind: mark.kind };
    LANDMARK_FIELDS[mark.kind].forEach(field => { clean[field] = mark[field]; });
    if (!LANDMARK_FIELDS[mark.kind].every(field => inMap(mark[field]))) problems.push({ code: 'landmark', values: where });
    if (mark.kind !== 'line') clean.text = cleanTwoLanguages(mark.text, `landmarks.${index + 1}.text`, problems);
    if (mark.kind === 'arrow') clean.direction = mark.direction === 'left' ? 'left' : 'right';
    if (mark.kind === 'text') addTextStyle(clean, mark, where, problems);
    return clean;
  }

  // Size, colour, bold and turn of a text label (all optional)
  function addTextStyle(clean, mark, where, problems) {
    if (mark.size !== undefined) {
      if (isFiniteNumber(mark.size) && mark.size >= 6 && mark.size <= 72) clean.size = mark.size;
      else problems.push({ code: 'landmark', values: where });
    }
    if (mark.color !== undefined) {
      if (typeof mark.color === 'string' && HEX_COLOR.test(mark.color)) clean.color = mark.color.toLowerCase();
      else problems.push({ code: 'landmark', values: where });
    }
    if (mark.bold === true) clean.bold = true;
    if (mark.rotate !== undefined) {
      if (isFiniteNumber(mark.rotate) && Math.abs(mark.rotate) <= 360) clean.rotate = mark.rotate;
      else problems.push({ code: 'landmark', values: where });
    }
  }

  function cleanLandmarks(landmarks, problems) {
    if (landmarks === undefined) return deepCopy((window.HAI_DEFAULT_SETTINGS && window.HAI_DEFAULT_SETTINGS.landmarks) || []);
    if (!Array.isArray(landmarks) || landmarks.length > SETTINGS_LIMITS.landmarks) {
      problems.push({ code: 'landmark_list', values: { limit: SETTINGS_LIMITS.landmarks } });
      return [];
    }
    return landmarks.map((mark, index) => cleanLandmark(mark, index, problems)).filter(Boolean);
  }

  function checkSettings(raw) {
    const problems = [];
    if (!isPlainObject(raw)) return { problems: [{ code: 'not_backup' }], settings: null };
    const badKey = findBadKey(raw, 0);
    if (badKey) problems.push({ code: 'bad_key', values: { key: badKey } });
    const map = isPlainObject(raw.map) ? raw.map : {};
    const mapOk = ['width', 'height'].every(k => isFiniteNumber(map[k]) && map[k] > 0 && map[k] <= SETTINGS_LIMITS.mapSize);
    if (!mapOk) problems.push({ code: 'map' });
    const boothTypes = cleanBoothTypes(raw.boothTypes, problems);
    const booths = cleanBooths(raw.booths, raw.boothTypes, problems);
    const settings = {
      event: cleanEvent(raw.event, problems),
      map: { width: map.width, height: map.height },
      boothTypes: boothTypes,
      booths: booths,
      prereservedIds: cleanPrereserved(raw.prereservedIds, booths, problems),
      landmarks: cleanLandmarks(raw.landmarks, problems)
    };
    return { problems: problems, settings: problems.length ? null : settings };
  }

  // The starting template (event-settings.default.js), cleaned up the same
  // way as saved settings (e.g. older colour names become colours). If the
  // template itself has a problem, it is used as it is and the problem is
  // shown in the browser console.
  function templateSettings() {
    const checked = checkSettings(deepCopy(window.HAI_DEFAULT_SETTINGS));
    if (checked.settings) return checked.settings;
    console.warn('event-settings.default.js has problems:', checked.problems);
    return deepCopy(window.HAI_DEFAULT_SETTINGS);
  }

  // ===========================================================================
  // SETTINGS WARNINGS - things that are allowed but probably a mistake
  // settingsWarnings(settings) takes settings that passed checkSettings and
  // returns a list of { area, code, values }:
  //   area    'map', 'types' or 'event' (which admin form shows it)
  //   code    the admin page shows the text "warning_<code>"
  // Warnings never stop saving; problems from checkSettings do.
  // ===========================================================================
  function typeLabel(settings, key) {
    const type = settings.boothTypes[key];
    return (type && type.name && type.name.en) || key;
  }

  function boothWarnings(settings) {
    const list = [];
    const booths = settings.booths;
    booths.forEach((a, i) => {
      if (a.x + a.w > settings.map.width || a.y + a.h > settings.map.height) list.push({ area: 'map', code: 'booth_outside', values: { booth: a.id } });
      for (let j = i + 1; j < booths.length; j++) {
        const b = booths[j];
        if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) {
          list.push({ area: 'map', code: 'booth_overlap', values: { booth: a.id, other: b.id } });
        }
      }
    });
    const prereserved = settings.prereservedIds || [];
    const bookable = booths.some(b => settings.boothTypes[b.type] && settings.boothTypes[b.type].reservable && !prereserved.includes(b.id));
    if (!bookable) list.push({ area: 'map', code: 'no_reservable' });
    return list;
  }

  function landmarkWarnings(settings) {
    return (settings.landmarks || []).map((mark, index) => {
      const right = mark.kind === 'line' ? Math.max(mark.x, mark.x2) : mark.x + (mark.w || 0);
      const bottom = mark.kind === 'line' ? Math.max(mark.y, mark.y2) : mark.y + (mark.h || 0);
      if (right <= settings.map.width && bottom <= settings.map.height) return null;
      return { area: 'map', code: 'landmark_outside', values: { landmark: (mark.text && mark.text.en) || `#${index + 1}` } };
    }).filter(Boolean);
  }

  function typeWarnings(settings) {
    const list = [];
    const keys = Object.keys(settings.boothTypes);
    const used = new Set(settings.booths.map(b => b.type));
    keys.forEach((key, i) => {
      const type = settings.boothTypes[key];
      const values = { type: typeLabel(settings, key) };
      if (!type.name.hm || !type.shortName.hm) list.push({ area: 'types', code: 'type_no_hmong', values });
      if (!used.has(key)) list.push({ area: 'types', code: 'type_unused', values });
      if (type.reservable && type.fullPrice === 0) list.push({ area: 'types', code: 'type_free', values });
      if (bestTextContrast(typeColor(type)) < 4.5) list.push({ area: 'types', code: 'type_low_contrast', values });
      // Colours that look alike (shared.js: colorsLookAlike), for everyone
      // or for colour-blind people
      keys.slice(i + 1).forEach(other => {
        const alike = colorsLookAlike(typeColor(type), typeColor(settings.boothTypes[other]));
        if (!alike) return;
        list.push({ area: 'types', code: alike === 'same' ? 'colors_similar' : 'colors_color_blind', values: { type: values.type, other: typeLabel(settings, other) } });
      });
    });
    return list;
  }

  function eventWarnings(settings, today) {
    const event = settings.event;
    const list = [];
    const add = (code) => list.push({ area: 'event', code: code, values: {} });
    if (!event.name.en) add('event_no_name');
    else if (!event.name.hm) add('event_no_hmong');
    // Which name still has the sample text: { name } is shown in the warning
    const sample = /\(sample\)|\(piv txwv\)/i;
    if (sample.test(event.name.en)) list.push({ area: 'event', code: 'event_sample_en', values: { name: event.name.en } });
    if (sample.test(event.name.hm)) list.push({ area: 'event', code: 'event_sample_hm', values: { name: event.name.hm } });
    if (!event.dates.start) add('event_no_dates');
    else if ((event.dates.end || event.dates.start) < today) add('event_past');
    if (!event.contact.email && !event.contact.phone) add('event_no_contact');
    return list;
  }

  function settingsWarnings(settings, today) {
    if (!settings) return [];
    const day = today || new Date().toISOString().slice(0, 10);
    return boothWarnings(settings).concat(landmarkWarnings(settings), typeWarnings(settings), eventWarnings(settings, day));
  }

  // ===========================================================================
  // PAYMENTS AND DERIVED FIELDS
  // ===========================================================================
  const PAYMENT_METHODS = ['paypal', 'card', 'cash', 'check', 'other'];

  // Payment method of an online transaction id, from its prefix:
  //   demo-paypal:... demo-card:... paypal:... stripe:... (no prefix = older PayPal)
  function paymentFromTxId(txId) {
    const id = String(txId || '').trim().toLowerCase();
    if (id.startsWith('demo-paypal:')) return { method: 'paypal', demo: true };
    if (id.startsWith('demo-card:')) return { method: 'card', demo: true };
    if (id.startsWith('stripe:')) return { method: 'card', demo: false };
    return { method: 'paypal', demo: false };
  }

  // Payments of an older booking that only has pricePaid and transactionId.
  // Two ids ("deposit id / balance id") mean the deposit was paid first and
  // the rest later.
  function legacyPayments(raw, depositPrice) {
    const total = moneyFromText(raw.pricePaid);
    const ids = String(raw.transactionId || '').split('/').map(id => id.trim()).filter(Boolean);
    const date = raw.createdAt || '';
    if (total <= 0) return [];
    if (ids.length < 2) {
      return [Object.assign({ amount: cents(total), txId: ids[0] || '', date: date, recordedBy: 'website' }, paymentFromTxId(ids[0]))];
    }
    const first = Math.min(cents(depositPrice) || total, total);
    return [
      Object.assign({ amount: cents(first), txId: ids[0], date: date, recordedBy: 'website' }, paymentFromTxId(ids[0])),
      Object.assign({ amount: cents(total - first), txId: ids.slice(1).join(' / '), date: raw.updatedAt || date, recordedBy: 'website' }, paymentFromTxId(ids[1]))
    ].filter(p => p.amount > 0);
  }

  // --- PAYMENT IDS ---
  // A new payment gets a random id like "pay-3f9a0c12b7e4".
  function newPaymentId() {
    const bytes = new Uint8Array(6);
    window.crypto.getRandomValues(bytes);
    return 'pay-' + Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  }

  // A short fingerprint of a text (always the same for the same text)
  function textHash(text) {
    let hash = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash.toString(16).padStart(8, '0');
  }

  // Give older payments without an id one that is worked out from the
  // payment itself, so it is the same every time the booking is read.
  // Two identical payments get "-2", "-3", ... added.
  function addPaymentIds(payments) {
    const used = new Set(payments.map(p => p.id).filter(id => typeof id === 'string' && id));
    return payments.map(p => {
      if (typeof p.id === 'string' && p.id) return p;
      const base = 'old-' + textHash([p.date, cents(p.amount), p.method, p.txId].join('|'));
      let id = base;
      for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
      used.add(id);
      return Object.assign({}, p, { id: id });
    });
  }

  // Payments that count (voided payments stay listed but do not count)
  function countedPayments(booking) {
    return booking.payments.filter(p => !p.voided);
  }

  // Payments oldest first. Payments with the same date keep their order.
  function sortPayments(payments) {
    return payments.slice().sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
  }

  // Fill in amountPaid and balanceDue, and keep the older text fields
  // (pricePaid, payMode, transactionId) in step with the payments.
  // A cancelled booking owes nothing: its balance due is always 0.
  function addDerivedFields(booking) {
    const counted = countedPayments(booking);
    booking.amountPaid = cents(counted.reduce((sum, p) => sum + (Number(p.amount) || 0), 0));
    const owed = cents(Math.max(0, booking.fullPrice - booking.amountPaid));
    booking.balanceDue = booking.status === 'cancelled' ? 0 : owed;
    booking.pricePaid = `$${booking.amountPaid}`;
    booking.payMode = owed > 0 ? 'Deposit Payment Only' : 'Full Registration Fee';
    booking.transactionId = counted.map(p => p.txId).filter(Boolean).join(' / ');
    booking.date = displayDate(booking.createdAt) || booking.date || '';
    return booking;
  }

  // Turn any saved booking (new or older shape) into the full booking shape.
  // `settings` gives the booth type prices for older bookings without them.
  function normalizeBooking(raw, settings, key) {
    const booking = Object.assign({}, raw);
    const booth = ((settings && settings.booths) || []).find(b => b.id === booking.boothId);
    const typeKey = String(booking.boothType || (booth && booth.type) || '');
    const type = (settings && hasOwn(settings.boothTypes, typeKey) && settings.boothTypes[typeKey]) || {};
    booking.id = booking.id || key || booking.boothId;
    booking.seq = Number(booking.seq) || 1;
    booking.boothType = typeKey;
    booking.status = booking.status === 'cancelled' ? 'cancelled' : 'active';
    booking.notes = booking.notes || '';
    booking.fullPrice = cents(booking.fullPrice ?? type.fullPrice ?? moneyFromText(booking.pricePaid));
    booking.depositPrice = cents(booking.depositPrice ?? type.depositPrice ?? booking.fullPrice);
    if (!Array.isArray(booking.payments)) booking.payments = legacyPayments(booking, booking.depositPrice);
    booking.payments = sortPayments(booking.payments.map(p => Object.assign({}, p, { amount: cents(p.amount) })));
    booking.payments = addPaymentIds(booking.payments);
    return addDerivedFields(booking);
  }

  // Status of a booking for people: 'cancelled', 'paid' (in full),
  // 'deposit' (part paid) or 'unpaid' (nothing paid yet)
  function bookingStatus(booking) {
    if (booking.status === 'cancelled') return 'cancelled';
    if (booking.balanceDue <= 0) return 'paid';
    return booking.amountPaid > 0 ? 'deposit' : 'unpaid';
  }

  // Check one payment before it is saved; returns the cleaned-up payment.
  // `recordedBy` is worked out by the store (the signed-in admin or
  // "website"), never taken from the payment details.
  function checkPayment(payment, balanceDue, recordedBy) {
    const amount = cents(payment.amount);
    if (!(amount > 0)) throw storeError('invalid_amount', 'The amount must be more than 0.');
    if (!hasCents(Number(payment.amount))) throw storeError('invalid_amount', 'The amount can have at most 2 decimals (cents).');
    if (amount > cents(balanceDue)) throw storeError('amount_too_high', 'The amount is more than the balance due.');
    if (!PAYMENT_METHODS.includes(payment.method)) throw storeError('invalid_method', 'Unknown payment method.');
    const date = payment.date ? new Date(payment.date) : new Date();
    if (isNaN(date.getTime())) throw storeError('invalid_date', 'The payment date is not a date.');
    checkFieldLimits({ txId: payment.txId });
    return {
      id: newPaymentId(),
      amount: amount,
      method: payment.method,
      demo: MODE === 'demo' ? true : !!payment.demo,
      txId: String(payment.txId || '').trim(),
      date: date.toISOString(),
      recordedBy: recordedBy
    };
  }

  // ===========================================================================
  // DEMO SAMPLE BOOKINGS
  // Builds about 20 made-up bookings spread over the last 6 weeks, using the
  // booths in the settings. Each pays a deposit or the full price online, and
  // some pay the rest later (online, cash or check). One is cancelled.
  // The same settings always give the same samples.
  // ===========================================================================
  const SAMPLE_PEOPLE = [
    ['Mai', 'Vang', "Mai's Embroidery"], ['Tou', 'Xiong', 'Xiong Family Farm'],
    ['Pa', 'Lee', 'Golden Egg Rolls'], ['Chong', 'Yang', 'Yang Boba Bar'],
    ['Nou', 'Thao', 'Thao Silver Jewelry'], ['Kou', 'Her', 'Her Fresh Fruits'],
    ['Yer', 'Moua', 'Moua Kitchen'], ['Fue', 'Lor', 'Lor Story Cloths'],
    ['Ia', 'Chang', 'Chang Herbal Teas'], ['Pheng', 'Khang', 'Khang Sausage Grill'],
    ['Dia', 'Vue', 'Vue Paj Ntaub Crafts'], ['Neng', 'Kue', 'Kue Mango Sticky Rice'],
    ['Sheng', 'Hang', 'Hang Hats & Bags'], ['Blia', 'Cha', 'Cha Papaya Salad'],
    ['Lue', 'Fang', 'Fang Phone Accessories'], ['Ka', 'Song', 'Song Bubble Tea'],
    ['Tong', 'Pha', 'Pha Garden Plants'], ['Xee', 'Lo', 'Lo Traditional Clothing'],
    ['Seng', 'Vang', 'Vang Pho House'], ['May', 'Xiong', 'Xiong Kids Toys'],
    ['Cher', 'Yang', 'Yang Coconut Drinks'], ['Houa', 'Thao', 'Thao Beauty Supply']
  ];
  const SAMPLE_OWNER = 'owner@example.com';

  // Small repeatable random number generator (same seed -> same numbers)
  function seededRandom(seed) {
    let state = seed >>> 0;
    return function () {
      state = (state + 0x6D2B79F5) >>> 0;
      let x = state;
      x = Math.imul(x ^ (x >>> 15), x | 1);
      x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function sampleTxId(random, method) {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 8; i++) code += chars[Math.floor(random() * chars.length)];
    return `demo-${method}:DEMO-${code}`;
  }

  // Shuffle a list in a repeatable way
  function shuffle(list, random) {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  // `wanted` booths a vendor could book. About half come from booth types
  // with a deposit option (e.g. Food), so the samples show deposits and
  // balances, not only one-price booths.
  function sampleBooths(settings, random, wanted) {
    const prereserved = settings.prereservedIds || [];
    const candidates = shuffle(settings.booths.filter(booth => {
      const type = settings.boothTypes[booth.type];
      return type && type.reservable && !prereserved.includes(booth.id);
    }), random);
    const hasDeposit = (booth) => {
      const type = settings.boothTypes[booth.type];
      return type.depositPrice < type.fullPrice;
    };
    const withDeposit = candidates.filter(hasDeposit).slice(0, Math.ceil(wanted / 2));
    const others = candidates.filter(b => !withDeposit.includes(b)).slice(0, wanted - withDeposit.length);
    return shuffle(withDeposit.concat(others), random);
  }

  // A date `daysAgo` days before `today`, at a daytime hour
  function sampleDate(today, daysAgo, random) {
    const date = new Date(today.getTime());
    date.setDate(date.getDate() - daysAgo);
    date.setHours(8 + Math.floor(random() * 12), Math.floor(random() * 60), 0, 0);
    if (date > today) date.setTime(today.getTime() - 60 * 60 * 1000);
    return date;
  }

  // The later "balance" payment of a sample booking (online, cash or check)
  function sampleBalancePayment(random, amount, date) {
    const roll = random();
    if (roll < 0.35) return { amount, method: 'cash', demo: true, txId: '', date: date.toISOString(), recordedBy: SAMPLE_OWNER };
    if (roll < 0.6) {
      const check = `Check ${1000 + Math.floor(random() * 900)}`;
      return { amount, method: 'check', demo: true, txId: check, date: date.toISOString(), recordedBy: SAMPLE_OWNER };
    }
    const method = roll < 0.8 ? 'paypal' : 'card';
    return { amount, method, demo: true, txId: sampleTxId(random, method), date: date.toISOString(), recordedBy: 'website' };
  }

  // Payments of one sample booking: deposit or full price online first,
  // then for about half of the deposits the rest a few days later.
  // `daysAgo` (not the clock) decides, so the samples are the same every day.
  function samplePayments(random, type, created, daysAgo, today) {
    const method = random() < 0.6 ? 'paypal' : 'card';
    const hasDeposit = type.depositPrice < type.fullPrice;
    const payDepositOnly = hasDeposit && random() < 0.8;
    const payLater = random() < 0.5;
    const laterDays = 2 + Math.floor(random() * Math.max(1, daysAgo - 2));
    const first = payDepositOnly ? type.depositPrice : type.fullPrice;
    const payments = [{ amount: first, method, demo: true, txId: sampleTxId(random, method), date: created.toISOString(), recordedBy: 'website' }];
    if (payDepositOnly && payLater && daysAgo >= 4) {
      const later = new Date(created.getTime() + laterDays * 86400000);
      if (later > today) later.setTime(today.getTime() - 60 * 1000);
      payments.push(sampleBalancePayment(random, type.fullPrice - type.depositPrice, later));
    }
    return payments;
  }

  function buildDemoSeed(settings, now, count) {
    const random = seededRandom(20260611);
    const today = now ? new Date(now) : new Date();
    const wanted = Math.min(count || 20, SAMPLE_PEOPLE.length);
    const chosen = sampleBooths(settings, random, wanted);

    return chosen.map((booth, index) => {
      const type = settings.boothTypes[booth.type];
      const [first, last, business] = SAMPLE_PEOPLE[index];
      const daysAgo = Math.floor(random() * 42);
      const created = sampleDate(today, daysAgo, random);
      const booking = normalizeBooking({
        id: booth.id,
        seq: 1,
        boothId: booth.id,
        boothType: booth.type,
        boothCategory: type.name.en,
        boothDimensions: type.size,
        name: `${first} ${last}`,
        email: `${first}.${last}${index + 1}@example.com`.toLowerCase(),
        phone: `(479) 555-01${String(10 + index).padStart(2, '0')}`,
        business: business,
        fullPrice: type.fullPrice,
        depositPrice: type.depositPrice,
        payments: samplePayments(random, type, created, daysAgo, today),
        createdAt: created.toISOString()
      }, settings);
      // The last sample was cancelled a few days after its last payment
      if (index === chosen.length - 1 && chosen.length >= 10) {
        const lastPaid = new Date(booking.payments[booking.payments.length - 1].date).getTime();
        booking.status = 'cancelled';
        booking.cancelReason = 'Vendor can no longer attend (sample)';
        booking.cancelledAt = new Date(Math.min(today.getTime() - 60000, lastPaid + 2 * 86400000)).toISOString();
      }
      return booking;
    });
  }

  // History entries that match the sample bookings
  function buildSeedHistory(bookings) {
    const entries = [];
    bookings.forEach(b => {
      b.payments.forEach((p, i) => entries.push({
        date: p.date,
        user: p.recordedBy,
        action: i === 0 ? 'booking_added' : 'payment_recorded',
        bookingId: b.id,
        summary: i === 0 ? `Booth ${b.boothId} booked by ${b.business}, paid $${p.amount} (${p.method})`
                         : `Payment of $${p.amount} (${p.method}) for booth ${b.boothId}`,
        details: i === 0 ? { booth: b.boothId, business: b.business, amount: p.amount }
                         : { booth: b.boothId, amount: p.amount, method: p.method, reference: p.txId }
      }));
      if (b.status === 'cancelled') {
        entries.push({ date: b.cancelledAt, user: SAMPLE_OWNER, action: 'booking_cancelled', bookingId: b.id,
                       summary: `Booth ${b.boothId} (${b.business}) cancelled: ${b.cancelReason}`,
                       details: { booth: b.boothId, business: b.business, reason: b.cancelReason } });
      }
    });
    return entries.sort((a, b) => a.date.localeCompare(b.date));
  }

  // ===========================================================================
  // DEMO BACKEND - keeps everything in this browser's localStorage
  // Bookings are saved as a map: booking id -> booking.
  // ===========================================================================
  const demoBackend = {
    async getSettings() {
      const saved = readJson(KEYS.demoSettings, null);
      if (saved) {
        const checked = checkSettings(saved);
        if (checked.settings) return checked.settings;
        console.warn('The saved demo settings have problems; using the built-in template.', checked.problems);
      }
      return templateSettings();
    },

    async saveSettings(settings) {
      writeJson(KEYS.demoSettings, settings);
      return deepCopy(settings);
    },

    // All saved bookings (booking id -> booking), adding samples on first use
    async readAll() {
      if (!hasKey(KEYS.demoBookings)) {
        const initial = {};
        let history = [];
        if (!seedingDisabled()) {
          const samples = buildDemoSeed(await demoBackend.getSettings());
          samples.forEach(b => { initial[b.id] = b; });
          history = buildSeedHistory(samples);
        }
        writeJson(KEYS.demoBookings, initial);
        writeJson(KEYS.demoHistory, history);
      }
      return readJson(KEYS.demoBookings, {});
    },

    async insert(booking) {
      const all = await demoBackend.readAll();
      all[booking.id] = booking;
      writeJson(KEYS.demoBookings, all);
    },

    async save(booking) {
      return demoBackend.insert(booking);
    },

    async listHistory() {
      return readJson(KEYS.demoHistory, []);
    },

    async addHistory(entry) {
      const history = readJson(KEYS.demoHistory, []);
      history.push(entry);
      writeJson(KEYS.demoHistory, history.slice(-DEMO_HISTORY_LIMIT));
    },

    // "Reset Map": forget demo bookings and history (samples come back next load)
    async resetLocalBookings() {
      removeKey(KEYS.demoBookings);
      removeKey(KEYS.demoHistory);
    }
  };

  // ===========================================================================
  // LIVE BACKEND - Supabase database (REST API), with a browser copy (cache)
  // so the map still shows bookings if the connection drops.
  // ===========================================================================
  // A signed-in admin's login token (set by admin/auth.js). Requests then run
  // with the admin's rights instead of the public key's.
  // TODO(milestone-4): row-level security must decide what each token may do.
  let accessToken = null;

  function supabaseHeaders(extra) {
    return Object.assign({
      'apikey': SITE.supabaseKey,
      'Authorization': `Bearer ${accessToken || SITE.supabaseKey}`
    }, extra || {});
  }

  // --- DATABASE ROW <-> BOOKING ---
  // The Supabase table uses snake_case column names.
  function rowToBooking(row) {
    const booking = {
      boothId: row.booth_id,
      boothCategory: row.booth_category,
      boothDimensions: row.booth_dimensions,
      name: row.contact_name,
      email: row.email,
      phone: row.phone,
      business: row.business_name,
      pricePaid: row.price_paid,
      payMode: row.payment_mode,
      transactionId: row.transaction_id,
      createdAt: row.created_at || ''
    };
    // Newer columns, once the migration has added them (see the TODO above)
    if (row.id) booking.id = row.id;
    if (row.seq) booking.seq = row.seq;
    if (row.booth_type) booking.boothType = row.booth_type;
    if (row.status) booking.status = row.status;
    if (row.notes) booking.notes = row.notes;
    if (row.cancel_reason) booking.cancelReason = row.cancel_reason;
    if (row.cancelled_at) booking.cancelledAt = row.cancelled_at;
    if (row.full_price !== undefined && row.full_price !== null) booking.fullPrice = Number(row.full_price);
    if (row.deposit_price !== undefined && row.deposit_price !== null) booking.depositPrice = Number(row.deposit_price);
    if (Array.isArray(row.payments)) booking.payments = row.payments;
    return booking;
  }

  function bookingToRow(booking) {
    const row = {
      booth_id: booking.boothId,
      booth_category: booking.boothCategory,
      booth_dimensions: booking.boothDimensions,
      contact_name: booking.name,
      business_name: booking.business,
      email: booking.email,
      phone: booking.phone,
      price_paid: booking.pricePaid,
      payment_mode: booking.payMode,
      transaction_id: booking.transactionId
    };
    if (LIVE_SCHEMA_HAS_ADMIN_COLUMNS) {
      Object.assign(row, {
        id: booking.id, seq: booking.seq, booth_type: booking.boothType, status: booking.status,
        notes: booking.notes, cancel_reason: booking.cancelReason || null, cancelled_at: booking.cancelledAt || null,
        full_price: booking.fullPrice, deposit_price: booking.depositPrice, payments: booking.payments
      });
    }
    return row;
  }

  // Can the older table (without the new columns) hold this booking?
  function fitsOlderTable(booking) {
    return booking.status === 'active' && !booking.notes &&
           booking.payments.every(p => (p.method === 'paypal' || p.method === 'card') && !p.voided);
  }

  function requireNewColumns(booking) {
    if (!LIVE_SCHEMA_HAS_ADMIN_COLUMNS && !fitsOlderTable(booking)) {
      throw storeError('needs_migration', 'The live database needs the Milestone 4 update before it can save this change.');
    }
  }

  // Full bookings (with personal details) are kept only in this page's
  // memory, and forgotten on Sign out (store.forgetPrivateData).
  let liveMemory = {};

  // The fields of a booking that may be kept in localStorage: enough to show
  // the booth as taken on the map, nothing about the vendor
  const CACHE_FIELDS = ['id', 'seq', 'boothId', 'boothType', 'boothCategory', 'boothDimensions', 'status', 'createdAt'];

  function cacheCopy(booking) {
    const copy = {};
    CACHE_FIELDS.forEach(field => { if (booking[field] !== undefined) copy[field] = booking[field]; });
    return copy;
  }

  function writeCache(bookings) {
    const copy = {};
    Object.keys(bookings).forEach(id => { copy[id] = cacheCopy(bookings[id]); });
    writeJson(KEYS.liveCache, copy);
  }

  // The browser copy; an older copy that still has personal details is
  // cleaned up straight away
  function readCache() {
    const saved = readJson(KEYS.liveCache, {});
    const cached = isPlainObject(saved) ? saved : {};
    const hasPrivate = Object.values(cached).some(b => isPlainObject(b) && Object.keys(b).some(f => !CACHE_FIELDS.includes(f)));
    if (hasPrivate) writeCache(cached);
    const clean = {};
    Object.keys(cached).forEach(id => { if (isPlainObject(cached[id])) clean[id] = cacheCopy(cached[id]); });
    return clean;
  }

  const liveBackend = {
    async getSettings() {
      // TODO(milestone-4): load settings from a database "settings" table
      // (readable by everyone, writable only by owners with row-level security).
      return templateSettings();
    },

    async saveSettings() {
      // TODO(milestone-4): save settings to the database "settings" table.
      throw storeError('not_available', 'Saving settings is not available in live mode yet (planned for Milestone 4).');
    },

    async readAll() {
      // Start from the browser copy (booths only) and this page's memory,
      // so the map works offline
      let bookings = Object.assign({}, readCache(), liveMemory);
      try {
        const response = await fetch(`${SITE.supabaseUrl}/rest/v1/bookings`, { method: 'GET', headers: supabaseHeaders() });
        if (response.ok) {
          const fromDatabase = {};
          (await response.json()).forEach(row => {
            const booking = rowToBooking(row);
            fromDatabase[booking.id || booking.boothId] = booking;
          });
          // Database entries win over the browser copy
          bookings = Object.assign({}, bookings, fromDatabase);
          liveMemory = fromDatabase;
          writeCache(bookings);
        } else {
          console.warn("Supabase fetch failed: ", response.statusText);
        }
      } catch (err) {
        console.warn("Supabase connection offline or blocked. Using the browser copy of bookings.", err);
      }
      return bookings;
    },

    async insert(booking) {
      requireNewColumns(booking);
      liveMemory[booking.id] = booking;
      const cache = readCache();
      cache[booking.id] = booking;
      writeCache(cache);
      try {
        const response = await fetch(`${SITE.supabaseUrl}/rest/v1/bookings`, {
          method: 'POST',
          headers: supabaseHeaders({ 'Content-Type': 'application/json', 'Prefer': 'return=minimal' }),
          body: JSON.stringify(bookingToRow(booking))
        });
        if (!response.ok) console.warn("Supabase insert responded with error status:", response.status);
      } catch (err) {
        console.error("Failed to save booking to Supabase:", err);
      }
    },

    async save(booking) {
      requireNewColumns(booking);
      const where = LIVE_SCHEMA_HAS_ADMIN_COLUMNS ? `id=eq.${encodeURIComponent(booking.id)}`
                                                  : `booth_id=eq.${encodeURIComponent(booking.boothId)}`;
      try {
        const response = await fetch(`${SITE.supabaseUrl}/rest/v1/bookings?${where}`, {
          method: 'PATCH',
          headers: supabaseHeaders({ 'Content-Type': 'application/json', 'Prefer': 'return=minimal' }),
          body: JSON.stringify(bookingToRow(booking))
        });
        if (!response.ok) console.warn("Supabase PATCH failed: ", response.statusText);
      } catch (err) {
        console.error("Failed to patch Supabase database: ", err);
      }
      liveMemory[booking.id] = booking;
      const cache = readCache();
      cache[booking.id] = booking;
      writeCache(cache);
    },

    async findBooking(query) {
      // TODO(milestone-4): this lets the public key search bookings with
      // wildcard (substring) matches. It must become an exact-match,
      // server-side lookup (a Supabase RPC) that only returns the caller's
      // own booking, with exact transaction id and normalised phone digits.
      let queryUrl = `${SITE.supabaseUrl}/rest/v1/bookings?email=ilike.${encodeURIComponent(query.email)}`;
      if (query.transactionId) {
        queryUrl += `&transaction_id=ilike.*${encodeURIComponent(query.transactionId)}*`;
      } else {
        queryUrl += `&contact_name=ilike.*${encodeURIComponent(query.name)}*&phone=ilike.*${encodeURIComponent(query.phone)}*`;
      }

      let response;
      try {
        response = await fetch(queryUrl, { method: 'GET', headers: supabaseHeaders() });
      } catch (err) {
        // Offline: search what this page has in memory (the browser copy
        // has no emails, so it cannot be searched)
        console.error("Supabase lookup failed: ", err);
        return Object.values(liveMemory).find(b => matchesQuery(b, query)) || null;
      }
      if (!response.ok) throw storeError('lookup_failed', `Database query failed: ${response.statusText}`);
      const data = await response.json();
      return data.length ? rowToBooking(data[0]) : null;
    },

    async listHistory() {
      if (!LIVE_SCHEMA_HAS_ADMIN_COLUMNS) return [];
      try {
        const response = await fetch(`${SITE.supabaseUrl}/rest/v1/history?order=date.asc`, { headers: supabaseHeaders() });
        if (!response.ok) return [];
        return (await response.json()).map(r => ({ date: r.date, user: r.user_email, action: r.action, bookingId: r.booking_id, summary: r.summary,
                                                    details: r.details || undefined }));
      } catch (err) {
        return [];
      }
    },

    async addHistory(entry) {
      // TODO(milestone-4): the public page also writes history entries (new
      // bookings, balance payments); allow that with an insert-only rule or
      // a database trigger instead.
      if (!LIVE_SCHEMA_HAS_ADMIN_COLUMNS) return;
      try {
        await fetch(`${SITE.supabaseUrl}/rest/v1/history`, {
          method: 'POST',
          headers: supabaseHeaders({ 'Content-Type': 'application/json', 'Prefer': 'return=minimal' }),
          body: JSON.stringify({ date: entry.date, user_email: entry.user, action: entry.action, booking_id: entry.bookingId, summary: entry.summary,
                                 details: entry.details || null })
        });
      } catch (err) {
        console.warn('Could not save the history entry:', err);
      }
    },

    // "Reset Map": forget the browser copy (the database is not changed)
    async resetLocalBookings() {
      removeKey(KEYS.liveCache);
      liveMemory = {};
    }
  };

  const backend = MODE === 'live' ? liveBackend : demoBackend;

  // ===========================================================================
  // HISTORY LOG - every change is written down: who, what, when
  // ===========================================================================
  // The signed-in admin, asked fresh from admin/auth.js every time (so a
  // page cannot claim to be someone else), or null. The public page has no
  // auth.js, so there it is always null.
  async function signedInAdmin() {
    if (!window.auth || typeof window.auth.currentUser !== 'function') return null;
    try {
      return await window.auth.currentUser();
    } catch (err) {
      console.warn('Could not check who is signed in:', err);
      return null;
    }
  }

  // Who is making changes: the admin's email, or "website" for vendors
  async function actorName() {
    const admin = await signedInAdmin();
    return (admin && admin.email) || 'website';
  }

  // Throw unless a signed-in owner is making this change
  async function requireOwner() {
    const admin = await signedInAdmin();
    if (!admin) throw storeError('not_signed_in', 'Please sign in as an owner first.');
    if (admin.role !== 'owner') throw storeError('owner_only', 'Only an owner can do this.');
    return admin;
  }

  // Write one history entry. `details` (optional) are the facts behind the
  // summary, used to show it in either language.
  async function logHistory(action, bookingId, summary, details) {
    const entry = {
      date: new Date().toISOString(),
      user: await actorName(),
      action: action,
      bookingId: bookingId || '',
      summary: String(summary || '')
    };
    if (details) entry.details = details;
    await backend.addHistory(entry);
  }

  // ===========================================================================
  // BOOKING RULES - the same for demo and live
  // ===========================================================================
  // All bookings in the full shape, oldest first
  async function listBookings() {
    const settings = await backend.getSettings();
    const all = await backend.readAll();
    return Object.keys(all)
      .map(key => normalizeBooking(all[key], settings, key))
      .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  }

  async function getBooking(id) {
    const booking = (await listBookings()).find(b => b.id === id);
    if (!booking) throw storeError('not_found', `No booking found with id ${id}.`);
    return booking;
  }

  // Throw "booth_taken" if another active booking holds this booth
  function checkBoothFree(bookings, boothId, exceptId) {
    if (bookings.some(b => b.boothId === boothId && b.status === 'active' && b.id !== exceptId)) {
      throw storeError('booth_taken', `Booth ${boothId} is already booked.`);
    }
  }

  // The next free id for a new booking of a booth: "14", then "14~2", ...
  function nextBookingId(bookings, boothId) {
    let seq = bookings.filter(b => b.boothId === boothId).length + 1;
    const taken = (id) => bookings.some(b => b.id === id);
    let id = seq === 1 ? boothId : `${boothId}~${seq}`;
    while (taken(id)) { seq += 1; id = `${boothId}~${seq}`; }
    return { id, seq };
  }

  // --- ONE CHANGE AT A TIME ---
  // While a booking is being saved, a second change to the same booking (or
  // a second booking of the same booth) is refused with the code "busy".
  // This stops a double click from saving a payment twice.
  const busyKeys = new Set();

  async function oneAtATime(keys, work) {
    if (keys.some(key => busyKeys.has(key))) {
      throw storeError('busy', 'This booking is being saved already. Please wait a moment.');
    }
    keys.forEach(key => busyKeys.add(key));
    try {
      return await work();
    } finally {
      keys.forEach(key => busyKeys.delete(key));
    }
  }

  const bookingKey = (id) => `booking:${id}`;
  const boothKey = (boothId) => `booth:${boothId}`;

  // Save a new booking. Payments may be given as `payments` (new shape) or
  // as the older pricePaid + transactionId fields.
  async function addBooking(details) {
    checkFieldLimits(details);
    return oneAtATime([boothKey(details.boothId)], () => addBookingNow(details));
  }

  async function addBookingNow(details) {
    const settings = await backend.getSettings();
    const bookings = await listBookings();
    checkBoothFree(bookings, details.boothId);
    const { id, seq } = nextBookingId(bookings, details.boothId);
    const createdAt = new Date().toISOString();
    const booking = normalizeBooking(Object.assign({}, details, {
      id: id, seq: seq, status: 'active', createdAt: createdAt,
      cancelReason: undefined, cancelledAt: undefined
    }), settings);

    if (Array.isArray(details.payments)) {
      let left = booking.fullPrice;
      const recordedBy = await actorName();
      booking.payments = details.payments.map(p => {
        const payment = checkPayment(Object.assign({ date: createdAt }, p), left, recordedBy);
        left = cents(left - payment.amount);
        return payment;
      });
      addDerivedFields(booking);
    }
    await backend.insert(booking);
    const paid = booking.amountPaid > 0 ? `, paid $${booking.amountPaid}` : '';
    await logHistory('booking_added', booking.id, `Booth ${booking.boothId} booked by ${booking.business || booking.name}${paid}`,
      { booth: booking.boothId, business: booking.business || booking.name, amount: booking.amountPaid });
    return booking;
  }

  // Change contact details or notes. Other fields are ignored.
  const EDITABLE_FIELDS = ['name', 'email', 'phone', 'business', 'notes'];

  async function updateBooking(id, changes) {
    checkFieldLimits(changes);
    return oneAtATime([bookingKey(id)], async () => {
      const booking = await getBooking(id);
      const changed = EDITABLE_FIELDS.filter(f => changes[f] !== undefined && String(changes[f]) !== String(booking[f] ?? ''));
      changed.forEach(field => { booking[field] = String(changes[field]); });
      if (!changed.length) return booking;
      booking.updatedAt = new Date().toISOString();
      await backend.save(booking);
      await logHistory('booking_edited', booking.id, `Booth ${booking.boothId}: changed ${changed.join(', ')}`,
        { booth: booking.boothId, fields: changed });
      return booking;
    });
  }

  // Add a payment: { amount, method, txId, date }. It may not be more than
  // the balance due, and the booking must not be cancelled.
  async function addPayment(id, details) {
    return oneAtATime([bookingKey(id)], async () => {
      const booking = await getBooking(id);
      if (booking.status === 'cancelled') throw storeError('booking_cancelled', 'This booking is cancelled.');
      const payment = checkPayment(details, booking.balanceDue, await actorName());
      booking.payments = sortPayments(booking.payments.concat([payment]));
      addDerivedFields(booking);
      booking.updatedAt = new Date().toISOString();
      await backend.save(booking);
      await logHistory('payment_recorded', booking.id,
        `Payment of $${payment.amount} (${payment.method}${payment.txId ? ', ' + payment.txId : ''}) for booth ${booking.boothId}`,
        { booth: booking.boothId, amount: payment.amount, method: payment.method, reference: payment.txId });
      return booking;
    });
  }

  // Online payments (PayPal, card) can only be voided by an owner, because
  // the money has to be refunded through PayPal or the card company.
  const ONLINE_METHODS = ['paypal', 'card'];

  // Void a payment that was entered by mistake or refunded. `paymentId` is
  // the payment's `id`. The payment stays listed (marked voided, with who,
  // when and why) but no longer counts.
  async function voidPayment(id, paymentId, reason) {
    checkFieldLimits({ voidReason: reason });
    const admin = await signedInAdmin();
    if (!admin) throw storeError('not_signed_in', 'Please sign in first.');
    return oneAtATime([bookingKey(id)], async () => {
      const booking = await getBooking(id);
      const payment = typeof paymentId === 'string' ? booking.payments.find(p => p.id === paymentId) : null;
      if (!payment) throw storeError('payment_not_found', 'This payment was not found.');
      if (payment.voided) throw storeError('already_voided', 'This payment is already voided.');
      if (ONLINE_METHODS.includes(payment.method) && admin.role !== 'owner') {
        throw storeError('owner_only', 'Only an owner can void an online payment.');
      }
      Object.assign(payment, {
        voided: true, voidedBy: admin.email, voidedAt: new Date().toISOString(), voidReason: String(reason || '').trim()
      });
      addDerivedFields(booking);
      booking.updatedAt = payment.voidedAt;
      await backend.save(booking);
      const why = payment.voidReason ? `: ${payment.voidReason}` : '';
      await logHistory('payment_voided', booking.id, `Payment of $${payment.amount} (${payment.method}) for booth ${booking.boothId} voided${why}`,
        { booth: booking.boothId, amount: payment.amount, method: payment.method, reason: payment.voidReason });
      return booking;
    });
  }

  // Cancel a booking: the booth becomes free again on the public map
  async function cancelBooking(id, reason) {
    checkFieldLimits({ cancelReason: reason });
    return oneAtATime([bookingKey(id)], async () => {
      const booking = await getBooking(id);
      if (booking.status === 'cancelled') return booking;
      booking.status = 'cancelled';
      booking.cancelReason = String(reason || '').trim();
      booking.cancelledAt = new Date().toISOString();
      addDerivedFields(booking);
      await backend.save(booking);
      const why = booking.cancelReason ? `: ${booking.cancelReason}` : '';
      await logHistory('booking_cancelled', booking.id, `Booth ${booking.boothId} (${booking.business}) cancelled${why}`,
        { booth: booking.boothId, business: booking.business, reason: booking.cancelReason });
      return booking;
    });
  }

  // Undo a cancellation, only if the booth is still on the map with the
  // same booth type, and nobody else has booked it since
  async function restoreBooking(id) {
    const before = await getBooking(id);
    return oneAtATime([bookingKey(id), boothKey(before.boothId)], async () => {
      const bookings = await listBookings();
      const booking = bookings.find(b => b.id === id);
      if (booking.status === 'active') return booking;
      checkBoothStillThere(await backend.getSettings(), booking);
      checkBoothFree(bookings, booking.boothId, booking.id);
      booking.status = 'active';
      booking.cancelReason = '';
      booking.cancelledAt = '';
      addDerivedFields(booking);
      await backend.save(booking);
      await logHistory('booking_restored', booking.id, `Booth ${booking.boothId} (${booking.business}) restored`,
        { booth: booking.boothId, business: booking.business });
      return booking;
    });
  }

  // Throw "booth_gone" if the booking's booth is no longer on the map, or
  // "booth_type_gone" if its booth type was removed or the booth now has
  // another type
  function checkBoothStillThere(settings, booking) {
    const booth = (settings.booths || []).find(b => b.id === booking.boothId);
    if (!booth) throw storeError('booth_gone', `Booth ${booking.boothId} is no longer on the map.`);
    if (!hasOwn(settings.boothTypes, booking.boothType) || booth.type !== booking.boothType) {
      throw storeError('booth_type_gone', `Booth ${booking.boothId} no longer has the booth type of this booking.`);
    }
  }

  // Vendor lookup: only active bookings can be found
  async function findBooking(query) {
    if (backend.findBooking) {
      const found = await backend.findBooking(query);
      return found ? normalizeBooking(found, await backend.getSettings()) : null;
    }
    const all = await listBookings();
    return all.find(b => b.status === 'active' && matchesQuery(b, query)) || null;
  }

  // ===========================================================================
  // SETTINGS MAY NEVER BREAK A BOOKING
  // Every booking needs its booth and its booth type. New settings are
  // refused (whoever saves them: map editor, booth types, backup restore) if,
  // compared with the settings saved now, they would:
  //   - remove a booth that has ANY booking, active or cancelled (a booth
  //     with a new number counts as removed)   -> booked_booth_removed
  //   - give a booth with an ACTIVE booking another type -> booked_booth_retyped
  //   - remove a booth type that any booking uses        -> booked_type_removed
  // (Booths that use a missing type are already a problem in checkSettings.)
  // Returns a list of { code, values } like checkSettings; [] = fine.
  // Bookings whose booth was already missing before are left alone, so an
  // old mistake never blocks every save.
  // TODO(milestone-4): in live mode the database must enforce the same
  // rules (e.g. a settings-saving RPC or trigger), because a browser check
  // alone can be skipped.
  // ===========================================================================
  function bookingConflicts(before, after, bookings) {
    const oldBooths = new Map((before.booths || []).map(b => [b.id, b]));
    const newBooths = new Map((after.booths || []).map(b => [b.id, b]));
    const removed = new Set();
    const retyped = new Set();
    const types = new Set();
    bookings.forEach(booking => {
      const old = oldBooths.get(booking.boothId);
      const now = newBooths.get(booking.boothId);
      if (old && !now) removed.add(booking.boothId);
      if (old && now && booking.status === 'active' && now.type !== old.type) retyped.add(booking.boothId);
      if (hasOwn(before.boothTypes, booking.boothType) && !hasOwn(after.boothTypes, booking.boothType)) types.add(booking.boothType);
    });
    const boothList = (ids) => Array.from(ids).map(id => `#${id}`).join(', ');
    const problems = [];
    if (removed.size) problems.push({ code: 'booked_booth_removed', values: { booths: boothList(removed) } });
    if (retyped.size) problems.push({ code: 'booked_booth_retyped', values: { booths: boothList(retyped) } });
    if (types.size) {
      const names = Array.from(types).map(key => `"${typeLabel(before, key)}"`).join(', ');
      problems.push({ code: 'booked_type_removed', values: { types: names } });
    }
    return problems;
  }

  // The booking problems new (checked) settings would cause, compared with
  // the settings saved now
  async function settingsBookingProblems(newSettings) {
    const before = await backend.getSettings();
    return bookingConflicts(before, newSettings, await listBookings());
  }

  // Owners only (checked here, not only on the page). The settings are
  // checked and rebuilt from the known fields before they are saved, and
  // refused if they would break a booking (see bookingConflicts).
  // `part` (optional) says what was changed, for the history log.
  const SETTINGS_PARTS = {
    map: 'Booth map published', types: 'Booth types and prices saved', event: 'Event details saved'
  };

  async function saveSettings(settings, part) {
    await requireOwner();
    const checked = checkSettings(settings);
    if (!checked.settings) {
      const error = storeError('invalid_settings', 'The settings have problems and were not saved.');
      error.problems = checked.problems;
      throw error;
    }
    const conflicts = await settingsBookingProblems(checked.settings);
    if (conflicts.length) {
      const error = storeError('bookings_conflict', 'The settings would break existing bookings and were not saved: ' +
        conflicts.map(p => Object.values(p.values).join(' ')).join('; '));
      error.problems = conflicts;
      throw error;
    }
    const saved = await backend.saveSettings(checked.settings);
    const known = Object.prototype.hasOwnProperty.call(SETTINGS_PARTS, part);
    await logHistory('settings_saved', '', known ? SETTINGS_PARTS[part] : 'Event settings saved', known ? { part: part } : undefined);
    return saved;
  }

  // Run fn() when the settings are saved in another tab of this browser
  // (e.g. an owner presses Publish on the admin page), so the public page
  // can redraw. Demo mode only.
  // TODO(milestone-4): in live mode, poll or subscribe to the settings table.
  function onSettingsChanged(fn) {
    if (MODE !== 'demo') return;
    window.addEventListener('storage', (event) => {
      if (event.key === KEYS.demoSettings) fn();
    });
  }

  // History entries, oldest first. With a booking id: only that booking's.
  async function listHistory(bookingId) {
    const all = await backend.listHistory();
    return bookingId ? all.filter(e => e.bookingId === bookingId) : all;
  }

  // ===========================================================================
  // PUBLIC STORE - the only thing the rest of the site uses
  // ===========================================================================
  window.store = {
    mode: MODE,                                   // "demo" or "live"
    getSettings: () => backend.getSettings(),
    saveSettings: saveSettings,
    listBookings: listBookings,
    getBooking: getBooking,
    addBooking: addBooking,
    findBooking: findBooking,
    updateBooking: updateBooking,
    addPayment: addPayment,
    voidPayment: voidPayment,
    cancelBooking: cancelBooking,
    restoreBooking: restoreBooking,
    listHistory: listHistory,
    logHistory: logHistory,
    resetLocalBookings: () => backend.resetLocalBookings(),
    onSettingsChanged: onSettingsChanged,
    setAccessToken: (token) => { accessToken = token || null; },
    // Sign out: forget the bookings with personal details kept in memory
    forgetPrivateData: () => { liveMemory = {}; },

    // Helpers for the pages and the tests
    normalizeBooking: normalizeBooking,
    bookingStatus: bookingStatus,
    paymentFromTxId: paymentFromTxId,
    paymentMethods: PAYMENT_METHODS,
    onlineMethods: ONLINE_METHODS,
    resolveMode: resolveMode,
    buildDemoSeed: buildDemoSeed,
    matchesQuery: matchesQuery,
    checkSettings: checkSettings,
    settingsWarnings: settingsWarnings,
    bookingConflicts: bookingConflicts,
    settingsBookingProblems: settingsBookingProblems,
    isGoogleMapsLink: isGoogleMapsLink,
    emailPattern: EMAIL_PATTERN,
    idPattern: ID_PATTERN,                     // booth ids and booth type keys
    hexColor: HEX_COLOR,                       // colours like "#ffcc80"
    fieldLimits: FIELD_LIMITS,
    settingsLimits: SETTINGS_LIMITS,

    // Only for tests.js: the live backend, to check what it keeps in the browser
    forTests: { liveBackend: liveBackend }
  };
})();
