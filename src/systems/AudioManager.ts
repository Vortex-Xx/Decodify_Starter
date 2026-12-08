import { gameState } from '@/systems/GameState';

/**
 * Pure WebAudio synthesiser for sound effects and looping chiptune music
 * (docs/CONTRACT.md section 7). Zero audio files; never throws.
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

const MUTE_STORAGE_KEY = 'decodify.muted';
const MASTER_VOLUME = 0.2;
const MUSIC_GAIN = 0.26;

interface ThemeTrack {
  bpm: number;
  melody: number[]; // MIDI notes (0 = rest)
  bass: number[]; // MIDI notes (0 = rest)
  wave: OscillatorType;
}

const TRACKS: Record<string, ThemeTrack> = {
  frost: {
    bpm: 118,
    wave: 'triangle',
    // A minor icy winter motif (16 eighth-note steps)
    melody: [69, 0, 72, 76, 74, 0, 72, 71, 69, 0, 67, 69, 72, 0, 71, 0],
    bass: [45, 0, 45, 0, 41, 0, 41, 0, 43, 0, 43, 0, 40, 0, 44, 0],
  },
  night: {
    bpm: 126,
    wave: 'square',
    // D minor nocturnal synth pulse
    melody: [62, 69, 65, 0, 67, 69, 70, 0, 69, 65, 64, 0, 62, 0, 61, 0],
    bass: [38, 38, 0, 38, 46, 46, 0, 46, 43, 43, 0, 43, 45, 0, 45, 0],
  },
  cave: {
    bpm: 104,
    wave: 'triangle',
    // E minor deep subterranean echo
    melody: [64, 0, 67, 0, 71, 70, 67, 0, 64, 0, 62, 64, 67, 0, 66, 0],
    bass: [40, 0, 0, 40, 43, 0, 0, 43, 38, 0, 0, 38, 42, 0, 47, 0],
  },
  dusk: {
    bpm: 114,
    wave: 'triangle',
    // C minor warm twilight groove
    melody: [60, 0, 63, 67, 65, 0, 63, 62, 60, 0, 67, 70, 67, 0, 65, 0],
    bass: [36, 0, 36, 0, 41, 0, 41, 0, 39, 0, 39, 0, 43, 0, 43, 0],
  },
  meadow: {
    bpm: 122,
    wave: 'triangle',
    // C major upbeat bright adventure
    melody: [64, 0, 67, 72, 71, 0, 67, 69, 67, 0, 64, 62, 64, 0, 67, 0],
    bass: [48, 0, 48, 0, 43, 0, 43, 0, 45, 0, 45, 0, 43, 0, 47, 0],
  },
};

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function loadMuted(): boolean {
  try {
    if (typeof window === 'undefined' || typeof localStorage === 'undefined') return false;
    return localStorage.getItem(MUTE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function saveMuted(value: boolean): void {
  try {
    if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
    localStorage.setItem(MUTE_STORAGE_KEY, value ? '1' : '0');
  } catch {
    // Ignore storage quota / private browsing errors
  }
}

class WebAudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = loadMuted();
  private listenersAttached = false;

  // Music scheduler state
  private musicTheme: string | null = null;
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private nextNoteTime = 0;
  private stepIndex = 0;
  private talkTick = 0;

  constructor() {
    this.attachGlobalListeners();
  }

  private attachGlobalListeners(): void {
    if (this.listenersAttached || typeof window === 'undefined') return;
    this.listenersAttached = true;

    const unlock = () => {
      try {
        const ctx = this.ensureContext();
        if (ctx && ctx.state === 'suspended') {
          void ctx.resume();
        }
        if (this.musicTheme && !this.musicTimer) {
          this.beginScheduler();
        }
      } catch {
        // Safe no-op
      }
    };

    try {
      window.addEventListener('pointerdown', unlock, { passive: true });
      window.addEventListener('keydown', (e: KeyboardEvent) => {
        unlock();
        if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        if (e.code === 'KeyM') {
          this.setMuted(!this.muted);
        }
      });
    } catch {
      // Safe no-op in non-browser environments
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.ctx) return this.ctx;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : MASTER_VOLUME;
      master.connect(ctx.destination);

      const music = ctx.createGain();
      music.gain.value = MUSIC_GAIN;
      music.connect(master);

      this.ctx = ctx;
      this.masterGain = master;
      this.musicGain = music;
      return ctx;
    } catch {
      return null;
    }
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer) return this.noiseBuffer;
    const len = Math.floor(ctx.sampleRate * 0.15);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
    return buf;
  }

  private tone(
    ctx: AudioContext,
    dest: AudioNode,
    opts: {
      type: OscillatorType;
      freqStart: number;
      freqEnd?: number;
      startTime: number;
      duration: number;
      gain: number;
      filterFreq?: number;
    },
  ): void {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = opts.type;
    osc.frequency.setValueAtTime(opts.freqStart, opts.startTime);
    if (opts.freqEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, opts.freqEnd),
        opts.startTime + opts.duration,
      );
    }

    env.gain.setValueAtTime(0.0001, opts.startTime);
    env.gain.linearRampToValueAtTime(opts.gain, opts.startTime + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, opts.startTime + opts.duration);

    if (opts.filterFreq !== undefined) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(opts.filterFreq, opts.startTime);
      osc.connect(filter);
      filter.connect(env);
    } else {
      osc.connect(env);
    }

    env.connect(dest);
    osc.start(opts.startTime);
    osc.stop(opts.startTime + opts.duration + 0.015);
  }

  private noiseTick(ctx: AudioContext, dest: AudioNode, startTime: number, duration: number, gain: number): void {
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1800, startTime);
    const env = ctx.createGain();
    env.gain.setValueAtTime(gain, startTime);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    src.connect(filter);
    filter.connect(env);
    env.connect(dest);
    src.start(startTime);
    src.stop(startTime + duration + 0.01);
  }

  setMuted(m: boolean): void {
    this.muted = m;
    saveMuted(m);
    try {
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(m ? 0 : MASTER_VOLUME, this.ctx.currentTime, 0.015);
      }
    } catch {
      // Safe no-op
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  play(name: SfxName): void {
    if (this.muted) return;
    try {
      const ctx = this.ensureContext();
      if (!ctx || !this.masterGain) return;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      const t = ctx.currentTime;
      const out = this.masterGain;

      switch (name) {
        case 'jump':
          this.tone(ctx, out, {
            type: 'square',
            freqStart: 240,
            freqEnd: 590,
            startTime: t,
            duration: 0.11,
            gain: 0.35,
            filterFreq: 2400,
          });
          break;

        case 'land':
          this.tone(ctx, out, {
            type: 'triangle',
            freqStart: 150,
            freqEnd: 65,
            startTime: t,
            duration: 0.055,
            gain: 0.3,
          });
          break;

        case 'coin':
          this.tone(ctx, out, {
            type: 'square',
            freqStart: 987.77,
            startTime: t,
            duration: 0.07,
            gain: 0.28,
            filterFreq: 3200,
          });
          this.tone(ctx, out, {
            type: 'square',
            freqStart: 1318.51,
            startTime: t + 0.06,
            duration: 0.14,
            gain: 0.28,
            filterFreq: 3400,
          });
          break;

        case 'shard': {
          const notes = [659.25, 987.77, 1318.51, 1661.22];
          notes.forEach((hz, i) => {
            this.tone(ctx, out, {
              type: 'triangle',
              freqStart: hz,
              startTime: t + i * 0.055,
              duration: 0.18,
              gain: 0.38,
            });
            this.tone(ctx, out, {
              type: 'sine',
              freqStart: hz * 2,
              startTime: t + i * 0.055,
              duration: 0.12,
              gain: 0.14,
            });
          });
          break;
        }

        case 'stomp':
          this.tone(ctx, out, {
            type: 'triangle',
            freqStart: 180,
            freqEnd: 52,
            startTime: t,
            duration: 0.11,
            gain: 0.55,
          });
          this.noiseTick(ctx, out, t, 0.05, 0.32);
          break;

        case 'hurt':
          this.tone(ctx, out, {
            type: 'sawtooth',
            freqStart: 360,
            freqEnd: 130,
            startTime: t,
            duration: 0.19,
            gain: 0.35,
            filterFreq: 1600,
          });
          break;

        case 'death':
          [340, 240, 140].forEach((hz, i) => {
            this.tone(ctx, out, {
              type: 'sawtooth',
              freqStart: hz,
              freqEnd: hz * 0.72,
              startTime: t + i * 0.09,
              duration: 0.11,
              gain: 0.34,
              filterFreq: 1400,
            });
          });
          break;

        case 'phase': {
          // Clearly distinct sweep direction for phase 1 (bright rising) vs phase 0 (cool falling)
          const toPhaseOne = gameState.phase === 1;
          this.tone(ctx, out, {
            type: 'sawtooth',
            freqStart: toPhaseOne ? 260 : 680,
            freqEnd: toPhaseOne ? 680 : 280,
            startTime: t,
            duration: 0.13,
            gain: 0.32,
            filterFreq: toPhaseOne ? 2800 : 1900,
          });
          this.tone(ctx, out, {
            type: 'sine',
            freqStart: toPhaseOne ? 520 : 920,
            freqEnd: toPhaseOne ? 1040 : 440,
            startTime: t + 0.015,
            duration: 0.11,
            gain: 0.22,
          });
          break;
        }

        case 'phaseDenied':
          this.tone(ctx, out, {
            type: 'square',
            freqStart: 120,
            freqEnd: 92,
            startTime: t,
            duration: 0.07,
            gain: 0.34,
            filterFreq: 600,
          });
          this.tone(ctx, out, {
            type: 'square',
            freqStart: 105,
            freqEnd: 82,
            startTime: t + 0.08,
            duration: 0.08,
            gain: 0.32,
            filterFreq: 550,
          });
          break;

        case 'gate': {
          const cascade = [880, 660, 990, 740, 1175, 1480];
          cascade.forEach((hz, i) => {
            this.tone(ctx, out, {
              type: 'square',
              freqStart: hz,
              startTime: t + i * 0.045,
              duration: 0.08,
              gain: 0.26,
              filterFreq: 2800,
            });
          });
          break;
        }

        case 'checkpoint':
          [523.25, 659.25, 783.99, 1046.5].forEach((hz, i) => {
            this.tone(ctx, out, {
              type: 'triangle',
              freqStart: hz,
              startTime: t + i * 0.06,
              duration: 0.22,
              gain: 0.34,
            });
          });
          break;

        case 'pulse':
          this.tone(ctx, out, {
            type: 'sawtooth',
            freqStart: 920,
            freqEnd: 220,
            startTime: t,
            duration: 0.08,
            gain: 0.22,
            filterFreq: 3000,
          });
          this.noiseTick(ctx, out, t, 0.04, 0.18);
          break;

        case 'win': {
          const fanfare = [523.25, 659.25, 783.99, 1046.5];
          fanfare.forEach((hz, i) => {
            const dur = i === fanfare.length - 1 ? 0.38 : 0.11;
            this.tone(ctx, out, {
              type: 'square',
              freqStart: hz,
              startTime: t + i * 0.1,
              duration: dur,
              gain: 0.28,
              filterFreq: 3000,
            });
            this.tone(ctx, out, {
              type: 'triangle',
              freqStart: hz * 0.5,
              startTime: t + i * 0.1,
              duration: dur,
              gain: 0.24,
            });
          });
          break;
        }

        case 'select':
          this.tone(ctx, out, {
            type: 'triangle',
            freqStart: 660,
            freqEnd: 820,
            startTime: t,
            duration: 0.04,
            gain: 0.26,
          });
          break;

        case 'talk': {
          const base = 460 + ((this.talkTick++ * 47) % 140);
          this.tone(ctx, out, {
            type: 'square',
            freqStart: base,
            startTime: t,
            duration: 0.035,
            gain: 0.18,
            filterFreq: 1800,
          });
          break;
        }
      }
    } catch {
      // Never throw
    }
  }

  startMusic(theme = 'frost'): void {
    try {
      const normalized = theme in TRACKS ? theme : 'frost';
      if (this.musicTheme === normalized && this.musicTimer) return;
      this.musicTheme = normalized;
      this.stepIndex = 0;

      const ctx = this.ensureContext();
      if (!ctx) return;
      if (this.musicTimer) {
        clearInterval(this.musicTimer);
        this.musicTimer = null;
      }
      if (ctx.state === 'running') {
        this.beginScheduler();
      }
    } catch {
      // Never throw
    }
  }

  stopMusic(): void {
    try {
      this.musicTheme = null;
      if (this.musicTimer) {
        clearInterval(this.musicTimer);
        this.musicTimer = null;
      }
    } catch {
      // Never throw
    }
  }

  private beginScheduler(): void {
    if (!this.ctx || !this.musicGain || !this.musicTheme) return;
    if (this.musicTimer) return;
    this.nextNoteTime = this.ctx.currentTime + 0.05;

    this.musicTimer = setInterval(() => {
      try {
        if (!this.ctx || !this.musicGain || !this.musicTheme) return;
        if (this.ctx.state !== 'running') return;
        const track = TRACKS[this.musicTheme] ?? TRACKS.frost;
        const stepDur = 60 / track.bpm / 2; // eighth note
        const lookahead = 0.16;

        while (this.nextNoteTime < this.ctx.currentTime + lookahead) {
          const i = this.stepIndex % track.melody.length;
          const mel = track.melody[i];
          const bas = track.bass[i];

          if (mel > 0) {
            this.tone(this.ctx, this.musicGain, {
              type: track.wave,
              freqStart: midiToHz(mel),
              startTime: this.nextNoteTime,
              duration: stepDur * 0.78,
              gain: 0.24,
              filterFreq: 1800,
            });
          }
          if (bas > 0) {
            this.tone(this.ctx, this.musicGain, {
              type: 'triangle',
              freqStart: midiToHz(bas),
              startTime: this.nextNoteTime,
              duration: stepDur * 0.85,
              gain: 0.34,
              filterFreq: 700,
            });
          }

          this.nextNoteTime += stepDur;
          this.stepIndex = (this.stepIndex + 1) % track.melody.length;
        }
      } catch {
        // Never throw
      }
    }, 55);
  }
}

const manager = new WebAudioManager();

export const sfx: {
  play(name: SfxName): void;
  setMuted(m: boolean): void;
  isMuted(): boolean;
  startMusic(theme?: string): void;
  stopMusic(): void;
} = {
  play(name: SfxName): void {
    manager.play(name);
  },
  setMuted(m: boolean): void {
    manager.setMuted(m);
  },
  isMuted(): boolean {
    return manager.isMuted();
  },
  startMusic(theme?: string): void {
    manager.startMusic(theme);
  },
  stopMusic(): void {
    manager.stopMusic();
  },
};
