import { afterEach, describe, expect, it, vi } from 'vitest';
import { aiEnabled, ask, askJson, askLines } from '@/ai/client';

const isObject = (v: unknown): v is object => typeof v === 'object' && v !== null;

describe('AI client gating', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('is disabled when VITE_AI_BASE_URL is unset', () => {
    vi.stubEnv('VITE_AI_BASE_URL', '');
    expect(aiEnabled()).toBe(false);
  });

  it('makes zero network requests when disabled', async () => {
    vi.stubEnv('VITE_AI_BASE_URL', '');
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    expect(await ask('hello')).toBeNull();
    expect(await askLines('hello')).toBeNull();
    expect(await askJson('hello', isObject)).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('is enabled and calls the gateway when VITE_AI_BASE_URL is set', async () => {
    vi.stubEnv('VITE_AI_BASE_URL', 'http://gateway.test/v1');
    const fetchSpy = vi.fn(
      async () =>
        new Response(JSON.stringify({ choices: [{ message: { content: ' hi ' } }] }), {
          status: 200,
        }),
    );
    vi.stubGlobal('fetch', fetchSpy);

    expect(aiEnabled()).toBe(true);
    expect(await ask('hello')).toBe('hi');
    expect(fetchSpy).toHaveBeenCalledWith(
      'http://gateway.test/v1/chat/completions',
      expect.anything(),
    );
  });

  it('returns null instead of throwing when the gateway fails', async () => {
    vi.stubEnv('VITE_AI_BASE_URL', 'http://gateway.test/v1');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new Error('offline'))),
    );
    expect(await ask('hello')).toBeNull();
  });
});
