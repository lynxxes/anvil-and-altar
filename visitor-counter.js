/* ============================================================================
   Anvil & Altar — visitor counter
   ----------------------------------------------------------------------------
   Counts one visit per browser session (guard lives in firebase-app.js) and
   renders the live total into every [data-visitor-count] element on the page,
   revealing its [data-visitor-counter] wrapper. When Firebase is not
   configured yet, this module does nothing at all — the counter stays hidden
   and no error is logged.
   ========================================================================== */

import { FIREBASE_READY, recordVisit, subscribeVisitorCount } from "./firebase-app.js";

function formatCount(n) {
  return Number(n || 0).toLocaleString("en-US");
}

function renderCount(n) {
  document.querySelectorAll("[data-visitor-count]").forEach(function (el) {
    el.textContent = formatCount(n);
  });
  document.querySelectorAll("[data-visitor-counter]").forEach(function (el) {
    el.classList.remove("hidden");
  });
}

if (FIREBASE_READY) {
  recordVisit();
  subscribeVisitorCount(renderCount);
}
