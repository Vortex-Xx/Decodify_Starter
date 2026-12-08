import type { Phase } from '@/types';

/**
 * Pure Phase Shift rules (docs/CONTRACT.md section 3). No Phaser here, so
 * these are unit-tested in plain Node.
 */

/** Axis-aligned rectangle in world pixels. */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A phase block's footprint and the phase it is solid in. */
export interface PhaseRect extends Rect {
  phase: Phase;
}

/**
 * Strict overlap test. `slack` shrinks `a` on every side so a player merely
 * touching a block (standing on it, pressed against it) does not count.
 */
export function rectsOverlap(a: Rect, b: Rect, slack = 0): boolean {
  return (
    a.x + slack < b.x + b.width &&
    a.x + a.width - slack > b.x &&
    a.y + slack < b.y + b.height &&
    a.y + a.height - slack > b.y
  );
}

export function otherPhase(phase: Phase): Phase {
  return phase === 0 ? 1 : 0;
}

/** Overlap slack in pixels: touching is fine, being inside is not. */
export const FLIP_SLACK = 1;

/**
 * Can the world flip into `target`? Denied when any block that would become
 * solid overlaps the player, which would crush or trap them (rule 3.2).
 */
export function canFlip(player: Rect, blocks: readonly PhaseRect[], target: Phase): boolean {
  return !blocks.some((block) => block.phase === target && rectsOverlap(player, block, FLIP_SLACK));
}

/** Coerce a level JSON value to a valid phase. Anything but 1 is phase 0. */
export function toPhase(value: unknown): Phase {
  return Number(value) === 1 ? 1 : 0;
}
