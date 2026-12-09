/** Lowercase without accents, so "maria" finds "María" and "jose" finds "José". */
export function normalizeSearch(value: unknown): string {
  return String(value ?? "")
    .toLocaleLowerCase("es")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}
