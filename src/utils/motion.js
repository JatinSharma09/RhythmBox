/**
 * Progressive rubber-band damping for touch drags (no hard wall stop).
 */
export function rubberBand(offset, limit = 72) {
  const sign = offset < 0 ? -1 : 1;
  const abs = Math.abs(offset);
  return sign * ((abs * limit) / (abs + limit));
}

export const EASE_OUT_BEZIER = [0.23, 1, 0.32, 1];
export const EASE_DRAWER_BEZIER = [0.32, 0.72, 0, 1];
export const EASE_EXIT_BEZIER = [0.4, 0, 1, 1];
