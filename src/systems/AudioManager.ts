/**
 * Sound effects and music (docs/CONTRACT.md section 7).
 *
 * SCAFFOLD STUB: every call is a no-op. Teammate A replaces the body with
 * WebAudio synthesis. Keep the exported shape exactly as is: engine code
 * calls `sfx.play(name)` and must never see this throw.
 */

export type SfxName =
  | 'jump'
  | 'land'
  | 'coin'
  | 'shard'
  | 'stomp'
  | 'hurt'
  | 'death'
  | 'phase'
  | 'phaseDenied'
  | 'gate'
  | 'checkpoint'
  | 'pulse'
  | 'win'
  | 'select'
  | 'talk';

let muted = false;

export const sfx: {
  play(name: SfxName): void;
  setMuted(m: boolean): void;
  isMuted(): boolean;
  startMusic(theme?: string): void;
  stopMusic(): void;
} = {
  play(_name: SfxName): void {},
  setMuted(m: boolean): void {
    muted = m;
  },
  isMuted(): boolean {
    return muted;
  },
  startMusic(_theme?: string): void {},
  stopMusic(): void {},
};
