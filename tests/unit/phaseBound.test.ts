import { describe, expect, it } from 'vitest';
import { initialBound, isLive, parseBoundPhase, stepBound } from '@/logic/phaseBound';

describe('parseBoundPhase', () => {
  it('binds only to 0 or 1', () => {
    expect(parseBoundPhase(0)).toBe(0);
    expect(parseBoundPhase(1)).toBe(1);
    expect(parseBoundPhase(undefined)).toBeNull();
    expect(parseBoundPhase('1')).toBeNull();
    expect(parseBoundPhase(2)).toBeNull();
  });
});

describe('phase-bound hazards', () => {
  it('unbound hazards are always live (old levels unchanged)', () => {
    let s = initialBound(null, 0);
    expect(isLive(s)).toBe(true);
    s = stepBound(null, 1, true, s);
    expect(isLive(s)).toBe(true);
  });

  it('a bound hazard is a ghost outside its phase', () => {
    const s = initialBound(1, 0);
    expect(isLive(s)).toBe(false);
    expect(isLive(stepBound(1, 0, true, s))).toBe(false);
  });

  it('arms when the world enters its phase away from the player', () => {
    const s = stepBound(1, 1, false, initialBound(1, 0));
    expect(isLive(s)).toBe(true);
  });

  it('never kills when the player flips into it: grace until clear', () => {
    let s = initialBound(1, 0);
    s = stepBound(1, 1, true, s); // flipped while touching it
    expect(isLive(s)).toBe(false);
    s = stepBound(1, 1, true, s); // still touching: still harmless
    expect(isLive(s)).toBe(false);
    s = stepBound(1, 1, false, s); // player moved clear: now armed
    expect(isLive(s)).toBe(true);
    s = stepBound(1, 1, true, s); // touching an armed hazard hurts
    expect(isLive(s)).toBe(true);
  });

  it('walking into an already-live hazard gets no grace', () => {
    let s = initialBound(0, 0);
    s = stepBound(0, 0, true, s);
    expect(isLive(s)).toBe(true);
  });

  it('flipping away ends grace', () => {
    let s = stepBound(1, 1, true, initialBound(1, 0));
    s = stepBound(1, 0, true, s);
    expect(s).toEqual({ inPhase: false, grace: false });
  });
});
