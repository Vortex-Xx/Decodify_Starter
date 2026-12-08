/**
 * Assist mode rules (accessibility). Pure, so they are unit-tested in Node.
 *
 * Assist keeps every puzzle intact (same levels, same Phase Shift rules) and
 * only removes pressure:
 *   - lives are never lost (deaths still respawn you at the checkpoint);
 *   - frost beams cycle slower: the OFF window grows, the ON time is unchanged;
 *   - glitches move slower.
 * Runs that used assist are marked on the Result screen and do not set a
 * best time.
 */

/** Beam period multiplier: same ON time, longer OFF window. */
export const ASSIST_BEAM_SLOWDOWN = 1.6;
/** Glitch speed multiplier. */
export const ASSIST_GLITCH_SPEED = 0.6;

export interface BeamTiming {
  period: number;
  on: number;
  offset: number;
}

/** Effective beam timing with assist on or off. */
export function assistBeamTiming(timing: BeamTiming, assist: boolean): BeamTiming {
  if (!assist) return timing;
  return { ...timing, period: Math.round(timing.period * ASSIST_BEAM_SLOWDOWN) };
}

/** Effective glitch speed with assist on or off. */
export function assistGlitchSpeed(speed: number, assist: boolean): number {
  return assist ? speed * ASSIST_GLITCH_SPEED : speed;
}

/** Lives after a hit: assist never takes one. */
export function livesAfterHit(lives: number, assist: boolean): number {
  return assist ? lives : Math.max(0, lives - 1);
}

/** Parse the stored flag (anything but "1" is off). */
export function parseAssistFlag(raw: string | null | undefined): boolean {
  return raw === '1';
}
