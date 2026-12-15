export type EasingCurve = "linear" | "quad-out" | "sine-in-out";

/** Normalized lifetime progress. Each curve maps [0, 1] onto [0, 1]. */
export function ease(curve: EasingCurve, progress: number): number {
  const t = Math.max(0, Math.min(1, progress));
  if (curve === "quad-out") return 1 - (1 - t) ** 2;
  if (curve === "sine-in-out") return (1 - Math.cos(Math.PI * t)) / 2;
  return t;
}

export function interpolate(
  from: number,
  to: number,
  progress: number,
  curve: EasingCurve = "linear",
): number {
  return from + (to - from) * ease(curve, progress);
}
