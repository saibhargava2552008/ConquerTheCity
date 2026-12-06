/** Maximum simulation step (seconds). Larger gaps (tab switch, hitch) are clamped. */
export const MAX_FRAME_DT = 0.05
/** Minimum simulation step; non-positive or non-finite values collapse to 0. */
export const MIN_FRAME_DT = 0

/**
 * Clamp a frame delta (seconds) to [MIN_FRAME_DT, MAX_FRAME_DT].
 * NaN / ±Infinity / negative values return 0 so physics never integrates backwards.
 */
export function clampDelta(dt: number): number {
  if (!Number.isFinite(dt) || dt <= MIN_FRAME_DT) return 0
  return dt > MAX_FRAME_DT ? MAX_FRAME_DT : dt
}
