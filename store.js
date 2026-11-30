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
           from event-settings.default.js until the admin page can save
           them to the database (Milestone 2, part B).

   The booking rules (who may book, how much is still owed, what goes in the
   history log) are written once, in the "BOOKING RULES" section, and work
   the same with both backends. The backends only read and write.

   All functions are "async": call them with `await store.listBookings()`.

   A booking looks like this (the same shape in both modes):
     { id, seq, boothId, boothType, boothCategory, boothDimensions,
       name, email, phone, business, notes,
       status: 'active' | 'cancelled', cancelReason, cancelledAt,
       fullPrice, depositPrice,           price of the booth when it was booked
       payments: [ { amount, method, demo, txId, date, recordedBy } ],
       createdAt, date,
       amountPaid, balanceDue,            worked out from payments and fullPrice
       pricePaid, payMode, transactionId  older text fields, kept in step }

   `id` is the booth id for the first booking of a booth ("14"), and e.g.
   "14~2" if booth 14 was cancelled and booked again (`seq` is 2).
   Payment methods: paypal, card, cash, check, other. `demo` is true for
   pretend payments made in demo mode.

   A history entry looks like: { date, user, action, bookingId, summary }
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
    liveCache: 'hai_booth_bookings' // live mode keeps a copy for offline use
  };

  // TODO(milestone-4): the live "bookings" table only has the older columns
  // (booth_id, booth_category, booth_dimensions, contact_name, business_name,
  // email, phone, price_paid, payment_mode, transaction_id, created_at).
  // Before admins use live mode, add these columns with a database migration:
  //   id text unique, seq int, booth_type text, status text, notes text,
  //   cancel_reason text, cancelled_at timestamptz, full_price numeric,
  //   deposit_price numeric, payments jsonb
  // and a "history" table (date, user_email, action, booking_id, summary),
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

  // Only the digits of a phone number: "(479) 555-0101" -> "4795550101"
  function phoneDigits(value) {
    return (value || '').toString().replace(/\D/g, '');
  }

  // Does a booking match a lookup query?
  //   { email, transactionId }  or  { email, name, phone }
  // The transaction id must be complete (one of the ids on the booking, with
  // or without its "demo-card:"-style prefix), ignoring upper/lower case.
  // Phone numbers are compared by their digits only.
  function matchesQuery(booking, query) {
    const lower = (value) => (value || '').toString().trim().toLowerCase();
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
  const FIELD_LIMITS = { name: 100, business: 100, email: 254, phone: 30, notes: 1000, cancelReason: 500, txId: 100 };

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

  // Fill in amountPaid and balanceDue, and keep the older text fields
  // (pricePaid, payMode, transactionId) in step with the payments.
  function addDerivedFields(booking) {
    booking.amountPaid = cents(booking.payments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0));
    booking.balanceDue = cents(Math.max(0, booking.fullPrice - booking.amountPaid));
    booking.pricePaid = `$${booking.amountPaid}`;
    booking.payMode = booking.balanceDue > 0 ? 'Deposit Payment Only' : 'Full Registration Fee';
    booking.transactionId = booking.payments.map(p => p.txId).filter(Boolean).join(' / ');
    booking.date = displayDate(booking.createdAt) || booking.date || '';
    return booking;
  }

  // Turn any saved booking (new or older shape) into the full booking shape.
  // `settings` gives the booth type prices for older bookings without them.
  function normalizeBooking(raw, settings, key) {
    const booking = Object.assign({}, raw);
    const booth = ((settings && settings.booths) || []).find(b => b.id === booking.boothId);
    const typeKey = booking.boothType || (booth && booth.type) || '';
    const type = (settings && settings.boothTypes && settings.boothTypes[typeKey]) || {};
    booking.id = booking.id || key || booking.boothId;
    booking.seq = Number(booking.seq) || 1;
    booking.boothType = typeKey;
    booking.status = booking.status === 'cancelled' ? 'cancelled' : 'active';
    booking.notes = booking.notes || '';
    booking.fullPrice = cents(booking.fullPrice ?? type.fullPrice ?? moneyFromText(booking.pricePaid));
    booking.depositPrice = cents(booking.depositPrice ?? type.depositPrice ?? booking.fullPrice);
    if (!Array.isArray(booking.payments)) booking.payments = legacyPayments(booking, booking.depositPrice);
    booking.payments = booking.payments.map(p => Object.assign({}, p, { amount: cents(p.amount) }));
    return addDerivedFields(booking);
  }

  // Status of a booking for people: 'cancelled', 'paid' (in full),
  // 'deposit' (part paid) or 'unpaid' (nothing paid yet)
  function bookingStatus(booking) {
    if (booking.status === 'cancelled') return 'cancelled';
    if (booking.balanceDue <= 0) return 'paid';
    return booking.amountPaid > 0 ? 'deposit' : 'unpaid';
  }

  // Check one payment before it is saved; returns the cleaned-up payment
  function checkPayment(payment, balanceDue) {
    const amount = cents(payment.amount);
    if (!(amount > 0)) throw storeError('invalid_amount', 'The amount must be more than 0.');
    if (amount > cents(balanceDue)) throw storeError('amount_too_high', 'The amount is more than the balance due.');
    if (!PAYMENT_METHODS.includes(payment.method)) throw storeError('invalid_method', 'Unknown payment method.');
    const date = payment.date ? new Date(payment.date) : new Date();
    if (isNaN(date.getTime())) throw storeError('invalid_date', 'The payment date is not a date.');
    checkFieldLimits({ txId: payment.txId });
    return {
      amount: amount,
      method: payment.method,
      demo: MODE === 'demo' ? true : !!payment.demo,
      txId: String(payment.txId || '').trim(),
      date: date.toISOString(),
      recordedBy: payment.recordedBy || actorName()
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
                         : `Payment of $${p.amount} (${p.method}) for booth ${b.boothId}`
      }));
      if (b.status === 'cancelled') {
        entries.push({ date: b.cancelledAt, user: SAMPLE_OWNER, action: 'booking_cancelled', bookingId: b.id,
                       summary: `Booth ${b.boothId} (${b.business}) cancelled: ${b.cancelReason}` });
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
      if (saved && Array.isArray(saved.booths) && saved.boothTypes) return saved;
      return deepCopy(window.HAI_DEFAULT_SETTINGS);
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
           booking.payments.every(p => p.method === 'paypal' || p.method === 'card');
  }

  function requireNewColumns(booking) {
    if (!LIVE_SCHEMA_HAS_ADMIN_COLUMNS && !fitsOlderTable(booking)) {
      throw storeError('needs_migration', 'The live database needs the Milestone 4 update before it can save this change.');
    }
  }

  const liveBackend = {
    async getSettings() {
      // TODO(milestone-2): load settings from the database settings table.
      return deepCopy(window.HAI_DEFAULT_SETTINGS);
    },

    async saveSettings() {
      // TODO(milestone-2): save settings to the database settings table.
      throw storeError('not_available', 'Saving settings is not available in live mode yet (planned for Milestone 2).');
    },

    async readAll() {
      // Start from the browser copy so the map works offline
      let bookings = readJson(KEYS.liveCache, {});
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
          writeJson(KEYS.liveCache, bookings);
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
      const cache = readJson(KEYS.liveCache, {});
      cache[booking.id] = booking;
      writeJson(KEYS.liveCache, cache);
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
      const cache = readJson(KEYS.liveCache, {});
      cache[booking.id] = booking;
      writeJson(KEYS.liveCache, cache);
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
        // Offline: search the browser copy instead
        console.error("Supabase lookup failed: ", err);
        return Object.values(readJson(KEYS.liveCache, {})).find(b => matchesQuery(b, query)) || null;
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
        return (await response.json()).map(r => ({ date: r.date, user: r.user_email, action: r.action, bookingId: r.booking_id, summary: r.summary }));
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
          body: JSON.stringify({ date: entry.date, user_email: entry.user, action: entry.action, booking_id: entry.bookingId, summary: entry.summary })
        });
      } catch (err) {
        console.warn('Could not save the history entry:', err);
      }
    },

    // "Reset Map": forget the browser copy (the database is not changed)
    async resetLocalBookings() {
      removeKey(KEYS.liveCache);
    }
  };

  const backend = MODE === 'live' ? liveBackend : demoBackend;

  // ===========================================================================
  // HISTORY LOG - every change is written down: who, what, when
  // ===========================================================================
  let actor = null; // the signed-in admin (set by the admin page), or null

  // Who is making changes: the admin's email, or "website" for vendors
  function actorName() {
    return (actor && actor.email) || 'website';
  }

  async function logHistory(action, bookingId, summary) {
    await backend.addHistory({
      date: new Date().toISOString(),
      user: actorName(),
      action: action,
      bookingId: bookingId || '',
      summary: String(summary || '')
    });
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

  // Save a new booking. Payments may be given as `payments` (new shape) or
  // as the older pricePaid + transactionId fields.
  async function addBooking(details) {
    checkFieldLimits(details);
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
      booking.payments = details.payments.map(p => {
        const payment = checkPayment(Object.assign({ date: createdAt }, p), left);
        left = cents(left - payment.amount);
        return payment;
      });
      addDerivedFields(booking);
    }
    await backend.insert(booking);
    const paid = booking.amountPaid > 0 ? `, paid $${booking.amountPaid}` : '';
    await logHistory('booking_added', booking.id, `Booth ${booking.boothId} booked by ${booking.business || booking.name}${paid}`);
    return booking;
  }

  // Change contact details or notes. Other fields are ignored.
  const EDITABLE_FIELDS = ['name', 'email', 'phone', 'business', 'notes'];

  async function updateBooking(id, changes) {
    checkFieldLimits(changes);
    const booking = await getBooking(id);
    const changed = EDITABLE_FIELDS.filter(f => changes[f] !== undefined && String(changes[f]) !== String(booking[f] ?? ''));
    changed.forEach(field => { booking[field] = String(changes[field]); });
    if (!changed.length) return booking;
    booking.updatedAt = new Date().toISOString();
    await backend.save(booking);
    await logHistory('booking_edited', booking.id, `Booth ${booking.boothId}: changed ${changed.join(', ')}`);
    return booking;
  }

  // Add a payment: { amount, method, txId, date }. It may not be more than
  // the balance due, and the booking must not be cancelled.
  async function addPayment(id, details) {
    const booking = await getBooking(id);
    if (booking.status === 'cancelled') throw storeError('booking_cancelled', 'This booking is cancelled.');
    const payment = checkPayment(details, booking.balanceDue);
    booking.payments.push(payment);
    addDerivedFields(booking);
    booking.updatedAt = new Date().toISOString();
    await backend.save(booking);
    await logHistory('payment_recorded', booking.id,
      `Payment of $${payment.amount} (${payment.method}${payment.txId ? ', ' + payment.txId : ''}) for booth ${booking.boothId}`);
    return booking;
  }

  // Cancel a booking: the booth becomes free again on the public map
  async function cancelBooking(id, reason) {
    checkFieldLimits({ cancelReason: reason });
    const booking = await getBooking(id);
    if (booking.status === 'cancelled') return booking;
    booking.status = 'cancelled';
    booking.cancelReason = String(reason || '').trim();
    booking.cancelledAt = new Date().toISOString();
    await backend.save(booking);
    const why = booking.cancelReason ? `: ${booking.cancelReason}` : '';
    await logHistory('booking_cancelled', booking.id, `Booth ${booking.boothId} (${booking.business}) cancelled${why}`);
    return booking;
  }

  // Undo a cancellation, only if nobody else has booked the booth since
  async function restoreBooking(id) {
    const bookings = await listBookings();
    const booking = bookings.find(b => b.id === id);
    if (!booking) throw storeError('not_found', `No booking found with id ${id}.`);
    if (booking.status === 'active') return booking;
    checkBoothFree(bookings, booking.boothId, booking.id);
    booking.status = 'active';
    booking.cancelReason = '';
    booking.cancelledAt = '';
    await backend.save(booking);
    await logHistory('booking_restored', booking.id, `Booth ${booking.boothId} (${booking.business}) restored`);
    return booking;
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

  async function saveSettings(settings) {
    const saved = await backend.saveSettings(settings);
    await logHistory('settings_saved', '', 'Event settings saved');
    return saved;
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
    cancelBooking: cancelBooking,
    restoreBooking: restoreBooking,
    listHistory: listHistory,
    logHistory: logHistory,
    resetLocalBookings: () => backend.resetLocalBookings(),
    setAccessToken: (token) => { accessToken = token || null; },
    setActor: (user) => { actor = user || null; },

    // Helpers for the pages and the tests
    normalizeBooking: normalizeBooking,
    bookingStatus: bookingStatus,
    paymentFromTxId: paymentFromTxId,
    paymentMethods: PAYMENT_METHODS,
    resolveMode: resolveMode,
    buildDemoSeed: buildDemoSeed,
    matchesQuery: matchesQuery,
    fieldLimits: FIELD_LIMITS
  };
})();
