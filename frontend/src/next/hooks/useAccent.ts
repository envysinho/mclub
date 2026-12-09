import { useEffect, useState } from "react";

const STORAGE_KEY = "gym-accent";
/** The color of the login: used until someone picks another one in Perfil. */
const DEFAULT_ACCENT = "green";

/** App colors the user can pick in Perfil. The values live in global.css ([data-accent]). */
export const ACCENTS = [
  { id: "green", label: "Verde", swatch: "#0f7a4f" },
  { id: "ios-green", label: "Verde iOS", swatch: "#248a3d" },
  { id: "purple", label: "Morado", swatch: "#8944ab" },
  { id: "blue", label: "Azul", swatch: "#0066d6" },
  { id: "orange", label: "Naranja", swatch: "#c93400" },
  { id: "pink", label: "Rosa", swatch: "#d30f45" },
  { id: "indigo", label: "Índigo", swatch: "#3634a3" },
];

export function getStoredAccent() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return ACCENTS.some((accent) => accent.id === stored) ? stored : DEFAULT_ACCENT;
  } catch {
    return DEFAULT_ACCENT;
  }
}

export function applyAccent(id: string | null | undefined): void {
  const root = document.documentElement;
  if (!id || id === DEFAULT_ACCENT) root.removeAttribute("data-accent");
  else root.setAttribute("data-accent", id);
}

/** Applies the saved color of the app. */
export function useAccent() {
  const [accent, setAccentState] = useState(getStoredAccent);

  useEffect(() => {
    applyAccent(accent);
    return () => applyAccent(null);
  }, [accent]);

  // Other parts of the app (Perfil) change the color through this event.
  useEffect(() => {
    const onChange = () => setAccentState(getStoredAccent());
    window.addEventListener("gym-accent-change", onChange);
    return () => window.removeEventListener("gym-accent-change", onChange);
  }, []);

  return accent;
}

export function setAccent(id: string): void {
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // Ignore storage failures (private mode, etc.).
  }
  applyAccent(id);
  window.dispatchEvent(new Event("gym-accent-change"));
}
