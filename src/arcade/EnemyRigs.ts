import { clamp } from './math';
import type { BarrierRenderState, EnemyRenderState } from './types';

const INK = '#050408';
const ENEMY_SLICES = 16;

interface LoadedEnemySprite {
  img: HTMLImageElement;
  drawW: number;
  drawH: number;
  footAnchor: number;
}

export class EnemyRigs {
  private static sprites = new Map<string, LoadedEnemySprite>();

  /** Probe optional high-res enemy idle PNGs; falls back cleanly to rich comic Canvas rigs */
  static preloadEnemySprites(): void {
    const specs: Array<{ id: string; url: string; drawW: number; drawH: number; footAnchor: number }> = [
      { id: 'hook_zealot', url: './assets/enemies/hook_zealot/idle.png', drawW: 190, drawH: 235, footAnchor: 0.92 },
      { id: 'blight_flashlight', url: './assets/enemies/blight_flashlight/idle.png', drawW: 175, drawH: 225, footAnchor: 0.92 },
      { id: 'entity_machinist', url: './assets/enemies/entity_machinist/idle.png', drawW: 185, drawH: 220, footAnchor: 0.92 }
    ];
    for (const sp of specs) {
      const img = new Image();
      img.decoding = 'async';
      img.onload = (): void => {
        if (img.naturalWidth > 0) {
          EnemyRigs.sprites.set(sp.id, {
            img,
            drawW: sp.drawW,
            drawH: sp.drawH,
            footAnchor: sp.footAnchor
          });
        }
      };
      img.src = sp.url;
    }
  }

  /**
   * 16-slice Horizontal Strip-Mesh Deformer for optional external enemy PNGs.
   * Keeps bottom boot slices pinned to floor during idle breathing & compresses on flinch/wall-slam!
   */
  private static drawEnemySpriteMesh(
    ctx: CanvasRenderingContext2D,
    sp: LoadedEnemySprite,
    st: EnemyRenderState,
    breath: number
  ): void {
    const srcW = sp.img.naturalWidth || 200;
    const srcH = sp.img.naturalHeight || 260;
    const destTopY = -sp.drawH * sp.footAnchor;

    if (st.offsetY < -10 || Math.abs(st.rotation) > 0.08) {
      ctx.drawImage(sp.img, -sp.drawW * 0.5, destTopY, sp.drawW, sp.drawH);
      return;
    }

    const crouchDrop = st.animState === 'flinch' ? 14 : breath * 5;
    const shearX = st.animState === 'flinch' ? 18 : st.animState === 'attack_windup' ? 12 : st.animState === 'attack_swing' ? -22 : 0;
    const sliceSrcH = srcH / ENEMY_SLICES;
    const sliceDstH = sp.drawH / ENEMY_SLICES;

    for (let i = 0; i < ENEMY_SLICES; i += 1) {
      const vMid = (i + 0.5) / ENEMY_SLICES;
      let dx = 0;
      let dy = 0;
      if (vMid < 0.86) {
        const hNorm = (0.86 - vMid) / 0.86;
        dy = crouchDrop * Math.pow(hNorm, 1.15);
        dx = shearX * Math.pow(hNorm, 1.3);
      }
      ctx.drawImage(
        sp.img,
        0,
        i * sliceSrcH,
        srcW,
        sliceSrcH + (i < ENEMY_SLICES - 1 ? 0.8 : 0),
        -sp.drawW * 0.5 + dx,
        destTopY + i * sliceDstH + dy,
        sp.drawW,
        sliceDstH + (i < ENEMY_SLICES - 1 ? 1.1 : 0)
      );
    }

    if (st.hitFlash > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = 'rgba(255,255,255,0.82)';
      ctx.fillRect(-sp.drawW * 0.6, destTopY - 20, sp.drawW * 1.2, sp.drawH + 40);
      ctx.restore();
    }
  }

  /** EntitySpiderBarrierRig — 惡靈蛛爪封鎖檻 */
  static renderBarrier(
    ctx: CanvasRenderingContext2D,
    st: BarrierRenderState,
    qTime: number,
    blueprint: boolean
  ): void {
    ctx.save();
    ctx.translate(st.x, st.y);

    const fissureGrad = ctx.createRadialGradient(0, -2, 8, 0, -2, 76);
    fissureGrad.addColorStop(0, st.broken ? 'rgba(255, 90, 31, 0.35)' : 'rgba(253, 224, 71, 0.92)');
    fissureGrad.addColorStop(0.45, st.broken ? 'rgba(124, 45, 18, 0.25)' : 'rgba(255, 90, 31, 0.65)');
    fissureGrad.addColorStop(1, 'rgba(7, 6, 10, 0)');
    ctx.fillStyle = fissureGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, 78, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-64, 0);
    ctx.lineTo(-32, -7);
    ctx.lineTo(0, 4);
    ctx.lineTo(28, -6);
    ctx.lineTo(66, 1);
    ctx.stroke();
    ctx.strokeStyle = st.broken ? '#7c2d12' : '#ff5a1f';
    ctx.lineWidth = 2;
    ctx.stroke();

    if (st.broken) {
      for (let i = -2; i <= 2; i += 1) {
        const bx = i * 24;
        ctx.fillStyle = '#1b151e';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(bx - 10, 2);
        ctx.lineTo(bx - 4, -20 - (i % 2 === 0 ? 12 : 4));
        ctx.lineTo(bx + 6, -12);
        ctx.lineTo(bx + 10, 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    const shake = st.rattle > 0 ? Math.sin(qTime * 68) * st.rattle * 9 : 0;
    ctx.translate(shake, 0);

    const claws = [
      { bx: -46, bendX: -66, tipX: -32, h: 174, w: 16, phase: 0.0, front: false },
      { bx: 46, bendX: 68, tipX: 30, h: 168, w: 16, phase: 1.3, front: false },
      { bx: -22, bendX: -36, tipX: -6, h: 204, w: 18, phase: 2.1, front: true },
      { bx: 24, bendX: 38, tipX: 8, h: 196, w: 17, phase: 3.4, front: true },
      { bx: 0, bendX: -12, tipX: 16, h: 218, w: 19, phase: 4.7, front: true }
    ];

    for (const c of claws) {
      const sway = Math.sin(qTime * 3.1 + c.phase) * 9;
      const midY = -c.h * 0.56;
      const midX = c.bendX + sway;
      const tipX = c.tipX + sway * 1.4;
      const tipY = -c.h + Math.cos(qTime * 2.7 + c.phase) * 6;

      if (blueprint) {
        ctx.strokeStyle = '#ff5a1f';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(c.bx, 0);
        ctx.lineTo(midX, midY);
        ctx.lineTo(tipX, tipY);
        ctx.stroke();
        continue;
      }

      ctx.fillStyle = st.hitFlash > 0 ? '#fff5f5' : c.front ? '#1e1622' : '#130e17';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.2;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(c.bx - c.w * 0.72, 2);
      ctx.lineTo(midX - c.w * 0.52, midY);
      ctx.lineTo(tipX, tipY);
      ctx.lineTo(midX + c.w * 0.45, midY + 4);
      ctx.lineTo(c.bx + c.w * 0.72, 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      if (st.hitFlash <= 0) {
        ctx.strokeStyle = '#ff5a1f';
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(c.bx, -14);
        ctx.lineTo(midX + (c.bx > 0 ? -2 : 2), midY);
        ctx.lineTo(tipX, tipY + 18);
        ctx.stroke();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(midX - 3, midY + 12);
        ctx.lineTo(midX + 3, midY + 2);
        ctx.moveTo(midX - 4, midY - 14);
        ctx.lineTo(midX + 4, midY - 22);
        ctx.stroke();
      }
    }

    const drawChain = (yStart: number, sag: number, dir: 1 | -1): void => {
      for (let i = 0; i <= 7; i += 1) {
        const u = i / 7;
        const lx = (-54 + u * 108) * dir;
        const ly = yStart + Math.sin(u * Math.PI) * (sag + st.rattle * 6 * Math.sin(qTime * 45 + i));
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate((u - 0.5) * 0.65 * dir + (i % 2 === 0 ? 0.35 : -0.35));
        ctx.fillStyle = st.hitFlash > 0 ? '#fff' : i % 2 === 0 ? '#57534e' : '#44403c';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.ellipse(0, 0, 10, 5.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#0b090e';
        ctx.beginPath();
        ctx.ellipse(0, 0, 4.2, 2.1, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    };
    drawChain(-62, 16, 1);
    drawChain(-128, -14, -1);

    if (!blueprint) {
      const eyeY = -98 + Math.sin(qTime * 4) * 3;
      ctx.fillStyle = '#180908';
      ctx.strokeStyle = '#ff5a1f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, eyeY - 22);
      ctx.lineTo(18, eyeY);
      ctx.lineTo(0, eyeY + 22);
      ctx.lineTo(-18, eyeY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.arc(0, eyeY, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#050408';
      ctx.beginPath();
      ctx.ellipse(0, eyeY, 2.6, 6.8, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /** HookZealotRig — MELEE 斷鉤狂信盾衛 (high-detail comic cultist executioner!) */
  static renderHookZealot(
    ctx: CanvasRenderingContext2D,
    st: EnemyRenderState,
    qTime: number,
    blueprint: boolean
  ): void {
    const breath = Math.sin(qTime * 3.0 + 0.8);
    ctx.save();
    ctx.globalAlpha = clamp(st.alpha, 0, 1);
    ctx.translate(st.x + st.offsetX, st.y + st.offsetY);
    if (st.rotation !== 0) {
      ctx.translate(0, -100);
      ctx.rotate(st.rotation);
      ctx.translate(0, 100);
    }
    ctx.scale(st.scaleX, st.scaleY);

    if (st.offsetY > -15) {
      ctx.fillStyle = 'rgba(0,0,0,0.64)';
      ctx.beginPath();
      ctx.ellipse(0, 2, 62, 12, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (blueprint) {
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 3;
      ctx.strokeRect(-48, -212, 96, 212);
      ctx.restore();
      return;
    }

    const loaded = EnemyRigs.sprites.get(st.id);
    if (loaded) {
      EnemyRigs.drawEnemySpriteMesh(ctx, loaded, st, breath);
      if (st.marked) this.drawKaguneMark(ctx, 0, -138, qTime);
      ctx.restore();
      return;
    }

    const flash = st.hitFlash > 0;
    const isAttack = st.animState === 'attack_swing';
    const isWindup = st.animState === 'attack_windup';
    const isGrabbed = st.animState === 'grabbed_lifted';
    const bob = isGrabbed ? Math.sin(qTime * 28) * 3 : breath * 4;
    const legSpread = isGrabbed ? 8 : 0;

    // 1. Heavy bent armored legs + strapped leather combat boots
    const drawBootLeg = (hipX: number, kneeX: number, footX: number, dark: boolean): void => {
      ctx.fillStyle = flash ? '#fff' : dark ? '#161116' : '#24191e';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.8;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(hipX - 14, -76 + bob);
      ctx.lineTo(kneeX - 15, -36 + bob * 0.4);
      ctx.lineTo(footX - 14, -12);
      ctx.lineTo(footX + 12, -12);
      ctx.lineTo(kneeX + 14, -38 + bob * 0.4);
      ctx.lineTo(hipX + 14, -76 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Heavy iron-capped boot
      ctx.fillStyle = flash ? '#fff' : '#140f12';
      ctx.beginPath();
      ctx.moveTo(footX - 15, -14);
      ctx.lineTo(footX + 14, -14);
      ctx.lineTo(footX + 20, -2);
      ctx.lineTo(footX - 24, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (!flash) {
        ctx.strokeStyle = '#78716c';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(footX - 12, -8);
        ctx.lineTo(footX + 10, -8);
        ctx.stroke();
      }
    };
    drawBootLeg(18, 28 + legSpread, 34 + legSpread, true);
    drawBootLeg(-16, -28 - legSpread, -32 - legSpread, false);

    // 2. Tattered multi-panel executioner coat tails & apron
    ctx.fillStyle = flash ? '#fff' : '#2f191d';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-42, -158 + bob);
    ctx.lineTo(-4, -172 + bob);
    ctx.lineTo(44, -154 + bob);
    ctx.lineTo(52, -52 + bob);
    ctx.lineTo(36, -68 + bob);
    ctx.lineTo(18, -42 + bob);
    ctx.lineTo(4, -64 + bob);
    ctx.lineTo(-16, -40 + bob);
    ctx.lineTo(-34, -66 + bob);
    ctx.lineTo(-48, -48 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (!flash) {
      // Stained leather butcher's apron & rim highlight
      ctx.fillStyle = '#47251f';
      ctx.beginPath();
      ctx.moveTo(-22, -142 + bob);
      ctx.lineTo(24, -142 + bob);
      ctx.lineTo(28, -56 + bob);
      ctx.lineTo(-24, -60 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Comic cross-hatching folds on apron
      ctx.strokeStyle = '#1b0d0a';
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 4; i += 1) {
        const y = -112 + i * 14 + bob;
        ctx.beginPath();
        ctx.moveTo(-16, y);
        ctx.lineTo(18, y + 6);
        ctx.stroke();
      }

      // Warm molten orange rim lighting on left (facing Kaneki!)
      ctx.strokeStyle = 'rgba(255, 118, 48, 0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-40, -154 + bob);
      ctx.lineTo(-46, -54 + bob);
      ctx.stroke();
    }

    // 3. Riveted leather shoulder mantle + iron studs + cross harness
    ctx.fillStyle = flash ? '#fff' : '#3a221d';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-54, -146 + bob);
    ctx.quadraticCurveTo(-34, -172 + bob, 0, -170 + bob);
    ctx.quadraticCurveTo(36, -170 + bob, 56, -144 + bob);
    ctx.lineTo(44, -118 + bob);
    ctx.lineTo(0, -128 + bob);
    ctx.lineTo(-44, -118 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (!flash) {
      ctx.fillStyle = '#94a3b8';
      for (const sx of [-40, -24, 24, 42]) {
        ctx.beginPath();
        ctx.arc(sx, -142 + bob, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.strokeStyle = '#9a3412';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-26, -158 + bob);
      ctx.lineTo(22, -92 + bob);
      ctx.moveTo(26, -158 + bob);
      ctx.lineTo(-20, -92 + bob);
      ctx.stroke();
    }

    // 4. Sculpted hunched executioner cowl/pointed hood with frayed folds
    ctx.fillStyle = flash ? '#fff' : '#1d1419';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-30, -154 + bob);
    ctx.quadraticCurveTo(-34, -190 + bob, -14, -214 + bob);
    ctx.lineTo(14, -228 + bob);
    ctx.quadraticCurveTo(32, -206 + bob, 36, -182 + bob);
    ctx.lineTo(28, -154 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (!flash) {
      // Shadowed face recess & twin blazing orange eyes + iron mouth grate
      ctx.fillStyle = '#050408';
      ctx.beginPath();
      ctx.moveTo(-22, -186 + bob);
      ctx.lineTo(12, -188 + bob);
      ctx.lineTo(16, -162 + bob);
      ctx.lineTo(-20, -162 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = st.stunned ? '#fef08a' : '#ff5a1f';
      ctx.beginPath();
      ctx.ellipse(-10, -178 + bob, 5, 2.4, 0.16, 0, Math.PI * 2);
      ctx.ellipse(4, -178 + bob, 5, 2.4, -0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 2;
      for (let gx = -12; gx <= 6; gx += 6) {
        ctx.beginPath();
        ctx.moveTo(gx, -170 + bob);
        ctx.lineTo(gx, -162 + bob);
        ctx.stroke();
      }
    }

    // 5. Giant rusted DBD sacrificial meat-hook held in detailed gloved right fist
    ctx.save();
    ctx.translate(40, -134 + bob);
    ctx.rotate(isAttack ? -1.45 : isWindup ? 0.55 : isGrabbed ? 0.35 : -0.14 + breath * 0.08);
    // Shaft
    ctx.strokeStyle = INK;
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4, 18);
    ctx.lineTo(28, -96);
    ctx.stroke();
    ctx.strokeStyle = flash ? '#fff' : '#57534e';
    ctx.lineWidth = 7;
    ctx.stroke();
    // Curved serrated meat-hook blade + blood edge
    ctx.strokeStyle = INK;
    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.moveTo(28, -96);
    ctx.bezierCurveTo(44, -158, -32, -164, -26, -104);
    ctx.stroke();
    ctx.strokeStyle = flash ? '#fff' : '#c2410c';
    ctx.lineWidth = 8.5;
    ctx.stroke();
    ctx.strokeStyle = '#fed7aa';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    // Wrapped leather glove gripping shaft
    ctx.fillStyle = flash ? '#fff' : '#3a221d';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-10, -8, 18, 22, 5);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 6. Battle-scarred nailed wooden DBD pallet-shield
    ctx.save();
    ctx.translate(isAttack ? -38 : -48, -118 + bob);
    ctx.rotate(isGrabbed ? -0.35 : st.shieldActive ? -0.04 : -0.16 + breath * 0.03);
    ctx.fillStyle = flash ? '#fff' : '#5c341d';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(-26, -58);
    ctx.lineTo(20, -64);
    ctx.lineTo(26, 56);
    ctx.lineTo(-22, 64);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (!flash) {
      ctx.strokeStyle = '#29150a';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(-10, -60);
      ctx.lineTo(-8, 62);
      ctx.moveTo(6, -62);
      ctx.lineTo(8, 59);
      ctx.stroke();
      // Iron cross braces + rivets
      ctx.fillStyle = '#52525b';
      for (const py of [-38, 0, 38]) {
        ctx.fillRect(-22, py - 5, 44, 10);
        ctx.strokeRect(-22, py - 5, 44, 10);
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.arc(-14, py, 2.2, 0, Math.PI * 2);
        ctx.arc(14, py, 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#52525b';
      }
      if (st.shieldActive) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 3.5;
        ctx.strokeRect(-28, -66, 56, 132);
      }
    }
    ctx.restore();

    if (st.marked && !flash) this.drawKaguneMark(ctx, 0, -142 + bob, qTime);
    ctx.restore();
  }

  /** FlashlightPuppetRig — MID 黑霧強光傀儡 (sculpted eerie marionette survivor, NO stickman!) */
  static renderFlashlightPuppet(
    ctx: CanvasRenderingContext2D,
    st: EnemyRenderState,
    qTime: number,
    blueprint: boolean
  ): void {
    const twitch = Math.sin(qTime * 6.5) * 3.5 + (Math.sin(qTime * 19) > 0.85 ? 5 : 0);
    const px = st.x + st.offsetX;
    const py = st.y + st.offsetY;

    // Glowing crimson Entity puppeteer strings descending from top!
    if (st.alpha > 0.25 && !blueprint) {
      ctx.save();
      ctx.globalAlpha = clamp(st.alpha * 0.85, 0, 1);
      const anchors = [
        { tx: px - 28, ty: py - 122 + twitch },
        { tx: px - 2, ty: py - 196 + twitch * 0.4 },
        { tx: px + 26, ty: py - 128 - twitch }
      ];
      for (let i = 0; i < anchors.length; i += 1) {
        const a = anchors[i];
        ctx.strokeStyle = 'rgba(255, 59, 92, 0.78)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(st.x + (i - 1) * 34, -180);
        ctx.quadraticCurveTo(
          (st.x + a.tx) * 0.5 + Math.sin(qTime * 5 + i) * 14,
          (a.ty - 180) * 0.5,
          a.tx,
          a.ty
        );
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.globalAlpha = clamp(st.alpha, 0, 1);
    ctx.translate(px, py);
    if (st.rotation !== 0) {
      ctx.translate(0, -100);
      ctx.rotate(st.rotation);
      ctx.translate(0, 100);
    }
    ctx.scale(st.scaleX, st.scaleY);

    if (st.offsetY > -15) {
      ctx.fillStyle = 'rgba(0,0,0,0.52)';
      ctx.beginPath();
      ctx.ellipse(0, 2, 48, 9, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (blueprint) {
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 3;
      ctx.strokeRect(-40, -202, 80, 202);
      ctx.restore();
      return;
    }

    const loaded = EnemyRigs.sprites.get(st.id);
    if (loaded) {
      EnemyRigs.drawEnemySpriteMesh(ctx, loaded, st, Math.sin(qTime * 4.2));
      if (st.marked) this.drawKaguneMark(ctx, 0, -128, qTime);
      ctx.restore();
      return;
    }

    const flash = st.hitFlash > 0;
    const bob = Math.sin(qTime * 4.2 + 2.1) * 5;

    // Dramatic volumetric corrupted amber-yellow flashlight cone!
    if (!st.stunned && !flash) {
      const beamAlpha = 0.24 + st.beamIntensity * 0.5 + Math.sin(qTime * 14) * 0.04;
      const beamLen = 300 + st.beamIntensity * 260;
      const spread = 60 + st.beamIntensity * 44;
      const grad = ctx.createLinearGradient(-52, -132 + bob, -52 - beamLen, -132 + bob);
      grad.addColorStop(0, `rgba(254, 240, 138, ${beamAlpha})`);
      grad.addColorStop(0.48, `rgba(255, 140, 31, ${beamAlpha * 0.42})`);
      grad.addColorStop(1, 'rgba(255, 90, 31, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-50, -132 + bob);
      ctx.lineTo(-50 - beamLen, -132 - spread + bob);
      ctx.lineTo(-50 - beamLen, -132 + spread + bob);
      ctx.closePath();
      ctx.fill();
    }

    // 1. Bent dangling marionette legs in dark denim jeans + ragged sneakers
    const drawPuppetLeg = (hx: number, kx: number, fx: number, back: boolean): void => {
      ctx.fillStyle = flash ? '#fff' : back ? '#1a1524' : '#261e36';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.6;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(hx - 8, -76 + bob);
      ctx.lineTo(kx - 9, -38 + bob * 0.4);
      ctx.lineTo(fx - 7, -8);
      ctx.lineTo(fx + 7, -8);
      ctx.lineTo(kx + 8, -38 + bob * 0.4);
      ctx.lineTo(hx + 9, -76 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = flash ? '#fff' : '#141118';
      ctx.beginPath();
      ctx.moveTo(fx - 10, -10);
      ctx.lineTo(fx + 8, -10);
      ctx.lineTo(fx + 10, 0);
      ctx.lineTo(fx - 18, 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    };
    drawPuppetLeg(12, 22 - twitch * 0.3, 14, true);
    drawPuppetLeg(-12, -24 + twitch * 0.4, -18, false);

    // 2. Layered torn hooded windbreaker/parka with angled shoulders & cloth folds
    ctx.fillStyle = flash ? '#fff' : '#2c1e38';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-34, -148 + bob);
    ctx.quadraticCurveTo(0, -162 + bob, 32, -146 + bob);
    ctx.lineTo(38, -82 + bob);
    ctx.lineTo(24, -72 + bob);
    ctx.lineTo(6, -80 + bob);
    ctx.lineTo(-10, -68 + bob);
    ctx.lineTo(-32, -78 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (!flash) {
      // Zipper line + hood collar drape + cel shadow
      ctx.fillStyle = '#402c4f';
      ctx.beginPath();
      ctx.moveTo(-28, -146 + bob);
      ctx.lineTo(-4, -152 + bob);
      ctx.lineTo(-8, -76 + bob);
      ctx.lineTo(-30, -82 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-6, -152 + bob);
      ctx.lineTo(-8, -78 + bob);
      ctx.stroke();
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-32, -146 + bob);
      ctx.lineTo(-30, -84 + bob);
      ctx.stroke();
    }

    // Dangling limp trailing right arm (cloth sleeve + pale clawed puppet fingers!)
    ctx.strokeStyle = INK;
    ctx.lineWidth = 12;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(26, -138 + bob);
    ctx.lineTo(36 + twitch * 0.4, -104 + bob);
    ctx.lineTo(30 - twitch * 0.3, -72 + bob);
    ctx.stroke();
    ctx.strokeStyle = flash ? '#fff' : '#261830';
    ctx.lineWidth = 7;
    ctx.stroke();

    // 3. Sculpted crooked head under tattered hood/beanie + messy hair + porcelain stitched mask
    ctx.save();
    ctx.translate(-2 + twitch * 0.25, -172 + bob);
    ctx.rotate(-0.2 + twitch * 0.03);
    // Pointed slumped parka hood + beanie rim
    ctx.fillStyle = flash ? '#fff' : '#1e1526';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(-22, 16);
    ctx.quadraticCurveTo(-28, -22, 2, -28);
    ctx.quadraticCurveTo(28, -24, 24, 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Gaunt shadowed face with cracked porcelain mask
    ctx.fillStyle = flash ? '#fff' : '#cbd5e1';
    ctx.beginPath();
    ctx.moveTo(-16, -8);
    ctx.lineTo(8, -10);
    ctx.lineTo(12, 10);
    ctx.lineTo(-4, 20);
    ctx.lineTo(-18, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (!flash) {
      // Messy dark hair bangs across forehead
      ctx.fillStyle = '#0f0c14';
      ctx.beginPath();
      ctx.moveTo(-18, -8);
      ctx.lineTo(-10, -18);
      ctx.lineTo(-4, -4);
      ctx.lineTo(4, -18);
      ctx.lineTo(14, -6);
      ctx.lineTo(12, -2);
      ctx.lineTo(-16, -2);
      ctx.closePath();
      ctx.fill();
      // Hollow glowing crimson eyes + stitched crack
      ctx.fillStyle = '#050408';
      ctx.beginPath();
      ctx.ellipse(-9, 2, 4.6, 3.2, 0.14, 0, Math.PI * 2);
      ctx.ellipse(4, 2, 4.2, 3.0, -0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = st.stunned ? '#fde047' : '#ff3b5c';
      ctx.beginPath();
      ctx.arc(-9, 2, 2.1, 0, Math.PI * 2);
      ctx.arc(4, 2, 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#4c0519';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-10, 12);
      ctx.lineTo(6, 10);
      ctx.moveTo(-4, 8);
      ctx.lineTo(-6, 16);
      ctx.stroke();
    }
    ctx.restore();

    // 4. Aiming arm + gloved fist gripping heavy tactical DBD flashlight!
    ctx.strokeStyle = INK;
    ctx.lineWidth = 12;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-22, -138 + bob);
    ctx.lineTo(-36, -124 + bob);
    ctx.lineTo(-50, -130 + bob);
    ctx.stroke();
    ctx.strokeStyle = flash ? '#fff' : '#3a2748';
    ctx.lineWidth = 7;
    ctx.stroke();

    ctx.fillStyle = flash ? '#fff' : '#475569';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-70, -139 + bob, 32, 14, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = st.stunned ? '#475569' : '#fef08a';
    ctx.beginPath();
    ctx.ellipse(-70, -132 + bob, 4.5, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Gloved fingers wrapped around barrel
    ctx.fillStyle = '#d6c3b6';
    ctx.beginPath();
    ctx.roundRect(-52, -137 + bob, 11, 13, 3);
    ctx.fill();
    ctx.stroke();

    if (st.marked && !flash) this.drawKaguneMark(ctx, 0, -128 + bob, qTime);
    ctx.restore();
  }

  /** GeneratorCultistRig — BACK 惡靈發電獻祭師 (hunched mechanic cultist + detailed 4-piston DBD generator!) */
  static renderGeneratorCultist(
    ctx: CanvasRenderingContext2D,
    st: EnemyRenderState,
    qTime: number,
    blueprint: boolean
  ): void {
    const breath = Math.sin(qTime * 4.5 + 1.2);
    ctx.save();
    ctx.globalAlpha = clamp(st.alpha, 0, 1);
    ctx.translate(st.x + st.offsetX, st.y + st.offsetY);
    if (st.rotation !== 0) {
      ctx.translate(0, -90);
      ctx.rotate(st.rotation);
      ctx.translate(0, 90);
    }
    ctx.scale(st.scaleX, st.scaleY);

    if (st.offsetY > -15) {
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.beginPath();
      ctx.ellipse(0, 2, 72, 12, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (blueprint) {
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 3;
      ctx.strokeRect(-62, -220, 124, 220);
      ctx.restore();
      return;
    }

    const loaded = EnemyRigs.sprites.get(st.id);
    if (loaded) {
      EnemyRigs.drawEnemySpriteMesh(ctx, loaded, st, breath);
      if (st.marked) this.drawKaguneMark(ctx, 18, -138, qTime);
      ctx.restore();
      return;
    }

    const flash = st.hitFlash > 0;
    const pistonSpeed = st.animState === 'attack_swing' ? 22 : 9.5;

    // 1. Detailed Animated 4-Piston DBD Generator (left-center)
    ctx.save();
    ctx.translate(-30, 0);

    // Swaying dual industrial floodlight pole
    const sway = Math.sin(qTime * 2.2) * 5;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(-2, -92);
    ctx.lineTo(-2 + sway * 0.5, -182);
    ctx.lineTo(-2 + sway, -226);
    ctx.stroke();
    ctx.strokeStyle = '#52525b';
    ctx.lineWidth = 4;
    ctx.stroke();

    for (let l = -1; l <= 1; l += 2) {
      const lx = -2 + sway + l * 19;
      const ly = -224 + (l === 1 ? -4 : 2);
      ctx.fillStyle = '#27272a';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.8;
      ctx.fillRect(lx - 9, ly - 8, 18, 14);
      ctx.strokeRect(lx - 9, ly - 8, 18, 14);
      ctx.fillStyle = st.stunned ? '#64748b' : '#fde047';
      ctx.beginPath();
      ctx.arc(lx, ly, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Main angled engine housing + hazard cage + glowing molten coils
    ctx.fillStyle = '#2a201d';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(-36, 0);
    ctx.lineTo(-34, -84);
    ctx.lineTo(28, -88);
    ctx.lineTo(36, -68);
    ctx.lineTo(34, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#18100d';
    ctx.fillRect(-28, -58, 54, 38);
    ctx.fillStyle = `rgba(255, 90, 31, ${0.46 + Math.sin(qTime * 11) * 0.25})`;
    ctx.fillRect(-24, -52, 46, 26);
    // Hazard cage bars across engine glow
    ctx.strokeStyle = '#57534e';
    ctx.lineWidth = 2.4;
    for (let bx = -14; bx <= 14; bx += 14) {
      ctx.beginPath();
      ctx.moveTo(bx, -58);
      ctx.lineTo(bx, -20);
      ctx.stroke();
    }

    // 4 pumping vertical pistons on top!
    for (let p = 0; p < 4; p += 1) {
      const px = -24 + p * 14.5;
      const stroke = Math.max(0, Math.sin(qTime * pistonSpeed + p * 1.57)) * 18;
      ctx.fillStyle = '#78716c';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      ctx.fillRect(px - 3, -98 - stroke, 6, 18 + stroke);
      ctx.strokeRect(px - 3, -98 - stroke, 6, 18 + stroke);
      ctx.fillStyle = p % 2 === 0 ? '#f59e0b' : '#ea580c';
      ctx.fillRect(px - 6, -106 - stroke, 12, 10);
      ctx.strokeRect(px - 6, -106 - stroke, 12, 10);
    }

    // Random yellow spark pops
    if (!st.stunned && Math.sin(qTime * 27) > 0.65) {
      const spX = -18 + Math.floor(Math.abs(Math.sin(qTime * 19)) * 38);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(spX, -110);
      ctx.lineTo(spX + 8, -124);
      ctx.lineTo(spX - 4, -120);
      ctx.lineTo(spX + 6, -134);
      ctx.stroke();
    }
    ctx.restore();

    // 2. Hunched Mechanic Cultist (NO rectangle/oval stickman!)
    const bob = breath * 4;
    // Bent crouched legs & work boots
    ctx.fillStyle = flash ? '#fff' : '#1b141c';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(12, -72 + bob);
    ctx.lineTo(2, -32 + bob * 0.4);
    ctx.lineTo(10, 0);
    ctx.lineTo(28, 0);
    ctx.lineTo(24, -34 + bob * 0.4);
    ctx.lineTo(42, -72 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Hunched layered cultist overalls/apron over dark turtleneck
    ctx.fillStyle = flash ? '#fff' : '#311e24';
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(4, -132 + bob);
    ctx.quadraticCurveTo(28, -158 + bob, 50, -130 + bob);
    ctx.lineTo(56, -64 + bob);
    ctx.lineTo(36, -54 + bob);
    ctx.lineTo(6, -62 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (!flash) {
      // Leather work apron + orange rim highlight
      ctx.fillStyle = '#472a20';
      ctx.beginPath();
      ctx.moveTo(10, -124 + bob);
      ctx.lineTo(38, -124 + bob);
      ctx.lineTo(42, -64 + bob);
      ctx.lineTo(10, -64 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(6, -128 + bob);
      ctx.lineTo(8, -66 + bob);
      ctx.stroke();
    }

    // Sculpted hooded head + twin brass/amber welding goggles + respirator mask!
    ctx.save();
    ctx.translate(16, -148 + bob);
    ctx.rotate(-0.26);
    ctx.fillStyle = flash ? '#fff' : '#241822';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(-18, 12);
    ctx.quadraticCurveTo(-24, -22, 4, -24);
    ctx.quadraticCurveTo(26, -20, 22, 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (!flash) {
      // Goggles strap & twin glowing amber lenses
      ctx.fillStyle = '#09070b';
      ctx.fillRect(-16, -8, 30, 11);
      ctx.strokeStyle = '#a16207';
      ctx.lineWidth = 2.4;
      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.arc(-8, -2, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ff5a1f';
      ctx.beginPath();
      ctx.arc(6, -2, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Respirator snout
      ctx.fillStyle = '#3f3f46';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-14, 5, 16, 12, 3);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // Articulated bent arm + gloved hand swinging heavy iron wrench!
    ctx.save();
    ctx.translate(18, -118 + bob);
    ctx.rotate(Math.sin(qTime * 14) * 0.42 - 0.15);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-18, 14);
    ctx.lineTo(-32, 6);
    ctx.stroke();
    ctx.strokeStyle = flash ? '#fff' : '#4a2b36';
    ctx.lineWidth = 6.2;
    ctx.stroke();
    // Heavy iron wrench head
    ctx.fillStyle = '#94a3b8';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(-48, -2, 18, 8, 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-50, 2, 7, 0.7, Math.PI * 2 - 0.7);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    if (st.marked && !flash) this.drawKaguneMark(ctx, 18, -138 + bob, qTime);
    ctx.restore();
  }

  private static drawKaguneMark(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    time: number
  ): void {
    const r = 24 + Math.sin(time * 8) * 3;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(time * 2.2);
    ctx.strokeStyle = '#ff1744';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (r - 6), Math.sin(a) * (r - 6));
      ctx.lineTo(Math.cos(a) * (r + 8), Math.sin(a) * (r + 8));
      ctx.stroke();
    }
    ctx.restore();
  }
}
