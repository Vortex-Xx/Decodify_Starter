import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { addSnowfall } from '@/core/background';
import { bus } from '@/core/EventBus';
import { getLevel, nextLevel } from '@/levels/worlds';
import { sfx } from '@/systems/AudioManager';
import { gameState } from '@/systems/GameState';
import { save } from '@/systems/SaveManager';
import { applyEarnedWorldUnlocks, gateForLevel, isPlayable } from '@/systems/WorldUnlocks';
import { Button } from '@/ui/Button';
import type { LevelDef, RunResult } from '@/types';

function formatTime(ms: number): string {
  const totalSec = Math.max(0, ms) / 1000;
  const mins = Math.floor(totalSec / 60);
  const secs = (totalSec % 60).toFixed(1).padStart(4, '0');
  return `${mins}:${secs}`;
}

/**
 * 1 to 3 star rating rule:
 *  - 1 star: level cleared
 *  - 2 stars: cleared with <= 2 deaths
 *  - 3 stars: 0 deaths AND all shards collected (or >= 50% of coins on shard-free levels)
 */
function computeStars(data: RunResult, level?: LevelDef): number {
  if (data.outcome !== 'complete') return 0;
  const deaths = data.stats?.deaths ?? 0;
  const shards = data.stats?.shards ?? 0;
  const shardsTotal = data.stats?.shardsTotal ?? 0;
  const levelCoinsTotal = level?.objects?.filter((o) => o.type === 'coin').length ?? 0;

  let stars = 1;
  if (deaths <= 2) stars = 2;
  const objectiveMet =
    shardsTotal > 0 ? shards >= shardsTotal : data.coins >= Math.ceil(levelCoinsTotal * 0.5);
  if (deaths === 0 && objectiveMet) stars = 3;
  return stars;
}

/** End-of-level / game-over / finale "DECODED" screen. */
export class ResultScene extends Phaser.Scene {
  private result!: RunResult;

  constructor() {
    super(SCENES.RESULT);
  }

  create(data: RunResult): void {
    this.result = data;
    const complete = data.outcome === 'complete';
    const isFinale = complete && data.levelId === '3-1';
    const level = getLevel(data.levelId);
    const nextCandidate = nextLevel(data.levelId);

    const stars = complete ? computeStars(data, level) : 0;
    if (complete) {
      save.recordBest(data.levelId, {
        coins: data.coins,
        score: data.score,
        // Assisted runs never set a best time.
        bestTimeMs:
          !data.stats?.assisted && data.stats?.elapsedMs && data.stats.elapsedMs > 0
            ? data.stats.elapsedMs
            : undefined,
        stars,
      });
    }
    // Star-gated worlds (src/logic/worldGate.ts): unlock what this run earned,
    // and only offer "Next" when that level is really unlocked.
    const newlyUnlocked = complete ? applyEarnedWorldUnlocks() : [];
    const next = nextCandidate && isPlayable(nextCandidate.id) ? nextCandidate : undefined;
    const gate = complete && nextCandidate && !next ? gateForLevel(nextCandidate.id) : null;
    const best = save.bestFor(data.levelId);

    const bgColor = isFinale ? 0x091a2e : complete ? 0x0d2122 : 0x24111a;
    this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, bgColor, 0.95)
      .setOrigin(0)
      .setDepth(DEPTH.background);

    if (isFinale) {
      addSnowfall(this, 44, DEPTH.overlay - 1);
    }

    const isChallenge = complete && data.levelId.startsWith('gen-');
    const heading = isFinale
      ? 'SIGNAL DECODED'
      : isChallenge
        ? 'CHALLENGE CLEARED'
        : complete
          ? 'RELAY RESTORED'
          : 'SIGNAL LOST';
    const headingColor = isFinale ? '#64f4ff' : complete ? '#7ef2d0' : '#ff9aa8';

    this.add
      .text(GAME.WIDTH / 2, isFinale ? 76 : 86, heading, {
        fontFamily: GAME.FONT,
        fontSize: isFinale ? '56px' : '50px',
        fontStyle: 'bold',
        color: headingColor,
        stroke: '#070d18',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    const subText = isFinale
      ? 'Core Dump cleared — Frostbyte Peaks relay network is back online.'
      : `${data.levelId}  ·  ${level?.name ?? data.levelId}`;
    this.add
      .text(GAME.WIDTH / 2, isFinale ? 128 : 136, subText, {
        fontFamily: isFinale ? GAME.MONO : GAME.FONT,
        fontSize: isFinale ? '14px' : '19px',
        color: isFinale ? '#ffe9a8' : '#eaf3ff',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    // Star rating on completion
    if (complete) {
      const starStr = '★'.repeat(stars) + '☆'.repeat(3 - stars);
      this.add
        .text(GAME.WIDTH / 2, 174, starStr, {
          fontFamily: GAME.FONT,
          fontSize: '32px',
          color: '#ffd166',
          stroke: '#070d18',
          strokeThickness: 5,
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay);
    }

    // Stats card
    const stats = data.stats;
    const rows: string[] = [];
    if (stats) {
      // Assisted runs are marked (and never set a best time, see above).
      const assistTag = stats.assisted ? '  (ASSIST)' : '';
      rows.push(`Time            ${formatTime(stats.elapsedMs)}${assistTag}`);
      rows.push(`Deaths          ${stats.deaths}`);
      if (stats.shardsTotal > 0) {
        rows.push(`Shards          ${stats.shards} / ${stats.shardsTotal}`);
      }
      rows.push(`Phase shifts    ${stats.phaseUses}`);
    }
    rows.push(`Coins           ${data.coins}`);
    rows.push(`Score           ${data.score}`);

    this.add
      .rectangle(GAME.WIDTH / 2, 274, 380, Math.max(120, rows.length * 24 + 26), 0x0f1b2e, 0.9)
      .setStrokeStyle(2, isFinale ? 0x64f4ff : complete ? 0x7ef2d0 : 0xff8b94, 0.45)
      .setDepth(DEPTH.overlay - 1);

    this.add
      .text(GAME.WIDTH / 2, 274, rows.join('\n'), {
        fontFamily: GAME.MONO,
        fontSize: '15px',
        color: '#dbe7ff',
        align: 'left',
        lineSpacing: 7,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    if (complete && best) {
      const bestParts = [`${best.coins} coins`, `${best.score} pts`];
      if (best.bestTimeMs !== undefined) bestParts.push(formatTime(best.bestTimeMs));
      this.add
        .text(GAME.WIDTH / 2, 356, `BEST: ${bestParts.join('  ·  ')}`, {
          fontFamily: GAME.MONO,
          fontSize: '12px',
          color: '#9fb4cc',
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay);
    }

    const gateNote = gate
      ? `${gate.worldName.toUpperCase()} LOCKED  ·  ★ ${gate.have}/${gate.need} IN ${gate.fromWorld.toUpperCase()}  ·  REPLAY FOR STARS`
      : newlyUnlocked.length > 0
        ? `★ NEW WORLD UNLOCKED: ${newlyUnlocked
            .map((id) => gateForLevel(id)?.worldName ?? id)
            .join(', ')
            .toUpperCase()}`
        : '';
    if (gateNote) {
      this.add
        .text(GAME.WIDTH / 2, GAME.HEIGHT - 46, gateNote, {
          fontFamily: GAME.MONO,
          fontSize: '12px',
          fontStyle: 'bold',
          color: gate ? '#ffd166' : '#7ef2d0',
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay);
    }

    if (complete && next) {
      new Button(this, GAME.WIDTH / 2, 404, `Next: ${next.id} ${next.name}`, {
        primary: true,
        onClick: () => this.startNext(next.id),
      });
      new Button(this, GAME.WIDTH / 2, 462, 'Retry this sector', { onClick: () => this.retry() });
    } else {
      new Button(this, GAME.WIDTH / 2, 404, complete ? 'Back to level select' : 'Try again', {
        primary: true,
        onClick: () => (complete ? this.toSelect() : this.retry()),
      });
      new Button(this, GAME.WIDTH / 2, 462, complete ? 'Replay sector' : 'Level select', {
        onClick: () => (complete ? this.retry() : this.toSelect()),
      });
    }

    this.add
      .text(
        GAME.WIDTH / 2,
        GAME.HEIGHT - 22,
        complete && next
          ? 'ENTER  next      R  retry      ESC  level select'
          : 'ENTER  continue      R  retry      ESC  level select',
        { fontFamily: GAME.MONO, fontSize: '12px', color: '#c9d6e8' },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.input.keyboard?.on('keydown-ENTER', () => {
      if (complete && next) this.startNext(next.id);
      else if (complete) this.toSelect();
      else this.retry();
    });
    this.input.keyboard?.on('keydown-ESC', () => this.toSelect());
    this.input.keyboard?.on('keydown-R', () => this.retry());
  }

  private startNext(levelId: string): void {
    sfx.play('select');
    gameState.freshLevel(levelId);
    this.scene.start(SCENES.GAME, { levelId });
  }

  private retry(): void {
    sfx.play('select');
    gameState.startRun(this.result.levelId);
    this.scene.start(SCENES.GAME, { levelId: this.result.levelId });
  }

  private toSelect(): void {
    sfx.play('select');
    bus.emit('toast', { text: '' });
    gameState.reset();
    this.scene.start(SCENES.LEVEL_SELECT);
  }
}
