/* 
   Hmong Association, Inc (Arkansas) Merchandise/Vendors Layout
   Core Javascript Logic - Interactive Booking & PayPal Sandbox Integration
   Human-Readable, Well-Commented, and Easy to Maintain
*/

// --- SITE & EVENT SETTINGS ---
// Event data (booth types, prices, booths, venue, contact) comes from SETTINGS,
// loaded through the store (store.js) when the page starts. Until then it is a
// copy of event-settings.default.js. Nothing in this file should contain
// prices, booth numbers or venue details. Bookings are also read and saved
// only through the store.

// TODO(milestone-2): replace this URL passcode with a real admin login.
const ADMIN_PASSCODE = "hai-bookkeeper-2026"; // Query param value: ?view=hai-bookkeeper-2026

let SETTINGS = deepCopy(window.HAI_DEFAULT_SETTINGS);

// Make an independent copy of plain data (so edits never change the template)
function deepCopy(obj) {
  return JSON.parse(JSON.stringify(obj));
}

// --- APPLICATION STATE ---
let selectedBooth = null;       // Currently selected booth object
let selectedPaymentMode = 'deposit'; // 'deposit' or 'full'
let localReservations = {};     // Map of booked booths (booth id -> booking)
let checkoutInProgress = null;  // Snapshot of the booking being paid for (see startCheckoutPayment)
let balanceInProgress = false;  // True while a balance payment is processing
let currentZoom = 1.0;          // Floor plan zoom level (1.0 = 100%)

let currentLang = 'en';         // Active language: 'en' or 'hm'
let activeLookupTab = 'txid';   // Active lookup modal tab: 'txid' or 'details'
// Payment method name(s) for a transaction id, e.g. "Card (demo)" or
// "PayPal + Stripe" for an older record paid in two steps. lang defaults to
// the active language; exports pass 'en'.
function getPaymentMethodFromTxId(txId, lang) {
  const table = TRANSLATIONS[lang || currentLang] || TRANSLATIONS.en;
  return payments.methodKeys(txId).map(key => table[key] || TRANSLATIONS.en[key] || key).join(' + ');
}

const TRANSLATIONS = {
  en: {
    brand_title: "Hmong Association, Inc",
    brand_subtitle: "Arkansas Merchandise/Vendors Layout & Reservations",
    scale_note: "(Note: Dimensions and layout are not to scale)",
    btn_admin_dashboard: "🔑 Admin Dashboard",
    btn_admin_dashboard_demo: "🔑 Admin Dashboard (demo)",
    demo_banner_short: "Practice site: nothing here is real.",
    demo_banner: "This is a practice (demo) website. Bookings and payments here are pretend: no real money is charged and no booth is really reserved.",
    confirm_reset_demo: "Reset the demo? Bookings you made here are removed and the sample bookings come back.",
    btn_reset_cache: "Reset Map",
    
    // Legend (booth type names and prices come from the event settings)
    legend_org_use: "Org use",
    booth_aria: "Booth {booth}, {type}, {price}, {status}",
    booth_aria_available: "available",
    booth_aria_taken: "not available",
    title_legend_reserved: "Booths already reserved by the organizer or other vendors",
    zoom_in: "Zoom in",
    zoom_out: "Zoom out",
    zoom_reset: "Reset zoom",
    aria_map: "Interactive booth map",
    title_admin: "Open the bookkeeping logbook",
    title_reset: "Reset the demo bookings",
    title_venue_map: "Venue map",
    legend_reserved: "Reserved/Sold",
    legend_selected: "Selected",
    price_deposit_full: "{deposit} deposit / {full} full",
    tip_booth: "Booth #",
    
    // Sidebar/Checkout
    sidebar_title: "Reserve Spot",
    sidebar_subtitle: "Select an available booth on the layout to begin",
    checkout_empty_hint: "Click on any light-colored booth (white, peach, green, blue) on the floor map to configure your registration.",
    label_selected_booth: "Selected Booth",
    label_category: "Category",
    label_dimensions: "Dimensions",
    label_payment_amount: "Select Payment Amount",
    payment_option_deposit: "Pay Deposit",
    payment_option_full: "Full Registration",
    payment_fixed_title: "Registration Fee",
    payment_fixed_full: "Full Registration Fee",
    
    // Form Labels & Placeholders
    label_contact_name: "Contact Full Name *",
    placeholder_name: "John Doe",
    label_email: "Email Address *",
    placeholder_email: "johndoe@example.com",
    label_phone: "Phone Number *",
    placeholder_phone: "(555) 000-0000",
    label_business: "Business / Vendor Name *",
    placeholder_business: "ABC Merchandise Co.",
    label_payment_method: "Payment Method",

    // Payments (payments.js)
    pay_demo_note: "Demo payment: no real money is charged and the booth is not really reserved.",
    pay_demo_paypal_amount: "Pay {amount} – PayPal (demo)",
    pay_demo_card_amount: "Pay {amount} – Card (demo)",
    label_payment_method_demo: "Payment Method (demo)",
    lookup_label_payment_method_demo: "Select Payment Method (demo)",
    receipt_title_demo: "Demo booking saved (not real)",
    receipt_subtitle_demo: "This is a practice booking. No real money was charged and the booth is not really reserved.",
    lookup_success_title_demo: "Demo balance payment saved (not real)",
    pay_demo_paypal: "PayPal (demo)",
    pay_demo_card: "Card (demo)",
    pay_processing: "Processing...",
    payment_sdk_failed: "PayPal could not be loaded. Please check your internet connection and try again.",
    method_paypal: "PayPal",
    method_stripe: "Stripe",
    method_paypal_demo: "PayPal (demo)",
    method_card_demo: "Card (demo)",
    link_lookup_prefix: "Already reserved?",
    link_lookup_action: "Look Up / Pay Balance",
    
    // Location
    location_directions_title: "Event Location & Venue Directions",
    location_directions_subtitle: "View the venue location on Google Maps / Satellite view",
    location_address: "Address:",
    location_venue: "Venue:",
    location_dates: "Date:",
    location_contact: "Questions? Contact:",
    btn_directions: "🚗 Get Directions",
    btn_open_gmaps: "🌐 Open in Google Maps",
    
    // Receipt Modal
    receipt_title: "Payment Successful!",
    receipt_subtitle: "Your booth reservation has been confirmed",
    receipt_sec_registrant: "Registrant Info",
    receipt_label_vendor: "Vendor Name",
    receipt_label_contact: "Contact Person",
    receipt_label_email: "Email",
    receipt_label_phone: "Phone",
    receipt_sec_booth: "Booth Details",
    receipt_label_booth: "Reserved Booth",
    receipt_label_category: "Category",
    receipt_label_dimensions: "Dimensions",
    receipt_sec_transaction: "Transaction Details",
    receipt_label_pay_mode: "Payment Mode",
    receipt_label_payment_method: "Payment Method",
    receipt_label_txid: "Transaction ID",
    receipt_label_date: "Date & Time",
    receipt_label_amount_paid: "Amount Paid",
    btn_print_receipt: "🖨 Print / Save PDF",
    btn_close: "Close",
    
    // Bookkeeping/Admin Logbook
    admin_title: "Bookkeeping Reservation Logbook",
    admin_subtitle: "View, print, and export all active booth reservations logged in Supabase",
    admin_label_total: "Total Reservations",
    admin_label_revenue: "Total Revenue Collected",
    admin_label_db: "Database Status",
    admin_db_connected: "Connected",
    admin_db_demo: "Demo (this browser only)",
    admin_placeholder_search: "Search by Business, Contact Name, Booth ID, or Transaction ID...",
    admin_th_booth: "Booth #",
    admin_th_business: "Business / Vendor",
    admin_th_contact: "Contact Name",
    admin_th_email: "Email Address",
    admin_th_phone: "Phone Number",
    admin_th_price: "Price Paid",
    admin_th_mode: "Payment Mode",
    admin_th_paymethod: "Payment Method",
    admin_th_date: "Date & Time",
    admin_th_txid: "Transaction ID",
    admin_empty: "No bookings matching your search query were found.",
    btn_admin_export: "📥 Export to Excel (CSV)",
    btn_admin_print: "🖨 Print Logbook",
    btn_admin_close: "Close",
    
    // Lookup Modal
    lookup_title: "Look Up Reservation",
    lookup_subtitle: "Search by transaction ID or contact details with registered email to pay remaining balance",
    lookup_tab_txid: "Search by Transaction ID",
    lookup_tab_details: "Search by Contact Info",
    lookup_label_email: "Registered Email Address *",
    lookup_label_txid: "Original Transaction ID *",
    lookup_placeholder_txid: "DEMO-XXXXXXXX or PAYID-XXXXXX",
    btn_lookup_search: "Search Reservation",
    lookup_searching: "Searching database...",
    lookup_error: "❌ No reservation matching those details was found. Please check your spelling and try again.",
    lookup_sec_title: "Reservation Details",
    lookup_res_business: "Business / Vendor",
    lookup_res_contact: "Contact Person",
    lookup_res_booth: "Reserved Booth",
    lookup_res_category: "Booth Category",
    lookup_res_paid: "Amount Paid Already",
    lookup_res_status: "Status",
    lookup_status_deposit: "Deposit Paid",
    lookup_status_paid: "Fully Paid",
    lookup_balance_due_label: "Balance Due:",
    lookup_balance_note: "You previously paid the deposit. The remaining registration balance must be paid to secure your reserved booth.",
    lookup_label_payment_method: "Select Payment Method",
    lookup_success_title: "Payment Successful!",
    lookup_success_msg: "Your remaining balance has been paid in full and your reservation has been updated to **Fully Paid**. Thank you!",
    btn_lookup_close: "Close",
    
    // Map labels
    
    landmark_central_tent: "Central Tent (50' x 100')",
    landmark_building: "Building (50' x 120')",
    landmark_office: "Office",
    landmark_storage: "Storage",
    landmark_pavilion: "Pavilion",
    landmark_dumpster: "Dumpster",
    landmark_fence: "FENCE",
    landmark_main_gate: "From Main Gate",
    landmark_sports_field_arrow: "To the Sports Field",
    compass_north: "NORTH",
    compass_east: "EAST",
    compass_south: "SOUTH",
    compass_west: "WEST",
    compass_sport_fields: "(sport fields)",
    
    // Alert & Dynamic status texts
    alert_correct_fields: "Please correct the following fields before proceeding:",
    alert_paypal_error: "PayPal could not complete the payment. Please try again.",
    error_email_format: "Email Address (must be a valid email format, e.g. name@example.com)",
    lookup_db_error: "❌ The reservation database could not be reached. Please try again in a few minutes.",
    lookup_processing_balance: "Processing balance payment...",
    alert_booth_taken: "Sorry, booth #{booth} was just reserved by someone else, so your booking was not saved. Please choose another booth.",
    alert_booking_failed: "Sorry, your reservation could not be saved. Please try again."
},
  hm: {
    brand_title: "Koom Txoos Hmoob, Inc",
    brand_subtitle: "Arkansas Kev Sau Npe & Ceev Cov Chaw Muag Khoom",
    scale_note: "(Faj seeb: Cov chaw ntsuas tsis yog raws nraim li qhov tseeb)",
    btn_admin_dashboard: "🔑 Tswj Xyuas Chaw",
    btn_admin_dashboard_demo: "🔑 Tswj Xyuas Chaw (demo)",
    // TODO(hmong): best-effort translation of demo_banner_short and demo_banner, please have a Hmong speaker check them
    demo_banner_short: "Lub vev xaib sim xwb: tsis muaj dab tsi yog tiag.",
    demo_banner: "Qhov no yog lub vev xaib sim (demo) xwb. Kev ceev chaw thiab kev them nyiaj ntawm no tsis yog tiag: tsis muaj nyiaj tiag raug them thiab tsis muaj booth twg raug ceev tiag.",
    confirm_reset_demo: "Reset the demo? Bookings you made here are removed and the sample bookings come back.", // TODO(hmong): needs translation
    btn_reset_cache: "Rov Pib Map Tshiab",
    
    // Legend (booth type names and prices come from the event settings)
    legend_org_use: "Koom Txoos siv",
    booth_aria: "Booth {booth}, {type}, {price}, {status}",
    booth_aria_available: "tseem khoob",
    booth_aria_taken: "tsis khoob lawm",
    title_legend_reserved: "Cov booth uas Koom Txoos lossis lwm tus neeg muag khoom twb ceev lawm",
    zoom_in: "Ua kom loj",
    zoom_out: "Ua kom me",
    zoom_reset: "Rov qab li qub",
    aria_map: "Daim duab chaw muag khoom",
    title_admin: "Qhib daim ntawv tswj xyuas",
    title_reset: "Rov pib dua cov kev ceev chaw demo",
    title_venue_map: "Daim duab qhov chaw",
    legend_reserved: "Ceev Lawm / Muag Lawm",
    legend_selected: "Xaiv Tseg",
    price_deposit_full: "{deposit} ceev / {full} tag nrho",
    tip_booth: "Booth #",
    
    // Sidebar/Checkout
    sidebar_title: "Ceev Ib Qho Chaw",
    sidebar_subtitle: "Xaiv ib lub chaw dawb hauv daim duab mus pib",
    checkout_empty_hint: "Nyem rau ntawm lub chaw dawb (xim dawb, xim duav, xim ntsuab, xim xiav) hauv daim duab mus sau npe ceev chaw.",
    label_selected_booth: "Lub Chaw Xaiv Tseg",
    label_category: "Hom Chaw",
    label_dimensions: "Qhov Loj (Ntsuas)",
    label_payment_amount: "Xaiv Tus Nqi Them Nyiaj",
    payment_option_deposit: "Them Nyiaj Ceev (Deposit)",
    payment_option_full: "Them Tag Nrho (Full)",
    payment_fixed_title: "Tus Nqi Sau Npe",
    payment_fixed_full: "Tus Nqi Them Tag Nrho",
    
    // Form Labels & Placeholders
    label_contact_name: "Hais Npe Tag Nrho *",
    placeholder_name: "John Doe (Npe)",
    label_email: "Chaw Nyob Email *",
    placeholder_email: "johndoe@example.com (Email)",
    label_phone: "Tus Xov Tooj *",
    placeholder_phone: "(555) 000-0000 (Xov tooj)",
    label_business: "Lub Npe Lag Luam / Tus Muag Khoom *",
    placeholder_business: "Lag luam / Lub koom haum",
    label_payment_method: "Thev Naus Them Nyiaj",

    // Payments (payments.js)
    pay_demo_note: "Kev them nyiaj sim (demo) xwb: tsis muaj nyiaj tiag raug them thiab lub booth tsis raug ceev tiag.",
    pay_demo_paypal_amount: "Them {amount} – PayPal (demo)",
    pay_demo_card_amount: "Them {amount} – Npav (demo)",
    label_payment_method_demo: "Thev Naus Them Nyiaj (demo)",
    lookup_label_payment_method_demo: "Xaiv Cov Kev Them Nyiaj (demo)",
    receipt_title_demo: "Kev ceev chaw sim (demo) tau khaws tseg (tsis yog tiag)",
    receipt_subtitle_demo: "Qhov no yog kev ceev chaw sim xwb. Tsis muaj nyiaj tiag raug them thiab lub booth tsis raug ceev tiag.",
    lookup_success_title_demo: "Kev them nqe tshuav sim (demo) tau khaws tseg (tsis yog tiag)",
    pay_demo_paypal: "PayPal (demo)",
    pay_demo_card: "Npav (demo)",
    pay_processing: "Tab tom ua...",
    payment_sdk_failed: "PayPal could not be loaded. Please check your internet connection and try again.", // TODO(hmong): needs translation
    method_paypal: "PayPal",
    method_stripe: "Stripe",
    method_paypal_demo: "PayPal (demo)",
    method_card_demo: "Npav (demo)",
    link_lookup_prefix: "Puas tau ceev lawm?",
    link_lookup_action: "Nrhiav Chaw / Them Nqe Tshuav",
    
    // Location
    location_directions_title: "Chaw Nyob Ntawm Koom Txoos & Kev Mus",
    location_directions_subtitle: "Saib qhov chaw ntawm Google Maps / Duab Satellite",
    location_address: "Chaw Nyob:",
    location_venue: "Qhov Chaw:",
    location_dates: "Hnub:",
    location_contact: "Muaj Lus Nug? Tiv Tauj:",
    btn_directions: "🚗 Nrhiav Kev Mus",
    btn_open_gmaps: "🌐 Qhib rau Google Maps",
    
    // Receipt Modal
    receipt_title: "Them Nyiaj Tau Lawm!",
    receipt_subtitle: "Koj lub chaw ceev tau tso cai thiab paub tseeb lawm",
    receipt_sec_registrant: "Tus Neeg Sau Npe",
    receipt_label_vendor: "Vendor/Lag Luam",
    receipt_label_contact: "Tus Neeg Hais",
    receipt_label_email: "Email",
    receipt_label_phone: "Xov Tooj",
    receipt_sec_booth: "Booth Paub Ntsiab",
    receipt_label_booth: "Chaw Ceev Tau",
    receipt_label_category: "Hom Chaw",
    receipt_label_dimensions: "Ntsuas Kev Loj",
    receipt_sec_transaction: "Txoj Kev Them Nyiaj",
    receipt_label_pay_mode: "Thev Naus Them",
    receipt_label_payment_method: "Kev Them Nyiaj",
    receipt_label_txid: "Tus ID Them Nyiaj",
    receipt_label_date: "Hnub & Sij Hawm",
    receipt_label_amount_paid: "Tus Nyiaj Them Lawm",
    btn_print_receipt: "🖨 Luam Ntawv / Khaws PDF",
    btn_close: "Kaw",
    
    // Bookkeeping/Admin Logbook
    admin_title: "Daim Ntawv Tswj Xyuas Cov Chaw Ceev",
    admin_subtitle: "Saib, luam ntawv, thiab rub tawm cov chaw ceev hauv Supabase",
    admin_label_total: "Tag Nrho Chaw Ceev",
    admin_label_revenue: "Tag Nrho Nyiaj Sau Tau",
    admin_label_db: "Chaw Khaws Nyiaj Txuas",
    admin_db_connected: "Txuas Lawm",
    admin_db_demo: "Demo (tsuas yog hauv lub browser no xwb)",
    admin_placeholder_search: "Nrhiav raws li Lub Npe, Tus Hais, Tus Booth, lossis Tus ID...",
    admin_th_booth: "Booth #",
    admin_th_business: "Lag Luam / Tus Muag",
    admin_th_contact: "Neeg Hais",
    admin_th_email: "Email",
    admin_th_phone: "Xov Tooj",
    admin_th_price: "Nqi Them",
    admin_th_mode: "Thev Naus Them",
    admin_th_paymethod: "Thev Naus Them Nyiaj",
    admin_th_date: "Hnub & Sij Hawm",
    admin_th_txid: "Tus ID Them Nyiaj",
    admin_empty: "Tsis pom kev ceev chaw twg raws li koj nrhiav.",
    btn_admin_export: "📥 Rub tawm Excel (CSV)",
    btn_admin_print: "🖨 Luam Ntawv Tswj Xyuas",
    btn_admin_close: "Kaw",
    
    // Lookup Modal
    lookup_title: "Nrhiav Kev Ceev Chaw",
    lookup_subtitle: "Nrhiav raws li tus ID them nyiaj lossis neeg cov ntaub ntawv nrog email sau npe txhawm rau them nqe tshuav",
    lookup_tab_txid: "Nrhiav raws li Tus ID Them Nyiaj",
    lookup_tab_details: "Nrhiav raws li Kev Hais Npe",
    lookup_label_email: "Email Sau Npe *",
    lookup_label_txid: "Tus ID Them Nyiaj Ua Ntej *",
    lookup_placeholder_txid: "DEMO-XXXXXXXX lossis PAYID-XXXXXX",
    btn_lookup_search: "Nrhiav Qhov Ceev Chaw",
    lookup_searching: "Tab tom nrhiav hauv database...",
    lookup_error: "❌ Tsis pom muaj chaw ceev raws li cov ntsiab lus saum toj no. Thov xyuas kom zoo thiab sim dua.",
    lookup_sec_title: "Ntsiab Lus Ceev Chaw",
    lookup_res_business: "Lag Luam / Tus Muag",
    lookup_res_contact: "Tus Neeg Hais",
    lookup_res_booth: "Chaw Ceev Tau",
    lookup_res_category: "Hom Chaw",
    lookup_res_paid: "Tus Nyiaj Them Lawm",
    lookup_res_status: "Qhov Txheej Txheem",
    lookup_status_deposit: "Them Ceev Lawm",
    lookup_status_paid: "Them Tag Nrho Lawm",
    lookup_balance_due_label: "Nqe Tshuav:",
    lookup_balance_note: "Koj tau them qhov ceev (deposit) ua ntej lawm. Koj yuav tsum them tus nqi tshuav kom tiav thiaj ceev tau koj lub booth.",
    lookup_label_payment_method: "Xaiv Cov Kev Them Nyiaj",
    lookup_success_title: "Them Nyiaj Tau Lawm!",
    lookup_success_msg: "Koj cov nyiaj tshuav tau them tiav lawm thiab koj qhov chaw ceev tau hloov mus rau **Them Tag Nrho Lawm**. Ua tsaug ntau!",
    btn_lookup_close: "Kaw",
    
    // Map labels
    
    landmark_central_tent: "Tsev Pheeb Suab Nruab Nrab (50' x 100')",
    landmark_building: "Lub Tsev Loj (50' x 120')",
    landmark_office: "Chaw Ua Haujlwm",
    landmark_storage: "Chaw Khaws Khoom",
    landmark_pavilion: "Tsev Pavilion",
    landmark_dumpster: "Thawv Khib Nyiab",
    landmark_fence: "LAJ KAB",
    landmark_main_gate: "Ntawm Qhov Rooj Loj",
    landmark_sports_field_arrow: "Mus rau Chaw Ncaws Pob",
    compass_north: "QAUM TEB",
    compass_east: "HNUB TUAJ",
    compass_south: "QAB TEB",
    compass_west: "HNUB POOB",
    compass_sport_fields: "(chaw ncaws pob)",
    
    // Alert & Dynamic status texts
    alert_correct_fields: "Thov kho cov chaw hauv qab no ua ntej yuav mus ntxiv:",
    alert_paypal_error: "PayPal them tsis tau. Thov sim dua.",
    error_email_format: "Chaw Nyob Email (yuav tsum yog hom email tseeb, piv txwv name@example.com)",
    lookup_db_error: "❌ Txuas tsis tau rau lub database. Thov sim dua tom qab.",
    lookup_processing_balance: "Tab tom them nqe tshuav...",
    alert_booth_taken: "Thov txim, booth #{booth} nyuam qhuav muaj lwm tus ceev lawm, koj qhov kev ceev chaw tsis tau khaws tseg. Thov xaiv lwm lub booth.",
    alert_booking_failed: "Thov txim, koj qhov kev ceev chaw khaws tsis tau. Thov sim dua."
}
};

// --- TRANSLATION HELPERS ---
// Look up a fixed interface text in the active language
function t(key) {
  return (TRANSLATIONS[currentLang] && TRANSLATIONS[currentLang][key]) || key;
}

// Pick the active language from a settings text like { en: "...", hm: "..." }
function localized(text) {
  if (!text) return '';
  if (typeof text === 'string') return text;
  return text[currentLang] || text.en || '';
}

// Switch the whole page to English ('en') or Hmong ('hm')
function setLanguage(lang) {
  currentLang = lang;
  try {
    localStorage.setItem('hai_language_pref', lang);
  } catch (err) {
    // Private browsing can block storage; the page still works without it.
  }

  const btnToggle = document.getElementById('btn-language-toggle');
  if (btnToggle) {
    btnToggle.textContent = lang === 'en' ? '🌐 English' : '🌐 Hmoob';
  }

  // "hmn" is the official language code for Hmong
  document.documentElement.lang = lang === 'hm' ? 'hmn' : 'en';

  const elementsToTranslate = document.querySelectorAll('[data-i18n]');
  elementsToTranslate.forEach(el => {
    const key = el.getAttribute('data-i18n');
    const translation = TRANSLATIONS[lang][key];
    if (translation) {
      // Some texts include an amount, e.g. "Pay {amount} – PayPal (demo)"
      const amount = el.getAttribute('data-i18n-amount');
      el.textContent = amount ? translation.replace('{amount}', amount) : translation;
    }
  });

  const elementsWithPlaceholders = document.querySelectorAll('[data-i18n-placeholder]');
  elementsWithPlaceholders.forEach(el => {
    const key = el.getAttribute('data-i18n-placeholder');
    const translation = TRANSLATIONS[lang][key];
    if (translation) {
      el.placeholder = translation;
    }
  });

  // Tooltips (title) and screen-reader labels (aria-label)
  document.querySelectorAll('[data-i18n-title]').forEach(el => {
    const translation = TRANSLATIONS[lang][el.getAttribute('data-i18n-title')];
    if (translation) el.title = translation;
  });
  document.querySelectorAll('[data-i18n-aria-label]').forEach(el => {
    const translation = TRANSLATIONS[lang][el.getAttribute('data-i18n-aria-label')];
    if (translation) el.setAttribute('aria-label', translation);
  });

  // Payment method names shown on the receipt
  document.querySelectorAll('[data-txid-method]').forEach(el => {
    el.textContent = getPaymentMethodFromTxId(el.getAttribute('data-txid-method'), lang);
  });

  // Booth type names shown in receipts and lookups (marked with data-type-key)
  document.querySelectorAll('[data-type-key]').forEach(el => {
    el.textContent = boothTypeName(el.getAttribute('data-type-key'));
  });

  if (selectedBooth) {
    updateCheckoutPanel();
  }

  renderLegend();
  renderEventInfo();
  renderMap();

  const adminModal = document.getElementById('modal-admin-logbook');
  if (adminModal && adminModal.classList.contains('active')) {
    const adminSearch = document.getElementById('admin-search-input');
    renderAdminTable(adminSearch ? adminSearch.value : '');
  }
}

function switchLookupTab(tab) {
  activeLookupTab = tab;
  
  const btnTabTxid = document.getElementById('btn-tab-txid');
  const btnTabDetails = document.getElementById('btn-tab-details');
  const groupLookupTxid = document.getElementById('group-lookup-txid');
  const groupLookupDetails = document.getElementById('group-lookup-details');
  const inputLookupTxid = document.getElementById('input-lookup-txid');
  const inputLookupName = document.getElementById('input-lookup-name');
  const inputLookupPhone = document.getElementById('input-lookup-phone');
  
  if (tab === 'txid') {
    if (btnTabTxid) btnTabTxid.classList.add('active');
    if (btnTabDetails) btnTabDetails.classList.remove('active');
    if (groupLookupTxid) groupLookupTxid.style.display = 'block';
    if (groupLookupDetails) groupLookupDetails.style.display = 'none';
    
    if (inputLookupTxid) inputLookupTxid.required = true;
    if (inputLookupName) inputLookupName.required = false;
    if (inputLookupPhone) inputLookupPhone.required = false;
  } else {
    if (btnTabTxid) btnTabTxid.classList.remove('active');
    if (btnTabDetails) btnTabDetails.classList.add('active');
    if (groupLookupTxid) groupLookupTxid.style.display = 'none';
    if (groupLookupDetails) groupLookupDetails.style.display = 'flex';
    
    if (inputLookupTxid) inputLookupTxid.required = false;
    if (inputLookupName) inputLookupName.required = true;
    if (inputLookupPhone) inputLookupPhone.required = true;
  }
}

// --- STARTING LANGUAGE ---
// Turn a language name from the address bar into 'en' or 'hm' (or null).
// Accepts "hm", "hmn" (official code for Hmong), "hmong" and "en"/"english".
function normalizeLanguage(value) {
  const lang = (value || '').toLowerCase();
  if (lang === 'hm' || lang === 'hmn' || lang === 'hmong') return 'hm';
  if (lang === 'en' || lang === 'english') return 'en';
  return null;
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

// If the address has ?lang=..., keep it in step with the toggle so that
// reloading or sharing the page keeps the chosen language.
function updateLanguageInAddress(lang) {
  const params = new URLSearchParams(window.location.search);
  if (!params.has('lang') || !window.history || !window.history.replaceState) return;
  params.set('lang', lang);
  const newUrl = `${window.location.pathname}?${params.toString()}${window.location.hash}`;
  window.history.replaceState(null, '', newUrl);
}

// --- SETTINGS HELPERS ---
// Small lookups so the rest of the code never needs to know booth data by heart.

// Booth type settings for a type key such as "Food" (or null if unknown)
function getBoothType(typeKey) {
  return (SETTINGS.boothTypes && SETTINGS.boothTypes[typeKey]) || null;
}

// Booth settings for a booth id such as "12" (or null if unknown)
function findBooth(boothId) {
  return SETTINGS.booths.find(b => b.id === boothId) || null;
}

// Number shown for a booth (e.g. both halves "1-L" and "1-R" show "1")
function boothLabel(boothId) {
  const booth = findBooth(boothId);
  return (booth && booth.label) || boothId;
}

// True if the organizer has already taken this booth
function isPrereserved(boothId) {
  return (SETTINGS.prereservedIds || []).includes(boothId);
}

// Full booth type name in the active language
function boothTypeName(typeKey) {
  const type = getBoothType(typeKey);
  return type ? localized(type.name) : (typeKey || '');
}

// CSS colour variable for a booth type, e.g. "color-food" -> var(--color-booth-food)
function boothTypeFill(type) {
  const colorName = (type.colorClass || 'color-general').replace(/^color-/, '');
  return `var(--color-booth-${colorName})`;
}

// Work out the booth type key of a saved booking: first from its booth id,
// then by matching the saved category name against the type names.
function typeKeyForBooking(boothId, categoryName) {
  const booth = findBooth(boothId);
  if (booth && getBoothType(booth.type)) return booth.type;
  const wanted = (categoryName || '').trim().toLowerCase();
  if (!wanted) return null;
  for (const key of Object.keys(SETTINGS.boothTypes)) {
    const names = SETTINGS.boothTypes[key].name || {};
    if (Object.values(names).some(n => (n || '').toLowerCase() === wanted)) return key;
  }
  return null;
}

// Dollar amount as text, e.g. 1500 -> "$1,500"
function formatMoney(amount) {
  return '$' + (Number(amount) || 0).toLocaleString('en-US');
}

// Number from a saved amount text, e.g. "$1,500" or "$1500" -> 1500
function parseMoney(text) {
  return parseFloat(String(text ?? '').replace(/[^0-9.]/g, '')) || 0;
}

// Short price text for the legend: "$350", "$1,000 / $1,500" or "Org use"
function formatTypePrice(type) {
  if (!type.reservable) return t('legend_org_use');
  if (type.depositPrice === type.fullPrice) return formatMoney(type.fullPrice);
  return `${formatMoney(type.depositPrice)} / ${formatMoney(type.fullPrice)}`;
}

// Longer price text for tooltips: "$1,000 deposit / $1,500 full"
function formatTypePriceLong(type) {
  if (!type.reservable) return t('legend_org_use');
  if (type.depositPrice === type.fullPrice) return formatMoney(type.fullPrice);
  return t('price_deposit_full')
    .replace('{deposit}', formatMoney(type.depositPrice))
    .replace('{full}', formatMoney(type.fullPrice));
}

// --- PRICE LEGEND ---
// Builds one legend entry per booth type that is used on the map, from the
// settings. The "Reserved/Sold" and "Selected" status entries stay in index.html.
function renderLegend() {
  const container = document.getElementById('legend-items');
  if (!container) return;

  container.querySelectorAll('[data-legend-type]').forEach(el => el.remove());
  const statusItem = document.getElementById('legend-status-reserved');
  const typesOnMap = new Set(SETTINGS.booths.map(b => b.type));

  Object.keys(SETTINGS.boothTypes).forEach(key => {
    if (!typesOnMap.has(key)) return;
    const type = SETTINGS.boothTypes[key];

    const item = document.createElement('div');
    item.className = 'legend-item';
    item.setAttribute('data-legend-type', key);
    item.title = `${localized(type.name)} (${type.size}): ${formatTypePriceLong(type)}`;

    const swatch = document.createElement('div');
    swatch.className = `legend-color ${type.colorClass || ''}`;
    item.appendChild(swatch);

    const label = document.createElement('span');
    label.textContent = `${localized(type.shortName || type.name)} (${formatTypePrice(type)})`;
    item.appendChild(label);

    container.insertBefore(item, statusItem || null);
  });
}

// --- EVENT DETAILS & VENUE ---
// Fills the location section (address, map, directions, and the optional
// event name, dates, venue name and contact) from the settings.
// Empty settings are hidden.
function renderEventInfo() {
  const event = SETTINGS.event || {};
  const venue = event.venue || {};
  const address = (venue.address || '').trim();
  const encodedAddress = encodeURIComponent(address).replace(/%20/g, '+');

  // Address, map and direction links
  const addressRow = document.getElementById('venue-address-row');
  const addressEl = document.getElementById('venue-address');
  const mapFrame = document.getElementById('venue-map');
  const btnDirections = document.getElementById('btn-directions');
  const btnOpenMaps = document.getElementById('btn-open-gmaps');
  const mapWrapper = document.getElementById('venue-map-wrapper');
  const linksRow = document.getElementById('venue-links');

  if (addressEl) addressEl.textContent = address;
  if (addressRow) addressRow.style.display = address ? 'flex' : 'none';
  if (mapWrapper) mapWrapper.style.display = address ? 'block' : 'none';
  if (linksRow) linksRow.style.display = address ? 'flex' : 'none';

  if (address) {
    const embedUrl = `https://maps.google.com/maps?q=${encodedAddress}&t=k&z=17&output=embed`;
    // Only reload the map frame when the address actually changes
    if (mapFrame && mapFrame.getAttribute('src') !== embedUrl) {
      mapFrame.setAttribute('src', embedUrl);
    }
    if (btnDirections) {
      btnDirections.href = `https://www.google.com/maps/dir/?api=1&destination=${encodedAddress}`;
    }
    if (btnOpenMaps) {
      const customUrl = (venue.mapUrl || '').trim();
      btnOpenMaps.href = /^https:\/\//i.test(customUrl) ? customUrl : `https://maps.google.com/maps?q=${encodedAddress}`;
    }
  }

  // Optional details: each row shows only when its setting is filled in
  setOptionalRow('event-name-row', 'event-name', localized(event.name));
  setOptionalRow('venue-name-row', 'venue-name', venue.name || '');
  setOptionalRow('event-dates-row', 'event-dates', formatEventDates(event.dates));

  const contact = event.contact || {};
  const contactValue = document.getElementById('event-contact');
  if (contactValue) {
    contactValue.innerHTML = '';
    const parts = [];
    if (contact.name) parts.push(document.createTextNode(contact.name));
    if (contact.email) parts.push(makeLink(`mailto:${contact.email}`, contact.email));
    if (contact.phone) parts.push(makeLink(`tel:${contact.phone.replace(/[^0-9+]/g, '')}`, contact.phone));
    parts.forEach((part, i) => {
      if (i > 0) contactValue.appendChild(document.createTextNode(' · '));
      contactValue.appendChild(part);
    });
    const contactRow = document.getElementById('event-contact-row');
    if (contactRow) contactRow.style.display = parts.length ? 'flex' : 'none';
  }

  const infoBlock = document.getElementById('event-info');
  if (infoBlock) {
    const anyShown = Array.from(infoBlock.children).some(row => row.style.display !== 'none');
    infoBlock.style.display = anyShown ? 'flex' : 'none';
  }
}

// Show a row with a value, or hide the row when the value is empty
function setOptionalRow(rowId, valueId, value) {
  const row = document.getElementById(rowId);
  const valueEl = document.getElementById(valueId);
  if (valueEl) valueEl.textContent = value || '';
  if (row) row.style.display = value ? 'flex' : 'none';
}

// Build a link element safely (text is never treated as HTML)
function makeLink(href, text) {
  const link = document.createElement('a');
  link.href = href;
  link.textContent = text;
  return link;
}

// Turn { start: "2027-06-05", end: "2027-06-06" } into readable text
function formatEventDates(dates) {
  if (!dates || !dates.start) return '';
  const format = (iso) => {
    const parts = iso.split('-').map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) return iso;
    const date = new Date(parts[0], parts[1] - 1, parts[2]);
    return date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  };
  if (!dates.end || dates.end === dates.start) return format(dates.start);
  return `${format(dates.start)} – ${format(dates.end)}`;
}

// --- DOM ELEMENTS ---
const elements = {
  canvasContainer: document.getElementById('canvas-container'),
  canvasViewport: document.getElementById('canvas-viewport'),
  checkoutEmpty: document.getElementById('checkout-empty'),
  checkoutActive: document.getElementById('checkout-active'),
  dispBoothId: document.getElementById('disp-booth-id'),
  dispBoothCategory: document.getElementById('disp-booth-category'),
  dispBoothDimensions: document.getElementById('disp-booth-dimensions'),
  paymentOptionsBlock: document.getElementById('payment-options-block'),
  priceDeposit: document.getElementById('price-deposit'),
  priceFull: document.getElementById('price-full'),
  btnPayDeposit: document.getElementById('btn-pay-deposit'),
  btnPayFull: document.getElementById('btn-pay-full'),
  btnResetCache: document.getElementById('btn-reset-cache'),
  formBooking: document.getElementById('form-booking'),
  
  // Form Inputs
  inputName: document.getElementById('input-name'),
  inputEmail: document.getElementById('input-email'),
  inputPhone: document.getElementById('input-phone'),
  inputBusiness: document.getElementById('input-business'),
  
  // Tooltip
  tooltip: document.getElementById('map-tooltip'),
  tipTitle: document.getElementById('tip-title'),
  tipDesc: document.getElementById('tip-desc'),
  tipPrice: document.getElementById('tip-price'),

  // Modal / Receipt
  modalReceipt: document.getElementById('modal-receipt'),
  recBusiness: document.getElementById('rec-business'),
  recName: document.getElementById('rec-name'),
  recEmail: document.getElementById('rec-email'),
  recPhone: document.getElementById('rec-phone'),
  recBoothId: document.getElementById('rec-booth-id'),
  recBoothCategory: document.getElementById('rec-booth-category'),
  recBoothDimensions: document.getElementById('rec-booth-dimensions'),
  recPayMode: document.getElementById('rec-pay-mode'),
  recPaymentMethod: document.getElementById('rec-payment-method'),
  recTransactionId: document.getElementById('rec-transaction-id'),
  recDate: document.getElementById('rec-date'),
  recTotalPaid: document.getElementById('rec-total-paid'),
  btnPrintReceipt: document.getElementById('btn-print-receipt'),
  btnCloseReceipt: document.getElementById('btn-close-receipt')
};

// --- INITIALIZATION ---
// startApp() loads the settings and bookings through the store (store.js),
// then draws the page. Tests wait for window.appReady before checking things.
document.addEventListener('DOMContentLoaded', () => {
  window.appReady = startApp();
  window.loadReservationsPromise = window.appReady; // older name, kept for tests
});

async function startApp() {
  try {
    SETTINGS = await store.getSettings();
  } catch (err) {
    console.error("Could not load the event settings; using the built-in template.", err);
    SETTINGS = deepCopy(window.HAI_DEFAULT_SETTINGS);
  }

  setupEventListeners();

  // Pick the starting language: ?lang= in the address, then the visitor's
  // remembered choice, then English.
  setLanguage(detectStartLanguage());

  showModeFeatures();

  await loadReservations();

  // Silent background refresh interval (every 15 seconds)
  setInterval(() => {
    loadReservations().catch(err => console.error("Silent refresh failed:", err));
  }, 15000);
}

// --- DEMO / LIVE MODE FEATURES ---
// Demo mode: show the DEMO banner (cannot be closed), always show the admin
// button (labelled as demo) and the "Reset Map" button.
// Live mode: no banner, no reset button, and the admin button only appears
// with the URL passcode.
function showModeFeatures() {
  const isDemo = store.mode === 'demo';
  const btnAdmin = document.getElementById('btn-admin-dashboard');
  const btnReset = document.getElementById('btn-reset-cache');
  const banner = document.getElementById('demo-banner');

  if (banner) {
    banner.hidden = !isDemo;
    // The banner always shows both languages, whatever language is selected
    document.getElementById('demo-banner-en').textContent = TRANSLATIONS.en.demo_banner_short;
    document.getElementById('demo-banner-hm').textContent = TRANSLATIONS.hm.demo_banner_short;
    document.getElementById('demo-banner-long-en').textContent = TRANSLATIONS.en.demo_banner;
    document.getElementById('demo-banner-long-hm').textContent = TRANSLATIONS.hm.demo_banner;
  }
  if (btnReset) btnReset.style.display = isDemo ? '' : 'none';

  if (isDemo) {
    if (btnAdmin) {
      setTranslatedText(btnAdmin, 'btn_admin_dashboard_demo');
      btnAdmin.style.display = 'block';
    }
    setTranslatedText(document.getElementById('admin-stat-db'), 'admin_db_demo');

    // Receipts, success messages and payment labels say clearly that this is a demo
    const demoKeys = {
      receipt_title: 'receipt_title_demo',
      receipt_subtitle: 'receipt_subtitle_demo',
      lookup_success_title: 'lookup_success_title_demo',
      label_payment_method: 'label_payment_method_demo',
      lookup_label_payment_method: 'lookup_label_payment_method_demo'
    };
    Object.keys(demoKeys).forEach(key => {
      document.querySelectorAll(`[data-i18n="${key}"]`).forEach(el => setTranslatedText(el, demoKeys[key]));
    });
    return;
  }

  // TODO(milestone-2): replace the URL passcode with a real admin login
  // (Supabase Auth) on a separate admin page, and remove ADMIN_PASSCODE.
  const urlParams = new URLSearchParams(window.location.search);
  if (urlParams.get('view') === ADMIN_PASSCODE && btnAdmin) {
    btnAdmin.style.display = 'block';
  }
}

// --- BOOKINGS ---
// Load all bookings from the store and redraw the map
async function loadReservations() {
  let bookings = [];
  try {
    bookings = await store.listBookings();
  } catch (err) {
    console.error("Could not load bookings:", err);
    return;
  }

  const byBooth = {};
  bookings.forEach(b => { byBooth[b.boothId] = b; });
  localReservations = byBooth;

  // If currently selected booth was booked by someone else in the background,
  // deselect it (but never in the middle of paying for it)
  if (selectedBooth && localReservations[selectedBooth.id] && !checkoutInProgress) {
    selectedBooth = null;
    updateCheckoutPanel();
  }

  // If admin panel modal is active, update the dashboard table too
  const adminModal = document.getElementById('modal-admin-logbook');
  if (adminModal && adminModal.classList.contains('active')) {
    const adminSearch = document.getElementById('admin-search-input');
    renderAdminTable(adminSearch ? adminSearch.value : '');
  }

  renderMap();
}

// Reset button: forget bookings kept in this browser (demo bookings, or the
// live-mode offline copy) and reload them
elements.btnResetCache.addEventListener('click', async () => {
  if (confirm(t('confirm_reset_demo'))) {
    await store.resetLocalBookings();
    selectedBooth = null;
    updateCheckoutPanel();
    await loadReservations();
  }
});

// --- RENDER LAYOUT ENGINE ---
function renderMap() {
  const svgNS = "http://www.w3.org/2000/svg";
  
  // Create the main SVG element
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("viewBox", `0 0 ${SETTINGS.map.width} ${SETTINGS.map.height}`);
  svg.classList.add("layout-svg");
  
  // SVG width and height will occupy 100% of the canvas wrapper
  svg.style.width = "100%";
  svg.style.height = "100%";

  // Define patterns (e.g. hatched pattern overlay for Reserved/Sold booths)
  const defs = document.createElementNS(svgNS, "defs");
  const pattern = document.createElementNS(svgNS, "pattern");
  pattern.setAttribute("id", "hatched-pattern");
  pattern.setAttribute("width", "10");
  pattern.setAttribute("patternTransform", "rotate(45)");
  pattern.setAttribute("height", "10");
  pattern.setAttribute("patternUnits", "userSpaceOnUse");
  
  const patternLine = document.createElementNS(svgNS, "line");
  patternLine.setAttribute("x1", "0");
  patternLine.setAttribute("y1", "0");
  patternLine.setAttribute("x2", "0");
  patternLine.setAttribute("y2", "10");
  patternLine.setAttribute("stroke", "rgba(71, 85, 105, 0.45)"); // Distinct dark slate diagonal lines
  patternLine.setAttribute("stroke-width", "2.5");
  
  pattern.appendChild(patternLine);
  defs.appendChild(pattern);
  svg.appendChild(defs);

  // Draw Landmarks (Walkways, Buildings, Tents, Gates)
  drawLandmarks(svg, svgNS);

  // Draw Booths
  SETTINGS.booths.forEach(booth => {
    const boothType = getBoothType(booth.type);
    if (!boothType) {
      console.warn(`Booth ${booth.id} has an unknown booth type "${booth.type}" in the settings; it is not drawn.`);
      return;
    }
    const isBooked = localReservations[booth.id] ? true : false;
    const isReserved = isPrereserved(booth.id);
    const isOrgUseOnly = !boothType.reservable;
    const fill = boothTypeFill(boothType);
    
    // Group element for each booth
    const g = document.createElementNS(svgNS, "g");
    
    // Rectangle
    const rect = document.createElementNS(svgNS, "rect");
    rect.setAttribute("x", booth.x);
    rect.setAttribute("y", booth.y);
    rect.setAttribute("width", booth.w);
    rect.setAttribute("height", booth.h);
    rect.setAttribute("rx", "3");
    rect.classList.add("svg-booth");
    rect.setAttribute("data-booth-id", booth.id);

    // Styling assignments based on status
    if (isBooked || isReserved) {
      // Keep original category color but disable it and apply diagonal striped overlay on top
      rect.style.fill = fill;
      rect.style.stroke = "#64748b";
      rect.classList.add("disabled");
      g.appendChild(rect);
      
      // overlay hatched pattern
      const hatchOverlay = document.createElementNS(svgNS, "rect");
      hatchOverlay.setAttribute("x", booth.x);
      hatchOverlay.setAttribute("y", booth.y);
      hatchOverlay.setAttribute("width", booth.w);
      hatchOverlay.setAttribute("height", booth.h);
      hatchOverlay.setAttribute("rx", "3");
      hatchOverlay.style.fill = "url(#hatched-pattern)";
      hatchOverlay.style.pointerEvents = "none";
      g.appendChild(hatchOverlay);
      rect.setAttribute("role", "img");
      rect.setAttribute("aria-label", boothAriaLabel(booth, boothType, 'booth_aria_taken'));
    } else if (isOrgUseOnly) {
      // Organizer-only booth types (e.g. Info) are shown but cannot be clicked
      rect.setAttribute("role", "img");
      rect.setAttribute("aria-label", boothAriaLabel(booth, boothType, 'booth_aria_taken'));
      rect.style.fill = fill;
      rect.style.fillOpacity = "0.75";
      rect.style.stroke = "#7c3aed";
      rect.classList.add("disabled");
      g.appendChild(rect);
    } else {
      // Available / interactive
      rect.style.fill = fill;
      rect.style.stroke = boothType.colorClass === 'color-general' ? "#64748b" : "rgba(0, 0, 0, 0.35)";
      
      if (selectedBooth && selectedBooth.id === booth.id) {
        rect.style.stroke = "#d97706"; // Amber border for selection
        rect.style.strokeWidth = "3px";
        rect.style.filter = "drop-shadow(0 0 6px rgba(250, 204, 21, 0.4))";
      }

      // Keyboard and screen readers: each free booth is a button
      rect.setAttribute("tabindex", "0");
      rect.setAttribute("role", "button");
      rect.setAttribute("aria-label", boothAriaLabel(booth, boothType, 'booth_aria_available'));
      if (selectedBooth && selectedBooth.id === booth.id) rect.setAttribute("aria-pressed", "true");
      rect.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleBoothSelect(booth);
          focusBooth(booth.id); // the map was redrawn; keep the keyboard focus
        }
      });

      // Click event
      rect.addEventListener('click', () => handleBoothSelect(booth));
      
      // Hover events (Tooltip)
      rect.addEventListener('mouseenter', (e) => showTooltip(e, booth));
      rect.addEventListener('mousemove', (e) => moveTooltip(e));
      rect.addEventListener('mouseleave', () => hideTooltip());

      g.appendChild(rect);
    }

    // Number text overlay
    const text = document.createElementNS(svgNS, "text");
    text.setAttribute("x", booth.x + booth.w / 2);
    text.setAttribute("y", booth.y + booth.h / 2 + 4);
    text.setAttribute("text-anchor", "middle");
    text.classList.add("svg-text");
    
    // Booth number (a booth may show a different label than its id)
    text.textContent = booth.label || booth.id;

    // Style text color depending on status
    if (isBooked || isReserved) {
      text.style.fill = "#475569"; // slate-gray text for reserved
      text.style.textDecoration = "line-through";
    } else {
      text.style.fill = "#0f172a"; // High contrast text
    }

    g.appendChild(text);
    svg.appendChild(g);
  });

  // Clear container and inject SVG
  elements.canvasContainer.innerHTML = '';
  elements.canvasContainer.appendChild(svg);
  applyZoom();
}

// Screen-reader text for a booth, e.g. "Booth 39, General Merchandise, $350, available"
function boothAriaLabel(booth, boothType, statusKey) {
  return t('booth_aria')
    .replace('{booth}', boothLabel(booth.id))
    .replace('{type}', localized(boothType.name))
    .replace('{price}', formatTypePrice(boothType))
    .replace('{status}', t(statusKey));
}

// Put the keyboard focus back on a booth after the map is redrawn
function focusBooth(boothId) {
  const rect = elements.canvasContainer.querySelector(`[data-booth-id="${CSS.escape(boothId)}"]`);
  if (rect && rect.focus) rect.focus();
}

// Draw static landmarks for visual placement mapping
function drawLandmarks(svg, svgNS) {
  // Helpers to draw rects with text labels
  function drawBox(x, y, w, h, text, isDotted = false, labelRotation = 0) {
    const rect = document.createElementNS(svgNS, "rect");
    rect.setAttribute("x", x);
    rect.setAttribute("y", y);
    rect.setAttribute("width", w);
    rect.setAttribute("height", h);
    rect.setAttribute("rx", "6");
    rect.classList.add("svg-landmark");
    if (isDotted) {
      rect.style.strokeDasharray = "5,5";
      rect.style.fill = "rgba(255,255,255,0.01)";
    }
    svg.appendChild(rect);

    const textEl = document.createElementNS(svgNS, "text");
    textEl.setAttribute("x", x + w / 2);
    textEl.setAttribute("y", y + h / 2 + 5);
    textEl.setAttribute("text-anchor", "middle");
    textEl.classList.add("svg-landmark-text");
    textEl.textContent = text;
    if (labelRotation !== 0) {
      textEl.setAttribute("transform", `rotate(${labelRotation}, ${x + w / 2}, ${y + h / 2})`);
    }
    svg.appendChild(textEl);
  }

  // Helper to draw orange dumpsters from the PNG sheet
  function drawDumpster(x, y, w, h) {
    const rect = document.createElementNS(svgNS, "rect");
    rect.setAttribute("x", x);
    rect.setAttribute("y", y);
    rect.setAttribute("width", w);
    rect.setAttribute("height", h);
    rect.setAttribute("rx", "4");
    rect.style.fill = "#ea580c"; // Vibrant Orange
    rect.style.stroke = "#9a3412";
    rect.style.strokeWidth = "2px";
    svg.appendChild(rect);

    const textEl = document.createElementNS(svgNS, "text");
    textEl.setAttribute("x", x + w / 2);
    textEl.setAttribute("y", y + h / 2 + 4);
    textEl.setAttribute("text-anchor", "middle");
    textEl.style.fill = "#ffffff";
    textEl.style.fontSize = "10px";
    textEl.style.fontWeight = "800";
    textEl.style.fontFamily = "var(--font-sans)";
    textEl.textContent = t('landmark_dumpster');
    svg.appendChild(textEl);
  }

  // Draw Central Tent
  drawBox(546, 280, 70, 140, t('landmark_central_tent'));

  // Draw Building
  drawBox(225, 720, 70, 160, t('landmark_building'));

  // Draw Office & Storage
  drawBox(370, 780, 70, 50, t('landmark_office'));
  drawBox(370, 840, 70, 50, t('landmark_storage'));

  // Draw Pavilion
  drawBox(470, 890, 100, 50, t('landmark_pavilion'));

  // Draw Dumpsters (Orange boxes)
  drawDumpster(780, 40, 65, 45);
  drawDumpster(780, 640, 65, 45);

  // Draw Fence (Right boundary line)
  const fence = document.createElementNS(svgNS, "line");
  fence.setAttribute("x1", "880");
  fence.setAttribute("y1", "20");
  fence.setAttribute("x2", "880");
  fence.setAttribute("y2", "1000");
  fence.setAttribute("stroke", "var(--text-muted)");
  fence.setAttribute("stroke-width", "3");
  fence.setAttribute("stroke-dasharray", "4,4");
  svg.appendChild(fence);

  const fenceText = document.createElementNS(svgNS, "text");
  fenceText.setAttribute("x", "895");
  fenceText.setAttribute("y", "460");
  fenceText.classList.add("svg-landmark-text");
  fenceText.style.fontSize = "14px";
  fenceText.textContent = t('landmark_fence');
  fenceText.setAttribute("transform", "rotate(90, 895, 460)");
  svg.appendChild(fenceText);

  // Draw Gate/Direction arrows (Vibrant blue matching PNG)
  function drawArrow(x, y, text, isLeft = false) {
    const arrowG = document.createElementNS(svgNS, "g");
    
    // Text label
    const textEl = document.createElementNS(svgNS, "text");
    textEl.setAttribute("x", x);
    textEl.setAttribute("y", y - 10);
    textEl.setAttribute("text-anchor", "middle");
    textEl.classList.add("svg-landmark-text");
    textEl.style.fill = "#2563eb"; // Vibrant Blue
    textEl.textContent = text;
    arrowG.appendChild(textEl);
    
    // Arrow line
    const line = document.createElementNS(svgNS, "line");
    line.setAttribute("x1", x - 50);
    line.setAttribute("y1", y + 10);
    line.setAttribute("x2", x + 50);
    line.setAttribute("y2", y + 10);
    line.setAttribute("stroke", "#2563eb");
    line.setAttribute("stroke-width", "3");
    arrowG.appendChild(line);
    
    // Arrow tip
    const poly = document.createElementNS(svgNS, "polygon");
    if (isLeft) {
      poly.setAttribute("points", `${x-55},${y+10} ${x-40},${y+3} ${x-40},${y+17}`);
    } else {
      poly.setAttribute("points", `${x+55},${y+10} ${x+40},${y+3} ${x+40},${y+17}`);
    }
    poly.setAttribute("fill", "#2563eb");
    arrowG.appendChild(poly);
    
    svg.appendChild(arrowG);
  }

  drawArrow(130, 240, t('landmark_main_gate'), false);
  drawArrow(130, 580, t('landmark_sports_field_arrow'), true);

  // Directional Compass labels (Orange matching PNG)
  function drawCompass(x, y, label) {
    const tEl = document.createElementNS(svgNS, "text");
    tEl.setAttribute("x", x);
    tEl.setAttribute("y", y);
    tEl.setAttribute("text-anchor", "middle");
    tEl.classList.add("svg-landmark-text");
    tEl.style.fontSize = "24px";
    tEl.style.fontWeight = "900";
    tEl.style.fill = "#ea580c"; // Solid Orange compass headings
    tEl.textContent = label;
    svg.appendChild(tEl);
  }
  
  drawCompass(430, 25, t('compass_north'));
  drawCompass(930, 320, t('compass_east')); // Right of fence
  drawCompass(640, 990, t('compass_south'));
  drawCompass(80, 380, t('compass_west')); // Moved WEST further left next to the entrance gate space

  // Add (sport fields) underneath WEST compass heading
  const westSub = document.createElementNS(svgNS, "text");
  westSub.setAttribute("x", "80");
  westSub.setAttribute("y", "405");
  westSub.setAttribute("text-anchor", "middle");
  westSub.classList.add("svg-landmark-text");
  westSub.style.fontSize = "12px";
  westSub.style.fontWeight = "700";
  westSub.style.fill = "#ea580c";
  westSub.textContent = t('compass_sport_fields');
  svg.appendChild(westSub);
}

// --- TOOLTIP INTERACTION ---
function showTooltip(e, booth) {
  const boothType = getBoothType(booth.type);

  elements.tipTitle.textContent = `${t('tip_booth')}${boothLabel(booth.id)}`;
  elements.tipDesc.textContent = `${boothTypeName(booth.type)} (${boothType.size})`;
  elements.tipPrice.textContent = formatTypePriceLong(boothType);

  elements.tooltip.style.opacity = "1";
  moveTooltip(e);
}

function moveTooltip(e) {
  const rect = elements.canvasContainer.getBoundingClientRect();
  const tooltipWidth = elements.tooltip.offsetWidth;
  const tooltipHeight = elements.tooltip.offsetHeight;
  
  // Align tooltip coordinates relative to viewport canvas
  let x = e.clientX - rect.left + 15;
  let y = e.clientY - rect.top - tooltipHeight - 15;
  
  // Boundary collisions check
  if (x + tooltipWidth > rect.width) {
    x = e.clientX - rect.left - tooltipWidth - 15;
  }
  if (y < 0) {
    y = e.clientY - rect.top + 15;
  }
  
  elements.tooltip.style.left = `${x}px`;
  elements.tooltip.style.top = `${y}px`;
}

function hideTooltip() {
  elements.tooltip.style.opacity = "0";
}

// --- SELECTION CONTROL ---
function handleBoothSelect(booth) {
  // While a payment is processing, the booth being paid for must not change
  if (checkoutInProgress) return;
  hideCheckoutMessage();
  selectedBooth = booth;
  // Reset payment option to deposit
  selectedPaymentMode = 'deposit';
  
  updateCheckoutPanel();
  renderMap(); // Redraw map to draw selection border
  scrollCheckoutIntoView();
}

// On phones and tablets the checkout panel is below the map, so after a booth
// is chosen, bring the form into view.
function scrollCheckoutIntoView() {
  if (!window.matchMedia || !window.matchMedia('(max-width: 1024px)').matches) return;
  const panel = document.querySelector('.sidebar-checkout');
  if (!panel || !panel.scrollIntoView) return;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  panel.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
}

function updateCheckoutPanel() {
  if (!selectedBooth) {
    elements.checkoutEmpty.style.display = "flex";
    elements.checkoutActive.style.display = "none";
    return;
  }

  // Show checkout panel
  elements.checkoutEmpty.style.display = "none";
  elements.checkoutActive.style.display = "flex";

  const catMeta = getBoothType(selectedBooth.type);
  const dispId = boothLabel(selectedBooth.id);
  elements.dispBoothId.textContent = `#${dispId}`;

  elements.dispBoothCategory.textContent = boothTypeName(selectedBooth.type);
  elements.dispBoothCategory.className = `badge ${catMeta.colorClass || ''}`;
  elements.dispBoothDimensions.textContent = catMeta.size;

  // Render prices in selector
  elements.priceDeposit.textContent = formatMoney(catMeta.depositPrice);
  elements.priceFull.textContent = formatMoney(catMeta.fullPrice);

  // If Deposit is equal to Full registration (e.g. General, Fruits)
  // we hide the dual selection options block and show a fixed amount info card
  const fixedPriceBlock = document.getElementById("fixed-price-block");
  if (catMeta.depositPrice === catMeta.fullPrice) {
    elements.paymentOptionsBlock.style.display = "none";
    if (fixedPriceBlock) {
      fixedPriceBlock.style.display = "flex";
      document.getElementById("disp-fixed-price").textContent = formatMoney(catMeta.fullPrice);
    }
    selectedPaymentMode = 'full'; // enforce full payment type
  } else {
    elements.paymentOptionsBlock.style.display = "flex";
    if (fixedPriceBlock) {
      fixedPriceBlock.style.display = "none";
    }
    // restore selected class
    updatePaymentOptionsUI();
  }

  // Load active price
  const currentPrice = selectedPaymentMode === 'deposit' ? catMeta.depositPrice : catMeta.fullPrice;
  const description = `Registration for Booth #${dispId} (${catMeta.name.en})`;

  // Draw the payment buttons (demo buttons, or PayPal in live mode).
  // Not while a payment is processing: redrawing would allow a second payment.
  if (!checkoutInProgress) renderCheckoutPayment(currentPrice, description);
}

function updatePaymentOptionsUI() {
  if (selectedPaymentMode === 'deposit') {
    elements.btnPayDeposit.classList.add('selected');
    elements.btnPayFull.classList.remove('selected');
  } else {
    elements.btnPayDeposit.classList.remove('selected');
    elements.btnPayFull.classList.add('selected');
  }
}

// --- EVENT HANDLERS ---
function setupEventListeners() {
  // The booking form is never sent anywhere directly (payment buttons save it),
  // so pressing Enter must not reload the page.
  elements.formBooking.addEventListener('submit', (e) => e.preventDefault());

  // Escape closes the pop-up window that is open (same as its Close button)
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const closeButtons = {
      'modal-receipt': 'btn-close-receipt',
      'modal-admin-logbook': 'btn-admin-close',
      'modal-lookup': 'btn-lookup-close'
    };
    Object.keys(closeButtons).forEach(modalId => {
      const modal = document.getElementById(modalId);
      if (modal && modal.classList.contains('active')) {
        document.getElementById(closeButtons[modalId]).click();
      }
    });
  });

  // Language Switcher Toggle Click Event
  const btnLang = document.getElementById('btn-language-toggle');
  if (btnLang) {
    btnLang.addEventListener('click', () => {
      const nextLang = currentLang === 'en' ? 'hm' : 'en';
      setLanguage(nextLang);
      updateLanguageInAddress(nextLang);
    });
  }

  // Payment Type button toggling
  elements.btnPayDeposit.addEventListener('click', () => {
    if (checkoutInProgress) return;
    if (selectedPaymentMode !== 'deposit') {
      selectedPaymentMode = 'deposit';
      updatePaymentOptionsUI();
      updateCheckoutPanel();
    }
  });

  elements.btnPayFull.addEventListener('click', () => {
    if (checkoutInProgress) return;
    if (selectedPaymentMode !== 'full') {
      selectedPaymentMode = 'full';
      updatePaymentOptionsUI();
      updateCheckoutPanel();
    }
  });

  // Receipt printing
  elements.btnPrintReceipt.addEventListener('click', () => {
    window.print();
  });

  // Close Receipt Modal
  elements.btnCloseReceipt.addEventListener('click', () => {
    elements.modalReceipt.classList.remove('active');
    
    // Clear selection
    selectedBooth = null;
    updateCheckoutPanel();
    renderMap();
  });

  // Zoom Control Button Handlers
  document.getElementById('btn-zoom-in').addEventListener('click', () => {
    currentZoom = Math.min(currentZoom + 0.15, 2.5); // Max zoom 250%
    applyZoom();
  });

  document.getElementById('btn-zoom-out').addEventListener('click', () => {
    currentZoom = Math.max(currentZoom - 0.15, 0.5); // Min zoom 50%
    applyZoom();
  });

  document.getElementById('btn-zoom-reset').addEventListener('click', () => {
    currentZoom = 1.0; // Reset to 100%
    applyZoom();
  });

  // Mobile Pinch-To-Zoom Touch Gesture Listeners
  let touchStartDist = 0;
  let touchStartZoom = 1.0;

  elements.canvasContainer.addEventListener('touchstart', (e) => {
    if (e.touches.length === 2) {
      // Prevent default page pinch zooming to handle map zoom manually
      e.preventDefault();
      touchStartDist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      touchStartZoom = currentZoom;
    }
  }, { passive: false });

  elements.canvasContainer.addEventListener('touchmove', (e) => {
    if (e.touches.length === 2 && touchStartDist > 0) {
      e.preventDefault();
      const currentDist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      const scaleFactor = currentDist / touchStartDist;
      
      // Calculate and clamp pinch zoom between 50% and 250%
      currentZoom = Math.min(Math.max(touchStartZoom * scaleFactor, 0.5), 2.5);
      applyZoom();
    }
  }, { passive: false });

  elements.canvasContainer.addEventListener('touchend', (e) => {
    if (e.touches.length < 2) {
      touchStartDist = 0;
    }
  });

  // Desktop Drag-To-Scroll / Click-and-Drag Panning on Map Viewport
  if (elements.canvasViewport) {
    let isDown = false;
    let startX;
    let startY;
    let scrollLeft;
    let scrollTop;

    elements.canvasViewport.addEventListener('mousedown', (e) => {
      // Avoid dragging when clicking on interactive map elements like booths
      const isBooth = e.target.closest('.svg-booth');
      if (isBooth) return;

      isDown = true;
      elements.canvasViewport.classList.add('active-dragging');
      startX = e.pageX - elements.canvasViewport.offsetLeft;
      startY = e.pageY - elements.canvasViewport.offsetTop;
      scrollLeft = elements.canvasViewport.scrollLeft;
      scrollTop = elements.canvasViewport.scrollTop;
    });

    elements.canvasViewport.addEventListener('mouseleave', () => {
      isDown = false;
      elements.canvasViewport.classList.remove('active-dragging');
    });

    elements.canvasViewport.addEventListener('mouseup', () => {
      isDown = false;
      elements.canvasViewport.classList.remove('active-dragging');
    });

    elements.canvasViewport.addEventListener('mousemove', (e) => {
      if (!isDown) return;
      e.preventDefault();
      const x = e.pageX - elements.canvasViewport.offsetLeft;
      const y = e.pageY - elements.canvasViewport.offsetTop;
      const walkX = (x - startX) * 1.5; // Drag speed multiplier
      const walkY = (y - startY) * 1.5;
      elements.canvasViewport.scrollLeft = scrollLeft - walkX;
      elements.canvasViewport.scrollTop = scrollTop - walkY;
    });
  }

  // --- ADMIN LOGBOOK EVENTS ---
  const btnAdminOpen = document.getElementById('btn-admin-dashboard');
  const btnAdminClose = document.getElementById('btn-admin-close');
  const btnAdminCloseX = document.getElementById('btn-admin-close-x');
  const modalAdmin = document.getElementById('modal-admin-logbook');
  const adminSearch = document.getElementById('admin-search-input');
  const btnAdminExport = document.getElementById('btn-admin-export');
  const btnAdminPrint = document.getElementById('btn-admin-print');

  if (btnAdminOpen) {
    btnAdminOpen.addEventListener('click', () => {
      // Re-load reservations to get fresh database changes from Supabase
      loadReservations();
      renderAdminTable();
      if (modalAdmin) modalAdmin.classList.add('active');
    });
  }

  const closeAdmin = () => {
    if (modalAdmin) modalAdmin.classList.remove('active');
    if (adminSearch) adminSearch.value = '';
  };

  if (btnAdminClose) btnAdminClose.addEventListener('click', closeAdmin);
  if (btnAdminCloseX) btnAdminCloseX.addEventListener('click', closeAdmin);

  if (adminSearch) {
    adminSearch.addEventListener('input', (e) => {
      renderAdminTable(e.target.value);
    });
  }

  if (btnAdminExport) {
    btnAdminExport.addEventListener('click', () => {
      exportCSV();
    });
  }

  if (btnAdminPrint) {
    btnAdminPrint.addEventListener('click', () => {
      window.print();
    });
  }

  // --- RESERVATION LOOKUP EVENTS ---
  const linkLookup = document.getElementById('link-lookup-booking');
  const modalLookup = document.getElementById('modal-lookup');
  const btnLookupClose = document.getElementById('btn-lookup-close');
  const btnLookupCloseX = document.getElementById('btn-lookup-close-x');
  const formLookup = document.getElementById('form-lookup');
  const inputLookupEmail = document.getElementById('input-lookup-email');
  const inputLookupTxid = document.getElementById('input-lookup-txid');
  const btnTabTxid = document.getElementById('btn-tab-txid');
  const btnTabDetails = document.getElementById('btn-tab-details');

  if (btnTabTxid) {
    btnTabTxid.addEventListener('click', () => {
      switchLookupTab('txid');
    });
  }

  if (btnTabDetails) {
    btnTabDetails.addEventListener('click', () => {
      switchLookupTab('details');
    });
  }

  if (linkLookup) {
    linkLookup.addEventListener('click', (e) => {
      e.preventDefault();
      // Reset lookup search fields and results states
      if (inputLookupEmail) inputLookupEmail.value = '';
      if (inputLookupTxid) inputLookupTxid.value = '';
      const inputLookupName = document.getElementById('input-lookup-name');
      const inputLookupPhone = document.getElementById('input-lookup-phone');
      if (inputLookupName) inputLookupName.value = '';
      if (inputLookupPhone) inputLookupPhone.value = '';
      
      switchLookupTab('txid');
      
      document.getElementById('lookup-loading').style.display = 'none';
      document.getElementById('lookup-error').style.display = 'none';
      document.getElementById('lookup-results').style.display = 'none';
      document.getElementById('lookup-success').style.display = 'none';
      document.getElementById('form-lookup').style.display = 'flex';
      
      if (modalLookup) modalLookup.classList.add('active');
    });
  }

  const closeLookup = () => {
    if (modalLookup) modalLookup.classList.remove('active');
  };

  if (btnLookupClose) btnLookupClose.addEventListener('click', closeLookup);
  if (btnLookupCloseX) btnLookupCloseX.addEventListener('click', closeLookup);

  if (formLookup) {
    formLookup.addEventListener('submit', (e) => {
      e.preventDefault();
      const email = inputLookupEmail.value.trim();
      if (activeLookupTab === 'txid') {
        const txid = inputLookupTxid.value.trim();
        performLookup(email, txid);
      } else {
        const name = document.getElementById('input-lookup-name').value.trim();
        const phone = document.getElementById('input-lookup-phone').value.trim();
        performLookup(email, null, name, phone);
      }
    });
  }
}

// Apply the current zoom level to the SVG layout
function applyZoom() {
  const svgElement = elements.canvasContainer.querySelector('svg');
  if (svgElement) {
    const zoomWidth = SETTINGS.map.width * currentZoom;
    const zoomHeight = SETTINGS.map.height * currentZoom;
    
    elements.canvasContainer.style.width = `${zoomWidth}px`;
    elements.canvasContainer.style.height = `${zoomHeight}px`;
    
    svgElement.style.width = "100%";
    svgElement.style.height = "100%";
    document.getElementById('zoom-level-text').textContent = `${Math.round(currentZoom * 100)}%`;
  }
}

// Form fields validation
function validateForm() {
  const nameVal = elements.inputName.value.trim();
  const emailVal = elements.inputEmail.value.trim();
  const phoneVal = elements.inputPhone.value.trim();
  const businessVal = elements.inputBusiness.value.trim();
  
  const errors = [];
  
  if (nameVal === "") {
    errors.push(t('label_contact_name').replace(' *', ''));
  }
  
  if (emailVal === "") {
    errors.push(t('label_email').replace(' *', ''));
  } else if (!elements.inputEmail.checkValidity()) {
    errors.push(t('error_email_format'));
  }
  
  if (phoneVal === "") {
    errors.push(t('label_phone').replace(' *', ''));
  }
  
  if (businessVal === "") {
    errors.push(t('label_business').replace(' *', ''));
  }
  
  if (errors.length > 0) {
    return { valid: false, errors: errors };
  }
  return { valid: true };
}

// --- PAYMENT BUTTONS ---
// Ask payments.js to draw the checkout payment buttons. The form is checked
// before any payment starts; a successful payment saves the booking.
function renderCheckoutPayment(price, description) {
  payments.renderPaymentOptions(document.getElementById('payment-container'), {
    amount: price,
    amountText: formatMoney(price),
    description: description,
    translate: t,
    validate: () => {
      const validation = validateForm();
      if (!validation.valid) {
        alert(t('alert_correct_fields') + "\n\n- " + validation.errors.join("\n- "));
      }
      return validation.valid;
    },
    onStart: startCheckoutPayment,
    onPaid: (transactionId, checkout) => completeBooking(transactionId, checkout),
    onCancel: () => endCheckoutPayment()
  });
}

// Called when a payment begins: remember exactly what is being bought (booth,
// payment mode, amount, contact details) and lock the booth selection, so
// clicking another booth or the background refresh cannot change it.
// Returns false (and shows a message) if the booth is no longer free.
function startCheckoutPayment() {
  if (!selectedBooth) return false;
  if (localReservations[selectedBooth.id] || isPrereserved(selectedBooth.id)) {
    showBoothTakenMessage(selectedBooth.id);
    return false;
  }
  const type = getBoothType(selectedBooth.type);
  const payMode = selectedPaymentMode;
  checkoutInProgress = {
    booth: selectedBooth,
    type: type,
    payMode: payMode,
    amount: payMode === 'deposit' ? type.depositPrice : type.fullPrice,
    contact: {
      name: elements.inputName.value.trim(),
      email: elements.inputEmail.value.trim(),
      phone: elements.inputPhone.value.trim(),
      business: elements.inputBusiness.value.trim()
    }
  };
  document.body.classList.add('payment-processing');
  return checkoutInProgress;
}

// Unlock the booth selection after a payment finished or was abandoned
function endCheckoutPayment() {
  checkoutInProgress = null;
  document.body.classList.remove('payment-processing');
}

// --- CHECKOUT MESSAGES ---
// A message box at the top of the checkout panel (read out by screen readers)
function showCheckoutMessage(text) {
  const box = document.getElementById('checkout-message');
  if (!box) return;
  box.textContent = text;
  box.hidden = false;
}

function hideCheckoutMessage() {
  const box = document.getElementById('checkout-message');
  if (box) box.hidden = true;
}

// "Booth #X was just reserved by someone else" in the active language
function showBoothTakenMessage(boothId) {
  showCheckoutMessage(t('alert_booth_taken').replace('{booth}', boothLabel(boothId)));
}

// Draw the payment buttons for paying a remaining balance (lookup window)
function renderBalancePayment(booking, balanceDue) {
  payments.renderPaymentOptions(document.getElementById('balance-payment-container'), {
    amount: balanceDue,
    amountText: formatMoney(balanceDue),
    description: `Remaining Balance for Booth #${booking.boothId} (${booking.boothCategory})`,
    translate: t,
    idSuffix: '-balance',
    // The booking and amount are fixed when the buttons are drawn
    onStart: () => {
      balanceInProgress = true;
      return { booking: Object.assign({}, booking), balanceDue: balanceDue };
    },
    onPaid: (transactionId, paid) => completeBalancePayment(paid.booking, paid.balanceDue, transactionId),
    onCancel: () => { balanceInProgress = false; }
  });
}

// --- PAYMENT MODE LABELS ---
// Bookings store the payment mode as English text ("Deposit Payment Only" or
// "Full Registration Fee"). This returns the translation key to display it.
function payModeKey(payMode) {
  if (payMode === "Deposit Payment Only") return 'lookup_status_deposit';
  if (payMode === "Full Registration Fee") return 'lookup_status_paid';
  return null;
}

// Set an element's text from a translation key and remember the key, so
// setLanguage() re-translates it when the language changes.
function setTranslatedText(el, key) {
  if (!el) return;
  if (key) {
    el.setAttribute('data-i18n', key);
    el.textContent = t(key);
  } else {
    el.removeAttribute('data-i18n');
  }
}

// --- BOOKING COMPLETION & RECEIPT GENERATOR ---
// Saves the booking through the store, then shows the receipt.
// `checkout` is the snapshot taken when the payment started, so the booking
// is always for the booth and amount that were actually paid.
async function completeBooking(transactionId, checkout) {
  if (!checkout) {
    console.error("Payment finished without checkout details; nothing saved.", transactionId);
    showCheckoutMessage(t('alert_booking_failed'));
    endCheckoutPayment();
    return;
  }
  const booth = checkout.booth;
  const catMeta = checkout.type;
  const payModeLabel = checkout.payMode === 'deposit' ? "Deposit Payment Only" : "Full Registration Fee";

  // Create booking object
  const booking = {
    boothId: booth.id,
    boothCategory: catMeta.name.en, // saved in English so records stay consistent
    boothDimensions: catMeta.size,
    name: checkout.contact.name,
    email: checkout.contact.email,
    phone: checkout.contact.phone,
    business: checkout.contact.business,
    pricePaid: `$${checkout.amount}`,
    payMode: payModeLabel,
    transactionId: transactionId
  };

  // Save through the store (browser storage in demo mode, database in live mode)
  let saved;
  try {
    saved = await store.addBooking(booking);
  } catch (err) {
    console.error("Could not save the booking:", err);
    endCheckoutPayment();
    selectedBooth = null;
    updateCheckoutPanel();
    if (err.code === 'booth_taken') {
      showBoothTakenMessage(booth.id);
    } else {
      showCheckoutMessage(t('alert_booking_failed'));
    }
    await loadReservations();
    return;
  }
  endCheckoutPayment();
  localReservations[saved.boothId] = saved;
  renderMap();

  // Populate Receipt fields
  elements.recBusiness.textContent = booking.business;
  elements.recName.textContent = booking.name;
  elements.recEmail.textContent = booking.email;
  elements.recPhone.textContent = booking.phone;
  
  elements.recBoothId.textContent = `#${boothLabel(booth.id)}`;

  // Booth type and payment mode are re-translated when the language changes
  elements.recBoothCategory.setAttribute('data-type-key', booth.type);
  elements.recBoothCategory.textContent = boothTypeName(booth.type);
  elements.recBoothDimensions.textContent = booking.boothDimensions;
  setTranslatedText(elements.recPayMode, payModeKey(booking.payMode));
  elements.recPaymentMethod.setAttribute('data-txid-method', booking.transactionId);
  elements.recPaymentMethod.textContent = getPaymentMethodFromTxId(booking.transactionId);
  elements.recTransactionId.textContent = payments.displayTxId(booking.transactionId);
  elements.recDate.textContent = saved.date;
  elements.recTotalPaid.textContent = formatMoney(checkout.amount);

  // Clear form fields
  elements.formBooking.reset();
  
  // Show Modal receipt
  elements.modalReceipt.classList.add('active');
}

// --- ADMIN LOGBOOK RENDERER & BOOKKEEPING HELPERS (Option A) ---
// TODO/Reminder: Migrate this to Supabase Auth (Option B) for production and remove query param key!
function renderAdminTable(searchQuery = '') {
  const tbody = document.getElementById('admin-table-body');
  const emptyState = document.getElementById('admin-table-empty-state');
  const countEl = document.getElementById('admin-stat-count');
  const revenueEl = document.getElementById('admin-stat-revenue');
  
  if (!tbody) return;

  const query = searchQuery.toLowerCase().trim();
  const queryDigits = query.replace(/\D/g, '');
  
  // Filter active reservations matching search term
  const bookings = Object.values(localReservations).filter(b => {
    if (!query) return true;
    return (
      (b.boothId && b.boothId.toLowerCase().includes(query)) ||
      (b.business && b.business.toLowerCase().includes(query)) ||
      (b.name && b.name.toLowerCase().includes(query)) ||
      (b.email && b.email.toLowerCase().includes(query)) ||
      (b.phone && b.phone.toLowerCase().includes(query)) ||
      (queryDigits.length >= 3 && b.phone && b.phone.replace(/\D/g, '').includes(queryDigits)) ||
      (b.transactionId && b.transactionId.toLowerCase().includes(query))
    );
  });

  // Sort reservations by booth ID (numerical priority)
  bookings.sort((a, b) => {
    const aNum = parseInt(a.boothId.replace(/[^0-9]/g, '')) || 999;
    const bNum = parseInt(b.boothId.replace(/[^0-9]/g, '')) || 999;
    return aNum - bNum;
  });

  // Calculate statistics
  let totalRevenue = 0;
  bookings.forEach(b => {
    totalRevenue += parseMoney(b.pricePaid);
  });

  // Update Stats UI elements
  if (countEl) countEl.textContent = bookings.length;
  if (revenueEl) {
    revenueEl.textContent = formatMoney(totalRevenue);
  }

  // Populate Table Body Rows
  tbody.innerHTML = '';
  if (bookings.length === 0) {
    if (emptyState) emptyState.style.display = 'block';
  } else {
    if (emptyState) emptyState.style.display = 'none';
    bookings.forEach(b => {
      const tr = document.createElement('tr');
      const dispId = boothLabel(b.boothId);
      const modeKey = payModeKey(b.payMode);
      const payModeTranslated = modeKey ? t(modeKey) : (b.payMode || '');

      const payMethodVal = getPaymentMethodFromTxId(b.transactionId);
      const cleanTxId = payments.displayTxId(b.transactionId);

      tr.innerHTML = `
        <td style="font-weight: 700; color: var(--color-booth-selected);">#${escapeHtml(dispId)}</td>
        <td style="font-weight: 600; color: var(--text-primary);">${escapeHtml(b.business)}</td>
        <td>${escapeHtml(b.name)}</td>
        <td><a href="mailto:${escapeHtml(b.email)}" style="color: #1d4ed8; text-decoration: none;">${escapeHtml(b.email)}</a></td>
        <td><a href="tel:${escapeHtml(b.phone)}" style="color: var(--text-secondary); text-decoration: none;">${escapeHtml(b.phone)}</a></td>
        <td style="font-weight: 700; color: #047857;">${escapeHtml(formatMoney(parseMoney(b.pricePaid)))}</td>
        <td style="font-size: 0.8rem; color: var(--text-secondary);">${escapeHtml(payModeTranslated)}</td>
        <td style="font-size: 0.8rem; font-weight: 600; color: #1d4ed8;">${escapeHtml(payMethodVal)}</td>
        <td style="font-size: 0.8rem;">${escapeHtml(b.date)}</td>
        <td style="font-family: monospace; font-size: 0.75rem; color: var(--text-muted);">${escapeHtml(cleanTxId)}</td>
      `;
      tbody.appendChild(tr);
    });
  }
}

// One spreadsheet cell for the CSV file. Text starting with = + - @ (or a tab
// or line break) could run as a formula in Excel, so it gets a leading ' to
// make Excel treat it as plain text. Quotes are doubled and the cell quoted.
function csvCell(value) {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
  return `"${text.replace(/"/g, '""')}"`;
}

// Generate CSV string and trigger browser file download (Excel spreadsheet format)
function buildCSV() {
  const headers = ["Booth #", "Business / Vendor", "Contact Name", "Email", "Phone", "Price Paid", "Payment Mode", "Payment Method", "Date", "Transaction ID"];
  const csvRows = [headers.map(csvCell).join(",")];
  
  // Sort by booth ID numerically before exporting
  const sortedBookings = Object.values(localReservations).sort((a, b) => {
    const aNum = parseInt(a.boothId.replace(/[^0-9]/g, '')) || 999;
    const bNum = parseInt(b.boothId.replace(/[^0-9]/g, '')) || 999;
    return aNum - bNum;
  });

  sortedBookings.forEach(b => {
    const dispId = boothLabel(b.boothId);

    const payMethodVal = getPaymentMethodFromTxId(b.transactionId, 'en');
    const cleanTxId = payments.displayTxId(b.transactionId);

    const row = [dispId, b.business, b.name, b.email, b.phone, b.pricePaid, b.payMode, payMethodVal, b.date, cleanTxId];
    csvRows.push(row.map(csvCell).join(","));
  });

  return csvRows.join("\n");
}

function exportCSV() {
  const csvContent = buildCSV();
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", `hai_vendor_reservations_${new Date().toISOString().slice(0, 10)}.csv`);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

// --- RESERVATION LOOKUP & BALANCE PAYMENT FLOW ---
async function performLookup(email, transactionId, name, phone) {
  if (balanceInProgress) return; // wait for the running balance payment
  const loading = document.getElementById('lookup-loading');
  const errorAlert = document.getElementById('lookup-error');
  const resultsDiv = document.getElementById('lookup-results');
  const successAlert = document.getElementById('lookup-success');
  const form = document.getElementById('form-lookup');

  // Reset display states
  if (loading) loading.style.display = 'block';
  if (errorAlert) errorAlert.style.display = 'none';
  if (resultsDiv) resultsDiv.style.display = 'none';
  if (successAlert) successAlert.style.display = 'none';
  if (form) form.style.display = 'none';

  const showError = (message) => {
    if (loading) loading.style.display = 'none';
    if (errorAlert) {
      errorAlert.textContent = message;
      errorAlert.style.display = 'block';
    }
    if (form) form.style.display = 'flex';
  };

  let booking = null;
  try {
    const query = transactionId ? { email, transactionId } : { email, name, phone };
    booking = await store.findBooking(query);
  } catch (err) {
    console.error("Reservation lookup failed: ", err);
    showError(t('lookup_db_error'));
    return;
  }

  if (!booking) {
    showError(t('lookup_error'));
    return;
  }

  // Found active reservation entry
  if (loading) loading.style.display = 'none';
  if (resultsDiv) resultsDiv.style.display = 'flex';
  displayLookupResults(booking);
}

function displayLookupResults(booking) {
  const balanceSection = document.getElementById('lookup-balance-due-section');
  const statusBadge = document.getElementById('lookup-res-status');

  // Show the booking details
  document.getElementById('lookup-res-business').textContent = booking.business || '--';
  document.getElementById('lookup-res-name').textContent = booking.name || '--';
  
  document.getElementById('lookup-res-booth').textContent = `#${boothLabel(booking.boothId)}`;

  // Show the booth type in the active language (re-translated on language change)
  const resCategory = document.getElementById('lookup-res-category');
  const typeKey = typeKeyForBooking(booking.boothId, booking.boothCategory);
  if (typeKey) {
    resCategory.setAttribute('data-type-key', typeKey);
    resCategory.textContent = boothTypeName(typeKey);
  } else {
    resCategory.removeAttribute('data-type-key');
    resCategory.textContent = booking.boothCategory || '--';
  }
  document.getElementById('lookup-res-paid').textContent = booking.pricePaid ? formatMoney(parseMoney(booking.pricePaid)) : '--';

  // Check reservation payment status
  if (booking.payMode === "Full Registration Fee") {
    setTranslatedText(statusBadge, 'lookup_status_paid');
    statusBadge.style.background = "rgba(16, 185, 129, 0.15)";
    statusBadge.style.color = "#10b981";
    if (balanceSection) balanceSection.style.display = 'none';
  } else {
    // Balance due details lookup & calculation
    const catMeta = getBoothType(typeKeyForBooking(booking.boothId, booking.boothCategory));
    const fullPrice = catMeta ? catMeta.fullPrice : 0;
    const paidAmount = parseMoney(booking.pricePaid);
    const balanceDue = Math.max(0, fullPrice - paidAmount);

    setTranslatedText(statusBadge, 'lookup_status_deposit');
    statusBadge.style.background = "rgba(245, 158, 11, 0.15)";
    statusBadge.style.color = "#f59e0b";

    if (balanceDue > 0) {
      document.getElementById('lookup-balance-amount').textContent = formatMoney(balanceDue);
      if (balanceSection) balanceSection.style.display = 'flex';

      // Draw the balance payment buttons
      renderBalancePayment(booking, balanceDue);
    } else {
      if (balanceSection) balanceSection.style.display = 'none';
    }
  }
}

// Record a paid balance: the booking becomes fully paid
async function completeBalancePayment(booking, balanceDue, balanceTxId) {
  const resultsDiv = document.getElementById('lookup-results');
  const successAlert = document.getElementById('lookup-success');
  const loading = document.getElementById('lookup-loading');

  if (resultsDiv) resultsDiv.style.display = 'none';
  if (loading) {
    loading.style.display = 'block';
    const textEl = loading.querySelector('p');
    if (textEl) textEl.textContent = t('lookup_processing_balance');
  }

  // New total = amount paid before + the balance just paid
  const paidBefore = parseMoney(booking.pricePaid);
  const updatedPricePaid = `$${paidBefore + balanceDue}`;
  const updatedPayMode = "Full Registration Fee";
  const updatedTxId = `${booking.transactionId} / ${balanceTxId}`;

  // Save the new totals through the store
  try {
    const updated = await store.updateBooking(booking.boothId, {
      pricePaid: updatedPricePaid,
      payMode: updatedPayMode,
      transactionId: updatedTxId
    });
    localReservations[booking.boothId] = Object.assign({}, booking, updated);
  } catch (err) {
    console.error("Could not save the balance payment:", err);
    balanceInProgress = false;
    if (loading) loading.style.display = 'none';
    const errorAlert = document.getElementById('lookup-error');
    if (errorAlert) {
      errorAlert.textContent = t('alert_booking_failed');
      errorAlert.style.display = 'block';
    }
    return;
  }
  balanceInProgress = false;

  // Redraw map with updated status
  renderMap();

  if (loading) loading.style.display = 'none';
  if (successAlert) successAlert.style.display = 'block';

  // Async load fresh database sync
  loadReservations();
}

// Standard security helper to escape HTML inputs and protect against XSS injection
function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

// --- EXPOSE GLOBALS FOR AUTOMATED TESTING ---
Object.defineProperty(window, 'SETTINGS', {
  get: () => SETTINGS,
  set: (val) => { SETTINGS = val; },
  configurable: true,
  enumerable: true
});
window.TRANSLATIONS = TRANSLATIONS;
window.renderLegend = renderLegend;
window.renderEventInfo = renderEventInfo;
window.setLanguage = setLanguage;
window.displayLookupResults = displayLookupResults;
window.csvCell = csvCell;
window.formatMoney = formatMoney;
window.buildCSV = buildCSV;
window.escapeHtml = escapeHtml;
Object.defineProperty(window, 'checkoutInProgress', {
  get: () => checkoutInProgress,
  configurable: true,
  enumerable: true
});
window.elements = elements;
window.validateForm = validateForm;
window.loadReservations = loadReservations;
window.renderMap = renderMap;

Object.defineProperty(window, 'selectedBooth', {
  get: () => selectedBooth,
  set: (val) => { selectedBooth = val; },
  configurable: true,
  enumerable: true
});

Object.defineProperty(window, 'selectedPaymentMode', {
  get: () => selectedPaymentMode,
  set: (val) => { selectedPaymentMode = val; },
  configurable: true,
  enumerable: true
});

Object.defineProperty(window, 'currentZoom', {
  get: () => currentZoom,
  set: (val) => { currentZoom = val; },
  configurable: true,
  enumerable: true
});

Object.defineProperty(window, 'currentLang', {
  get: () => currentLang,
  set: (val) => { setLanguage(val); },
  configurable: true,
  enumerable: true
});

window.switchLookupTab = switchLookupTab;
window.getPaymentMethodFromTxId = getPaymentMethodFromTxId;

Object.defineProperty(window, 'activeLookupTab', {
  get: () => activeLookupTab,
  set: (val) => { switchLookupTab(val); },
  configurable: true,
  enumerable: true
});
