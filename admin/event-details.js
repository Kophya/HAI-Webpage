/*
   EVENT DETAILS TAB - event name, dates, venue and contact
   ========================================================
   Owners edit the event details that the public page and receipts show:
   event name and organizer (English and Hmong), first and last day,
   venue name, address and map link, and the contact for vendors.
   Staff see the same form but cannot change it.

   The form is checked field by field before saving (the last day not
   before the first, the map link is a Google Maps https:// link, a valid
   email). store.js checks the map link and email with the same rules.
   Saving goes through adminApp.saveSettingsPart -> store.saveSettings,
   which checks again, allows owners only and writes the history log.
   The settings backup on this tab is handled by export.js.
*/
(function () {
  'use strict';

  const app = window.adminApp;

  // Form field -> where it lives in settings.event
  const FIELDS = {
    'event-name-en': ['name', 'en'],
    'event-name-hm': ['name', 'hm'],
    'event-organizer-en': ['organizer', 'en'],
    'event-organizer-hm': ['organizer', 'hm'],
    'event-start': ['dates', 'start'],
    'event-end': ['dates', 'end'],
    'event-venue-name': ['venue', 'name'],
    'event-venue-address': ['venue', 'address'],
    'event-venue-map': ['venue', 'mapUrl'],
    'event-contact-name': ['contact', 'name'],
    'event-contact-email': ['contact', 'email'],
    'event-contact-phone': ['contact', 'phone']
  };
  const TEXT_LIMIT = 200;

  const isOwner = () => !!app.user && app.user.role === 'owner';
  const value = (id) => document.getElementById(id).value.trim();

  // ===========================================================================
  // FILL THE FORM FROM THE SETTINGS
  // ===========================================================================
  function fillForm() {
    const event = app.settings.event || {};
    Object.keys(FIELDS).forEach(id => {
      const [group, field] = FIELDS[id];
      document.getElementById(id).value = (event[group] && event[group][field]) || '';
    });
  }

  // Staff: every field read-only and no Save button
  function setEditable() {
    const owner = isOwner();
    Object.keys(FIELDS).forEach(id => { document.getElementById(id).readOnly = !owner; });
    document.getElementById('btn-save-event').hidden = !owner;
    document.getElementById('event-live-note').hidden = !owner;
    document.getElementById('event-staff-note').hidden = owner;
  }

  // Warnings about the saved event details (sample name, no dates, ...).
  // "No contact" is shown inside the contact part of the form instead.
  function showWarnings(settings) {
    const warnings = store.settingsWarnings(settings).filter(w => w.area === 'event');
    app.showChecks('event-checks', [], warnings.filter(w => w.code !== 'event_no_contact'));
    showContactWarning();
  }

  // Next to the contact fields: warn while both email and phone are empty
  // (checked again as the owner types)
  function showContactWarning() {
    const empty = !value('event-contact-email') && !value('event-contact-phone');
    app.showChecks('event-contact-checks', [], empty ? [{ code: 'event_no_contact' }] : []);
  }

  function render() {
    if (!app.user || !app.settings) return;
    fillForm();
    setEditable();
    showWarnings(app.settings);
  }

  // ===========================================================================
  // CHECK AND SAVE
  // ===========================================================================
  // Read the form into an event object, or null (with messages) if wrong
  function readForm() {
    const form = document.getElementById('form-event');
    app.clearFieldErrors(form);
    let ok = true;
    const fail = (id, key, values) => { app.showFieldError(id, key, values); ok = false; };
    Object.keys(FIELDS).forEach(id => { if (value(id).length > TEXT_LIMIT) fail(id, 'error_too_long', { limit: TEXT_LIMIT }); });
    const start = value('event-start');
    const end = value('event-end');
    if (end && !start) fail('event-start', 'error_start_needed');
    if (start && end && end < start) fail('event-end', 'error_end_before_start');
    const mapUrl = value('event-venue-map');
    if (mapUrl && !store.isGoogleMapsLink(mapUrl)) fail('event-venue-map', 'error_map_link');
    const email = value('event-contact-email');
    if (email && !store.emailPattern.test(email)) fail('event-contact-email', 'error_email');
    if (!ok) return null;
    const event = { name: {}, organizer: {}, dates: {}, venue: {}, contact: {} };
    Object.keys(FIELDS).forEach(id => {
      const [group, field] = FIELDS[id];
      event[group][field] = value(id);
    });
    return event;
  }

  function saveEvent(e) {
    e.preventDefault();
    if (!isOwner()) return;
    app.hideMessage('event-message');
    const event = readForm();
    if (!event) return;
    return app.whileSaving('btn-save-event', async () => {
      try {
        const saved = await app.saveSettingsPart('event', settings => { settings.event = event; });
        showWarnings(saved);
        app.showMessage('event-message', 'event_saved', null, 'success');
      } catch (err) {
        console.error('Could not save the event details:', err);
        const key = ['owner_only', 'not_signed_in'].includes(err.code) ? `auth_error_${err.code}` : app.errorKey(err, 'store_error_');
        app.showMessage('event-message', key);
        if (err.problems) app.showChecks('event-checks', err.problems, []);
      }
    });
  }

  // ===========================================================================
  // EVENTS
  // ===========================================================================
  app.onReady(() => {
    document.getElementById('form-event').addEventListener('submit', saveEvent);
    ['event-contact-email', 'event-contact-phone'].forEach(id => document.getElementById(id).addEventListener('input', showContactWarning));
    render();
  });
  app.onSection('event', render);
  app.onSettings(render);
  app.onLanguage(() => { if (app.user && app.settings) showWarnings(app.settings); });

  // Tools for the tests
  window.adminEventDetails = { readForm: readForm, render: render };
})();
