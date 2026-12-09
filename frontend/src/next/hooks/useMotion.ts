import { useEffect } from "react";

const STORAGE_KEY = "gym-motion";

/** True when the user turned animations off in Perfil (this device only). */
export function isMotionOff(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === "off";
  } catch {
    return false;
  }
}

export function applyMotion(off: boolean): void {
  if (off) document.documentElement.setAttribute("data-motion", "off");
  else document.documentElement.removeAttribute("data-motion");
}

export function setMotionOff(off: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEY, off ? "off" : "on");
  } catch {
    // Ignore storage failures (private mode, etc.).
  }
  applyMotion(off);
}

/** True when animations should be skipped: the user's choice or the system's reduce-motion. */
export function prefersNoMotion(): boolean {
  return isMotionOff() || (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);
}

const NAV_KEY = "gym-nav-style";

/** "Barra superior" (Perfil): floating top bar instead of the sidebar on wide screens. */
export function isTopNav(): boolean {
  try {
    return localStorage.getItem(NAV_KEY) === "top";
  } catch {
    return false;
  }
}

function applyTopNav(on: boolean): void {
  if (on) document.documentElement.setAttribute("data-nav", "top");
  else document.documentElement.removeAttribute("data-nav");
}

export function setTopNav(on: boolean): void {
  try {
    localStorage.setItem(NAV_KEY, on ? "top" : "side");
  } catch {
    // Ignore storage failures (private mode, etc.).
  }
  applyTopNav(on);
}

/** Applies the saved choices (animations, bar style) while the new interface is mounted. */
export function useMotionPreference() {
  useEffect(() => {
    applyMotion(isMotionOff());
    applyTopNav(isTopNav());
    return () => {
      applyMotion(false);
      applyTopNav(false);
    };
  }, []);
}
