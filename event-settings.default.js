/*
   EVENT SETTINGS - STARTING TEMPLATE
   ==================================
   This file holds everything about the event itself: its name, dates, venue,
   contact person, booth types with their prices, and every booth on the map.

   How it is used:
   - In "demo" mode the site starts from these settings.
   - Owners change the settings on the admin page (Booth map, Booth types &
     prices, Event details). Those changes are saved through store.js; this file is not
     changed by them. In "live" mode these are the settings until saving
     settings to the database is added (Milestone 4).
   - Nothing else in the code should contain prices, booth numbers or venue
     details. If you need to change one of those, change it here.

   Editing tips for volunteers:
   - Keep the quote marks ("...") around text and the commas at the end of lines.
   - Prices are plain numbers in US dollars, with no "$" sign and no commas
     (write 1500, not "$1,500").
   - "en" is the English text and "hm" is the Hmong text. Always fill in both.
   - Leave a field as "" (empty quotes) if you do not know it yet. Empty fields
     are simply not shown on the website.
*/
window.HAI_DEFAULT_SETTINGS = {

  // ---------------------------------------------------------------------------
  // EVENT DETAILS - shown in the "Event Location" section of the page
  // ---------------------------------------------------------------------------
  event: {
    // Name of the organization running the event. Printed on receipts.
    organizer: { en: "Hmong Association, Inc. (Arkansas)", hm: "Koom Txoos Hmoob, Inc. (Arkansas)" },

    // Name of the event, e.g. { en: "Hmong New Year 2027", hm: "Noj Peb Caug 2027" }.
    // SAMPLE: the real name is not decided yet. This made-up sample name is
    // shown on the demo site and receipts. Owners can change it on the admin
    // page (Event details tab); replace it here too before going live.
    name: { en: "HAI New Year Festival (sample)", hm: "Noj Peb Caug HAI (piv txwv)" },

    // First and last day of the event, written as YYYY-MM-DD (e.g. "2027-06-05").
    // Use the same date for both if it is a one-day event.
    // SAMPLE: made-up dates for the demo site. Replace them before going live.
    dates: { start: "2027-11-27", end: "2027-11-28" },

    venue: {
      // Name of the place, e.g. "HAI Community Grounds". Optional.
      name: "",
      // Street address. Used for the map and the "Get Directions" button.
      address: "24283 N Hwy 244, Summers, AR 72769",
      // Optional link for the "Open in Google Maps" button. If left empty,
      // a Google Maps link is made automatically from the address above.
      mapUrl: ""
    },

    // Who vendors should contact with questions.
    // PLACEHOLDER: not filled in yet, so nothing is shown.
    contact: {
      name: "",   // Person or committee name
      email: "",  // Email address, e.g. "vendors@example.org"
      phone: ""   // Phone number, e.g. "(479) 555-0100"
    }
  },

  // ---------------------------------------------------------------------------
  // MAP SIZE - the drawing area of the floor map (in map units, not feet).
  // Only change this if booths are placed outside the current area.
  // ---------------------------------------------------------------------------
  map: {
    width: 1000,
    height: 1050
  },

  // ---------------------------------------------------------------------------
  // BOOTH TYPES - one entry per kind of booth.
  //   name         Full name, shown in the checkout panel and on receipts.
  //   shortName    Short name, shown in the colour legend above the map.
  //   depositPrice Amount a vendor can pay now to hold the booth (dollars).
  //   fullPrice    Full price of the booth (dollars). If it equals the
  //                deposit, vendors simply pay the one price.
  //   size         Booth size as text, e.g. "20' x 30'".
  //   reservable   true = vendors can book it online; false = organizer use only.
  //   color        Colour used on the map, legend and charts, written as
  //                "#" and 6 letters/digits, e.g. "#ffcc80" (peach). The
  //                booth number is shown in black or white, whichever is
  //                easier to read on it.
  // The word before each { (General, Food, ...) is the type's key. Booths below
  // refer to their type by this key, so do not rename a key that booths use.
  // ---------------------------------------------------------------------------
  boothTypes: {
    General: {
      name: { en: "General Merchandise", hm: "Khoom Muag Feem Ntau" },
      shortName: { en: "General", hm: "Khoom Muag" },
      depositPrice: 350,
      fullPrice: 350,
      size: "20' x 30'",
      reservable: true,
      color: "#ffffff"
    },
    Food: {
      name: { en: "Food Vendor", hm: "Muag Zaub Mov" },
      shortName: { en: "Food", hm: "Zaub Mov" },
      depositPrice: 1000,
      fullPrice: 1500,
      size: "20' x 30'",
      reservable: true,
      color: "#ffcc80"
    },
    Boba: {
      name: { en: "Boba/Specialty Drink", hm: "Dej Qab Zib Boba" },
      shortName: { en: "Boba", hm: "Dej Qab Zib Boba" },
      depositPrice: 500,
      fullPrice: 750,
      size: "20' x 30'",
      reservable: true,
      color: "#a5d6a7"
    },
    Fruits: {
      name: { en: "Fruits Vendor", hm: "Txiv Hnyev / Txiv Ntoo" },
      shortName: { en: "Fruits", hm: "Txiv Hnyev / Txiv Ntoo" },
      depositPrice: 500,
      fullPrice: 500,
      size: "20' x 30'",
      reservable: true,
      color: "#90caf9"
    },
    Info: {
      name: { en: "Information / Non-profit", hm: "Chaw Qhia Ntawv" },
      shortName: { en: "Info", hm: "Chaw Qhia Ntawv" },
      depositPrice: 0,
      fullPrice: 0,
      size: "10' x 10'",
      reservable: false,
      color: "#e1bee7"
    },
    Reserved: {
      name: { en: "Reserved by Organizer", hm: "Ceev los ntawm Koom Txoos" },
      shortName: { en: "Reserved", hm: "Ceev los ntawm Koom Txoos" },
      depositPrice: 0,
      fullPrice: 0,
      size: "20' x 30'",
      reservable: false,
      color: "#64748b"
    }
  },

  // ---------------------------------------------------------------------------
  // BOOTHS - every booth on the floor map.
  //   id     Booth number. Must be unique. Bookings are stored by this id.
  //   label  (optional) Number painted on the map if it differs from the id,
  //          e.g. two halves "1-L" and "1-R" both show "1".
  //   type   Key of a booth type above (General, Food, Boba, Fruits, Info...).
  //   x, y   Position of the booth's top-left corner on the map.
  //   w, h   Width and height of the booth on the map.
  // ---------------------------------------------------------------------------
  booths: [
    // --- NORTH ROW (Top, horizontal, left to right, numbered 39 down to 22) ---
    { id: "39", type: "General", x: 66,  y: 60, w: 26, h: 42 },
    { id: "38", type: "General", x: 96,  y: 60, w: 26, h: 42 },
    { id: "37", type: "General", x: 126, y: 60, w: 26, h: 42 },
    { id: "36", type: "General", x: 156, y: 60, w: 26, h: 42 },
    { id: "35", type: "General", x: 186, y: 60, w: 26, h: 42 },
    { id: "34", type: "General", x: 216, y: 60, w: 26, h: 42 },
    { id: "33", type: "General", x: 246, y: 60, w: 26, h: 42 },
    { id: "32", type: "General", x: 276, y: 60, w: 26, h: 42 },
    { id: "31", type: "General", x: 306, y: 60, w: 26, h: 42 },
    { id: "30", type: "Fruits",  x: 336, y: 60, w: 26, h: 42 },
    { id: "29", type: "Fruits",  x: 366, y: 60, w: 26, h: 42 },
    // Walkway Gap (60ft / 80 units wide, aligned with x: 392 to x: 472)
    { id: "28", type: "Fruits",  x: 472, y: 60, w: 26, h: 42 },
    { id: "27", type: "General", x: 502, y: 60, w: 26, h: 42 },
    { id: "26", type: "General", x: 532, y: 60, w: 26, h: 42 },
    { id: "25", type: "Fruits",  x: 562, y: 60, w: 26, h: 42 },
    { id: "24", type: "General", x: 592, y: 60, w: 26, h: 42 },
    { id: "23", type: "General", x: 622, y: 60, w: 26, h: 42 },
    { id: "22", type: "Fruits",  x: 652, y: 60, w: 26, h: 42 },

    // --- WEST ROW (Left horizontal row, left to right, numbered 40 to 47) ---
    { id: "40", type: "General", x: 66,  y: 160, w: 26, h: 42 },
    { id: "41", type: "General", x: 96,  y: 160, w: 26, h: 42 },
    { id: "42", type: "General", x: 126, y: 160, w: 26, h: 42 },
    { id: "43", type: "General", x: 156, y: 160, w: 26, h: 42 },
    { id: "44", type: "General", x: 186, y: 160, w: 26, h: 42 },
    { id: "45", type: "General", x: 216, y: 160, w: 26, h: 42 },
    { id: "46", type: "General", x: 246, y: 160, w: 26, h: 42 },
    { id: "47", type: "General", x: 276, y: 160, w: 26, h: 42 },

    // --- MIDDLE COLUMN (Vertical column, top to bottom, numbered 48 to 57A) ---
    { id: "48",  type: "General", x: 350, y: 220, w: 42, h: 26 },
    { id: "49",  type: "General", x: 350, y: 250, w: 42, h: 26 },
    { id: "50",  type: "General", x: 350, y: 280, w: 42, h: 26 },
    { id: "51",  type: "General", x: 350, y: 310, w: 42, h: 26 },
    { id: "52",  type: "General", x: 350, y: 340, w: 42, h: 26 },
    { id: "53",  type: "General", x: 350, y: 370, w: 42, h: 26 },
    { id: "54",  type: "General", x: 350, y: 400, w: 42, h: 26 },
    { id: "55",  type: "General", x: 350, y: 430, w: 42, h: 26 },
    { id: "56",  type: "General", x: 350, y: 460, w: 42, h: 26 },
    { id: "57",  type: "Info",    x: 350, y: 490, w: 42, h: 14 }, // Proportional 10x10 ft
    { id: "57A", type: "Info",    x: 350, y: 508, w: 42, h: 14 }, // Proportional 10x10 ft

    // --- EAST ROW (Right vertical column, top to bottom, numbered 21 down to 7) ---
    { id: "21", type: "Boba",     x: 770, y: 120, w: 42, h: 26 },
    { id: "20", type: "Food",     x: 770, y: 150, w: 42, h: 26 },
    { id: "19", type: "Food",     x: 770, y: 180, w: 42, h: 26 },
    { id: "18", type: "Food",     x: 770, y: 210, w: 42, h: 26 },
    { id: "17", type: "Boba",     x: 770, y: 240, w: 42, h: 26 },
    { id: "16", type: "Food",     x: 770, y: 270, w: 42, h: 26 },
    { id: "15", type: "Food",     x: 770, y: 300, w: 42, h: 26 },
    { id: "14", type: "Food",     x: 770, y: 330, w: 42, h: 26 },
    { id: "13", type: "Boba",     x: 770, y: 360, w: 42, h: 26 },
    { id: "12", type: "Food",     x: 770, y: 390, w: 42, h: 26 }, // Org pre-reserved (Food booth)
    { id: "11", type: "Food",     x: 770, y: 420, w: 42, h: 26 },
    { id: "10", type: "Boba",     x: 770, y: 450, w: 42, h: 26 },
    { id: "9",  type: "General",  x: 770, y: 480, w: 42, h: 26 },
    { id: "8",  type: "General",  x: 770, y: 510, w: 42, h: 26 },
    { id: "7",  type: "General",  x: 770, y: 540, w: 42, h: 26 },

    // --- SOUTH ROW (Bottom horizontal, left to right, Info 1 (x2) & General 2 to 6) ---
    { id: "1-L", label: "1", type: "Info",    x: 476, y: 580, w: 13, h: 42 }, // Split 10x30 ft Info
    { id: "1-R", label: "1", type: "Info",    x: 489, y: 580, w: 13, h: 42 }, // Split 10x30 ft Info
    { id: "2",   type: "General", x: 506, y: 580, w: 26, h: 42 },
    { id: "3",   type: "General", x: 536, y: 580, w: 26, h: 42 },
    { id: "4",   type: "General", x: 566, y: 580, w: 26, h: 42 },
    { id: "5",   type: "General", x: 596, y: 580, w: 26, h: 42 },
    { id: "6",   type: "General", x: 626, y: 580, w: 26, h: 42 }

  ],

  // ---------------------------------------------------------------------------
  // LANDMARKS - things drawn on the map that are not booths. Kinds:
  //   box       grey box with a label:        x, y, w, h, text
  //   dumpster  orange box with white label:  x, y, w, h, text
  //   line      dashed line (e.g. a fence):   x, y (start), x2, y2 (end)
  //   arrow     blue arrow with a label:      x, y, text, direction "left"/"right"
  //   text      a text label:                 x, y, text, and optionally
  //             size (letter size), color ("#ea580c"), bold (true/false),
  //             rotate (degrees, e.g. 90 to write downwards)
  // "text" is { en: "...", hm: "..." } like the other texts.
  // ---------------------------------------------------------------------------
  landmarks: [
    { kind: "box", x: 546, y: 280, w: 70, h: 140, text: { en: "Central Tent (50' x 100')", hm: "Tsev Pheeb Suab Nruab Nrab (50' x 100')" } },
    { kind: "box", x: 225, y: 720, w: 70, h: 160, text: { en: "Building (50' x 120')", hm: "Lub Tsev Loj (50' x 120')" } },
    { kind: "box", x: 370, y: 780, w: 70, h: 50, text: { en: "Office", hm: "Chaw Ua Haujlwm" } },
    { kind: "box", x: 370, y: 840, w: 70, h: 50, text: { en: "Storage", hm: "Chaw Khaws Khoom" } },
    { kind: "box", x: 470, y: 890, w: 100, h: 50, text: { en: "Pavilion", hm: "Tsev Pavilion" } },
    { kind: "dumpster", x: 780, y: 40, w: 65, h: 45, text: { en: "Dumpster", hm: "Thawv Khib Nyiab" } },
    { kind: "dumpster", x: 780, y: 640, w: 65, h: 45, text: { en: "Dumpster", hm: "Thawv Khib Nyiab" } },
    { kind: "line", x: 880, y: 20, x2: 880, y2: 1000 },
    { kind: "text", x: 895, y: 460, size: 14, rotate: 90, text: { en: "FENCE", hm: "LAJ KAB" } },
    { kind: "arrow", x: 130, y: 240, direction: "right", text: { en: "From Main Gate", hm: "Ntawm Qhov Rooj Loj" } },
    { kind: "arrow", x: 130, y: 580, direction: "left", text: { en: "To the Sports Field", hm: "Mus rau Chaw Ncaws Pob" } },
    { kind: "text", x: 430, y: 25, size: 24, color: "#ea580c", bold: true, text: { en: "NORTH", hm: "QAUM TEB" } },
    { kind: "text", x: 930, y: 320, size: 24, color: "#ea580c", bold: true, text: { en: "EAST", hm: "HNUB TUAJ" } },
    { kind: "text", x: 640, y: 990, size: 24, color: "#ea580c", bold: true, text: { en: "SOUTH", hm: "QAB TEB" } },
    { kind: "text", x: 80, y: 380, size: 24, color: "#ea580c", bold: true, text: { en: "WEST", hm: "HNUB POOB" } },
    { kind: "text", x: 80, y: 405, size: 12, color: "#ea580c", text: { en: "(sport fields)", hm: "(chaw ncaws pob)" } }
  ],

  // ---------------------------------------------------------------------------
  // PRE-RESERVED BOOTHS - booth ids the organizer has already taken.
  // They show as "Reserved/Sold" on the map and cannot be booked online.
  // ---------------------------------------------------------------------------
  prereservedIds: ["2", "3", "12", "28", "33", "47", "48", "49", "50", "53", "55", "57", "57A"]
};
