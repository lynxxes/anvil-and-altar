/* ============================================================================
   Anvil & Altar — email signup ("Join the Fireteam")
   ----------------------------------------------------------------------------
   Wires every [data-signup-form] on the page (homepage section, article
   reader template, static dispatch pages). Each form needs:
     - an <input data-signup-email type="email">
     - a submit <button>
     - a <p data-signup-message> for success / error text
   On submit: validate the email client-side, then save it to the
   subscribers collection via subscribeEmail() (firebase-app.js) with the
   current page path as the source. On success the form is replaced by a
   confirmation line. When Firebase is not configured yet, the form shows
   a "not live yet" note instead of failing silently.
   ========================================================================== */

import { FIREBASE_READY, subscribeEmail } from "./firebase-app.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function showMessage(form, text, isError) {
  /* The message line sits next to the form (a sibling inside the same
     card), not inside it — look there as well as inside the form. */
  const msg =
    form.querySelector("[data-signup-message]") ||
    (form.parentElement &&
      form.parentElement.querySelector("[data-signup-message]"));
  if (!msg) return;
  msg.textContent = text;
  msg.classList.remove("hidden");
  msg.classList.toggle("text-amber-400", !isError);
  msg.classList.toggle("text-red-400", !!isError);
}

function wireForm(form) {
  const input = form.querySelector("[data-signup-email]");
  const button = form.querySelector('button[type="submit"]');
  if (!input || !button) return;
  form.addEventListener("submit", async function (event) {
    event.preventDefault();
    const email = input.value.trim();
    if (!EMAIL_RE.test(email)) {
      showMessage(form, "That email doesn't look right — try again.", true);
      input.focus();
      return;
    }
    if (!FIREBASE_READY) {
      showMessage(
        form,
        "Signups aren't live yet — check back soon.",
        true
      );
      return;
    }
    button.disabled = true;
    button.textContent = "Joining…";
    try {
      await subscribeEmail(
        email,
        typeof window !== "undefined" ? window.location.pathname : "site"
      );
      form.querySelectorAll("input, button").forEach(function (el) {
        el.classList.add("hidden");
      });
      showMessage(
        form,
        "You're on the wall. First dispatch lands Monday.",
        false
      );
    } catch (err) {
      console.warn("[anvil-altar] Email signup failed:", err);
      showMessage(
        form,
        "Couldn't save that — try again in a minute.",
        true
      );
      button.disabled = false;
      button.textContent = "Join";
    }
  });
}

document.querySelectorAll("[data-signup-form]").forEach(wireForm);
