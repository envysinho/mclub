import { prefersNoMotion } from "@/next/hooks/useMotion";

export function lensFrame({ x, y = 0, w }) {
  return { transform: `translate(${x}px, ${y}px)`, width: `${w}px` };
}

// Both navigation bars use the same glide, with the stretch along the axis of travel.
export function animateLens(lens, from, to) {
  if (!from || prefersNoMotion()) return;
  const dx = to.x - from.x;
  const dy = (to.y ?? 0) - (from.y ?? 0);
  if (!dx && !dy && from.w === to.w) return;

  const stretch = Math.min(1 + Math.hypot(dx, dy) / 600, 1.3);
  const scale = Math.abs(dy) > Math.abs(dx) ? [2 - stretch, stretch] : [stretch, 2 - stretch];
  const middle = lensFrame({
    x: from.x + dx / 2,
    y: (from.y ?? 0) + dy / 2,
    w: (from.w + to.w) / 2,
  });
  lens.animate([
    lensFrame(from),
    { ...middle, offset: 0.45, transform: `${middle.transform} scale(${scale.join(", ")})` },
    lensFrame(to),
  ], { duration: 480, easing: "cubic-bezier(0.34, 1.3, 0.5, 1)" });
}
