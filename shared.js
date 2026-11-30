/*
   SHARED HELPERS - small tools used by every page
   ===============================================
   The public page (app.js), the admin pages (admin/*.js) and the receipt page
   all load this file first. Keep only general helpers here (safe text, money,
   dates, languages, spreadsheet cells, colours), never event data.
*/

// --- SAFE TEXT ---
// Escape text before it is put into HTML, so names like "<b>Shop</b>" are
// shown as typed and can never run as code. Prefer textContent where possible.
function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

// Create an element with a class and text in one step (text is never HTML)
function makeEl(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined && text !== null) el.textContent = String(text);
  return el;
}

// --- COLOURS ---
// Colours are written like "#ffcc80". These helpers say how bright a colour
// is, how easy text on it is to read, and how different two colours look,
// also to people with red-green colour blindness (the most common kind).

// "#ffcc80" -> [255, 204, 128]
function hexToRgb(hex) {
  const value = parseInt(String(hex).slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

// "#ffcc80" -> red, green, blue as light strengths from 0 to 1
function linearRgb(hex) {
  return hexToRgb(hex).map(v => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
}

// How bright a colour looks, from 0 (black) to 1 (white) (the WCAG formula)
function colorLuminance(hex) {
  const [r, g, b] = linearRgb(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// Contrast between two colours, from 1 (same) to 21 (black on white).
// Text needs at least 4.5 to be easy to read.
function colorContrast(hexA, hexB) {
  const a = colorLuminance(hexA);
  const b = colorLuminance(hexB);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

// Light strengths -> "Lab" numbers, where distances match what people see
function labColor([r, g, b]) {
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

// The colour as seen with deuteranopia (red-green colour blindness;
// Machado 2009)
const COLOR_BLIND_MATRIX = [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]];
function colorBlindRgb(rgb) {
  return COLOR_BLIND_MATRIX.map(row => Math.min(1, Math.max(0, row[0] * rgb[0] + row[1] * rgb[1] + row[2] * rgb[2])));
}

// How different two colours look ("Delta E", CIE76): about 2 is barely
// visible, under 20 is easy to mix up on a map. `colorBlind` is the same
// after simulating red-green colour blindness.
function colorDifference(hexA, hexB) {
  const a = linearRgb(hexA);
  const b = linearRgb(hexB);
  const distance = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  return {
    normal: distance(labColor(a), labColor(b)),
    colorBlind: distance(labColor(colorBlindRgb(a)), labColor(colorBlindRgb(b)))
  };
}

// Do two colours look alike? 'same' (for everyone), 'color_blind' (only
// for colour-blind people) or '' (easy to tell apart)
const COLOR_LOOK_ALIKE = 20;
function colorsLookAlike(hexA, hexB) {
  const difference = colorDifference(hexA, hexB);
  if (difference.normal < COLOR_LOOK_ALIKE) return 'same';
  return difference.colorBlind < COLOR_LOOK_ALIKE ? 'color_blind' : '';
}

// The contrast of the more readable of dark or white text on a colour
function bestTextContrast(hex) {
  return Math.max(colorContrast(hex, '#0f172a'), colorContrast(hex, '#ffffff'));
}

// --- MONEY ---
// Round to whole cents, so 0.1 + 0.2 gives 0.3 and not 0.30000000000000004
function roundMoney(amount) {
  return Math.round((Number(amount) || 0) * 100) / 100;
}

// Dollar amount as text: 1500 -> "$1,500", 12.5 -> "$12.50"
function formatMoney(amount) {
  const value = roundMoney(amount);
  const cents = Number.isInteger(value) ? 0 : 2;
  return '$' + value.toLocaleString('en-US', { minimumFractionDigits: cents, maximumFractionDigits: 2 });
}

// Number from a saved amount text, e.g. "$1,500" or "$1500" -> 1500
function parseMoney(text) {
  return parseFloat(String(text ?? '').replace(/[^0-9.]/g, '')) || 0;
}

// Amount for a spreadsheet: a plain number with two decimals, e.g. "1000.00"
function plainAmount(amount) {
  return roundMoney(amount).toFixed(2);
}

// --- DATES ---
// Date part of a date as YYYY-MM-DD in the visitor's own time zone
function isoDay(value) {
  const date = value ? new Date(value) : new Date();
  if (isNaN(date.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// Two digits: 5 -> "05"
function twoDigits(n) {
  return String(n).padStart(2, '0');
}

// Readable date. English: "Nov 30, 2026". Hmong: "11/30/2026" (numbers,
// because the browser does not know Hmong month names).
function displayDay(value, lang) {
  const date = value ? new Date(value) : null;
  if (!date || isNaN(date.getTime())) return '';
  if (lang === 'hm') return `${twoDigits(date.getMonth() + 1)}/${twoDigits(date.getDate())}/${date.getFullYear()}`;
  return date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

// Date and time. English: "Nov 30, 2026, 3:15 PM". Hmong: "11/30/2026 15:15".
function displayDateTime(value, lang) {
  const date = value ? new Date(value) : null;
  if (!date || isNaN(date.getTime())) return '';
  if (lang === 'hm') return `${displayDay(date, 'hm')} ${twoDigits(date.getHours())}:${twoDigits(date.getMinutes())}`;
  return date.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
}

// The event's dates from the settings ({ start, end } as YYYY-MM-DD) as text.
// English: "June 5, 2027", "June 5–6, 2027", "June 30 – July 1, 2027".
// Hmong: "06/05/2027 – 06/06/2027". Text that is not a date is shown as typed.
function formatDateRange(dates, lang) {
  const startText = String((dates && dates.start) || '');
  const endText = String((dates && dates.end) || '');
  const toDate = (text) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
    return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null;
  };
  const start = toDate(startText);
  const end = toDate(endText);
  if (!startText) return '';
  if (!start) return startText;
  const oneDay = (date) => (lang === 'hm' ? displayDay(date, 'hm')
    : date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }));
  if (!end || endText === startText) return oneDay(start);
  if (lang === 'hm' || start.getFullYear() !== end.getFullYear()) return `${oneDay(start)} – ${oneDay(end)}`;
  const month = (date) => date.toLocaleDateString('en-US', { month: 'long' });
  if (start.getMonth() === end.getMonth()) return `${month(start)} ${start.getDate()}–${end.getDate()}, ${end.getFullYear()}`;
  return `${month(start)} ${start.getDate()} – ${month(end)} ${end.getDate()}, ${end.getFullYear()}`;
}

// --- PAYMENT REFERENCES ---
// Transaction id without its "demo-card:"-style prefix, for showing to people
function displayReference(txId) {
  return String(txId || '').replace(/(^|\/\s*)(demo-paypal:|demo-card:|paypal:|stripe:)/gi, '$1');
}

// --- SPREADSHEET (CSV) CELLS ---
// One spreadsheet cell for the CSV file. Text starting with = + - @ (or a tab
// or line break) could run as a formula in Excel, so it gets a leading ' to
// make Excel treat it as plain text. Quotes are doubled and the cell quoted.
function csvCell(value) {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
  return `"${text.replace(/"/g, '""')}"`;
}

// --- LANGUAGES ---
// Turn a language name from the address bar into 'en' or 'hm' (or null).
// Accepts "hm", "hmn" (official code for Hmong), "hmong" and "en"/"english".
function normalizeLanguage(value) {
  const lang = (value || '').toLowerCase();
  if (lang === 'hm' || lang === 'hmn' || lang === 'hmong') return 'hm';
  if (lang === 'en' || lang === 'english') return 'en';
  return null;
}

// Remember the chosen language in this browser (shared by all pages)
function saveLanguagePref(lang) {
  try {
    localStorage.setItem('hai_language_pref', lang);
  } catch (err) {
    // Private browsing can block storage; the page still works without it.
  }
}

// Language to start with: ?lang=hm in the address wins, then the choice the
// visitor made last time (remembered in this browser), then English.
function detectStartLanguage() {
  const fromAddress = normalizeLanguage(new URLSearchParams(window.location.search).get('lang'));
  if (fromAddress) return fromAddress;
  let saved = null;
  try {
    saved = localStorage.getItem('hai_language_pref');
  } catch (err) {
    saved = null;
  }
  return normalizeLanguage(saved) || 'en';
}

// Text of the language button: it names the language it switches TO
function languageButtonText(lang) {
  return lang === 'hm' ? '🌐 English' : '🌐 Hmoob';
}

// Pick a language from a settings text like { en: "...", hm: "..." }
function pickLanguage(text, lang) {
  if (!text) return '';
  if (typeof text === 'string') return text;
  return text[lang] || text.en || '';
}

// Translate every marked element on the page from a table of texts:
//   data-i18n="key"              -> the element's text
//   data-i18n-placeholder="key"  -> the placeholder of an input
//   data-i18n-title="key"        -> the tooltip
//   data-i18n-aria-label="key"   -> the screen-reader label
// Texts may contain {amount}, filled from the element's data-i18n-amount.
function applyTranslations(table, root) {
  const scope = root || document;
  scope.querySelectorAll('[data-i18n]').forEach(el => {
    const text = table[el.getAttribute('data-i18n')];
    if (!text) return;
    const amount = el.getAttribute('data-i18n-amount');
    el.textContent = amount ? text.replace('{amount}', amount) : text;
  });
  scope.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
    const text = table[el.getAttribute('data-i18n-placeholder')];
    if (text) el.placeholder = text;
  });
  scope.querySelectorAll('[data-i18n-title]').forEach(el => {
    const text = table[el.getAttribute('data-i18n-title')];
    if (text) el.title = text;
  });
  scope.querySelectorAll('[data-i18n-aria-label]').forEach(el => {
    const text = table[el.getAttribute('data-i18n-aria-label')];
    if (text) el.setAttribute('aria-label', text);
  });
}

// Set the page language code ("hmn" is the official code for Hmong)
function setDocumentLanguage(lang) {
  document.documentElement.lang = lang === 'hm' ? 'hmn' : 'en';
}

// Fill in {name} style placeholders: fillText("Booth {booth}", { booth: 5 })
function fillText(text, values) {
  return Object.keys(values || {}).reduce(
    (result, key) => result.split(`{${key}}`).join(String(values[key] ?? '')),
    String(text ?? ''));
}

// --- ASKING BEFORE AN ACTION (in-page dialog) ---
// Use this instead of the browser's confirm() and alert() boxes, which
// cannot be translated or styled and only say "OK" / "Cancel".
//
//   const yes = await confirmDialog({
//     title: 'Delete booth 12?',             // short question (required)
//     message: 'It is removed from the map.', // more detail (optional)
//     confirmText: 'Delete booth 12',         // name the action, never "OK"
//     cancelText: 'Cancel',                   // null = only one button
//     danger: true                            // red button for things that remove data
//   });
//
// Gives true when the action button is pressed, false for Cancel, Escape
// or a click outside the box. While it is open, the rest of the page cannot
// be used (keyboard focus stays in the dialog); afterwards the keyboard goes
// back to the button that opened it. Texts are shown as plain text, never
// as HTML. Without a cancelText the dialog is a message with one button.
const DIALOG_CANCEL_TEXT = { en: 'Cancel', hm: 'Tso tseg' };
let openDialogAnswer = null; // answers the open dialog (only one at a time)

function confirmDialog(options) {
  const opts = options || {};
  if (openDialogAnswer) openDialogAnswer(false);
  const lang = document.documentElement.lang === 'hmn' ? 'hm' : 'en';
  const trigger = document.activeElement;
  const parts = buildDialog(opts, lang);
  document.body.appendChild(parts.dialog);
  return new Promise((resolve) => {
    const answer = (value) => {
      if (openDialogAnswer !== answer) return;
      openDialogAnswer = null;
      if (parts.dialog.open) parts.dialog.close();
      parts.dialog.remove();
      if (trigger && trigger.focus && document.contains(trigger)) trigger.focus();
      resolve(value);
    };
    openDialogAnswer = answer;
    parts.confirm.addEventListener('click', () => answer(true));
    if (parts.cancel) parts.cancel.addEventListener('click', () => answer(false));
    // Escape: the browser sends "cancel"
    parts.dialog.addEventListener('cancel', (event) => { event.preventDefault(); answer(false); });
    // ...and the page's own Escape handlers (closing panels) do not hear it
    parts.dialog.addEventListener('keydown', (event) => { if (event.key === 'Escape') event.stopPropagation(); });
    // A click on the dark area around the box
    parts.dialog.addEventListener('click', (event) => { if (event.target === parts.dialog) answer(false); });
    parts.dialog.showModal();
    (opts.danger && parts.cancel ? parts.cancel : parts.confirm).focus();
  });
}

// The dialog's elements: title, message, then the buttons (Cancel first)
function buildDialog(opts, lang) {
  const dialog = makeEl('dialog', 'confirm-dialog');
  dialog.id = 'confirm-dialog';
  dialog.setAttribute('aria-labelledby', 'confirm-dialog-title');
  const title = makeEl('h2', 'confirm-dialog-title', opts.title || '');
  title.id = 'confirm-dialog-title';
  dialog.appendChild(title);
  if (opts.message) {
    const message = makeEl('p', 'confirm-dialog-message', opts.message);
    message.id = 'confirm-dialog-message';
    dialog.setAttribute('aria-describedby', message.id);
    dialog.appendChild(message);
  }
  const buttons = makeEl('div', 'confirm-dialog-buttons');
  let cancel = null;
  if (opts.cancelText !== null) {
    cancel = makeEl('button', 'confirm-dialog-cancel', opts.cancelText || DIALOG_CANCEL_TEXT[lang]);
    cancel.type = 'button';
    cancel.id = 'confirm-dialog-cancel';
    buttons.appendChild(cancel);
  }
  const confirm = makeEl('button', `confirm-dialog-confirm${opts.danger ? ' confirm-dialog-danger' : ''}`, opts.confirmText || opts.title || '');
  confirm.type = 'button';
  confirm.id = 'confirm-dialog-confirm';
  buttons.appendChild(confirm);
  dialog.appendChild(buttons);
  return { dialog, confirm, cancel };
}
