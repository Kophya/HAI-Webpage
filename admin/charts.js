/*
   CHARTS TAB - income and bookings at a glance
   ============================================
   - Summary cards: total collected, still owed, booths reserved, bookings.
   - Five charts (drawn with Chart.js from vendor/):
       1. money collected over time (bars per day + running total line)
       2. collected by booth type
       3. payment status of active bookings (deposit / paid in full / not paid)
       4. how vendors paid (PayPal, card, cash, check, other)
       5. booths reserved and still available, by booth type
   - A date range (all time / last 30 days / last 7 days) for the money.

   The money numbers come from store.js (amountPaid, balanceDue and the
   payments of each booking), so they always match the Bookings tab:
   voided payments never count and cancelled bookings owe $0.

   Charts are pictures that screen readers cannot read, so every chart has
   a short spoken summary (aria-label) and a "Show the numbers" table.
   When printing, each chart is printed as an image.
*/
(function () {
  'use strict';

  const app = window.adminApp;
  const DAY_MS = 24 * 60 * 60 * 1000;

  // Colours that are not booth types (booth types use their own colour)
  const STATUS_COLORS = { paid: '#16a34a', deposit: '#f59e0b', unpaid: '#dc2626' };
  const METHOD_COLORS = { paypal: '#2563eb', card: '#7c3aed', cash: '#16a34a', check: '#f59e0b', other: '#64748b' };
  const LINE_COLOR = '#1d4ed8';
  const BAR_COLOR = '#93c5fd';
  const AVAILABLE_COLOR = '#e2e8f0';
  const OUTLINE_COLOR = '#334155'; // outline so white booth types still show

  // --- STATE ---
  let bookings = [];
  const charts = {}; // chart name -> Chart.js chart, so it can be redrawn

  // ===========================================================================
  // NUMBERS - worked out from the bookings (no drawing here)
  // ===========================================================================
  // First moment counted for a range: null = all time, or 7 / 30 days ago
  function rangeStart(range, now) {
    const days = Number(range);
    if (!days) return null;
    const start = new Date(now || Date.now());
    start.setHours(0, 0, 0, 0);
    return new Date(start.getTime() - (days - 1) * DAY_MS);
  }

  // Payments that count (not voided), from `start` on: [{ booking, payment }]
  function countedPayments(list, start) {
    const result = [];
    list.forEach(booking => booking.payments.forEach(payment => {
      if (payment.voided) return;
      if (start && new Date(payment.date) < start) return;
      result.push({ booking: booking, payment: payment });
    }));
    return result;
  }

  function sumAmounts(entries) {
    return roundMoney(entries.reduce((sum, e) => sum + e.payment.amount, 0));
  }

  // Booths that can be booked online, or are booked now
  function boothCounts(settings, list) {
    const taken = new Set(list.filter(b => b.status === 'active').map(b => b.boothId));
    const prereserved = settings.prereservedIds || [];
    const counted = settings.booths.filter(booth => {
      const type = settings.boothTypes[booth.type];
      return taken.has(booth.id) || (type && type.reservable && !prereserved.includes(booth.id));
    });
    return { reserved: counted.filter(b => taken.has(b.id)).length, total: counted.length };
  }

  // The four summary numbers. "Collected" and "bookings" follow the date
  // range; "still owed" and "booths reserved" are always as of now.
  function summary(list, settings, start) {
    const active = list.filter(b => b.status === 'active');
    const inRange = (b) => !start || new Date(b.createdAt) >= start;
    return {
      collected: sumAmounts(countedPayments(list, start)),
      outstanding: roundMoney(list.reduce((sum, b) => sum + b.balanceDue, 0)), // cancelled bookings owe 0
      booths: boothCounts(settings, list),
      bookings: active.filter(inRange).length,
      cancelled: list.filter(b => b.status === 'cancelled' && inRange(b)).length
    };
  }

  // Money per day and the running total: [{ day: "2026-11-01", amount, total }].
  // Days without payments are included, so the line is drawn to scale.
  function collectedByDay(entries, start, now) {
    if (!entries.length) return [];
    const byDay = {};
    entries.forEach(e => {
      const day = isoDay(e.payment.date);
      byDay[day] = roundMoney((byDay[day] || 0) + e.payment.amount);
    });
    const firstDay = start ? isoDay(start) : Object.keys(byDay).sort()[0];
    const days = [];
    let total = 0;
    for (let date = dayDate(firstDay); isoDay(date) <= isoDay(now || new Date()); date = new Date(date.getTime() + DAY_MS)) {
      const day = isoDay(date);
      total = roundMoney(total + (byDay[day] || 0));
      days.push({ day: day, amount: byDay[day] || 0, total: total });
      date.setHours(12); // stay in the middle of the day across clock changes
    }
    return days;
  }

  // "2026-11-01" -> that day at noon (local time)
  function dayDate(day) {
    const [y, m, d] = day.split('-').map(Number);
    return new Date(y, m - 1, d, 12);
  }

  // Money per booth type: [{ key, amount }] in the order of the settings
  function collectedByType(entries, settings) {
    const byType = {};
    entries.forEach(e => {
      byType[e.booking.boothType] = roundMoney((byType[e.booking.boothType] || 0) + e.payment.amount);
    });
    const keys = Object.keys(settings.boothTypes).concat(Object.keys(byType).filter(k => !settings.boothTypes[k]));
    return keys.filter(key => byType[key] > 0).map(key => ({ key: key, amount: byType[key] }));
  }

  // How many active bookings paid a deposit only, in full, or nothing yet
  function statusCounts(list) {
    const counts = { deposit: 0, paid: 0, unpaid: 0 };
    list.filter(b => b.status === 'active').forEach(b => { counts[store.bookingStatus(b)] += 1; });
    return counts;
  }

  // Money per payment method (only methods that were used)
  function methodSplit(entries) {
    const split = {};
    store.paymentMethods.forEach(method => { split[method] = 0; });
    entries.forEach(e => { split[e.payment.method] = roundMoney((split[e.payment.method] || 0) + e.payment.amount); });
    return store.paymentMethods.filter(method => split[method] > 0).map(method => ({ method: method, amount: split[method] }));
  }

  // Per booth type that can be booked (or has bookings): reserved and free
  function boothsByType(settings, list) {
    const taken = new Set(list.filter(b => b.status === 'active').map(b => b.boothId));
    const prereserved = settings.prereservedIds || [];
    return Object.keys(settings.boothTypes).map(key => {
      const type = settings.boothTypes[key];
      const booths = settings.booths.filter(b => b.type === key);
      const reserved = booths.filter(b => taken.has(b.id)).length;
      const available = type.reservable ? booths.filter(b => !taken.has(b.id) && !prereserved.includes(b.id)).length : 0;
      return { key: key, reserved: reserved, available: available };
    }).filter(row => row.reserved + row.available > 0);
  }

  // ===========================================================================
  // LABELS
  // ===========================================================================
  function typeName(key) {
    const type = app.settings.boothTypes[key];
    return type ? pickLanguage(type.shortName || type.name, app.lang) : key;
  }

  function typeColor(key) {
    return mapDraw.typeColor(app.settings.boothTypes[key]);
  }

  // A very light colour (like white) gets a dark outline so it shows
  function outlineFor(color) {
    return mapDraw.luminance(color) > 0.8 ? OUTLINE_COLOR : color;
  }

  // "PayPal", or "PayPal (demo)" for pretend online payments in demo mode
  function methodName(method) {
    const name = app.t(`method_${method}`);
    return store.mode === 'demo' && store.onlineMethods.includes(method) ? app.t('method_demo', { method: name }) : name;
  }

  function shortDay(day) {
    return displayDay(dayDate(day), app.lang);
  }

  // ===========================================================================
  // SUMMARY CARDS
  // ===========================================================================
  function summaryCard(id, labelKey, value, noteText) {
    const card = makeEl('div', 'summary-card');
    card.id = id;
    card.appendChild(makeEl('p', 'summary-label', app.t(labelKey)));
    card.appendChild(makeEl('p', 'summary-value', value));
    if (noteText) card.appendChild(makeEl('p', 'summary-note', noteText));
    return card;
  }

  function renderSummary(numbers) {
    const box = document.getElementById('charts-summary');
    box.innerHTML = '';
    box.appendChild(summaryCard('card-collected', 'charts_card_collected', formatMoney(numbers.collected)));
    box.appendChild(summaryCard('card-outstanding', 'charts_card_outstanding', formatMoney(numbers.outstanding), app.t('charts_card_now')));
    box.appendChild(summaryCard('card-booths', 'charts_card_booths',
      app.t('charts_card_booths_value', { reserved: numbers.booths.reserved, total: numbers.booths.total }), app.t('charts_card_now')));
    box.appendChild(summaryCard('card-bookings', 'charts_card_bookings', String(numbers.bookings),
      numbers.cancelled ? app.t('charts_card_bookings_note', { cancelled: numbers.cancelled }) : ''));
  }

  // ===========================================================================
  // CHART CARDS - title, chart, print image and "Show the numbers" table
  // ===========================================================================
  // A small table: header texts and rows of cell texts (numbers right-aligned)
  function numbersTable(headKeys, rows) {
    const table = makeEl('table', 'data-table chart-table');
    const headRow = table.createTHead().insertRow();
    headKeys.forEach((key, i) => {
      const th = makeEl('th', i > 0 ? 'num' : null, app.t(key));
      th.scope = 'col';
      headRow.appendChild(th);
    });
    const body = table.createTBody();
    rows.forEach(cells => {
      const row = body.insertRow();
      cells.forEach((text, i) => row.appendChild(makeEl('td', i > 0 ? 'num' : null, text)));
    });
    return table;
  }

  // One chart card. Returns the canvas to draw on (or null if there is
  // nothing to show).
  function chartCard(name, titleKey, ariaText, table, noteKey) {
    const card = makeEl('div', 'admin-card chart-card');
    card.id = `chart-${name}`;
    card.appendChild(makeEl('h3', null, app.t(titleKey)));
    if (noteKey) card.appendChild(makeEl('p', 'muted', app.t(noteKey)));
    document.getElementById('charts-grid').appendChild(card);
    if (!table) {
      card.appendChild(makeEl('p', 'muted chart-empty', app.t('charts_none')));
      return null;
    }
    const box = makeEl('div', 'chart-box');
    const canvas = document.createElement('canvas');
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', ariaText);
    box.appendChild(canvas);
    const printImage = makeEl('img', 'chart-print-image');
    printImage.alt = ariaText;
    box.appendChild(printImage);
    card.appendChild(box);
    const details = makeEl('details', 'chart-numbers');
    details.appendChild(makeEl('summary', null, app.t('charts_show_numbers')));
    details.appendChild(table);
    card.appendChild(details);
    return canvas;
  }

  // Draw a chart on a canvas with Chart.js (if it loaded)
  function drawChart(name, canvas, config) {
    if (!canvas || typeof window.Chart !== 'function') return;
    config.options = Object.assign({ responsive: true, maintainAspectRatio: false, animation: false }, config.options || {});
    charts[name] = new window.Chart(canvas, config);
  }

  // "Food: $1,500, General: $700"
  function listText(items) {
    return items.map(item => `${item.label}: ${item.value}`).join(', ');
  }

  const moneyTicks = { ticks: { callback: (value) => formatMoney(value) }, beginAtZero: true };

  // --- 1. Money collected over time ---
  function renderOverTime(days) {
    const total = days.length ? days[days.length - 1].total : 0;
    const aria = days.length ? app.t('charts_aria_over_time', { total: formatMoney(total), from: shortDay(days[0].day), to: shortDay(days[days.length - 1].day) }) : '';
    const rows = days.filter(d => d.amount > 0).map(d => [shortDay(d.day), formatMoney(d.amount), formatMoney(d.total)]);
    const table = days.length ? numbersTable(['charts_th_day', 'charts_th_amount', 'charts_th_total'], rows) : null;
    const canvas = chartCard('over-time', 'charts_over_time', aria, table, 'charts_over_time_note');
    drawChart('overTime', canvas, {
      data: {
        labels: days.map(d => shortDay(d.day)),
        datasets: [
          { type: 'bar', label: app.t('charts_series_day'), data: days.map(d => d.amount), backgroundColor: BAR_COLOR, borderColor: LINE_COLOR, borderWidth: 1, yAxisID: 'y' },
          { type: 'line', label: app.t('charts_series_total'), data: days.map(d => d.total), borderColor: LINE_COLOR, backgroundColor: LINE_COLOR, pointRadius: 0, borderWidth: 2, yAxisID: 'y' }
        ]
      },
      options: { scales: { y: moneyTicks, x: { ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 8 } } } }
    });
  }

  // --- 2. Collected by booth type ---
  function renderByType(rows) {
    const items = rows.map(r => ({ label: typeName(r.key), value: formatMoney(r.amount) }));
    const table = rows.length ? numbersTable(['charts_th_type', 'charts_th_amount'], items.map(i => [i.label, i.value])) : null;
    const canvas = chartCard('by-type', 'charts_by_type', app.t('charts_aria_list', { title: app.t('charts_by_type'), items: listText(items) }), table);
    drawChart('byType', canvas, {
      type: 'bar',
      data: {
        labels: items.map(i => i.label),
        datasets: [{ label: app.t('charts_th_amount'), data: rows.map(r => r.amount), backgroundColor: rows.map(r => typeColor(r.key)),
                     borderColor: OUTLINE_COLOR, borderWidth: 1 }]
      },
      options: { plugins: { legend: { display: false } }, scales: { y: moneyTicks } }
    });
  }

  // --- 3. Payment status (counts) ---
  function renderStatus(counts) {
    const keys = ['deposit', 'paid', 'unpaid'];
    const items = keys.map(k => ({ label: app.t(`status_${k}`), value: String(counts[k]) }));
    const any = keys.some(k => counts[k] > 0);
    const table = any ? numbersTable(['charts_th_status', 'charts_th_count'], items.map(i => [i.label, i.value])) : null;
    const canvas = chartCard('status', 'charts_status', app.t('charts_aria_list', { title: app.t('charts_status'), items: listText(items) }), table);
    drawChart('status', canvas, {
      type: 'doughnut',
      data: { labels: items.map(i => i.label), datasets: [{ data: keys.map(k => counts[k]), backgroundColor: keys.map(k => STATUS_COLORS[k]), borderColor: '#ffffff' }] },
      options: { plugins: { legend: { position: 'bottom' } } }
    });
  }

  // --- 4. Payment methods (money) ---
  function renderMethods(rows) {
    const items = rows.map(r => ({ label: methodName(r.method), value: formatMoney(r.amount) }));
    const table = rows.length ? numbersTable(['charts_th_method', 'charts_th_amount'], items.map(i => [i.label, i.value])) : null;
    const canvas = chartCard('methods', 'charts_methods', app.t('charts_aria_list', { title: app.t('charts_methods'), items: listText(items) }), table);
    drawChart('methods', canvas, {
      type: 'doughnut',
      data: { labels: items.map(i => i.label), datasets: [{ data: rows.map(r => r.amount), backgroundColor: rows.map(r => METHOD_COLORS[r.method]), borderColor: '#ffffff' }] },
      options: { plugins: { legend: { position: 'bottom' } } }
    });
  }

  // --- 5. Booths reserved and available ---
  function renderBooths(rows) {
    const items = rows.map(r => ({ label: typeName(r.key), reserved: r.reserved, available: r.available }));
    const spoken = items.map(i => app.t('charts_aria_booths_item', { type: i.label, reserved: i.reserved, available: i.available })).join(', ');
    const table = rows.length ? numbersTable(['charts_th_type', 'charts_series_reserved', 'charts_series_available'],
      items.map(i => [i.label, String(i.reserved), String(i.available)])) : null;
    const canvas = chartCard('booths', 'charts_booths', app.t('charts_aria_list', { title: app.t('charts_booths'), items: spoken }), table);
    drawChart('booths', canvas, {
      type: 'bar',
      data: {
        labels: items.map(i => i.label),
        datasets: [
          { label: app.t('charts_series_reserved'), data: rows.map(r => r.reserved), backgroundColor: rows.map(r => typeColor(r.key)), borderColor: OUTLINE_COLOR, borderWidth: 1 },
          { label: app.t('charts_series_available'), data: rows.map(r => r.available), backgroundColor: AVAILABLE_COLOR, borderColor: rows.map(r => outlineFor(typeColor(r.key))), borderWidth: 2 }
        ]
      },
      options: { indexAxis: 'y', scales: { x: { stacked: true, beginAtZero: true, ticks: { precision: 0 } }, y: { stacked: true } }, plugins: { legend: { position: 'bottom' } } }
    });
  }

  // ===========================================================================
  // DRAW EVERYTHING
  // ===========================================================================
  function destroyCharts() {
    Object.keys(charts).forEach(name => {
      charts[name].destroy();
      delete charts[name];
    });
    document.getElementById('charts-grid').innerHTML = '';
  }

  function render() {
    const settings = app.settings;
    const now = new Date();
    const start = rangeStart(document.getElementById('charts-range').value, now);
    const entries = countedPayments(bookings, start);
    destroyCharts();
    if (typeof window.Chart === 'function') {
      window.Chart.defaults.font.family = "'Outfit', sans-serif";
      app.hideMessage('charts-message');
    } else {
      app.showMessage('charts-message', 'charts_not_loaded');
    }
    renderSummary(summary(bookings, settings, start));
    renderOverTime(collectedByDay(entries, start, now));
    renderByType(collectedByType(entries, settings));
    renderStatus(statusCounts(bookings));
    renderMethods(methodSplit(entries));
    renderBooths(boothsByType(settings, bookings));
  }

  async function reload() {
    try {
      bookings = await store.listBookings();
    } catch (err) {
      console.error('Could not load bookings for the charts:', err);
      app.showMessage('charts-message', 'error_load_bookings');
      return;
    }
    render();
  }

  // --- PRINTING: each chart becomes a picture, so it prints at its size ---
  function preparePrint() {
    Object.keys(charts).forEach(name => {
      const chart = charts[name];
      const image = chart.canvas.parentElement.querySelector('.chart-print-image');
      if (image) image.src = chart.toBase64Image();
    });
  }

  app.onReady(() => {
    document.getElementById('charts-range').addEventListener('change', render);
    document.getElementById('btn-charts-print').addEventListener('click', () => {
      preparePrint();
      window.print();
    });
    window.addEventListener('beforeprint', preparePrint);
  });
  app.onSection('charts', reload);
  app.onLanguage(() => {
    if (app.user && app.currentSection === 'charts') render();
  });

  // Tools for the tests
  window.adminCharts = {
    reload: reload,
    summary: summary,
    rangeStart: rangeStart,
    collectedByDay: collectedByDay,
    countedPayments: countedPayments,
    get charts() { return charts; }
  };
})();
