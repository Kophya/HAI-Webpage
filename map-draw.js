/*
   MAP DRAWING - draws the booth map and its colour legend
   =======================================================
   Used by the public page (app.js), the admin map editor and the admin
   booth types tab, so the map looks the same everywhere. It only draws:
   what happens when a booth is clicked is added by the page that uses it
   (through the `onBooth` option).

   Everything comes from the settings:
     settings.map        { width, height }  size of the drawing area
     settings.boothTypes each type's `color` (a colour like "#ffcc80")
     settings.booths     { id, label, type, x, y, w, h }
     settings.landmarks  tents, buildings, arrows and text labels (see
                         event-settings.default.js for the kinds)
   Texts are only ever set with textContent (never as HTML).
   Labels inside tents and dumpsters shrink (down to 7px) or go onto two
   lines so they fit their box: call mapDraw.fitTexts(svg) after the map
   is on the page (the size of text can only be measured there).
*/
(function () {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const DARK_TEXT = '#0f172a';
  const LIGHT_TEXT = '#ffffff';
  const FALLBACK_COLOR = '#cbd5e1';
  const DUMPSTER_FILL = '#c2410c';  // dark orange: white text on it is 5.2:1
  const MIN_FONT = 7;               // labels never shrink below this size
  const TEXT_PADDING = 8;           // space left and right of a label in its box

  // ===========================================================================
  // COLOURS - booth colours and readable text on top of them
  // ===========================================================================
  // A booth type's colour ("#rrggbb"), or a light grey if it has none
  function typeColor(type) {
    const color = type && typeof type.color === 'string' ? type.color : '';
    return /^#[0-9a-fA-F]{6}$/.test(color) ? color.toLowerCase() : FALLBACK_COLOR;
  }

  // How bright a colour looks, from 0 (black) to 1 (white); and the
  // contrast between two colours (from 1 to 21, text needs 4.5).
  // The formulas are in shared.js.
  const luminance = colorLuminance;
  const contrastRatio = colorContrast;

  // Dark or white booth number text, whichever is easier to read on `fill`
  function textColorFor(fill) {
    return contrastRatio(fill, DARK_TEXT) >= contrastRatio(fill, LIGHT_TEXT) ? DARK_TEXT : LIGHT_TEXT;
  }

  // Very light colours (like white) get a grey border so they show on the map
  function borderColorFor(fill) {
    return luminance(fill) > 0.8 ? '#64748b' : 'rgba(0, 0, 0, 0.35)';
  }

  // ===========================================================================
  // SMALL SVG HELPERS
  // ===========================================================================
  // An SVG element with attributes, e.g. svgEl('rect', { x: 1, y: 2 })
  function svgEl(tag, attributes) {
    const el = document.createElementNS(SVG_NS, tag);
    Object.keys(attributes || {}).forEach(name => el.setAttribute(name, attributes[name]));
    return el;
  }

  function svgText(x, y, text, className) {
    const el = svgEl('text', { x: x, y: y, 'text-anchor': 'middle' });
    if (className) el.classList.add(className);
    el.textContent = text;
    return el;
  }

  // The striped pattern drawn over taken booths
  function hatchPattern() {
    const defs = svgEl('defs');
    const pattern = svgEl('pattern', { id: 'hatched-pattern', width: 10, height: 10,
      patternTransform: 'rotate(45)', patternUnits: 'userSpaceOnUse' });
    pattern.appendChild(svgEl('line', { x1: 0, y1: 0, x2: 0, y2: 10, stroke: 'rgba(71, 85, 105, 0.45)', 'stroke-width': 2.5 }));
    defs.appendChild(pattern);
    return defs;
  }

  // ===========================================================================
  // LANDMARKS - tents, buildings, dumpsters, fence, arrows and text labels
  // Each landmark is drawn inside its own <g> with data-landmark-index, so
  // the map editor can find it.
  // ===========================================================================
  const LANDMARK_DRAWERS = {
    // A grey box with a label in the middle (tent, building, office, ...)
    box(g, mark, text) {
      g.appendChild(svgEl('rect', { x: mark.x, y: mark.y, width: mark.w, height: mark.h, rx: 6, class: 'svg-landmark' }));
      g.appendChild(fitInBox(svgText(mark.x + mark.w / 2, mark.y + mark.h / 2 + 5, text, 'svg-landmark-text'), mark));
    },
    // A dark orange box with white text
    dumpster(g, mark, text) {
      const rect = svgEl('rect', { x: mark.x, y: mark.y, width: mark.w, height: mark.h, rx: 4 });
      rect.style.fill = DUMPSTER_FILL;
      rect.style.stroke = '#7c2d12';
      rect.style.strokeWidth = '2px';
      g.appendChild(rect);
      const label = fitInBox(svgText(mark.x + mark.w / 2, mark.y + mark.h / 2 + 4, text), mark);
      label.style.fill = '#ffffff';
      label.style.fontSize = '10px';
      label.style.fontWeight = '800';
      label.style.fontFamily = 'var(--font-sans)';
      g.appendChild(label);
    },
    // A dashed line, e.g. a fence (from x,y to x2,y2)
    line(g, mark) {
      g.appendChild(svgEl('line', { x1: mark.x, y1: mark.y, x2: mark.x2, y2: mark.y2,
        stroke: 'var(--text-muted)', 'stroke-width': 3, 'stroke-dasharray': '4,4' }));
    },
    // A blue arrow with a label above it, pointing left or right
    arrow(g, mark, text) {
      const label = svgText(mark.x, mark.y - 10, text, 'svg-landmark-text');
      label.style.fill = '#2563eb';
      g.appendChild(label);
      g.appendChild(svgEl('line', { x1: mark.x - 50, y1: mark.y + 10, x2: mark.x + 50, y2: mark.y + 10, stroke: '#2563eb', 'stroke-width': 3 }));
      const tip = mark.direction === 'left'
        ? `${mark.x - 55},${mark.y + 10} ${mark.x - 40},${mark.y + 3} ${mark.x - 40},${mark.y + 17}`
        : `${mark.x + 55},${mark.y + 10} ${mark.x + 40},${mark.y + 3} ${mark.x + 40},${mark.y + 17}`;
      g.appendChild(svgEl('polygon', { points: tip, fill: '#2563eb' }));
    },
    // A text label (compass directions, notes), optionally turned
    text(g, mark, text) {
      const label = svgText(mark.x, mark.y, text, 'svg-landmark-text');
      if (mark.size) label.style.fontSize = `${mark.size}px`;
      if (mark.color) label.style.fill = mark.color;
      if (mark.bold) label.style.fontWeight = '900';
      if (mark.rotate) label.setAttribute('transform', `rotate(${mark.rotate}, ${mark.x}, ${mark.y})`);
      g.appendChild(label);
    }
  };

  // Remember the box a label must fit in (fitTexts does the fitting)
  function fitInBox(label, mark) {
    label.setAttribute('data-fit-width', Math.max(1, mark.w - TEXT_PADDING));
    label.setAttribute('data-fit-height', Math.max(1, mark.h - 4));
    return label;
  }

  // ===========================================================================
  // FITTING LABELS IN THEIR BOX
  // A label that is too wide gets a smaller font, or goes onto two lines
  // (split at the space nearest the middle), whichever lets the text stay
  // bigger. Never smaller than MIN_FONT. Needs the map to be on the page;
  // runs again once the web font has loaded.
  // ===========================================================================
  function fitTexts(svg) {
    svg.querySelectorAll('text[data-fit-width]').forEach(fitText);
    if (document.fonts && document.fonts.status !== 'loaded' && !svg.hasAttribute('data-fit-waiting')) {
      svg.setAttribute('data-fit-waiting', '');
      document.fonts.ready.then(() => {
        svg.removeAttribute('data-fit-waiting');
        if (svg.isConnected) svg.querySelectorAll('text[data-fit-width]').forEach(fitText);
      });
    }
  }

  function fitText(label) {
    const maxWidth = Number(label.getAttribute('data-fit-width'));
    const maxHeight = Number(label.getAttribute('data-fit-height'));
    if (!label.hasAttribute('data-text')) label.setAttribute('data-text', label.textContent);
    const text = label.getAttribute('data-text');
    label.textContent = text;
    label.style.fontSize = '';
    const width = label.getComputedTextLength();
    if (!width || width <= maxWidth) return;  // fits (or the map is not shown yet)
    const size = parseFloat(window.getComputedStyle(label).fontSize) || 12;
    const oneLine = size * maxWidth / width;
    const halves = splitAtMiddle(text);
    let twoLines = 0;
    if (halves) {
      putOnTwoLines(label, halves, size);
      const widest = Math.max.apply(null, Array.from(label.childNodes).map(t => t.getComputedTextLength()));
      twoLines = Math.min(size, size * maxWidth / widest, maxHeight / 2.3);
    }
    const best = Math.max(MIN_FONT, Math.floor(Math.max(oneLine, twoLines) * 10) / 10);
    if (twoLines > oneLine) {
      putOnTwoLines(label, halves, best);
    } else {
      label.textContent = text;
    }
    label.style.fontSize = `${best}px`;
  }

  // "Central Tent (50' x 100')" -> ["Central Tent", "(50' x 100')"], or
  // null for a single word
  function splitAtMiddle(text) {
    let cut = -1;
    for (let i = 0; i < text.length; i++) {
      if (text[i] === ' ' && (cut < 0 || Math.abs(i - text.length / 2) < Math.abs(cut - text.length / 2))) cut = i;
    }
    return cut < 0 ? null : [text.slice(0, cut), text.slice(cut + 1)];
  }

  // Two lines, centred around the label's place, for a font of `size`
  function putOnTwoLines(label, halves, size) {
    const x = label.getAttribute('x');
    const middle = Number(label.getAttribute('y')) - size * 0.35;
    label.textContent = '';
    halves.forEach((part, line) => {
      const tspan = svgEl('tspan', { x: x, y: middle + (line === 0 ? -size * 0.2 : size * 0.95) });
      tspan.textContent = part;
      label.appendChild(tspan);
    });
    label.style.fontSize = `${size}px`;
  }

  function drawLandmarks(svg, landmarks, lang) {
    (landmarks || []).forEach((mark, index) => {
      const draw = mark && LANDMARK_DRAWERS[mark.kind];
      if (!draw) return;
      const g = svgEl('g', { 'data-landmark-index': index, class: 'map-landmark' });
      draw(g, mark, pickLanguage(mark.text, lang));
      svg.appendChild(g);
    });
  }

  // ===========================================================================
  // BOOTHS
  // ===========================================================================
  // What state a booth is in: 'taken' (booked or pre-reserved), 'org'
  // (booth type not bookable online) or 'free'
  function boothState(settings, booth, type, takenIds) {
    if (takenIds.has(booth.id) || (settings.prereservedIds || []).includes(booth.id)) return 'taken';
    return type.reservable ? 'free' : 'org';
  }

  function boothRect(booth, fill, state) {
    const rect = svgEl('rect', { x: booth.x, y: booth.y, width: booth.w, height: booth.h, rx: 3, 'data-booth-id': booth.id });
    rect.classList.add('svg-booth');
    rect.style.fill = fill;
    if (state === 'taken') {
      rect.style.stroke = '#64748b';
      rect.classList.add('disabled');
    } else if (state === 'org') {
      rect.style.fillOpacity = '0.75';
      rect.style.stroke = '#7c3aed';
      rect.classList.add('disabled');
    } else {
      rect.style.stroke = borderColorFor(fill);
    }
    return rect;
  }

  function hatchOverlay(booth) {
    const overlay = svgEl('rect', { x: booth.x, y: booth.y, width: booth.w, height: booth.h, rx: 3 });
    overlay.style.fill = 'url(#hatched-pattern)';
    overlay.style.pointerEvents = 'none';
    return overlay;
  }

  // The booth number in the middle of the booth, dark or white for contrast
  function boothNumber(booth, fill, state) {
    const text = svgText(booth.x + booth.w / 2, booth.y + booth.h / 2 + 4, booth.label || booth.id, 'svg-text');
    const color = textColorFor(fill);
    if (state === 'taken') {
      text.style.fill = color === DARK_TEXT ? '#475569' : LIGHT_TEXT;
      text.style.textDecoration = 'line-through';
    } else {
      text.style.fill = color;
    }
    return text;
  }

  // Thick amber border for the chosen booth
  function markSelected(rect) {
    rect.style.stroke = '#d97706';
    rect.style.strokeWidth = '3px';
    rect.style.filter = 'drop-shadow(0 0 6px rgba(250, 204, 21, 0.4))';
  }

  // Screen-reader and keyboard set-up of one booth
  function makeAccessible(rect, booth, type, state, options) {
    const statusKey = state === 'free' ? 'available' : 'taken';
    rect.setAttribute('aria-label', options.ariaLabel ? options.ariaLabel(booth, type, statusKey) : `Booth ${booth.label || booth.id}`);
    if (state === 'free' || options.editor) {
      rect.setAttribute('tabindex', '0');
      rect.setAttribute('role', 'button');
      if (options.selectedId === booth.id) rect.setAttribute('aria-pressed', 'true');
    } else {
      rect.setAttribute('role', 'img');
    }
  }

  function drawBooth(svg, settings, booth, options) {
    const type = settings.boothTypes[booth.type];
    if (!type) {
      console.warn(`Booth ${booth.id} has an unknown booth type "${booth.type}" in the settings; it is not drawn.`);
      return;
    }
    const fill = typeColor(type);
    const state = boothState(settings, booth, type, options.takenIds);
    const g = svgEl('g', { 'data-booth-group': booth.id });
    const rect = boothRect(booth, fill, state);
    const selected = options.selectedId === booth.id && (state === 'free' || options.editor);
    if (selected) markSelected(rect);
    makeAccessible(rect, booth, type, state, options);
    g.appendChild(rect);
    if (state === 'taken') g.appendChild(hatchOverlay(booth));
    g.appendChild(boothNumber(booth, fill, state));
    svg.appendChild(g);
    if (options.onBooth) options.onBooth(rect, booth, state, g);
  }

  // ===========================================================================
  // THE WHOLE MAP
  // createMapSvg(settings, options) returns an <svg> element. Options:
  //   lang        'en' or 'hm' (landmark texts)
  //   takenIds    booth ids with an active booking (a Set or a list)
  //   selectedId  the chosen booth (drawn with an amber border)
  //   ariaLabel   fn(booth, type, 'available' | 'taken') -> screen-reader text
  //   onBooth     fn(rect, booth, state, group) to add clicks etc.
  //   editor      true in the admin map editor: every booth can be chosen
  // ===========================================================================
  function createMapSvg(settings, options) {
    const opts = Object.assign({ lang: 'en', selectedId: null }, options || {});
    opts.takenIds = new Set(opts.takenIds || []);
    const map = settings.map || { width: 1000, height: 1000 };
    const svg = svgEl('svg', { viewBox: `0 0 ${map.width} ${map.height}` });
    svg.classList.add('layout-svg');
    svg.style.width = '100%';
    svg.style.height = '100%';
    svg.appendChild(hatchPattern());
    drawLandmarks(svg, settings.landmarks, opts.lang);
    (settings.booths || []).forEach(booth => drawBooth(svg, settings, booth, opts));
    return svg;
  }

  // ===========================================================================
  // LEGEND - one coloured square and name per booth type used on the map
  // legendItems(settings, lang, priceText) returns a list of elements;
  // priceText(type) gives the short price, e.g. "$350" or "Org use".
  // ===========================================================================
  function legendItems(settings, lang, priceText, longPriceText) {
    const typesOnMap = new Set((settings.booths || []).map(b => b.type));
    return Object.keys(settings.boothTypes || {}).filter(key => typesOnMap.has(key)).map(key => {
      const type = settings.boothTypes[key];
      const item = makeEl('div', 'legend-item');
      item.setAttribute('data-legend-type', key);
      item.title = `${pickLanguage(type.name, lang)} (${type.size || ''}): ${(longPriceText || priceText)(type)}`;
      const swatch = makeEl('div', 'legend-color');
      swatch.style.backgroundColor = typeColor(type);
      item.appendChild(swatch);
      item.appendChild(makeEl('span', null, `${pickLanguage(type.shortName || type.name, lang)} (${priceText(type)})`));
      return item;
    });
  }

  // Do two booths (or any { x, y, w, h } boxes) overlap?
  function boxesOverlap(a, b) {
    return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  }

  window.mapDraw = {
    SVG_NS: SVG_NS,
    createMapSvg: createMapSvg,
    fitTexts: fitTexts,
    DUMPSTER_FILL: DUMPSTER_FILL,
    MIN_FONT: MIN_FONT,
    drawLandmarks: drawLandmarks,
    legendItems: legendItems,
    typeColor: typeColor,
    textColorFor: textColorFor,
    contrastRatio: contrastRatio,
    luminance: luminance,
    boxesOverlap: boxesOverlap,
    svgEl: svgEl
  };
})();
