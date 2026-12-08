// Which interface ("classic" | "next") the current session uses.
//
// Stored in sessionStorage on purpose: every new login starts again on the classic
// interface and shows the "try the new interface" prompt (product decision).
const UI_MODE_KEY = "gym.ui-mode";
const PROMO_SEEN_KEY = "gym.ui-promo-seen";

export const UI_MODES = { classic: "classic", next: "next" };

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
  return read(UI_MODE_KEY) === UI_MODES.next ? UI_MODES.next : UI_MODES.classic;
}

/** Switches interface. A full reload is required so only one stylesheet is ever loaded. */
export function switchUiMode(mode) {
  write(UI_MODE_KEY, mode);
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
