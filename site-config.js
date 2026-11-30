/*
   SITE CONFIGURATION - DEPLOYMENT SETTINGS
   ========================================
   These settings say HOW the website runs (which database, which payment
   account). They are not about the event itself: booth prices, booth map,
   dates and venue live in event-settings.default.js and the admin page.

   Never put passwords or secret keys in this file. Everything here is
   visible to anyone who opens the website.
*/
window.HAI_SITE = {
  // Which mode the website runs in:
  //   "demo" - safe practice mode. Bookings are kept only in the visitor's own
  //            browser, payments are pretend, and a DEMO banner is shown.
  //   "live" - real mode. Bookings go to the Supabase database and payments
  //            are real. Only switch to "live" after the go-live security
  //            checklist (docs/SECURITY_CHECKLIST.md) has been completed.
  // Adding ?mode=demo to the page address forces demo mode for testing.
  // The address can never switch the site to live mode.
  mode: "demo",

  // Address of the Supabase database project (used only in "live" mode).
  supabaseUrl: "https://hwiodtzxukzjeijopayt.supabase.co",

  // Supabase "publishable" key. This key is meant to be public; it is NOT a
  // secret. Never put the "service_role" key here.
  supabaseKey: "sb_publishable_1sYheUJ-wC9CAj-22_BDYw_z0O76zyo",

  // PayPal client ID (used only in "live" mode). "test" is PayPal's public
  // sandbox ID, which takes no real money. Replace it with the organization's
  // live PayPal client ID when going live.
  paypalClientId: "test"
};
