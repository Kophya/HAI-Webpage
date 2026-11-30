/*
   BOOKINGS TAB - see, search and manage every booking
   ===================================================
   - A table of bookings with search, filters, sortable columns and a totals
     row (on phones each booking is shown as a card).
   - A details panel for one booking: record a cash/check payment, cancel or
     restore the booking, edit contact details and notes, and see its
     payments and history.
   - A panel to add a walk-in booking.
   All saving goes through store.js, which also writes the history log.
   Everything shown is put on the page with textContent (never as HTML).
*/
(function () {
  'use strict';

  const app = window.adminApp;

  // --- STATE ---
  let bookings = [];      // all bookings from the store (including cancelled)
  let sortKey = 'booth';  // column the table is sorted by
  let sortDir = 1;        // 1 = A to Z / low to high, -1 = the other way
  let openId = null;      // id of the booking shown in the details panel
  let lastFocus = null;   // what had the keyboard focus before a panel opened
  let keepVisibleId = null; // a just-cancelled booking stays in the table (to undo) until the filters change
  let voidId = null;      // id of the payment waiting for "Yes, void it"

  // ===========================================================================
  // LABELS - booth numbers, type names, status and payment method texts
  // ===========================================================================
  function findBooth(boothId) {
    return app.settings.booths.find(b => b.id === boothId) || null;
  }

  // "#14", or "#1 (1-L)" when the painted number differs from the id
  function boothText(boothId) {
    const booth = findBooth(boothId);
    const label = (booth && booth.label) || boothId;
    return label === boothId ? `#${boothId}` : `#${label} (${boothId})`;
  }

  // Booth type name in the active language
  function typeName(booking) {
    const type = app.settings.boothTypes[booking.boothType];
    return type ? pickLanguage(type.name, app.lang) : (booking.boothCategory || '');
  }

  function statusText(booking) {
    return app.t(`status_${store.bookingStatus(booking)}`);
  }

  // "Cash", "PayPal (demo)", ...
  function methodText(payment) {
    const name = app.t(`method_${payment.method}`);
    return payment.demo ? app.t('method_demo', { method: name }) : name;
  }

  // Date and time: "Nov 30, 2026, 3:15 PM" in English, "11/30/2026 15:15"
  // in Hmong (shared.js)
  function dateTimeText(iso) {
    return displayDateTime(iso, app.lang);
  }

  // ===========================================================================
  // SEARCH, FILTERS AND SORTING
  // ===========================================================================
  function matchesSearch(booking, query) {
    if (!query) return true;
    const text = query.toLowerCase();
    const digits = text.replace(/\D/g, '');
    const fields = [booking.name, booking.business, booking.email, booking.phone, booking.boothId,
                    boothText(booking.boothId)].concat(booking.payments.map(p => p.txId));
    if (fields.some(f => String(f || '').toLowerCase().includes(text))) return true;
    return digits.length >= 3 && String(booking.phone || '').replace(/\D/g, '').includes(digits);
  }

  function matchesFilters(booking) {
    const status = document.getElementById('filter-status').value;
    const type = document.getElementById('filter-type').value;
    const onlyBalance = document.getElementById('filter-balance').checked;
    const bookingStatus = store.bookingStatus(booking);
    if (status === 'active' && bookingStatus === 'cancelled') return false;
    if (!['active', 'all'].includes(status) && bookingStatus !== status) return false;
    if (type && booking.boothType !== type) return false;
    if (onlyBalance && !(booking.balanceDue > 0)) return false;
    return true;
  }

  // The value a column is sorted by
  function sortValue(booking, key) {
    switch (key) {
      case 'paid': return booking.amountPaid;
      case 'balance': return booking.balanceDue;
      case 'date': return booking.createdAt || '';
      case 'type': return typeName(booking).toLowerCase();
      case 'status': return statusText(booking).toLowerCase();
      case 'booth': return booking.boothId;
      default: return String(booking[key] || '').toLowerCase();
    }
  }

  function compareBookings(a, b) {
    const x = sortValue(a, sortKey);
    const y = sortValue(b, sortKey);
    const result = typeof x === 'number' ? x - y : String(x).localeCompare(String(y), 'en', { numeric: true });
    return result * sortDir;
  }

  // The bookings that pass the search and filters, in table order.
  // export.js uses this to export exactly what is on screen.
  function filteredRows() {
    const query = document.getElementById('bookings-search').value.trim();
    return bookings.filter(b => b.id === keepVisibleId || (matchesSearch(b, query) && matchesFilters(b))).sort(compareBookings);
  }

  // Every booking, cancelled ones too, in table order (for "Export all
  // bookings"; the search and filters are not used)
  function allRows() {
    return bookings.slice().sort(compareBookings);
  }

  // The search and filters in words, for the export message, e.g.
  // 'Deposit paid, Food Vendor, search "Mai"'
  function filterText() {
    const chosen = (id) => {
      const select = document.getElementById(id);
      return select.value ? select.options[select.selectedIndex].textContent : '';
    };
    const parts = [chosen('filter-status'), chosen('filter-type')];
    if (document.getElementById('filter-balance').checked) parts.push(app.t('filter_balance_due'));
    const query = document.getElementById('bookings-search').value.trim();
    if (query) parts.push(app.t('export_filter_search', { text: query }));
    return parts.filter(Boolean).join(', ');
  }

  // Search or filters changed: show exactly what they ask for again
  function filtersChanged() {
    keepVisibleId = null;
    renderTable();
  }

  // ===========================================================================
  // TABLE
  // ===========================================================================
  // One table cell. `labelKey` is shown before the value in the phone layout.
  function cell(text, labelKey, className) {
    const td = makeEl('td', className || null, text);
    if (labelKey) td.setAttribute('data-label', app.t(labelKey));
    return td;
  }

  function statusBadge(booking) {
    return makeEl('span', `status-badge status-${store.bookingStatus(booking)}`, statusText(booking));
  }

  function bookingRow(booking) {
    const row = document.createElement('tr');
    row.setAttribute('data-booking-id', booking.id);
    if (booking.status === 'cancelled') row.classList.add('row-cancelled');
    row.appendChild(cell(boothText(booking.boothId), 'th_booth', 'cell-booth'));
    row.appendChild(cell(booking.business, 'th_business', 'cell-strong'));
    row.appendChild(cell(booking.name, 'th_contact'));
    row.appendChild(cell(booking.phone, 'th_phone'));
    row.appendChild(cell(booking.email, 'th_email', 'cell-wrap'));
    row.appendChild(cell(typeName(booking), 'th_type'));
    const statusCell = cell('', 'th_status');
    statusCell.appendChild(statusBadge(booking));
    row.appendChild(statusCell);
    row.appendChild(cell(formatMoney(booking.amountPaid), 'th_paid', 'num'));
    row.appendChild(cell(formatMoney(booking.balanceDue), 'th_balance', 'num'));
    row.appendChild(cell(displayDay(booking.createdAt, app.lang), 'th_booked'));
    row.appendChild(actionsCell(booking));
    return row;
  }

  // "Details" button (receipt.js adds a receipt link here too)
  function actionsCell(booking) {
    const td = cell('', 'th_actions', 'cell-actions');
    const details = makeEl('button', 'btn-small', app.t('btn_details'));
    details.type = 'button';
    details.setAttribute('data-open-booking', booking.id);
    details.setAttribute('aria-label', app.t('aria_details', { booth: boothText(booking.boothId) }));
    details.addEventListener('click', () => openDetail(booking.id, details));
    td.appendChild(details);
    if (window.adminReceipts) td.appendChild(window.adminReceipts.receiptLink(booking));
    return td;
  }

  // Totals of the rows shown: how many, paid and balance due
  function totalsRow(rows) {
    const row = makeEl('tr', 'totals-row');
    const label = cell(app.t('totals_label', { count: rows.length }), null, 'cell-strong');
    label.colSpan = 7;
    row.appendChild(label);
    const paid = rows.reduce((sum, b) => sum + b.amountPaid, 0);
    const due = rows.reduce((sum, b) => sum + b.balanceDue, 0); // cancelled bookings owe $0
    row.appendChild(cell(formatMoney(paid), 'th_paid', 'num cell-strong'));
    row.appendChild(cell(formatMoney(due), 'th_balance', 'num cell-strong'));
    row.appendChild(cell('', null));
    row.appendChild(cell('', null));
    row.id = 'bookings-totals';
    return row;
  }

  // Show which column is sorted (arrow + aria-sort for screen readers)
  function renderSortIndicators() {
    document.querySelectorAll('#bookings-table th[data-sort]').forEach(th => {
      const active = th.getAttribute('data-sort') === sortKey;
      th.setAttribute('aria-sort', active ? (sortDir === 1 ? 'ascending' : 'descending') : 'none');
      th.classList.toggle('sorted', active);
    });
  }

  function renderTable() {
    const body = document.getElementById('bookings-table-body');
    const foot = document.getElementById('bookings-table-foot');
    if (!body) return;
    const rows = filteredRows();
    body.innerHTML = '';
    rows.forEach(b => body.appendChild(bookingRow(b)));
    foot.innerHTML = '';
    foot.appendChild(totalsRow(rows));
    document.getElementById('bookings-empty').hidden = rows.length > 0;
    renderSortIndicators();
    // The export button says how many bookings it exports (the rows shown)
    app.setText(document.getElementById('btn-export-csv'), rows.length === 1 ? 'btn_export_shown_one' : 'btn_export_shown', { count: rows.length });
  }

  // Booth type filter: "All booth types" plus each type in the settings
  function fillTypeFilter() {
    const select = document.getElementById('filter-type');
    const chosen = select.value;
    select.innerHTML = '';
    const all = makeEl('option', null, app.t('filter_all_types'));
    all.value = '';
    select.appendChild(all);
    Object.keys(app.settings.boothTypes).forEach(key => {
      const option = makeEl('option', null, pickLanguage(app.settings.boothTypes[key].name, app.lang));
      option.value = key;
      select.appendChild(option);
    });
    select.value = chosen;
  }

  // ===========================================================================
  // LOADING
  // ===========================================================================
  async function reload() {
    try {
      bookings = await store.listBookings();
    } catch (err) {
      console.error('Could not load bookings:', err);
      app.showMessage('bookings-message', 'error_load_bookings');
      return;
    }
    renderTable();
    if (openId) await renderDetail();
  }

  // ===========================================================================
  // PANELS - open over the page; Escape or Close closes them
  // ===========================================================================
  // While a panel is open, everything behind it is "inert": it cannot be
  // clicked or reached with the Tab key, and screen readers skip it.
  const BEHIND_PANELS = ['.admin-topbar', '.admin-tabs', '.admin-main', '#demo-banner'];

  function setBackgroundInert(inert) {
    BEHIND_PANELS.forEach(selector => {
      const el = document.querySelector(selector);
      if (el) el.inert = inert;
    });
  }

  function openPanel(panelId, opener) {
    lastFocus = opener || document.activeElement;
    const panel = document.getElementById(panelId);
    panel.hidden = false;
    document.body.classList.add('panel-open');
    setBackgroundInert(true);
    const close = panel.querySelector('.panel-head button');
    if (close) close.focus();
  }

  // Where the keyboard focus goes after closing: the Details button of the
  // booking's row (the table may have been redrawn while the panel was
  // open), or else whatever opened the panel
  function focusAfterClose(bookingId) {
    const rowButton = bookingId && Array.from(document.querySelectorAll('[data-open-booking]'))
      .find(button => button.getAttribute('data-open-booking') === bookingId);
    const target = rowButton || (lastFocus && document.body.contains(lastFocus) ? lastFocus : null);
    if (target) target.focus();
  }

  function closePanel(panelId) {
    const panel = document.getElementById(panelId);
    if (!panel || panel.hidden) return;
    panel.hidden = true;
    document.body.classList.remove('panel-open');
    setBackgroundInert(false);
    const closedId = panelId === 'booking-panel' ? openId : null;
    if (panelId === 'booking-panel') openId = null;
    focusAfterClose(closedId);
  }

  // ===========================================================================
  // DETAILS PANEL
  // ===========================================================================
  async function openDetail(id, opener) {
    openId = id;
    app.clearFieldErrors(document.getElementById('booking-panel'));
    app.hideMessage('detail-message');
    document.getElementById('cancel-confirm').hidden = true;
    document.getElementById('void-confirm').hidden = true;
    await renderDetail(true);
    openPanel('booking-panel', opener);
  }

  function currentBooking() {
    return bookings.find(b => b.id === openId) || null;
  }

  // One "label: value" line in the summary list
  function summaryItem(list, labelKey, value) {
    list.appendChild(makeEl('dt', null, app.t(labelKey)));
    const dd = makeEl('dd', null, typeof value === 'string' ? value : '');
    if (value instanceof Node) dd.appendChild(value);
    list.appendChild(dd);
  }

  function renderSummary(booking) {
    const type = app.settings.boothTypes[booking.boothType];
    const list = document.getElementById('detail-summary');
    list.innerHTML = '';
    summaryItem(list, 'th_status', statusBadge(booking));
    summaryItem(list, 'th_type', `${typeName(booking)}${booking.boothDimensions ? ' · ' + booking.boothDimensions : ''}`);
    summaryItem(list, 'label_full_price', formatMoney(booking.fullPrice));
    summaryItem(list, 'th_paid', formatMoney(booking.amountPaid));
    summaryItem(list, 'th_balance', formatMoney(booking.balanceDue));
    summaryItem(list, 'th_booked', dateTimeText(booking.createdAt));
    if (booking.status === 'cancelled') {
      summaryItem(list, 'label_cancelled_on', dateTimeText(booking.cancelledAt));
      if (booking.cancelReason) summaryItem(list, 'label_cancel_reason_short', booking.cancelReason);
    }
    if (!type) summaryItem(list, 'label_note', app.t('warning_unknown_type'));
  }

  // Can the signed-in admin void this payment? Staff: cash, check, other.
  // Owners: also online payments (they must refund them in PayPal first).
  function canVoid(payment) {
    if (payment.voided || !app.user) return false;
    return app.user.role === 'owner' || !store.onlineMethods.includes(payment.method);
  }

  // "Voided by staff@example.com on Nov 30, 2026 (Typed twice)"
  function voidNoteText(payment) {
    const values = { user: payment.voidedBy || '', date: dateTimeText(payment.voidedAt), reason: payment.voidReason || '' };
    return app.t(payment.voidReason ? 'void_note_reason' : 'void_note', values);
  }

  function voidButton(payment) {
    const button = makeEl('button', 'btn-small btn-danger', app.t('btn_void'));
    button.type = 'button';
    button.setAttribute('data-void-payment', payment.id);
    button.setAttribute('aria-label', app.t('aria_void', { amount: formatMoney(payment.amount), method: methodText(payment) }));
    button.addEventListener('click', () => askVoid(payment.id));
    return button;
  }

  function paymentRow(payment) {
    const row = document.createElement('tr');
    if (payment.voided) row.classList.add('payment-voided');
    row.appendChild(cell(displayDay(payment.date, app.lang)));
    row.appendChild(cell(methodText(payment)));
    row.appendChild(cell(displayReference(payment.txId), null, 'cell-wrap'));
    row.appendChild(cell(formatMoney(payment.amount), null, 'num'));
    row.appendChild(cell(payment.recordedBy || '', null, 'cell-wrap'));
    const actions = cell('', null, 'cell-actions');
    if (canVoid(payment)) actions.appendChild(voidButton(payment));
    row.appendChild(actions);
    return row;
  }

  // The line under a voided payment: who voided it, when and why
  function voidNoteRow(payment) {
    const row = makeEl('tr', 'void-note-row');
    const note = cell(voidNoteText(payment), null, 'void-note');
    note.colSpan = 6;
    row.appendChild(note);
    return row;
  }

  function renderPayments(booking) {
    const body = document.getElementById('detail-payments');
    body.innerHTML = '';
    if (!booking.payments.length) {
      const empty = cell(app.t('payments_none'), null, 'muted');
      empty.colSpan = 6;
      body.appendChild(makeEl('tr')).appendChild(empty);
    }
    booking.payments.forEach(payment => {
      body.appendChild(paymentRow(payment));
      if (payment.voided) body.appendChild(voidNoteRow(payment));
    });
  }

  // A history line in the active language, made from the entry's details
  // (booth, amount, method, ...). Older entries without details show the
  // English summary that was saved with them.
  function historyText(entry) {
    const details = entry.details;
    let key = `history_${entry.action}`;
    if (!details || !app.has(key)) return entry.summary || '';
    if (entry.action === 'booking_added' && details.amount > 0) key = 'history_booking_added_paid';
    const values = {
      booth: details.booth ? boothText(details.booth) : '',
      business: details.business || '',
      amount: formatMoney(details.amount),
      method: details.method ? app.t(`method_${details.method}`) : '',
      fields: (details.fields || []).map(field => app.t(`field_${field}`)).join(', ')
    };
    const parts = [app.t(key, values)];
    if (details.reference) parts.push(app.t('history_reference', { reference: displayReference(details.reference) }));
    if (details.reason) parts.push(app.t('history_reason', { reason: details.reason }));
    return parts.join(' – ');
  }

  async function renderHistory(booking) {
    const list = document.getElementById('detail-history');
    let entries = [];
    try {
      entries = await store.listHistory(booking.id);
    } catch (err) {
      console.warn('Could not load the history:', err);
    }
    list.innerHTML = '';
    if (!entries.length) list.appendChild(makeEl('li', 'muted', app.t('history_none')));
    entries.slice().reverse().forEach(entry => {
      const item = makeEl('li');
      const user = entry.user === 'website' ? app.t('history_user_website') : entry.user;
      item.appendChild(makeEl('strong', null, app.t(`action_${entry.action}`)));
      item.appendChild(makeEl('span', 'history-meta', ` · ${dateTimeText(entry.date)} · ${user}`));
      item.appendChild(makeEl('div', 'history-summary', historyText(entry)));
      list.appendChild(item);
    });
  }

  // Fill the edit form (only when the panel opens, so typing is not lost)
  function fillEditForm(booking) {
    document.getElementById('edit-name').value = booking.name || '';
    document.getElementById('edit-business').value = booking.business || '';
    document.getElementById('edit-email').value = booking.email || '';
    document.getElementById('edit-phone').value = booking.phone || '';
    document.getElementById('edit-notes').value = booking.notes || '';
  }

  // Payment form: amount defaults to the balance, date to today
  function fillPaymentForm(booking) {
    const form = document.getElementById('form-payment');
    form.hidden = booking.status === 'cancelled' || booking.balanceDue <= 0;
    document.getElementById('payment-amount').value = booking.balanceDue > 0 ? plainAmount(booking.balanceDue) : '';
    document.getElementById('payment-amount').max = plainAmount(booking.balanceDue);
    document.getElementById('payment-reference').value = '';
    document.getElementById('payment-date').value = isoDay(new Date());
  }

  async function renderDetail(fillForms) {
    const booking = currentBooking();
    if (!booking) return;
    const title = document.getElementById('detail-title');
    title.textContent = `${app.t('th_booth')} ${boothText(booking.boothId)} – ${booking.business || booking.name}`;
    renderSummary(booking);
    renderPayments(booking);
    const cancelled = booking.status === 'cancelled';
    document.getElementById('btn-cancel-booking').hidden = cancelled;
    document.getElementById('btn-restore-booking').hidden = !cancelled;
    if (fillForms) {
      fillEditForm(booking);
      fillPaymentForm(booking);
    }
    if (window.adminReceipts) window.adminReceipts.updateDetailLink(booking);
    await renderHistory(booking);
  }

  // ===========================================================================
  // CHECKING FORMS - messages appear next to the field
  // ===========================================================================
  function isEmail(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  }

  // A typed amount as a number (NaN if it is not a number)
  function parseAmount(text) {
    const cleaned = String(text ?? '').replace(/[$,\s]/g, '');
    return cleaned === '' ? NaN : Number(cleaned);
  }

  // An <input type="date"> value as a date at noon local time (so the day
  // does not shift in other time zones), or null
  function dateFromInput(value) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '');
    if (!match) return null;
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12);
    return isNaN(date.getTime()) ? null : date;
  }

  // Check contact fields with ids "<prefix>-name", "<prefix>-business", ...
  // Returns the values, or null after showing the messages.
  function readContact(prefix) {
    const value = (field) => document.getElementById(`${prefix}-${field}`).value.trim();
    const values = { name: value('name'), business: value('business'), email: value('email'), phone: value('phone'), notes: value('notes') };
    let ok = true;
    if (!values.name) { app.showFieldError(`${prefix}-name`, 'error_required_name'); ok = false; }
    if (!values.business) { app.showFieldError(`${prefix}-business`, 'error_required_business'); ok = false; }
    if (values.email && !isEmail(values.email)) { app.showFieldError(`${prefix}-email`, 'auth_error_invalid_email'); ok = false; }
    Object.keys(values).forEach(field => {
      const limit = store.fieldLimits[field];
      if (limit && values[field].length > limit) { app.showFieldError(`${prefix}-${field}`, 'error_too_long', { limit }); ok = false; }
    });
    return ok ? values : null;
  }

  // Check an amount field: more than 0 and not more than `max`
  function checkAmount(inputId, max, optional) {
    const text = document.getElementById(inputId).value;
    if (optional && String(text).trim() === '') return 0;
    const amount = parseAmount(text);
    if (!(amount > 0)) { app.showFieldError(inputId, 'error_amount_positive'); return null; }
    if (Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-6) { app.showFieldError(inputId, 'error_amount_decimals'); return null; }
    if (roundMoney(amount) > roundMoney(max)) { app.showFieldError(inputId, 'error_amount_too_high', { amount: formatMoney(max) }); return null; }
    return roundMoney(amount);
  }

  // Turn an error from store.js into a message next to a field or on top
  function showStoreError(err, prefix, messageBoxId) {
    console.warn('Saving failed:', err);
    const fieldFor = { amount_too_high: 'amount', invalid_amount: 'amount', booth_taken: 'booth', invalid_date: 'date' };
    if (err.code === 'owner_only' || err.code === 'not_signed_in') return app.showMessage(messageBoxId, `auth_error_${err.code}`);
    const field = err.code === 'invalid_field' ? err.field : fieldFor[err.code];
    const input = field && document.getElementById(`${prefix}-${field === 'txId' ? 'reference' : field}`);
    const key = app.errorKey(err, 'store_error_');
    if (input) app.showFieldError(input.id, key, { limit: store.fieldLimits[err.field] });
    else app.showMessage(messageBoxId, key);
  }

  // ===========================================================================
  // ACTIONS IN THE DETAILS PANEL
  // ===========================================================================
  // Each action first checks the form (messages appear at once), then saves
  // with app.whileSaving(), which disables the button so a double click
  // saves only once.
  function saveEdit(event) {
    event.preventDefault();
    const form = document.getElementById('form-edit-booking');
    app.clearFieldErrors(form);
    app.hideMessage('detail-message');
    const values = readContact('edit');
    if (!values) return;
    return app.whileSaving('btn-save-booking', async () => {
      try {
        await store.updateBooking(openId, values);
        app.showMessage('detail-message', 'booking_saved', null, 'success');
      } catch (err) {
        showStoreError(err, 'edit', 'detail-message');
      }
      await reload();
    });
  }

  function recordPayment(event) {
    event.preventDefault();
    const booking = currentBooking();
    const form = document.getElementById('form-payment');
    app.clearFieldErrors(form);
    app.hideMessage('detail-message');
    const amount = checkAmount('payment-amount', booking.balanceDue);
    const date = dateFromInput(document.getElementById('payment-date').value);
    if (!date) app.showFieldError('payment-date', 'error_date');
    if (amount === null || !date) return;
    const payment = {
      amount: amount,
      method: document.getElementById('payment-method').value,
      txId: document.getElementById('payment-reference').value.trim(),
      date: date.toISOString()
    };
    return app.whileSaving('btn-record-payment', async () => {
      try {
        await store.addPayment(openId, payment);
        app.showMessage('detail-message', 'payment_recorded_msg', { amount: formatMoney(amount) }, 'success');
      } catch (err) {
        showStoreError(err, 'payment', 'detail-message');
      }
      await reload();
      fillPaymentForm(currentBooking());
    });
  }

  // Ask before cancelling: names the booth and the business, and the money
  // already paid (any refund is arranged separately)
  function askCancel() {
    const booking = currentBooking();
    const values = { booth: boothText(booking.boothId), business: booking.business || booking.name, amount: formatMoney(booking.amountPaid) };
    app.setText(document.getElementById('cancel-confirm-text'), booking.amountPaid > 0 ? 'confirm_cancel_paid' : 'confirm_cancel', values);
    document.getElementById('cancel-reason').value = '';
    document.getElementById('cancel-confirm').hidden = false;
    document.getElementById('cancel-reason').focus();
  }

  function confirmCancel() {
    const reason = document.getElementById('cancel-reason').value.trim();
    app.clearFieldErrors(document.getElementById('cancel-confirm'));
    if (reason.length > store.fieldLimits.cancelReason) {
      app.showFieldError('cancel-reason', 'error_too_long', { limit: store.fieldLimits.cancelReason });
      return;
    }
    return app.whileSaving('btn-cancel-confirm', async () => {
      try {
        await store.cancelBooking(openId, reason);
        keepVisibleId = openId;
        document.getElementById('cancel-confirm').hidden = true;
        app.showMessage('detail-message', 'booking_cancelled_msg', null, 'success');
      } catch (err) {
        showStoreError(err, 'cancel', 'detail-message');
      }
      await reload();
      fillPaymentForm(currentBooking());
    });
  }

  function restore() {
    const booking = currentBooking();
    app.hideMessage('detail-message');
    return app.whileSaving('btn-restore-booking', async () => {
      try {
        await store.restoreBooking(booking.id);
        app.showMessage('detail-message', 'booking_restored_msg', null, 'success');
      } catch (err) {
        const key = err.code === 'booth_taken' ? 'error_restore_taken' : app.errorKey(err, 'store_error_');
        app.showMessage('detail-message', key, { booth: boothText(booking.boothId) });
      }
      await reload();
      fillPaymentForm(currentBooking());
    });
  }

  // Ask before voiding: "Void $200 cash payment?" with an optional reason
  function askVoid(paymentId) {
    const payment = currentBooking().payments.find(p => p.id === paymentId);
    if (!payment) return;
    voidId = paymentId;
    app.clearFieldErrors(document.getElementById('void-confirm'));
    app.setText(document.getElementById('void-confirm-text'), 'confirm_void',
      { amount: formatMoney(payment.amount), method: app.t(`void_method_${payment.method}`) });
    document.getElementById('void-reason').value = '';
    document.getElementById('void-confirm').hidden = false;
    document.getElementById('void-reason').focus();
  }

  function confirmVoid() {
    const reason = document.getElementById('void-reason').value.trim();
    app.clearFieldErrors(document.getElementById('void-confirm'));
    app.hideMessage('detail-message');
    if (reason.length > store.fieldLimits.voidReason) {
      app.showFieldError('void-reason', 'error_too_long', { limit: store.fieldLimits.voidReason });
      return;
    }
    const payment = currentBooking().payments.find(p => p.id === voidId);
    if (!payment) return app.showMessage('detail-message', 'store_error_payment_not_found');
    return app.whileSaving('btn-void-confirm', async () => {
      try {
        await store.voidPayment(openId, voidId, reason);
        document.getElementById('void-confirm').hidden = true;
        app.showMessage('detail-message', 'payment_voided_msg', { amount: formatMoney(payment.amount) }, 'success');
      } catch (err) {
        showStoreError(err, 'void', 'detail-message');
      }
      await reload();
      fillPaymentForm(currentBooking());
    });
  }

  // ===========================================================================
  // WALK-IN BOOKING
  // ===========================================================================
  // Booths with no active booking that the organizer has not pre-reserved
  function freeBooths() {
    const taken = new Set(bookings.filter(b => b.status === 'active').map(b => b.boothId));
    const prereserved = app.settings.prereservedIds || [];
    return app.settings.booths.filter(b => !taken.has(b.id) && !prereserved.includes(b.id) && app.settings.boothTypes[b.type]);
  }

  // Booth list grouped by booth type, with each type's full price
  function fillBoothSelect() {
    const select = document.getElementById('walkin-booth');
    select.innerHTML = '';
    const first = makeEl('option', null, app.t('choose_booth'));
    first.value = '';
    select.appendChild(first);
    const free = freeBooths();
    Object.keys(app.settings.boothTypes).forEach(typeKey => {
      const booths = free.filter(b => b.type === typeKey)
        .sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
      if (!booths.length) return;
      const type = app.settings.boothTypes[typeKey];
      const group = document.createElement('optgroup');
      group.label = `${pickLanguage(type.name, app.lang)} (${formatMoney(type.fullPrice)})`;
      booths.forEach(b => {
        const option = makeEl('option', null, boothText(b.id));
        option.value = b.id;
        group.appendChild(option);
      });
      select.appendChild(group);
    });
  }

  function openWalkin() {
    const form = document.getElementById('form-walkin');
    form.reset();
    app.clearFieldErrors(form);
    app.hideMessage('walkin-message');
    fillBoothSelect();
    openPanel('walkin-panel', document.getElementById('btn-add-walkin'));
  }

  function saveWalkin(event) {
    event.preventDefault();
    const form = document.getElementById('form-walkin');
    app.clearFieldErrors(form);
    app.hideMessage('walkin-message');
    const boothId = document.getElementById('walkin-booth').value;
    const booth = findBooth(boothId);
    if (!booth) app.showFieldError('walkin-booth', 'error_choose_booth');
    const contact = readContact('walkin');
    const fullPrice = booth ? app.settings.boothTypes[booth.type].fullPrice : 0;
    const amount = checkAmount('walkin-amount', fullPrice, true);
    if (!booth || !contact || amount === null) return;
    const booking = walkinBooking(booth, contact, amount);
    return app.whileSaving('btn-walkin-save', async () => {
      try {
        const saved = await store.addBooking(booking);
        closePanel('walkin-panel');
        app.showMessage('bookings-message', 'walkin_added', { booth: boothText(saved.boothId) }, 'success');
        await reload();
      } catch (err) {
        showStoreError(err, 'walkin', 'walkin-message');
        await reload();
        fillBoothSelect();
      }
    });
  }

  // The new booking for the store, with the booth type's current prices
  function walkinBooking(booth, contact, amount) {
    const type = app.settings.boothTypes[booth.type];
    const booking = Object.assign({
      boothId: booth.id, boothType: booth.type, boothCategory: type.name.en, boothDimensions: type.size,
      fullPrice: type.fullPrice, depositPrice: type.depositPrice, payments: []
    }, contact);
    if (amount > 0) {
      booking.payments.push({
        amount: amount,
        method: document.getElementById('walkin-method').value,
        txId: document.getElementById('walkin-reference').value.trim()
      });
    }
    return booking;
  }

  // ===========================================================================
  // EVENTS
  // ===========================================================================
  function setupTableEvents() {
    document.getElementById('bookings-search').addEventListener('input', filtersChanged);
    ['filter-status', 'filter-type', 'filter-balance'].forEach(id => {
      document.getElementById(id).addEventListener('change', filtersChanged);
    });
    document.querySelectorAll('#bookings-table th[data-sort] .sort-btn').forEach(button => {
      button.addEventListener('click', () => {
        const key = button.closest('th').getAttribute('data-sort');
        sortDir = key === sortKey ? -sortDir : 1;
        sortKey = key;
        renderTable();
      });
    });
  }

  function setupPanelEvents() {
    document.getElementById('btn-detail-close').addEventListener('click', () => closePanel('booking-panel'));
    document.getElementById('btn-walkin-close').addEventListener('click', () => closePanel('walkin-panel'));
    document.getElementById('form-edit-booking').addEventListener('submit', saveEdit);
    document.getElementById('form-payment').addEventListener('submit', recordPayment);
    document.getElementById('btn-cancel-booking').addEventListener('click', askCancel);
    document.getElementById('btn-cancel-confirm').addEventListener('click', confirmCancel);
    document.getElementById('btn-cancel-keep').addEventListener('click', () => { document.getElementById('cancel-confirm').hidden = true; });
    document.getElementById('btn-restore-booking').addEventListener('click', restore);
    document.getElementById('btn-void-confirm').addEventListener('click', confirmVoid);
    document.getElementById('btn-void-keep').addEventListener('click', () => { document.getElementById('void-confirm').hidden = true; });
    document.getElementById('btn-add-walkin').addEventListener('click', openWalkin);
    document.getElementById('form-walkin').addEventListener('submit', saveWalkin);
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      closePanel('walkin-panel');
      closePanel('booking-panel');
    });
  }

  app.onReady(async () => {
    setupTableEvents();
    setupPanelEvents();
    fillTypeFilter();
    await reload();
  });
  app.onSection('bookings', reload);
  // Booth types or booths changed (Booth map or Booth types & prices tab)
  app.onSettings(() => {
    fillTypeFilter();
    renderTable();
  });
  app.onLanguage(() => {
    if (!app.user) return;
    fillTypeFilter();
    renderTable();
    if (openId) renderDetail();
  });

  // Tools for export.js, receipt links and the tests
  window.adminBookings = {
    filteredRows: filteredRows,
    allRows: allRows,
    filterText: filterText,
    reload: reload,
    openDetail: openDetail,
    boothText: boothText,
    typeName: typeName,
    statusText: statusText,
    methodText: methodText,
    get all() { return bookings; }
  };
})();
