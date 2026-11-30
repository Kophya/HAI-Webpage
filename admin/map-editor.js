/*
   BOOTH MAP EDITOR - part of the "Map & booth types" tab
   ======================================================
   Owners change the booth map on a DRAFT copy. Nothing changes for vendors
   until "Publish". "Discard changes" throws the draft away. "Preview"
   shows the draft the way the public page will show it, without saving.

   What owners can do (on a tablet or computer, 768 pixels wide or more):
   - choose a booth (click, tap, or Tab + Enter) and drag it; it snaps to a
     grid of 2 map units. The small square at its bottom-right corner
     changes its size. Arrow keys move the chosen booth (Shift: 10 units).
   - change its number, painted label, type, position, size and the
     "pre-reserved" mark; duplicate it; delete it (Delete key, asks first)
   - add a booth of a chosen type (it appears at a free spot)
   - change the map size, and move, edit, add or delete landmarks
   - undo and redo (the last 50 steps)
   Booths with an active booking can be moved, but their type cannot
   change. Booths with any booking (active or cancelled) keep their number
   and cannot be deleted. store.saveSettings checks the same rules again.

   Warnings (overlaps, booths outside the map, ...) come from
   store.settingsWarnings and do not stop publishing; problems from
   store.checkSettings do. Publish saves through store.saveSettings
   (owners only, checked there) and is written in the history log.
   The map is drawn by map-draw.js, the same code as the public page.
*/
(function () {
  'use strict';

  const app = window.adminApp;
  const GRID = 2;              // booths snap to multiples of this
  const BIG_STEP = 10;         // arrow keys with Shift
  const UNDO_LIMIT = 50;       // how many steps can be undone
  const MIN_SIZE = 4;          // smallest booth width or height
  const MAX_MAP = 5000;        // largest map width or height in the editor
  const HANDLE = 8;            // size of the resize square (map units)
  const SMALL_SCREEN = '(max-width: 767px)';

  // --- STATE ---
  let draft = null;            // { map, booths, prereservedIds, landmarks } being edited
  let published = '';          // the same part of the saved settings, as JSON text
  let undoStack = [];          // earlier drafts (JSON text), newest last
  let redoStack = [];
  let selectedId = null;       // id of the chosen booth
  let selectedLandmark = null; // index of the chosen landmark
  let bookings = [];           // all bookings (to protect booked booths)
  let drag = null;             // what is being dragged right now
  let frame = null;            // waiting redraw (while dragging)

  // ===========================================================================
  // DRAFT, UNDO AND REDO
  // ===========================================================================
  const copy = (value) => JSON.parse(JSON.stringify(value));

  // The part of the settings this editor changes
  function mapPart(settings) {
    return copy({ map: settings.map, booths: settings.booths, prereservedIds: settings.prereservedIds || [], landmarks: settings.landmarks || [] });
  }

  // Full settings with the draft map (booth types and event details are
  // always the latest saved ones)
  function draftSettings() {
    return Object.assign({}, app.settings, copy(draft));
  }

  function isDirty() {
    return !!draft && JSON.stringify(draft) !== published;
  }

  // Start again from the saved settings
  function loadFromSettings() {
    draft = mapPart(app.settings);
    published = JSON.stringify(draft);
    undoStack = [];
    redoStack = [];
    if (selectedId && !findBooth(selectedId)) selectedId = null;
    if (selectedLandmark !== null && !draft.landmarks[selectedLandmark]) selectedLandmark = null;
  }

  // Change the draft in one undoable step: change(draft) does the work
  function change(work) {
    const before = JSON.stringify(draft);
    work(draft);
    if (JSON.stringify(draft) === before) return render();
    remember(before);
    render();
  }

  function remember(before) {
    undoStack.push(before);
    if (undoStack.length > UNDO_LIMIT) undoStack.shift();
    redoStack = [];
  }

  function undo() {
    if (!undoStack.length) return;
    redoStack.push(JSON.stringify(draft));
    draft = JSON.parse(undoStack.pop());
    keepSelectionValid();
    render();
  }

  function redo() {
    if (!redoStack.length) return;
    undoStack.push(JSON.stringify(draft));
    draft = JSON.parse(redoStack.pop());
    keepSelectionValid();
    render();
  }

  function keepSelectionValid() {
    if (selectedId && !findBooth(selectedId)) selectedId = null;
    if (selectedLandmark !== null && !draft.landmarks[selectedLandmark]) selectedLandmark = null;
  }

  // ===========================================================================
  // BOOTH HELPERS
  // ===========================================================================
  function findBooth(id) {
    return draft.booths.find(b => b.id === id) || null;
  }

  const snap = (value) => Math.round(value / GRID) * GRID;

  // Booth ids with an active booking, and with any booking at all
  const activeBookingIds = () => new Set(bookings.filter(b => b.status === 'active').map(b => b.boothId));
  const isBooked = (id) => activeBookingIds().has(id);
  const hasAnyBooking = (id) => bookings.some(b => b.boothId === id);

  // The next free booth number: one more than the highest number used
  function nextBoothId() {
    const numbers = draft.booths.map(b => parseInt(b.id, 10)).filter(n => !isNaN(n));
    let next = (numbers.length ? Math.max.apply(null, numbers) : 0) + 1;
    while (findBooth(String(next))) next += 1;
    return String(next);
  }

  // Would a box at this place overlap a booth or stick out of the map?
  function spotIsFree(box, ignoreId) {
    if (box.x < 0 || box.y < 0 || box.x + box.w > draft.map.width || box.y + box.h > draft.map.height) return false;
    const padded = { x: box.x - 2, y: box.y - 2, w: box.w + 4, h: box.h + 4 };
    return !draft.booths.some(b => b.id !== ignoreId && mapDraw.boxesOverlap(padded, b));
  }

  // The first free spot for a box of this size, scanning from the top left
  function freeSpot(w, h) {
    for (let y = 10; y + h <= draft.map.height; y += 10) {
      for (let x = 10; x + w <= draft.map.width; x += 10) {
        if (spotIsFree({ x, y, w, h })) return { x, y };
      }
    }
    return { x: 10, y: 10 };
  }

  // The usual size of a booth type (the size of its first booth)
  function typicalSize(typeKey) {
    const same = draft.booths.find(b => b.type === typeKey) || draft.booths[0];
    return same ? { w: same.w, h: same.h } : { w: 26, h: 42 };
  }

  // ===========================================================================
  // ACTIONS ON BOOTHS
  // ===========================================================================
  function addBooth() {
    const type = document.getElementById('new-booth-type').value;
    if (!app.settings.boothTypes[type]) return;
    const size = typicalSize(type);
    const spot = freeSpot(size.w, size.h);
    const booth = { id: nextBoothId(), type: type, x: spot.x, y: spot.y, w: size.w, h: size.h };
    change(d => d.booths.push(booth));
    selectBooth(booth.id);
  }

  function duplicateBooth() {
    const original = findBooth(selectedId);
    if (!original) return;
    const tries = [{ x: original.x + original.w + 4, y: original.y }, { x: original.x, y: original.y + original.h + 4 }];
    const spot = tries.find(p => spotIsFree(Object.assign({}, original, p))) || freeSpot(original.w, original.h);
    const booth = { id: nextBoothId(), type: original.type, x: snap(spot.x), y: snap(spot.y), w: original.w, h: original.h };
    change(d => d.booths.push(booth));
    selectBooth(booth.id);
  }

  function deleteBooth() {
    const booth = findBooth(selectedId);
    if (!booth) return;
    if (hasAnyBooking(booth.id)) return app.showMessage('map-message', 'map_error_booked_delete', { booth: booth.id });
    if (!window.confirm(app.t('confirm_delete_booth', { booth: booth.label || booth.id }))) return;
    change(d => {
      d.booths = d.booths.filter(b => b.id !== booth.id);
      d.prereservedIds = d.prereservedIds.filter(id => id !== booth.id);
    });
    selectedId = null;
    render();
  }

  // Move the chosen booth or landmark by dx, dy (arrow keys)
  function nudge(dx, dy) {
    if (selectedId) {
      change(d => {
        const booth = d.booths.find(b => b.id === selectedId);
        booth.x = Math.max(0, booth.x + dx);
        booth.y = Math.max(0, booth.y + dy);
      });
    } else if (selectedLandmark !== null) {
      change(d => moveLandmark(d.landmarks[selectedLandmark], dx, dy));
    }
  }

  function moveLandmark(mark, dx, dy) {
    mark.x = Math.max(0, mark.x + dx);
    mark.y = Math.max(0, mark.y + dy);
    if (mark.kind === 'line') {
      mark.x2 = Math.max(0, mark.x2 + dx);
      mark.y2 = Math.max(0, mark.y2 + dy);
    }
  }

  // ===========================================================================
  // THE CHOSEN BOOTH: its form
  // ===========================================================================
  function selectBooth(id) {
    selectedId = id;
    selectedLandmark = null;
    app.hideMessage('map-message');
    render();
  }

  function setValue(id, value) {
    const el = document.getElementById(id);
    if (document.activeElement !== el) el.value = value;
  }

  function fillTypeSelect(select, chosen) {
    select.innerHTML = '';
    Object.keys(app.settings.boothTypes).forEach(key => {
      const option = makeEl('option', null, pickLanguage(app.settings.boothTypes[key].name, app.lang));
      option.value = key;
      select.appendChild(option);
    });
    if (chosen && !app.settings.boothTypes[chosen]) {
      const unknown = makeEl('option', null, chosen);
      unknown.value = chosen;
      select.appendChild(unknown);
    }
    if (chosen) select.value = chosen;
  }

  function renderBoothPanel() {
    const booth = selectedId ? findBooth(selectedId) : null;
    document.getElementById('booth-fields').hidden = !booth;
    document.getElementById('booth-panel-empty').hidden = !!booth;
    document.getElementById('booth-panel-title').hidden = !booth;
    if (!booth) return;
    app.setText(document.getElementById('booth-panel-title'), 'map_booth_title', { booth: booth.label || booth.id });
    setValue('booth-id', booth.id);
    setValue('booth-label', booth.label || '');
    fillTypeSelect(document.getElementById('booth-type'), booth.type);
    ['x', 'y', 'w', 'h'].forEach(k => setValue(`booth-${k}`, booth[k]));
    document.getElementById('booth-prereserved').checked = draft.prereservedIds.includes(booth.id);
    const booked = isBooked(booth.id);
    const anyBooking = hasAnyBooking(booth.id);
    document.getElementById('booth-booked-note').hidden = !booked;
    document.getElementById('booth-history-note').hidden = booked || !anyBooking;
    document.getElementById('booth-type').disabled = booked;
    document.getElementById('btn-delete-booth').disabled = anyBooking;
    document.getElementById('booth-id').disabled = anyBooking;
  }

  // A whole number from an input between min and max, or null (with a message)
  function readNumber(id, min, max) {
    const value = Number(document.getElementById(id).value);
    if (document.getElementById(id).value === '' || !isFinite(value) || value < min || value > max) {
      app.showFieldError(id, 'map_error_number', { min: min, max: max });
      return null;
    }
    return Math.round(value);
  }

  function changeBoothNumber() {
    const booth = findBooth(selectedId);
    const input = document.getElementById('booth-id');
    const newId = input.value.trim();
    if (!booth || newId === booth.id) return;
    if (hasAnyBooking(booth.id)) { input.value = booth.id; return app.showFieldError('booth-id', 'map_error_rename_booked', { booth: booth.id }); }
    if (!store.idPattern.test(newId)) return app.showFieldError('booth-id', 'map_error_id_format');
    if (findBooth(newId)) return app.showFieldError('booth-id', 'map_error_id_taken', { booth: newId });
    change(d => {
      d.booths.find(b => b.id === booth.id).id = newId;
      d.prereservedIds = d.prereservedIds.map(id => (id === booth.id ? newId : id));
    });
    selectedId = newId;
    render();
  }

  function changeBoothLabel() {
    const label = document.getElementById('booth-label').value.trim().slice(0, 20);
    change(d => {
      const booth = d.booths.find(b => b.id === selectedId);
      if (label && label !== booth.id) booth.label = label;
      else delete booth.label;
    });
  }

  function changeBoothType() {
    const booth = findBooth(selectedId);
    const type = document.getElementById('booth-type').value;
    if (!booth || type === booth.type) return;
    if (isBooked(booth.id)) return app.showMessage('map-message', 'map_error_booked_type', { booth: booth.id });
    change(d => { d.booths.find(b => b.id === selectedId).type = type; });
  }

  function changeBoothBox(field) {
    const min = field === 'w' || field === 'h' ? MIN_SIZE : 0;
    const value = readNumber(`booth-${field}`, min, MAX_MAP);
    if (value === null) return;
    change(d => { d.booths.find(b => b.id === selectedId)[field] = value; });
  }

  function changePrereserved() {
    const on = document.getElementById('booth-prereserved').checked;
    change(d => {
      d.prereservedIds = d.prereservedIds.filter(id => id !== selectedId);
      if (on) d.prereservedIds.push(selectedId);
    });
  }

  function changeMapSize(field) {
    const value = readNumber(`map-${field}`, 100, MAX_MAP);
    if (value !== null) change(d => { d.map[field] = value; });
  }

  // ===========================================================================
  // LANDMARKS: choose, edit text, move, add a text label, delete
  // ===========================================================================
  function landmarkName(mark, index) {
    const text = mark.text ? pickLanguage(mark.text, app.lang) : '';
    return `${index + 1}. ${text || '—'} (${app.t(`landmark_kind_${mark.kind}`)})`;
  }

  function renderLandmarkPanel() {
    const select = document.getElementById('landmark-select');
    select.innerHTML = '';
    const none = makeEl('option', null, app.t('landmark_none'));
    none.value = '';
    select.appendChild(none);
    draft.landmarks.forEach((mark, index) => {
      const option = makeEl('option', null, landmarkName(mark, index));
      option.value = String(index);
      select.appendChild(option);
    });
    select.value = selectedLandmark === null ? '' : String(selectedLandmark);
    const mark = selectedLandmark === null ? null : draft.landmarks[selectedLandmark];
    document.getElementById('landmark-fields').hidden = !mark;
    document.getElementById('btn-delete-landmark').hidden = !mark;
    if (!mark) return;
    const hasText = mark.kind !== 'line';
    ['landmark-text-en', 'landmark-text-hm'].forEach(id => { document.getElementById(id).disabled = !hasText; });
    setValue('landmark-text-en', hasText ? mark.text.en : '');
    setValue('landmark-text-hm', hasText ? mark.text.hm : '');
    setValue('landmark-x', mark.x);
    setValue('landmark-y', mark.y);
  }

  function selectLandmark(index) {
    selectedLandmark = index;
    selectedId = null;
    document.getElementById('landmarks-block').open = true;
    render();
  }

  function changeLandmarkText(lang) {
    const value = document.getElementById(`landmark-text-${lang}`).value.trim().slice(0, 200);
    change(d => { d.landmarks[selectedLandmark].text[lang] = value; });
  }

  function changeLandmarkPosition(field) {
    const value = readNumber(`landmark-${field}`, 0, MAX_MAP);
    if (value === null) return;
    const mark = draft.landmarks[selectedLandmark];
    change(d => moveLandmark(d.landmarks[selectedLandmark], field === 'x' ? value - mark.x : 0, field === 'y' ? value - mark.y : 0));
  }

  function addLabel() {
    const mark = { kind: 'text', x: snap(draft.map.width / 2), y: snap(draft.map.height / 2),
                   text: { en: window.ADMIN_TEXT.en.landmark_new_text, hm: window.ADMIN_TEXT.hm.landmark_new_text } };
    change(d => d.landmarks.push(mark));
    selectLandmark(draft.landmarks.length - 1);
  }

  function deleteLandmark() {
    const mark = draft.landmarks[selectedLandmark];
    if (!mark) return;
    if (!window.confirm(app.t('confirm_delete_landmark', { landmark: landmarkName(mark, selectedLandmark) }))) return;
    change(d => d.landmarks.splice(selectedLandmark, 1));
    selectedLandmark = null;
    render();
  }

  // ===========================================================================
  // DRAGGING (mouse, pen and finger: pointer events)
  // ===========================================================================
  // Where the pointer is, in map units
  function mapPoint(event) {
    const svg = document.querySelector('#map-editor-canvas svg');
    const point = svg.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    return point.matrixTransform(svg.getScreenCTM().inverse());
  }

  // what: { booth: id } or { landmark: index }; mode: 'move' or 'resize'
  function startDrag(event, what, mode) {
    if (!canEdit() || event.button > 0) return;
    event.preventDefault();
    event.stopPropagation();
    const start = mapPoint(event);
    const target = what.booth ? findBooth(what.booth) : draft.landmarks[what.landmark];
    drag = { what: what, mode: mode, start: start, before: JSON.stringify(draft), original: copy(target), moved: false };
    if (what.booth) selectedId = what.booth; else selectLandmark(what.landmark);
    if (what.booth) selectedLandmark = null;
    render();
  }

  function onDragMove(event) {
    if (!drag) return;
    const point = mapPoint(event);
    const dx = point.x - drag.start.x;
    const dy = point.y - drag.start.y;
    if (!drag.moved && Math.abs(dx) < GRID && Math.abs(dy) < GRID) return;
    drag.moved = true;
    applyDrag(dx, dy);
    if (!frame) frame = window.requestAnimationFrame(() => { frame = null; render(); });
  }

  function applyDrag(dx, dy) {
    const o = drag.original;
    if (drag.what.booth) {
      const booth = findBooth(drag.what.booth);
      if (drag.mode === 'resize') {
        booth.w = Math.max(MIN_SIZE, snap(o.w + dx));
        booth.h = Math.max(MIN_SIZE, snap(o.h + dy));
      } else {
        booth.x = Math.max(0, snap(o.x + dx));
        booth.y = Math.max(0, snap(o.y + dy));
      }
      return;
    }
    const mark = draft.landmarks[drag.what.landmark];
    const moveX = Math.max(-o.x, snap(dx));
    const moveY = Math.max(-o.y, snap(dy));
    Object.assign(mark, copy(o));
    moveLandmark(mark, moveX, moveY);
  }

  function onDragEnd() {
    if (!drag) return;
    if (drag.moved && JSON.stringify(draft) !== drag.before) remember(drag.before);
    drag = null;
    render();
  }

  // ===========================================================================
  // DRAWING THE EDITOR
  // ===========================================================================
  const isSmallScreen = () => window.matchMedia && window.matchMedia(SMALL_SCREEN).matches;
  const isOwner = () => !!app.user && app.user.role === 'owner';
  const canEdit = () => isOwner() && !isSmallScreen();

  // Make a booth on the editor map choosable and draggable
  function addBoothTools(rect, booth) {
    rect.classList.add('editor-booth');
    rect.addEventListener('pointerdown', (e) => startDrag(e, { booth: booth.id }, 'move'));
    rect.addEventListener('click', () => { if (!drag) selectBooth(booth.id); });
    rect.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        selectBooth(booth.id);
      }
    });
  }

  // The small square for changing the chosen booth's size
  function resizeHandle(svg, booth) {
    const handle = mapDraw.svgEl('rect', { x: booth.x + booth.w - HANDLE / 2, y: booth.y + booth.h - HANDLE / 2,
      width: HANDLE, height: HANDLE, class: 'resize-handle', 'data-resize-handle': booth.id });
    handle.addEventListener('pointerdown', (e) => startDrag(e, { booth: booth.id }, 'resize'));
    svg.appendChild(handle);
  }

  // Landmarks can be chosen and dragged too; the chosen one gets an outline
  function addLandmarkTools(svg) {
    svg.querySelectorAll('.map-landmark').forEach(g => {
      const index = Number(g.getAttribute('data-landmark-index'));
      g.classList.add('editor-landmark');
      if (index === selectedLandmark) g.classList.add('landmark-selected');
      g.addEventListener('pointerdown', (e) => startDrag(e, { landmark: index }, 'move'));
    });
  }

  function renderMap() {
    const box = document.getElementById('map-editor-canvas');
    const hadFocus = box.contains(document.activeElement) && document.activeElement !== box;
    const editable = canEdit();
    const svg = mapDraw.createMapSvg(draftSettings(), {
      lang: app.lang,
      takenIds: activeBookingIds(),
      selectedId: selectedId,
      editor: editable,
      ariaLabel: (booth) => app.t('map_booth_title', { booth: booth.label || booth.id }),
      onBooth: editable ? addBoothTools : null
    });
    svg.style.height = 'auto';
    const booth = selectedId && findBooth(selectedId);
    if (editable && booth) resizeHandle(svg, booth);
    if (editable) addLandmarkTools(svg);
    box.innerHTML = '';
    box.appendChild(svg);
    if (hadFocus && selectedId) {
      const rect = box.querySelector(`[data-booth-id="${CSS.escape(selectedId)}"]`);
      if (rect) rect.focus();
    }
  }

  // Problems (stop publishing) and warnings (do not)
  function currentChecks() {
    const checked = store.checkSettings(draftSettings());
    const warnings = checked.settings ? store.settingsWarnings(checked.settings).filter(w => w.area === 'map') : [];
    return { problems: checked.problems, warnings: warnings };
  }

  function renderStatus() {
    const dirty = isDirty();
    const status = document.getElementById('map-status');
    app.setText(status, dirty ? 'map_status_dirty' : 'map_status_clean');
    status.classList.toggle('map-status-dirty', dirty);
    document.getElementById('btn-map-undo').disabled = !undoStack.length;
    document.getElementById('btn-map-redo').disabled = !redoStack.length;
    document.getElementById('btn-map-publish').disabled = !dirty;
    document.getElementById('btn-map-discard').disabled = !dirty;
  }

  function render() {
    if (!app.user || !app.settings) return;
    if (!draft) loadFromSettings();
    const editable = canEdit();
    document.getElementById('map-small-screen').hidden = !(isOwner() && isSmallScreen());
    document.getElementById('map-staff-note').hidden = isOwner();
    document.getElementById('map-toolbar').hidden = !editable;
    document.getElementById('map-editor-tools').hidden = !editable;
    document.getElementById('map-intro').hidden = !editable;
    document.getElementById('map-status').hidden = !editable;
    document.getElementById('map-editor-card').classList.toggle('map-view-only', !editable);
    renderMap();
    if (!editable) return app.showChecks('map-checks', [], []);
    fillTypeSelect(document.getElementById('new-booth-type'), document.getElementById('new-booth-type').value || null);
    renderBoothPanel();
    renderLandmarkPanel();
    setValue('map-width', draft.map.width);
    setValue('map-height', draft.map.height);
    const checks = currentChecks();
    app.showChecks('map-checks', checks.problems, checks.warnings);
    renderStatus();
  }

  // ===========================================================================
  // PUBLISH, DISCARD, PREVIEW
  // ===========================================================================
  // Booths with bookings that the draft deletes, renumbers or (active
  // bookings) retypes: the same rules as store.saveSettings
  function bookingProblems() {
    return store.bookingConflicts(app.settings, draftSettings(), bookings);
  }

  async function publish() {
    if (!isOwner()) return;
    app.hideMessage('map-message');
    if (!isDirty()) return app.showMessage('map-message', 'map_nothing_to_publish');
    await loadBookings();
    const broken = bookingProblems();
    if (broken.length) {
      app.showMessage('map-message', 'store_error_bookings_conflict');
      return app.showChecks('map-checks', broken, []);
    }
    const checks = currentChecks();
    app.showChecks('map-checks', checks.problems, checks.warnings);
    if (checks.problems.length) return app.showMessage('map-message', 'map_error_publish_problems');
    if (checks.warnings.length && !window.confirm(app.t('confirm_publish_warnings'))) return;
    await app.whileSaving('btn-map-publish', savePublished);
  }

  async function savePublished() {
    const part = copy(draft);
    try {
      await app.saveSettingsPart('map', settings => Object.assign(settings, part));
      published = JSON.stringify(mapPart(app.settings));
      draft = JSON.parse(published);
      render();
      app.showMessage('map-message', 'map_published', null, 'success');
    } catch (err) {
      console.error('Could not publish the map:', err);
      const key = ['owner_only', 'not_signed_in'].includes(err.code) ? `auth_error_${err.code}` : app.errorKey(err, 'store_error_');
      app.showMessage('map-message', key);
      if (err.problems) app.showChecks('map-checks', err.problems, []);
    }
  }

  function discard() {
    if (isDirty() && !window.confirm(app.t('confirm_discard'))) return;
    loadFromSettings();
    render();
    app.showMessage('map-message', 'map_discarded', null, 'success');
  }

  // The draft as vendors will see it: same drawing and legend as index.html
  function openPreview() {
    const settings = draftSettings();
    const legend = document.getElementById('map-preview-legend');
    legend.innerHTML = '';
    mapDraw.legendItems(settings, app.lang, adminBoothTypes.shortPrice, adminBoothTypes.longPrice).forEach(item => legend.appendChild(item));
    const canvas = document.getElementById('map-preview-canvas');
    canvas.innerHTML = '';
    const svg = mapDraw.createMapSvg(settings, { lang: app.lang, takenIds: activeBookingIds() });
    svg.style.height = 'auto';
    canvas.appendChild(svg);
    document.getElementById('map-preview').hidden = false;
    document.getElementById('btn-preview-close').focus();
  }

  function closePreview() {
    const preview = document.getElementById('map-preview');
    if (preview.hidden) return;
    preview.hidden = true;
    document.getElementById('btn-map-preview').focus();
  }

  // ===========================================================================
  // KEYBOARD: arrows move, Delete removes, Ctrl+Z / Ctrl+Y undo and redo
  // ===========================================================================
  const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

  function onMapKey(event) {
    if (!canEdit()) return;
    const ctrl = event.ctrlKey || event.metaKey;
    if (ctrl && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      return event.shiftKey ? redo() : undo();
    }
    if (ctrl && event.key.toLowerCase() === 'y') {
      event.preventDefault();
      return redo();
    }
    if (ARROWS[event.key] && (selectedId || selectedLandmark !== null)) {
      event.preventDefault();
      const step = event.shiftKey ? BIG_STEP : GRID;
      return nudge(ARROWS[event.key][0] * step, ARROWS[event.key][1] * step);
    }
    if ((event.key === 'Delete' || event.key === 'Backspace') && (selectedId || selectedLandmark !== null)) {
      event.preventDefault();
      return selectedId ? deleteBooth() : deleteLandmark();
    }
  }

  // ===========================================================================
  // LOADING AND EVENTS
  // ===========================================================================
  async function loadBookings() {
    try {
      bookings = await store.listBookings();
    } catch (err) {
      console.error('Could not load bookings for the map editor:', err);
    }
  }

  async function open() {
    await loadBookings();
    render();
  }

  // New saved settings (booth types saved, backup restored, map published):
  // keep the draft if it has unpublished changes, otherwise start from them
  function settingsChanged() {
    if (!draft || !isDirty()) loadFromSettings();
    render();
  }

  function on(id, eventName, handler) {
    document.getElementById(id).addEventListener(eventName, handler);
  }

  function setupEvents() {
    on('btn-map-undo', 'click', undo);
    on('btn-map-redo', 'click', redo);
    on('btn-map-publish', 'click', publish);
    on('btn-map-discard', 'click', discard);
    on('btn-map-preview', 'click', openPreview);
    on('btn-preview-close', 'click', closePreview);
    on('btn-add-booth', 'click', addBooth);
    on('btn-duplicate-booth', 'click', duplicateBooth);
    on('btn-delete-booth', 'click', deleteBooth);
    on('booth-id', 'change', changeBoothNumber);
    on('booth-label', 'change', changeBoothLabel);
    on('booth-type', 'change', changeBoothType);
    ['x', 'y', 'w', 'h'].forEach(k => on(`booth-${k}`, 'change', () => changeBoothBox(k)));
    on('booth-prereserved', 'change', changePrereserved);
    on('map-width', 'change', () => changeMapSize('width'));
    on('map-height', 'change', () => changeMapSize('height'));
    on('landmark-select', 'change', (e) => (e.target.value === '' ? selectLandmark(null) : selectLandmark(Number(e.target.value))));
    on('landmark-text-en', 'change', () => changeLandmarkText('en'));
    on('landmark-text-hm', 'change', () => changeLandmarkText('hm'));
    on('landmark-x', 'change', () => changeLandmarkPosition('x'));
    on('landmark-y', 'change', () => changeLandmarkPosition('y'));
    on('btn-add-label', 'click', addLabel);
    on('btn-delete-landmark', 'click', deleteLandmark);
    on('map-editor-canvas', 'keydown', onMapKey);
    window.addEventListener('pointermove', onDragMove);
    window.addEventListener('pointerup', onDragEnd);
    window.addEventListener('pointercancel', onDragEnd);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePreview(); });
    if (window.matchMedia) window.matchMedia(SMALL_SCREEN).addEventListener('change', render);
  }

  app.onReady(setupEvents);
  app.onSection('map', open);
  app.onSettings(settingsChanged);
  app.onLanguage(() => { if (app.currentSection === 'map') render(); });

  // Tools for booth-types.js and the tests
  window.adminMapEditor = {
    draftBoothsOfType: (key) => (draft ? draft.booths.filter(b => b.type === key).map(b => b.id) : []),
    get draft() { return draft; },
    isDirty: isDirty,
    selectBooth: selectBooth,
    addBooth: addBooth,
    undo: undo,
    redo: redo,
    publish: publish,
    render: render
  };
})();
