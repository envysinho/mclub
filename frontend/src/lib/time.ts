// Small date helpers for the support chat and presence ("Visto hace 5 min").

const clockFormatter = new Intl.DateTimeFormat("es-PE", { hour: "numeric", minute: "2-digit", hour12: true });
const dayFormatter = new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "short" });

/** Anything `new Date()` accepts: an ISO string from the API, a timestamp or a Date. */
export type DateInput = string | number | Date | null;

/** A missing value reads as the epoch, like `new Date(null)` always did. */
function toDate(value: DateInput): Date {
  return new Date(value ?? 0);
}

function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** "10:32 a. m." */
export function clockTime(value: DateInput): string {
  return clockFormatter.format(toDate(value)).replace(/\./g, "").replace(/\s+/g, " ");
}

/** "Hoy", "Ayer" or "9 dic". */
export function dayLabel(value: DateInput): string {
  const date = toDate(value);
  const now = new Date();
  if (sameDay(date, now)) return "Hoy";
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(date, yesterday)) return "Ayer";
  return dayFormatter.format(date).replace(/\./g, "");
}

/** Inbox timestamp: the time today, otherwise the day. */
export function shortStamp(value: DateInput): string {
  return sameDay(toDate(value), new Date()) ? clockTime(value) : dayLabel(value);
}

export function isSameDay(a: DateInput, b: DateInput): boolean {
  return sameDay(toDate(a), toDate(b));
}

/** "hace un momento", "hace 5 min", "hace 3 h", then the day. */
export function timeAgo(value: DateInput): string {
  const seconds = Math.max(0, Math.round((Date.now() - toDate(value).getTime()) / 1000));
  if (seconds < 90) return "hace un momento";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;
  return `el ${dayLabel(value).toLowerCase()}`;
}

/** What to show next to a user in the team list: online now, or when they were last seen. */
export function presenceLabel(
  presence: { active?: boolean; lastSeenAt?: string | null } | null | undefined
): { online: boolean; text: string } | null {
  if (!presence) return null;
  if (presence.active) return { online: true, text: "En línea" };
  if (!presence.lastSeenAt) return { online: false, text: "Sin actividad reciente" };
  return { online: false, text: `Visto ${timeAgo(presence.lastSeenAt)}` };
}
