import { afterEach, describe, expect, it, vi } from 'vitest';
import { generateChallengeRoom } from '@/ai/rooms';
import { getLevel } from '@/levels/worlds';
import { checkReachable } from '@/logic/reach';
import { validateLevel } from '@/utils/validateLevel';

function reply(content: string): Response {
  return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });
}

function assertPlayable(levelId: string): void {
  const level = getLevel(levelId);
  expect(level).toBeDefined();
  expect(validateLevel(level, levelId).errors).toEqual([]);
  expect(checkReachable(level!).goal).toBe(true);
}

describe('generateChallengeRoom', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('offline: uses a preset, makes zero requests, registers a playable gen-N level', async () => {
    vi.stubEnv('VITE_AI_BASE_URL', '');
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    const room = await generateChallengeRoom({ prompt: 'anything' });
    expect(room.source).toBe('preset');
    expect(room.levelId).toMatch(/^gen-\d+$/);
    expect(fetchSpy).not.toHaveBeenCalled();
    assertPlayable(room.levelId);
  });

  it('AI on: the model picks params (even out-of-range ones) and the game clamps them', async () => {
    vi.stubEnv('VITE_AI_BASE_URL', 'http://gateway.test/v1');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        reply(
          '```json\n{"seed":12,"theme":"night","length":500,"difficulty":9,"phaseDensity":0.8,"glitches":2,"shards":3,"name":"Neon Vault"}\n```',
        ),
      ),
    );

    const room = await generateChallengeRoom({ prompt: 'hard night room' });
    expect(room.source).toBe('ai');
    const level = getLevel(room.levelId)!;
    expect(level.name).toBe('Neon Vault');
    expect(level.map[0].length).toBe(90);
    assertPlayable(room.levelId);
  });

  it('AI garbage or failure: falls back to a preset, never rejects', async () => {
    vi.stubEnv('VITE_AI_BASE_URL', 'http://gateway.test/v1');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => reply('sorry, I cannot do that')),
    );
    const a = await generateChallengeRoom();
    expect(a.source).toBe('preset');
    assertPlayable(a.levelId);

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new Error('down'))),
    );
    const b = await generateChallengeRoom();
    expect(b.source).toBe('preset');
    expect(b.levelId).not.toBe(a.levelId);
    assertPlayable(b.levelId);
  });
});
