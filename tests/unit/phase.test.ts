import { describe, expect, it } from 'vitest';
import { canFlip, otherPhase, rectsOverlap, toPhase, type PhaseRect } from '@/logic/phase';

const player = { x: 100, y: 100, width: 20, height: 28 };
const block = (x: number, y: number, phase: 0 | 1, w = 32, h = 32): PhaseRect => ({
  x,
  y,
  width: w,
  height: h,
  phase,
});

describe('rectsOverlap', () => {
  it('detects real overlap', () => {
    expect(rectsOverlap(player, block(110, 110, 0))).toBe(true);
  });

  it('ignores rects that only touch when slack is used', () => {
    // block directly under the player's feet
    expect(rectsOverlap(player, block(96, 128, 0), 1)).toBe(false);
    // block flush against the player's right side
    expect(rectsOverlap(player, block(120, 100, 0), 1)).toBe(false);
  });
});

describe('canFlip', () => {
  it('allows a flip when no target-phase block overlaps the player', () => {
    expect(canFlip(player, [block(300, 100, 1)], 1)).toBe(true);
  });

  it('denies a flip when a target-phase block would overlap the player', () => {
    expect(canFlip(player, [block(96, 96, 1)], 1)).toBe(false);
  });

  it('ignores overlapping blocks of the other phase', () => {
    expect(canFlip(player, [block(96, 96, 0)], 1)).toBe(true);
  });

  it('allows flipping while standing on a target-phase block', () => {
    expect(canFlip(player, [block(90, 128, 1, 96, 32)], 1)).toBe(true);
  });

  it('allows a flip with no blocks at all', () => {
    expect(canFlip(player, [], 0)).toBe(true);
  });
});

describe('phase helpers', () => {
  it('flips between 0 and 1', () => {
    expect(otherPhase(0)).toBe(1);
    expect(otherPhase(1)).toBe(0);
  });

  it('coerces JSON values to a phase', () => {
    expect(toPhase(1)).toBe(1);
    expect(toPhase('1')).toBe(1);
    expect(toPhase(0)).toBe(0);
    expect(toPhase(undefined)).toBe(0);
    expect(toPhase(7)).toBe(0);
  });
});
