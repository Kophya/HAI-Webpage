/*
   BOOTH TYPES AND PRICES - the "Booth types & prices" tab
   =======================================================
   Owners can add, edit and retire booth types: names in English and
   Hmong, short names for the legend, size, deposit, full price, whether
   vendors can book it online, and its colour. Staff can only look.

   - The type's key (e.g. "Food") is made from the English name when the
     type is added and never changes, because booths refer to it.
   - Price changes apply to new bookings only: each booking keeps the
     price it was booked at (store.js saves it with the booking).
   - A type that booths or any bookings (active or cancelled) still use
     cannot be retired (store.saveSettings refuses it too).
   - Booth numbers are shown black or white, whichever reads better on
     the chosen colour (map-draw.js decides).
   - Colours: a row of suggested colours that are easy to tell apart (also
     for colour-blind people), or any custom colour. While choosing, the
     form says at once if the colour looks like another type's colour, or
     if booth numbers would be hard to read on it (shared.js colour tools).
   Saving goes through adminApp.saveSettingsPart -> store.saveSettings,
   which checks that an owner is signed in and checks every field.
   Saving changes the live website at once (there is no draft here,
   unlike the Booth map tab); the note at the top of the tab says so.
*/
(function () {
  'use strict';

  const app = window.adminApp;

  // --- STATE ---
  let editingKey = null; // key of the type in the form, or '' for a new one

  // Suggested light colours: every pair differs by a Delta E of 20 or more,
  // also when seen with red-green colour blindness, and dark booth numbers
  // read well on all of them. `name` is the text name of the colour.
  const PALETTE = [
    { color: '#ffffff', name: 'color_name_white' },
    { color: '#fef08a', name: 'color_name_pale_yellow' },
    { color: '#fbbf24', name: 'color_name_gold' },
    { color: '#fed7aa', name: 'color_name_peach' },
    { color: '#f87171', name: 'color_name_coral' },
    { color: '#6ee7b7', name: 'color_name_mint' },
    { color: '#c4b5fd', name: 'color_name_lavender' },
    { color: '#a78bfa', name: 'color_name_purple' },
    { color: '#94a3b8', name: 'color_name_grey' }
  ];
  const READABLE_CONTRAST = 4.5;

  const isOwner = () => !!app.user && app.user.role === 'owner';
  const types = () => app.settings.boothTypes;

  // ===========================================================================
  // LABELS
  // ===========================================================================
  function typeName(key) {
    return pickLanguage(types()[key].name, app.lang) || key;
  }

  // "$350", "$1,000 / $1,500" or "Org use" (same as the public legend)
  function shortPrice(type) {
    if (!type.reservable) return app.t('legend_org_use');
    if (type.depositPrice === type.fullPrice) return formatMoney(type.fullPrice);
    return `${formatMoney(type.depositPrice)} / ${formatMoney(type.fullPrice)}`;
  }

  function longPrice(type) {
    if (!type.reservable || type.depositPrice === type.fullPrice) return shortPrice(type);
    return app.t('legend_deposit_full', { deposit: formatMoney(type.depositPrice), full: formatMoney(type.fullPrice) });
  }

  // ===========================================================================
  // TABLE OF TYPES
  // ===========================================================================
  function cell(text, labelKey, className) {
    const td = makeEl('td', className || null, text);
    if (labelKey) td.setAttribute('data-label', app.t(labelKey));
    return td;
  }

  function swatchCell(type) {
    const td = cell('', 'types_th_color');
    const swatch = makeEl('span', 'color-swatch');
    swatch.style.backgroundColor = mapDraw.typeColor(type);
    td.appendChild(swatch);
    return td;
  }

  function actionButton(textKey, ariaKey, key, action) {
    const button = makeEl('button', textKey === 'btn_retire' ? 'btn-small btn-danger' : 'btn-small', app.t(textKey));
    button.type = 'button';
    button.setAttribute('data-type-action', textKey === 'btn_retire' ? 'retire' : 'edit');
    button.setAttribute('aria-label', app.t(ariaKey, { type: typeName(key) }));
    button.addEventListener('click', () => action(key));
    return button;
  }

  function typeRow(key) {
    const type = types()[key];
    const row = document.createElement('tr');
    row.setAttribute('data-type-key', key);
    row.appendChild(swatchCell(type));
    row.appendChild(cell(typeName(key), 'types_th_name', 'cell-strong'));
    row.appendChild(cell(type.size, 'types_th_size'));
    row.appendChild(cell(formatMoney(type.depositPrice), 'types_th_deposit', 'num'));
    row.appendChild(cell(formatMoney(type.fullPrice), 'types_th_full', 'num'));
    row.appendChild(cell(app.t(type.reservable ? 'types_yes' : 'types_no'), 'types_th_reservable'));
    row.appendChild(cell(String(app.settings.booths.filter(b => b.type === key).length), 'types_th_booths', 'num'));
    const actions = cell('', 'th_actions', 'cell-actions');
    if (isOwner()) {
      actions.appendChild(actionButton('btn_edit', 'aria_edit_type', key, editType));
      actions.appendChild(actionButton('btn_retire', 'aria_retire_type', key, retireType));
    }
    row.appendChild(actions);
    return row;
  }

  function renderTable() {
    const body = document.getElementById('types-table-body');
    body.innerHTML = '';
    Object.keys(types()).forEach(key => body.appendChild(typeRow(key)));
    if (!Object.keys(types()).length) {
      const empty = cell(app.t('types_none'), null, 'muted');
      empty.colSpan = 8;
      body.appendChild(makeEl('tr')).appendChild(empty);
    }
  }

  // The legend as the public page will show it
  function renderLegendPreview(settings) {
    const box = document.getElementById('types-legend-preview');
    box.innerHTML = '';
    mapDraw.legendItems(settings, app.lang, shortPrice, longPrice).forEach(item => box.appendChild(item));
  }

  // Warnings about booth types (look-alike colours, missing Hmong names...)
  function renderWarnings() {
    const warnings = store.settingsWarnings(app.settings).filter(w => w.area === 'types');
    app.showChecks('types-checks', [], warnings);
  }

  function render() {
    if (!app.user || !app.settings) return;
    document.getElementById('btn-add-type').hidden = !isOwner();
    // Owners are told saving is live at once; staff only that they can't change anything
    document.getElementById('types-staff-note').hidden = isOwner();
    document.getElementById('types-live-note').hidden = !isOwner();
    renderTable();
    renderLegendPreview(app.settings);
    renderWarnings();
  }

  // ===========================================================================
  // THE FORM
  // ===========================================================================
  // A new key from the English name: "Crafts & Art" -> "CraftsArt",
  // "CraftsArt2" if that is taken. Always matches the store's key rule.
  function makeKey(nameEn) {
    const words = String(nameEn).normalize('NFD').replace(/[^A-Za-z0-9 ]/g, ' ').split(' ').filter(Boolean);
    let base = words.map(w => w[0].toUpperCase() + w.slice(1)).join('').slice(0, 17) || 'Type';
    if (!/^[A-Za-z]/.test(base)) base = `T${base}`.slice(0, 17);
    let key = base;
    for (let n = 2; Object.prototype.hasOwnProperty.call(types(), key) || !store.idPattern.test(key); n++) key = `${base}${n}`;
    return key;
  }

  function setField(id, value) {
    document.getElementById(id).value = value;
  }

  function fieldValue(id) {
    return document.getElementById(id).value.trim();
  }

  function openForm(key) {
    editingKey = key;
    const form = document.getElementById('form-type');
    const type = key ? types()[key] : { name: {}, shortName: {}, size: '', depositPrice: '', fullPrice: '', reservable: true, color: '#cbd5e1' };
    app.clearFieldErrors(form);
    app.hideMessage('types-message');
    app.showChecks('type-checks', [], []);
    app.setText(document.getElementById('type-form-title'), key ? 'types_form_edit' : 'types_form_add', key ? { type: typeName(key) } : null);
    app.setText(document.getElementById('type-key-note'), key ? 'types_key_note' : 'types_key_new', key ? { key: key } : null);
    setField('type-name-en', type.name.en || '');
    setField('type-name-hm', type.name.hm || '');
    setField('type-short-en', (type.shortName && type.shortName.en) || '');
    setField('type-short-hm', (type.shortName && type.shortName.hm) || '');
    setField('type-size', type.size || '');
    setField('type-deposit', type.depositPrice);
    setField('type-full', type.fullPrice);
    setField('type-color', mapDraw.typeColor(type));
    document.getElementById('type-reservable').checked = !!type.reservable;
    renderPalette();
    updateColorPreview();
    form.hidden = false;
    document.getElementById('type-name-en').focus();
  }

  function closeForm() {
    editingKey = null;
    document.getElementById('form-type').hidden = true;
  }

  function editType(key) {
    if (isOwner()) openForm(key);
  }

  // ===========================================================================
  // COLOUR: suggested colours, preview and live checks
  // ===========================================================================
  // One button per suggested colour; pressing it chooses that colour
  function renderPalette() {
    const box = document.getElementById('type-color-palette');
    box.innerHTML = '';
    PALETTE.forEach(item => {
      const button = makeEl('button', 'palette-swatch');
      button.type = 'button';
      button.style.backgroundColor = item.color;
      button.setAttribute('data-color', item.color);
      button.setAttribute('aria-label', app.t('aria_color_preset', { color: app.t(item.name) }));
      button.title = app.t(item.name);
      button.addEventListener('click', () => {
        document.getElementById('type-color').value = item.color;
        updateColorPreview();
      });
      box.appendChild(button);
    });
  }

  // Show a sample booth number in the chosen colour, say black or white,
  // mark the suggested colour that is chosen, and run the live checks
  function updateColorPreview() {
    const color = document.getElementById('type-color').value.toLowerCase();
    const sample = document.getElementById('type-color-sample');
    const textColor = mapDraw.textColorFor(color);
    sample.style.backgroundColor = color;
    sample.style.color = textColor;
    app.setText(document.getElementById('type-color-preview'), 'types_color_preview',
      { color: app.t(textColor === '#ffffff' ? 'types_color_white' : 'types_color_dark') });
    document.querySelectorAll('#type-color-palette .palette-swatch').forEach(button => {
      button.setAttribute('aria-pressed', button.getAttribute('data-color') === color ? 'true' : 'false');
    });
    showColorChecks(colorChecks(color));
  }

  // Problems with a colour before saving: [{ key, values }]
  //   - it looks like another type's colour (for everyone, or for
  //     colour-blind people)
  //   - neither dark nor white booth numbers are easy to read on it
  function colorChecks(color) {
    const checks = [];
    Object.keys(types()).filter(key => key !== editingKey).forEach(key => {
      const alike = colorsLookAlike(color, mapDraw.typeColor(types()[key]));
      if (alike) checks.push({ key: alike === 'same' ? 'types_color_same' : 'types_color_color_blind', values: { type: typeName(key) } });
    });
    const contrast = bestTextContrast(color);
    if (contrast < READABLE_CONTRAST) checks.push({ key: 'types_color_low_contrast', values: { ratio: contrast.toFixed(1) } });
    return checks;
  }

  function showColorChecks(checks) {
    const list = document.getElementById('type-color-checks');
    list.innerHTML = '';
    checks.forEach(check => {
      const item = makeEl('li');
      app.setText(item, check.key, check.values);
      list.appendChild(item);
    });
    list.hidden = !checks.length;
  }

  // A price from an input, or null if it is not a valid price
  function readPrice(id) {
    const text = fieldValue(id);
    const value = Number(text);
    const limit = store.settingsLimits.price;
    if (text === '' || !isFinite(value) || value < 0 || value > limit || Math.round(value * 100) !== value * 100) {
      app.showFieldError(id, 'error_price', { limit: formatMoney(limit) });
      return null;
    }
    return value;
  }

  // Read and check the form; returns a booth type, or null if something is wrong
  function readForm() {
    app.clearFieldErrors(document.getElementById('form-type'));
    let ok = true;
    if (!fieldValue('type-name-en')) { app.showFieldError('type-name-en', 'error_type_name'); ok = false; }
    const deposit = readPrice('type-deposit');
    const full = readPrice('type-full');
    if (deposit === null || full === null) ok = false;
    else if (deposit > full) { app.showFieldError('type-deposit', 'error_deposit_more'); ok = false; }
    const color = document.getElementById('type-color').value;
    if (!store.hexColor.test(color)) { app.showFieldError('type-color', 'error_color'); ok = false; }
    if (!ok) return null;
    return {
      name: { en: fieldValue('type-name-en'), hm: fieldValue('type-name-hm') },
      shortName: { en: fieldValue('type-short-en') || fieldValue('type-name-en'), hm: fieldValue('type-short-hm') || fieldValue('type-name-hm') },
      size: fieldValue('type-size'),
      depositPrice: deposit,
      fullPrice: full,
      reservable: document.getElementById('type-reservable').checked,
      color: color.toLowerCase()
    };
  }

  // Show why saving failed (store problems are listed)
  function showSaveError(err, boxId, checksId) {
    console.error('Could not save the settings:', err);
    const key = ['owner_only', 'not_signed_in'].includes(err.code) ? `auth_error_${err.code}` : app.errorKey(err, 'store_error_');
    app.showMessage(boxId, key);
    if (err.problems) app.showChecks(checksId, err.problems, []);
  }

  function saveType(event) {
    event.preventDefault();
    if (!isOwner()) return;
    const type = readForm();
    if (!type) return;
    const key = editingKey || makeKey(type.name.en);
    return app.whileSaving('btn-save-type', async () => {
      try {
        await app.saveSettingsPart('types', settings => { settings.boothTypes[key] = type; });
        closeForm();
        app.showMessage('types-message', 'type_saved', { type: pickLanguage(type.name, app.lang) }, 'success');
      } catch (err) {
        showSaveError(err, 'types-message', 'type-checks');
      }
    });
  }

  // ===========================================================================
  // RETIRE A TYPE (blocked while booths or any bookings use it)
  // ===========================================================================
  // "#14, #15" for booth ids
  function boothList(ids) {
    return ids.map(id => `#${id}`).join(', ');
  }

  async function retireBlocker(key) {
    const onMap = app.settings.booths.filter(b => b.type === key).map(b => b.id);
    const inDraft = window.adminMapEditor ? window.adminMapEditor.draftBoothsOfType(key) : [];
    const booths = Array.from(new Set(onMap.concat(inDraft)));
    if (booths.length) return { key: 'error_retire_booths', values: { booths: boothList(booths) } };
    const booked = (await store.listBookings()).filter(b => b.boothType === key).map(b => b.boothId);
    if (booked.length) return { key: 'error_retire_bookings', values: { booths: boothList(booked) } };
    return null;
  }

  async function retireType(key) {
    if (!isOwner()) return;
    const name = typeName(key);
    app.hideMessage('types-message');
    const blocker = await retireBlocker(key);
    if (blocker) return app.showMessage('types-message', blocker.key, Object.assign({ type: name }, blocker.values));
    const yes = await confirmDialog({
      title: app.t('confirm_retire_type', { type: name }),
      message: app.t('confirm_retire_type_detail'),
      confirmText: app.t('btn_retire_named', { type: name }),
      cancelText: app.t('btn_cancel'),
      danger: true
    });
    if (!yes) return;
    try {
      await app.saveSettingsPart('types', settings => { delete settings.boothTypes[key]; });
      if (editingKey === key) closeForm();
      app.showMessage('types-message', 'type_retired', { type: name }, 'success');
    } catch (err) {
      showSaveError(err, 'types-message', 'types-checks');
    }
  }

  // ===========================================================================
  // EVENTS
  // ===========================================================================
  app.onReady(() => {
    document.getElementById('btn-add-type').addEventListener('click', () => openForm(''));
    document.getElementById('form-type').addEventListener('submit', saveType);
    document.getElementById('btn-cancel-type').addEventListener('click', closeForm);
    document.getElementById('type-color').addEventListener('input', updateColorPreview);
    render();
  });
  app.onSection('types', render);
  app.onSettings(render);
  app.onLanguage(() => {
    render();
    if (editingKey !== null && !document.getElementById('form-type').hidden) {
      renderPalette();
      updateColorPreview();
    }
  });

  // Tools for the map editor and the tests
  window.adminBoothTypes = {
    makeKey: makeKey,
    openForm: openForm,
    retireType: retireType,
    shortPrice: shortPrice,
    longPrice: longPrice,
    colorChecks: colorChecks,
    palette: PALETTE.map(item => item.color)
  };
})();
