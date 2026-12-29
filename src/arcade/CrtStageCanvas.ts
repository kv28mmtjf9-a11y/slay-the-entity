import { EnemyRigs } from './EnemyRigs';
import { createIdleKanekiPose, KanekiRig } from './KanekiRig';
import {
  clamp,
  createBenDayPattern,
  easeInCubic,
  easeInOutQuad,
  easeOutBack,
  easeOutCubic,
  lerp
} from './math';
import { ParticlesAndVfx } from './ParticlesAndVfx';
import type {
  AfterimageSnapshot,
  BarrierRenderState,
  CameraState,
  CrtMode,
  EnemyRenderState,
  KanekiPose,
  StageOverlayState,
  WallCrater
} from './types';

export const STAGE_W = 1280;
export const STAGE_H = 720;
export const GROUND_Y = 450;
export const KILLER_IDLE_X = 220;

export interface StageUnitSync {
  killerX: number;
  enraged: boolean;
  kakuja: boolean;
  barrierHp: number;
  barrierMaxHp: number;
  enemies: Array<{
    id: string;
    slot: 'MELEE' | 'MID' | 'BACK';
    x: number;
    hp: number;
    maxHp: number;
    block: number;
    marked: boolean;
    stunned: boolean;
  }>;
}

export interface CardChoreographyContext {
  cardId: string;
  enraged: boolean;
  kakuja: boolean;
  killerStartX: number;
  killerEndX: number;
  targetSlot: 'SELF' | 'BARRIER' | 'MELEE' | 'MID' | 'BACK' | 'ALL';
  targetEnemyId: string | null;
  targetX: number;
  barrierX: number;
  barrierAlive: boolean;
  hits: number;
  livingEnemyIds: Array<{ id: string; slot: 'MELEE' | 'MID' | 'BACK'; x: number }>;
  onHit: (hitIndex: number, enemyId?: string) => void;
  onBarrierShatter?: () => void;
  onPullSwap?: () => void;
  onMidEvent?: (tag: string) => void;
}

function waitFramesMs(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export class CrtStageCanvas {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private crtMode: CrtMode = 'strong';
  private rafId: number | null = null;
  private lastTs = 0;
  private elapsed = 0;
  private smokeAccum = 0;
  private lastFrameReported = -1;
  private onFrameCallback: ((frame: number, zoom: number) => void) | null = null;

  private bgImage: HTMLImageElement | null = null;
  private bgUrlLoaded = '';
  private benDayDark: CanvasPattern | null = null;
  private benDayCrimson: CanvasPattern | null = null;
  private scanlineCanvas: HTMLCanvasElement | null = null;

  private vfx = new ParticlesAndVfx();
  private afterimages: AfterimageSnapshot[] = [];
  private craters: WallCrater[] = [];

  private camera: CameraState = {
    x: STAGE_W * 0.5,
    y: STAGE_H * 0.5,
    zoom: 1.0,
    targetX: STAGE_W * 0.5,
    targetY: STAGE_H * 0.5,
    targetZoom: 1.0,
    shakeX: 0,
    shakeY: 0,
    shakeAmp: 0,
    shakeDecay: 38
  };

  private unitSync: StageUnitSync = {
    killerX: KILLER_IDLE_X,
    enraged: false,
    kakuja: false,
    barrierHp: 40,
    barrierMaxHp: 40,
    enemies: []
  };

  private barrierState: BarrierRenderState = {
    x: 505,
    y: GROUND_Y,
    hpRatio: 1,
    broken: false,
    hitFlash: 0,
    rattle: 0
  };

  private enemyStates = new Map<string, EnemyRenderState>();
  private activePoseOverride: ((time: number, qTime: number) => KanekiPose) | null = null;
  private latestKanekiPose: KanekiPose;

  private overlay: StageOverlayState = {
    targets: [],
    redStain: null,
    arcs: [],
    hyperBackdrop: 0,
    hyperColor: '#be123c',
    invertFlash: 0,
    chromaSplit: 0,
    screenTint: null,
    showBlueprint: false
  };

  private hitstopTimer = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.canvas.width = STAGE_W;
    this.canvas.height = STAGE_H;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not initialize 2D context for CRT Stage');
    }
    this.ctx = context;

    this.benDayDark = createBenDayPattern(this.ctx, 10, 1.8, 'rgba(5, 4, 8, 0.24)', true);
    this.benDayCrimson = createBenDayPattern(this.ctx, 14, 3.2, 'rgba(255, 59, 92, 0.30)', true);
    this.scanlineCanvas = this.buildScanlineOverlay();
    this.latestKanekiPose = createIdleKanekiPose(KILLER_IDLE_X, GROUND_Y, 0, false, false);
    KanekiRig.loadBodySprite('./assets/kaneki/body.png');
    EnemyRigs.preloadEnemySprites();
  }

  private buildScanlineOverlay(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = STAGE_W;
    c.height = STAGE_H;
    const g = c.getContext('2d');
    if (!g) return c;

    // Horizontal phosphor scanlines (every 3px)
    g.fillStyle = 'rgba(0, 0, 0, 0.28)';
    for (let y = 0; y < STAGE_H; y += 3) {
      g.fillRect(0, y, STAGE_W, 1.25);
    }

    // Subtle RGB phosphor aperture grille verticals
    for (let x = 0; x < STAGE_W; x += 6) {
      g.fillStyle = 'rgba(255, 40, 60, 0.032)';
      g.fillRect(x, 0, 1.5, STAGE_H);
      g.fillStyle = 'rgba(40, 255, 90, 0.025)';
      g.fillRect(x + 2, 0, 1.5, STAGE_H);
      g.fillStyle = 'rgba(50, 120, 255, 0.032)';
      g.fillRect(x + 4, 0, 1.5, STAGE_H);
    }
    return c;
  }

  setOnFrame(cb: (frame: number, zoom: number) => void): void {
    this.onFrameCallback = cb;
  }

  setCrtMode(mode: CrtMode): void {
    this.crtMode = mode;
  }

  getCrtMode(): CrtMode {
    return this.crtMode;
  }

  setBlueprint(flag: boolean): void {
    this.overlay.showBlueprint = flag;
  }

  setBackgroundUrl(url: string): void {
    if (!url || url === this.bgUrlLoaded) return;
    this.bgUrlLoaded = url;
    const img = new Image();
    img.decoding = 'async';
    img.onload = (): void => {
      if (this.bgUrlLoaded === url) this.bgImage = img;
    };
    img.src = url;
  }

  setTargetingOverlay(
    targets: StageOverlayState['targets'],
    redStain: StageOverlayState['redStain'],
    arcs: StageOverlayState['arcs']
  ): void {
    this.overlay.targets = targets;
    this.overlay.redStain = redStain;
    this.overlay.arcs = arcs;
  }

  syncUnits(sync: StageUnitSync): void {
    this.unitSync = sync;
    this.barrierState.hpRatio =
      sync.barrierMaxHp > 0 ? clamp(sync.barrierHp / sync.barrierMaxHp, 0, 1) : 0;
    this.barrierState.broken = sync.barrierHp <= 0;

    const liveIds = new Set<string>();
    for (const e of sync.enemies) {
      liveIds.add(e.id);
      const existing = this.enemyStates.get(e.id);
      const hpRatio = e.maxHp > 0 ? clamp(e.hp / e.maxHp, 0, 1) : 0;
      if (existing) {
        existing.slot = e.slot;
        existing.x = e.x;
        existing.hpRatio = hpRatio;
        existing.marked = e.marked;
        existing.stunned = e.stunned;
        existing.shieldActive = e.block > 0;
        if (e.hp <= 0) {
          existing.animState = 'dead';
          existing.alpha = Math.min(existing.alpha, 0.22);
        } else if (existing.animState === 'dead') {
          existing.animState = 'idle';
          existing.alpha = 1;
        }
      } else {
        this.enemyStates.set(e.id, {
          id: e.id,
          slot: e.slot,
          x: e.x,
          y: GROUND_Y,
          offsetX: 0,
          offsetY: 0,
          rotation: 0,
          scaleX: 1,
          scaleY: 1,
          animState: e.hp <= 0 ? 'dead' : 'idle',
          hitFlash: 0,
          alpha: e.hp <= 0 ? 0.22 : 1,
          beamIntensity: 0,
          stunned: e.stunned,
          marked: e.marked,
          hpRatio,
          shieldActive: e.block > 0
        });
      }
    }
    for (const id of this.enemyStates.keys()) {
      if (!liveIds.has(id)) this.enemyStates.delete(id);
    }
  }

  triggerCamera(x: number, y: number, zoom: number): void {
    this.camera.targetX = x;
    this.camera.targetY = y;
    this.camera.targetZoom = zoom;
  }

  resetCamera(): void {
    this.camera.targetX = STAGE_W * 0.5;
    this.camera.targetY = STAGE_H * 0.5;
    this.camera.targetZoom = 1.0;
  }

  triggerShake(amp: number): void {
    this.camera.shakeAmp = Math.max(this.camera.shakeAmp, amp);
  }

  triggerHitstop(seconds: number): void {
    this.hitstopTimer = Math.max(this.hitstopTimer, seconds);
  }

  triggerInvert(duration = 0.08): void {
    this.overlay.invertFlash = Math.max(this.overlay.invertFlash, duration);
  }

  triggerChroma(px: number): void {
    this.overlay.chromaSplit = Math.max(this.overlay.chromaSplit, px);
  }

  triggerTint(color: string, alpha: number): void {
    this.overlay.screenTint = { color, alpha };
  }

  spawnFloater(x: number, y: number, text: string, color: string, size = 24): void {
    this.vfx.spawnFloater(x, y, text, color, size);
  }

  spawnComicStamp(x: number, y: number, text: string, color = '#fde047', strokeColor = '#be123c', scale = 1): void {
    this.vfx.spawnComicStamp(x, y, text, color, strokeColor, scale);
  }

  spawnCrossSpark(x: number, y: number, color: string, size = 100): void {
    this.vfx.spawnCrossSpark(x, y, color, size);
  }

  flashEnemy(id: string): void {
    const st = this.enemyStates.get(id);
    if (st) st.hitFlash = 0.14;
  }

  flashBarrier(): void {
    this.barrierState.hitFlash = 0.14;
    this.barrierState.rattle = 1.0;
  }

  shatterBarrierVfx(x: number): void {
    this.vfx.spawnBarrierShatter(x, GROUND_Y, 18);
    this.triggerShake(18);
    this.triggerChroma(7);
    this.vfx.spawnComicStamp(x, GROUND_Y - 190, 'SHATTER!', '#fde047', '#9a3412', 1.15);
  }

  start(): void {
    if (this.rafId !== null) return;
    this.lastTs = performance.now();
    const loop = (now: number): void => {
      const rawDt = (now - this.lastTs) / 1000;
      this.lastTs = now;
      const dt = clamp(rawDt, 0.001, 0.05);
      this.update(dt);
      this.render();
      this.rafId = window.requestAnimationFrame(loop);
    };
    this.rafId = window.requestAnimationFrame(loop);
  }

  stop(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private pushAfterimage(pose: KanekiPose, tint = 'rgba(225, 29, 72, 0.56)', life = 0.28): void {
    const cloned: KanekiPose = {
      ...pose,
      isShadowOnly: true,
      tentacles: [
        { ...pose.tentacles[0], ctrl1: { ...pose.tentacles[0].ctrl1 }, ctrl2: { ...pose.tentacles[0].ctrl2 }, tip: { ...pose.tentacles[0].tip } },
        { ...pose.tentacles[1], ctrl1: { ...pose.tentacles[1].ctrl1 }, ctrl2: { ...pose.tentacles[1].ctrl2 }, tip: { ...pose.tentacles[1].tip } },
        { ...pose.tentacles[2], ctrl1: { ...pose.tentacles[2].ctrl1 }, ctrl2: { ...pose.tentacles[2].ctrl2 }, tip: { ...pose.tentacles[2].tip } },
        { ...pose.tentacles[3], ctrl1: { ...pose.tentacles[3].ctrl1 }, ctrl2: { ...pose.tentacles[3].ctrl2 }, tip: { ...pose.tentacles[3].tip } }
      ]
    };
    this.afterimages.push({ pose: cloned, life: 0, maxLife: life, tint });
  }

  private update(dt: number): void {
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      // Still decay shake/chroma slightly during hitstop for punch
      this.camera.shakeX = (Math.random() - 0.5) * this.camera.shakeAmp * 2;
      this.camera.shakeY = (Math.random() - 0.5) * this.camera.shakeAmp * 2;
      return;
    }

    this.elapsed += dt;
    const frameIdx = Math.floor(this.elapsed * 12) % 12;
    if (frameIdx !== this.lastFrameReported) {
      this.lastFrameReported = frameIdx;
      if (this.onFrameCallback) this.onFrameCallback(frameIdx, this.camera.zoom);
    }

    // Smooth arcade camera tracking + safe stage clamping
    const speed = 1 - Math.exp(-8.5 * dt);
    this.camera.zoom = lerp(this.camera.zoom, this.camera.targetZoom, speed);
    const halfW = STAGE_W / (2 * this.camera.zoom);
    const halfH = STAGE_H / (2 * this.camera.zoom);
    const clampedTX = clamp(this.camera.targetX, halfW, STAGE_W - halfW);
    const clampedTY = clamp(this.camera.targetY, halfH, STAGE_H - halfH);
    this.camera.x = lerp(this.camera.x, clampedTX, speed);
    this.camera.y = lerp(this.camera.y, clampedTY, speed);

    if (this.camera.shakeAmp > 0.2) {
      this.camera.shakeX = (Math.random() - 0.5) * this.camera.shakeAmp * 2;
      this.camera.shakeY = (Math.random() - 0.5) * this.camera.shakeAmp * 2;
      this.camera.shakeAmp = Math.max(0, this.camera.shakeAmp - this.camera.shakeDecay * dt);
    } else {
      this.camera.shakeAmp = 0;
      this.camera.shakeX = 0;
      this.camera.shakeY = 0;
    }

    // Decay transient FX
    if (this.overlay.invertFlash > 0) this.overlay.invertFlash = Math.max(0, this.overlay.invertFlash - dt);
    if (this.overlay.chromaSplit > 0.1) this.overlay.chromaSplit = Math.max(0, this.overlay.chromaSplit - 36 * dt);
    else this.overlay.chromaSplit = 0;
    if (this.overlay.screenTint) {
      this.overlay.screenTint.alpha -= dt * 1.45;
      if (this.overlay.screenTint.alpha <= 0) this.overlay.screenTint = null;
    }

    if (this.barrierState.hitFlash > 0) this.barrierState.hitFlash = Math.max(0, this.barrierState.hitFlash - dt);
    if (this.barrierState.rattle > 0) this.barrierState.rattle = Math.max(0, this.barrierState.rattle - dt * 3.4);

    for (const e of this.enemyStates.values()) {
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.beamIntensity > 0) e.beamIntensity = Math.max(0, e.beamIntensity - dt * 1.8);
    }

    for (let i = this.afterimages.length - 1; i >= 0; i -= 1) {
      this.afterimages[i].life += dt;
      if (this.afterimages[i].life >= this.afterimages[i].maxLife) {
        this.afterimages.splice(i, 1);
      }
    }

    for (let i = this.craters.length - 1; i >= 0; i -= 1) {
      this.craters[i].life += dt;
      if (this.craters[i].life >= this.craters[i].maxLife) {
        this.craters.splice(i, 1);
      }
    }

    this.vfx.update(dt, GROUND_Y);

    // Emit soft atmospheric dark-crimson ghostly mist (紅煙鬼氣) behind Kaneki
    const smokeRate = this.unitSync.kakuja ? 0.08 : this.unitSync.enraged ? 0.11 : 0.34;
    this.smokeAccum += dt;
    if (this.smokeAccum >= smokeRate) {
      this.smokeAccum = 0;
      const p = this.latestKanekiPose;
      if (p.smokeIntensity > 0.25) {
        const roots = KanekiRig.computeTentacleNodes(
          p.x - 18,
          p.y + p.pelvisY - 28,
          p.facing,
          p.tentacles[0],
          this.elapsed
        );
        const midNode = roots[Math.min(roots.length - 1, 5 + Math.floor(Math.random() * 8))];
        this.vfx.spawnGhoulSmoke(midNode.x, midNode.y, 1, 22, 46);
        if (this.unitSync.enraged || this.unitSync.kakuja) {
          this.vfx.spawnGhoulSmoke(p.x - 16, p.y - 105, 1, 28, 38);
        }
      }
    }
  }

  private drawHyperSpeedlines(ctx: CanvasRenderingContext2D, alpha: number, baseColor: string): void {
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 0.94);
    ctx.fillStyle = '#090306';
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);

    // Halftone crimson wash
    if (this.benDayCrimson) {
      ctx.fillStyle = this.benDayCrimson;
      ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    }

    const cx = STAGE_W * 0.5;
    const cy = STAGE_H * 0.44;
    const rays = 36;
    for (let i = 0; i < rays; i += 1) {
      const ang = (i / rays) * Math.PI * 2 + this.elapsed * 3.8;
      const spread = 0.025 + ((i * 7) % 5) * 0.012;
      const rIn = 140 + ((i * 23) % 90);
      const rOut = 920;
      ctx.fillStyle = i % 3 === 0 ? '#fde047' : i % 2 === 0 ? '#ff3b5c' : baseColor;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang - spread) * rIn, cy + Math.sin(ang - spread) * rIn);
      ctx.lineTo(cx + Math.cos(ang - spread * 2.2) * rOut, cy + Math.sin(ang - spread * 2.2) * rOut);
      ctx.lineTo(cx + Math.cos(ang + spread * 2.2) * rOut, cy + Math.sin(ang + spread * 2.2) * rOut);
      ctx.lineTo(cx + Math.cos(ang + spread) * rIn, cy + Math.sin(ang + spread) * rIn);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  private drawWallCraters(ctx: CanvasRenderingContext2D): void {
    for (const c of this.craters) {
      const t = c.life / c.maxLife;
      const alpha = t > 0.65 ? 1 - (t - 0.65) / 0.35 : 1;
      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.translate(c.x, c.y);

      // Jagged black comic impact crater on right wall
      ctx.strokeStyle = '#050408';
      ctx.lineWidth = 5;
      ctx.fillStyle = 'rgba(255, 90, 31, 0.35)';
      ctx.beginPath();
      ctx.ellipse(0, 0, c.size * 0.28, c.size * 0.85, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      for (let i = 0; i < 8; i += 1) {
        const a = Math.PI * 0.62 + (i / 7) * Math.PI * 0.76;
        const r = c.size * (0.7 + (i % 2) * 0.45);
        ctx.strokeStyle = i % 2 === 0 ? '#fde047' : '#050408';
        ctx.lineWidth = i % 2 === 0 ? 3 : 5;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawGroundOverlays(ctx: CanvasRenderingContext2D, time: number): void {
    // 1. Dynamic Red Stain Cone
    const rs = this.overlay.redStain;
    if (rs && rs.active) {
      const grad = ctx.createLinearGradient(rs.fromX, GROUND_Y, rs.toX, GROUND_Y);
      grad.addColorStop(0, 'rgba(225, 29, 72, 0.62)');
      grad.addColorStop(0.55, 'rgba(255, 90, 31, 0.34)');
      grad.addColorStop(1, 'rgba(225, 29, 72, 0.05)');
      ctx.save();
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(rs.fromX, GROUND_Y - 6);
      ctx.lineTo(rs.toX, GROUND_Y - 46);
      ctx.lineTo(rs.toX, GROUND_Y + 42);
      ctx.closePath();
      ctx.fill();
      ctx.setLineDash([12, 7]);
      ctx.strokeStyle = rs.color;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(rs.fromX, GROUND_Y);
      ctx.lineTo(rs.toX, GROUND_Y);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Ground shadow rings / target highlight ellipses
    const pulse = 1 + Math.sin(time * 8) * 0.08;
    for (const tg of this.overlay.targets) {
      if (!tg.valid) continue;
      ctx.save();
      ctx.strokeStyle = tg.selected ? '#fde047' : '#ff5a1f';
      ctx.lineWidth = tg.selected ? 5 : 3.5;
      ctx.fillStyle = tg.selected ? 'rgba(253, 224, 71, 0.22)' : 'rgba(255, 90, 31, 0.16)';
      ctx.beginPath();
      ctx.ellipse(tg.x, GROUND_Y, 68 * pulse, 16 * pulse, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawTrajectoryArcs(ctx: CanvasRenderingContext2D, time: number): void {
    for (const arc of this.overlay.arcs) {
      const mx = (arc.fromX + arc.toX) * 0.5;
      const cy = arc.overhead ? 116 : 254;
      ctx.save();
      ctx.strokeStyle = '#050408';
      ctx.lineWidth = 7.5;
      ctx.setLineDash([12, 9]);
      ctx.lineDashOffset = -time * 68;
      ctx.beginPath();
      ctx.moveTo(arc.fromX, arc.fromY);
      ctx.quadraticCurveTo(mx, cy, arc.toX - 10, arc.toY);
      ctx.stroke();

      ctx.strokeStyle = arc.color;
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.setLineDash([]);

      // Sharp comic arrowhead
      const t = 0.96;
      const dx = 2 * (1 - t) * (mx - arc.fromX) + 2 * t * (arc.toX - 10 - mx);
      const dy = 2 * (1 - t) * (cy - arc.fromY) + 2 * t * (arc.toY - cy);
      const ang = Math.atan2(dy, dx);
      ctx.translate(arc.toX - 10, arc.toY);
      ctx.rotate(ang);
      ctx.fillStyle = arc.color;
      ctx.strokeStyle = '#050408';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(-8, -8);
      ctx.lineTo(-8, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawBlueprintGrid(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.72)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.lineTo(STAGE_W, GROUND_Y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  private renderWorldPass(ctx: CanvasRenderingContext2D, qTime: number): void {
    // 1. Background chapter art (slightly oversized so shake never exposes black border!)
    if (this.bgImage && this.bgImage.complete && this.bgImage.naturalWidth > 0) {
      ctx.drawImage(this.bgImage, -24, -18, STAGE_W + 48, STAGE_H + 36);
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, STAGE_H);
      g.addColorStop(0, '#0b090e');
      g.addColorStop(0.6, '#1f0d14');
      g.addColorStop(1, '#07060a');
      ctx.fillStyle = g;
      ctx.fillRect(-24, -18, STAGE_W + 48, STAGE_H + 36);
    }

    // 2. Marvel Comic Ben-Day Halftone Sky + Stage Scrim (unifies JPG bg with canvas rigs!)
    if (this.benDayDark) {
      ctx.save();
      ctx.fillStyle = this.benDayDark;
      ctx.fillRect(0, 0, STAGE_W, STAGE_H * 0.66);
      ctx.restore();
    }
    const scrim = ctx.createLinearGradient(0, 0, 0, STAGE_H);
    scrim.addColorStop(0, 'rgba(10, 6, 14, 0.68)');
    scrim.addColorStop(0.24, 'rgba(10, 6, 14, 0.14)');
    scrim.addColorStop(0.62, 'rgba(10, 6, 14, 0.18)');
    scrim.addColorStop(0.84, 'rgba(5, 4, 8, 0.85)');
    scrim.addColorStop(1, 'rgba(5, 4, 8, 0.96)');
    ctx.fillStyle = scrim;
    ctx.fillRect(-24, -18, STAGE_W + 48, STAGE_H + 36);

    // 3. Hyper-Combo Crimson Halftone Speedline Backdrop (kaneki_09 / kaneki_10)
    if (this.overlay.hyperBackdrop > 0.01) {
      this.drawHyperSpeedlines(ctx, this.overlay.hyperBackdrop, this.overlay.hyperColor);
    }

    // 4. Ground overlays (Red Stain + Target Rings)
    this.drawGroundOverlays(ctx, this.elapsed);

    // 5. Wall impact craters (kaneki_07)
    this.drawWallCraters(ctx);

    if (this.overlay.showBlueprint) this.drawBlueprintGrid(ctx);

    // 6. Enemy / Barrier Render Rigs
    EnemyRigs.renderBarrier(ctx, this.barrierState, qTime, this.overlay.showBlueprint);

    // Draw enemies sorted by X/depth (BACK -> MID -> MELEE)
    const sortedEnemies = Array.from(this.enemyStates.values()).sort((a, b) => b.x - a.x);
    for (const enemy of sortedEnemies) {
      if (enemy.id === 'hook_zealot') {
        EnemyRigs.renderHookZealot(ctx, enemy, qTime, this.overlay.showBlueprint);
      } else if (enemy.id === 'blight_flashlight') {
        EnemyRigs.renderFlashlightPuppet(ctx, enemy, qTime, this.overlay.showBlueprint);
      } else {
        EnemyRigs.renderGeneratorCultist(ctx, enemy, qTime, this.overlay.showBlueprint);
      }
    }

    // 7. Soft atmospheric ghoul smoke mist (紅煙鬼氣) & dust STRICTLY BEHIND characters!
    this.vfx.renderBehindCharacters(ctx);

    // 8. Afterimages behind Kaneki
    for (const ai of this.afterimages) {
      const alpha = (1 - ai.life / ai.maxLife) * 0.58;
      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0, 1);
      KanekiRig.render(ctx, ai.pose, this.elapsed, this.unitSync.kakuja, ai.tint, false);
      ctx.restore();
    }

    // 9. Articulated Kaneki Rig (18-slice body.png Strip-Mesh + 4x16 1.35x tentacles, or wireframe in blueprint mode)
    const pose = this.activePoseOverride
      ? this.activePoseOverride(this.elapsed, qTime)
      : createIdleKanekiPose(
          this.unitSync.killerX,
          GROUND_Y,
          qTime,
          this.unitSync.enraged,
          this.unitSync.kakuja
        );
    this.latestKanekiPose = pose;

    // Subtle soft dark-crimson ambient glow behind Enraged/Kakuja Kaneki (zero soap-bubbles!)
    if ((this.unitSync.enraged || this.unitSync.kakuja) && !this.overlay.showBlueprint) {
      ctx.save();
      const auraGrad = ctx.createRadialGradient(
        pose.x - 10,
        pose.y - 112,
        14,
        pose.x - 10,
        pose.y - 112,
        180
      );
      auraGrad.addColorStop(0, 'rgba(220, 18, 55, 0.34)');
      auraGrad.addColorStop(0.5, 'rgba(120, 10, 32, 0.16)');
      auraGrad.addColorStop(1, 'rgba(7, 4, 8, 0)');
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.arc(pose.x - 10, pose.y - 112, 180, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    KanekiRig.render(
      ctx,
      pose,
      this.activePoseOverride ? this.elapsed : qTime,
      this.unitSync.kakuja,
      undefined,
      this.overlay.showBlueprint
    );

    // 10. Foreground VFX (slashes, blood, shards, sparks, orbs, comic stamps, floaters)
    this.vfx.renderWorld(ctx);

    // 11. Targeting trajectory arcs on top of characters so lines read clearly
    this.drawTrajectoryArcs(ctx, this.elapsed);
  }

  private render(): void {
    const ctx = this.ctx;
    // Stepped 12 FPS clock for idle animations
    const qTime = Math.floor(this.elapsed * 12) / 12;

    ctx.save();
    ctx.fillStyle = '#050408';
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);

    // Camera transform centered at (STAGE_W/2, STAGE_H/2)
    ctx.save();
    ctx.translate(STAGE_W * 0.5 + this.camera.shakeX, STAGE_H * 0.5 + this.camera.shakeY);
    ctx.scale(this.camera.zoom, this.camera.zoom);
    ctx.translate(-this.camera.x, -this.camera.y);
    this.renderWorldPass(ctx, qTime);
    ctx.restore();

    // Screen-space impact tint flash
    if (this.overlay.screenTint) {
      ctx.save();
      ctx.globalAlpha = clamp(this.overlay.screenTint.alpha, 0, 0.85);
      ctx.fillStyle = this.overlay.screenTint.color;
      ctx.fillRect(0, 0, STAGE_W, STAGE_H);
      ctx.restore();
    }

    // Dramatic Inverted-Color Manga Impact Frame (SNAP! / CHOMP! / CRASH! / MORI!)
    if (this.overlay.invertFlash > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'difference';
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, STAGE_W, STAGE_H);
      ctx.restore();
    }

    // Chromatic Aberration RGB Split on heavy impacts!
    if (this.overlay.chromaSplit > 0.25) {
      const sh = this.overlay.chromaSplit;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = clamp(sh / 14, 0.12, 0.45);
      ctx.drawImage(this.canvas, sh, 0);
      ctx.fillStyle = 'rgba(255, 25, 65, 0.28)';
      ctx.fillRect(0, 0, STAGE_W, STAGE_H);
      ctx.globalAlpha = clamp(sh / 18, 0.08, 0.28);
      ctx.drawImage(this.canvas, -sh, 0);
      ctx.restore();
    }

    // Retro CRT TV Arcade Monitor Post-Processing (Phosphor Scanlines + Vignette + Glass Sheen)
    if (this.scanlineCanvas) {
      ctx.save();
      ctx.globalAlpha = this.crtMode === 'strong' ? 0.68 : 0.28;
      ctx.drawImage(this.scanlineCanvas, 0, 0);
      ctx.restore();
    }

    // Curved CRT Monitor Glass Vignette
    const vig = ctx.createRadialGradient(
      STAGE_W * 0.5,
      STAGE_H * 0.48,
      STAGE_W * (this.crtMode === 'strong' ? 0.34 : 0.42),
      STAGE_W * 0.5,
      STAGE_H * 0.5,
      STAGE_W * 0.64
    );
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, this.crtMode === 'strong' ? 'rgba(3, 2, 6, 0.66)' : 'rgba(3, 2, 6, 0.34)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);

    // Subtle arcade glass corner reflection highlight
    if (this.crtMode === 'strong') {
      const gloss = ctx.createLinearGradient(0, 0, 420, 260);
      gloss.addColorStop(0, 'rgba(255, 255, 255, 0.055)');
      gloss.addColorStop(0.5, 'rgba(255, 255, 255, 0.015)');
      gloss.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = gloss;
      ctx.fillRect(0, 0, STAGE_W, STAGE_H * 0.42);
    }

    ctx.restore();
  }

  private runPhase(durationMs: number, updater: (progress: number) => void): Promise<void> {
    return new Promise((resolve) => {
      const start = performance.now();
      const step = (): void => {
        const p = clamp((performance.now() - start) / durationMs, 0, 1);
        updater(p);
        if (p < 1) {
          window.requestAnimationFrame(step);
        } else {
          resolve();
        }
      };
      step();
    });
  }

  /**
   * Bespoke skeletal, tentacle, camera, & enemy-reaction choreography for ALL 10 cards!
   */
  async playCardChoreography(cfg: CardChoreographyContext): Promise<void> {
    const enemyState = cfg.targetEnemyId ? this.enemyStates.get(cfg.targetEnemyId) : undefined;
    const basePose = (x: number, y = GROUND_Y): KanekiPose =>
      createIdleKanekiPose(x, y, this.elapsed, cfg.enraged, cfg.kakuja);

    if (cfg.cardId === 'kaneki_01') {
      // 1. 鱗赫刺擊: Low predator dash -> upper 2 tentacles coil back like springs -> whip-stab horizontally!
      const strikeX = Math.max(KILLER_IDLE_X, Math.min(980, cfg.targetX - 148));
      const stabCount = cfg.enraged ? 2 : 1;
      await this.runPhase(170, (p) => {
        const e = easeOutCubic(p);
        const curX = lerp(cfg.killerStartX, strikeX, e);
        if (p > 0.25 && Math.random() < 0.45) this.pushAfterimage(this.latestKanekiPose);
        this.activePoseOverride = () => {
          const pose = basePose(curX);
          pose.pelvisY = lerp(-78, -68, e);
          pose.torsoAngle = lerp(0.25, 0.56, e);
          pose.footLX = -58;
          pose.footRX = 48;
          // Coil upper 2 tentacles back like springs
          pose.tentacles[0].ctrl1 = { x: -135, y: -155 };
          pose.tentacles[0].ctrl2 = { x: -95, y: -115 };
          pose.tentacles[0].tip = { x: -120, y: -96 };
          pose.tentacles[1].ctrl1 = { x: -125, y: -110 };
          pose.tentacles[1].ctrl2 = { x: -86, y: -70 };
          pose.tentacles[1].tip = { x: -102, y: -56 };
          pose.tentacles[1].frontLayer = true;
          return pose;
        };
      });

      for (let s = 0; s < stabCount; s += 1) {
        const tIdx = s % 2;
        const pierceY = GROUND_Y - 115 + (s === 1 ? 26 : -14);
        let hitFired = false;
        await this.runPhase(180, (p) => {
          const ext = p < 0.35 ? easeOutCubic(p / 0.35) : 1 - easeInCubic((p - 0.35) / 0.65);
          this.activePoseOverride = () => {
            const pose = basePose(strikeX);
            pose.pelvisY = -68;
            pose.torsoAngle = 0.58;
            pose.footLX = -58;
            pose.footRX = 48;
            const reachX = lerp(-96, cfg.targetX - strikeX + 58, ext);
            pose.tentacles[tIdx].ctrl1 = { x: 24, y: -52 + tIdx * 18 };
            pose.tentacles[tIdx].ctrl2 = { x: reachX * 0.55, y: -42 + tIdx * 16 };
            pose.tentacles[tIdx].tip = { x: reachX, y: -38 + tIdx * 16 };
            pose.tentacles[tIdx].waveAmp = 2;
            pose.tentacles[tIdx].frontLayer = true;
            return pose;
          };
          if (p > 0.32 && !hitFired) {
            hitFired = true;
            cfg.onHit(s, cfg.targetEnemyId ?? undefined);
            this.vfx.spawnSlash(strikeX + 20, pierceY, cfg.targetX + 68, pierceY - 6, 14, '#ff3b5c', 'pierce', 0.22);
            this.vfx.spawnCrossSpark(cfg.targetX, pierceY, '#fde047', 110);
            this.vfx.spawnBloodSpray(cfg.targetX, pierceY, 1, 12, 290);
            this.triggerShake(9);
            this.triggerChroma(4);
            this.triggerHitstop(0.055);
            if (enemyState) {
              enemyState.offsetX = 28;
              enemyState.hitFlash = 0.14;
              enemyState.animState = 'flinch';
            }
          }
          if (enemyState && p > 0.32) {
            enemyState.offsetX = lerp(28, 0, (p - 0.32) / 0.68);
          }
        });
      }
      if (enemyState) {
        enemyState.offsetX = 0;
        enemyState.animState = enemyState.hpRatio > 0 ? 'idle' : 'dead';
      }
    } else if (cfg.cardId === 'kaneki_02') {
      // 2. 黑霧四赫護體: Defensive squat, cross arms, 4 tentacles weave forward into dome shell!
      let fired = false;
      await this.runPhase(520, (p) => {
        const dome = p < 0.28 ? easeOutCubic(p / 0.28) : p < 0.8 ? 1 : 1 - easeInCubic((p - 0.8) / 0.2);
        this.activePoseOverride = () => {
          const pose = basePose(cfg.killerStartX);
          pose.pelvisY = lerp(-78, -62, dome);
          pose.torsoAngle = 0.1;
          pose.headAngle = 0.18;
          pose.footLX = -48;
          pose.footRX = 46;
          pose.armLAngle = 0.32;
          pose.elbowLAngle = -1.75;
          pose.armRAngle = 0.52;
          pose.elbowRAngle = -2.05;
          pose.handL = 'guard_cross';
          pose.handR = 'guard_cross';
          pose.shieldDome = dome;
          // 4 tentacles curl forward forming a defensive ribcage
          const ys = [-142, -98, -56, -24];
          for (let i = 0; i < 4; i += 1) {
            pose.tentacles[i].ctrl1 = { x: -46, y: -120 + i * 28 };
            pose.tentacles[i].ctrl2 = { x: 86 * dome, y: ys[i] };
            pose.tentacles[i].tip = { x: 64 * dome, y: ys[i] + 38 };
            pose.tentacles[i].frontLayer = i % 2 === 1;
          }
          return pose;
        };
        if (p > 0.28 && !fired) {
          fired = true;
          this.vfx.spawnGhoulSmoke(cfg.killerStartX + 10, GROUND_Y - 88, 12, 48, 60);
          this.vfx.spawnComicStamp(cfg.killerStartX, GROUND_Y - 196, 'GUARD!', '#7dd3fc', '#0369a1', 0.95);
          cfg.onHit(0);
        }
      });
    } else if (cfg.cardId === 'kaneki_03') {
      // 3. 赫子跳躍: Tentacles slam floor -> high mid-air tuck somersault over Barrier!
      const landX = Math.max(KILLER_IDLE_X, Math.min(990, cfg.targetX - 115));
      this.triggerCamera(lerp(cfg.killerStartX, landX, 0.5), 290, 1.12);
      await this.runPhase(160, (p) => {
        this.activePoseOverride = () => {
          const pose = basePose(cfg.killerStartX);
          pose.pelvisY = lerp(-78, -56, easeOutCubic(p));
          pose.torsoAngle = 0.45;
          pose.footLX = -50;
          pose.footRX = 44;
          for (let i = 0; i < 4; i += 1) {
            pose.tentacles[i].ctrl1 = { x: -72 + i * 32, y: -60 };
            pose.tentacles[i].ctrl2 = { x: -42 + i * 28, y: 6 };
            pose.tentacles[i].tip = { x: -58 + i * 38, y: 66 };
          }
          return pose;
        };
      });
      this.vfx.spawnDustPuff(cfg.killerStartX, GROUND_Y, 12);
      let midSmashDone = false;
      await this.runPhase(540, (p) => {
        const x = lerp(cfg.killerStartX, landX, easeInOutQuad(p));
        const arcY = GROUND_Y - Math.sin(p * Math.PI) * 245;
        if (Math.random() < 0.4) this.pushAfterimage(this.latestKanekiPose, 'rgba(255, 90, 31, 0.48)', 0.24);
        this.activePoseOverride = () => {
          const pose = basePose(x, arcY);
          pose.bodySpin = p * Math.PI * 2;
          pose.pelvisY = -74;
          pose.footLX = -22;
          pose.footLY = -28;
          pose.footRX = 24;
          pose.footRY = -22;
          for (let i = 0; i < 4; i += 1) {
            pose.tentacles[i].ctrl1 = { x: -90, y: -40 + i * 30 };
            pose.tentacles[i].ctrl2 = { x: -60, y: 36 };
            pose.tentacles[i].tip = { x: -110 + i * 26, y: 64 };
          }
          return pose;
        };
        if (p > 0.48 && !midSmashDone) {
          midSmashDone = true;
          if (cfg.enraged && cfg.barrierAlive) {
            this.shatterBarrierVfx(cfg.barrierX);
            if (cfg.onBarrierShatter) cfg.onBarrierShatter();
          }
          this.vfx.spawnComicStamp(x, arcY - 90, 'LEAP!', '#fde047', '#ff5a1f', 1.05);
          cfg.onHit(0);
        }
      });
      this.vfx.spawnDustPuff(landX, GROUND_Y, 10);
      this.triggerShake(7);
      this.resetCamera();
    } else if (cfg.cardId === 'kaneki_04') {
      // 4. 飢渴捕食: Zoom 1.38x -> grab enemy by collar & lift 35px -> jaw opens -> CHOMP!
      const grabX = Math.max(KILLER_IDLE_X, Math.min(960, cfg.targetX - 102));
      this.triggerCamera(lerp(grabX, cfg.targetX, 0.5), GROUND_Y - 110, 1.38);
      await this.runPhase(210, (p) => {
        const e = easeOutCubic(p);
        const curX = lerp(cfg.killerStartX, grabX, e);
        if (p > 0.3 && Math.random() < 0.4) this.pushAfterimage(this.latestKanekiPose);
        this.activePoseOverride = () => {
          const pose = basePose(curX);
          pose.pelvisY = -72;
          pose.torsoAngle = 0.48;
          pose.footLX = -52;
          pose.footRX = 48;
          pose.armRAngle = -0.15;
          pose.elbowRAngle = -0.12;
          pose.handR = 'fist_grab';
          pose.mouthOpen = lerp(0.15, 0.92, e);
          return pose;
        };
      });

      // Lift enemy 35px off the ground!
      await this.runPhase(260, (p) => {
        const e = easeOutBack(p);
        if (enemyState) {
          enemyState.animState = 'grabbed_lifted';
          enemyState.offsetY = -36 * e;
          enemyState.rotation = 0.14 * e;
        }
        this.activePoseOverride = () => {
          const pose = basePose(grabX);
          pose.torsoAngle = 0.36;
          pose.armRAngle = -0.45;
          pose.elbowRAngle = -0.15;
          pose.handR = 'fist_grab';
          pose.mouthOpen = 1.0;
          pose.eyeFlare = 1.5;
          return pose;
        };
      });

      // CHOMP! Bite neck/shoulder + inverted flash + blood spray + essence orbs!
      let biteFired = false;
      await this.runPhase(380, (p) => {
        const lunge = p < 0.25 ? easeOutCubic(p / 0.25) : 1 - easeInCubic((p - 0.25) / 0.75);
        this.activePoseOverride = () => {
          const pose = basePose(grabX + lunge * 36);
          pose.torsoAngle = 0.68 * lunge + 0.25;
          pose.headAngle = 0.2 * lunge;
          pose.mouthOpen = p < 0.3 ? 1.0 : 0.08;
          pose.handR = 'fist_grab';
          pose.smokeIntensity = 1.6;
          return pose;
        };
        if (p > 0.22 && !biteFired) {
          biteFired = true;
          this.triggerInvert(0.085);
          this.triggerChroma(8);
          this.triggerShake(16);
          this.triggerHitstop(0.11);
          this.vfx.spawnBloodSpray(cfg.targetX - 18, GROUND_Y - 148, 1, 22, 320);
          this.vfx.spawnBloodSpray(cfg.targetX - 18, GROUND_Y - 148, -0.6, 10, 220);
          this.vfx.spawnEssenceOrbs(cfg.targetX, GROUND_Y - 145, grabX, GROUND_Y - 115, 12);
          this.vfx.spawnGhoulSmoke(grabX + 10, GROUND_Y - 110, 14, 38, 72);
          this.vfx.spawnCrossSpark(cfg.targetX - 16, GROUND_Y - 148, '#ff3b5c', 128);
          this.vfx.spawnComicStamp(cfg.targetX - 12, GROUND_Y - 210, 'CHOMP!', '#fde047', '#9f1239', 1.25);
          cfg.onHit(0, cfg.targetEnemyId ?? undefined);
          if (enemyState) enemyState.hitFlash = 0.18;
        }
        if (enemyState && p > 0.52) {
          const drop = (p - 0.52) / 0.48;
          enemyState.offsetY = lerp(-36, 0, easeInCubic(drop));
          enemyState.rotation = lerp(0.14, 0, drop);
        }
      });

      if (enemyState) {
        enemyState.offsetY = 0;
        enemyState.rotation = 0;
        enemyState.animState = enemyState.hpRatio > 0 ? 'idle' : 'dead';
      }
      this.resetCamera();
    } else if (cfg.cardId === 'kaneki_05') {
      // 5. 越檻捕食強拽: Two tentacles shoot across stage over Barrier, wrap enemy in spiral coils, drag to MELEE!
      const meleeX = 745;
      const pullStartX = cfg.targetX;
      this.triggerCamera(lerp(cfg.killerStartX, pullStartX, 0.52), 340, 1.1);
      // Phase A: Shoot & spiral wrap
      await this.runPhase(280, (p) => {
        const reach = easeOutCubic(p);
        this.activePoseOverride = () => {
          const pose = basePose(cfg.killerStartX);
          pose.torsoAngle = 0.35;
          const spX = lerp(cfg.killerStartX + 60, pullStartX, reach);
          pose.tentacles[0].spiralTarget = {
            cx: spX,
            cy: GROUND_Y - 115,
            radius: 44,
            turns: 2.1 * reach,
            startFrac: 0
          };
          pose.tentacles[0].frontLayer = true;
          pose.tentacles[1].spiralTarget = {
            cx: spX,
            cy: GROUND_Y - 82,
            radius: 42,
            turns: -1.8 * reach,
            startFrac: 1.5
          };
          pose.tentacles[1].frontLayer = true;
          return pose;
        };
      });
      this.vfx.spawnComicStamp(pullStartX, GROUND_Y - 210, 'YOINK!', '#ff5a1f', '#050408', 1.1);
      this.triggerShake(9);
      this.triggerChroma(5);

      // Phase B: Drag flailing enemy across the floor into MELEE!
      let collided = false;
      await this.runPhase(380, (p) => {
        const e = easeInCubic(p);
        const curEnemyX = lerp(pullStartX, meleeX, e);
        if (enemyState) {
          enemyState.offsetX = curEnemyX - pullStartX;
          enemyState.rotation = Math.sin(p * 18) * 0.25 - 0.32;
          enemyState.animState = 'dragged';
        }
        if (Math.random() < 0.55) this.vfx.spawnDustPuff(curEnemyX, GROUND_Y, 2);
        this.activePoseOverride = () => {
          const pose = basePose(cfg.killerStartX);
          pose.pelvisX = -16;
          pose.torsoAngle = -0.22; // Leaning back yanking hard!
          pose.footLX = -58;
          pose.footRX = 34;
          pose.tentacles[0].spiralTarget = {
            cx: curEnemyX,
            cy: GROUND_Y - 105,
            radius: 44,
            turns: 2.1,
            startFrac: 0
          };
          pose.tentacles[0].frontLayer = true;
          pose.tentacles[1].spiralTarget = {
            cx: curEnemyX,
            cy: GROUND_Y - 78,
            radius: 42,
            turns: -1.8,
            startFrac: 1.5
          };
          pose.tentacles[1].frontLayer = true;
          return pose;
        };
        if (p > 0.88 && !collided) {
          collided = true;
          if (cfg.onPullSwap) cfg.onPullSwap();
          cfg.onHit(0, cfg.targetEnemyId ?? undefined);
          this.vfx.spawnSlash(meleeX - 60, GROUND_Y - 50, meleeX + 55, GROUND_Y - 190, 18, '#fde047', 'arc', 0.26, -34);
          this.vfx.spawnCrossSpark(meleeX, GROUND_Y - 115, '#ff5a1f', 122);
          this.vfx.spawnBloodSpray(meleeX, GROUND_Y - 115, -1, 14, 280);
          this.vfx.spawnEssenceOrbs(meleeX, GROUND_Y - 110, cfg.killerStartX, GROUND_Y - 110, 8);
          this.vfx.spawnComicStamp(meleeX, GROUND_Y - 210, 'SLASH!', '#fde047', '#be123c', 1.15);
          this.triggerShake(13);
        }
      });
      if (enemyState) {
        enemyState.offsetX = 0;
        enemyState.rotation = 0;
        enemyState.animState = enemyState.hpRatio > 0 ? 'idle' : 'dead';
      }
      this.resetCamera();
    } else if (cfg.cardId === 'kaneki_06') {
      // 6. 四赫亂舞: Roaring chest arch + 4-6 hit chaotic whip flurry across all living enemies!
      const anchorX = Math.max(KILLER_IDLE_X, 595);
      this.triggerCamera(820, 345, 1.14);
      await this.runPhase(160, (p) => {
        const curX = lerp(cfg.killerStartX, anchorX, easeOutCubic(p));
        this.activePoseOverride = () => {
          const pose = basePose(curX);
          pose.torsoAngle = -0.18;
          pose.headAngle = -0.28;
          pose.mouthOpen = 0.85;
          return pose;
        };
      });

      const colors = ['#ff3b5c', '#fde047', '#ff5a1f', '#ffffff'];
      for (let h = 0; h < cfg.hits; h += 1) {
        const pick = cfg.livingEnemyIds[h % Math.max(1, cfg.livingEnemyIds.length)];
        if (!pick) break;
        const tIdx = h % 4;
        const yOff = [GROUND_Y - 172, GROUND_Y - 122, GROUND_Y - 76, GROUND_Y - 148][tIdx];
        const eSt = this.enemyStates.get(pick.id);
        let hitFired = false;
        await this.runPhase(95, (p) => {
          this.activePoseOverride = () => {
            const pose = basePose(anchorX);
            pose.torsoAngle = -0.12 + Math.sin(h * 1.9) * 0.25;
            pose.mouthOpen = 0.82;
            const reachX = pick.x - anchorX + Math.sin(p * Math.PI) * 58;
            pose.tentacles[tIdx].ctrl1 = { x: 45, y: -180 + tIdx * 48 };
            pose.tentacles[tIdx].ctrl2 = { x: reachX * 0.55, y: yOff - GROUND_Y + 45 };
            pose.tentacles[tIdx].tip = { x: reachX, y: yOff - GROUND_Y + 80 };
            pose.tentacles[tIdx].frontLayer = true;
            return pose;
          };
          if (p > 0.35 && !hitFired) {
            hitFired = true;
            cfg.onHit(h, pick.id);
            const sx = pick.x + (Math.random() - 0.5) * 44;
            const sy = yOff + (Math.random() - 0.5) * 28;
            this.vfx.spawnSlash(anchorX + 60, GROUND_Y - 120, sx + 55, sy, 12, colors[tIdx], 'arc', 0.18, (Math.random() - 0.5) * 90);
            this.vfx.spawnCrossSpark(sx, sy, colors[(tIdx + 1) % 4], 88);
            this.vfx.spawnBloodSpray(sx, sy, 1, 6, 220);
            this.triggerShake(7);
            if (eSt) {
              eSt.hitFlash = 0.12;
              eSt.offsetX = 16;
            }
          }
          if (eSt && p > 0.7) eSt.offsetX = 0;
        });
      }
      this.vfx.spawnComicStamp(920, 210, 'SLASH! ×' + cfg.hits, '#fde047', '#be123c', 1.15);
      this.resetCamera();
    } else if (cfg.cardId === 'kaneki_07') {
      // 7. 永世糾纏・壁咚: Braid all 4 tentacles into giant crimson drill-ram -> slam to x=1235 -> WALL CRATER!
      const slamStandX = Math.max(KILLER_IDLE_X, Math.min(720, cfg.targetX - 165));
      this.triggerCamera(960, 345, 1.28);
      await this.runPhase(210, (p) => {
        const curX = lerp(cfg.killerStartX, slamStandX, easeOutCubic(p));
        this.activePoseOverride = () => {
          const pose = basePose(curX);
          pose.pelvisY = -68;
          pose.torsoAngle = 0.52;
          pose.footLX = -58;
          pose.footRX = 52;
          pose.braidDrill = {
            active: true,
            targetX: lerp(curX + 60, cfg.targetX + 35, p),
            targetY: GROUND_Y - 108,
            progress: p
          };
          return pose;
        };
      });

      const startEX = cfg.targetX;
      const wallX = 1235;
      let wallHit = false;
      await this.runPhase(460, (p) => {
        let curEX = startEX;
        if (p < 0.42) {
          curEX = lerp(startEX, wallX - 24, easeInCubic(p / 0.42));
        } else if (p < 0.62) {
          curEX = wallX - 24; // pinned flattened against wall!
        } else {
          curEX = lerp(wallX - 24, startEX + 38, easeOutCubic((p - 0.62) / 0.38));
        }
        if (enemyState) {
          enemyState.offsetX = curEX - startEX;
          enemyState.scaleX = p >= 0.42 && p < 0.6 ? 0.58 : 1.0;
          enemyState.scaleY = p >= 0.42 && p < 0.6 ? 1.24 : 1.0;
          enemyState.animState = p >= 0.42 && p < 0.62 ? 'wall_slam' : 'knockback';
        }
        this.activePoseOverride = () => {
          const pose = basePose(slamStandX);
          pose.pelvisY = -68;
          pose.torsoAngle = 0.6;
          pose.braidDrill = {
            active: p < 0.72,
            targetX: curEX,
            targetY: GROUND_Y - 108,
            progress: 1
          };
          return pose;
        };
        if (p >= 0.42 && !wallHit) {
          wallHit = true;
          this.craters.push({ x: wallX + 6, y: GROUND_Y - 112, life: 0, maxLife: 2.2, size: 118 });
          this.triggerInvert(0.075);
          this.triggerChroma(9);
          this.triggerShake(22);
          this.triggerHitstop(0.11);
          this.vfx.spawnSparks(wallX, GROUND_Y - 112, 22, '#fde047');
          this.vfx.spawnBloodSpray(wallX - 18, GROUND_Y - 112, -1, 18, 300);
          this.vfx.spawnComicStamp(wallX - 140, GROUND_Y - 220, 'WALL BOUNCE!', '#fde047', '#9a3412', 1.22);
          this.vfx.spawnComicStamp(wallX - 80, GROUND_Y - 160, 'CRASH!', '#ff5a1f', '#050408', 1.15);
          cfg.onHit(0, cfg.targetEnemyId ?? undefined);
          if (enemyState) enemyState.hitFlash = 0.18;
        }
      });

      if (enemyState) {
        enemyState.offsetX = 0;
        enemyState.scaleX = 1;
        enemyState.scaleY = 1;
        enemyState.animState = enemyState.hpRatio > 0 ? 'idle' : 'dead';
      }
      this.resetCamera();
    } else if (cfg.cardId === 'kaneki_08') {
      // 8. 1000 減 7: Tight zoom 1.45x on Kaneki -> cock head 28° sideways -> right hand finger_crack -> SNAP!
      this.triggerCamera(cfg.killerStartX + 18, GROUND_Y - 118, 1.45);
      let snapped = false;
      await this.runPhase(740, (p) => {
        const tilt = p < 0.35 ? easeOutCubic(p / 0.35) : 1;
        const snapKick = p > 0.56 && p < 0.72 ? Math.sin(((p - 0.56) / 0.16) * Math.PI) : 0;
        this.activePoseOverride = () => {
          const pose = basePose(cfg.killerStartX);
          pose.headAngle = lerp(-0.14, 0.49, tilt) - snapKick * 0.14; // ~28° eerie sideways cock!
          pose.torsoAngle = 0.14;
          pose.armRAngle = lerp(1.05, 0.62, tilt);
          pose.elbowRAngle = lerp(-1.18, -2.38, tilt);
          pose.handR = 'finger_crack';
          pose.mouthOpen = p > 0.5 ? 0.52 : 0.12;
          pose.eyeFlare = p > 0.52 ? 1.65 : 1.1;
          pose.smokeIntensity = p > 0.56 ? 2.0 : 0.8;
          return pose;
        };
        if (p >= 0.56 && !snapped) {
          snapped = true;
          this.triggerInvert(0.095);
          this.triggerChroma(10);
          this.triggerShake(15);
          this.triggerHitstop(0.09);
          this.vfx.spawnCrossSpark(cfg.killerStartX + 42, GROUND_Y - 134, '#fde047', 124);
          this.vfx.spawnGhoulSmoke(cfg.killerStartX, GROUND_Y - 108, 28, 65, 92);
          this.vfx.spawnComicStamp(cfg.killerStartX + 48, GROUND_Y - 210, 'SNAP!', '#fde047', '#be123c', 1.32);
          cfg.onHit(0);
        }
      });
      this.resetCamera();
    } else if (cfg.cardId === 'kaneki_09') {
      // 9. 啪手指・百足暴走 (Ult): Crimson halftone speedlines -> 6 diagonal afterimage dash-slashes -> tentacle geysers!
      this.overlay.hyperBackdrop = 0.92;
      this.overlay.hyperColor = '#be123c';
      this.triggerCamera(760, 345, 1.16);
      const zigCoords = [
        { x: 520, y: GROUND_Y - 180, fx: 1, tx: 1080, ty: GROUND_Y - 30 },
        { x: 1120, y: GROUND_Y - 40, fx: -1, tx: 640, ty: GROUND_Y - 200 },
        { x: 640, y: GROUND_Y - 210, fx: 1, tx: 1160, ty: GROUND_Y - 90 },
        { x: 1140, y: GROUND_Y - 170, fx: -1, tx: 580, ty: GROUND_Y - 20 },
        { x: 560, y: GROUND_Y - 30, fx: 1, tx: 1180, ty: GROUND_Y - 190 },
        { x: 935, y: GROUND_Y, fx: 1, tx: 935, ty: GROUND_Y - 230 }
      ];
      for (let i = 0; i < 6; i += 1) {
        const z = zigCoords[i];
        await this.runPhase(105, (p) => {
          const cx = lerp(z.x, z.tx, p);
          const cy = lerp(z.y, z.ty, p) + 120;
          const pose = basePose(cx, Math.min(GROUND_Y, cy));
          pose.facing = z.fx as 1 | -1;
          pose.torsoAngle = 0.72;
          this.pushAfterimage(pose, i % 2 === 0 ? 'rgba(255, 59, 92, 0.75)' : 'rgba(253, 224, 71, 0.6)', 0.34);
          this.activePoseOverride = () => pose;
        });
        this.vfx.spawnSlash(z.x, z.y, z.tx, z.ty, 22, i % 2 === 0 ? '#ff3b5c' : '#fde047', 'slash', 0.28);
        this.vfx.spawnCrossSpark((z.x + z.tx) * 0.5, (z.y + z.ty) * 0.5, '#fde047', 110);
        this.triggerShake(11);
        this.triggerChroma(6);
        cfg.onHit(i);
      }

      // Tentacle geyser erupt finale!
      await this.runPhase(320, (p) => {
        this.activePoseOverride = () => {
          const pose = basePose(cfg.killerEndX);
          pose.torsoAngle = -0.22;
          pose.mouthOpen = 1;
          for (let t = 0; t < 4; t += 1) {
            pose.tentacles[t].ctrl1 = { x: -40 + t * 48, y: -120 };
            pose.tentacles[t].ctrl2 = { x: -80 + t * 145, y: -260 };
            pose.tentacles[t].tip = { x: -120 + t * 180, y: -330 * easeOutCubic(p) };
            pose.tentacles[t].frontLayer = true;
          }
          return pose;
        };
      });
      this.vfx.spawnComicStamp(920, 200, 'CRACK! 6 HITS!', '#fde047', '#be123c', 1.32);
      this.triggerInvert(0.08);
      this.overlay.hyperBackdrop = 0;
      this.resetCamera();
    } else if (cfg.cardId === 'kaneki_10') {
      // 10. 獨眼恐懼・生吞處決 (Mori): Crimson speedlines -> zoom 1.36x -> impale & hoist aloft -> jaws X-rend finisher!
      this.overlay.hyperBackdrop = 0.96;
      this.overlay.hyperColor = '#7f1d1d';
      const standX = Math.max(KILLER_IDLE_X, Math.min(920, cfg.targetX - 150));
      this.triggerCamera(lerp(standX, cfg.targetX, 0.55), GROUND_Y - 140, 1.36);

      // Phase A: Impale & hoist victim aloft!
      await this.runPhase(340, (p) => {
        const e = easeOutCubic(p);
        if (enemyState) {
          enemyState.offsetY = -98 * e;
          enemyState.rotation = 0.24 * e;
          enemyState.animState = 'impaled_hoist';
        }
        this.activePoseOverride = () => {
          const pose = basePose(standX);
          pose.torsoAngle = 0.2;
          for (let i = 0; i < 4; i += 1) {
            pose.tentacles[i].ctrl1 = { x: -24, y: -120 + i * 22 };
            pose.tentacles[i].ctrl2 = { x: 96, y: -140 - i * 18 };
            pose.tentacles[i].tip = { x: cfg.targetX - standX + 28, y: -162 + (i - 1.5) * 18 - e * 64 };
            pose.tentacles[i].frontLayer = true;
          }
          return pose;
        };
      });

      // Phase B: Giant Crimson Jaws X-Rend DEVOUR!
      let moriFired = false;
      await this.runPhase(540, (p) => {
        const biteClose = p < 0.36 ? 1 - p / 0.36 : 0.08;
        this.activePoseOverride = () => {
          const pose = basePose(lerp(standX, cfg.targetX - 90, clamp(p * 2.2, 0, 1)));
          pose.mouthOpen = 1.0;
          pose.eyeFlare = 1.7;
          pose.jawsFx = {
            active: p < 0.72,
            x: cfg.targetX,
            y: GROUND_Y - 185,
            open: biteClose,
            scale: 1.25
          };
          return pose;
        };
        if (p >= 0.35 && !moriFired) {
          moriFired = true;
          this.triggerInvert(0.11);
          this.triggerChroma(12);
          this.triggerShake(26);
          this.triggerHitstop(0.14);
          this.vfx.spawnSlash(cfg.targetX - 140, GROUND_Y - 290, cfg.targetX + 140, GROUND_Y - 70, 28, '#fde047', 'slash', 0.38);
          this.vfx.spawnSlash(cfg.targetX + 140, GROUND_Y - 290, cfg.targetX - 140, GROUND_Y - 70, 28, '#ff3b5c', 'slash', 0.38);
          this.vfx.spawnBloodSpray(cfg.targetX, GROUND_Y - 185, 1, 28, 360);
          this.vfx.spawnBloodSpray(cfg.targetX, GROUND_Y - 185, -1, 24, 340);
          this.vfx.spawnEssenceOrbs(cfg.targetX, GROUND_Y - 185, standX, GROUND_Y - 120, 16);
          this.vfx.spawnGhoulSmoke(cfg.targetX, GROUND_Y - 185, 22, 65, 84);
          this.vfx.spawnComicStamp(cfg.targetX, GROUND_Y - 270, 'DEVOUR! MORI!', '#fde047', '#7f1d1d', 1.38);
          cfg.onHit(0, cfg.targetEnemyId ?? undefined);
          if (enemyState) enemyState.hitFlash = 0.25;
        }
        if (enemyState && p > 0.55) {
          const drop = (p - 0.55) / 0.45;
          enemyState.offsetY = lerp(-98, 0, easeInCubic(drop));
          enemyState.rotation = lerp(0.24, 0, drop);
        }
      });

      if (enemyState) {
        enemyState.offsetY = 0;
        enemyState.rotation = 0;
        enemyState.animState = enemyState.hpRatio > 0 ? 'idle' : 'dead';
      }
      this.overlay.hyperBackdrop = 0;
      this.resetCamera();
    } else {
      // Fallback clear animation (STATUS card clear etc.)
      await waitFramesMs(180);
      cfg.onHit(0);
    }

    this.activePoseOverride = null;
  }

  /** End-turn 1000-7 SNAP! pose & back-dash with fading crimson afterimages to x=220 */
  async playEndTurnSnap(fromX: number, enraged: boolean, kakuja: boolean): Promise<void> {
    let snapped = false;
    await this.runPhase(320, (p) => {
      this.activePoseOverride = () => {
        const pose = createIdleKanekiPose(fromX, GROUND_Y, this.elapsed, enraged, kakuja);
        pose.headAngle = 0.36;
        pose.armRAngle = 0.65;
        pose.elbowRAngle = -2.3;
        pose.handR = 'finger_crack';
        return pose;
      };
      if (p > 0.45 && !snapped) {
        snapped = true;
        this.vfx.spawnCrossSpark(fromX + 38, GROUND_Y - 135, '#fde047', 104);
        this.vfx.spawnComicStamp(fromX + 30, GROUND_Y - 205, 'SNAP!', '#fde047', '#be123c', 1.0);
        this.triggerChroma(4);
      }
    });

    // Back-dash with crimson afterimages to KILLER_IDLE_X
    await this.runPhase(260, (p) => {
      const cx = lerp(fromX, KILLER_IDLE_X, easeOutCubic(p));
      const pose = createIdleKanekiPose(cx, GROUND_Y, this.elapsed, enraged, kakuja);
      pose.torsoAngle = -0.25;
      if (Math.random() < 0.55) this.pushAfterimage(pose, 'rgba(225, 29, 72, 0.55)', 0.25);
      this.activePoseOverride = () => pose;
    });
    this.activePoseOverride = null;
  }

  /** Animated Enemy Turn Attack sequences! */
  async playEnemyAttack(enemyId: string, kind: 'ATTACK_REPAIR' | 'FLASHLIGHT_BLIND' | 'GENERATOR_BUFF'): Promise<void> {
    const st = this.enemyStates.get(enemyId);
    if (!st) return;

    if (kind === 'ATTACK_REPAIR') {
      await this.runPhase(180, (p) => {
        st.animState = 'attack_windup';
        st.offsetX = -32 * p;
      });
      await this.runPhase(190, (p) => {
        st.animState = 'attack_swing';
        st.offsetX = lerp(-32, -240, Math.sin(p * Math.PI));
        if (p > 0.42 && p < 0.48) {
          this.triggerShake(10);
          this.vfx.spawnSlash(KILLER_IDLE_X - 40, GROUND_Y - 150, KILLER_IDLE_X + 60, GROUND_Y - 40, 14, '#fb923c', 'arc', 0.22);
        }
      });
      st.offsetX = 0;
      st.animState = 'idle';
    } else if (kind === 'FLASHLIGHT_BLIND') {
      await this.runPhase(380, (p) => {
        st.beamIntensity = Math.sin(p * Math.PI) * 1.4;
        if (p > 0.45 && p < 0.52) {
          this.triggerTint('#fef08a', 0.46);
          this.vfx.spawnComicStamp(st.x - 140, GROUND_Y - 190, 'BLIND!', '#fef08a', '#9a3412', 1.0);
        }
      });
      st.beamIntensity = 0;
    } else {
      await this.runPhase(340, (p) => {
        st.animState = 'attack_swing';
        if (p > 0.4 && p < 0.48) {
          this.vfx.spawnSparks(st.x - 26, GROUND_Y - 110, 16, '#fde047');
          this.vfx.spawnComicStamp(st.x, GROUND_Y - 210, 'OVERCHARGE!', '#fb923c', '#050408', 0.92);
        }
      });
      st.animState = 'idle';
    }
  }
}
