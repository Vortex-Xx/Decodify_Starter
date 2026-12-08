import Phaser from 'phaser';
import { GAME, SCENES } from '@/config/game';
import { loadTuningOverrides } from '@/config/physics';
import { resolveTheme } from '@/config/theme';
import { registerAnimations } from '@/core/animations';
import { createBackground } from '@/core/background';
import { createCipherTextures, CIPHER_TEX } from '@/core/cipherTextures';
import { createGameTextures } from '@/core/textures';
import { PLAYER_SPEC } from '@/content/player';
import { sfx } from '@/systems/AudioManager';
import { save } from '@/systems/SaveManager';

/**
 * Boot: build the generated art and restore tuning, then move on.
 * Nothing is drawn here — this scene exists so the rest of the game can assume
 * textures already exist. Animations are registered at the end of preload, so
 * custom spritesheets have loaded by then.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super(SCENES.BOOT);
  }

  create(): void {
    loadTuningOverrides();
    createGameTextures(this);
    this.scene.start(SCENES.PRELOAD);
  }
}

/**
 * Preload: the place to load external files.
 *
 * The starter has none, so this scene is instant. It is still here because
 * every workshop participant eventually adds a sprite, and this is where it
 * goes. See docs/CHARACTERS.md for the full draw → export → load walkthrough.
 */
export class PreloadScene extends Phaser.Scene {
  constructor() {
    super(SCENES.PRELOAD);
  }

  preload(): void {
    // Ready-made examples live in public/assets/demo-*.png. Uncomment to try
    // them before drawing your own (see docs/CHARACTERS.md).
    // this.load.spritesheet('demo-hero', 'assets/demo-hero.png', {
    //   frameWidth: 32,
    //   frameHeight: 32,
    // });
    // this.load.image('demo-npc', 'assets/demo-npc.png');
    // this.load.spritesheet('demo-enemy', 'assets/demo-enemy.png', {
    //   frameWidth: 32,
    //   frameHeight: 32,
    // });
    //
    // Your hero: an 8-frame strip, 32×32 per frame (256×32 total).
    // this.load.spritesheet('my-hero', 'assets/hero.png', {
    //   frameWidth: 32,
    //   frameHeight: 32,
    // });
    //
    // NPC or single sprite: a 32×32 PNG with a transparent background.
    // this.load.image('npc-smith', 'assets/npc-smith.png');
    //
    // Then point `PLAYER_SPEC.texture` (src/content/player.ts) or the level
    // object's `"texture"` at the new key.
  }

  create(): void {
    createCipherTextures(this);
    // Animations are registered *after* preload, so a custom hero sheet is
    // guaranteed to exist when the animation frames are resolved.
    registerAnimations(this, PLAYER_SPEC);
    this.scene.start(SCENES.TITLE);
  }
}

export class TitleScene extends Phaser.Scene {
  private resetArmed = false;
  private footer!: Phaser.GameObjects.Text;

  constructor() {
    super(SCENES.TITLE);
  }

  create(): void {
    const theme = resolveTheme('night');
    createBackground(this, theme, GAME.WIDTH, 'night');
    sfx.startMusic('frost');

    const centerX = GAME.WIDTH / 2;

    // Decorative phase-shift blocks flanking Cipher to preview the 0/1 mechanic
    const leftBlock = this.add.image(centerX - 150, 294, CIPHER_TEX.block0).setScale(1.6);
    const rightBlock = this.add.image(centerX + 150, 294, CIPHER_TEX.block1).setScale(1.6).setAlpha(0.38);
    this.tweens.add({
      targets: leftBlock,
      alpha: 0.32,
      y: 286,
      duration: 1200,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    this.tweens.add({
      targets: rightBlock,
      alpha: 1,
      y: 286,
      duration: 1200,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    this.add
      .text(centerX, 138, 'DECODIFY', {
        fontFamily: GAME.FONT,
        fontSize: '74px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#0b1326',
        strokeThickness: 10,
      })
      .setOrigin(0.5)
      .setShadow(0, 6, '#3fe0ff55', 16);

    this.add
      .text(centerX, 202, 'SIGNAL LOST  ·  FROSTBYTE PEAKS', {
        fontFamily: GAME.MONO,
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#64f4ff',
        stroke: '#0b1326',
        strokeThickness: 4,
      })
      .setOrigin(0.5);

    const hero = this.add.sprite(centerX, 298, PLAYER_SPEC.texture, 0).setScale(3);
    hero.play('player-run');
    this.tweens.add({
      targets: hero,
      y: 282,
      duration: 420,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    const prompt = this.add
      .text(centerX, 386, 'Press ENTER or tap to play', {
        fontFamily: GAME.FONT,
        fontSize: '24px',
        fontStyle: 'bold',
        color: '#ffd166',
      })
      .setOrigin(0.5)
      .setShadow(0, 3, '#00000088', 8);

    this.tweens.add({
      targets: prompt,
      alpha: 0.45,
      scale: 0.97,
      duration: 750,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    this.add.rectangle(centerX, 444, GAME.WIDTH - 96, 30, 0x091020, 0.55);
    this.add
      .text(
        centerX,
        444,
        'A/D or ←→ move     SPACE jump     X/E phase     M mute     ESC pause     ~ tuning',
        {
          fontFamily: GAME.MONO,
          fontSize: '12px',
          color: '#dbe7ff',
        },
      )
      .setOrigin(0.5);

    this.footer = this.add
      .text(centerX, GAME.HEIGHT - 28, 'Signal Lost Edition   ·   R twice resets saved progress', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#9fb4cc',
      })
      .setOrigin(0.5);

    this.input.keyboard?.on('keydown-ENTER', () => this.play());
    this.input.keyboard?.on('keydown-SPACE', () => this.play());
    this.input.once('pointerdown', () => this.play());
    this.input.keyboard?.on('keydown-R', () => this.resetProgress());
  }

  private play(): void {
    sfx.play('select');
    this.scene.start(SCENES.LEVEL_SELECT);
  }

  private resetProgress(): void {
    if (!this.resetArmed) {
      this.resetArmed = true;
      this.footer.setText('Press R again to erase saved progress').setColor('#ffb4b4');
      this.time.delayedCall(2500, () => {
        this.resetArmed = false;
        this.footer
          .setText('Signal Lost Edition   ·   R twice resets saved progress')
          .setColor('#9fb4cc');
      });
      return;
    }

    save.reset();
    this.resetArmed = false;
    this.footer.setText('Progress erased.').setColor('#b7f0c8');
  }
}
