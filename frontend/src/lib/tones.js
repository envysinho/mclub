// Tonal surfaces (light → dark) used by highlight cards. Colors live in global.css (--tone-*).
export const TONE_CLASSES = {
  1: "bg-tone-1 text-tone-1-foreground",
  2: "bg-tone-2 text-tone-2-foreground",
  3: "bg-tone-3 text-tone-3-foreground",
  4: "bg-tone-4 text-tone-4-foreground",
};

export function isDarkTone(tone) {
  return tone >= 3;
}

/** Cycles 1→4 so a list of cards reads as a light-to-dark ramp. */
export function toneForIndex(index) {
  return (index % 4) + 1;
}
