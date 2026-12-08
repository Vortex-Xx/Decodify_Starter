import type { Phase } from '@/types';

/**
 * Phase-bound hazards (`enemy.glitch` / `hazard.pulse` with an optional
 * `phase: 0|1`). A bound hazard is real only while the world is in its phase;
 * in the other phase it is a harmless ghost. Unbound hazards (no `phase`) are
 * always real, so old levels behave exactly as before.
 *
 * Fairness rule: flipping INTO a hazard's phase while touching it never kills.
 * The hazard materialises in "grace" (still harmless) and only arms once the
 * player is clear of it. Pure, so it is unit-tested without Phaser.
 */

/** Tint for phase-bound hazards: cyan = 0, orange = 1 (matches phase blocks). */
export const PHASE_TINT: Record<Phase, number> = { 0: 0x3fe0ff, 1: 0xff9f3f };

/** `phase` field from level JSON: 0 or 1 binds the hazard, anything else = unbound. */
export function parseBoundPhase(value: unknown): Phase | null {
  return value === 0 || value === 1 ? value : null;
}

export interface BoundState {
  /** World phase matches (or the hazard is unbound). */
  inPhase: boolean;
  /** Just materialised on top of the player: harmless until they are clear. */
  grace: boolean;
}

export function initialBound(bound: Phase | null, world: Phase): BoundState {
  return { inPhase: bound === null || bound === world, grace: false };
}

/** Advance one frame. `overlapping` = the player touches the hazard now. */
export function stepBound(
  bound: Phase | null,
  world: Phase,
  overlapping: boolean,
  prev: BoundState,
): BoundState {
  const inPhase = bound === null || bound === world;
  const entered = inPhase && !prev.inPhase;
  return { inPhase, grace: inPhase && overlapping && (prev.grace || entered) };
}

/** Can the hazard hurt the player right now? */
export function isLive(state: BoundState): boolean {
  return state.inPhase && !state.grace;
}
