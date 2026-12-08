import Phaser from 'phaser';
import { aiEnabled } from '@/ai/client';
import { openRoomPrompt } from '@/ai/RoomPromptOverlay';
import { GAME, SCENES } from '@/config/game';
import { resolveTheme } from '@/config/theme';
import { createBackground } from '@/core/background';
import { WORLDS, type World } from '@/levels/worlds';
import { sfx } from '@/systems/AudioManager';
import { save } from '@/systems/SaveManager';
import {
  gateForLevel,
  gateForWorld,
  goalAfterWorld,
  isPlayable,
  markJudgeUnlock,
} from '@/systems/WorldUnlocks';
import { gameState } from '@/systems/GameState';
import type { LevelDef } from '@/types';

interface Card {
  level: LevelDef;
  container: Phaser.GameObjects.Container;
  frame: Phaser.GameObjects.Rectangle;
  locked: boolean;
}

interface WorldTab {
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
}

function formatTime(ms: number): string {
  const totalSec = ms / 1000;
  const mins = Math.floor(totalSec / 60);
  const secs = (totalSec % 60).toFixed(1).padStart(4, '0');
  return `${mins}:${secs}`;
}

/**
 * Multi-world Level Select.
 *
 * - World tabs at top (switchable via UP/DOWN, Q/E, or click)
 * - Cards auto-scale to fit up to 5 levels cleanly inside 960x540
 * - 1-9 quick-play across all registered levels
 * - U unlocks every level in WORLDS (judge shortcut)
 */
export class LevelSelectScene extends Phaser.Scene {
  private activeWorld = 0;
  private selected = 0;
  private cards: Card[] = [];
  private tabs: WorldTab[] = [];
  private cardsLayer?: Phaser.GameObjects.Container;
  private worldSubtitle?: Phaser.GameObjects.Text;
  private statusToast?: Phaser.GameObjects.Text;
  private goalText?: Phaser.GameObjects.Text;
  private challengeBg?: Phaser.GameObjects.Rectangle;
  private challengeLabel?: Phaser.GameObjects.Text;
  private generating = false;

  constructor() {
    super(SCENES.LEVEL_SELECT);
  }

  create(data?: { worldIndex?: number; unlockedToast?: boolean }): void {
    this.cards = [];
    this.tabs = [];
    this.selected = 0;
    this.generating = false;
    this.activeWorld = Math.max(0, Math.min(data?.worldIndex ?? 0, Math.max(0, WORLDS.length - 1)));

    const firstThemeName = WORLDS[this.activeWorld]?.levels[0]?.theme ?? 'meadow';
    const theme = resolveTheme(firstThemeName);
    createBackground(this, theme, GAME.WIDTH, firstThemeName);

    // Subtle dark header scrim for crisp readability across bright and dark themes
    this.add.rectangle(GAME.WIDTH / 2, 54, GAME.WIDTH, 108, 0x0b1220, 0.45);

    this.add
      .text(GAME.WIDTH / 2, 42, 'SELECT RELAY SECTOR', {
        fontFamily: GAME.FONT,
        fontSize: '36px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#0f172a',
        strokeThickness: 7,
      })
      .setOrigin(0.5);

    this.worldSubtitle = this.add
      .text(GAME.WIDTH / 2, 82, 'Restore relay towers to unlock the next sector', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#cbd5e1',
      })
      .setOrigin(0.5);

    this.buildWorldTabs();

    this.cardsLayer = this.add.container(0, 0);
    // Always-visible star goal for the next world (src/logic/worldGate.ts).
    this.goalText = this.add
      .text(GAME.WIDTH / 2, 391, '', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#ffd166',
        backgroundColor: '#0b1220dd',
        padding: { x: 10, y: 4 },
      })
      .setOrigin(0.5);
    this.renderActiveWorld();

    this.buildChallengeButton();

    // Footer control bar
    this.add.rectangle(GAME.WIDTH / 2, GAME.HEIGHT - 26, GAME.WIDTH, 40, 0x0b1220, 0.7);
    const tabHint = WORLDS.length > 1 ? '↑↓/Q·E world   ' : '';
    this.add
      .text(
        GAME.WIDTH / 2,
        GAME.HEIGHT - 26,
        `${tabHint}← → select   ENTER play   1-9 quick   G challenge   U unlock all   ESC back`,
        { fontFamily: GAME.MONO, fontSize: '12px', color: '#dbe7ff' },
      )
      .setOrigin(0.5);

    this.statusToast = this.add
      .text(GAME.WIDTH / 2, GAME.HEIGHT - 64, '', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#7ef2d0',
        backgroundColor: '#0f172acc',
        padding: { x: 10, y: 5 },
      })
      .setOrigin(0.5)
      .setAlpha(0);

    if (data?.unlockedToast) {
      this.flashToast('ALL SECTORS UNLOCKED');
    }

    this.input.keyboard?.on('keydown-LEFT', () => this.move(-1));
    this.input.keyboard?.on('keydown-RIGHT', () => this.move(1));
    this.input.keyboard?.on('keydown-A', () => this.move(-1));
    this.input.keyboard?.on('keydown-D', () => this.move(1));
    this.input.keyboard?.on('keydown-UP', () => this.switchWorld(-1));
    this.input.keyboard?.on('keydown-DOWN', () => this.switchWorld(1));
    this.input.keyboard?.on('keydown-Q', () => this.switchWorld(-1));
    this.input.keyboard?.on('keydown-E', () => this.switchWorld(1));
    this.input.keyboard?.on('keydown-ENTER', () => this.startSelected());
    this.input.keyboard?.on('keydown-SPACE', () => this.startSelected());
    this.input.keyboard?.on('keydown-G', () => this.launchChallengeRoom());
    this.input.keyboard?.on('keydown-U', () => {
      save.unlockAll(WORLDS.flatMap((w) => w.levels.map((l) => l.id)));
      markJudgeUnlock(); // judge shortcut also bypasses star gates
      this.scene.restart({ worldIndex: this.activeWorld, unlockedToast: true });
    });
    this.input.keyboard?.on('keydown-ESC', () => this.scene.start(SCENES.TITLE));
    this.input.keyboard?.on('keydown', (event: KeyboardEvent) => {
      const match = /^Digit([1-9])$/.exec(event.code);
      if (!match) return;
      const globalIndex = Number(match[1]) - 1;
      const allLevels = WORLDS.flatMap((w) => w.levels);
      const target = allLevels[globalIndex];
      if (target) {
        this.startLevel(target);
      }
    });
  }

  private buildWorldTabs(): void {
    const count = WORLDS.length;
    const tabW = Math.min(240, Math.floor((GAME.WIDTH - 96 - Math.max(0, count - 1) * 14) / Math.max(1, count)));
    const tabH = 34;
    const gap = 14;
    const totalW = count * tabW + Math.max(0, count - 1) * gap;
    const startX = GAME.WIDTH / 2 - totalW / 2 + tabW / 2;
    const y = 134;

    WORLDS.forEach((world, idx) => {
      const x = startX + idx * (tabW + gap);
      const bg = this.add.rectangle(0, 0, tabW, tabH, 0x16202e, 0.88).setOrigin(0.5);
      bg.setStrokeStyle(2, 0xffffff, 0.2);

      const label = this.add
        .text(0, 0, world.name, {
          fontFamily: GAME.MONO,
          fontSize: '13px',
          fontStyle: 'bold',
          color: '#cbd5e1',
        })
        .setOrigin(0.5);

      const container = this.add.container(x, y, [bg, label]);
      container.setSize(tabW, tabH);
      container.setInteractive({ useHandCursor: true });
      container.on('pointerdown', () => this.setWorld(idx));

      this.tabs.push({ container, bg, label });
    });

    this.refreshTabStyles();
  }

  private refreshTabStyles(): void {
    this.tabs.forEach((tab, idx) => {
      const active = idx === this.activeWorld;
      tab.bg.setFillStyle(active ? 0x1f3654 : 0x141d2b, active ? 0.96 : 0.78);
      tab.bg.setStrokeStyle(active ? 2 : 1, active ? 0x64f4ff : 0xffffff, active ? 0.95 : 0.22);
      tab.label.setColor(active ? '#ffffff' : '#94a3b8');
    });
  }

  private switchWorld(delta: number): void {
    if (WORLDS.length <= 1) return;
    this.setWorld((this.activeWorld + delta + WORLDS.length) % WORLDS.length);
  }

  private setWorld(index: number): void {
    if (index === this.activeWorld) return;
    sfx.play('select');
    this.activeWorld = index;
    this.selected = 0;
    this.refreshTabStyles();
    this.renderActiveWorld();
  }

  private renderActiveWorld(): void {
    this.cardsLayer?.removeAll(true);
    this.cards = [];

    const world: World | undefined = WORLDS[this.activeWorld];
    if (!world || world.levels.length === 0) return;

    const unlockedCount = world.levels.filter((l) => isPlayable(l.id)).length;
    const allLevels = WORLDS.flatMap((w) => w.levels);
    const totalStars = allLevels.reduce((sum, l) => sum + (save.bestFor(l.id)?.stars ?? 0), 0);
    const maxStars = allLevels.length * 3;
    // Star gate (src/logic/worldGate.ts): say what this world needs.
    const firstId = world.levels[0]?.id ?? '';
    const gate = gateForWorld(this.activeWorld);
    const gateText =
      gate && !isPlayable(firstId)
        ? `  ·  LOCKED: needs ★ ${gate.need} from ${gate.fromWorld} (you have ${gate.have})`
        : '';
    const goal = goalAfterWorld(this.activeWorld);
    const nextName = goal?.worldName.toUpperCase() ?? '';
    this.goalText
      ?.setText(
        !goal
          ? ''
          : isPlayable(WORLDS[this.activeWorld + 1]?.levels[0]?.id ?? '')
            ? `★ ${goal.have}/${goal.need} IN THIS WORLD  ·  ${nextName} UNLOCKED`
            : goal.open
              ? `★ ${goal.have}/${goal.need}  ·  CLEAR ${world.levels.at(-1)?.id ?? ''} TO UNLOCK ${nextName}`
              : `EARN ★ ${goal.need} IN THIS WORLD TO UNLOCK ${nextName}  ·  YOU HAVE ★ ${goal.have}`,
      )
      .setColor(goal?.open ? '#7ef2d0' : '#ffd166')
      .setVisible(goal !== null);
    this.worldSubtitle?.setText(
      `${world.name}  ·  ${unlockedCount}/${world.levels.length} unlocked  ·  ★ ${totalStars}/${maxStars}${gateText}`,
    );

    const count = world.levels.length;
    const gap = count >= 5 ? 14 : count === 4 ? 18 : 26;
    const cardW = Math.min(220, Math.floor((GAME.WIDTH - 72 - gap * Math.max(0, count - 1)) / count));
    const cardH = 198;
    const totalW = count * cardW + Math.max(0, count - 1) * gap;
    const startX = GAME.WIDTH / 2 - totalW / 2 + cardW / 2;
    const cardY = 278;

    world.levels.forEach((level, idx) => {
      const x = startX + idx * (cardW + gap);
      this.createCard(level, x, cardY, cardW, cardH);
    });

    this.select(0);
  }

  private createCard(level: LevelDef, x: number, y: number, width: number, height: number): void {
    const unlocked = isPlayable(level.id);
    const levelTheme = resolveTheme(level.theme);

    const frame = this.add.rectangle(0, 0, width, height, 0x121c2b, 0.92).setOrigin(0.5);
    frame.setStrokeStyle(2, 0xffffff, 0.22);

    // Top theme accent strip
    const accentBar = this.add
      .rectangle(0, -height / 2 + 4, width - 4, 6, unlocked ? levelTheme.accent : 0x475569, 0.95)
      .setOrigin(0.5);

    const number = this.add
      .text(0, -height / 2 + 22, level.id, {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#9fb4cc',
      })
      .setOrigin(0.5);

    const titleSize = width < 180 ? '18px' : '21px';
    const name = this.add
      .text(0, -34, level.name, {
        fontFamily: GAME.FONT,
        fontSize: titleSize,
        fontStyle: 'bold',
        color: unlocked ? '#ffffff' : '#7d8ea6',
        align: 'center',
        wordWrap: { width: width - 22 },
      })
      .setOrigin(0.5);

    const best = save.bestFor(level.id);
    const earnedStars = best?.stars ?? (best ? 1 : 0);
    const starDisplay = best
      ? '★'.repeat(earnedStars) + '☆'.repeat(Math.max(0, 3 - earnedStars))
      : '☆☆☆';
    const starsText = this.add
      .text(0, 4, starDisplay, {
        fontFamily: GAME.FONT,
        fontSize: '18px',
        color: best ? '#ffd166' : '#475569',
      })
      .setOrigin(0.5);

    const statsLines: string[] = [];
    if (best) {
      statsLines.push(`${best.coins} coins · ${best.score} pts`);
      if (best.bestTimeMs !== undefined) {
        statsLines.push(`best ${formatTime(best.bestTimeMs)}`);
      }
    } else {
      statsLines.push('not cleared yet');
    }

    const stats = this.add
      .text(0, 40, statsLines.join('\n'), {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#b9c9dd',
        align: 'center',
        lineSpacing: 3,
      })
      .setOrigin(0.5);

    const cardGate = unlocked ? null : gateForLevel(level.id);
    const badge = this.add
      .text(0, height / 2 - 22, unlocked ? 'PLAY' : cardGate ? `★ ${cardGate.need} NEEDED` : 'LOCKED', {
        fontFamily: GAME.FONT,
        fontSize: '14px',
        fontStyle: 'bold',
        color: unlocked ? '#7ef2d0' : '#c98a8a',
      })
      .setOrigin(0.5);

    const container = this.add.container(x, y, [frame, accentBar, number, name, starsText, stats, badge]);
    container.setSize(width, height);
    container.setInteractive({ useHandCursor: true });

    const cardIndex = this.cards.length;
    container.on('pointerover', () => this.select(cardIndex));
    container.on('pointerdown', () => {
      this.select(cardIndex);
      this.startSelected();
    });

    this.cardsLayer?.add(container);
    this.cards.push({ level, container, frame, locked: !unlocked });
  }

  private select(index: number): void {
    if (this.cards.length === 0) return;
    this.selected = (index + this.cards.length) % this.cards.length;
    this.cards.forEach((card, i) => {
      const active = i === this.selected;
      card.frame.setStrokeStyle(active ? 3 : 2, active ? 0xffd166 : 0xffffff, active ? 0.95 : 0.2);
      card.frame.setFillStyle(active ? 0x1d2d44 : 0x121c2b, 0.95);
      card.container.setScale(active ? 1.03 : 1);
    });
  }

  private move(delta: number): void {
    sfx.play('select');
    this.select(this.selected + delta);
  }

  private startSelected(): void {
    const card = this.cards[this.selected];
    if (!card) return;
    this.startLevel(card.level);
  }

  private startLevel(level: LevelDef): void {
    if (!isPlayable(level.id)) {
      sfx.play('phaseDenied');
      this.cameras.main.shake(120, 0.004);
      // Not enough stars for this level's world: say how many are needed.
      const worldGateInfo = gateForLevel(level.id);
      const gate = worldGateInfo && !worldGateInfo.open ? worldGateInfo : null;
      this.flashToast(
        gate
          ? `${gate.worldName.toUpperCase()} NEEDS ★ ${gate.need} FROM ${gate.fromWorld.toUpperCase()} (YOU HAVE ${gate.have}) — OR PRESS U`
          : `SECTOR ${level.id} LOCKED — PRESS U TO UNLOCK ALL`,
      );
      return;
    }

    sfx.play('select');
    gameState.startRun(level.id);
    this.scene.start(SCENES.GAME, { levelId: level.id });
  }

  private buildChallengeButton(): void {
    const w = 310;
    const h = 38;
    const x = GAME.WIDTH / 2;
    const y = 424;

    const bg = this.add.rectangle(0, 0, w, h, 0x16243d, 0.94).setOrigin(0.5);
    bg.setStrokeStyle(2, 0x7ef2ff, 0.78);

    const idleText = aiEnabled()
      ? '[G]  CHALLENGE ROOM  (AI)'
      : '[G]  CHALLENGE ROOM  (PRESET)';
    const label = this.add
      .text(0, 0, idleText, {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#7ef2ff',
      })
      .setOrigin(0.5);

    const container = this.add.container(x, y, [bg, label]);
    container.setSize(w, h);
    container.setInteractive({ useHandCursor: true });
    container.on('pointerover', () => {
      if (!this.generating) bg.setFillStyle(0x213659, 0.98);
    });
    container.on('pointerout', () => {
      if (!this.generating) bg.setFillStyle(0x16243d, 0.94);
    });
    container.on('pointerdown', () => this.launchChallengeRoom());

    this.challengeBg = bg;
    this.challengeLabel = label;
  }

  private launchChallengeRoom(): void {
    if (this.generating) return;
    this.generating = true;
    sfx.play('select');

    this.challengeBg?.setFillStyle(0x241d42, 0.98).setStrokeStyle(2, 0xffd166, 0.95);
    this.challengeLabel?.setText('describe your room...').setColor('#ffd166');

    // Typed request box (src/ai/RoomPromptOverlay.ts): the AI designs the
    // room, or the offline keyword decoder does. Hotkeys are blocked while open.
    openRoomPrompt(this, {
      onReady: ({ levelId, source }) => {
        this.generating = false;
        this.flashToast(source === 'ai' ? 'CHALLENGE ROOM DECODED (AI)' : 'CHALLENGE ROOM READY');
        gameState.startRun(levelId);
        this.scene.start(SCENES.GAME, { levelId });
      },
      onClose: () => {
        this.generating = false;
        this.challengeBg?.setFillStyle(0x16243d, 0.94).setStrokeStyle(2, 0x7ef2ff, 0.78);
        this.challengeLabel
          ?.setText(aiEnabled() ? '[G]  CHALLENGE ROOM  (AI)' : '[G]  CHALLENGE ROOM')
          .setColor('#7ef2ff');
      },
    });
  }

  private flashToast(message: string): void {
    if (!this.statusToast) return;
    this.tweens.killTweensOf(this.statusToast);
    this.statusToast.setText(message).setAlpha(1);
    this.tweens.add({
      targets: this.statusToast,
      alpha: 0,
      delay: 1400,
      duration: 450,
    });
  }
}
