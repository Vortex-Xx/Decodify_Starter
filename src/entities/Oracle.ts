import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { requestOracleLines, type OracleContext } from '@/ai/oracle';
import { Npc } from '@/entities/Npc';
import { fallbackLines, hintTier, type HintTier } from '@/logic/hints';
import type { GameScene } from '@/scenes/GameScene';
import { gameState } from '@/systems/GameState';

export interface OracleOptions {
  name: string;
  /** Authored intro lines from level JSON (tier 0 fallback). */
  lines: string[];
  texture?: string;
  /** Adaptive Oracles change advice with deaths and may use AI. */
  adaptive: boolean;
}

/**
 * `npc.oracle`: the hint NPC (docs/CONTRACT.md section 8).
 *
 * Authored lines are applied immediately. The hint tier follows deaths in this
 * level (every death restarts the scene, so a new Oracle reads the new tier).
 * If AI is enabled, model lines are requested in the background and applied
 * only if this Oracle is still alive in the same level; bubbles then carry an
 * "AI" badge. A bobbing `!` marks advice the player has not read yet.
 */
export class Oracle extends Npc {
  private readonly tier: HintTier;
  private marker: Phaser.GameObjects.Text;

  constructor(scene: GameScene, x: number, y: number, options: OracleOptions) {
    super(scene, x, y, { name: options.name, lines: options.lines, texture: options.texture });
    if (!options.texture) this.setTint(0x9be8ff);

    this.marker = scene.add
      .text(x, y - 30, '!', {
        fontFamily: GAME.FONT,
        fontSize: '22px',
        fontStyle: 'bold',
        color: '#ffd166',
        stroke: '#1b2430',
        strokeThickness: 5,
      })
      .setOrigin(0.5, 1)
      .setDepth(DEPTH.npcs + 1)
      .setVisible(false);
    scene.tweens.add({
      targets: this.marker,
      y: y - 36,
      duration: 420,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    this.once(Phaser.GameObjects.Events.DESTROY, () => this.marker.destroy());

    const stats = gameState.levelStats;
    const levelId = scene.levelDef.id;
    const deaths = gameState.deathsForHints(levelId);
    this.tier = options.adaptive ? hintTier(deaths) : 0;
    if (!options.adaptive) return;

    const cause = gameState.lastDeathCause;
    const lines = fallbackLines(levelId, this.tier, cause, options.lines);
    this.setLines(lines);
    if (this.tier > gameState.oracleTierSeen) this.marker.setVisible(true);

    const ctx: OracleContext = {
      levelId,
      levelName: scene.levelDef.name,
      theme: scene.levelDef.theme ?? 'meadow',
      tier: this.tier,
      cause,
      deaths,
      phaseUses: stats.phaseUses,
      reference: lines,
    };

    // Fire and forget: never awaited by gameplay.
    void requestOracleLines(ctx).then((aiLines) => {
      if (!aiLines || !this.active || !scene.sys.isActive()) return;
      if (scene.levelDef?.id !== levelId) return;
      this.badge = 'AI';
      this.setLines(aiLines);
      this.marker.setVisible(true);
    });
  }

  override talk(time: number): void {
    super.talk(time);
    if (this.marker.visible) this.marker.setVisible(false);
    gameState.oracleTierSeen = Math.max(gameState.oracleTierSeen, this.tier);
  }
}
