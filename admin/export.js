/*
   EXPORT - spreadsheets (CSV) and settings backups
   ================================================
   - "Export to Excel (CSV)": the bookings shown in the table right now
     (after search and filters), one row per booking.
   - "Export payments (CSV)": one row per payment of those bookings.
   - "Download settings backup": the event settings as a JSON file.
   - "Restore settings backup" (owners only): load such a file again, after
     checking it and asking first. Logged in the history.

   CSV files open cleanly in Excel: they start with a "BOM" mark so Excel
   reads letters like "ê" correctly, every cell goes through csvCell() (which
   stops spreadsheet formulas), amounts are plain numbers like 1000.00 and
   dates are YYYY-MM-DD. Column names and status words are in English so
   the files are the same whoever exports them.
*/
(function () {
  'use strict';

  const app = window.adminApp;
  const BACKUP_VERSION = 1;
  const MAX_BACKUP_BYTES = 1024 * 1024; // 1 MB is far more than any settings file

  // English words for the spreadsheet (see the note at the top)
  const STATUS_WORDS = { deposit: 'Deposit paid', paid: 'Paid in full', unpaid: 'Not paid yet', cancelled: 'Cancelled' };
  const METHOD_WORDS = { paypal: 'PayPal', card: 'Card', cash: 'Cash', check: 'Check', other: 'Other' };

  // ===========================================================================
  // CSV FILES
  // ===========================================================================
  // Rows of cells -> CSV text with a BOM and Windows line endings
  function toCsv(rows) {
    return '﻿' + rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
  }

  function typeNameEn(booking) {
    const type = app.settings.boothTypes[booking.boothType];
    return type ? pickLanguage(type.name, 'en') : (booking.boothCategory || '');
  }

  const BOOKING_COLUMNS = ['Booth', 'Business', 'Contact', 'Phone', 'Email', 'Booth type', 'Status',
    'Paid', 'Balance due', 'Full price', 'Booked', 'Cancelled on', 'Cancel reason', 'Notes', 'Transaction ids'];

  function bookingCells(b) {
    return [b.boothId, b.business, b.name, b.phone, b.email, typeNameEn(b), STATUS_WORDS[store.bookingStatus(b)],
      plainAmount(b.amountPaid), plainAmount(b.status === 'cancelled' ? 0 : b.balanceDue), plainAmount(b.fullPrice),
      isoDay(b.createdAt), b.status === 'cancelled' ? isoDay(b.cancelledAt) : '', b.cancelReason || '', b.notes,
      b.payments.map(p => p.txId).filter(Boolean).join(' / ')];
  }

  function buildBookingsCsv(bookings) {
    return toCsv([BOOKING_COLUMNS].concat(bookings.map(bookingCells)));
  }

  const PAYMENT_COLUMNS = ['Booth', 'Business', 'Contact', 'Payment date', 'Method', 'Demo', 'Reference', 'Amount', 'Recorded by', 'Booking status'];

  function buildPaymentsCsv(bookings) {
    const rows = [PAYMENT_COLUMNS];
    bookings.forEach(b => b.payments.forEach(p => rows.push([
      b.boothId, b.business, b.name, isoDay(p.date), METHOD_WORDS[p.method] || p.method, p.demo ? 'yes' : 'no',
      p.txId, plainAmount(p.amount), p.recordedBy, STATUS_WORDS[store.bookingStatus(b)]
    ])));
    return toCsv(rows);
  }

  // Let the browser save some text as a file
  function downloadFile(text, fileName, type) {
    const url = URL.createObjectURL(new Blob([text], { type: type }));
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.hidden = true;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportBookings() {
    downloadFile(buildBookingsCsv(adminBookings.filteredRows()), `hai-bookings-${isoDay()}.csv`, 'text/csv;charset=utf-8');
  }

  function exportPayments() {
    downloadFile(buildPaymentsCsv(adminBookings.filteredRows()), `hai-payments-${isoDay()}.csv`, 'text/csv;charset=utf-8');
  }

  // ===========================================================================
  // SETTINGS BACKUP
  // ===========================================================================
  function buildBackup(settings) {
    return { version: BACKUP_VERSION, exportedAt: new Date().toISOString(), settings: settings };
  }

  async function downloadBackup() {
    const settings = await store.getSettings();
    downloadFile(JSON.stringify(buildBackup(settings), null, 2), `hai-settings-backup-${isoDay()}.json`, 'application/json');
  }

  const isNumber = (value) => typeof value === 'number' && isFinite(value);
  const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

  // Problems with the booth types; each problem is { key, values }
  function checkBoothTypes(types, problems) {
    if (!isObject(types) || !Object.keys(types).length) {
      problems.push({ key: 'backup_error_no_types' });
      return;
    }
    Object.keys(types).forEach(key => {
      const type = types[key];
      if (!isObject(type) || !isObject(type.name) || !type.name.en) problems.push({ key: 'backup_error_type_name', values: { type: key } });
      if (!isObject(type) || !isNumber(type.depositPrice) || !isNumber(type.fullPrice) || type.depositPrice < 0 || type.fullPrice < 0) {
        problems.push({ key: 'backup_error_type_price', values: { type: key } });
      } else if (type.depositPrice > type.fullPrice) {
        problems.push({ key: 'backup_error_type_deposit', values: { type: key } });
      }
    });
  }

  // Problems with the booths: unique ids, known types, number positions
  function checkBooths(booths, types, problems) {
    if (!Array.isArray(booths) || !booths.length) {
      problems.push({ key: 'backup_error_no_booths' });
      return;
    }
    const seen = new Set();
    booths.forEach((booth, index) => {
      const id = isObject(booth) && typeof booth.id === 'string' ? booth.id.trim() : '';
      const name = id || `#${index + 1}`;
      if (!id) problems.push({ key: 'backup_error_booth_id', values: { booth: name } });
      else if (seen.has(id)) problems.push({ key: 'backup_error_booth_twice', values: { booth: id } });
      seen.add(id);
      if (!isObject(booth)) return;
      if (!isObject(types) || !types[booth.type]) problems.push({ key: 'backup_error_booth_type', values: { booth: name, type: String(booth.type) } });
      if (!['x', 'y', 'w', 'h'].every(k => isNumber(booth[k]))) problems.push({ key: 'backup_error_booth_position', values: { booth: name } });
    });
  }

  // Check a backup file's contents. Returns a list of problems ([] = fine).
  function validateBackup(data) {
    const problems = [];
    if (!isObject(data) || !isObject(data.settings)) return [{ key: 'backup_error_not_backup' }];
    const settings = data.settings;
    checkBoothTypes(settings.boothTypes, problems);
    checkBooths(settings.booths, settings.boothTypes, problems);
    if (!isObject(settings.map) || !isNumber(settings.map.width) || !isNumber(settings.map.height)) problems.push({ key: 'backup_error_map' });
    const ids = Array.isArray(settings.booths) ? settings.booths.map(b => b && b.id) : [];
    (Array.isArray(settings.prereservedIds) ? settings.prereservedIds : []).forEach(id => {
      if (!ids.includes(id)) problems.push({ key: 'backup_error_prereserved', values: { booth: String(id) } });
    });
    if (settings.prereservedIds !== undefined && !Array.isArray(settings.prereservedIds)) problems.push({ key: 'backup_error_prereserved_list' });
    return problems;
  }

  // Show the problems as a list (plain text, in the active language)
  function showProblems(problems) {
    const list = document.getElementById('backup-problems');
    list.innerHTML = '';
    problems.slice(0, 20).forEach(p => {
      const item = makeEl('li');
      app.setText(item, p.key, p.values);
      list.appendChild(item);
    });
    list.hidden = !problems.length;
  }

  // Read the chosen file, check it, ask, then replace the settings
  async function restoreBackup(file) {
    app.hideMessage('backup-message');
    showProblems([]);
    if (!app.user || app.user.role !== 'owner') return app.showMessage('backup-message', 'auth_error_owner_only');
    if (!file) return;
    if (file.size > MAX_BACKUP_BYTES) return app.showMessage('backup-message', 'backup_error_too_big');
    let data;
    try {
      data = JSON.parse(await file.text());
    } catch (err) {
      return app.showMessage('backup-message', 'backup_error_not_json');
    }
    const problems = validateBackup(data);
    if (problems.length) {
      app.showMessage('backup-message', 'backup_has_problems');
      return showProblems(problems);
    }
    if (!window.confirm(app.t('confirm_restore_settings', { date: isoDay(data.exportedAt) || '?' }))) return;
    await saveRestored(data, file.name);
  }

  async function saveRestored(data, fileName) {
    try {
      app.settings = await store.saveSettings(data.settings);
      await store.logHistory('settings_restored', '', `Settings restored from ${fileName} (exported ${data.exportedAt || 'unknown'})`);
      app.showMessage('backup-message', 'backup_restored', null, 'success');
      await adminBookings.reload();
    } catch (err) {
      console.error('Could not restore the settings:', err);
      app.showMessage('backup-message', app.errorKey(err, 'store_error_'));
    }
  }

  // ===========================================================================
  // EVENTS
  // ===========================================================================
  app.onReady((user) => {
    document.getElementById('btn-export-csv').addEventListener('click', exportBookings);
    document.getElementById('btn-export-payments').addEventListener('click', exportPayments);
    document.getElementById('btn-backup-download').addEventListener('click', downloadBackup);
    const input = document.getElementById('backup-file');
    input.addEventListener('change', async () => {
      await restoreBackup(input.files[0]);
      input.value = ''; // so the same file can be chosen again
    });
    document.getElementById('backup-restore').hidden = user.role !== 'owner';
  });

  // Tools for the tests
  window.adminExport = {
    buildBookingsCsv: buildBookingsCsv,
    buildPaymentsCsv: buildPaymentsCsv,
    buildBackup: buildBackup,
    validateBackup: validateBackup,
    restoreBackup: restoreBackup
  };
})();
