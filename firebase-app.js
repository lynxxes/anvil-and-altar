/* ============================================================================
   Anvil & Altar — shared Firebase bootstrap + helpers
   ----------------------------------------------------------------------------
   - Loads the Firebase modular SDK (v10) from the Google CDN only when the
     site is actually configured (see firebase-config.js).
   - If the config is missing, still a placeholder, or the READY flag is
     false, every helper below degrades to a silent no-op: callers never
     have to guard, and nothing throws.
   - Firestore collections used:
       stats/visitors   (doc)  { count: number }          — visitor counter
       presence         (coll)  { lastSeenMs: number,     — live "on watch"
                                 tab?: string }           —  presence, 30s heartbeat
       fires            (coll)  { lat, lng, createdAt,
                                 expiresAt, note? }       — watchfire map
       subscribers      (coll)  { email, createdAt,
                                 source }                 — email signup
   ========================================================================== */

const FIREBASE_SDK_VERSION = "10.14.1";
const CDN_BASE = "https://www.gstatic.com/firebasejs/" + FIREBASE_SDK_VERSION;

function configIsPlaceholder(cfg) {
  if (!cfg || typeof cfg !== "object") return true;
  const required = ["apiKey", "authDomain", "projectId", "appId"];
  return required.some(function (key) {
    return !cfg[key] || cfg[key] === "PASTE_HERE";
  });
}

const rawConfig =
  typeof window !== "undefined" ? window.ANVIL_ALTAR_FIREBASE_CONFIG || null : null;
const flagReady =
  typeof window !== "undefined" && window.ANVIL_ALTAR_FIREBASE_READY === true;

/** True only when real config values are pasted AND the READY flag is on. */
export const FIREBASE_READY = flagReady && !configIsPlaceholder(rawConfig);

/** How long a lit fire burns before it goes out (24 hours). */
export const FIRE_TTL_MS = 24 * 60 * 60 * 1000;

let _firestore = null; /* firestore module namespace, once loaded */
let _db = null; /* Firestore instance, once initialised */
let _initPromise = null;

async function initFirebase() {
  if (!FIREBASE_READY) return null;
  if (_db) return _db;
  if (!_initPromise) {
    _initPromise = (async function () {
      const appMod = await import(CDN_BASE + "/firebase-app.js");
      const firestoreMod = await import(CDN_BASE + "/firebase-firestore.js");
      _firestore = firestoreMod;
      const app = appMod.getApps().length
        ? appMod.getApp()
        : appMod.initializeApp(rawConfig);
      _db = firestoreMod.getFirestore(app);
      return _db;
    })().catch(function (err) {
      console.warn("[anvil-altar] Firebase failed to initialise:", err);
      _initPromise = null;
      return null;
    });
  }
  return _initPromise;
}

/** Resolves to the Firestore instance, or null when not configured. */
export async function getDb() {
  return initFirebase();
}

/* ------------------------------------------------------------------ */
/* Visitor counter                                                     */
/* ------------------------------------------------------------------ */

const VISIT_GUARD_KEY = "aa_visit_counted";

/**
 * Increment stats/visitors.count once per browser session.
 * Uses setDoc(..., { merge: true }) with increment(1), so the document is
 * created automatically on the first visit — no seeding needed.
 * Returns true if a visit was counted, false otherwise (already counted
 * this session, or Firebase not configured). Never throws.
 */
export async function recordVisit() {
  if (!FIREBASE_READY) return false;
  try {
    if (typeof sessionStorage !== "undefined" && sessionStorage.getItem(VISIT_GUARD_KEY)) {
      return false;
    }
    const db = await initFirebase();
    if (!db) return false;
    await _firestore.setDoc(
      _firestore.doc(db, "stats", "visitors"),
      { count: _firestore.increment(1) },
      { merge: true }
    );
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.setItem(VISIT_GUARD_KEY, "1");
    }
    return true;
  } catch (err) {
    console.warn("[anvil-altar] Visitor count failed:", err);
    return false;
  }
}

/**
 * Live-subscribe to the visitor count. Callback receives the current number
 * whenever it changes. Returns an unsubscribe function (safe to call even
 * when Firebase is not configured — it just does nothing).
 */
export function subscribeVisitorCount(callback) {
  let unsubscribe = function () {};
  if (!FIREBASE_READY) return unsubscribe;
  initFirebase().then(function (db) {
    if (!db) return;
    try {
      unsubscribe = _firestore.onSnapshot(
        _firestore.doc(db, "stats", "visitors"),
        function (snap) {
          const data = snap.exists() ? snap.data() : null;
          const n = data && typeof data.count === "number" ? data.count : 0;
          callback(n);
        },
        function (err) {
          console.warn("[anvil-altar] Visitor count listener failed:", err);
        }
      );
    } catch (err) {
      console.warn("[anvil-altar] Visitor count listener failed:", err);
    }
  });
  return function () {
    unsubscribe();
  };
}

/* ------------------------------------------------------------------ */
/* Live presence ("on watch now")                                      */
/* ------------------------------------------------------------------ */

const PRESENCE_GUARD_KEY = "aa_presence_id";
const PRESENCE_HEARTBEAT_MS = 30 * 1000;
const PRESENCE_FRESH_MS = 90 * 1000;

let _presenceStarted = false;
let _presenceDocId = null;
let _presenceTimer = null;

function makeTabId() {
  return (
    Date.now().toString(36) +
    "-" +
    Math.random().toString(36).slice(2, 10) +
    "-" +
    Math.random().toString(36).slice(2, 10)
  );
}

async function writePresence() {
  const db = await initFirebase();
  if (!db || !_presenceDocId) return;
  try {
    await _firestore.setDoc(
      _firestore.doc(db, "presence", _presenceDocId),
      { lastSeenMs: Date.now(), tab: _presenceDocId },
      { merge: true }
    );
  } catch (err) {
    console.warn("[anvil-altar] Presence heartbeat failed:", err);
  }
}

async function removePresence() {
  const db = await initFirebase();
  if (!db || !_presenceDocId) return;
  try {
    await _firestore.deleteDoc(_firestore.doc(db, "presence", _presenceDocId));
  } catch (err) {
    /* best-effort only — stale docs age out of the live query anyway */
  }
}

/**
 * Announce this tab as live and keep it alive with a 30s heartbeat.
 * One presence doc per tab (id stored in sessionStorage, so a refresh
 * reuses the tab's doc). Safe to call repeatedly — only the first call
 * starts it. No-op when Firebase is not configured. Never throws.
 */
export function startPresence() {
  if (!FIREBASE_READY || _presenceStarted) return;
  _presenceStarted = true;
  try {
    if (typeof sessionStorage !== "undefined") {
      _presenceDocId = sessionStorage.getItem(PRESENCE_GUARD_KEY);
      if (!_presenceDocId) {
        _presenceDocId = makeTabId();
        sessionStorage.setItem(PRESENCE_GUARD_KEY, _presenceDocId);
      }
    } else {
      _presenceDocId = makeTabId();
    }
  } catch (err) {
    _presenceDocId = makeTabId();
  }
  writePresence();
  if (typeof setInterval !== "undefined") {
    _presenceTimer = setInterval(writePresence, PRESENCE_HEARTBEAT_MS);
  }
  if (typeof window !== "undefined") {
    window.addEventListener("pagehide", function () {
      if (_presenceTimer) clearInterval(_presenceTimer);
      removePresence();
    });
    window.addEventListener("beforeunload", function () {
      removePresence();
    });
  }
}

/**
 * Live-subscribe to the number of tabs currently on the site.
 * Callback receives the count of presence docs with lastSeenMs within
 * the last 90 seconds. The query re-runs every 30s so stale docs fall
 * out as time passes. Returns an unsubscribe function (no-op when
 * Firebase is not configured).
 */
export function subscribeLiveCount(callback) {
  let unsubscribe = function () {};
  let timer = null;
  if (!FIREBASE_READY) return unsubscribe;
  initFirebase().then(function (db) {
    if (!db) return;
    function runQuery() {
      try {
        unsubscribe();
      } catch (err) {
        /* ignore */
      }
      try {
        const q = _firestore.query(
          _firestore.collection(db, "presence"),
          _firestore.where("lastSeenMs", ">", Date.now() - PRESENCE_FRESH_MS)
        );
        unsubscribe = _firestore.onSnapshot(
          q,
          function (snap) {
            callback(snap.size);
          },
          function (err) {
            console.warn("[anvil-altar] Live count listener failed:", err);
          }
        );
      } catch (err) {
        console.warn("[anvil-altar] Live count listener failed:", err);
      }
    }
    runQuery();
    if (typeof setInterval !== "undefined") {
      timer = setInterval(runQuery, PRESENCE_HEARTBEAT_MS);
    }
  });
  return function () {
    if (timer) clearInterval(timer);
    unsubscribe();
  };
}

/* ------------------------------------------------------------------ */
/* Watchfire map                                                       */
/* ------------------------------------------------------------------ */

/**
 * Light a fire at a location. Stored as:
 *   { lat, lng, createdAt (server timestamp),
 *     expiresAt (client time + 24h), note? (optional, <= 120 chars) }
 * Returns the new document id. Throws only when Firebase is not
 * configured or the write fails — callers should catch and show a toast.
 */
export async function lightFire(opts) {
  const db = await initFirebase();
  if (!db) throw new Error("Firebase is not configured yet.");
  const lat = Number(opts.lat);
  const lng = Number(opts.lng);
  if (!isFinite(lat) || lat < -90 || lat > 90) throw new Error("Invalid latitude.");
  if (!isFinite(lng) || lng < -180 || lng > 180) throw new Error("Invalid longitude.");
  const note = typeof opts.note === "string" ? opts.note.trim().slice(0, 120) : "";
  const data = {
    lat: lat,
    lng: lng,
    createdAt: _firestore.serverTimestamp(),
    expiresAt: _firestore.Timestamp.fromMillis(Date.now() + FIRE_TTL_MS)
  };
  if (note) data.note = note;
  const ref = await _firestore.addDoc(_firestore.collection(db, "fires"), data);
  return ref.id;
}

/**
 * Live-subscribe to fires. Callback receives an array of live fires only
 * (expiresAt in the future), newest first:
 *   [{ id, lat, lng, note, expiresAtMs, createdAtMs }]
 * Filtering happens client-side so no composite Firestore index is needed.
 * Returns an unsubscribe function (no-op when Firebase is not configured).
 */
export function subscribeFires(callback) {
  let unsubscribe = function () {};
  if (!FIREBASE_READY) return unsubscribe;
  initFirebase().then(function (db) {
    if (!db) return;
    try {
      const q = _firestore.query(
        _firestore.collection(db, "fires"),
        _firestore.orderBy("createdAt", "desc"),
        _firestore.limit(500)
      );
      unsubscribe = _firestore.onSnapshot(
        q,
        function (snap) {
          const now = Date.now();
          const fires = [];
          snap.forEach(function (d) {
            const data = d.data();
            const expiresAtMs =
              data.expiresAt && typeof data.expiresAt.toMillis === "function"
                ? data.expiresAt.toMillis()
                : 0;
            if (expiresAtMs <= now) return; /* burnt out — leave it off the map */
            const createdAtMs =
              data.createdAt && typeof data.createdAt.toMillis === "function"
                ? data.createdAt.toMillis()
                : now;
            fires.push({
              id: d.id,
              lat: data.lat,
              lng: data.lng,
              note: typeof data.note === "string" ? data.note : "",
              expiresAtMs: expiresAtMs,
              createdAtMs: createdAtMs
            });
          });
          callback(fires);
        },
        function (err) {
          console.warn("[anvil-altar] Fire listener failed:", err);
        }
      );
    } catch (err) {
      console.warn("[anvil-altar] Fire listener failed:", err);
    }
  });
  return function () {
    unsubscribe();
  };
}

/* ------------------------------------------------------------------ */
/* Email signup ("Join the Fireteam")                                  */
/* ------------------------------------------------------------------ */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Save one email to the subscribers collection. Stored as:
 *   { email (trimmed + lowercased), createdAt (server timestamp),
 *     source (page path, e.g. "/dispatch/gideon-at-the-winepress/") }
 * Throws when Firebase is not configured, the email is invalid, or the
 * write fails (e.g. the Firestore rules for subscribers are not applied
 * yet) — callers should catch and show a message. Never throws on a
 * duplicate: Firestore allows the same email twice, and dedup happens
 * in the console on export.
 */
export async function subscribeEmail(email, source) {
  const db = await initFirebase();
  if (!db) throw new Error("Firebase is not configured yet.");
  const clean = typeof email === "string" ? email.trim().toLowerCase() : "";
  if (!EMAIL_RE.test(clean)) throw new Error("Enter a valid email address.");
  const data = {
    email: clean,
    createdAt: _firestore.serverTimestamp(),
    source:
      typeof source === "string" && source
        ? source.slice(0, 200)
        : "site"
  };
  const ref = await _firestore.addDoc(
    _firestore.collection(db, "subscribers"),
    data
  );
  return ref.id;
}
