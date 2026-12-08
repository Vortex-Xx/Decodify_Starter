# Decodify: Signal Lost — Demo Video Script (2–5 Minutes)

Target length: **4:00–4:45** (strictly within the 2–5 minute rule).
Record at 1080p or 720p with browser DevTools Console briefly visible during the offline proof to show **zero console errors**.

---

## Pre-Recording Checklist

- Run `npm run dev` and open `http://localhost:5173`.
- Reset progress cleanly if needed (press `R` twice on Title Screen) so the unlock flow is clean, or use `U` on Level Select during the demo to jump straight to custom sectors.
- Make sure audio is unmuted (`M` toggles mute; HUD shows `SFX`).
- If showcasing the optional AI track, start your local OpenAI-compatible gateway before recording and have a terminal ready to stop it at `3:30`.

---

## Segment 1 (0:00–0:25) — Title Screen & Pitch

**On screen:** Title screen (`DECODIFY — SIGNAL LOST · FROSTBYTE PEAKS`) with falling snow, Cipher running in a red scarf, and alternating `0`/`1` blocks.
**Keys:** Wait 3 seconds so snow + music register → press `Enter`.

**Say:**
> "Hi! This is **Decodify: Signal Lost**, our Decode December entry. You play Cipher, a winter data-courier restoring corrupted relay towers across the Frostbyte Peaks. Our signature mechanic is **Phase Shift**: pressing `X` or `E` flips the world between binary phase `0` and phase `1`, turning `0`-blocks and `1`-blocks solid or ghosted."

---

## Segment 2 (0:25–2:00) — Live Gameplay Tour

### Level Select & Judge Shortcut (0:25–0:40)
**Keys:** On Level Select, press `U` (unlocks all 7 sectors across 3 worlds with toast) → press `↓` or `E` to switch to **Frostbyte Peaks** → press `Enter` on **2-1 Cold Boot**.

**Say:**
> "We redesigned Level Select with multi-world tabs so all 3 worlds and 7 levels fit cleanly without overflow, while keeping the `U` unlock-all shortcut working across every world."

### 2-1 "Cold Boot" — Teaching Phase Shift (0:40–1:10)
**Keys:** Walk right past the Oracle (`D`) → climb the 2-step frost stairs → press `X` to solidify the orange `1` bridge and cross → walk up to the cyan `0` wall → try standing inside a ghosted block and pressing `X` to demonstrate **phase denial** (buzz + HUD toast) → step clear, press `X` to pass through the `0` wall → touch checkpoint → flip `1 → 0 → 1` across the pit → reach the relay tower.

**Say:**
> "2-1 teaches Phase Shift safely before adding any pit. Notice the HUD phase badge, colour-blind-safe `0`/`1` glyphs, distinct up/down WebAudio sweeps, and the denial safeguard so Cipher can never get crushed inside a block."

### 2-2 "Packet Loss" & 2-3 "Firewall" (1:10–1:45)
**Keys:** Advance to **2-2 Packet Loss** (show `night` stars + snow, stomp a stuttering Glitch bug, time a flickering Frost Pulse beam, flip through the `0`-wall while riding the moving platform) → jump via Level Select (`Esc` → `Q` → select **2-3 Firewall**) and collect shards to dissolve the crimson Firewall Gate (`need: 3`) with particle burst and cascade SFX.

**Say:**
> "In 2-2 we layer stuttering Glitch bugs and telegraphed Frost Pulse beams over moving platforms. In 2-3 Firewall, exploring side routes for 3 Data Shards persists across checkpoints and dissolves the Firewall Gate blocking the relay."

### 2-4 "Stack Overflow" & 3-1 "Root Access" Glimpse (1:45–2:00)
**Keys:** Quick jump into **2-4 Stack Overflow** (bounce off a spring up the 34-row vertical spire) or **3-1 Root Access** (show the 5-shard finale gauntlet and `"SIGNAL DECODED"` Result screen with 1–3 star rating and stats).

---

## Segment 3 (2:00–3:30) — Technical Architecture

**On screen:** VS Code / editor briefly showing key files (10–15 seconds each):
1. `docs/CONTRACT.md` — shared interface between both teammates (entity JSON, events, APIs).
2. `src/content/index.ts` & `src/entities/PhaseBlock.ts` — data-driven entities registered via string type; levels are plain JSON.
3. `src/logic/phase.ts` & `src/logic/shards.ts` — framework-free pure game rules with Vitest unit tests (`tests/unit/`).
4. `src/systems/AudioManager.ts` & `src/core/cipherTextures.ts` — 100% procedural WebAudio synth + Canvas 2D art, zero external asset files.
5. `scripts/preview-level.ts` & `npm run check` — ASCII level geometry checker and one-command submission verification.

**Say:**
> "Every new entity plugs into the existing Registry with JSON parameters—no level-specific hacks. All core rules like phase-flip overlap denial, pulse timing, and shard gates live in Phaser-free pure modules under `src/logic/` covered by unit tests."

---

## Segment 4 (3:30–4:30) — Runtime AI & Offline Proof (+15% Track)

**On screen:** Browser + DevTools side by side (Console + Network tab filtered to `llm`).
1. **Online (if gateway running):** Enter any World 2/3 level and walk up to the Oracle — show the purple **`AI`** badge once model lines arrive, then die 3 times to show a cause-specific Tier 1 hint + bobbing `!` marker. Press `G` on Level Select to generate a Challenge Room ("decoding..." → playable room).
2. **Offline Proof (exact steps from `docs/AI.md`):**
   - Delete or rename `.env.local` (or stop the gateway) and restart `npm run dev`.
   - Open **DevTools → Network** and filter by `llm` (and keep Console visible).
   - Play **2-2 Packet Loss** and die 3 times.
   - Show the Oracle displaying the bobbing `!` marker and switching to its Tier 1 authored hint while the Network tab shows **zero `llm` requests** and the Console stays completely clean.

**Say:**
> "Our AI principle is one sentence: *the model decides the wording and the room parameters; the game guarantees validity, solvability, and playability.* With `.env.local` removed, `aiEnabled()` skips every network call—zero `llm` requests in the Network tab, zero red console errors, and the Oracle seamlessly delivers death-tier authored hints."

---

## Segment 5 (4:30–4:50) — Wrap-up & Verification

**On screen:** Terminal running `npm run check` showing `[PASS] All submission checks passed.`

**Say:**
> "`npm run check` passes cleanly—identity intact, zero hardcoded keys, all 7 levels validated, strict TypeScript, unit tests, and production build green. Thanks for playing **Decodify: Signal Lost**!"
