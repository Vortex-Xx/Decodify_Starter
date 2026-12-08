import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { assist } from '@/systems/Assist';
import { sfx } from '@/systems/AudioManager';
import { gameState } from '@/systems/GameState';
import { input } from '@/systems/InputManager';
import { Button } from '@/ui/Button';

/** Pause overlay with controls cheat-sheet and live audio mute status. */
export class PauseScene extends Phaser.Scene {
  private levelId = '1-1';
  private muteStatus!: Phaser.GameObjects.Text;
  private assistStatus!: Phaser.GameObjects.Text;

  constructor() {
    super(SCENES.PAUSE);
  }

  create(data: { levelId?: string }): void {
    this.levelId = data.levelId ?? '1-1';
    input.clearTransient();

    this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x050914, 0.78)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.overlay - 1);

    this.add
      .text(GAME.WIDTH / 2, 92, 'PAUSED', {
        fontFamily: GAME.FONT,
        fontSize: '48px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#0b1220',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    // Left column: actions
    const leftX = GAME.WIDTH / 2 - 165;
    new Button(this, leftX, 206, 'Resume', {
      primary: true,
      onClick: () => this.resume(),
    });
    new Button(this, leftX, 268, 'Restart level', { onClick: () => this.restart() });
    new Button(this, leftX, 330, 'Quit to level select', { onClick: () => this.quit() });

    this.muteStatus = this.add
      .text(leftX, 392, '', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#7ef2d0',
        backgroundColor: '#132033dd',
        padding: { x: 12, y: 7 },
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        sfx.setMuted(!sfx.isMuted());
        this.refreshMuteStatus();
      });
    this.refreshMuteStatus();

    // Assist mode (accessibility): no lives lost, slower beams and glitches.
    this.assistStatus = this.add
      .text(leftX, 436, '', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#ffd166',
        backgroundColor: '#132033dd',
        padding: { x: 12, y: 7 },
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.toggleAssist());
    this.refreshAssistStatus();

    // Right column: controls cheat-sheet
    const rightX = GAME.WIDTH / 2 + 170;
    this.add
      .rectangle(rightX, 294, 300, 240, 0x0f1a2d, 0.92)
      .setStrokeStyle(2, 0x3fe0ff, 0.45)
      .setDepth(DEPTH.overlay - 1);

    this.add
      .text(rightX, 194, 'CONTROLS', {
        fontFamily: GAME.MONO,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#64f4ff',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    const cheatSheet = [
      'A / D or ← →    Move',
      'SPACE / W / Z   Jump',
      'X / E           Phase Shift (0/1)',
      'M               Mute / Unmute',
      'H (paused)      Assist: no lives lost',
      'R               Full Restart',
      'ESC / P         Pause / Resume',
      '~               Physics Tuning',
    ];
    this.add
      .text(rightX - 130, 218, cheatSheet.join('\n'), {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#dbe7ff',
        lineSpacing: 11,
      })
      .setOrigin(0, 0)
      .setDepth(DEPTH.overlay);

    this.add
      .text(GAME.WIDTH / 2, GAME.HEIGHT - 32, 'ESC / P  resume    R  restart    M  mute    H  assist    Q  quit', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#c9d6e8',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.input.keyboard?.on('keydown-ESC', () => this.resume());
    this.input.keyboard?.on('keydown-P', () => this.resume());
    this.input.keyboard?.on('keydown-R', () => this.restart());
    this.input.keyboard?.on('keydown-Q', () => this.quit());
    this.input.keyboard?.on('keydown-H', () => this.toggleAssist());
  }

  private toggleAssist(): void {
    assist.toggle();
    sfx.play('select');
    this.refreshAssistStatus();
  }

  private refreshAssistStatus(): void {
    const on = assist.enabled;
    this.assistStatus.setText(on ? 'ASSIST: ON     [H]' : 'ASSIST: OFF    [H]');
    this.assistStatus.setColor(on ? '#ffd166' : '#9fb3c8');
  }

  override update(): void {
    this.refreshMuteStatus();
  }

  private refreshMuteStatus(): void {
    const muted = sfx.isMuted();
    const label = muted ? 'AUDIO: MUTED  [M]' : 'AUDIO: ON     [M]';
    if (this.muteStatus.text !== label) {
      this.muteStatus.setText(label);
      this.muteStatus.setColor(muted ? '#ff9aa8' : '#7ef2d0');
    }
  }

  private resume(): void {
    sfx.play('select');
    this.scene.resume(SCENES.GAME);
    this.scene.stop();
  }

  private restart(): void {
    sfx.play('select');
    gameState.freshLevel(this.levelId);
    const manager = this.scene.manager;
    manager.stop(SCENES.PAUSE);
    manager.stop(SCENES.HUD);
    manager.stop(SCENES.GAME);
    manager.start(SCENES.GAME, { levelId: this.levelId });
  }

  private quit(): void {
    sfx.play('select');
    const manager = this.scene.manager;
    manager.stop(SCENES.PAUSE);
    manager.stop(SCENES.HUD);
    manager.stop(SCENES.GAME);
    manager.start(SCENES.LEVEL_SELECT);
  }
}
