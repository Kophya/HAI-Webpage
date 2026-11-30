/*
   DATA STORE - where bookings and settings are kept
   =================================================
   Every part of the site reads and saves data through this file, never
   directly. It has two "backends", picked by the mode in site-config.js:

   - demo: everything is kept in this browser only (localStorage, with key
           names starting "hai_demo_"). The first visit gets about 20 made-up
           sample bookings so the site and charts look realistic.
   - live: bookings are kept in the Supabase database. Settings still come
           from event-settings.default.js until the admin page can save
           them to the database (Milestone 2).

   All functions are "async": call them with `await store.listBookings()`.

   A booking looks like this (the same shape in both modes):
     { boothId, boothCategory, boothDimensions, name, email, phone, business,
       pricePaid: "$350", payMode: "Deposit Payment Only" | "Full Registration Fee",
       transactionId, createdAt: ISO date text, date: readable date text }
*/
(function () {
  'use strict';

  const SITE = window.HAI_SITE || {};
  const PAGE_PARAMS = new URLSearchParams(window.location.search);

  // Browser storage key names
  const KEYS = {
    demoBookings: 'hai_demo_bookings',
    demoSettings: 'hai_demo_settings',
    liveCache: 'hai_booth_bookings' // live mode keeps a copy for offline use
  };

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
  // The same limits as the form fields (maxlength) in index.html.
  const FIELD_LIMITS = { name: 100, business: 100, email: 254, phone: 30 };

  // Throw an error if a text field is too long (code "invalid_field")
  function checkFieldLimits(fields) {
    Object.keys(FIELD_LIMITS).forEach(field => {
      if (fields[field] !== undefined && String(fields[field] ?? '').length > FIELD_LIMITS[field]) {
        const error = new Error(`${field} is longer than ${FIELD_LIMITS[field]} characters.`);
        error.code = 'invalid_field';
        throw error;
      }
    });
  }

  // --- DATABASE ROW <-> BOOKING ---
  // The Supabase table uses snake_case column names.
  function rowToBooking(row) {
    return {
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
      createdAt: row.created_at || '',
      date: displayDate(row.created_at)
    };
  }

  function bookingToRow(booking) {
    return {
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
  }

  // Only these fields may be changed by updateBooking()
  const CHANGE_TO_COLUMN = {
    pricePaid: 'price_paid',
    payMode: 'payment_mode',
    transactionId: 'transaction_id',
    name: 'contact_name',
    email: 'email',
    phone: 'phone',
    business: 'business_name'
  };

  // ===========================================================================
  // DEMO SAMPLE BOOKINGS
  // Builds about 20 made-up bookings spread over the last 6 weeks, using the
  // booths in the settings. The same settings always give the same samples.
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

  function buildDemoSeed(settings, now, count) {
    const random = seededRandom(20260601);
    const today = now ? new Date(now) : new Date();
    const wanted = count || 20;
    const prereserved = settings.prereservedIds || [];

    // Booths a vendor could book: reservable type, not taken by the organizer
    const candidates = settings.booths.filter(booth => {
      const type = settings.boothTypes[booth.type];
      return type && type.reservable && !prereserved.includes(booth.id);
    });

    // Shuffle the candidates in a repeatable way, then take the first ones
    const shuffled = candidates.slice();
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const chosen = shuffled.slice(0, Math.min(wanted, shuffled.length, SAMPLE_PEOPLE.length));

    return chosen.map((booth, index) => {
      const type = settings.boothTypes[booth.type];
      const [first, last, business] = SAMPLE_PEOPLE[index];
      const method = random() < 0.6 ? 'paypal' : 'card';

      // Spread the booking dates over the last 6 weeks (42 days), daytime hours
      const created = new Date(today.getTime());
      created.setDate(created.getDate() - Math.floor(random() * 42));
      created.setHours(8 + Math.floor(random() * 12), Math.floor(random() * 60), 0, 0);
      if (created > today) created.setTime(today.getTime() - 60 * 60 * 1000);

      // Booths with a deposit option: some pay the deposit only, some pay in
      // full, and some paid the deposit and later the balance.
      let payMode = 'Full Registration Fee';
      let pricePaid = type.fullPrice;
      let transactionId = sampleTxId(random, method);
      if (type.depositPrice < type.fullPrice) {
        const roll = random();
        if (roll < 0.5) {
          payMode = 'Deposit Payment Only';
          pricePaid = type.depositPrice;
        } else if (roll < 0.75) {
          transactionId += ' / ' + sampleTxId(random, random() < 0.5 ? 'paypal' : 'card');
        }
      }

      return {
        boothId: booth.id,
        boothCategory: type.name.en,
        boothDimensions: type.size,
        name: `${first} ${last}`,
        email: `${first}.${last}${index + 1}@example.com`.toLowerCase(),
        phone: `(479) 555-01${String(10 + index).padStart(2, '0')}`,
        business: business,
        pricePaid: `$${pricePaid}`,
        payMode: payMode,
        transactionId: transactionId,
        createdAt: created.toISOString(),
        date: displayDate(created.toISOString())
      };
    });
  }

  // ===========================================================================
  // DEMO BACKEND - keeps everything in this browser's localStorage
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

    // All bookings as a map (booth id -> booking), adding samples on first use
    async readAll() {
      if (!hasKey(KEYS.demoBookings)) {
        const initial = {};
        if (!seedingDisabled()) {
          const settings = await demoBackend.getSettings();
          buildDemoSeed(settings).forEach(b => { initial[b.boothId] = b; });
        }
        writeJson(KEYS.demoBookings, initial);
      }
      const all = readJson(KEYS.demoBookings, {});
      Object.values(all).forEach(b => { b.date = displayDate(b.createdAt) || b.date || ''; });
      return all;
    },

    async listBookings() {
      return Object.values(await demoBackend.readAll());
    },

    async addBooking(booking) {
      const all = await demoBackend.readAll();
      if (all[booking.boothId]) {
        const error = new Error(`Booth ${booking.boothId} is already booked.`);
        error.code = 'booth_taken';
        throw error;
      }
      const createdAt = new Date().toISOString();
      const saved = Object.assign({}, booking, { createdAt: createdAt, date: displayDate(createdAt) });
      all[booking.boothId] = saved;
      writeJson(KEYS.demoBookings, all);
      return saved;
    },

    async findBooking(query) {
      const all = await demoBackend.listBookings();
      return all.find(b => matchesQuery(b, query)) || null;
    },

    async updateBooking(boothId, changes) {
      const all = await demoBackend.readAll();
      if (!all[boothId]) throw new Error(`No booking found for booth ${boothId}.`);
      Object.keys(changes).forEach(field => {
        if (CHANGE_TO_COLUMN[field]) all[boothId][field] = changes[field];
      });
      all[boothId].updatedAt = new Date().toISOString();
      writeJson(KEYS.demoBookings, all);
      return all[boothId];
    },

    // "Reset Map": forget demo bookings (sample bookings come back next load)
    async resetLocalBookings() {
      removeKey(KEYS.demoBookings);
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

  const liveBackend = {
    async getSettings() {
      // TODO(milestone-2): load settings from the database settings table.
      return deepCopy(window.HAI_DEFAULT_SETTINGS);
    },

    async saveSettings() {
      // TODO(milestone-2): save settings to the database settings table.
      throw new Error('Saving settings is not available in live mode yet (planned for Milestone 2).');
    },

    async listBookings() {
      // Start from the browser copy so the map works offline
      let bookings = readJson(KEYS.liveCache, {});
      try {
        const response = await fetch(`${SITE.supabaseUrl}/rest/v1/bookings`, {
          method: 'GET',
          headers: supabaseHeaders()
        });
        if (response.ok) {
          const data = await response.json();
          const fromDatabase = {};
          data.forEach(row => { fromDatabase[row.booth_id] = rowToBooking(row); });
          // Database entries win over the browser copy
          bookings = Object.assign({}, bookings, fromDatabase);
          writeJson(KEYS.liveCache, bookings);
        } else {
          console.warn("Supabase fetch failed: ", response.statusText);
        }
      } catch (err) {
        console.warn("Supabase connection offline or blocked. Using the browser copy of bookings.", err);
      }
      return Object.values(bookings);
    },

    async addBooking(booking) {
      const createdAt = new Date().toISOString();
      const saved = Object.assign({}, booking, { createdAt: createdAt, date: displayDate(createdAt) });
      const cache = readJson(KEYS.liveCache, {});
      cache[booking.boothId] = saved;
      writeJson(KEYS.liveCache, cache);

      try {
        const response = await fetch(`${SITE.supabaseUrl}/rest/v1/bookings`, {
          method: 'POST',
          headers: supabaseHeaders({ 'Content-Type': 'application/json', 'Prefer': 'return=minimal' }),
          body: JSON.stringify(bookingToRow(booking))
        });
        if (!response.ok) {
          console.warn("Supabase insert responded with error status:", response.status);
        } else {
          console.log("Successfully logged booking to Supabase.");
        }
      } catch (err) {
        console.error("Failed to save booking to Supabase:", err);
      }
      return saved;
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
        const cached = Object.values(readJson(KEYS.liveCache, {}));
        return cached.find(b => matchesQuery(b, query)) || null;
      }

      if (!response.ok) {
        const error = new Error(`Database query failed: ${response.statusText}`);
        error.code = 'lookup_failed';
        throw error;
      }
      const data = await response.json();
      return data.length ? rowToBooking(data[0]) : null;
    },

    async updateBooking(boothId, changes) {
      const columns = {};
      Object.keys(changes).forEach(field => {
        if (CHANGE_TO_COLUMN[field]) columns[CHANGE_TO_COLUMN[field]] = changes[field];
      });

      try {
        const response = await fetch(`${SITE.supabaseUrl}/rest/v1/bookings?booth_id=eq.${encodeURIComponent(boothId)}`, {
          method: 'PATCH',
          headers: supabaseHeaders({ 'Content-Type': 'application/json', 'Prefer': 'return=minimal' }),
          body: JSON.stringify(columns)
        });
        if (!response.ok) {
          console.warn("Supabase PATCH failed: ", response.statusText);
        } else {
          console.log("Supabase booking updated.");
        }
      } catch (err) {
        console.error("Failed to patch Supabase database: ", err);
      }

      const cache = readJson(KEYS.liveCache, {});
      const updated = Object.assign({}, cache[boothId] || { boothId: boothId }, changes);
      cache[boothId] = updated;
      writeJson(KEYS.liveCache, cache);
      return updated;
    },

    // "Reset Map": forget the browser copy (the database is not changed)
    async resetLocalBookings() {
      removeKey(KEYS.liveCache);
    }
  };

  // ===========================================================================
  // PUBLIC STORE - the only thing the rest of the site uses
  // ===========================================================================
  const backend = MODE === 'live' ? liveBackend : demoBackend;

  window.store = {
    mode: MODE,                                   // "demo" or "live"
    getSettings: () => backend.getSettings(),
    saveSettings: (settings) => backend.saveSettings(settings),
    listBookings: () => backend.listBookings(),
    addBooking: async (booking) => {
      checkFieldLimits(booking);
      return backend.addBooking(booking);
    },
    findBooking: (query) => backend.findBooking(query),
    updateBooking: async (boothId, changes) => {
      checkFieldLimits(changes);
      return backend.updateBooking(boothId, changes);
    },
    resetLocalBookings: () => backend.resetLocalBookings(),
    setAccessToken: (token) => { accessToken = token || null; },

    // Exposed for tests and the admin pages
    resolveMode: resolveMode,
    buildDemoSeed: buildDemoSeed,
    matchesQuery: matchesQuery,
    fieldLimits: FIELD_LIMITS
  };
})();
