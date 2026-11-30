/*
   BOOTH MAP EDITOR - the "Booth map" tab
   ======================================
   Owners change the booth map on a DRAFT copy. Nothing changes for vendors
   until "Publish". "Discard changes" throws the draft away. "Preview"
   shows the draft the way the public page will show it, without saving.
   Leaving the page with unpublished changes asks first (beforeunload).

   What owners can do (on a tablet or computer, 768 pixels wide or more):
   - choose a booth (click, tap, or Tab + Enter) and drag it; it snaps to a
     grid of 2 map units. The square at its bottom-right corner changes its
     size (always 24 pixels to grab, 44 on touch screens, at any zoom).
     Arrow keys move the chosen booth (Shift: 10 units).
   - zoom in and out (+ / - / reset) so booths are big enough to touch, and
     drag an empty part of the map to move around
   - change its number, painted label, type, position, size and the
     "pre-reserved" mark; duplicate it; delete it (Delete key, asks first)
   - add a booth of a chosen type (it appears at a free spot in the part of
     the map you can see, is chosen and flashes briefly)
   - change the map size, and move, edit, add or delete landmarks
   - undo and redo (the last 50 steps)
   Booths with an active booking can be moved, but their type cannot
   change. Booths with any booking (active or cancelled) keep their number
   and cannot be deleted. store.saveSettings checks the same rules again.

   Warnings (overlaps, booths outside the map, ...) come from
   store.settingsWarnings and do not stop publishing; problems from
   store.checkSettings do. Booth numbers in the warnings are buttons that
   choose that booth. Publish saves through store.saveSettings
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
  const HANDLE_PX = 24;        // resize square: how big to grab, in screen pixels
  const HANDLE_PX_TOUCH = 44;  // ... on touch screens
  const ZOOM_STEP = 0.25;      // + and - change the zoom by this much
  const ZOOM_MAX = 4;          // 400%: zoom 1 (100%) fits the map to its box
  const FLASH_MS = 1600;       // how long a new booth flashes
  const SMALL_SCREEN = '(max-width: 767px)';
  const WIDE_SCREEN = '(min-width: 1024px)';   // tools sit beside the map
  const TOUCH_SCREEN = '(pointer: coarse)';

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
  let justDragged = false;     // the last pointer press moved something
  let zoom = 1;                // 1 = the whole map fits its box
  let pan = null;              // moving around the zoomed map (mouse or pen)
  let flashId = null;          // a booth that was just added (flashes)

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

  // The first free spot for a box of this size inside `area` (map units),
  // scanning from its top left; null if there is none
  function freeSpotIn(area, w, h) {
    const startX = snap(Math.max(0, area.x) + 10);
    const startY = snap(Math.max(0, area.y) + 10);
    for (let y = startY; y + h <= Math.min(draft.map.height, area.y + area.h); y += 10) {
      for (let x = startX; x + w <= Math.min(draft.map.width, area.x + area.w); x += 10) {
        if (spotIsFree({ x, y, w, h })) return { x, y };
      }
    }
    return null;
  }

  // The first free spot anywhere on the map, or the top left corner
  function freeSpot(w, h) {
    return freeSpotIn({ x: 0, y: 0, w: draft.map.width, h: draft.map.height }, w, h) || { x: 10, y: 10 };
  }

  // A free spot in the part of the map that is on the screen right now,
  // else anywhere on the map, else the middle of what is on the screen
  function freeSpotOnScreen(w, h) {
    const area = visibleArea();
    if (!area) return freeSpot(w, h);
    const inView = freeSpotIn(area, w, h);
    if (inView) return inView;
    const anywhere = freeSpotIn({ x: 0, y: 0, w: draft.map.width, h: draft.map.height }, w, h);
    return anywhere || { x: snap(area.x + area.w / 2 - w / 2), y: snap(area.y + area.h / 2 - h / 2) };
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
    const spot = freeSpotOnScreen(size.w, size.h);
    const booth = { id: nextBoothId(), type: type, x: Math.max(0, spot.x), y: Math.max(0, spot.y), w: size.w, h: size.h };
    change(d => d.booths.push(booth));
    flashBooth(booth.id);
    selectBooth(booth.id);
    showBooth(booth.id);
  }

  // Let a booth flash for a moment (a new booth, so it is easy to spot)
  function flashBooth(id) {
    flashId = id;
    window.setTimeout(() => {
      if (flashId !== id) return;
      flashId = null;
      if (draft) renderMap();
    }, FLASH_MS);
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

  async function deleteBooth() {
    const booth = findBooth(selectedId);
    if (!booth) return;
    if (hasAnyBooking(booth.id)) return app.showMessage('map-message', 'map_error_booked_delete', { booth: booth.id });
    const name = booth.label || booth.id;
    const yes = await confirmDialog({
      title: app.t('confirm_delete_booth', { booth: name }),
      message: app.t('confirm_draft_detail'),
      confirmText: app.t('btn_delete_booth_named', { booth: name }),
      cancelText: app.t('btn_cancel'),
      danger: true
    });
    if (!yes || !findBooth(booth.id)) return;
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

  // Scroll the map (and page) so a booth can be seen
  function showBooth(id) {
    const rect = document.querySelector(`#map-editor-canvas [data-booth-id="${CSS.escape(id)}"]`);
    if (rect && rect.scrollIntoView) rect.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  // A booth number in a warning was pressed: choose that booth, show it and
  // put the keyboard on it
  function focusBooth(id) {
    if (!findBooth(id)) return;
    selectBooth(id);
    showBooth(id);
    const rect = document.querySelector(`#map-editor-canvas [data-booth-id="${CSS.escape(id)}"]`);
    if (rect) rect.focus({ preventScroll: true });
  }

  // On screens where the form is under the map (narrower than 1024px),
  // bring the chosen booth's form into view after a tap or click
  function showBoothForm() {
    if (isWideScreen()) return;
    const panel = document.getElementById('booth-panel');
    if (panel && panel.scrollIntoView) panel.scrollIntoView({ block: 'nearest' });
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

  async function deleteLandmark() {
    const index = selectedLandmark;
    const mark = draft.landmarks[index];
    if (!mark) return;
    const name = landmarkName(mark, index);
    const yes = await confirmDialog({
      title: app.t('confirm_delete_landmark', { landmark: name }),
      message: app.t('confirm_draft_detail'),
      confirmText: app.t('btn_delete_landmark_named', { landmark: name }),
      cancelText: app.t('btn_cancel'),
      danger: true
    });
    if (!yes || draft.landmarks[index] !== mark) return;
    change(d => d.landmarks.splice(index, 1));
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
    // preventDefault above stops the browser from giving the booth keyboard
    // focus, so do it here: clicking a booth and then pressing the arrow keys
    // moves it (as the owner guide says)
    if (what.booth) {
      const rect = document.querySelector(`#map-editor-canvas [data-booth-id="${CSS.escape(what.booth)}"]`);
      if (rect) rect.focus({ preventScroll: true });
    }
  }

  function onDragMove(event) {
    if (pan) return movePan(event);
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
    endPan();
    if (!drag) return;
    justDragged = drag.moved;
    if (drag.moved && JSON.stringify(draft) !== drag.before) remember(drag.before);
    drag = null;
    render();
  }

  // ===========================================================================
  // ZOOM AND MOVING AROUND
  // Zoom 1 (100%) fits the whole map to its box. Zoomed in, the box scrolls:
  // drag an empty part of the map with a mouse or pen to move around
  // (fingers scroll it the usual way).
  // ===========================================================================
  function setZoom(value) {
    const box = document.getElementById('map-editor-canvas');
    const before = zoom;
    const middleX = (box.scrollLeft + box.clientWidth / 2) / before;
    const middleY = (box.scrollTop + box.clientHeight / 2) / before;
    zoom = Math.min(ZOOM_MAX, Math.max(1, Math.round(value * 100) / 100));
    renderMap();
    box.scrollLeft = middleX * zoom - box.clientWidth / 2;
    box.scrollTop = middleY * zoom - box.clientHeight / 2;
  }

  function startPan(event) {
    if (event.pointerType === 'touch' || event.button > 0 || drag) return;
    if (event.target.closest && event.target.closest('.editor-booth, .editor-landmark, .resize-handle')) return;
    const box = document.getElementById('map-editor-canvas');
    if (box.scrollWidth <= box.clientWidth && box.scrollHeight <= box.clientHeight) return;
    event.preventDefault();
    pan = { x: event.clientX, y: event.clientY, left: box.scrollLeft, top: box.scrollTop };
    box.classList.add('map-panning');
  }

  function movePan(event) {
    const box = document.getElementById('map-editor-canvas');
    box.scrollLeft = pan.left - (event.clientX - pan.x);
    box.scrollTop = pan.top - (event.clientY - pan.y);
  }

  function endPan() {
    if (!pan) return;
    pan = null;
    document.getElementById('map-editor-canvas').classList.remove('map-panning');
  }

  // The part of the map that is on the screen now (map units), or null
  function visibleArea() {
    const box = document.getElementById('map-editor-canvas');
    const svg = box.querySelector('svg');
    if (!svg) return null;
    const boxRect = box.getBoundingClientRect();
    const svgRect = svg.getBoundingClientRect();
    const scale = svgRect.width / draft.map.width;
    const left = Math.max(boxRect.left, 0);
    const top = Math.max(boxRect.top, 0);
    const right = Math.min(boxRect.right, window.innerWidth);
    const bottom = Math.min(boxRect.bottom, window.innerHeight);
    if (!scale || right <= left || bottom <= top) return null;
    return { x: (left - svgRect.left) / scale, y: (top - svgRect.top) / scale, w: (right - left) / scale, h: (bottom - top) / scale };
  }

  // ===========================================================================
  // DRAWING THE EDITOR
  // ===========================================================================
  const isSmallScreen = () => window.matchMedia && window.matchMedia(SMALL_SCREEN).matches;
  const isWideScreen = () => window.matchMedia && window.matchMedia(WIDE_SCREEN).matches;
  const isTouchScreen = () => window.matchMedia && window.matchMedia(TOUCH_SCREEN).matches;
  const isOwner = () => !!app.user && app.user.role === 'owner';
  const canEdit = () => isOwner() && !isSmallScreen();

  // Make a booth on the editor map choosable and draggable
  function addBoothTools(rect, booth) {
    rect.classList.add('editor-booth');
    if (booth.id === flashId) rect.classList.add('booth-flash');
    rect.addEventListener('pointerdown', (e) => { justDragged = false; startDrag(e, { booth: booth.id }, 'move'); });
    rect.addEventListener('click', () => {
      if (drag) return;
      selectBooth(booth.id);
      if (!justDragged) showBoothForm();
    });
    rect.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        selectBooth(booth.id);
      }
    });
  }

  // The square for changing the chosen booth's size, at its bottom-right
  // corner. It is the same size on the screen at any zoom: an invisible
  // grab area of 24 pixels (44 on touch screens) around a visible square.
  function resizeHandle(svg, booth) {
    const scale = svg.getBoundingClientRect().width / draft.map.width || 1;
    const grab = (isTouchScreen() ? HANDLE_PX_TOUCH : HANDLE_PX) / scale;
    const mark = (isTouchScreen() ? 20 : 14) / scale;
    const cornerX = booth.x + booth.w;
    const cornerY = booth.y + booth.h;
    const handle = mapDraw.svgEl('g', { class: 'resize-handle', 'data-resize-handle': booth.id });
    handle.appendChild(mapDraw.svgEl('rect', { x: cornerX - grab / 2, y: cornerY - grab / 2, width: grab, height: grab, class: 'resize-handle-grab' }));
    handle.appendChild(mapDraw.svgEl('rect', { x: cornerX - mark / 2, y: cornerY - mark / 2, width: mark, height: mark, class: 'resize-handle-mark' }));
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
    svg.style.width = `${zoom * 100}%`;
    svg.style.height = 'auto';
    if (editable) addLandmarkTools(svg);
    const scroll = { left: box.scrollLeft, top: box.scrollTop };
    box.innerHTML = '';
    box.appendChild(svg);
    box.scrollLeft = scroll.left;
    box.scrollTop = scroll.top;
    mapDraw.fitTexts(svg);
    const booth = selectedId && findBooth(selectedId);
    if (editable && booth) resizeHandle(svg, booth);
    document.getElementById('map-zoom-level').textContent = `${Math.round(zoom * 100)}%`;
    document.getElementById('btn-map-zoom-in').disabled = zoom >= ZOOM_MAX;
    document.getElementById('btn-map-zoom-out').disabled = zoom <= 1;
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
    document.getElementById('map-draft-note').hidden = !editable;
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
    showMapChecks(checks.problems, checks.warnings);
    renderStatus();
  }

  // Problems and warnings under the buttons ("you can still publish");
  // booth numbers in warnings are buttons that choose the booth
  function showMapChecks(problems, warnings) {
    app.showChecks('map-checks', problems, warnings, { publish: true, onBooth: focusBooth });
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
      return showMapChecks(broken, []);
    }
    const checks = currentChecks();
    showMapChecks(checks.problems, checks.warnings);
    if (checks.problems.length) return app.showMessage('map-message', 'map_error_publish_problems');
    if (checks.warnings.length) {
      const yes = await confirmDialog({
        title: app.t('confirm_publish_warnings_title'),
        message: app.t('confirm_publish_warnings'),
        confirmText: app.t('btn_publish_anyway'),
        cancelText: app.t('btn_publish_not_yet')
      });
      if (!yes) return;
    }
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
      if (err.problems) showMapChecks(err.problems, []);
    }
  }

  // Leaving or reloading the page with unpublished changes: the browser
  // asks "Leave site? Changes you made may not be saved."
  function warnBeforeLeaving(event) {
    if (!isOwner() || !isDirty()) return;
    event.preventDefault();
    event.returnValue = '';
  }

  async function discard() {
    if (isDirty()) {
      const yes = await confirmDialog({
        title: app.t('confirm_discard'),
        message: app.t('confirm_discard_detail'),
        confirmText: app.t('btn_discard'),
        cancelText: app.t('btn_keep_changes'),
        danger: true
      });
      if (!yes) return;
    }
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
    mapDraw.fitTexts(svg);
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
    on('map-editor-canvas', 'pointerdown', startPan);
    on('btn-map-zoom-in', 'click', () => setZoom(zoom + ZOOM_STEP));
    on('btn-map-zoom-out', 'click', () => setZoom(zoom - ZOOM_STEP));
    on('btn-map-zoom-reset', 'click', () => setZoom(1));
    window.addEventListener('beforeunload', warnBeforeLeaving);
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
    render: render,
    setZoom: setZoom,
    get zoom() { return zoom; },
    focusBooth: focusBooth,
    // Tests only: forget unpublished changes without asking (before reloading)
    resetDraft: () => { if (draft) { loadFromSettings(); render(); } }
  };
})();
