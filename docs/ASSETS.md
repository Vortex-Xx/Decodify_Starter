# Assets, Art, and Audio Credits

**Decodify: Signal Lost** ships with **zero external art or audio files**. Every sprite, tile, particle, sound effect, and chiptune track is **100% original procedural code** written for this hackathon using the HTML5 Canvas 2D API and WebAudio API.

- No third-party copyrighted images, sprite packs, fonts, or MP3/WAV files are used.
- `npm install` and `npm run check` require zero external downloads and leave zero license risk.

---

## Procedural Art Inventory

### Core Tiles, Hero & Items (`src/core/textures.ts`, `TEX`)

| Key | Size | Description |
| :--- | :--- | :--- |
| `hero` | 256×32 (8×32×32) | **Cipher** — winter data-courier in slate parka, glowing cyan visor, hood antenna, and animated red scarf (idle, 4-frame run, jump, fall, hurt). |
| `tile-frost-top` / `tile-frost-dirt` | 32×32 | Snow-drifted caps with icicle lips over fractured glacial slate (`frost` theme). |
| `tile-frost-oneway` | 32×32 | Snow-trimmed steel catwalk one-way platforms (`frost`/`night`). |
| `tile-night-top` / `tile-night-dirt` | 32×32 | Moonlit frost top with cyan signal trim over circuit-etched obsidian (`night` theme). |
| `tile-cave-top` / `tile-cave-dirt` | 32×32 | Amethyst-flecked basalt cavern stone (`cave` theme). |
| `tile-grass` / `tile-dirt` / `tile-oneway` | 32×32 | Starter meadow/dusk tiles. |
| `goal` | 32×96 | Relay beacon tower with glowing cyan signal orb and red pennant. |
| `coin`, `spike`, `spring`, `platform`, `npc`, `walker`, `particle` | various | Starter collectibles, hazards, moving platform, NPC, walker enemy, and particles. |

### Signal Lost Entity Art (`src/core/cipherTextures.ts`, `CIPHER_TEX`)

Colour-blind safe: phase `0` and `1` blocks combine distinct hues, distinct corner motifs (brackets vs. pips), and high-contrast `0`/`1` glyphs.

| Key | Size | Description |
| :--- | :--- | :--- |
| `cipher-block0` | 32×32 | Active Phase `0` block — deep teal bevel, cyan neon border, corner brackets, bold `0` glyph. |
| `cipher-block1` | 32×32 | Active Phase `1` block — dark amber bevel, orange neon border, corner pips, bold `1` glyph. |
| `cipher-block-ghost` | 32×32 | Inactive phase block — dashed high-contrast blueprint outline readable on bright snow and dark sky. |
| `cipher-shard` | 20×24 | Faceted emerald-cyan Data Shard crystal with dark outline and specular highlight. |
| `cipher-gate` | 32×32 | Crimson Firewall laser column with horizontal scanlines and amber emitter struts. |
| `cipher-checkpoint-off` / `on` | 32×48 | Relay checkpoint flag — muted slate when inactive, glowing teal with signal arc when active. |
| `cipher-glitch` | 32×32 | Glitch bug — violet jagged cyber-hull with cyan/magenta chromatic aberration slices and glowing eyes. |
| `cipher-pulse` | 32×32 | Frost Pulse beam — layered icy plasma field with hot white-cyan filament core. |
| `cipher-oracle` | 32×32 | Oracle NPC — hooded holographic sysadmin terminal with glowing mint-cyan visor eyes, scanlines, and data halo. |

### Atmosphere & Effects (`src/core/background.ts`, `src/systems/Juice.ts`)

- Parallax mountains, sun/moon, clouds, night starfield, and zero-allocation falling snow (`frost`/`night`).
- Scene-safe hitstop, landing/jump dust puffs, floating score pop-text, and expanding phase shockwave rings.

---

## Procedural Audio Inventory (`src/systems/AudioManager.ts`)

All sound effects and background music are synthesized in real time via the **WebAudio API** (`AudioContext`, oscillators, biquad filters, and procedural white-noise buffer).

- **15 SFX cues:** `jump`, `land`, `coin`, `shard`, `stomp`, `hurt`, `death`, `phase` (distinct rising sweep for phase `1`, falling sweep for phase `0`), `phaseDenied`, `gate`, `checkpoint`, `pulse`, `win`, `select`, `talk`.
- **Looping chiptune soundtrack:** Lookahead scheduler with distinct tempos, waveforms, and scales per theme (`frost`, `night`, `cave`, `dusk`, `meadow`).
- **Accessibility & safety:** Master gain capped at `0.2`, `M` toggles mute (persisted in `localStorage`), lazily unlocked on first user gesture, and every call is wrapped so audio never throws even when muted or unavailable.

---

## Hero Frame Contract (for future art swaps)

If replacing `hero` with a custom PNG in `public/assets/`, keep the 8-frame horizontal `256×32` strip layout:

```text
frame:  0      1    2    3    4      5     6     7
       idle   run  run  run  run   jump  fall  hurt
```

See [CHARACTERS.md](CHARACTERS.md) for the step-by-step PNG loading guide.
