/*
   PAYMENTS - how vendors pay
   ==========================
   The rest of the site asks this file to draw the payment buttons and tells
   it what to do once a payment succeeds. It never asks for card numbers,
   expiry dates or CVC codes: real card payments must use a hosted checkout
   page (PayPal, or Stripe Checkout later), never fields on our own page.

   Providers (picked by the mode in site-config.js, via store.mode):
   - demo:   two pretend buttons, "PayPal (demo)" and "Card (demo)". Clicking
             one waits a moment and then "succeeds" with a clearly fake
             transaction id such as demo-paypal:DEMO-7KQ2MZ4P.
   - paypal: the real PayPal buttons (used in live mode only). The PayPal
             script is loaded only when it is needed.

   Transaction ids start with the method, so the site can tell them apart:
     demo-paypal:...  demo-card:...  paypal:...  stripe:... (older records)
   A balance payment adds a second id after " / ".
*/
(function () {
  'use strict';

  const SITE = window.HAI_SITE || {};
  const MODE = (window.store && window.store.mode) || 'demo';
  const PROVIDER = MODE === 'live' ? 'paypal' : 'demo';

  // How long the pretend payment "takes", in milliseconds
  const DEMO_DELAY_MS = 600;

  // Fallback text if the page did not pass a translate function
  const DEFAULT_TEXT = {
    pay_demo_note: 'Demo payment: no real money is charged.',
    pay_demo_paypal: 'PayPal (demo)',
    pay_demo_card: 'Card (demo)',
    pay_demo_paypal_amount: 'Pay {amount} – PayPal (demo)',
    pay_demo_card_amount: 'Pay {amount} – Card (demo)',
    pay_processing: 'Processing...',
    payment_sdk_failed: 'PayPal could not be loaded. Please check your internet connection and try again.',
    alert_paypal_error: 'PayPal could not complete the payment. Please try again.',
    btn_close: 'Close'
  };

  // --- TRANSACTION IDS ---
  // Make a clearly fake id, e.g. demo-card:DEMO-7KQ2MZ4P
  function makeDemoTxId(method) {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 8; i++) code += chars[Math.floor(Math.random() * chars.length)];
    return `demo-${method === 'card' ? 'card' : 'paypal'}:DEMO-${code}`;
  }

  // Which payment methods a transaction id contains, as translation keys:
  // method_paypal_demo, method_card_demo, method_paypal, method_stripe.
  // Ids with no prefix are older PayPal records.
  function methodKeys(txId) {
    if (!txId) return ['method_paypal'];
    const keys = [];
    txId.split('/').forEach(part => {
      const id = part.trim().toLowerCase();
      let key = 'method_paypal';
      if (id.startsWith('demo-paypal:')) key = 'method_paypal_demo';
      else if (id.startsWith('demo-card:')) key = 'method_card_demo';
      else if (id.startsWith('stripe:')) key = 'method_stripe';
      if (!keys.includes(key)) keys.push(key);
    });
    return keys;
  }

  // Transaction id without the method prefixes, for showing to people
  function displayTxId(txId) {
    return (txId || '').replace(/(^|\/\s*)(demo-paypal:|demo-card:|paypal:|stripe:)/gi, '$1');
  }

  // --- SHARED HELPERS ---
  function textFor(options, key) {
    const translate = options.translate;
    const text = translate ? translate(key) : null;
    return text && text !== key ? text : DEFAULT_TEXT[key];
  }

  // Create an element whose text is re-translated when the language changes
  function translatedElement(tag, options, key, className) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    el.setAttribute('data-i18n', key);
    el.textContent = textFor(options, key);
    return el;
  }

  // Each render gets a number, so a slow PayPal load cannot draw buttons
  // into a container that has since been redrawn.
  let renderCounter = 0;

  // ===========================================================================
  // DEMO PROVIDER - pretend buttons, nothing is charged
  // ===========================================================================
  function renderDemo(container, options) {
    const wrapper = document.createElement('div');
    wrapper.className = 'demo-pay-options';
    wrapper.appendChild(translatedElement('p', options, 'pay_demo_note', 'demo-pay-note'));

    const buttonRow = document.createElement('div');
    buttonRow.className = 'demo-pay-buttons';

    ['paypal', 'card'].forEach(method => {
      // With an amount the button reads e.g. "Pay $350 – PayPal (demo)"
      const baseKey = method === 'card' ? 'pay_demo_card' : 'pay_demo_paypal';
      const key = options.amountText ? `${baseKey}_amount` : baseKey;
      const label = () => textFor(options, key).replace('{amount}', options.amountText || '');
      const button = translatedElement('button', options, key, 'demo-pay-btn');
      if (options.amountText) {
        button.setAttribute('data-i18n-amount', options.amountText);
        button.textContent = label();
      }
      button.type = 'button';
      button.id = `btn-demo-pay-${method}${options.idSuffix || ''}`;
      button.setAttribute('data-demo-method', method);

      button.addEventListener('click', () => {
        if (options.validate && !options.validate()) return;
        // Remember exactly what is being paid for (booth, amount...) now,
        // so a later click elsewhere cannot change it mid-payment.
        const context = options.onStart ? options.onStart() : null;
        if (context === false) return;

        // Show "Processing..." and block double clicks while we "pay"
        const allButtons = buttonRow.querySelectorAll('button');
        allButtons.forEach(b => { b.disabled = true; });
        button.textContent = textFor(options, 'pay_processing');

        setTimeout(() => {
          allButtons.forEach(b => { b.disabled = false; });
          button.textContent = label();
          options.onPaid(makeDemoTxId(method), context);
        }, DEMO_DELAY_MS);
      });
      buttonRow.appendChild(button);
    });

    wrapper.appendChild(buttonRow);
    container.appendChild(wrapper);
  }

  // ===========================================================================
  // PAYPAL PROVIDER - real PayPal buttons (live mode only)
  // ===========================================================================
  let paypalSdkPromise = null;

  // Load PayPal's script once, only when a payment button is needed
  function loadPayPalSdk() {
    if (window.paypal) return Promise.resolve(window.paypal);
    if (paypalSdkPromise) return paypalSdkPromise;

    paypalSdkPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const clientId = encodeURIComponent(SITE.paypalClientId || '');
      script.src = `https://www.paypal.com/sdk/js?client-id=${clientId}&currency=USD`;
      script.onload = () => (window.paypal ? resolve(window.paypal) : reject(new Error('PayPal script loaded without paypal object')));
      script.onerror = () => reject(new Error('PayPal script failed to load'));
      document.head.appendChild(script);
    }).catch(err => {
      paypalSdkPromise = null; // allow another try later
      throw err;
    });
    return paypalSdkPromise;
  }

  function renderPayPal(container, options, renderId) {
    let context = null; // what is being paid for, captured when PayPal opens
    loadPayPalSdk().then(paypal => {
      if (container.getAttribute('data-render-id') !== String(renderId)) return; // redrawn meanwhile

      paypal.Buttons({
        style: { layout: 'vertical', color: 'gold', shape: 'rect', label: 'paypal' },
        // Check the form before the PayPal window opens
        onClick: function (data, actions) {
          if (options.validate && !options.validate()) return actions.reject();
          context = options.onStart ? options.onStart() : null;
          if (context === false) return actions.reject();
          return actions.resolve();
        },
        createOrder: function (data, actions) {
          return actions.order.create({
            purchase_units: [{
              amount: { value: String(options.amount), currency_code: 'USD' },
              description: options.description
            }]
          });
        },
        onApprove: function (data, actions) {
          return actions.order.capture().then(function (details) {
            options.onPaid('paypal:' + details.id, context);
          });
        },
        onCancel: function () {
          console.log("User cancelled PayPal checkout flow.");
          if (options.onCancel) options.onCancel(context);
        },
        onError: function (err) {
          console.error("PayPal integration error: ", err);
          confirmDialog({ title: textFor(options, 'alert_paypal_error'), confirmText: textFor(options, 'btn_close'), cancelText: null });
          if (options.onCancel) options.onCancel(context);
        }
      }).render(container);
    }).catch(err => {
      console.error(err);
      if (container.getAttribute('data-render-id') !== String(renderId)) return;
      container.innerHTML = '';
      container.appendChild(translatedElement('p', options, 'payment_sdk_failed', 'payment-error'));
    });
  }

  // ===========================================================================
  // PUBLIC API
  // ===========================================================================
  // Draw the payment buttons into `container`.
  //   options.amount       amount in dollars (number)
  //   options.amountText   the amount as shown to people, e.g. "$1,000" (optional)
  //   options.description  text shown by PayPal, e.g. "Registration for Booth #5"
  //   options.validate     function returning true if the form is ready to pay
  //   options.onStart      function called when a payment begins (after validate).
  //                        It returns a "context" (what is being paid for) that
  //                        is handed back to onPaid, or false to stop.
  //   options.onPaid       function(transactionId, context) called after a payment succeeds
  //   options.onCancel     function(context) called if a started payment is abandoned
  //   options.translate    function(key) returning text in the active language
  //   options.idSuffix     optional text added to button ids (e.g. "-balance")
  function renderPaymentOptions(container, options) {
    if (!container) return;
    renderCounter += 1;
    container.setAttribute('data-render-id', String(renderCounter));
    container.innerHTML = '';

    if (PROVIDER === 'paypal') {
      renderPayPal(container, options, renderCounter);
    } else {
      renderDemo(container, options);
    }
  }

  window.payments = {
    provider: PROVIDER,          // "demo" or "paypal"
    renderPaymentOptions: renderPaymentOptions,
    methodKeys: methodKeys,
    displayTxId: displayTxId,
    makeDemoTxId: makeDemoTxId
  };
})();
