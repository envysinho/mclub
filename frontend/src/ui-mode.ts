// Which interface ("classic" | "next") the current session uses.
//
// Stored in sessionStorage: the new interface is the default, and choosing the classic one
// lasts until logout/login (or until the user switches back).
const UI_MODE_KEY = "gym.ui-mode";
const PROMO_SEEN_KEY = "gym.ui-promo-seen";

export const UI_MODES = { classic: "classic", next: "next" } as const;
export type UiMode = (typeof UI_MODES)[keyof typeof UI_MODES];

function read(key: string): string | null {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null) {
  try {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, value);
  } catch {
    // Storage unavailable (private mode): fall back to defaults.
  }
}

export function getUiMode(): UiMode {
  return read(UI_MODE_KEY) === UI_MODES.classic ? UI_MODES.classic : UI_MODES.next;
}

/** Switches interface. A full reload is required so only one stylesheet is ever loaded. */
export function switchUiMode(mode: UiMode) {
  write(UI_MODE_KEY, mode);
  write(PROMO_SEEN_KEY, "1");
  window.location.reload();
}

/** Called on every login/logout so each entry starts fresh on the new interface. */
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
