# AI in Decodify: Signal Lost

> **The model decides the wording and the room parameters; the game guarantees validity, solvability and playability.**

Decodify plays start to finish with no AI at all. AI is an upgrade layer: when a
gateway is configured, the Oracle rewrites its hints for your situation. When it
is not, the authored Oracle speaks instead and **no network request is ever
made** (so judges running without `.env.local` see zero console errors).

## The adaptive Oracle (`npc.oracle`)

| Piece             | File                     | What it does                                                                        |
| :---------------- | :----------------------- | :---------------------------------------------------------------------------------- |
| Hint rules (pure) | `src/logic/hints.ts`     | `hintTier(deaths)`, authored fallback table for every level, `sanitizeLines`        |
| AI request        | `src/ai/oracle.ts`       | `requestOracleLines(ctx)`: gated by `aiEnabled()`, sanitised, cached, never rejects |
| NPC               | `src/entities/Oracle.ts` | Applies authored lines at once, AI lines when they arrive, `AI` badge, `!` marker   |
| Gate              | `src/ai/client.ts`       | `aiEnabled()` is true only when `VITE_AI_BASE_URL` is set                           |

**Hint tiers.** Deaths in the current level (counted across game-over retries,
cleared when the level is beaten) pick the tier:

| Deaths | Tier | Oracle says                                                             |
| :----- | :--- | :---------------------------------------------------------------------- |
| 0-2    | 0    | The level intro (authored JSON lines, or an AI rewrite of them)         |
| 3-5    | 1    | A hint about **how** you keep dying (`pit`, `spikes`, `enemy`, `pulse`) |
| 6+     | 2    | A near-explicit solution for this level                                 |

A bobbing `!` over the Oracle means there is advice you have not read yet.
Only a level's first Oracle adapts; later ones (like the 3-1 ending) keep their
authored lines. Set `"adaptive": false` in level JSON to opt an Oracle out.

**What the model gets:** level id, name and theme, tier, last death cause,
death count, phase flips used, and the authored hint as a reference.
**What the game enforces on the reply:** at most 3 lines, at most 60
characters each, quotes / markdown / numbering stripped, empty replies
rejected. Results are cached per `level:tier:cause`, and a reply is applied
only if the same Oracle is still alive in the same level. Nothing in the game
loop ever awaits the model.

## Challenge Room generator (`G` on Level Select)

| Piece         | File                   | What it does                                                                        |
| :------------ | :--------------------- | :---------------------------------------------------------------------------------- |
| Params (pure) | `src/logic/roomGen.ts` | `clampParams` coerces any input; `buildRoom` builds a room solvable by construction |
| Proof (pure)  | `src/logic/reach.ts`   | Reachability graph of standable cells with jump limits from the contract            |
| Entry point   | `src/ai/rooms.ts`      | `generateChallengeRoom({ prompt })` → `{ levelId, source }`, never rejects          |

**The model only picks parameters:** seed, theme, length (40-90), difficulty
(1-5), phase density, glitches (0-3), shards (0-3) and a name. Out-of-range or
garbage values are clamped; unusable replies fall back to a preset.
**The game owns the geometry:** rooms are assembled from segments sized inside
the physics limits (gaps <= 4, steps <= 3, 5-tile spring ledges, phase bridges
over unjumpable pits, phase-0 walls, fair pulse corridors), always end on flat
ground at a goal, and pass `validateLevel` before `registerLevel('gen-N')`.
`tests/unit/roomGen.test.ts` builds 300 seeds × 5 difficulties and asserts zero
validator errors and a reachable goal (and shards) for every one, and has
negative tests showing the checker rejects unjumpable gaps and locked shards.

Offline, `G` still works: it builds a preset room from a time-based seed with
no network request (`source: 'preset'`).

## Run it with a gateway

```bash
cp .env.example .env.local     # sets VITE_AI_BASE_URL=/llm/v1
# edit .env.local: VITE_AI_API_KEY, VITE_AI_MODEL, FREELLMAPI_URL
npm run dev
```

Start any World 2/3 level and walk to the Oracle: its bubble shows a purple
**AI** badge once the model's lines arrive (usually within a second or two).
Die three times to see a cause-specific hint.

## Prove the offline fallback (for the video)

1. Delete or rename `.env.local`, restart `npm run dev`.
2. Open DevTools → Network, filter `llm`. Play 2-2 and die 3 times.
3. The Oracle switches to the tier 1 authored hint, the `!` appears, and the
   Network tab shows **zero** `llm` requests. The Console stays clean.

Unit tests prove the same thing: `tests/unit/oracle.test.ts` stubs `fetch`
and asserts it is never called when AI is off, and `tests/unit/hints.test.ts`
asserts every level in `WORLDS` has authored hints for every tier and cause.

---

# Starter kit reference: the optional AI track

## Optional AI track (up to +15% bonus): dynamic content

> **How scoring works:** The base game accounts for 100% of the core rubric (`30% Gameplay, 25% Technical, 25% Creativity, 20% Craft`). Shipping a working runtime AI feature (generated levels, NPCs, or dialogue) earns **up to +15% bonus**, provided the game still plays normally when the model is slow, wrong, or offline.

This is the starter kit's general guide. In Decodify, the Oracle (above) is wired in, but no AI module ever makes a network request unless `VITE_AI_BASE_URL` is set.

---

## The rules

1. **The game must be complete without AI.** Hand-authored levels, NPCs, and
   dialogue are the fallback. AI adds variety, never a gate.
2. **Never await a model inside the game loop.** Start the request, keep
   playing, apply the result when it arrives.
3. **Validate everything.** A model can return a ragged map, an unknown entity,
   or prose inside JSON. Treat output as untrusted input.
4. **Keep keys out of git.** Endpoint and key come from `.env.local` (ignored)
   or a proxy you control. Never hardcode them.
5. **Time-box it.** One strong demo beats three half-wired ones.

---

## What the kit already provides

| File                         | What it does                                                          |
| ---------------------------- | --------------------------------------------------------------------- |
| `src/ai/client.ts`           | `ask`, `askJson`, `askLines` for any OpenAI-compatible `/v1` endpoint |
| `.env.example`               | The three variables you copy into `.env.local`                        |
| `vite.config.ts`             | `/llm` dev proxy → `FREELLMAPI_URL` (default `http://localhost:3001`) |
| `src/levels/worlds.ts`       | `registerLevel(level)` + `getLevel(id)` for runtime levels            |
| `src/entities/Npc.ts`        | `setLines(lines)` to replace dialogue after creation                  |
| `src/utils/validateLevel.ts` | `validateLevel()` / `assertValidLevel()` for generated maps           |

Nothing is wired in. You choose the feature.

---

## 1. Set up the gateway

You can use **[FreeLLMAPI](https://freellmapi.co)** ([source](https://github.com/tashfeenahmed/freellmapi), MIT) locally on `http://localhost:3001`, **or** point `.env.local` at any OpenAI-compatible `/v1` endpoint (such as Groq, Gemini's OpenAI-compatible endpoint, or OpenRouter) during development.

### Option A: Local FreeLLMAPI gateway

FreeLLMAPI runs on `http://localhost:3001` by default and exposes:

- dashboard / API root: `http://localhost:3001`
- OpenAI-compatible base URL: `http://localhost:3001/v1`
- model name: `auto` (the router picks a provider)

Follow the FreeLLMAPI README to start it, create a unified API key in its dashboard, then configure `.env.local`:

```bash
cp .env.example .env.local
```

```dotenv
VITE_AI_BASE_URL=/llm/v1
VITE_AI_API_KEY=your-unified-key
VITE_AI_MODEL=auto
FREELLMAPI_URL=http://localhost:3001
```

### Option B: Any OpenAI-compatible `/v1` endpoint

Point `FREELLMAPI_URL` at the provider's base URL (e.g., `https://api.groq.com/openai` or `https://generativelanguage.googleapis.com/v1beta/openai` with `VITE_AI_BASE_URL=/llm`), and set `VITE_AI_API_KEY` and `VITE_AI_MODEL` in `.env.local`. Never commit `.env.local`.

Start the game:

```bash
npm run dev
```

The browser calls `/llm/v1/chat/completions`; Vite forwards it to
`http://localhost:3001/v1/chat/completions`. That avoids CORS without writing a
server.

### Verify in ten seconds

Open the game in the browser, open DevTools → Console, and run:

```js
const r = await fetch('/llm/v1/models');
console.log(r.status, await r.text());
```

`200` means the proxy and gateway agree. If it fails, the problem is the
gateway or the proxy — not your game code.

> **Judges:** point `FREELLMAPI_URL` at your own local gateway. If you use a
> different OpenAI-compatible server, keep the same shape (`/v1/models`,
> `/v1/chat/completions`) and the kit works unchanged.

---

## 2. Call the model

```ts
import { ask, askJson, askLines } from '@/ai/client';

const text = await ask('Write one friendly sentence about jumping.');

const lines = await askLines('Write three short lines for a grumpy shopkeeper.');

const data = await askJson('Return {"title":"..."}', (value): value is { title: string } => {
  return typeof (value as { title?: unknown })?.title === 'string';
});
```

All three return `null` on timeout, CORS, a non-2xx status, an empty reply, or a
JSON parse failure. You never need a `try/catch` at the call site, and a dead
gateway cannot crash the game.

`askLines` strips list markers and blank lines, so `- Hello` becomes `Hello`.

---

## 3. Demo A — dynamic dialogue

**Highest impact for the least code.** The NPC already has fallback lines in
level JSON; the model rewrites them for the current level.

In `src/scenes/GameScene.ts`, after the level is built and groups exist, add:

```ts
import { askLines } from '@/ai/client';
import { Npc } from '@/entities/Npc';

// ...inside create(), after this.level.build() and groups are populated:

const npc = this.groups.npcs.getChildren()[0] as Npc | undefined;
if (npc) {
  void askLines(
    `You are ${npc.npcName}, a character in a 2D platformer called Decodify.
     The player is in "${this.levelDef.name}".
     Write three short lines (max 12 words each) that hint at the level's hazard.
     No quotes, no numbering.`,
  ).then((lines) => {
    if (lines && npc.active) npc.setLines(lines);
  });
}
```

Why this works:

- the level is already playable with the authored lines;
- the request runs in the background, so movement is never blocked;
- if the model fails, the player sees the authored lines and nothing breaks;
- `npc.active` prevents writing to an NPC after a scene restart.

**Make it feel authored, not random:** pass the level name, the theme, and the
NPC's role. A prompt with context is the difference between a demo and a gimmick.

---

## 4. Demo B — generate a level

Generate a **valid `LevelDef`**, validate it, register it, and start it. The
level loader and validator already exist, so this is mostly prompt engineering.

```ts
import { askJson } from '@/ai/client';
import { registerLevel } from '@/levels/worlds';
import { validateLevel } from '@/utils/validateLevel';
import type { LevelDef } from '@/types';

const SYSTEM = `You design levels for a 2D platformer. Return one JSON object only.
Schema:
{
  "id": string, "world": number, "name": string, "theme": "meadow" | "cave" | "dusk",
  "playerStart": { "x": number, "y": number },
  "legend": { "#": "solid", "=": "oneway", "^": "spike", "S": "spring" },
  "map": string[],            // rectangular, same length every row, 40x13
  "objects": { "type": string, "x": number, "y": number, ... }[],
  "hint": string
}
Rules:
- '.' is empty. Every other map character must be in "legend".
- playerStart is a tile coordinate on an empty tile.
- Include exactly one "goal" object, on solid ground, reachable from playerStart.
- 5-10 "coin" objects. 1-3 "enemy.walker" objects on solid ground.
- Coordinates are in tiles (column, row), not pixels.
- No prose. No markdown.`;

const prompt = `Design level "2-1": a gentle introduction to springs, 40x13 tiles.`;

const level = await askJson<LevelDef>(prompt, (value): value is LevelDef => {
  return validateLevel(value, 'generated').errors.length === 0;
});

if (level) {
  registerLevel({ ...level, id: 'ai-2-1', world: 2 });
  this.scene.start(SCENES.GAME, { levelId: 'ai-2-1' });
}
```

Prefer `validateLevel` in the guard over checking a few fields by hand. It
catches ragged rows, unknown legend characters, spawns inside walls, and a
missing goal — the exact failure modes of generated maps.

**Make it a button, not a black box.** A “Generate level” button on level select
with a fixed seed/theme is easier to judge than a level that silently changes.
Show a short “thinking…” state, and keep a hand-authored level one key away.

**Retry once, then fall back.** Models occasionally wrap JSON in fences; the
client strips them. If the first attempt fails validation, ask again with the
validator's error messages appended. After one retry, use a hand-authored level.

---

## 5. Demo C — a generated cast

Combine the seams: generate NPC identities, then place them as real objects.

```ts
interface CastMember {
  name: string;
  role: string;
  lines: string[];
}

const cast = await askJson<CastMember[]>(
  `Create 3 NPCs for "${this.levelDef.name}". Each is { "name", "role", "lines": [3 short lines] }.
   Return a JSON array only.`,
  (value): value is CastMember[] =>
    Array.isArray(value) &&
    value.every(
      (entry) =>
        typeof entry?.name === 'string' &&
        typeof entry?.role === 'string' &&
        Array.isArray(entry?.lines) &&
        entry.lines.every((line: unknown) => typeof line === 'string'),
    ),
);
```

Then either:

- populate existing `npc.*` objects with `setLines`, or
- add NPC objects to a level before registering it (see Demo B), or
- register a runtime entity type whose factory closes over the generated cast.

The last one is the most impressive: the cast is not just text, it is part of
the generated level.

---

## 6. Prompting that survives a demo

| Do                                                   | Don't                                           |
| ---------------------------------------------------- | ----------------------------------------------- |
| Give the exact JSON schema and a size (40×13)        | “Make a cool level”                             |
| Name the available entity types                      | Invent types the registry does not know         |
| State tile coordinates explicitly                    | Mix tiles and pixels                            |
| Ask for JSON only, no markdown                       | Accept fenced prose and `JSON.parse` it blindly |
| Keep lines short (≤ 12 words)                        | Ask for paragraphs in a speech bubble           |
| Pass level name/theme/role as context                | Ask for “funny dialogue” with no context        |
| Validate, retry once with the errors, then fall back | Trust the first response                        |

A useful pattern is a **small schema + a concrete example**. One valid sample
level in the system prompt teaches more than a page of adjectives.

---

## 7. Failure behaviour (this is what judges test)

| Failure                     | What should happen                                            |
| --------------------------- | ------------------------------------------------------------- |
| Gateway is not running      | Game loads and plays; AI feature is hidden or shows fallback  |
| Request times out           | Same; `ask` resolves `null` after ~25 s                       |
| Model returns prose         | `askJson` returns `null`; fallback level/dialogue remains     |
| Model returns invalid map   | `validateLevel` rejects it; retry once, then fallback         |
| Player restarts mid-request | Callback checks `npc.active` / scene state before applying    |
| API key missing             | No crash; the gateway returns an error, client returns `null` |

**Demo the failure on purpose.** Turn the gateway off, start the game, and show
that everything still works. That single minute is worth more than a flashy
success case.

---

## 8. Shipping safely

The Vite proxy only exists in `npm run dev`. A production build is static, so:

- **Best:** a tiny serverless function (Vercel/Netlify) that holds the key and
  forwards `/api/llm/*` to your gateway. Point `VITE_AI_BASE_URL` at it.
- **Acceptable for a local demo:** run the gateway on the judging machine and
  keep the dev server. Do not ship a real key in the bundle.
- **Never:** commit `.env.local`, or put a provider key in `import.meta.env`
  with a `VITE_` prefix. Anything `VITE_`-prefixed is public.

`VITE_AI_BASE_URL` is public by design (it is a URL). `VITE_AI_API_KEY` is only
acceptable for a throwaway local key on a machine you control.

---

## 9. Judging checklist

- [ ] Game boots and completes with the gateway **off**.
- [ ] One AI feature visibly changes the game (level, cast, or dialogue).
- [ ] Generated levels pass `validateLevel` before they load.
- [ ] Dialogue lines are short and readable in the speech bubble.
- [ ] The feature is discoverable in under 10 seconds (a button, a sign, a key).
- [ ] No key in git; `.env.local` is ignored.
- [ ] A failed request never blocks movement, pause, restart, or completion.
- [ ] You can explain, in one sentence, what the model decides and what the
      game guarantees.

---

## Troubleshooting

| Symptom                          | Cause                                      | Fix                                                          |
| -------------------------------- | ------------------------------------------ | ------------------------------------------------------------ |
| `fetch('/llm/v1/models')` is 404 | gateway not on `:3001`, or wrong base path | set `FREELLMAPI_URL`; confirm `/v1` is the API root          |
| Browser CORS error               | calling the gateway URL directly           | use `/llm/v1` through the dev proxy                          |
| `401` / `403`                    | missing or wrong unified key               | set `VITE_AI_API_KEY` in `.env.local`, restart `npm run dev` |
| Always `null`                    | gateway down, timeout, or model error      | check the gateway logs; call `/v1/models` first              |
| Level starts then crashes        | invalid LevelDef slipped past validation   | call `validateLevel` in the `askJson` guard                  |
| Dialogue never changes           | request finished after scene restart       | guard with `npc.active`; keep authored fallback lines        |
| Works in dev, not in `dist/`     | no proxy in production                     | add a serverless proxy; never call the gateway directly      |

---

## The one-paragraph version

Run FreeLLMAPI locally, copy `.env.example` to `.env.local`, and the kit can ask
an OpenAI-compatible model for text and JSON. Use `askLines` to rewrite NPC
dialogue, `askJson` + `validateLevel` + `registerLevel` to generate a playable
level, and the same seams to build a cast. Keep authored content as the
fallback, never await inside the game loop, validate every response, and demo
the game with the gateway switched off. That is a real AI bonus feature.
