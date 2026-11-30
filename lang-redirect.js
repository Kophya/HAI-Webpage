/*
   HMONG PAGE REDIRECT
   hmong.html used to be a full copy of the site. The main page now handles
   both languages, so hmong.html just sends visitors to index.html?lang=hm.
   (hmong.html also has a meta refresh and a link in case scripts are off.)
*/
window.location.replace('index.html?lang=hm');
