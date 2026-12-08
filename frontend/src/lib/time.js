// Small date helpers for the support chat and presence ("Visto hace 5 min").

const clockFormatter = new Intl.DateTimeFormat("es-PE", { hour: "numeric", minute: "2-digit", hour12: true });
const dayFormatter = new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "short" });

function sameDay(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** "10:32 a. m." */
export function clockTime(value) {
  return clockFormatter.format(new Date(value)).replace(/\./g, "").replace(/\s+/g, " ");
}

/** "Hoy", "Ayer" or "9 dic". */
export function dayLabel(value) {
  const date = new Date(value);
  const now = new Date();
  if (sameDay(date, now)) return "Hoy";
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(date, yesterday)) return "Ayer";
  return dayFormatter.format(date).replace(/\./g, "");
}

/** Inbox timestamp: the time today, otherwise the day. */
export function shortStamp(value) {
  return sameDay(new Date(value), new Date()) ? clockTime(value) : dayLabel(value);
}

export function isSameDay(a, b) {
  return sameDay(new Date(a), new Date(b));
}

/** "hace un momento", "hace 5 min", "hace 3 h", then the day. */
export function timeAgo(value) {
  const seconds = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 90) return "hace un momento";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;
  return `el ${dayLabel(value).toLowerCase()}`;
}

/** What to show next to a user in the team list: online now, or when they were last seen. */
export function presenceLabel(presence) {
  if (!presence) return null;
  if (presence.active) return { online: true, text: "En línea" };
  if (!presence.lastSeenAt) return { online: false, text: "Sin actividad reciente" };
  return { online: false, text: `Visto ${timeAgo(presence.lastSeenAt)}` };
}
