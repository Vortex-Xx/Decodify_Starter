import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { CIPHER_TEX, PHASE_COLORS } from '@/core/cipherTextures';
import { bus } from '@/core/EventBus';
import { TEX } from '@/core/textures';
import { getLevel } from '@/levels/worlds';
import { assist } from '@/systems/Assist';
import { sfx } from '@/systems/AudioManager';
import { gameState } from '@/systems/GameState';
import { TouchControls } from '@/ui/TouchControls';
import type { Phase } from '@/types';

function formatClock(ms: number): string {
  const totalSec = Math.max(0, ms) / 1000;
  const mins = Math.floor(totalSec / 60);
  const secs = (totalSec % 60).toFixed(1).padStart(4, '0');
  return `${mins}:${secs}`;
}

/**
 * Heads-up display, running as a parallel scene above the game.
 *
 * Listens to contract events on the global bus and reads gameState (never
 * reaches into GameScene).
 */
export class HudScene extends Phaser.Scene {
  private coinsText!: Phaser.GameObjects.Text;
  private scoreText!: Phaser.GameObjects.Text;
  private livesText!: Phaser.GameObjects.Text;
  private timerText!: Phaser.GameObjects.Text;
  private shardGroup?: Phaser.GameObjects.Container;
  private shardsText?: Phaser.GameObjects.Text;
  private phaseBox!: Phaser.GameObjects.Container;
  private phaseBg!: Phaser.GameObjects.Rectangle;
  private phaseGlyph!: Phaser.GameObjects.Text;
  private phaseLabel!: Phaser.GameObjects.Text;
  private muteBtn!: Phaser.GameObjects.Text;
  private toast!: Phaser.GameObjects.Text;
  private toastTimer?: Phaser.Time.TimerEvent;
  private touch?: TouchControls;
  private unsubscribers: Array<() => void> = [];
  private levelId = '';
  private shardsTotal = 0;
  private shardsCollected = 0;

  constructor() {
    super(SCENES.HUD);
  }

  create(data: { levelId?: string }): void {
    // Phaser reuses this scene instance on every launch. Drop references to the
    // previous run's (now destroyed) shard widgets, or a shard-less level
    // would call setText on a dead Text and crash.
    this.shardsText = undefined;
    this.shardGroup = undefined;
    this.levelId = data.levelId ?? gameState.currentLevelId;
    const level = getLevel(this.levelId);
    const levelShardCount =
      level?.objects?.filter((o) => o.type === 'shard').length ?? 0;
    this.shardsTotal = Math.max(gameState.levelStats.shardsTotal, levelShardCount);
    this.shardsCollected = gameState.levelStats.shards;

    // Top bar scrim
    this.add
      .rectangle(0, 0, GAME.WIDTH, 54, 0x09101e, 0.68)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud - 1);
    this.add
      .rectangle(0, 54, GAME.WIDTH, 1, 0x64f4ff, 0.22)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud - 1);

    // Left cluster: coins, score, optional shards
    this.add.image(26, 27, TEX.coin).setScale(0.95).setScrollFactor(0).setDepth(DEPTH.hud);
    this.coinsText = this.add
      .text(44, 27, '', {
        fontFamily: GAME.FONT,
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#ffe9a8',
      })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.scoreText = this.add
      .text(104, 27, '', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#dbe7ff',
      })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    if (this.shardsTotal > 0) {
      const icon = this.add.image(0, 0, CIPHER_TEX.shard).setScale(0.85);
      this.shardsText = this.add
        .text(16, 0, '', {
          fontFamily: GAME.MONO,
          fontSize: '14px',
          fontStyle: 'bold',
          color: '#7ef2d0',
        })
        .setOrigin(0, 0.5);
      this.shardGroup = this.add
        .container(228, 27, [icon, this.shardsText])
        .setScrollFactor(0)
        .setDepth(DEPTH.hud);
    }

    // Center: level title + live timer
    const titleStr = level ? `${level.id}  ${level.name}` : this.levelId;
    this.add
      .text(GAME.WIDTH / 2, 16, titleStr, {
        fontFamily: GAME.FONT,
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud)
      .setShadow(0, 2, '#00000099', 4);

    this.timerText = this.add
      .text(GAME.WIDTH / 2, 38, '0:00.0', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#9fb4cc',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud);

    // Phase indicator badge (big, colour + glyph)
    this.phaseBg = this.add.rectangle(0, 0, 108, 36, 0x0b2236, 0.96).setOrigin(0.5);
    this.phaseBg.setStrokeStyle(2, 0x3fe0ff, 1);
    this.phaseLabel = this.add
      .text(-16, 0, 'PHASE', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#a5efff',
      })
      .setOrigin(0.5);
    this.phaseGlyph = this.add
      .text(30, 0, '0', {
        fontFamily: GAME.MONO,
        fontSize: '24px',
        fontStyle: 'bold',
        color: '#3fe0ff',
      })
      .setOrigin(0.5);
    this.phaseBox = this.add
      .container(706, 27, [this.phaseBg, this.phaseLabel, this.phaseGlyph])
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    // Right cluster: lives, mute badge, pause button
    this.livesText = this.add
      .text(858, 27, '', {
        fontFamily: GAME.FONT,
        fontSize: '20px',
        color: '#ff6b81',
      })
      .setOrigin(1, 0.5)
      .setDepth(DEPTH.hud);

    this.muteBtn = this.add
      .text(896, 27, '', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#cbd5e1',
        backgroundColor: '#16202ecc',
        padding: { x: 5, y: 4 },
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        sfx.setMuted(!sfx.isMuted());
        this.refreshMuteLabel();
      });

    // Assist mode badge (src/systems/Assist.ts), cleanly inside the top bar.
    const assistBadge = this.add
      .text(612, 27, 'ASSIST', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#0b1220',
        backgroundColor: '#ffd166',
        padding: { x: 6, y: 3 },
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud)
      .setVisible(assist.enabled);
    this.unsubscribers.push(
      bus.on('assist:changed', ({ on }) => {
        assistBadge.setVisible(on);
        this.refreshStats();
      }),
    );

    this.add
      .text(938, 27, '❚❚', {
        fontFamily: GAME.MONO,
        fontSize: '16px',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.pauseGame());

    // Hints/toasts sit on the bottom edge so they do not cover the play lane.
    // On touch screens the on-screen buttons own the bottom edge, so keep the
    // old, higher spot there.
    const coarse =
      typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;
    this.toast = this.add
      .text(GAME.WIDTH / 2, coarse ? GAME.HEIGHT - 68 : GAME.HEIGHT - 6, '', {
        fontFamily: GAME.FONT,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#ffffff',
        backgroundColor: '#09101ecc',
        padding: { x: 12, y: 5 },
        align: 'center',
        wordWrap: { width: 860 },
      })
      .setOrigin(0.5, coarse ? 0.5 : 1)
      .setDepth(DEPTH.hud)
      .setAlpha(0);

    this.refreshStats();
    this.refreshShards();
    this.updatePhaseBadge(gameState.phase, false);
    this.refreshMuteLabel();

    this.unsubscribers.push(
      bus.on('coins:changed', () => this.refreshStats()),
      bus.on('score:changed', () => this.refreshStats()),
      bus.on('lives:changed', () => this.refreshStats()),
      bus.on('phase:changed', ({ phase }) => this.updatePhaseBadge(phase, true)),
      bus.on('phase:denied', () => this.onPhaseDenied()),
      bus.on('shards:changed', ({ shards, total }) => {
        this.shardsCollected = shards;
        this.shardsTotal = Math.max(this.shardsTotal, total);
        this.refreshShards();
      }),
      bus.on('checkpoint:reached', () =>
        this.showToast('CHECKPOINT REACHED  ·  LIVES RESTORED', '#7ef2d0', 2200),
      ),
      bus.on('gate:opened', () =>
        this.showToast('FIREWALL DISSOLVED  ·  RELAY PATH OPEN', '#64f4ff', 2400),
      ),
      bus.on('toast', ({ text }) => {
        if (!text) {
          this.hideToast();
        } else {
          this.showToast(text, '#ffffff', 4200);
        }
      }),
    );

    if (level?.hint) {
      this.time.delayedCall(400, () => this.showToast(level.hint ?? '', '#e6f4ff', 4200));
    }

    if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) {
      this.touch = new TouchControls(this);
    }

    this.events.once('shutdown', () => {
      this.unsubscribers.forEach((off) => off());
      this.unsubscribers = [];
      this.toastTimer?.remove(false);
      this.toastTimer = undefined;
      this.touch?.destroy();
      this.touch = undefined;
    });
  }

  override update(): void {
    this.timerText.setText(formatClock(gameState.levelStats.elapsedMs));
    this.refreshMuteLabel();
  }

  private refreshStats(): void {
    this.coinsText.setText(`${gameState.coins}`);
    this.scoreText.setText(`PTS ${gameState.score}`);
    if (assist.enabled) {
      this.livesText.setText('∞♥').setColor('#ffd166');
    } else {
      const filled = '♥'.repeat(Math.max(0, gameState.lives));
      const empty = '♡'.repeat(Math.max(0, 3 - gameState.lives));
      this.livesText.setText(filled + empty).setColor('#ff6b81');
    }
  }

  private refreshShards(): void {
    if (!this.shardsText) return;
    this.shardsText.setText(`${this.shardsCollected}/${this.shardsTotal}`);
    if (this.shardsTotal > 0 && this.shardsCollected >= this.shardsTotal) {
      this.shardsText.setColor('#ffd166');
    } else {
      this.shardsText.setColor('#7ef2d0');
    }
    if (this.shardGroup) {
      this.tweens.killTweensOf(this.shardGroup);
      this.shardGroup.setScale(1.16);
      this.tweens.add({
        targets: this.shardGroup,
        scale: 1,
        duration: 180,
        ease: 'Back.easeOut',
      });
    }
  }

  private updatePhaseBadge(phase: Phase, animate: boolean): void {
    const isZero = phase === 0;
    const stroke = isZero ? 0x3fe0ff : 0xff9f3f;
    const fill = isZero ? 0x0b2236 : 0x331908;
    const textCol = PHASE_COLORS[phase];
    const subCol = isZero ? '#a5efff' : '#ffd8a8';

    this.phaseBg.setFillStyle(fill, 0.96);
    this.phaseBg.setStrokeStyle(2, stroke, 1);
    this.phaseGlyph.setText(String(phase)).setColor(textCol);
    this.phaseLabel.setColor(subCol);

    if (animate) {
      this.tweens.killTweensOf(this.phaseBox);
      this.phaseBox.setScale(1.18);
      this.tweens.add({
        targets: this.phaseBox,
        scale: 1,
        duration: 170,
        ease: 'Back.easeOut',
      });
    }
  }

  private onPhaseDenied(): void {
    this.tweens.killTweensOf(this.phaseBox);
    this.phaseBg.setStrokeStyle(2, 0xff5a6e, 1);
    this.phaseBox.x = 706;
    this.tweens.add({
      targets: this.phaseBox,
      x: 713,
      duration: 45,
      yoyo: true,
      repeat: 2,
      onComplete: () => {
        this.phaseBox.x = 706;
        this.updatePhaseBadge(gameState.phase, false);
      },
    });
    this.showToast('PHASE BLOCKED  ·  STEP CLEAR TO SHIFT', '#ff9aa8', 1100);
  }

  private refreshMuteLabel(): void {
    const muted = sfx.isMuted();
    const label = muted ? 'MUTE' : 'SFX';
    if (this.muteBtn.text !== label) {
      this.muteBtn.setText(label);
      this.muteBtn.setColor(muted ? '#f87171' : '#7ef2d0');
    }
  }

  private hideToast(): void {
    this.toastTimer?.remove(false);
    this.toastTimer = undefined;
    this.tweens.killTweensOf(this.toast);
    this.toast.setAlpha(0);
  }

  private showToast(text: string, color = '#ffffff', holdMs = 3600): void {
    this.toastTimer?.remove(false);
    this.toastTimer = undefined;
    this.tweens.killTweensOf(this.toast);
    this.toast.setText(text).setColor(color).setAlpha(0);

    this.tweens.add({
      targets: this.toast,
      alpha: 1,
      duration: 150,
      onComplete: () => {
        this.toastTimer = this.time.delayedCall(holdMs, () => {
          this.tweens.add({ targets: this.toast, alpha: 0, duration: 350 });
        });
      },
    });
  }

  private pauseGame(): void {
    if (this.scene.isPaused(SCENES.GAME)) return;
    sfx.play('select');
    this.scene.pause(SCENES.GAME);
    this.scene.launch(SCENES.PAUSE, { levelId: this.levelId });
  }
}
