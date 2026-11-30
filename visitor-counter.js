/* ============================================================================
   Anvil & Altar — visitor counters
   ----------------------------------------------------------------------------
   Two numbers, both live:
   - MEN ON THE WALL: the all-time total, from stats/visitors. One count per
     browser session (guard lives in firebase-app.js) — "everyone who has
     ever visited". Rendered into every [data-visitor-count], revealing its
     [data-visitor-counter] wrapper.
   - ON WATCH NOW: how many brothers are on the site right now, from the
     presence collection (30s heartbeat, 90s freshness window). Rendered
     into every [data-live-count], revealing its [data-live-counter]
     wrapper.
   When Firebase is not configured yet, this module does nothing at all —
   both counters stay hidden and no error is logged.
   ========================================================================== */

import {
  FIREBASE_READY,
  recordVisit,
  subscribeVisitorCount,
  startPresence,
  subscribeLiveCount
} from "./firebase-app.js";

function formatCount(n) {
  return Number(n || 0).toLocaleString("en-US");
}

function renderTotal(n) {
  document.querySelectorAll("[data-visitor-count]").forEach(function (el) {
    el.textContent = formatCount(n);
  });
  document.querySelectorAll("[data-visitor-counter]").forEach(function (el) {
    el.classList.remove("hidden");
  });
}

function renderLive(n) {
  document.querySelectorAll("[data-live-count]").forEach(function (el) {
    el.textContent = formatCount(n);
  });
  document.querySelectorAll("[data-live-counter]").forEach(function (el) {
    el.classList.remove("hidden");
  });
}

if (FIREBASE_READY) {
  recordVisit();
  startPresence();
  subscribeVisitorCount(renderTotal);
  subscribeLiveCount(renderLive);
}
