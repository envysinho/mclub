// Which interface ("classic" | "next") the current session uses.
//
// Stored in sessionStorage on purpose: every new login starts again on the classic
// interface and shows the "try the new interface" prompt (product decision).
const UI_MODE_KEY = "gym.ui-mode";
const PROMO_SEEN_KEY = "gym.ui-promo-seen";

export const UI_MODES = { classic: "classic", next: "next" };

// The classic interface is retired for good at this moment (Lima, UTC-5). From then on every
// session opens the new interface and nothing offers a way back. The classic code stays in
// the repository (and in the archive/classic-interface branch).
export const CLASSIC_RETIRES_AT = Date.parse("2026-12-08T19:00:00-05:00");
export const CLASSIC_RETIRES_LABEL = "hoy a las 7:00 p. m.";

export function isClassicRetired() {
  return Date.now() >= CLASSIC_RETIRES_AT;
}

function read(key) {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, value);
  } catch {
    // Storage unavailable (private mode): fall back to defaults.
  }
}

export function getUiMode() {
  if (isClassicRetired()) return UI_MODES.next;
  return read(UI_MODE_KEY) === UI_MODES.next ? UI_MODES.next : UI_MODES.classic;
}

/** Switches interface. A full reload is required so only one stylesheet is ever loaded. */
export function switchUiMode(mode) {
  // Once the classic interface is retired, any "go back" lands on the new one.
  write(UI_MODE_KEY, isClassicRetired() ? UI_MODES.next : mode);
  write(PROMO_SEEN_KEY, "1");
  window.location.reload();
}

/** Called on every login/logout so each entry starts fresh on the classic interface. */
export function resetUiMode() {
  write(UI_MODE_KEY, null);
  write(PROMO_SEEN_KEY, null);
}

export function hasSeenUiPromo() {
  return read(PROMO_SEEN_KEY) === "1";
}

export function markUiPromoSeen() {
  write(PROMO_SEEN_KEY, "1");
}
