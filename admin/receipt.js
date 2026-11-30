/*
   RECEIPTS - printable receipt for one booking
   ============================================
   This file has two jobs:
   1. On admin.html it makes the "Receipt" links in the bookings table and
      the details panel (window.adminReceipts).
   2. On receipt.html it draws the receipt for ?booth=<booth id> (or a
      specific booking with &booking=<id>), for signed-in admins only.
      Anyone else is sent to the admin sign-in page.

   The receipt is bilingual (language button) and prints in the language
   shown. "Print / Save as PDF" uses the browser's own print window.
   In demo mode a large "DEMO – NOT A REAL RECEIPT" mark is shown and printed.

   Receipt numbers never change for a booking: HAI-<year booked>-<booth>-<n>,
   where n counts the bookings of that booth (1 for the first, 2 if it was
   cancelled and booked again, ...).
*/
(function () {
  'use strict';

  const TEXT = window.ADMIN_TEXT;
  const PASS_ON_PARAMS = ['mode', 'seed', 'lang']; // kept when moving between admin pages

  // ===========================================================================
  // LINKS (used on admin.html)
  // ===========================================================================
  // "a=1&b=2" from [[name, value], ...]. encodeURIComponent keeps "~" as it
  // is (booking ids like "14~2"), so the address can be passed on as ?next=
  function queryText(pairs) {
    return pairs.map(([name, value]) => `${encodeURIComponent(name)}=${encodeURIComponent(value)}`).join('&');
  }

  // ?mode=..., ?seed=... and ?lang=... of the current address, to pass on
  function passOnPairs() {
    const current = new URLSearchParams(window.location.search);
    return PASS_ON_PARAMS.filter(name => current.has(name)).map(name => [name, current.get(name)]);
  }

  // Address of the receipt for a booking, keeping ?mode=... and similar
  function receiptUrl(booking) {
    const pairs = [['booth', booking.boothId]];
    if (booking.status === 'cancelled' || booking.seq > 1) pairs.push(['booking', booking.id]);
    return `receipt.html?${queryText(pairs.concat(passOnPairs()))}`;
  }

  // Small "Receipt" link for the bookings table
  function receiptLink(booking) {
    const app = window.adminApp;
    const link = makeEl('a', 'btn-small btn-link', `🧾 ${app.t('btn_receipt')}`);
    link.href = receiptUrl(booking);
    link.setAttribute('data-receipt-for', booking.id);
    link.setAttribute('aria-label', app.t('aria_receipt', { booth: booking.boothId }));
    return link;
  }

  // The "Receipt" link in the details panel points at the open booking
  function updateDetailLink(booking) {
    const link = document.getElementById('detail-receipt-link');
    if (link) link.href = receiptUrl(booking);
  }

  window.adminReceipts = { receiptUrl, receiptLink, updateDetailLink };

  // Everything below only runs on receipt.html
  if (!document.getElementById('receipt-root')) return;

  // ===========================================================================
  // RECEIPT PAGE
  // ===========================================================================
  let lang = 'en';
  let settings = null;
  let booking = null;

  function t(key, values) {
    const text = (TEXT[lang] && TEXT[lang][key]) || TEXT.en[key] || key;
    return values ? fillText(text, values) : text;
  }

  function receiptNumber(b) {
    const year = new Date(b.createdAt).getFullYear() || new Date().getFullYear();
    return `HAI-${year}-${b.boothId}-${b.seq || 1}`;
  }

  function methodText(payment) {
    const name = t(`method_${payment.method}`);
    return payment.demo ? t('method_demo', { method: name }) : name;
  }

  // Which booking to show: ?booking=<id>, or the active booking of ?booth=,
  // or else the latest cancelled booking of that booth
  function chooseBooking(bookings, params) {
    if (params.get('booking')) return bookings.find(b => b.id === params.get('booking')) || null;
    const ofBooth = bookings.filter(b => b.boothId === params.get('booth'));
    return ofBooth.find(b => b.status === 'active') || ofBooth[ofBooth.length - 1] || null;
  }

  // Send people who are not signed in to the admin sign-in page, with
  // ?next=<this receipt> so they come back here after signing in
  function goToSignIn() {
    const current = new URLSearchParams(window.location.search);
    const receiptPairs = ['booth', 'booking'].filter(name => current.has(name)).map(name => [name, current.get(name)]);
    const pairs = passOnPairs();
    pairs.push(['next', `receipt.html?${queryText(receiptPairs.concat(passOnPairs()))}`]);
    window.location.replace(`admin.html?${new URLSearchParams(pairs).toString()}`);
  }

  // --- DRAWING THE RECEIPT ---
  // A "label: value" line
  function line(parent, labelKey, value, className) {
    const row = makeEl('div', `receipt-line${className ? ' ' + className : ''}`);
    row.appendChild(makeEl('span', 'receipt-line-label', t(labelKey)));
    row.appendChild(makeEl('span', 'receipt-line-value', value));
    parent.appendChild(row);
    return row;
  }

  function section(root, titleKey) {
    const block = makeEl('section', 'receipt-block');
    if (titleKey) block.appendChild(makeEl('h2', null, t(titleKey)));
    root.appendChild(block);
    return block;
  }

  // Organization, event and the receipt number
  function drawHeader(root) {
    const event = settings.event || {};
    const head = makeEl('header', 'receipt-head');
    head.appendChild(makeEl('p', 'receipt-org', pickLanguage(event.organizer, lang) || t('receipt_org_fallback')));
    const eventName = pickLanguage(event.name, lang);
    if (eventName) head.appendChild(makeEl('p', 'receipt-event', eventName));
    const dates = formatDateRange(event.dates, lang); // shared.js
    if (dates) head.appendChild(makeEl('p', 'muted receipt-dates', dates));
    if (event.venue && event.venue.address) head.appendChild(makeEl('p', 'muted', event.venue.address));
    head.appendChild(makeEl('h1', 'receipt-title', t('receipt_page_title')));
    root.appendChild(head);
    const meta = section(root);
    line(meta, 'receipt_number', receiptNumber(booking), 'receipt-number');
    line(meta, 'receipt_issued', displayDay(new Date(), lang));
    line(meta, 'th_booked', displayDay(booking.createdAt, lang));
  }

  function drawVendorAndBooth(root) {
    const vendor = section(root, 'receipt_vendor');
    line(vendor, 'label_business', booking.business || '');
    line(vendor, 'label_contact_name', booking.name || '');
    if (booking.email) line(vendor, 'label_email', booking.email);
    if (booking.phone) line(vendor, 'label_phone', booking.phone);

    const booth = settings.booths.find(b => b.id === booking.boothId);
    const type = settings.boothTypes[booking.boothType];
    const place = section(root, 'label_booth');
    line(place, 'label_booth', `#${(booth && booth.label) || booking.boothId}`);
    line(place, 'th_type', type ? pickLanguage(type.name, lang) : (booking.boothCategory || ''));
    line(place, 'receipt_size', booking.boothDimensions || (type && type.size) || '');
  }

  function drawPayments(root) {
    const block = section(root, 'payments_title');
    const table = makeEl('table', 'data-table receipt-payments');
    const head = table.createTHead().insertRow();
    ['th_date', 'label_method', 'th_reference', 'th_amount'].forEach(key => {
      const th = makeEl('th', key === 'th_amount' ? 'num' : null, t(key));
      th.scope = 'col';
      head.appendChild(th);
    });
    const body = table.createTBody();
    if (!booking.payments.length) body.insertRow().appendChild(makeEl('td', 'muted', t('payments_none'))).colSpan = 4;
    booking.payments.forEach(p => {
      const row = body.insertRow();
      // Voided payments stay listed, struck through, and do not count
      if (p.voided) row.className = 'payment-voided';
      const method = p.voided ? `${methodText(p)} – ${t('receipt_voided')}` : methodText(p);
      [displayDay(p.date, lang), method].forEach(text => row.appendChild(makeEl('td', null, text)));
      row.appendChild(makeEl('td', 'cell-wrap', displayReference(p.txId)));
      row.appendChild(makeEl('td', 'num', formatMoney(p.amount)));
    });
    block.appendChild(table);
  }

  function drawTotals(root) {
    const block = section(root);
    block.classList.add('receipt-totals');
    line(block, 'label_full_price', formatMoney(booking.fullPrice));
    line(block, 'receipt_total_paid', formatMoney(booking.amountPaid), 'receipt-strong');
    line(block, 'th_balance', formatMoney(booking.balanceDue), 'receipt-strong'); // 0 when cancelled
    line(block, 'th_status', t(`status_${store.bookingStatus(booking)}`));
    if (booking.status === 'cancelled') block.appendChild(makeEl('p', 'receipt-note', t('receipt_cancelled_note', { date: displayDay(booking.cancelledAt, lang) })));
    if (store.mode === 'demo') block.appendChild(makeEl('p', 'receipt-note', t('receipt_demo_note')));
    root.appendChild(makeEl('p', 'receipt-thanks', t('receipt_thanks')));
  }

  function render() {
    const root = document.getElementById('receipt-root');
    root.innerHTML = '';
    if (!booking) {
      root.appendChild(makeEl('p', 'form-message form-message-error', t('receipt_not_found')));
      return;
    }
    drawHeader(root);
    drawVendorAndBooth(root);
    drawPayments(root);
    drawTotals(root);
    document.title = `${t('receipt_page_title')} ${receiptNumber(booking)}`;
  }

  // --- LANGUAGE ---
  function setLanguage(newLang) {
    lang = newLang === 'hm' ? 'hm' : 'en';
    saveLanguagePref(lang);
    setDocumentLanguage(lang);
    applyTranslations(TEXT[lang]);
    document.getElementById('btn-language-toggle').textContent = languageButtonText(lang); // names the language it switches to
    if (settings) render();
  }

  // --- BACK BUTTON AFTER SIGNING OUT ---
  // A page shown again from the browser's memory: if nobody is signed in
  // any more, hide the receipt at once and go to the sign-in page
  async function recheckSession() {
    let user = null;
    try {
      user = await auth.currentUser();
    } catch (err) {
      user = null;
    }
    if (user) return;
    document.getElementById('receipt-root').innerHTML = '';
    goToSignIn();
  }

  // --- START ---
  async function start() {
    window.addEventListener('pageshow', (event) => {
      if (event.persisted) recheckSession();
    });
    let user = null;
    try {
      user = await auth.currentUser();
    } catch (err) {
      console.warn('Could not check who is signed in:', err);
    }
    if (!user) return goToSignIn();

    setLanguage(detectStartLanguage());
    document.getElementById('demo-watermark').hidden = store.mode !== 'demo';
    document.getElementById('btn-print').addEventListener('click', () => window.print());
    document.getElementById('btn-language-toggle').addEventListener('click', () => setLanguage(lang === 'en' ? 'hm' : 'en'));
    const back = queryText(passOnPairs());
    document.getElementById('link-back-admin').href = `admin.html${back ? '?' + back : ''}#bookings`;

    settings = await store.getSettings();
    booking = chooseBooking(await store.listBookings(), new URLSearchParams(window.location.search));
    render();
  }

  document.addEventListener('DOMContentLoaded', () => {
    window.appReady = start();
  });
})();
