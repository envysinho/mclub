import { useEffect, useState } from "react";

const STORAGE_KEY = "gym-accent";

/** App colors the user can pick in Perfil. The values live in global.css ([data-accent]). */
export const ACCENTS = [
  { id: "purple", label: "Morado", swatch: "#8944ab" },
  { id: "blue", label: "Azul", swatch: "#0066d6" },
  { id: "green", label: "Verde", swatch: "#248a3d" },
  { id: "orange", label: "Naranja", swatch: "#c93400" },
  { id: "pink", label: "Rosa", swatch: "#d30f45" },
  { id: "indigo", label: "Índigo", swatch: "#3634a3" },
];

export function getStoredAccent() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return ACCENTS.some((accent) => accent.id === stored) ? stored : "purple";
  } catch {
    return "purple";
  }
}

export function applyAccent(id) {
  const root = document.documentElement;
  if (!id || id === "purple") root.removeAttribute("data-accent");
  else root.setAttribute("data-accent", id);
}

/** Applies the saved color while the new interface is mounted (the classic one keeps its own). */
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

export function setAccent(id) {
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // Ignore storage failures (private mode, etc.).
  }
  applyAccent(id);
  window.dispatchEvent(new Event("gym-accent-change"));
}
