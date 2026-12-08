import { describe, expect, it } from 'vitest';
import { PULSE_TELEGRAPH_MS, isOn, isTelegraphing, pulseParams } from '@/logic/pulse';
import { GLITCH_CYCLE_MS, GLITCH_MOVE_MS, glitchMoving, glitchParams } from '@/logic/glitch';

describe('pulse timing (period 2400, on 1200)', () => {
  const P = 2400;
  const ON = 1200;

  it('is ON at the start of each cycle and OFF after `on` ms', () => {
    expect(isOn(0, P, ON)).toBe(true);
    expect(isOn(1199, P, ON)).toBe(true);
    expect(isOn(1200, P, ON)).toBe(false);
    expect(isOn(2399, P, ON)).toBe(false);
    expect(isOn(2400, P, ON)).toBe(true);
  });

  it('telegraphs for 400 ms right before turning ON, never while ON', () => {
    expect(isTelegraphing(P - PULSE_TELEGRAPH_MS - 1, P, ON)).toBe(false);
    expect(isTelegraphing(P - PULSE_TELEGRAPH_MS, P, ON)).toBe(true);
    expect(isTelegraphing(P - 1, P, ON)).toBe(true);
    expect(isTelegraphing(100, P, ON)).toBe(false);
  });

  it('shifts the whole pattern by offset', () => {
    expect(isOn(500, P, ON, 600)).toBe(false);
    expect(isOn(600, P, ON, 600)).toBe(true);
    expect(isOn(-100, P, ON)).toBe(false); // negative time wraps safely
  });

  it('handles always-on, never-on and short off windows', () => {
    expect(isOn(5000, 1000, 1000)).toBe(true);
    expect(isTelegraphing(5000, 1000, 1000)).toBe(false);
    expect(isOn(5000, 1000, 0)).toBe(false);
    // off window of 200 ms: telegraph covers it all, but never overlaps ON
    expect(isTelegraphing(850, 1000, 800)).toBe(true);
    expect(isTelegraphing(799, 1000, 800)).toBe(false);
  });

  it('coerces bad JSON to safe defaults', () => {
    expect(pulseParams({})).toEqual({ period: 2400, on: 1200, offset: 0 });
    expect(pulseParams({ period: 'x', on: 99999, offset: null })).toEqual({
      period: 2400,
      on: 2400,
      offset: 0,
    });
    expect(pulseParams({ period: 50 }).period).toBe(2400);
  });
});

describe('glitch stutter timing', () => {
  it('moves then freezes each cycle', () => {
    expect(glitchMoving(0)).toBe(true);
    expect(glitchMoving(GLITCH_MOVE_MS - 1)).toBe(true);
    expect(glitchMoving(GLITCH_MOVE_MS)).toBe(false);
    expect(glitchMoving(GLITCH_CYCLE_MS)).toBe(true);
  });

  it('coerces bad JSON to safe defaults', () => {
    expect(glitchParams({})).toEqual({ range: 4, speed: 70, axis: 'x' });
    expect(glitchParams({ range: -2, speed: 'fast', axis: 'z' })).toEqual({
      range: 4,
      speed: 70,
      axis: 'x',
    });
    expect(glitchParams({ axis: 'y', range: 6 }).axis).toBe('y');
  });
});
