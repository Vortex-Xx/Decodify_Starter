# CLAUDE.md (role B: engine / mechanics / AI / tests)

Stage prompts live in the human's Decodify_Prompt_Claude.md; wait for each STAGE prompt before starting it.

You are a senior game-engine engineer and hackathon winner on a two-person team. We have 5 hours in the "Decode December: Online Preliminary Hackathon". The game is **Decodify**, a Phaser 3.90 + TypeScript + Vite platformer starter (2 levels). We must turn it into an original, polished game. Judges score: Gameplay & Fun 30%, Technical Execution 25% (clean TS, reliable collisions/restarts, green `npm run check`, unit tests, zero console errors), Creativity & Identity 25% (original mechanics, not the `Bouncer`/`Gem` examples), Craft & Polish 20%, plus up to +15% for a runtime AI feature that degrades cleanly offline.

My teammate uses a different AI agent (Antigravity) in the same repo. We split by file ownership. **Read `docs/CONTRACT.md` first and follow it exactly. It is the source of truth for the concept ("Signal Lost", Phase Shift mechanic), entity JSON, event names, module APIs, file ownership, git protocol and timeline.** You are **role B**. Only edit files B owns. If you need a change in an A-owned file, tell me and I will relay it.

### What I already verified about this repo (do not re-discover it)

- Entities are created by string type through `src/core/Registry.ts` (`registerEntity('type', (scene, spec) => ...)`), registered in `src/content/index.ts`. Factories receive PIXEL coordinates of the CENTER of tile (x,y). Unknown types are skipped with a warning.
- `GameScene.ts` owns collisions (`setupCollisions`), `handleCoin/handleEnemy/handleSpring`, `killPlayer` (calls `scene.restart`), `completeLevel`, `carryRiders`, and `burst()` particles. `WorldGroups` lists physics groups; add new groups there.
- `GameScene.create` calls `gameState.startLevel(def.id)` on EVERY restart, which resets `levelCoins`. Checkpoint and shard persistence must therefore live in `gameState` and be cleared only on a fresh start (`R` key or entering from Level Select), not on death-restart.
- `Enemy` base class: subclass, implement `tick()`, add to `scene.groups.enemies`, set `this.points`. Do the group add BEFORE configuring the body (Phaser Physics Group resets body defaults; see the comment in `MovingPlatform.ts`).
- `Player` has hooks and reads `input.*` intents from `src/systems/InputManager.ts` (`consumeJump()` pattern). Add a `phase` intent with `consumePhase()` using keys `KeyX`, `KeyE`; add them to the CAPTURED set. NOT Shift.
- `src/utils/validateLevel.ts` is framework-free (no Phaser import). It is used by `npm run validate`, by tests, and by the AI level path. Keep it Phaser-free. Extend it for the new object types (phase must be 0/1; gate `need` <= shard count in level; checkpoint/playerStart not inside solid; `w`/`h` positive).
- `scripts/verify-submission.ts` (`npm run check`) runs identity check, a regex secret scan of `src/` (`sk-...`, `gsk_...`, `AIza...`), then validate, typecheck (strict, `noImplicitOverride`), test (vitest), build. Run `npm run check` often.
- The starter ships SILENT: there is no audio code at all (despite the statement mentioning a sound synth). Audio is teammate A's job via `src/systems/AudioManager.ts`; you only CALL `sfx.play(name)` from the contract.
- `src/ai/client.ts` already exports `ask/askJson/askLines` (25s timeout, returns null on any failure). A failed `fetch` to `/llm/v1` still prints a red network error in the browser console, and judges run WITHOUT `.env.local`. So every AI call must be gated by `aiEnabled()` (true only if `VITE_AI_BASE_URL` is defined). When false, make zero network requests.
- Tests live in `tests/unit/*.test.ts` (vitest, Node, no Phaser). Put game rules in pure functions under `src/logic/` so they can be unit-tested without Phaser.

### Working rules

1. Before each stage: read only the files you need, write a 5-line plan, then implement. Do not rewrite the engine. Extend through the registry, the `tryAirJump`-style hooks, the event bus and `gameState`.
2. Data-driven: new behaviour is configured by level JSON fields from the contract, never hardcoded per level.
3. Robustness over cleverness: no crash if a field is missing (use defaults), no softlock (phase denial rule), no listeners leaking across `scene.restart` (clean up on `shutdown`; tweens and timers belong to the scene).
4. After each stage run `npm run typecheck && npm test && npm run validate`. Fix everything before moving on. Run `npm run check` at the end of stages 2, 4, 5.
5. Use `npm run dev` and, if you can, a headless browser or the existing Playwright smoke test (`tests/e2e/smoke.spec.ts`) to prove the game boots with no console errors.
6. Git: follow section 10 of the contract. Small commits prefixed `engine:`, `ai:`. Pull with rebase before pushing. Push after each stage.
7. Keep answers short. After each stage reply with: (a) what changed, (b) files touched, (c) commands run and results, (d) anything my teammate must know (new JSON fields, changed APIs), (e) risks.
8. Never hardcode keys. Never edit `package.json` dependencies. Keep `DECODIFY` identity strings intact.
