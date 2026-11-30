/* ============================================================================
   Anvil & Altar — Firebase configuration
   ----------------------------------------------------------------------------
   HOW TO ACTIVATE
   1. In the Firebase console (console.firebase.google.com), open the project
      and go to Project settings > Your apps > Web app. Copy the config object.
   2. Paste each value below, replacing the "PASTE_HERE" strings.
   3. Set ANVIL_ALTAR_FIREBASE_READY to true.
   4. In Firestore, apply the rules in firestore.rules (site root) and make
      sure the database exists. No document seeding is needed: the visitor
      counter creates stats/visitors on the first visit automatically.

   UNTIL THEN
   ANVIL_ALTAR_FIREBASE_READY stays false and every Firebase feature on the
   site (visitor counter, fire map) stays silent — no console errors, no
   broken UI, the counter simply stays hidden and the map shows a notice.
   ========================================================================== */

window.ANVIL_ALTAR_FIREBASE_CONFIG = {
  apiKey: "AIzaSyBNMJUsugkMa-oDI4vsc2_L0UBAhFLmLaM",
  authDomain: "fire-13bb5.firebaseapp.com",
  projectId: "fire-13bb5",
  storageBucket: "fire-13bb5.firebasestorage.app",
  messagingSenderId: "538885278144",
  appId: "1:538885278144:web:0f9454b8653bd32604e025"
};

/* Flip to true only after real values are pasted above. */
window.ANVIL_ALTAR_FIREBASE_READY = true;
