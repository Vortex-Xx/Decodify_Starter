# Decodify Team Contract v1 (save as `docs/CONTRACT.md` and commit BEFORE either agent starts)

Two people, two AI agents, one repo. This file is the glue. If something here conflicts with a prompt, this file wins.
Roles: **B = Claude teammate (engine / mechanics / AI / tests)**, **A = Antigravity teammate (levels / art / audio / UI / README)**.

---

## 1. Game concept: "Decodify: Signal Lost"

Winter has corrupted the signal across the Frostbyte Peaks. You play **Cipher**, a small data-courier in a red scarf, restoring relay towers (the level goal).
Signature mechanic: **Phase Shift**. The world is always in phase `0` or phase `1`. Press `X` or `E` to flip it. Blocks marked `0` exist only in phase 0, blocks marked `1` only in phase 1. Binary = "decode". Everything else (shards, firewalls, glitches, the Oracle) supports that one idea.

Keep the name **Decodify** on: Title screen (`DECODIFY` in BootScene.ts), `index.html <title>`, `package.json` name, README first heading. `npm run check` fails otherwise.

## 2. Controls added (document in README)

| Key | Action |
| :-- | :-- |
| `X` or `E` | Phase Shift (flip 0/1). Do NOT use Shift (5 taps triggers the Windows Sticky Keys popup). |
| `M` | Mute / unmute |
| `G` (Level Select) | Generate Challenge Room (AI picks parameters, offline preset otherwise) |
| `U` (Level Select) | Unlock all levels. JUDGE SHORTCUT. Must keep working and must cover every level in `WORLDS`. |
| Existing | `R` restart, `Esc`/`P` pause, `~` tuning panel |

## 3. Rules of the Phase mechanic (both sides must respect these)

1. Phase is `0` at level start and after EVERY respawn. Therefore every checkpoint and every `playerStart` must be safe in phase 0.
2. A flip is **denied** if the target phase's blocks would overlap the player. Denied flip: no state change, `phase:denied` event, buzz sound, small shake. (Prevents being crushed or stuck.)
3. Inactive blocks are drawn as faint outlines (readable, never invisible). Active blocks show their glyph (`0` cyan, `1` orange).
4. Phase blocks are solid on all sides when active. Enemies collide with them too.
5. Checkpoint refills lives to 3. Death respawns at the last checkpoint. `R` restarts the level from the very start (clears checkpoint and collected shards).
6. Shards collected stay collected after a respawn (until `R` or leaving the level). Coins do not need to persist.

## 4. Entity catalogue (level JSON `objects[]`)

Coordinates are **tiles**. For entities with `w`/`h`, `(x,y)` is the **top-left tile** and the factory builds from that tile's top-left corner (the loader hands factories the CENTER pixel of tile x,y; subtract half a tile).

| `type` | Fields (defaults) | Behaviour |
| :-- | :-- | :-- |
| `block.phase` | `x,y,phase:0\|1,w=1,h=1` | Solid only while world phase == `phase`. |
| `shard` | `x,y` | Data shard. +50 score, counts toward `need` of gates. NOT a coin. |
| `gate.firewall` | `x,y,w=1,h=3,need=3` | Solid column that dissolves once collected shards >= `need`. Shows `need` on it. |
| `checkpoint` | `x,y` | Flag. Sets respawn point once, refills lives. |
| `enemy.glitch` | `x,y,range=4,speed=70,axis:"x"\|"y"="x"` | Flying stutter-mover (moves 0.35s, freezes + flickers 0.25s), stompable, 150 pts. Not affected by gravity. |
| `hazard.pulse` | `x,y,w=1,h=1,period=2400,on=1200,offset=0` | Frost-beam zone. Flickers 400ms before turning ON, kills while ON. Time-synced to scene clock (deterministic). |
| `npc.oracle` | `x,y,name="Oracle",lines:[...]` | Hint NPC. `lines` = authored fallback. Gets adaptive/AI hints (see section 8). |
| existing | `coin`, `enemy.walker`, `goal`, `platform.moving`, `npc.keeper` | Unchanged. |

Unknown types are skipped with a console warning, so A can write levels before B's entities exist.

New theme names: `frost`, `night` (plus existing `meadow`, `cave`, `dusk`).

## 5. Level design rules (A)

Numbers derived from `TUNING` (gravity 1900, jumpVelocity 650, maxRun 265, tile 32px). Approximate, so PLAYTEST:
- Max jump height about 3.4 tiles. **Design for 3 tiles or less.**
- Max flat gap about 5 tiles at full run speed. **Comfortable gap 3. Hard gap 4. Never 5.**
- Spring launch about 8 tiles. Stomp bounce about 1.5 tiles.
- Screen shows 30 x 16.9 tiles. Starter levels are 17 rows tall, 72 wide. Vertical levels may be taller (camera follows).
- One-way platforms stacked at most 3 tiles apart.
- Exactly one `goal`, standing on solid ground. Floor under every checkpoint.
- Every `gate.firewall.need` <= number of `shard` objects in that level (validator enforces).
- No blind jumps, no instant-kill without telegraph on first encounter. Teach each idea in a safe spot first.
- Level width >= 40, row lengths identical (validator enforces).

World plan (IDs are fixed so both sides can refer to them):
| Id | Name | Theme | Idea |
| :-- | :-- | :-- | :-- |
| 1-1, 1-2 | starter | meadow/dusk | Keep. Light polish only. |
| 2-1 | Cold Boot | frost | Teach Phase: bridge appears, wall disappears. Oracle explains `X`. One checkpoint. |
| 2-2 | Packet Loss | night | Phase + glitch enemies + moving platform + first pulse. Two checkpoints. |
| 2-3 | Firewall | cave | 3 shards in side routes, gate before goal, vertical section. |
| 2-4 | Stack Overflow | frost | Tall tower: alternating 0/1 stairs you flip mid-jump. Springs. |
| 3-1 | Root Access | night | Finale gauntlet, 5 shards + gate, ending message. World "Core Dump". |

## 6. Shared types and events (B adds these in the scaffold commit)

```ts
// types.ts
export type ThemeName = 'meadow' | 'cave' | 'dusk' | 'frost' | 'night';
export interface LevelStats { deaths: number; shards: number; shardsTotal: number; elapsedMs: number; phaseUses: number }
// RunResult gets: stats?: LevelStats
// GameEvents gets:
//  'phase:changed': { phase: 0 | 1 }
//  'phase:denied': Record<string, never>
//  'shards:changed': { shards: number; total: number }
//  'checkpoint:reached': { x: number; y: number }
//  'gate:opened': { x: number; y: number }
```
`gameState` (B owns) exposes: `levelStats: LevelStats`, `phase: 0|1`, `lastDeathCause: 'pit'|'spikes'|'enemy'|'pulse'|null`. A only READS these.

## 7. Module APIs between the two sides

**`src/systems/AudioManager.ts` (A implements, B calls).** B's scaffold ships a no-op stub with this exact shape:
```ts
export type SfxName = 'jump' | 'land' | 'coin' | 'shard' | 'stomp' | 'hurt' | 'death' | 'phase' | 'phaseDenied'
  | 'gate' | 'checkpoint' | 'pulse' | 'win' | 'select' | 'talk';
export const sfx: {
  play(name: SfxName): void;
  setMuted(m: boolean): void; isMuted(): boolean;
  startMusic(theme?: string): void; stopMusic(): void;
};
```
Rules: pure WebAudio synthesis (no audio files), lazily created and resumed on first user gesture, every call a safe no-op if audio is unavailable. Never throws.

**`src/systems/Juice.ts` (A implements, B calls).** Stub ships with:
```ts
export const juice: {
  hitstop(scene: Phaser.Scene, ms: number): void;
  dust(scene: Phaser.Scene, x: number, y: number): void;
  popText(scene: Phaser.Scene, x: number, y: number, text: string, color?: string): void;
  ring(scene: Phaser.Scene, x: number, y: number, color: number): void;
};
```

**`src/core/cipherTextures.ts`** (B creates placeholder textures with keys in `CIPHER_TEX`, A restyles them later). Registered from PreloadScene in the scaffold.

**AI (B implements, A wires UI):**
```ts
// src/ai/client.ts additions
export function aiEnabled(): boolean; // true ONLY if VITE_AI_BASE_URL is defined in env. Otherwise no network call is ever made (zero console errors for judges).
// src/ai/rooms.ts
export function generateChallengeRoom(opts?: { prompt?: string }): Promise<{ levelId: string; source: 'ai' | 'preset' }>; // NEVER rejects, never returns an invalid level
```
A's Level Select: `G` key + visible button, shows "decoding..." state, then `scene.start('Game', { levelId })`.

## 8. Oracle and AI behaviour (B)

- Authored lines always present. AI only upgrades them, in the background, never awaited by gameplay.
- Hint tier by deaths in this level: 0 = authored intro, 1 = after 3 deaths (cause-specific hint), 2 = after 6 (near-explicit solution).
- Offline = authored/template hints per tier and cause. Output looks intentional either way.
- AI replies sanitised: max 3 lines, max 60 chars each, no quotes/markdown.
- One sentence for the video: "The model decides the wording and the room parameters; the game guarantees validity, solvability and playability."

## 9. File ownership (do not edit the other side's files)

**B (Claude) owns:** `src/entities/**`, `src/systems/{GameState,InputManager,PhaseSystem}.ts`, `src/logic/**`, `src/scenes/GameScene.ts`, `src/content/**`, `src/types.ts`, `src/utils/validateLevel.ts`, `src/ai/**`, `tests/**`, `scripts/validate-levels.ts`, `docs/AI.md`.

**A (Antigravity) owns:** `src/levels/**` (incl. `worlds.ts`), `src/config/{theme,physics}.ts`, `src/core/{textures,cipherTextures,background}.ts`, `src/systems/{AudioManager,Juice,SaveManager,LevelManager}.ts`, `src/scenes/{BootScene,LevelSelectScene,HudScene,PauseScene,ResultScene}.ts`, `src/ui/**`, `README.md`, `docs/ASSETS.md`, `index.html`, `public/**`, `scripts/preview-level.ts`.

**Exceptions:**
- B's scaffold commit may touch `theme.ts`, `BootScene.ts` (one line registering textures) once.
- A may edit `GameScene.ts` ONLY inside the Polish Window (T+3:30 to T+4:15) and only after B says "GameScene free".
- Nobody edits `package.json` dependencies (the gate checks identity; adding deps risks the build).

## 10. Git protocol

- Trunk-based on `main`, small commits. Before every push: `git pull --rebase origin main`, then `npm run typecheck && npm test && npm run validate`. Main must always boot.
- Push at least every 30 minutes. Never force-push. Never commit `.env.local` or `node_modules`.
- Commit prefixes: `engine:`, `levels:`, `art:`, `audio:`, `ui:`, `ai:`, `docs:`.

## 11. Timeline (5h)

| T+ | Both | B | A |
| :-- | :-- | :-- | :-- |
| 0:00 | Human commits this file, both read starter + play 1-1, 1-2 | Scaffold commit (by 0:20) | Preview tool, draft 2-1 |
| 0:50 | | Phase blocks playable, pushed | Frost/night themes, audio, title |
| 1:30 | **Sync 1**: pull, play together | Checkpoints, shards, gates | 2-1, 2-2 on real mechanics |
| 2:15 | | Glitch, pulse, validator, tests | HUD, Level Select redesign, 2-3 |
| 3:00 | **Sync 2** | AI Oracle | 2-4, Result screen, tuning |
| 3:30 | Polish Window opens | Challenge room generator | 3-1, polish in GameScene |
| 4:15 | **FEATURE FREEZE** | Hardening, `npm run check`, e2e | README, credits, QA |
| 4:30 | Record video (human), final full playthrough | | |
| 4:50 | **Submit** (10 min buffer) | | |

## 12. Cut line (if behind, cut from the bottom)

Must ship: Phase Shift, checkpoints, 4 new levels (2-1..2-4), audio, HUD, README, green `npm run check`.
Strong: shards + gates, glitch + pulse, Level Select redesign, Result stats.
Bonus: Oracle AI (+15% track), 3-1 finale, challenge room generator, hero reskin.
