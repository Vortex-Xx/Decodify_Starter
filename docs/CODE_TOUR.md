# Code Tour (5 minutes)

**Decodify: Signal Lost.** You can flip the whole world between phase 0 and phase 1 (X or E). Blocks that are solid in one phase are ghosts in the other. Everything is data-driven from level JSON, and every game rule is a pure, unit-tested function.

## The 6 files to read

1. [`src/logic/phase.ts`](../src/logic/phase.ts): the Phase Shift rule as pure functions. `canFlip` refuses a flip that would put you inside a block, so you can never get stuck.
2. [`src/systems/PhaseSystem.ts`](../src/systems/PhaseSystem.ts): applies a flip to every `block.phase` body, then plays the denial or success feedback.
3. [`src/systems/GameState.ts`](../src/systems/GameState.ts): fresh start vs death respawn.
   - On death, your checkpoint, shards, stats and Oracle death count are kept.
   - Pressing `R`, picking from Level Select, or moving to the next level clears them.
4. [`src/scenes/GameScene.ts`](../src/scenes/GameScene.ts): collisions, checkpoints, shards and firewall gates, deaths with a cause, and the timed stats that feed the Result screen.
5. [`src/utils/validateLevel.ts`](../src/utils/validateLevel.ts): a Phaser-free level validator, used by `npm run validate`, by the tests and by the AI path.
   - Phase must be 0 or 1.
   - A gate's `need` must be no more than the shards in the level.
   - No spawn point may sit inside a block.
6. [`src/ai/rooms.ts`](../src/ai/rooms.ts), with [`logic/roomGen.ts`](../src/logic/roomGen.ts) and [`logic/reach.ts`](../src/logic/reach.ts): the Challenge Room generator (`G` on Level Select).
   - The AI picks only the room parameters; the code builds geometry that is solvable by construction.
   - A test re-checks 1,500 generated rooms with a reachability search.
   - The adaptive Oracle hints follow the same pattern: [`ai/oracle.ts`](../src/ai/oracle.ts) + [`logic/hints.ts`](../src/logic/hints.ts).

Tests: `tests/unit/*.test.ts` (92 tests, Node, no Phaser). Gate: `npm run check`.

## Proof that it works offline

1. Make sure there is no `.env.local`, so `VITE_AI_BASE_URL` is undefined.
2. Run `npm run dev` and open DevTools (Console and Network).
3. Play any World 2 level and die 3 times. The Oracle (`!` marker) switches to authored, cause-specific hints.
4. On Level Select, press `G`. A preset Challenge Room is built, validated and playable.
5. Expected: zero console errors, zero `/llm` requests, and no "AI" badge.
   - `aiEnabled()` in [`src/ai/client.ts`](../src/ai/client.ts) is false, so no request is ever made.
   - The unit test `tests/unit/aiClient.test.ts` asserts that `fetch` is never called.
6. With a gateway (see [`docs/AI.md`](AI.md)), the same Oracle shows an "AI" badge and `G` shows "(AI)". If any call fails, it silently falls back.
