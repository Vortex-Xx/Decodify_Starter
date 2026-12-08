import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { TUNING } from '@/config/physics';
import { resolveTheme } from '@/config/theme';
import { createBackground } from '@/core/background';
import { bus } from '@/core/EventBus';
import { TEX } from '@/core/textures';
import { createPlayer } from '@/content/player';
import type { Checkpoint } from '@/entities/Checkpoint';
import type { Coin } from '@/entities/Coin';
import type { Enemy } from '@/entities/Enemy';
import type { FirewallGate } from '@/entities/FirewallGate';
import type { MovingPlatform } from '@/entities/MovingPlatform';
import type { Npc } from '@/entities/Npc';
import type { Player } from '@/entities/Player';
import type { Shard } from '@/entities/Shard';
import type { Spring } from '@/entities/Spring';
import { getLevel, nextLevel, WORLDS } from '@/levels/worlds';
import { worldStartingWith } from '@/logic/worldGate';
import { countShards, gateOpen } from '@/logic/shards';
import { gameState } from '@/systems/GameState';
import { assist } from '@/systems/Assist';
import { input } from '@/systems/InputManager';
import { LevelManager } from '@/systems/LevelManager';
import { PhaseSystem } from '@/systems/PhaseSystem';
import { SceneFx } from '@/systems/SceneFx';
import { sfx } from '@/systems/AudioManager';
import { juice } from '@/systems/Juice';
import { save } from '@/systems/SaveManager';
import { TuningPanel } from '@/ui/TuningPanel';
import type { DeathCause, LevelDef, RunResult } from '@/types';

export interface WorldGroups {
  coins: Phaser.Physics.Arcade.Group;
  enemies: Phaser.Physics.Arcade.Group;
  npcs: Phaser.Physics.Arcade.StaticGroup;
  springs: Phaser.Physics.Arcade.StaticGroup;
  hazards: Phaser.Physics.Arcade.StaticGroup;
  platforms: Phaser.Physics.Arcade.Group;
  phaseBlocks: Phaser.Physics.Arcade.StaticGroup;
  checkpoints: Phaser.Physics.Arcade.StaticGroup;
  shards: Phaser.Physics.Arcade.Group;
  gates: Phaser.Physics.Arcade.StaticGroup;
}

interface GameSceneData {
  levelId?: string;
  /** Set only by the death restart: keep checkpoint, shards and stats. */
  respawn?: boolean;
}

/**
 * The level scene: builds the world, owns the player, and resolves every
 * interaction (collect, stomp, hurt, bounce, finish).
 *
 * Deliberately flat — you can read it top to bottom. Systems live in
 * `src/systems` so this file stays about *rules*, not plumbing.
 */
export class GameScene extends Phaser.Scene {
  groups!: WorldGroups;
  level!: LevelManager;
  player!: Player;
  levelDef!: LevelDef;
  phase!: PhaseSystem;
  /** Visual-only effects (intro card, ambient particles, sweeps, trails). */
  fx!: SceneFx;

  private finished = false;
  private dying = false;
  private deathBannerShown = false;
  private tuning?: TuningPanel;
  private lookAheadX = 0;
  /** Last-seen platform positions, so we can compute their per-frame motion. */
  private platformPrev = new Map<MovingPlatform, { x: number; y: number }>();

  constructor() {
    super(SCENES.GAME);
  }

  create(data: GameSceneData): void {
    const levelId = data.levelId ?? gameState.currentLevelId;
    const def = getLevel(levelId);
    if (!def) {
      this.scene.start(SCENES.LEVEL_SELECT);
      return;
    }

    this.levelDef = def;
    this.finished = false;
    this.dying = false;
    this.deathBannerShown = false;
    this.lookAheadX = 0;
    this.platformPrev.clear();
    // Death restarts respawn; every other entry (R, pause restart, level
    // select, retry, next level) starts the level fresh.
    if (data.respawn && gameState.currentLevelId === def.id) gameState.respawn();
    else gameState.freshLevel(def.id);
    input.clearTransient();

    this.physics.world.gravity.y = TUNING.gravity;

    const theme = resolveTheme(def.theme);
    createBackground(this, theme, (def.map[0]?.length ?? 0) * GAME.TILE_SIZE, def.theme);

    this.groups = {
      coins: this.physics.add.group({ allowGravity: false }),
      enemies: this.physics.add.group(),
      npcs: this.physics.add.staticGroup(),
      springs: this.physics.add.staticGroup(),
      hazards: this.physics.add.staticGroup(),
      platforms: this.physics.add.group({ allowGravity: false }),
      phaseBlocks: this.physics.add.staticGroup(),
      checkpoints: this.physics.add.staticGroup(),
      shards: this.physics.add.group({ allowGravity: false }),
      gates: this.physics.add.staticGroup(),
    };
    this.phase = new PhaseSystem(this);
    this.fx = new SceneFx(this);
    this.fx.ambient(def.theme ?? 'meadow');

    gameState.levelStats.shardsTotal = countShards(def.objects);
    gameState.levelStats.shards = gameState.shardsCollected.size;

    this.level = new LevelManager(this, def);
    this.level.build();
    // Re-evaluated on every (re)start: gates already satisfied stay open.
    this.checkGates(false);

    const cp = gameState.checkpoint;
    const spawn =
      cp && cp.levelId === def.id
        ? { x: cp.x, y: cp.y }
        : this.level.tileToWorld(def.playerStart.x, def.playerStart.y);
    this.player = createPlayer(this, spawn.x, spawn.y);

    this.setupCamera();
    this.setupCollisions();
    this.phase.apply();

    // HUD is a parallel scene so it never scrolls or fades with the camera.
    this.scene.launch(SCENES.HUD, { levelId: def.id });
    this.scene.bringToTop(SCENES.HUD);
    // Title card only on a fresh entry, not on every death respawn.
    if (!data.respawn) this.fx.levelIntro(def.id, def.name, theme.accent);

    bus.emit('level:started', {
      levelId: def.id,
      name: def.name,
      hint: def.hint,
      lives: gameState.lives,
      coins: gameState.coins,
      score: gameState.score,
    });

    bus.emit('shards:changed', {
      shards: gameState.levelStats.shards,
      total: gameState.levelStats.shardsTotal,
    });

    sfx.startMusic(def.theme ?? 'meadow');
    this.bindKeys();

    // A key pressed while paused (e.g. X) must not fire on resume.
    const onResume = (): void => input.clearTransient();
    this.events.on(Phaser.Scenes.Events.RESUME, onResume);

    this.events.once('shutdown', () => {
      this.events.off(Phaser.Scenes.Events.RESUME, onResume);
      this.scene.stop(SCENES.HUD);
      this.tuning?.destroy();
      this.tuning = undefined;
    });
  }

  override update(time: number, delta: number): void {
    if (!this.level || !this.player) return;

    // Live-tunable gravity.
    this.physics.world.gravity.y = TUNING.gravity;

    if (this.finished || this.dying) return;

    // Only ticks while actually playing: pause stops update, so time stops too.
    gameState.levelStats.elapsedMs += delta;
    if (assist.enabled) gameState.levelStats.assisted = true;

    if (input.consumePhase()) this.flipPhase();
    this.player.update(time, delta);
    this.fx.trail(this.player, time, gameState.phase);
    this.carryRiders();
    this.updateCameraLookAhead(delta);

    if (this.player.y > this.level.heightPx + 120) this.killPlayer('pit');
  }

  /* ------------------------------------------------------------- setup */

  private setupCamera(): void {
    const cam = this.cameras.main;
    const isTall = this.level.heightPx > GAME.HEIGHT + 64;
    cam.setZoom(1); // a punch interrupted by a restart must not stick
    cam.setBounds(0, 0, this.level.widthPx, Math.max(this.level.heightPx, GAME.HEIGHT));
    cam.startFollow(this.player, true, 0.14, isTall ? 0.16 : 0.14);
    cam.setDeadzone(isTall ? 110 : 130, isTall ? 56 : 82);
    cam.fadeIn(220, 0, 0, 0);
  }

  private updateCameraLookAhead(delta: number): void {
    const vx = this.player.body.velocity.x;
    const target = vx > 40 ? -52 : vx < -40 ? 52 : this.lookAheadX * 0.92;
    const blend = Math.min(1, (delta / 1000) * 4.5);
    this.lookAheadX += (target - this.lookAheadX) * blend;
    this.cameras.main.followOffset.x = Math.round(this.lookAheadX);
  }

  private setupCollisions(): void {
    this.physics.add.collider(this.player, this.level.solids);
    this.physics.add.collider(this.player, this.level.oneways);
    this.physics.add.collider(this.player, this.groups.platforms);
    this.physics.add.collider(this.player, this.groups.phaseBlocks);
    this.physics.add.collider(this.player, this.groups.gates);

    this.physics.add.collider(this.groups.enemies, this.level.solids);
    this.physics.add.collider(this.groups.enemies, this.level.oneways);
    this.physics.add.collider(this.groups.enemies, this.groups.platforms);
    this.physics.add.collider(this.groups.enemies, this.groups.phaseBlocks);
    this.physics.add.collider(this.groups.enemies, this.groups.gates);
    this.physics.add.collider(this.groups.enemies, this.groups.enemies);

    this.physics.add.overlap(this.player, this.groups.coins, (_p, object) => {
      this.handleCoin(object as Coin);
    });

    this.physics.add.overlap(this.player, this.groups.enemies, (_p, object) => {
      this.handleEnemy(object as Enemy);
    });

    this.physics.add.overlap(this.player, this.groups.hazards, (_p, object) => {
      // Hazards may name their own cause (e.g. pulse); spikes are the default.
      const cause = (object as { deathCause?: DeathCause }).deathCause ?? 'spikes';
      this.killPlayer(cause);
    });

    this.physics.add.overlap(this.player, this.groups.shards, (_p, object) => {
      this.handleShard(object as Shard);
    });

    this.physics.add.overlap(this.player, this.groups.checkpoints, (_p, object) => {
      this.handleCheckpoint(object as Checkpoint);
    });

    this.physics.add.overlap(this.player, this.groups.springs, (_p, object) => {
      this.handleSpring(object as Spring);
    });

    this.physics.add.overlap(this.player, this.groups.npcs, (_p, object) => {
      (object as Npc).talk(this.time.now);
    });

    if (this.level.goal) {
      this.physics.add.overlap(this.player, this.level.goal, () => {
        this.completeLevel();
      });
    }
  }

  private bindKeys(): void {
    this.input.keyboard?.on('keydown-ESC', () => this.pauseGame());
    this.input.keyboard?.on('keydown-P', () => this.pauseGame());
    this.input.keyboard?.on('keydown-R', () => {
      if (!this.finished) this.scene.restart({ levelId: this.levelDef.id });
    });
    this.input.keyboard?.on('keydown-BACKTICK', () => {
      if (!this.tuning) this.tuning = new TuningPanel(this);
      this.tuning.toggle();
    });
  }

  /* ------------------------------------------------------- interaction */

  private flipPhase(): void {
    const body = this.player.body;
    this.phase.tryFlip(
      { x: body.x, y: body.y, width: body.width, height: body.height },
      { x: this.player.x, y: this.player.y },
    );
  }

  private handleCoin(coin: Coin): void {
    if (!coin.collect()) return;
    gameState.addCoin();
    sfx.play('coin');
    this.burst(coin.x, coin.y, 0xffd166, 6);
  }

  private handleEnemy(enemy: Enemy): void {
    if (!enemy.alive || enemy.harmless) return;

    const player = this.player;
    const stomping = player.body.velocity.y > 40 && player.body.bottom <= enemy.body.top + 18;

    if (stomping) {
      enemy.kill();
      player.bounce();
      gameState.addScore(enemy.points);
      sfx.play('stomp');
      juice.hitstop(this, 60);
      juice.popText(this, enemy.x, enemy.y - 20, `+${enemy.points}`);
      this.burst(enemy.x, enemy.y, 0x9a6cff, 8);
      this.cameras.main.shake(70, 0.0035);
      return;
    }

    if (!player.hurt(enemy.x, this.time.now)) return;
    sfx.play('hurt');
    this.cameras.main.shake(95, 0.0055);
    this.burst(player.x, player.y, 0xff6b6b, 5);
    if (!gameState.loseLife()) {
      gameState.recordDeath('enemy');
      this.gameOver();
    }
  }

  private handleShard(shard: Shard): void {
    if (!shard.collect()) return;
    gameState.collectShard(shard.id);
    sfx.play('shard');
    juice.popText(this, shard.x, shard.y - 18, '+50', '#7cf7d4');
    this.burst(shard.x, shard.y, 0x7cf7d4, 8);
    this.checkGates(true);
  }

  /** Open every gate whose `need` is met. `animate` is false on (re)start. */
  private checkGates(animate: boolean): void {
    const collected = gameState.shardsCollected.size;
    for (const child of this.groups.gates.getChildren()) {
      const gate = child as FirewallGate;
      if (gate.opened || !gateOpen(collected, gate.need)) continue;
      gate.open(animate);
      if (!animate) continue;
      bus.emit('gate:opened', { x: gate.x, y: gate.y });
      sfx.play('gate');
      this.burst(gate.x, gate.y, 0xff5a6e, 16);
      this.cameras.main.shake(120, 0.004);
      this.screenTint(0xff5a6e, 0.16, 260);
      this.cameraPunch(1.045);
    }
  }

  /**
   * Brief full-screen colour wash (phase flips, gate opens). The rectangle and
   * its tween belong to this scene, so a restart cleans them up.
   */
  screenTint(color: number, alpha = 0.14, ms = 200): void {
    const wash = this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, color, alpha)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud - 1)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({
      targets: wash,
      alpha: 0,
      duration: ms,
      ease: 'Quad.easeOut',
      onComplete: () => wash.destroy(),
    });
  }

  /** Quick zoom in and settle back: a "camera punch" for big moments. */
  private cameraPunch(zoom: number): void {
    const cam = this.cameras.main;
    cam.zoomTo(zoom, 80, 'Sine.easeOut', true, (_cam: Phaser.Cameras.Scene2D.Camera, progress: number) => {
      if (progress >= 1) cam.zoomTo(1, 260, 'Sine.easeInOut', true);
    });
  }

  private handleCheckpoint(checkpoint: Checkpoint): void {
    if (checkpoint.activated || this.dying) return;
    checkpoint.activate();
    gameState.checkpoint = {
      levelId: this.levelDef.id,
      x: checkpoint.spawnX,
      y: checkpoint.spawnY,
    };
    gameState.refillLives(3);
    bus.emit('checkpoint:reached', { x: checkpoint.spawnX, y: checkpoint.spawnY });
    sfx.play('checkpoint');
    juice.ring(this, checkpoint.x, checkpoint.y - 24, 0x3fe0ff);
    juice.popText(this, checkpoint.x, checkpoint.y - 60, 'CHECKPOINT', '#3fe0ff');
    this.burst(checkpoint.x, checkpoint.y - 40, 0x3fe0ff, 10);
  }

  private handleSpring(spring: Spring): void {
    const player = this.player;
    // Only launch when not already travelling upward: avoids re-triggering.
    if (player.body.velocity.y < -50 || !spring.canTrigger()) return;
    spring.trigger();
    player.springBounce();
    sfx.play('jump');
    juice.ring(this, spring.x, spring.y, 0xff8ba5);
    this.burst(spring.x, spring.y - 8, 0xff8ba5, 6);
  }

  /* ------------------------------------------------------------- state */

  private killPlayer(cause: DeathCause): void {
    if (this.dying || this.finished) return;
    this.dying = true;
    gameState.recordDeath(cause);
    sfx.play('death');

    this.player.kill();
    const alive = gameState.loseLife();
    this.cameras.main.shake(140, 0.009);
    this.fx.deathBanner(cause, !alive);
    this.deathBannerShown = true;

    this.time.delayedCall(780, () => {
      if (alive) this.scene.restart({ levelId: this.levelDef.id, respawn: true });
      else this.gameOver();
    });
  }

  private gameOver(cause: DeathCause = 'enemy'): void {
    if (this.finished) return;
    // Block the goal/other deaths while the banner plays.
    this.dying = true;
    if (!this.deathBannerShown) {
      this.fx.deathBanner(cause, true);
      this.deathBannerShown = true;
    }
    this.time.delayedCall(900, () => this.finishRun('gameover'));
  }

  private completeLevel(): void {
    if (this.finished || this.dying) return;
    this.finished = true;

    this.player.body.setVelocity(0, 0);
    this.player.body.enable = false;

    gameState.clearHintDeaths(this.levelDef.id);
    save.recordBest(this.levelDef.id, {
      coins: gameState.levelCoins,
      score: gameState.score,
    });

    // A world's first level unlocks on the Result screen, once this run's
    // stars are recorded (src/logic/worldGate.ts), so it can announce it.
    const next = nextLevel(this.levelDef.id);
    if (next && worldStartingWith(WORLDS, next.id) < 0) save.unlock(next.id);

    bus.emit('level:complete', {
      levelId: this.levelDef.id,
      coins: gameState.levelCoins,
      score: gameState.score,
      lives: gameState.lives,
    });

    sfx.play('win');
    this.burst(this.player.x, this.player.y - 24, 0x7ef2d0, 18);
    this.cameras.main.flash(180, 255, 255, 255);
    this.fx.clearBanner(
      `${this.levelDef.id}  ${this.levelDef.name.toUpperCase()}  ·  SIGNAL RESTORED`,
      resolveTheme(this.levelDef.theme).accent,
    );

    this.time.delayedCall(1250, () => this.finishRun('complete'));
  }

  private finishRun(outcome: RunResult['outcome']): void {
    if (this.finished && outcome === 'gameover') return;
    this.finished = true;

    const result: RunResult = {
      outcome,
      levelId: this.levelDef.id,
      coins: gameState.coins,
      score: gameState.score,
      lives: outcome === 'gameover' ? 0 : gameState.lives,
      stats: { ...gameState.levelStats },
    };

    this.scene.stop(SCENES.HUD);
    this.scene.start(SCENES.RESULT, result);
  }

  private pauseGame(): void {
    if (this.finished || this.dying) return;
    this.scene.pause();
    this.scene.launch(SCENES.PAUSE, { levelId: this.levelDef.id });
  }

  /* -------------------------------------------------------- platform ride */

  /**
   * Carry whoever stands on a moving platform by its per-frame motion.
   *
   * We cannot use `platform.body.deltaX()` here: Arcade resets its delta after
   * the physics step, so by the time the scene's `update` runs it is always 0.
   * Instead we remember where each platform was last frame and move the rider
   * by the difference.
   */
  private carryRiders(): void {
    const body = this.player.body;
    const seen = new Set<MovingPlatform>();

    for (const child of this.groups.platforms.getChildren()) {
      const platform = child as MovingPlatform;
      const platformBody = platform.body;
      if (!platformBody || !platformBody.enable) continue;

      seen.add(platform);
      const prev = this.platformPrev.get(platform);
      const dx = prev ? platform.x - prev.x : 0;
      const dy = prev ? platform.y - prev.y : 0;
      this.platformPrev.set(platform, { x: platform.x, y: platform.y });
      if (dx === 0 && dy === 0) continue;

      if (!body.blocked.down) continue;
      if (Math.abs(body.bottom - platformBody.top) > 8) continue;
      if (body.right <= platformBody.left || body.left >= platformBody.right) continue;

      this.player.x += dx;
      this.player.y += dy;
    }

    for (const platform of this.platformPrev.keys()) {
      if (!seen.has(platform)) this.platformPrev.delete(platform);
    }
  }

  /* ------------------------------------------------------------ effects */

  private burst(x: number, y: number, tint: number, quantity: number): void {
    const emitter = this.add.particles(x, y, TEX.particle, {
      speed: { min: 60, max: 190 },
      angle: { min: 200, max: 340 },
      lifespan: 420,
      gravityY: 520,
      scale: { start: 0.9, end: 0 },
      alpha: { start: 1, end: 0 },
      tint,
      emitting: false,
    });
    emitter.setDepth(DEPTH.effects);
    emitter.explode(quantity);
    this.time.delayedCall(700, () => emitter.destroy());
  }
}
