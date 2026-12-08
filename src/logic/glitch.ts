/**
 * Pure timing and parameters for `enemy.glitch` (docs/CONTRACT.md section 4).
 * A glitch stutters: moves for MOVE_MS, then freezes (and flickers) for FREEZE_MS.
 */

export const GLITCH_MOVE_MS = 350;
export const GLITCH_FREEZE_MS = 250;
export const GLITCH_CYCLE_MS = GLITCH_MOVE_MS + GLITCH_FREEZE_MS;
export const GLITCH_POINTS = 150;

export interface GlitchParams {
  /** Patrol length in tiles, centred on the spawn tile. */
  range: number;
  /** Speed while moving, px/s. */
  speed: number;
  axis: 'x' | 'y';
}

/** Is the glitch in its moving window at time `t` (ms)? */
export function glitchMoving(t: number, offset = 0): boolean {
  const local = (((t + offset) % GLITCH_CYCLE_MS) + GLITCH_CYCLE_MS) % GLITCH_CYCLE_MS;
  return local < GLITCH_MOVE_MS;
}

/** Coerce level JSON into safe glitch parameters (never throws). */
export function glitchParams(spec: Record<string, unknown>): GlitchParams {
  const range = Number(spec.range ?? 4);
  const speed = Number(spec.speed ?? 70);
  return {
    range: Number.isFinite(range) && range > 0 ? Math.min(range, 40) : 4,
    speed: Number.isFinite(speed) && speed > 0 ? Math.min(speed, 400) : 70,
    axis: spec.axis === 'y' ? 'y' : 'x',
  };
}
