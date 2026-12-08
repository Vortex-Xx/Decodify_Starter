import { afterEach, describe, expect, it } from 'vitest';
import {
  ASSIST_BEAM_SLOWDOWN,
  assistBeamTiming,
  assistGlitchSpeed,
  livesAfterHit,
  parseAssistFlag,
} from '@/logic/assist';
import { isOn } from '@/logic/pulse';
import { bus } from '@/core/EventBus';
import { assist } from '@/systems/Assist';
import { gameState } from '@/systems/GameState';

describe('assist rules', () => {
  it('off changes nothing', () => {
    const t = { period: 2400, on: 1200, offset: 0 };
    expect(assistBeamTiming(t, false)).toBe(t);
    expect(assistGlitchSpeed(80, false)).toBe(80);
    expect(livesAfterHit(3, false)).toBe(2);
    expect(livesAfterHit(0, false)).toBe(0);
  });

  it('slows beams by stretching only the OFF window', () => {
    const t = assistBeamTiming({ period: 2400, on: 1200, offset: 100 }, true);
    expect(t).toEqual({ period: Math.round(2400 * ASSIST_BEAM_SLOWDOWN), on: 1200, offset: 100 });
    const offMs = (p: { period: number; on: number }) => p.period - p.on;
    expect(offMs(t)).toBeGreaterThan(1200 * 2);
    // Still a real beam: ON at the start of its cycle, OFF after `on` ms.
    expect(isOn(0, t.period, t.on, 0)).toBe(true);
    expect(isOn(1300, t.period, t.on, 0)).toBe(false);
  });

  it('slows glitches and never takes a life', () => {
    expect(assistGlitchSpeed(100, true)).toBeLessThan(100);
    expect(livesAfterHit(1, true)).toBe(1);
  });

  it('parses the stored flag strictly', () => {
    expect(parseAssistFlag('1')).toBe(true);
    expect(parseAssistFlag('0')).toBe(false);
    expect(parseAssistFlag(null)).toBe(false);
    expect(parseAssistFlag('true')).toBe(false);
  });
});

describe('assist toggle + game state', () => {
  afterEach(() => assist.set(false));

  it('toggles, emits assist:changed, and works without localStorage', () => {
    const seen: boolean[] = [];
    const off = bus.on('assist:changed', ({ on }) => seen.push(on));
    expect(assist.enabled).toBe(false);
    expect(assist.toggle()).toBe(true);
    assist.set(true); // no-op, no event
    expect(assist.toggle()).toBe(false);
    off();
    expect(seen).toEqual([true, false]);
  });

  it('loseLife keeps lives with assist on', () => {
    gameState.startRun('1-1');
    assist.set(true);
    expect(gameState.loseLife()).toBe(true);
    expect(gameState.lives).toBe(3);
    assist.set(false);
    gameState.loseLife();
    expect(gameState.lives).toBe(2);
  });

  it('a fresh level starts unassisted', () => {
    gameState.startRun('1-1');
    expect(gameState.levelStats.assisted).toBe(false);
  });
});
