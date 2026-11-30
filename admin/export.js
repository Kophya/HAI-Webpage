/*
   EXPORT - spreadsheets (CSV) and settings backups
   ================================================
   - "Export what's shown (N bookings) (CSV)": the bookings shown in the
     table right now (after search and filters), one row per booking.
   - "Export all bookings (CSV)": every booking, cancelled ones too; the
     search and filters are not used.
   - "Export all payments (CSV)": one row per payment of every booking;
     the search and filters are not used.
   - "Download settings backup": the event settings as a JSON file.
   - "Choose backup file…" (owners only): the file is checked and what is
     in it is shown (event name, booth types, booths, export date and any
     warnings). Nothing changes until "Restore this backup" is pressed
     ("Cancel" forgets the file). A backup that would break existing
     bookings (booked booths removed or renumbered, ...) is refused with
     the list. Restoring is logged in the history.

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

  // One row per booking. Paid and balance count only payments that are not
  // voided; a cancelled booking's balance is 0 (store.js works both out).
  // Transaction ids are shown like on screen (no "demo-paypal:" prefix).
  function bookingCells(b) {
    return [b.boothId, b.business, b.name, b.phone, b.email, typeNameEn(b), STATUS_WORDS[store.bookingStatus(b)],
      plainAmount(b.amountPaid), plainAmount(b.balanceDue), plainAmount(b.fullPrice),
      isoDay(b.createdAt), b.status === 'cancelled' ? isoDay(b.cancelledAt) : '', b.cancelReason || '', b.notes,
      b.payments.filter(p => !p.voided).map(p => displayReference(p.txId)).filter(Boolean).join(' / ')];
  }

  function buildBookingsCsv(bookings) {
    return toCsv([BOOKING_COLUMNS].concat(bookings.map(bookingCells)));
  }

  const PAYMENT_COLUMNS = ['Booth', 'Business', 'Contact', 'Payment date', 'Method', 'Demo', 'Reference', 'Amount', 'Recorded by',
    'Booking status', 'Voided', 'Voided by', 'Voided on', 'Void reason'];

  // One row per payment (oldest first), voided payments included and
  // marked "yes" in the Voided column, so the spreadsheet can leave them out
  function buildPaymentsCsv(bookings) {
    const rows = [PAYMENT_COLUMNS];
    bookings.forEach(b => b.payments.forEach(p => rows.push([
      b.boothId, b.business, b.name, isoDay(p.date), METHOD_WORDS[p.method] || p.method, p.demo ? 'yes' : 'no',
      displayReference(p.txId), plainAmount(p.amount), p.recordedBy, STATUS_WORDS[store.bookingStatus(b)],
      p.voided ? 'yes' : 'no', p.voided ? p.voidedBy || '' : '', p.voided ? isoDay(p.voidedAt) : '', p.voided ? p.voidReason || '' : ''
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

  // After a download, say what was exported, e.g.
  // "Exported the 3 bookings shown in the table (filter: Deposit paid)."
  function exportBookings() {
    const rows = adminBookings.filteredRows();
    downloadFile(buildBookingsCsv(rows), `hai-bookings-${isoDay()}.csv`, 'text/csv;charset=utf-8');
    app.showMessage('bookings-message', 'export_done', { count: rows.length, filter: adminBookings.filterText() }, 'success');
  }

  // Every booking, cancelled ones too (search and filters not used)
  function exportAllBookings() {
    const rows = adminBookings.allRows();
    downloadFile(buildBookingsCsv(rows), `hai-bookings-all-${isoDay()}.csv`, 'text/csv;charset=utf-8');
    app.showMessage('bookings-message', 'export_all_done', { count: rows.length }, 'success');
  }

  // Every payment of every booking (search and filters not used)
  function exportPayments() {
    const rows = adminBookings.allRows();
    const payments = rows.reduce((sum, b) => sum + b.payments.length, 0);
    downloadFile(buildPaymentsCsv(rows), `hai-payments-${isoDay()}.csv`, 'text/csv;charset=utf-8');
    app.showMessage('bookings-message', 'export_payments_done', { payments: payments, count: rows.length }, 'success');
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

  const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

  // A file's contents as a backup { version, exportedAt, settings }, or null.
  // A plain settings file (just the settings, no backup wrapper) is
  // accepted too, if it has booths or booth types.
  function asBackup(data) {
    if (!isObject(data)) return null;
    if (isObject(data.settings)) return data;
    if ('booths' in data || 'boothTypes' in data) return { settings: data };
    return null;
  }

  // Check a backup file's contents with the store's settings checks.
  // Returns a list of problems ([] = fine); each is { key, values } where
  // key is a text name like "backup_error_booth_twice".
  function validateBackup(data) {
    const backup = asBackup(data);
    if (!backup) return [{ key: 'backup_error_not_backup' }];
    return store.checkSettings(backup.settings).problems.map(p => ({ key: `backup_error_${p.code}`, values: p.values }));
  }

  // Problems the backup would cause for existing bookings (booked booths
  // removed or renumbered, active bookings' booths retyped, booth types of
  // bookings removed), as { key, values }. The store refuses such settings
  // anyway; asking here first gives the owner the full list.
  async function bookingProblems(backup) {
    const checked = store.checkSettings(backup.settings).settings;
    const problems = checked ? await store.settingsBookingProblems(checked) : [];
    return problems.map(p => ({ key: `backup_error_${p.code}`, values: p.values }));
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

  // Is the signed-in admin an owner right now? (asked fresh, not from the
  // page's memory; store.saveSettings checks this again)
  async function isOwnerNow() {
    try {
      const user = await auth.currentUser();
      return !!user && user.role === 'owner';
    } catch (err) {
      return false;
    }
  }

  // ===========================================================================
  // RESTORE: choose a file, look at what is in it, then restore or cancel
  // ===========================================================================
  let chosen = null; // { backup, fileName } checked, waiting for "Restore this backup"

  // Read the chosen file and check it (also against the bookings). A good
  // file is shown in the preview; nothing is saved yet.
  async function chooseBackup(file) {
    app.hideMessage('backup-message');
    showProblems([]);
    hidePreview();
    if (!(await isOwnerNow())) return app.showMessage('backup-message', 'auth_error_owner_only');
    if (!file) return;
    if (file.size > MAX_BACKUP_BYTES) return app.showMessage('backup-message', 'backup_error_too_big');
    let data;
    try {
      data = JSON.parse(await file.text());
    } catch (err) {
      return app.showMessage('backup-message', 'backup_error_not_json');
    }
    const problems = validateBackup(data);
    if (problems.length === 1 && problems[0].key === 'backup_error_not_backup') return app.showMessage('backup-message', 'backup_error_not_backup');
    if (problems.length) {
      app.showMessage('backup-message', 'backup_has_problems');
      return showProblems(problems);
    }
    const backup = asBackup(data);
    const broken = await bookingProblems(backup);
    if (broken.length) {
      app.showMessage('backup-message', 'backup_breaks_bookings');
      return showProblems(broken);
    }
    chosen = { backup: backup, fileName: String(file.name || '').slice(0, 100) };
    renderPreview();
  }

  // One line of the preview: a label (translated) and a value (plain text)
  function addSummaryLine(list, key, value) {
    const label = makeEl('dt');
    app.setText(label, key);
    list.appendChild(label);
    list.appendChild(makeEl('dd', null, value));
  }

  // Show what is in the chosen file, with its warnings, and the buttons
  function renderPreview() {
    if (!chosen) return hidePreview();
    const settings = store.checkSettings(chosen.backup.settings).settings;
    const exportedAt = chosen.backup.exportedAt;
    const list = document.getElementById('backup-summary');
    list.innerHTML = '';
    addSummaryLine(list, 'backup_summary_file', chosen.fileName);
    addSummaryLine(list, 'backup_summary_event', pickLanguage(settings.event.name, app.lang) || '—');
    addSummaryLine(list, 'backup_summary_types', String(Object.keys(settings.boothTypes).length));
    addSummaryLine(list, 'backup_summary_booths', String(settings.booths.length));
    addSummaryLine(list, 'backup_summary_exported', displayDateTime(exportedAt, app.lang) || app.t('backup_summary_unknown'));
    app.showChecks('backup-warnings', [], store.settingsWarnings(settings), { restore: true });
    const preview = document.getElementById('backup-preview');
    preview.hidden = false;
    // The preview can open below the visible part of the page: bring it into view
    if (preview.scrollIntoView) preview.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function hidePreview() {
    chosen = null;
    document.getElementById('backup-preview').hidden = true;
    document.getElementById('backup-summary').innerHTML = '';
  }

  // "Restore this backup": check again (who is signed in, the bookings may
  // have changed since the file was chosen), then replace the settings
  async function restoreChosen() {
    if (!chosen) return;
    const { backup, fileName } = chosen;
    app.hideMessage('backup-message');
    showProblems([]);
    if (!(await isOwnerNow())) {
      hidePreview();
      return app.showMessage('backup-message', 'auth_error_owner_only');
    }
    const broken = await bookingProblems(backup);
    hidePreview();
    if (broken.length) {
      app.showMessage('backup-message', 'backup_breaks_bookings');
      return showProblems(broken);
    }
    await saveRestored(backup, fileName);
  }

  // "Cancel": forget the chosen file
  function cancelRestore() {
    hidePreview();
    app.hideMessage('backup-message');
    showProblems([]);
    document.getElementById('backup-file').focus(); // the keyboard part of "Choose backup file…"
  }

  async function saveRestored(data, fileName) {
    try {
      app.settingsSaved(await store.saveSettings(data.settings)); // tells the other tabs too
      const file = String(fileName).slice(0, 100);
      await store.logHistory('settings_restored', '', `Settings restored from ${file} (exported ${String(data.exportedAt || 'unknown').slice(0, 40)})`,
        { file: file });
      app.showMessage('backup-message', 'backup_restored', null, 'success');
      await adminBookings.reload();
    } catch (err) {
      console.error('Could not restore the settings:', err);
      const key = err.code === 'owner_only' || err.code === 'not_signed_in' ? `auth_error_${err.code}` : app.errorKey(err, 'store_error_');
      app.showMessage('backup-message', key);
      if (err.problems) showProblems(err.problems.map(p => ({ key: `backup_error_${p.code}`, values: p.values })));
    }
  }

  // ===========================================================================
  // EVENTS
  // ===========================================================================
  app.onReady((user) => {
    document.getElementById('btn-export-csv').addEventListener('click', exportBookings);
    document.getElementById('btn-export-payments').addEventListener('click', exportPayments);
    document.getElementById('btn-backup-download').addEventListener('click', downloadBackup);
    document.getElementById('btn-export-all').addEventListener('click', exportAllBookings);
    const input = document.getElementById('backup-file');
    input.addEventListener('change', async () => {
      await chooseBackup(input.files[0]);
      input.value = ''; // so the same file can be chosen again
    });
    document.getElementById('btn-backup-restore').addEventListener('click', () => app.whileSaving('btn-backup-restore', restoreChosen));
    document.getElementById('btn-backup-cancel').addEventListener('click', cancelRestore);
    document.getElementById('backup-restore').hidden = user.role !== 'owner';
  });
  app.onLanguage(() => { if (chosen) renderPreview(); });

  // For the tests: choose a file and press "Restore this backup" at once
  async function restoreBackup(file) {
    await chooseBackup(file);
    if (chosen) await restoreChosen();
  }

  // Tools for the tests
  window.adminExport = {
    buildBookingsCsv: buildBookingsCsv,
    buildPaymentsCsv: buildPaymentsCsv,
    buildBackup: buildBackup,
    validateBackup: validateBackup,
    chooseBackup: chooseBackup,
    restoreChosen: restoreChosen,
    restoreBackup: restoreBackup
  };
})();
