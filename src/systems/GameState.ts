import { bus } from '@/core/EventBus';
import { livesAfterHit } from '@/logic/assist';
import { assist } from '@/systems/Assist';
import { SHARD_POINTS } from '@/logic/shards';
import type { DeathCause, LevelStats, Phase } from '@/types';

export interface CheckpointState {
  levelId: string;
  /** World pixels of the respawn point. */
  x: number;
  y: number;
}

function emptyStats(): LevelStats {
  return { deaths: 0, shards: 0, shardsTotal: 0, elapsedMs: 0, phaseUses: 0, assisted: false };
}

/**
 * Run state that must survive a scene restart: lives, coins, score.
 *
 * Kept as a module singleton on purpose — restarting the GameScene (death,
 * retry) should not wipe the run.
 */
class GameState {
  lives = 3;
  /** Coins collected across the whole run (shown in the HUD). */
  coins = 0;
  score = 0;
  /** Coins collected in the current level (saved as the level best). */
  levelCoins = 0;
  currentLevelId = '';

  /* --- Signal Lost state (docs/CONTRACT.md section 6). Teammate A reads only. --- */

  /** Current world phase. Always 0 at level start and after every respawn. */
  phase: Phase = 0;
  levelStats: LevelStats = emptyStats();
  lastDeathCause: DeathCause | null = null;
  /** Last checkpoint touched in the current level, if any. */
  checkpoint: CheckpointState | undefined = undefined;
  /** Shard ids (`"x,y"` in tiles) collected in this level; survive respawns. */
  shardsCollected = new Set<string>();
  /** Highest Oracle hint tier the player has already read in this level. */
  oracleTierSeen = 0;
  /**
   * Deaths per level across attempts (game-over retries and R included), for
   * Oracle hint tiers. Cleared when the level is completed. levelStats.deaths
   * stays per attempt for the Result screen.
   */
  private hintDeaths = new Map<string, number>();

  startRun(levelId: string): void {
    this.lives = 3;
    this.coins = 0;
    this.score = 0;
    this.freshLevel(levelId);
  }

  /**
   * Called by GameScene on every scene start (fresh entry AND death restart).
   * Entering a different level starts it fresh; the same level is a respawn,
   * so checkpoint, shards and stats are kept.
   */
  startLevel(levelId: string): void {
    if (levelId !== this.currentLevelId) this.freshLevel(levelId);
    else this.respawn();
  }

  /**
   * Start a level from scratch: clears checkpoint, shards, stats and phase.
   * Use for Level Select entry, `R` restart, retry, and next level.
   */
  freshLevel(levelId: string): void {
    // A retry of the same level keeps the last death cause for Oracle hints.
    if (levelId !== this.currentLevelId) this.lastDeathCause = null;
    this.currentLevelId = levelId;
    this.levelCoins = 0;
    this.phase = 0;
    this.levelStats = emptyStats();
    this.checkpoint = undefined;
    this.shardsCollected = new Set<string>();
    this.oracleTierSeen = 0;
  }

  /** Restart after a death: keeps checkpoint, shards and stats; phase back to 0. */
  respawn(): void {
    this.levelCoins = 0;
    this.phase = 0;
  }

  /** Record a death (call before restarting the scene). */
  recordDeath(cause: DeathCause): void {
    this.lastDeathCause = cause;
    this.levelStats.deaths += 1;
    const id = this.currentLevelId;
    this.hintDeaths.set(id, (this.hintDeaths.get(id) ?? 0) + 1);
  }

  /** Deaths in this level across attempts, for Oracle hint tiers. */
  deathsForHints(levelId: string): number {
    return this.hintDeaths.get(levelId) ?? 0;
  }

  /** The player beat the level: hints start over next time. */
  clearHintDeaths(levelId: string): void {
    this.hintDeaths.delete(levelId);
  }

  addCoin(): void {
    this.coins += 1;
    this.levelCoins += 1;
    this.addScore(10);
    bus.emit('coins:changed', { coins: this.coins });
  }

  /** Collect a shard by id. Returns false if it was already collected. */
  collectShard(id: string): boolean {
    if (this.shardsCollected.has(id)) return false;
    this.shardsCollected.add(id);
    this.levelStats.shards = this.shardsCollected.size;
    this.addScore(SHARD_POINTS);
    bus.emit('shards:changed', {
      shards: this.levelStats.shards,
      total: this.levelStats.shardsTotal,
    });
    return true;
  }

  /** Checkpoint refill (contract rule 3.5). */
  refillLives(max = 3): void {
    this.lives = Math.max(this.lives, max);
    bus.emit('lives:changed', { lives: this.lives });
  }

  addScore(points: number): void {
    this.score += points;
    bus.emit('score:changed', { score: this.score });
  }

  /** Returns true when the player still has lives left. */
  loseLife(): boolean {
    // Assist mode (src/logic/assist.ts): hits never cost a life.
    this.lives = livesAfterHit(this.lives, assist.enabled);
    bus.emit('lives:changed', { lives: this.lives });
    return this.lives > 0;
  }

  reset(): void {
    this.lives = 3;
    this.coins = 0;
    this.score = 0;
    this.freshLevel('');
  }
}

export const gameState = new GameState();
