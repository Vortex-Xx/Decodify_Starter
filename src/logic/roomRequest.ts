import type { RoomParams } from '@/logic/roomGen';
import type { ThemeName } from '@/types';

/**
 * Offline decoder for a typed Challenge Room request ("hard frost room with
 * lots of phase blocks"). Used when AI is off or fails, so the request still
 * shapes the room. Pure and deterministic; tested in Node.
 *
 * Returns only the fields the text actually mentions, plus the human-readable
 * tags it understood (shown in the UI and the Oracle's first line).
 */

export interface DecodedRequest {
  params: Partial<Omit<RoomParams, 'seed' | 'name'>>;
  /** Short labels of what was understood, e.g. ["hard", "frost", "phase+"]. */
  tags: string[];
}

interface Rule {
  re: RegExp;
  tag: string;
  apply: (p: DecodedRequest['params']) => void;
}

const NO = String.raw`(?:no|zero|without|less|fewer|few)\s+`;

const THEME_RULES: Array<[RegExp, ThemeName]> = [
  [/\b(frost|ice|icy|snow|cold|frozen|winter)\b/, 'frost'],
  [/\b(night|dark|midnight|moon|shadow)\b/, 'night'],
  [/\b(cave|underground|deep|mine|crypt)\b/, 'cave'],
  [/\b(dusk|sunset|warm|evening|desert)\b/, 'dusk'],
  [/\b(meadow|grass|green|forest|garden)\b/, 'meadow'],
];

// Order matters: negatives before positives, extremes before plain words.
const RULES: Rule[] = [
  {
    re: /\b(insane|brutal|expert|nightmare|impossible|extreme|panic)\b/,
    tag: 'brutal',
    apply: (p) => (p.difficulty = 5),
  },
  {
    re: /\b(hard|tough|difficult|challenging|harder)\b/,
    tag: 'hard',
    apply: (p) => (p.difficulty = 4),
  },
  {
    re: /\b(easy|gentle|chill|beginner|relaxed|simple|calm|warm-?up)\b/,
    tag: 'easy',
    apply: (p) => (p.difficulty = 1),
  },
  {
    re: /\b(medium|normal|moderate|average)\b/,
    tag: 'medium',
    apply: (p) => (p.difficulty = 3),
  },
  {
    re: /\b(short|quick|tiny|small|brief)\b/,
    tag: 'short',
    apply: (p) => (p.length = 44),
  },
  {
    re: /\b(long|marathon|epic|huge|big|endless)\b/,
    tag: 'long',
    apply: (p) => (p.length = 84),
  },
  {
    re: new RegExp(String.raw`\b${NO}(phase|flips?|flipping)\b`),
    tag: 'phase-',
    apply: (p) => (p.phaseDensity = 0),
  },
  {
    re: /\b(phase|flips?|flipping|binary|blocks?)\b/,
    tag: 'phase+',
    apply: (p) => (p.phaseDensity = 0.75),
  },
  {
    re: new RegExp(String.raw`\b(${NO}(enemies|enemy|glitch(es)?)|peaceful|pacifist)\b`),
    tag: 'no enemies',
    apply: (p) => (p.glitches = 0),
  },
  {
    re: /\b(enemies|enemy|glitch(es)?|swarm|monsters?|bugs?)\b/,
    tag: 'enemies+',
    apply: (p) => (p.glitches = 3),
  },
  {
    re: new RegExp(String.raw`\b${NO}(shards?|gates?|collect(ibles|ing)?)\b`),
    tag: 'no shards',
    apply: (p) => (p.shards = 0),
  },
  {
    re: /\b(shards?|gates?|firewall|collect(ibles|ing)?|treasure|loot|explore)\b/,
    tag: 'shards+',
    apply: (p) => (p.shards = 3),
  },
];

/** Decode free text into room parameter overrides. Never throws. */
export function decodeRoomRequest(text: unknown): DecodedRequest {
  const out: DecodedRequest = { params: {}, tags: [] };
  if (typeof text !== 'string') return out;
  const s = text.toLowerCase().slice(0, 200);

  for (const [re, theme] of THEME_RULES) {
    if (re.test(s)) {
      out.params.theme = theme;
      out.tags.push(theme);
      break;
    }
  }

  // Each field is set by the first rule that mentions it.
  const seen = new Set<string>();
  for (const rule of RULES) {
    if (!rule.re.test(s)) continue;
    const probe: DecodedRequest['params'] = {};
    rule.apply(probe);
    const field = Object.keys(probe)[0];
    if (!field || seen.has(field)) continue;
    seen.add(field);
    rule.apply(out.params);
    out.tags.push(rule.tag);
  }

  // "difficulty 4" / "level 2" style numbers win over words.
  const num = /\b(?:difficulty|level|diff)\s*([1-5])\b/.exec(s);
  if (num) {
    out.params.difficulty = Number(num[1]);
    out.tags = out.tags.filter((t) => !['brutal', 'hard', 'easy', 'medium'].includes(t));
    out.tags.push(`difficulty ${num[1]}`);
  }

  return out;
}

const ADJ: Record<number, string> = {
  1: 'Gentle',
  2: 'Steady',
  3: 'Tangled',
  4: 'Hostile',
  5: 'Kernel',
};
const NOUN: Record<ThemeName, string> = {
  frost: 'Freeze',
  night: 'Packet',
  cave: 'Stack',
  dusk: 'Reboot',
  meadow: 'Sandbox',
};

/** A readable room name from the final params (offline path). */
export function roomNameFor(theme: ThemeName, difficulty: number): string {
  return `${ADJ[difficulty] ?? 'Odd'} ${NOUN[theme] ?? 'Room'}`;
}
