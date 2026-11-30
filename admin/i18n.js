/*
   ADMIN PAGE TEXTS - English and Hmong
   ====================================
   Every text shown on the admin pages (admin.html and receipt.html) is here,
   once in English ("en") and once in Hmong ("hm"). When you add a text, add
   it to BOTH tables with the same name.
   Texts in {curly brackets} are filled in by the page, e.g. {booth}.

   TODO(hmong): the Hmong admin texts are a best-effort translation and need
   to be checked by a Hmong speaker.
*/
window.ADMIN_TEXT = {
  en: {
    // --- Page and DEMO banner ---
    admin_page_title: "Admin",
    admin_brand_subtitle: "Booth reservations – admin pages",
    demo_banner_short: "Practice site: nothing here is real.",
    demo_banner: "These are practice (demo) admin pages. Bookings, payments and admin accounts here are pretend and are kept only in this browser.",

    // --- Sign-in ---
    signin_title: "Admin sign-in",
    signin_intro: "Only people on the admin list can sign in.",
    signin_demo_note: "Demo accounts: owner@example.com or staff@example.com, password: demo",
    btn_demo_owner: "Sign in as demo owner",
    btn_demo_staff: "Sign in as demo staff",
    signin_or: "or sign in with email and password",
    label_email: "Email",
    label_password: "Password",
    btn_sign_in: "Sign in",
    btn_magic_link: "Email me a sign-in link",
    magic_link_sent: "Check your email for a sign-in link.",
    btn_sign_out: "Sign out",
    link_back_public: "← Back to the booth map",
    error_required_email: "Enter your email.",
    error_required_password: "Enter your password.",
    signed_in_as: "Signed in as {name}",

    // --- Sign-in and admin list errors ---
    auth_error_bad_login: "The email or password is wrong.",
    auth_error_not_admin: "This account is not on the admin list.",
    auth_error_network: "Could not reach the database. Check the internet connection and try again.",
    auth_error_not_available: "This is not available in demo mode.",
    auth_error_not_signed_in: "Please sign in again.",
    auth_error_owner_only: "Only an owner can do this.",
    auth_error_invalid_email: "Enter a valid email address, e.g. name@example.com.",
    auth_error_invalid_name: "The name can be at most 100 characters.",
    auth_error_invalid_role: "Choose Owner or Staff.",
    auth_error_duplicate_admin: "This email is already on the admin list.",
    auth_error_last_owner: "The last owner cannot be removed.",
    auth_error_remove_self: "You cannot remove yourself.",
    auth_error_not_found: "This admin was not found.",
    error_unexpected: "Something went wrong. Please try again.",

    // --- Roles ---
    role_owner: "Owner",
    role_staff: "Staff",

    // --- Tabs ---
    aria_tabs: "Admin sections",
    tab_bookings: "Bookings",
    tab_charts: "Charts",
    tab_map: "Map & booth types",
    tab_event: "Event details",
    tab_admins: "Admins",
    coming_soon: "Coming soon: this part of the admin pages is still being built.",
    receipts_hint: "Receipts are opened from a booking (receipt button in the table or in the booking details).",

    // --- Admins tab (owner only) ---
    admins_intro: "People who can sign in to these admin pages. Owners can add and remove admins; staff can manage bookings.",
    admins_demo_note: "Demo: new admins sign in with the password demo.",
    admins_th_email: "Email",
    admins_th_name: "Name",
    admins_th_role: "Role",
    admins_th_actions: "Actions",
    admins_you: "(you)",
    btn_remove: "Remove",
    confirm_remove_admin: "Remove {email} from the admin list?",
    admins_add_title: "Add an admin",
    label_name: "Name",
    label_role: "Role",
    btn_add_admin: "Add admin",
    admin_added: "Admin added: {email}",
    admin_removed: "Admin removed: {email}"
  },

  hm: {
    // --- Page and DEMO banner ---
    admin_page_title: "Chaw Tswj Xyuas",
    admin_brand_subtitle: "Kev ceev booth – chaw tswj xyuas",
    demo_banner_short: "Lub vev xaib sim xwb: tsis muaj dab tsi yog tiag.",
    demo_banner: "Qhov no yog chaw tswj xyuas sim (demo) xwb. Kev ceev chaw, kev them nyiaj thiab cov account ntawm no tsis yog tiag thiab tsuas khaws cia hauv lub browser no xwb.",

    // --- Sign-in ---
    signin_title: "Nkag mus rau chaw tswj xyuas",
    signin_intro: "Tsuas yog cov neeg nyob hauv daim ntawv tswj xyuas thiaj nkag tau xwb.",
    signin_demo_note: "Cov account sim (demo): owner@example.com lossis staff@example.com, lo lus zais: demo",
    btn_demo_owner: "Nkag ua tus tswv (demo)",
    btn_demo_staff: "Nkag ua neeg ua hauj lwm (demo)",
    signin_or: "lossis nkag nrog email thiab lo lus zais",
    label_email: "Email",
    label_password: "Lo lus zais",
    btn_sign_in: "Nkag mus",
    btn_magic_link: "Xa ib txoj link nkag mus rau kuv email",
    magic_link_sent: "Saib koj email rau txoj link nkag mus.",
    btn_sign_out: "Tawm",
    link_back_public: "← Rov qab mus rau daim map booth",
    error_required_email: "Sau koj email.",
    error_required_password: "Sau koj lo lus zais.",
    signed_in_as: "Nkag ua {name}",

    // --- Sign-in and admin list errors ---
    auth_error_bad_login: "Email lossis lo lus zais tsis yog.",
    auth_error_not_admin: "Tus account no tsis nyob hauv daim ntawv tswj xyuas.",
    auth_error_network: "Txuas tsis tau rau lub database. Xyuas koj qhov internet thiab sim dua.",
    auth_error_not_available: "Qhov no siv tsis tau hauv demo.",
    auth_error_not_signed_in: "Thov nkag dua ib zaug.",
    auth_error_owner_only: "Tsuas yog tus tswv thiaj ua tau qhov no.",
    auth_error_invalid_email: "Sau ib qho email tseeb, piv txwv name@example.com.",
    auth_error_invalid_name: "Lub npe ntev tshaj 100 tus ntawv tsis tau.",
    auth_error_invalid_role: "Xaiv Tus Tswv lossis Neeg Ua Hauj Lwm.",
    auth_error_duplicate_admin: "Tus email no twb nyob hauv daim ntawv tswj xyuas lawm.",
    auth_error_last_owner: "Tshem tsis tau tus tswv kawg.",
    auth_error_remove_self: "Koj tshem tsis tau koj tus kheej.",
    auth_error_not_found: "Nrhiav tsis pom tus tswj xyuas no.",
    error_unexpected: "Muaj ib yam tsis zoo lawm. Thov sim dua.",

    // --- Roles ---
    role_owner: "Tus Tswv",
    role_staff: "Neeg Ua Hauj Lwm",

    // --- Tabs ---
    aria_tabs: "Cov feem ntawm chaw tswj xyuas",
    tab_bookings: "Kev Ceev Chaw",
    tab_charts: "Duab Qhia Nyiaj",
    tab_map: "Daim Map & Hom Booth",
    tab_event: "Txog Lub Koob Tsheej",
    tab_admins: "Cov Tswj Xyuas",
    coming_soon: "Tseem tab tom ua: feem no ntawm chaw tswj xyuas tseem tsis tau tiav.",
    receipts_hint: "Qhib daim ntawv txais nyiaj ntawm ib qho kev ceev chaw (lub pob ntawv txais nyiaj hauv lub rooj lossis hauv cov ntsiab lus).",

    // --- Admins tab (owner only) ---
    admins_intro: "Cov neeg uas nkag tau rau chaw tswj xyuas no. Tus tswv ntxiv thiab tshem tau cov tswj xyuas; neeg ua hauj lwm saib xyuas tau kev ceev chaw.",
    admins_demo_note: "Demo: cov tswj xyuas tshiab nkag nrog lo lus zais demo.",
    admins_th_email: "Email",
    admins_th_name: "Npe",
    admins_th_role: "Txoj Hauj Lwm",
    admins_th_actions: "Ua",
    admins_you: "(koj)",
    btn_remove: "Tshem Tawm",
    confirm_remove_admin: "Tshem {email} tawm ntawm daim ntawv tswj xyuas?",
    admins_add_title: "Ntxiv ib tus tswj xyuas",
    label_name: "Npe",
    label_role: "Txoj Hauj Lwm",
    btn_add_admin: "Ntxiv tus tswj xyuas",
    admin_added: "Ntxiv tau tus tswj xyuas: {email}",
    admin_removed: "Tshem tau tus tswj xyuas: {email}"
  }
};
