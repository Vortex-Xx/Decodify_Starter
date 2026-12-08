import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearOracleCache,
  oraclePrompt,
  requestOracleLines,
  type OracleContext,
} from '@/ai/oracle';

const ctx: OracleContext = {
  levelId: '2-2',
  levelName: 'Packet Loss',
  theme: 'night',
  tier: 1,
  cause: 'pulse',
  deaths: 3,
  phaseUses: 4,
  reference: ['[WARN] Beam burns logged.'],
};

function reply(content: string): Response {
  return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });
}

describe('Oracle AI hints', () => {
  beforeEach(() => clearOracleCache());
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('makes zero network requests when AI is off', async () => {
    vi.stubEnv('VITE_AI_BASE_URL', '');
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    expect(await requestOracleLines(ctx)).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('sanitises model output and caches it per level/tier/cause', async () => {
    vi.stubEnv('VITE_AI_BASE_URL', 'http://gateway.test/v1');
    const fetchSpy = vi.fn(async () =>
      reply('1. "[WARN] Beams flicker first"\n2. **[TIP]** Wait\n3. [FIX] Go\n4. extra'),
    );
    vi.stubGlobal('fetch', fetchSpy);

    const first = await requestOracleLines(ctx);
    expect(first).toEqual(['[WARN] Beams flicker first', '[TIP] Wait', '[FIX] Go']);
    expect(await requestOracleLines(ctx)).toEqual(first);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('shares one request between simultaneous callers', async () => {
    vi.stubEnv('VITE_AI_BASE_URL', 'http://gateway.test/v1');
    const fetchSpy = vi.fn(async () => reply('[INFO] One'));
    vi.stubGlobal('fetch', fetchSpy);

    await Promise.all([requestOracleLines(ctx), requestOracleLines(ctx)]);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('resolves null (never rejects) on gateway failure or empty output', async () => {
    vi.stubEnv('VITE_AI_BASE_URL', 'http://gateway.test/v1');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new Error('down'))),
    );
    await expect(requestOracleLines(ctx)).resolves.toBeNull();

    clearOracleCache();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => reply('```\n\n```')),
    );
    await expect(requestOracleLines(ctx)).resolves.toBeNull();
  });

  it('gives the model the level context', () => {
    const prompt = oraclePrompt(ctx);
    expect(prompt).toContain('Packet Loss');
    expect(prompt).toContain('pulse');
    expect(prompt).toContain('specific hint');
  });
});
