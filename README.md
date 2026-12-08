# Decodify: Signal Lost

**Decodify: Signal Lost** is a Phaser 3 + TypeScript 2D platformer built for the **Decode December: Online Preliminary Hackathon**.
Play as **Cipher**, a winter data-courier in a red scarf, flipping the world between binary phase **`0`** and phase **`1`** to restore corrupted relay towers across the Frostbyte Peaks.

- **Live Playable Build:** https://vortex-xx.github.io/Decodify_Starter/ *(deployed automatically from `dist/` via GitHub Pages)*

## Quickstart

Requires **Node 22.12+ LTS** (`node -v`).

```bash
npm install
npm run dev
```

On Windows PowerShell, use `npm.cmd` if script execution policy blocks `npm`. Open the printed URL (default `http://localhost:5173`), press `Enter` to open Sector Select, and play. On Level Select, press **`U`** at any time to unlock every sector immediately (judge shortcut).

## Controls

| Action | Keys |
| :--- | :--- |
| Move | `A` / `D` or `←` / `→` |
| Jump | `Space`, `W`, `Z`, or `↑` |
| **Phase Shift (flip `0` / `1`)** | **`X` or `E`** |
| **Mute / unmute audio** | **`M`** |
| Pause / controls cheat-sheet | `Esc` or `P` |
| **Assist Mode toggle (inside Pause menu)** | **`H`** or click `ASSIST` toggle |
| Fresh restart level (clears checkpoint & shards) | `R` |
| Switch world tabs (Level Select) | `↑` / `↓`, `Q` / `E`, or click tab |
| Quick-play level (Level Select) | `1`–`9` |
| **Unlock all levels (Judge shortcut, Level Select)** | **`U`** |
| **Generate Challenge Room prompt box (Level Select)** | **`G`** or click button |
| Live physics tuning panel | `~` (backtick) |
| Erase saved progress | `R` twice on the Title screen |

Touch devices receive automatic on-screen controls.

## Worlds & Levels

| ID | World | Name | Theme | Design Idea |
| :--- | :--- | :--- | :--- | :--- |
| `1-1` | Meadow World | First Steps | `meadow` | Starter tutorial: run, jump, stomp walkers, springs. |
| `1-2` | Meadow World | The Toolkit | `dusk` | Starter toolkit: moving platforms, springs, NPCs. |
| `2-1` | Frostbyte Peaks | Cold Boot | `frost` | Safe-space intro to Phase Shift: solidify a `1`-bridge, disable a `0`-wall, checkpoint, then `1→0→1` combo. |
| `2-2` | Frostbyte Peaks | Packet Loss | `night` | Introduces stuttering Glitch bugs, timed Frost Pulse beams, and a phase wall over a moving platform. |
| `2-3` | Frostbyte Peaks | Firewall | `cave` | Vertical cavern exploration: gather 3 Data Shards across side routes to dissolve a Firewall Gate. |
| `2-4` | Frostbyte Peaks | Stack Overflow | `frost` | Vertical 34-row spire climb with alternating `0`/`1` mid-air stairs and spring launches. |
| `3-1` | Core Dump | Root Access | `night` | Finale gauntlet combining every mechanic, 5 Data Shards + Root Firewall, Oracle farewell, and `"SIGNAL DECODED"` ending. |

**World Progression:** Frostbyte Peaks unlocks after clearing Meadow World with at least ★4 of 6, and Core Dump needs ★8 earned in Frostbyte Peaks (each world's stars count only toward the next; configured via `starsToUnlock` in `src/levels/worlds.ts`). The next-world star goal is always shown on Level Select; pressing **`U`** bypasses all gates for judges.

## Custom Mechanics

- **Phase Shift (`X` / `E`):** The world is always in phase `0` (cyan) or `1` (orange). `block.phase` blocks exist only in their phase; inactive blocks render as crisp dashed ghost outlines. A flip is **denied** if target-phase blocks overlap Cipher (buzz + shake, zero crush/softlock). Every level start and respawn resets cleanly to phase `0`.
- **Phase-Bound Hazards (`phase: 0|1` on `enemy.glitch` & `hazard.pulse`):** Glitch bugs and Frost Pulse beams in `2-2`, `2-4`, and `3-1` can be bound to phase `0` or `1` — in the opposite phase they turn into harmless ghosts (cannot hurt you or be stomped), turning Phase Shift into an active survival tool across alternating laser corridors and aerial routes.
- **Checkpoints (`checkpoint`):** Relay flags save your respawn point mid-level and refill lives to 3. Pressing `R` performs a full fresh restart.
- **Data Shards & Firewall Gates (`shard`, `gate.firewall`):** Shards award +50 points, persist across checkpoint respawns, and dissolve matching Firewall Gates once collected (`shards >= need`).
- **Glitch Enemies (`enemy.glitch`):** Gravity-free stuttering cyber-bugs that move in short bursts then freeze and flicker along `x` or `y`; stompable for 150 points.
- **Frost Pulse Beams (`hazard.pulse`):** Time-synced laser zones that flicker for 400ms as a fair telegraph before firing.
- **Oracle NPC (`npc.oracle`):** Log-speaking sysadmin ghost providing authored hints and adaptive death-tier advice.
- **Assist Mode (Accessibility — Pause Menu / `H`):** Persisted accessibility toggle (`localStorage` key `decodify.assist.v1`) that prevents life loss on death, slows Frost Pulse cycles (`1.6×` period with wider safe OFF window) and Glitch speed (`0.6×`), displays an `ASSIST` badge on the HUD, and marks assisted runs on the Result screen without overwriting personal best times.

## Craft & Polish

- **Pure WebAudio Synth & Chiptune Music (`src/systems/AudioManager.ts`):** Zero external audio files. 15 synthesized SFX cues (including distinct up/down sweeps for phase `1`/`0`, crystal shard arpeggio, gate dissolve cascade, and victory fanfare), a lookahead winter chiptune soundtrack with per-theme scales/tempos, and `M` mute persisted in `localStorage`.
- **Original Procedural Art (`src/core/textures.ts`, `src/core/cipherTextures.ts`):** Red-scarf Cipher hero sheet (8 frames), colour-blind-safe `0`/`1` phase blocks (distinct hue + corner motif + glyph), snow-capped `frost`, circuit-trimmed `night`, and basalt `cave` tiles, relay beacon goal, and custom entity sprites.
- **Atmosphere & Juice (`src/core/background.ts`, `src/systems/Juice.ts`):** Zero-allocation snowfall on `frost`/`night`, starfield on `night`, hitstop on stomps, dust puffs, floating pop-text, and expanding phase rings.
- **Redesigned UI:** Multi-world tabbed Level Select (fits up to 5 levels per row in `960×540`) displaying earned **stars (`★`)**, **best time**, and total campaign stars; uncluttered HUD with live `0`/`1` phase badge, shard counter, timer, mute indicator, and event toasts; Pause screen with controls cheat-sheet; Result screen with 1–3 star ratings and a dedicated `"SIGNAL DECODED"` ending after `3-1`.

## Runtime AI Integration & Offline Guarantee

> *"The model decides the wording and the room parameters; the game guarantees validity, solvability and playability."*

- **Strict offline safety (`aiEnabled()`):** All AI network calls are gated behind `VITE_AI_BASE_URL`. When judges run without `.env.local`, **zero network requests are made** and the console stays completely free of errors.
- **Typed Challenge Room Requests (`G` on Level Select):** Pressing `G` (or clicking the Challenge Room button) opens a compact prompt overlay where players can type requests like `"hard, lots of phase blocks, frost"`. Online, the model selects room parameters and `buildRoom()` guarantees a valid, solvable layout; offline, a deterministic keyword decoder picks the closest matching preset with zero network calls.
- **Graceful fallback:** The Oracle always starts with authored `[INFO]`/`[WARN]` fallback lines (upgraded asynchronously in the background only when an AI gateway responds), and Challenge Rooms fall back cleanly to keyword-matched valid presets offline.
- **Running with a local gateway (optional):** Copy `.env.example` to `.env.local`, set `VITE_AI_BASE_URL=/llm/v1` and `FREELLMAPI_URL=http://localhost:3001` (or your OpenAI-compatible `/v1` endpoint), and restart `npm run dev`. Never commit `.env.local` or real API keys. See [docs/AI.md](docs/AI.md) for full details.

## Asset & Audio Credits

All visual art (Canvas 2D) and audio (WebAudio API) in **Decodify: Signal Lost** are **100% original procedural code** created for this hackathon — zero external copyrighted images, fonts, or audio packs are used. See [docs/ASSETS.md](docs/ASSETS.md) for the full asset inventory.

## Scripts & Verification

Run `npm run check` before submission to verify Decodify identity strings, scan `src/` for accidental keys, validate all 7 level JSON files, type-check, run Vitest unit tests, and build `dist/`.

| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Start Vite dev server with hot reload |
| `npm run check` | Full pre-submission verification (`identity`, `secrets`, `validate`, `typecheck`, `test`, `build`) |
| `npm run validate` | Validate every level JSON under `src/levels/` |
| `npx tsx scripts/preview-level.ts <level.json>` | ASCII map preview + gap/rise/contract checker |
| `npm run typecheck` | Run TypeScript strict check (`tsc --noEmit`) |
| `npm test` | Run Vitest unit test suite |
| `npm run build` | Build production bundle into `dist/` |

## Team

Built by a 2-person team for **Decode December 2026** following the shared interface in [docs/CONTRACT.md](docs/CONTRACT.md):
- **Engine, Mechanics, Validator, Tests & AI:** Phase Shift system, checkpoints, shards/gates, enemies/hazards, unit tests, and AI integration.
- **Levels, Art, Audio, UI & Docs:** World 2 & 3 level design, Cipher & entity procedural sprites, WebAudio SFX/music, multi-world UI/HUD/Results, and documentation.
