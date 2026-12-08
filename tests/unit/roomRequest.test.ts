import { afterEach, describe, expect, it, vi } from 'vitest';
import { generateChallengeRoom } from '@/ai/rooms';
import { getLevel } from '@/levels/worlds';
import { checkReachable } from '@/logic/reach';
import { decodeRoomRequest, roomNameFor } from '@/logic/roomRequest';
import { validateLevel } from '@/utils/validateLevel';

describe('decodeRoomRequest', () => {
  it('reads difficulty, theme, length and features from plain words', () => {
    const { params, tags } = decodeRoomRequest('A long, hard frost room with lots of phase blocks');
    expect(params).toMatchObject({ difficulty: 4, theme: 'frost', length: 84, phaseDensity: 0.75 });
    expect(tags).toEqual(expect.arrayContaining(['hard', 'frost', 'long', 'phase+']));
  });

  it('understands negatives before positives', () => {
    const { params } = decodeRoomRequest('easy night run, no enemies, no phase, no shards');
    expect(params).toMatchObject({
      difficulty: 1,
      theme: 'night',
      glitches: 0,
      phaseDensity: 0,
      shards: 0,
    });
  });

  it('an explicit "difficulty N" wins over words', () => {
    const { params, tags } = decodeRoomRequest('easy but difficulty 5 please');
    expect(params.difficulty).toBe(5);
    expect(tags).toContain('difficulty 5');
    expect(tags).not.toContain('easy');
  });

  it('extreme words beat plain ones', () => {
    expect(decodeRoomRequest('brutal hard glitch swarm').params).toMatchObject({
      difficulty: 5,
      glitches: 3,
    });
  });

  it('returns nothing for empty, unknown or non-string input', () => {
    expect(decodeRoomRequest('')).toEqual({ params: {}, tags: [] });
    expect(decodeRoomRequest('lorem ipsum')).toEqual({ params: {}, tags: [] });
    expect(decodeRoomRequest(42)).toEqual({ params: {}, tags: [] });
  });

  it('names rooms from theme and difficulty', () => {
    expect(roomNameFor('cave', 5)).toBe('Kernel Stack');
  });
});

describe('generateChallengeRoom with a typed request (offline)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('shapes the room from the request, with zero requests, and stays playable', async () => {
    vi.stubEnv('VITE_AI_BASE_URL', '');
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    const room = await generateChallengeRoom({ prompt: 'brutal cave with lots of phase' });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(room.source).toBe('preset');
    expect(room.tags).toEqual(expect.arrayContaining(['brutal', 'cave', 'phase+']));
    expect(room.name).toBe('Kernel Stack');

    const level = getLevel(room.levelId)!;
    expect(level.theme).toBe('cave');
    expect(level.hint).toContain('difficulty 5');
    expect(validateLevel(level, room.levelId).errors).toEqual([]);
    expect(checkReachable(level).goal).toBe(true);
    const oracle = level.objects?.find((o) => o.type === 'npc.oracle');
    expect(String((oracle?.lines as string[])[1])).toContain('[REQ] Decoded: ');
  });

  it('falls back to the keyword decoder when the AI call fails', async () => {
    vi.stubEnv('VITE_AI_BASE_URL', 'http://gateway.test/v1');
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('down'))));
    const room = await generateChallengeRoom({ prompt: 'easy meadow' });
    expect(room.source).toBe('preset');
    expect(getLevel(room.levelId)?.theme).toBe('meadow');
  });

  it('every decoded request builds a valid, solvable room', () => {
    const requests = [
      'short easy dusk',
      'long brutal frost glitch swarm shards',
      'medium night no phase',
      'hard cave no enemies no shards',
      'difficulty 3 meadow lots of flips',
    ];
    return Promise.all(
      requests.map(async (prompt) => {
        vi.stubEnv('VITE_AI_BASE_URL', '');
        const room = await generateChallengeRoom({ prompt });
        const level = getLevel(room.levelId)!;
        expect(validateLevel(level, room.levelId).errors).toEqual([]);
        expect(checkReachable(level).goal).toBe(true);
      }),
    );
  });
});
