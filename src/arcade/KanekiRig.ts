import { clamp, cubicBezierPoint, lerp, solveTwoBoneIK } from './math';
import type { HandPose, KanekiPose, TentacleTarget, Vec2 } from './types';

const INK = '#050408';
const THIGH_LEN = 44;
const SHIN_LEN = 44;
const UPPER_ARM_LEN = 29;
const FOREARM_LEN = 27;

// High-res Nano Banana transparent body sprite dimensions (440x520, feet at y=0.92)
const BODY_DRAW_W = 215;
const BODY_DRAW_H = 254;
const BODY_FOOT_ANCHOR = 0.92;
const BODY_SLICES = 18;

/**
 * Create the canonical predator-stance idle pose matching public/assets/kaneki/body.png,
 * with 1.35x scaled smooth needle-tip dragon-scaled Rinkaku tentacles (NO arrowhead bulge!).
 */
export function createIdleKanekiPose(
  x: number,
  y: number,
  qTime: number,
  enraged: boolean,
  kakuja: boolean
): KanekiPose {
  const breath = Math.sin(qTime * 3.1);
  const breathSlow = Math.sin(qTime * 1.55);

  // Periodic eerie neck-tilt twitch every ~4.5 seconds!
  const cycle = qTime % 4.5;
  let twitch = 0;
  if (cycle > 4.08 && cycle < 4.2) twitch = 0.44;
  else if (cycle >= 4.2 && cycle < 4.28) twitch = -0.14;
  else if (cycle >= 4.28 && cycle < 4.38) twitch = 0.36;

  const intensity = kakuja ? 1.28 : enraged ? 1.15 : 1.0;

  // 4×16-segment tentacles scaled ~1.35x larger & thicker to frame the 215px arcade sprite!
  const upperBack: TentacleTarget = {
    ctrl1: { x: -162, y: -214 - breath * 14 },
    ctrl2: { x: -32, y: -292 + breathSlow * 12 },
    tip: { x: 132 * intensity, y: -242 + breath * 20 },
    waveAmp: enraged ? 11 : 7.5,
    waveFreq: 2.3,
    waveSpeed: enraged ? 5.2 : 3.2,
    phase: 0,
    baseRadius: kakuja ? 25.5 : 22.5,
    frontLayer: false
  };
  const upperFront: TentacleTarget = {
    ctrl1: { x: -128, y: -260 - breathSlow * 15 },
    ctrl2: { x: 48, y: -306 + breath * 14 },
    tip: { x: 178 * intensity, y: -186 - breath * 22 },
    waveAmp: enraged ? 12 : 8.5,
    waveFreq: 2.1,
    waveSpeed: enraged ? 5.6 : 3.5,
    phase: 1.7,
    baseRadius: kakuja ? 23.5 : 20.5,
    frontLayer: false
  };
  const lowerBack: TentacleTarget = {
    ctrl1: { x: -176, y: -96 + breath * 10 },
    ctrl2: { x: -146, y: -26 + breathSlow * 8 },
    tip: { x: 146 * intensity, y: -44 + breath * 16 },
    waveAmp: enraged ? 9.5 : 6.5,
    waveFreq: 2.4,
    waveSpeed: enraged ? 4.8 : 2.9,
    phase: 3.1,
    baseRadius: kakuja ? 21.5 : 19,
    frontLayer: false
  };
  const lowerFront: TentacleTarget = {
    ctrl1: { x: -118, y: -56 - breath * 8 },
    ctrl2: { x: 26, y: -14 + breath * 10 },
    tip: { x: 168 * intensity, y: -94 - breathSlow * 18 },
    waveAmp: enraged ? 10.5 : 7.5,
    waveFreq: 2.2,
    waveSpeed: enraged ? 5.4 : 3.3,
    phase: 4.4,
    baseRadius: kakuja ? 23 : 20,
    frontLayer: false // Keep behind body in idle so body.png reads ultra-crisp!
  };

  return {
    x,
    y,
    facing: 1,
    pelvisX: -2 + breathSlow * 2,
    pelvisY: -78 + breath * 4.5, // Feet stay 100% pinned to floor while torso breathes!
    torsoAngle: 0.25 + breath * 0.04 + (enraged ? 0.08 : 0),
    headAngle: -0.14 + twitch + breath * 0.025,
    mouthOpen: enraged ? 0.28 : 0.06,
    footLX: -44,
    footLY: 0,
    footRX: 40,
    footRY: 0,
    armLAngle: 2.08 + breath * 0.05,
    elbowLAngle: -0.52 - breath * 0.05,
    armRAngle: 1.05 - breath * 0.05,
    elbowRAngle: -1.18 + breath * 0.06,
    handL: 'claw_open',
    handR: 'claw_open',
    bodySpin: 0,
    scaleX: 1,
    scaleY: 1,
    tentacles: [upperBack, upperFront, lowerBack, lowerFront],
    eyeFlare: kakuja ? 1.45 : enraged ? 1.2 : 0.9,
    smokeIntensity: kakuja ? 1.4 : enraged ? 1.0 : 0.25,
    shieldDome: 0,
    braidDrill: { active: false, targetX: 0, targetY: 0, progress: 0 },
    jawsFx: { active: false, x: 0, y: 0, open: 0, scale: 1 }
  };
}

export class KanekiRig {
  private static bodyImg: HTMLImageElement | null = null;
  private static bodyImgReady = false;
  private static bodyTintCanvas: HTMLCanvasElement | null = null;
  private static lastTintColor = '';

  static loadBodySprite(url: string): void {
    const img = new Image();
    img.decoding = 'async';
    img.onload = (): void => {
      if (img.naturalWidth > 0) {
        KanekiRig.bodyImg = img;
        KanekiRig.bodyImgReady = true;
        KanekiRig.lastTintColor = '';
      }
    };
    img.src = url;
  }

  static hasBodySprite(): boolean {
    return KanekiRig.bodyImgReady && KanekiRig.bodyImg !== null;
  }

  private static getTintedBody(tint: string): HTMLCanvasElement | null {
    const img = KanekiRig.bodyImg;
    if (!img) return null;
    if (!KanekiRig.bodyTintCanvas) {
      KanekiRig.bodyTintCanvas = document.createElement('canvas');
      KanekiRig.bodyTintCanvas.width = img.naturalWidth || 440;
      KanekiRig.bodyTintCanvas.height = img.naturalHeight || 520;
    }
    const c = KanekiRig.bodyTintCanvas;
    if (KanekiRig.lastTintColor === tint) return c;
    const g = c.getContext('2d');
    if (!g) return null;
    g.clearRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = 'source-over';
    g.drawImage(img, 0, 0, c.width, c.height);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = tint;
    g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = 'source-over';
    KanekiRig.lastTintColor = tint;
    return c;
  }

  /**
   * 18-Slice Horizontal Strip-Mesh Deformer for high-res ./assets/kaneki/body.png!
   * - Bottom boot slices (v = 0.86..1.0) stay 100.0% PINNED (dx=0, dy=0) to the floor.
   * - Mid slices smoothly compress vertically (crouchDrop) and lean horizontally (torsoLean).
   * - Top head slices (v = 0.0..0.30) apply independent head-twitch / 1000-7 neck-cock tilt!
   * - Airborne/spin moves rotate full sprite smoothly around center!
   */
  private static drawBodySpriteMesh(
    ctx: CanvasRenderingContext2D,
    pose: KanekiPose,
    shadowOnly: boolean,
    shadowTint: string
  ): void {
    const src = shadowOnly ? KanekiRig.getTintedBody(shadowTint) : KanekiRig.bodyImg;
    if (!src) return;

    const srcW = src instanceof HTMLImageElement ? src.naturalWidth : src.width;
    const srcH = src instanceof HTMLImageElement ? src.naturalHeight : src.height;
    const destTopY = -BODY_DRAW_H * BODY_FOOT_ANCHOR;
    const destLeftX = -BODY_DRAW_W * 0.5;

    // Airborne somersault / high-speed diagonal slash -> draw rotated whole sprite!
    if (pose.y < 446 || Math.abs(pose.bodySpin) > 0.04) {
      ctx.save();
      ctx.translate(0, -BODY_DRAW_H * 0.48);
      ctx.rotate(pose.bodySpin + (pose.torsoAngle - 0.25) * 0.45);
      ctx.drawImage(src, destLeftX, -BODY_DRAW_H * 0.5, BODY_DRAW_W, BODY_DRAW_H);
      ctx.restore();
      return;
    }

    const crouchDrop = clamp((pose.pelvisY - -78) * 1.35, -18, 36);
    const torsoLean = clamp((pose.torsoAngle - 0.25) * 95, -52, 64);
    const headDelta = clamp(pose.headAngle - -0.14, -0.5, 0.72);
    const pelvisShift = clamp((pose.pelvisX - -2) * 0.9, -24, 24);
    const mouthStretch = clamp(pose.mouthOpen * 6, 0, 6);

    const sliceSrcH = srcH / BODY_SLICES;
    const sliceDstH = BODY_DRAW_H / BODY_SLICES;

    for (let i = 0; i < BODY_SLICES; i += 1) {
      const v0 = i / BODY_SLICES;
      const v1 = (i + 1) / BODY_SLICES;
      const vMid = (v0 + v1) * 0.5;

      let dx = 0;
      let dy = 0;
      let scaleSliceX = 1;

      if (vMid < 0.86) {
        // Normalized 0 at boot-top (v=0.86), 1 at crown (v=0.0)
        const hNorm = (0.86 - vMid) / 0.86;
        // Smooth vertical compression bends knees/lowers torso while feet stay 100% locked!
        dy = crouchDrop * Math.pow(hNorm, 1.15);
        // Torso & shoulder shear forward/back on wind-ups, lunges, pull-yanks!
        dx = torsoLean * Math.pow(hNorm, 1.25) + pelvisShift * Math.sin(hNorm * Math.PI * 0.75);
        // Subtle squash width expansion when crouching low
        scaleSliceX = 1 + clamp(crouchDrop * 0.0028, -0.04, 0.06) * Math.sin(hNorm * Math.PI);
      }

      // Independent top-slice head-twitch / 1000-7 neck-cock offset!
      if (vMid < 0.30) {
        const hw = Math.pow((0.30 - vMid) / 0.30, 1.35);
        dx += headDelta * 48 * hw;
        dy += Math.abs(headDelta) * 14 * hw;
        if (vMid > 0.16 && mouthStretch > 2) {
          scaleSliceX += mouthStretch * 0.012;
        }
      }

      const sx = 0;
      const sy = i * sliceSrcH;
      const drawW = BODY_DRAW_W * scaleSliceX;
      const drawX = -drawW * 0.5 + dx;
      const drawY = destTopY + i * sliceDstH + dy;

      // Slight +1.1px vertical overlap eliminates horizontal anti-alias seams!
      ctx.drawImage(
        src,
        sx,
        sy,
        srcW,
        sliceSrcH + (i < BODY_SLICES - 1 ? 0.8 : 0),
        drawX,
        drawY,
        drawW,
        sliceDstH + (i < BODY_SLICES - 1 ? 1.1 : 0)
      );
    }
  }

  /** Compute 16 spine nodes for a tentacle in world coords. */
  static computeTentacleNodes(
    rootX: number,
    rootY: number,
    facing: 1 | -1,
    t: TentacleTarget,
    time: number
  ): Vec2[] {
    const N = 16;
    const nodes: Vec2[] = [];

    if (t.spiralTarget) {
      const sp = t.spiralTarget;
      const straightCount = 8;
      for (let i = 0; i < N; i += 1) {
        if (i <= straightCount) {
          const u = i / straightCount;
          const p0: Vec2 = { x: rootX, y: rootY };
          const p1: Vec2 = { x: lerp(rootX, sp.cx, 0.3), y: rootY - 125 + t.phase * 14 };
          const p2: Vec2 = { x: lerp(rootX, sp.cx, 0.72), y: sp.cy - 96 - Math.sin(t.phase) * 26 };
          const p3: Vec2 = {
            x: sp.cx - Math.cos(sp.startFrac) * sp.radius,
            y: sp.cy + Math.sin(sp.startFrac) * sp.radius * 0.45
          };
          const pt = cubicBezierPoint(p0, p1, p2, p3, u);
          pt.y += Math.sin(time * t.waveSpeed + u * 5 + t.phase) * (t.waveAmp * 0.7 * Math.sin(u * Math.PI));
          nodes.push(pt);
        } else {
          const u = (i - straightCount) / (N - 1 - straightCount);
          const ang = sp.startFrac + u * sp.turns * Math.PI * 2;
          nodes.push({
            x: sp.cx - Math.cos(ang) * (sp.radius * (1 - u * 0.25)),
            y: sp.cy + Math.sin(ang) * (sp.radius * 0.48) - u * 18 + Math.cos(ang) * 14
          });
        }
      }
      return nodes;
    }

    const p0: Vec2 = { x: rootX, y: rootY };
    const p1: Vec2 = { x: rootX + t.ctrl1.x * facing, y: rootY + t.ctrl1.y };
    const p2: Vec2 = { x: rootX + t.ctrl2.x * facing, y: rootY + t.ctrl2.y };
    const p3: Vec2 = { x: rootX + t.tip.x * facing, y: rootY + t.tip.y };

    for (let i = 0; i < N; i += 1) {
      const s = i / (N - 1);
      const pt = cubicBezierPoint(p0, p1, p2, p3, s);
      const env = Math.sin(s * Math.PI * 0.92);
      const wave = Math.sin(time * t.waveSpeed + s * t.waveFreq * Math.PI + t.phase) * t.waveAmp * env;
      const nextS = Math.min(1, s + 0.04);
      const nxt = cubicBezierPoint(p0, p1, p2, p3, nextS);
      const dx = nxt.x - pt.x;
      const dy = nxt.y - pt.y;
      const d = Math.hypot(dx, dy) || 1;
      nodes.push({
        x: pt.x + (-dy / d) * wave,
        y: pt.y + (dx / d) * wave
      });
    }
    return nodes;
  }

  /**
   * Draw one 16-segment dragon-scaled Rinkaku tentacle that tapers
   * SMOOTHLY AND CONTINUOUSLY to a razor-sharp 0.5px needle whip tip!
   * STRICT RULE: NO flared arrowhead / spearhead bulge at the tip!
   */
  static drawTentacle(
    ctx: CanvasRenderingContext2D,
    nodes: Vec2[],
    baseRadius: number,
    kakuja: boolean,
    shadowOnly?: boolean,
    shadowTint?: string
  ): void {
    const N = nodes.length;
    if (N < 3) return;

    const leftEdge: Vec2[] = [];
    const rightEdge: Vec2[] = [];
    const normals: Vec2[] = [];
    const radii: number[] = [];

    for (let i = 0; i < N; i += 1) {
      const s = i / (N - 1);
      const r = i === N - 1 ? 0.5 : Math.max(0.5, baseRadius * Math.pow(1 - s, 1.3));
      radii.push(r);

      const prev = nodes[Math.max(0, i - 1)];
      const next = nodes[Math.min(N - 1, i + 1)];
      const tx = next.x - prev.x;
      const ty = next.y - prev.y;
      const len = Math.hypot(tx, ty) || 1;
      const nx = -ty / len;
      const ny = tx / len;
      normals.push({ x: nx, y: ny });

      leftEdge.push({ x: nodes[i].x + nx * r, y: nodes[i].y + ny * r });
      rightEdge.push({ x: nodes[i].x - nx * r, y: nodes[i].y - ny * r });
    }

    const traceOutline = (): void => {
      ctx.beginPath();
      ctx.moveTo(leftEdge[0].x, leftEdge[0].y);
      for (let i = 1; i < N; i += 1) {
        ctx.lineTo(leftEdge[i].x, leftEdge[i].y);
      }
      ctx.lineTo(nodes[N - 1].x, nodes[N - 1].y);
      for (let i = N - 2; i >= 0; i -= 1) {
        ctx.lineTo(rightEdge[i].x, rightEdge[i].y);
      }
      ctx.closePath();
    };

    if (shadowOnly) {
      traceOutline();
      ctx.fillStyle = shadowTint ?? 'rgba(225, 29, 72, 0.5)';
      ctx.fill();
      return;
    }

    traceOutline();
    ctx.fillStyle = '#24040b';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5.6;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.save();
    traceOutline();
    ctx.clip();

    ctx.beginPath();
    ctx.moveTo(leftEdge[0].x, leftEdge[0].y);
    for (let i = 1; i < N; i += 1) ctx.lineTo(leftEdge[i].x, leftEdge[i].y);
    ctx.lineTo(nodes[N - 1].x, nodes[N - 1].y);
    for (let i = N - 2; i >= 0; i -= 1) {
      ctx.lineTo(
        nodes[i].x - normals[i].x * radii[i] * 0.34,
        nodes[i].y - normals[i].y * radii[i] * 0.34
      );
    }
    ctx.closePath();
    ctx.fillStyle = kakuja ? '#d92638' : '#b91c1c';
    ctx.fill();

    ctx.beginPath();
    for (let i = 0; i < N; i += 1) {
      const s = i / (N - 1);
      const hx = nodes[i].x + normals[i].x * radii[i] * (0.46 - s * 0.25);
      const hy = nodes[i].y + normals[i].y * radii[i] * (0.46 - s * 0.25);
      if (i === 0) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.strokeStyle = kakuja ? '#ff758f' : '#ff3b5c';
    ctx.lineWidth = Math.max(2.2, baseRadius * 0.28);
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.beginPath();
    for (let i = 1; i < N - 2; i += 1) {
      const hx = nodes[i].x + normals[i].x * radii[i] * 0.56;
      const hy = nodes[i].y + normals[i].y * radii[i] * 0.56;
      if (i === 1) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.strokeStyle = kakuja ? '#ffe4e6' : 'rgba(255, 196, 206, 0.72)';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    for (let i = 1; i < N - 2; i += 1) {
      const s = i / (N - 1);
      const r = radii[i];
      if (r < 2.2) continue;
      const pPrev = nodes[i - 1];
      const pCur = nodes[i];
      const pNext = nodes[i + 1];
      const tx = pNext.x - pPrev.x;
      const ty = pNext.y - pPrev.y;
      const tLen = Math.hypot(tx, ty) || 1;
      const ux = tx / tLen;
      const uy = ty / tLen;
      const nx = normals[i].x;
      const ny = normals[i].y;

      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(1.2, 2.5 * (1 - s * 0.65));
      ctx.beginPath();
      ctx.moveTo(pCur.x + nx * r * 0.92 - ux * r * 0.45, pCur.y + ny * r * 0.92 - uy * r * 0.45);
      ctx.lineTo(pCur.x + ux * r * 0.52, pCur.y + uy * r * 0.52);
      ctx.lineTo(pCur.x - nx * r * 0.92 - ux * r * 0.45, pCur.y - ny * r * 0.92 - uy * r * 0.45);
      ctx.stroke();

      if (r > 5) {
        ctx.strokeStyle = 'rgba(5, 4, 8, 0.72)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(pCur.x - nx * r * 0.36, pCur.y - ny * r * 0.36);
        ctx.lineTo(pCur.x - nx * r * 0.85 - ux * 4, pCur.y - ny * r * 0.85 - uy * 4);
        ctx.stroke();
      }
      if (r > 4.2 && i % 2 === 1) {
        ctx.fillStyle = '#ff6b81';
        ctx.beginPath();
        ctx.arc(pCur.x + nx * r * 0.34, pCur.y + ny * r * 0.34, r * 0.14, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    for (let i = 2; i < N - 3; i += 2) {
      const s = i / (N - 1);
      if (s > 0.78) break;
      const toothScale = 1 - s / 0.82;
      const r = radii[i];
      if (r < 3.5) continue;
      const prev = nodes[i - 1];
      const cur = nodes[i];
      const next = nodes[i + 1];
      const tx = next.x - prev.x;
      const ty = next.y - prev.y;
      const tLen = Math.hypot(tx, ty) || 1;
      const ux = tx / tLen;
      const uy = ty / tLen;
      const nx = normals[i].x;
      const ny = normals[i].y;

      ctx.fillStyle = '#dc2626';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.0;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(cur.x + nx * r * 0.72 - ux * 4.5, cur.y + ny * r * 0.72 - uy * 4.5);
      ctx.lineTo(
        cur.x + nx * (r + 6.5 * toothScale) - ux * (10.5 * toothScale),
        cur.y + ny * (r + 6.5 * toothScale) - uy * (10.5 * toothScale)
      );
      ctx.lineTo(cur.x + nx * r * 0.72 + ux * 5.5, cur.y + ny * r * 0.72 + uy * 5.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(leftEdge[N - 4].x, leftEdge[N - 4].y);
    for (let i = N - 3; i < N; i += 1) ctx.lineTo(leftEdge[i].x, leftEdge[i].y);
    ctx.lineTo(nodes[N - 1].x, nodes[N - 1].y);
    for (let i = N - 2; i >= N - 4; i -= 1) ctx.lineTo(rightEdge[i].x, rightEdge[i].y);
    ctx.stroke();
  }

  private static drawBraidDrill(
    ctx: CanvasRenderingContext2D,
    rootX: number,
    rootY: number,
    targetX: number,
    targetY: number,
    time: number
  ): void {
    const dx = targetX - rootX;
    const dy = targetY - rootY;
    const dist = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);

    ctx.save();
    ctx.translate(rootX, rootY);
    ctx.rotate(ang);

    for (let sIdx = 0; sIdx < 4; sIdx += 1) {
      const phase = (sIdx / 4) * Math.PI * 2 + time * 26;
      const pts: Vec2[] = [];
      for (let i = 0; i <= 16; i += 1) {
        const u = i / 16;
        const amp = 32 * Math.pow(1 - u, 1.05);
        pts.push({
          x: u * dist,
          y: Math.sin(u * Math.PI * 4.5 + phase) * amp
        });
      }
      ctx.strokeStyle = INK;
      ctx.lineWidth = 18;
      ctx.lineCap = 'round';
      ctx.beginPath();
      pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();
      ctx.strokeStyle = sIdx % 2 === 0 ? '#dc2626' : '#7f1d1d';
      ctx.lineWidth = 11.5;
      ctx.stroke();
      ctx.strokeStyle = '#ff6b81';
      ctx.lineWidth = 3.2;
      ctx.stroke();
    }

    for (let r = 0; r < 3; r += 1) {
      const rx = ((r * 0.34 + time * 3.8) % 1) * dist * 0.85 + 24;
      const rad = 40 * (1 - rx / (dist + 40));
      ctx.strokeStyle = 'rgba(255, 228, 230, 0.85)';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.ellipse(rx, 0, 9, Math.max(4, rad), 0, -Math.PI * 0.65, Math.PI * 0.65);
      ctx.stroke();
    }
    ctx.restore();
  }

  private static drawShieldDome(ctx: CanvasRenderingContext2D, amount: number, time: number): void {
    if (amount <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = clamp(amount * 0.9, 0, 0.92);
    const rx = 104 + Math.sin(time * 8) * 3;
    const ry = 122 + Math.cos(time * 8) * 3;
    const grad = ctx.createRadialGradient(10, -108, 18, 10, -108, ry);
    grad.addColorStop(0, 'rgba(225, 29, 72, 0.08)');
    grad.addColorStop(0.68, 'rgba(136, 19, 55, 0.38)');
    grad.addColorStop(1, 'rgba(12, 5, 10, 0.82)');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#050408';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(10, -108, rx, ry, 0, Math.PI * 0.88, Math.PI * 2.12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#ff3b5c';
    ctx.lineWidth = 3.4;
    for (let i = -2; i <= 2; i += 1) {
      ctx.beginPath();
      ctx.moveTo(10 + i * 32, -10);
      ctx.quadraticCurveTo(10 + i * 44, -124, 10 + i * 10, -220);
      ctx.stroke();
    }
    ctx.restore();
  }

  private static drawJawsFx(ctx: CanvasRenderingContext2D, fx: KanekiPose['jawsFx']): void {
    if (!fx.active) return;
    ctx.save();
    ctx.translate(fx.x, fx.y);
    ctx.scale(fx.scale, fx.scale);
    const gap = fx.open * 76;
    ctx.fillStyle = '#9f1239';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-98, -gap - 44);
    ctx.lineTo(98, -gap - 44);
    ctx.lineTo(74, -gap + 8);
    ctx.lineTo(48, -gap - 18);
    ctx.lineTo(24, -gap + 14);
    ctx.lineTo(0, -gap - 14);
    ctx.lineTo(-24, -gap + 14);
    ctx.lineTo(-48, -gap - 18);
    ctx.lineTo(-74, -gap + 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(-98, gap + 44);
    ctx.lineTo(98, gap + 44);
    ctx.lineTo(74, gap - 8);
    ctx.lineTo(48, gap + 18);
    ctx.lineTo(24, gap - 14);
    ctx.lineTo(0, gap + 14);
    ctx.lineTo(-24, gap - 14);
    ctx.lineTo(-48, gap + 18);
    ctx.lineTo(-74, gap - 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  /** Geometric 2-Bone IK Wireframe rendered ONLY when 🦴 骨架 debug toggle is ON */
  private static drawWireframeSkeleton(ctx: CanvasRenderingContext2D, pose: KanekiPose): void {
    const hipL = { x: pose.pelvisX - 11, y: pose.pelvisY };
    const hipR = { x: pose.pelvisX + 10, y: pose.pelvisY };
    const ikL = solveTwoBoneIK(hipL.x, hipL.y, pose.footLX, pose.footLY - 9, THIGH_LEN, SHIN_LEN, -1);
    const ikR = solveTwoBoneIK(hipR.x, hipR.y, pose.footRX, pose.footRY - 9, THIGH_LEN, SHIN_LEN, -1);
    ctx.save();
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(hipL.x, hipL.y);
    ctx.lineTo(ikL.jointX, ikL.jointY);
    ctx.lineTo(ikL.endX, ikL.endY);
    ctx.moveTo(hipR.x, hipR.y);
    ctx.lineTo(ikR.jointX, ikR.jointY);
    ctx.lineTo(ikR.endX, ikR.endY);
    ctx.stroke();

    ctx.translate(pose.pelvisX, pose.pelvisY);
    ctx.rotate(pose.torsoAngle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -56);
    ctx.stroke();
    const shR = { x: 14, y: -42 };
    const elR = { x: shR.x + Math.cos(pose.armRAngle) * UPPER_ARM_LEN, y: shR.y + Math.sin(pose.armRAngle) * UPPER_ARM_LEN };
    const wrR = {
      x: elR.x + Math.cos(pose.armRAngle + pose.elbowRAngle) * FOREARM_LEN,
      y: elR.y + Math.sin(pose.armRAngle + pose.elbowRAngle) * FOREARM_LEN
    };
    const shL = { x: -16, y: -42 };
    const elL = { x: shL.x + Math.cos(pose.armLAngle) * UPPER_ARM_LEN, y: shL.y + Math.sin(pose.armLAngle) * UPPER_ARM_LEN };
    const wrL = {
      x: elL.x + Math.cos(pose.armLAngle + pose.elbowLAngle) * FOREARM_LEN,
      y: elL.y + Math.sin(pose.armLAngle + pose.elbowLAngle) * FOREARM_LEN
    };
    ctx.strokeStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(shL.x, shL.y);
    ctx.lineTo(elL.x, elL.y);
    ctx.lineTo(wrL.x, wrL.y);
    ctx.moveTo(shR.x, shR.y);
    ctx.lineTo(elR.x, elR.y);
    ctx.lineTo(wrR.x, wrR.y);
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    for (const pt of [
      { x: 0, y: 0 },
      { x: 0, y: -56 },
      elL,
      elR,
      wrL,
      wrR
    ]) {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /** Fallback articulated vector hand for procedural backup (if body.png missing) */
  private static drawFallbackHand(ctx: CanvasRenderingContext2D, wx: number, wy: number, wristAngle: number, pose: HandPose): void {
    ctx.save();
    ctx.translate(wx, wy);
    ctx.rotate(wristAngle);
    ctx.fillStyle = pose === 'finger_crack' ? '#ebd0be' : '#d9bcab';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private static drawFallbackBody(ctx: CanvasRenderingContext2D, pose: KanekiPose, shadowOnly: boolean, shadowTint: string): void {
    if (shadowOnly) {
      ctx.fillStyle = shadowTint;
      ctx.fillRect(-32, -165, 64, 165);
      return;
    }
    const hipLX = pose.pelvisX - 11;
    const hipRX = pose.pelvisX + 10;
    const ikL = solveTwoBoneIK(hipLX, pose.pelvisY, pose.footLX, pose.footLY - 9, THIGH_LEN, SHIN_LEN, -1);
    const ikR = solveTwoBoneIK(hipRX, pose.pelvisY, pose.footRX, pose.footRY - 9, THIGH_LEN, SHIN_LEN, -1);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 15;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hipLX, pose.pelvisY);
    ctx.lineTo(ikL.jointX, ikL.jointY);
    ctx.lineTo(ikL.endX, ikL.endY);
    ctx.moveTo(hipRX, pose.pelvisY);
    ctx.lineTo(ikR.jointX, ikR.jointY);
    ctx.lineTo(ikR.endX, ikR.endY);
    ctx.stroke();
    ctx.save();
    ctx.translate(pose.pelvisX, pose.pelvisY);
    ctx.rotate(pose.torsoAngle);
    ctx.fillStyle = '#1b1820';
    ctx.fillRect(-18, -54, 36, 56);
    ctx.strokeRect(-18, -54, 36, 56);
    const elX = 14 + Math.cos(pose.armRAngle) * UPPER_ARM_LEN;
    const elY = -42 + Math.sin(pose.armRAngle) * UPPER_ARM_LEN;
    const wrX = elX + Math.cos(pose.armRAngle + pose.elbowRAngle) * FOREARM_LEN;
    const wrY = elY + Math.sin(pose.armRAngle + pose.elbowRAngle) * FOREARM_LEN;
    KanekiRig.drawFallbackHand(ctx, wrX, wrY, pose.armRAngle + pose.elbowRAngle, pose.handR);
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(2, -72, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Render full Kaneki rig: 4×16-segment Dragon-Scaled Smooth-Needle-Tip Tentacles +
   * 18-slice Strip-Mesh Deformed ./assets/kaneki/body.png (or wireframe in 🦴 骨架 mode)!
   */
  static render(
    ctx: CanvasRenderingContext2D,
    pose: KanekiPose,
    time: number,
    kakuja: boolean,
    shadowTint?: string,
    blueprint = false
  ): void {
    const shadowOnly = Boolean(pose.isShadowOnly);
    const tint = shadowTint ?? 'rgba(225, 29, 72, 0.50)';

    // Lower-back tentacle root calibrated directly to body.png waist/back!
    const rootWorldX = pose.x + (pose.pelvisX - 18) * pose.facing * pose.scaleX;
    const rootWorldY = pose.y + (pose.pelvisY - 28) * pose.scaleY;

    const tentacleNodes = pose.tentacles.map((t) =>
      this.computeTentacleNodes(rootWorldX, rootWorldY, pose.facing, t, time)
    );

    // 1. Back-layer tentacles behind Kaneki's body
    if (!pose.braidDrill.active) {
      for (let i = 0; i < 4; i += 1) {
        if (!pose.tentacles[i].frontLayer) {
          this.drawTentacle(
            ctx,
            tentacleNodes[i],
            pose.tentacles[i].baseRadius,
            kakuja,
            shadowOnly,
            tint
          );
        }
      }
    }

    // 2. Kaneki High-Res Body (18-slice Strip-Mesh Deformer) or Wireframe Skeleton
    ctx.save();
    ctx.translate(pose.x, pose.y);
    ctx.scale(pose.facing * pose.scaleX, pose.scaleY);

    // Ground contact shadow ellipse right on stone floor
    if (!shadowOnly && pose.y >= 446) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.62)';
      ctx.beginPath();
      ctx.ellipse(pose.pelvisX, 2, 76, 12, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (blueprint) {
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(-72, -215, 144, 215);
      this.drawWireframeSkeleton(ctx, pose);
    } else if (KanekiRig.hasBodySprite()) {
      this.drawBodySpriteMesh(ctx, pose, shadowOnly, tint);
    } else {
      this.drawFallbackBody(ctx, pose, shadowOnly, tint);
    }

    if (!shadowOnly && pose.shieldDome > 0.01) {
      this.drawShieldDome(ctx, pose.shieldDome, time);
    }
    ctx.restore();

    // 3. Front-layer tentacles (during whip-stabs, wraps, dome, geysers) OR braided drill ram
    if (pose.braidDrill.active) {
      this.drawBraidDrill(ctx, rootWorldX, rootWorldY, pose.braidDrill.targetX, pose.braidDrill.targetY, time);
    } else {
      for (let i = 0; i < 4; i += 1) {
        if (pose.tentacles[i].frontLayer) {
          this.drawTentacle(
            ctx,
            tentacleNodes[i],
            pose.tentacles[i].baseRadius,
            kakuja,
            shadowOnly,
            tint
          );
        }
      }
    }

    // 4. Giant Crimson Jaws FX (kaneki_10 Mori)
    if (!shadowOnly && pose.jawsFx.active) {
      this.drawJawsFx(ctx, pose.jawsFx);
    }
  }
}
