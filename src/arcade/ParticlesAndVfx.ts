import { clamp } from './math';

export interface Particle {
  kind: 'smoke' | 'blood' | 'spark' | 'shard' | 'orb' | 'dust';
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  endSize: number;
  life: number;
  maxLife: number;
  color: string;
  secondaryColor?: string;
  rot: number;
  vrot: number;
  gravity: number;
  targetX?: number;
  targetY?: number;
}

export interface SlashStreak {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number;
  color: string;
  life: number;
  maxLife: number;
  kind: 'slash' | 'pierce' | 'arc';
  curveY?: number;
}

export interface CrossSpark {
  x: number;
  y: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  rot: number;
}

export interface ComicSfxStamp {
  x: number;
  y: number;
  text: string;
  color: string;
  strokeColor: string;
  scale: number;
  angle: number;
  life: number;
  maxLife: number;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}

export class ParticlesAndVfx {
  private particles: Particle[] = [];
  private slashes: SlashStreak[] = [];
  private sparks: CrossSpark[] = [];
  private stamps: ComicSfxStamp[] = [];
  private floaters: FloatingText[] = [];

  clear(): void {
    this.particles = [];
    this.slashes = [];
    this.sparks = [];
    this.stamps = [];
    this.floaters = [];
  }

  /** Soft translucent atmospheric dark-crimson ghoul smoke (紅煙鬼氣) */
  spawnGhoulSmoke(x: number, y: number, count: number, spread = 18, riseSpeed = 52): void {
    for (let i = 0; i < count; i += 1) {
      if (this.particles.length > 360) break;
      const angle = Math.random() * Math.PI * 2;
      const r = Math.random() * spread;
      const isDeep = Math.random() < 0.45;
      this.particles.push({
        kind: 'smoke',
        x: x + Math.cos(angle) * r,
        y: y + Math.sin(angle) * r * 0.65,
        vx: (Math.random() - 0.5) * 32,
        vy: -riseSpeed * (0.62 + Math.random() * 0.65),
        size: 16 + Math.random() * 18,
        endSize: 44 + Math.random() * 26,
        life: 0,
        maxLife: 0.72 + Math.random() * 0.55,
        color: isDeep ? '140, 8, 32' : '220, 18, 55',
        secondaryColor: isDeep ? '55, 0, 14' : '90, 0, 18',
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 1.4,
        gravity: -14
      });
    }
  }

  spawnBloodSpray(x: number, y: number, dirX: number, count: number, speed = 260): void {
    for (let i = 0; i < count; i += 1) {
      if (this.particles.length > 380) break;
      const ang = Math.atan2(-0.45 + (Math.random() - 0.5) * 1.1, dirX + (Math.random() - 0.5) * 0.8);
      const spd = speed * (0.45 + Math.random() * 0.85);
      this.particles.push({
        kind: 'blood',
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 60,
        size: 3 + Math.random() * 5.5,
        endSize: 1.5,
        life: 0,
        maxLife: 0.42 + Math.random() * 0.34,
        color: Math.random() < 0.35 ? '#5c0717' : '#dc2626',
        secondaryColor: '#ff5a5f',
        rot: ang,
        vrot: 0,
        gravity: 780
      });
    }
  }

  spawnBarrierShatter(x: number, y: number, count = 18): void {
    for (let i = 0; i < count; i += 1) {
      const ang = -Math.PI * 0.15 - Math.random() * Math.PI * 0.7;
      const spd = 170 + Math.random() * 340;
      const isChain = i % 5 === 0;
      this.particles.push({
        kind: 'shard',
        x: x + (Math.random() - 0.5) * 58,
        y: y - 40 - Math.random() * 140,
        vx: Math.cos(ang) * spd + (Math.random() - 0.3) * 180,
        vy: Math.sin(ang) * spd - 100,
        size: isChain ? 9 : 11 + Math.random() * 14,
        endSize: 6,
        life: 0,
        maxLife: 0.85 + Math.random() * 0.5,
        color: isChain ? '#6b7280' : '#1f161f',
        secondaryColor: isChain ? '#ff5a1f' : '#fb923c',
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 12,
        gravity: 880
      });
    }
    this.spawnSparks(x, y - 95, 14, '#fde047');
  }

  spawnEssenceOrbs(fromX: number, fromY: number, toX: number, toY: number, count = 10): void {
    for (let i = 0; i < count; i += 1) {
      const ang = Math.random() * Math.PI * 2;
      this.particles.push({
        kind: 'orb',
        x: fromX + Math.cos(ang) * 26,
        y: fromY + Math.sin(ang) * 26,
        vx: Math.cos(ang) * 120,
        vy: Math.sin(ang) * 120 - 40,
        size: 6 + Math.random() * 5,
        endSize: 3,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.25,
        color: '#ff3b5c',
        secondaryColor: '#fde047',
        rot: 0,
        vrot: 0,
        gravity: 0,
        targetX: toX,
        targetY: toY
      });
    }
  }

  spawnSparks(x: number, y: number, count: number, color = '#fde047'): void {
    for (let i = 0; i < count; i += 1) {
      if (this.particles.length > 400) break;
      const ang = Math.random() * Math.PI * 2;
      const spd = 120 + Math.random() * 290;
      this.particles.push({
        kind: 'spark',
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 40,
        size: 2.5 + Math.random() * 4,
        endSize: 0.5,
        life: 0,
        maxLife: 0.22 + Math.random() * 0.22,
        color,
        secondaryColor: '#ffffff',
        rot: ang,
        vrot: 0,
        gravity: 420
      });
    }
  }

  spawnDustPuff(x: number, y: number, count = 8): void {
    for (let i = 0; i < count; i += 1) {
      this.particles.push({
        kind: 'dust',
        x: x + (Math.random() - 0.5) * 32,
        y: y - 4,
        vx: (Math.random() - 0.5) * 130,
        vy: -18 - Math.random() * 55,
        size: 8 + Math.random() * 9,
        endSize: 22,
        life: 0,
        maxLife: 0.42 + Math.random() * 0.24,
        color: '#6b6570',
        secondaryColor: '#27222b',
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 2,
        gravity: -10
      });
    }
  }

  spawnSlash(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    width: number,
    color: string,
    kind: 'slash' | 'pierce' | 'arc' = 'slash',
    maxLife = 0.24,
    curveY = 0
  ): void {
    this.slashes.push({ x1, y1, x2, y2, width, color, life: 0, maxLife, kind, curveY });
  }

  spawnCrossSpark(x: number, y: number, color: string, size = 96, maxLife = 0.28): void {
    this.sparks.push({
      x,
      y,
      size,
      color,
      life: 0,
      maxLife,
      rot: (Math.random() - 0.5) * 0.5
    });
  }

  spawnComicStamp(
    x: number,
    y: number,
    text: string,
    color = '#fde047',
    strokeColor = '#be123c',
    scale = 1
  ): void {
    this.stamps.push({
      x,
      y,
      text,
      color,
      strokeColor,
      scale,
      angle: -0.16 + (Math.random() - 0.5) * 0.14,
      life: 0,
      maxLife: 0.78
    });
  }

  spawnFloater(x: number, y: number, text: string, color: string, size = 24): void {
    this.floaters.push({
      x,
      y,
      vy: -68,
      text,
      color,
      size,
      life: 0,
      maxLife: 1.05
    });
  }

  update(dt: number, groundY: number): void {
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      if (p.kind === 'orb' && p.targetX !== undefined && p.targetY !== undefined) {
        const pull = 12 + (p.life / p.maxLife) * 28;
        p.vx += (p.targetX - p.x) * pull * dt;
        p.vy += (p.targetY - p.y) * pull * dt;
        p.vx *= Math.pow(0.08, dt);
        p.vy *= Math.pow(0.08, dt);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      } else {
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vrot * dt;
        if ((p.kind === 'shard' || p.kind === 'blood') && p.y > groundY) {
          p.y = groundY;
          p.vy = -Math.abs(p.vy) * (p.kind === 'shard' ? 0.34 : 0.12);
          p.vx *= 0.62;
          p.vrot *= 0.5;
        }
        if (p.kind === 'smoke') {
          p.vx *= Math.pow(0.25, dt);
          p.x += Math.sin(p.life * 9 + p.rot) * 28 * dt;
        }
      }
    }

    for (let i = this.slashes.length - 1; i >= 0; i -= 1) {
      this.slashes[i].life += dt;
      if (this.slashes[i].life >= this.slashes[i].maxLife) this.slashes.splice(i, 1);
    }
    for (let i = this.sparks.length - 1; i >= 0; i -= 1) {
      this.sparks[i].life += dt;
      if (this.sparks[i].life >= this.sparks[i].maxLife) this.sparks.splice(i, 1);
    }
    for (let i = this.stamps.length - 1; i >= 0; i -= 1) {
      this.stamps[i].life += dt;
      if (this.stamps[i].life >= this.stamps[i].maxLife) this.stamps.splice(i, 1);
    }
    for (let i = this.floaters.length - 1; i >= 0; i -= 1) {
      const f = this.floaters[i];
      f.life += dt;
      f.y += f.vy * dt;
      f.vy *= Math.pow(0.18, dt);
      if (f.life >= f.maxLife) this.floaters.splice(i, 1);
    }
  }

  /** Render soft atmospheric ghoul smoke & floor dust strictly BEHIND characters */
  renderBehindCharacters(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      if (p.kind !== 'smoke' && p.kind !== 'dust') continue;
      const t = p.life / p.maxLife;
      const fadeIn = t < 0.18 ? t / 0.18 : 1;
      const fadeOut = 1 - Math.pow(t, 1.35);
      const alpha = fadeIn * fadeOut;
      const r = p.size + (p.endSize - p.size) * t;
      ctx.save();
      ctx.translate(p.x, p.y);
      if (p.kind === 'smoke') {
        // Pure soft radial mist gradient — ZERO hard edges, ZERO black outline!
        const peak = alpha * 0.36;
        const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
        grad.addColorStop(0, `rgba(${p.color}, ${peak.toFixed(3)})`);
        grad.addColorStop(0.45, `rgba(${p.color}, ${(peak * 0.52).toFixed(3)})`);
        grad.addColorStop(1, `rgba(${p.secondaryColor ?? '90, 0, 18'}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const dGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
        dGrad.addColorStop(0, `rgba(125, 112, 128, ${(alpha * 0.42).toFixed(3)})`);
        dGrad.addColorStop(1, 'rgba(39, 34, 43, 0)');
        ctx.fillStyle = dGrad;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  renderWorld(ctx: CanvasRenderingContext2D): void {
    // 1. Slash streaks & pierce beams
    for (const s of this.slashes) {
      const t = s.life / s.maxLife;
      const alpha = 1 - t;
      const w = s.width * (1 - t * 0.65);
      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0, 1);
      if (s.kind === 'arc') {
        const mx = (s.x1 + s.x2) * 0.5;
        const my = (s.y1 + s.y2) * 0.5 + (s.curveY ?? -48);
        ctx.strokeStyle = '#050408';
        ctx.lineWidth = w + 7;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(s.x1, s.y1);
        ctx.quadraticCurveTo(mx, my, s.x2, s.y2);
        ctx.stroke();

        ctx.strokeStyle = s.color;
        ctx.lineWidth = w;
        ctx.stroke();

        ctx.strokeStyle = '#fff5f5';
        ctx.lineWidth = Math.max(2, w * 0.34);
        ctx.stroke();
      } else {
        ctx.strokeStyle = '#050408';
        ctx.lineWidth = w + 6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(s.x1, s.y1);
        ctx.lineTo(s.x2, s.y2);
        ctx.stroke();

        ctx.strokeStyle = s.color;
        ctx.lineWidth = w;
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1.8, w * 0.38);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3. Blood, shards, sparks, essence orbs
    for (const p of this.particles) {
      if (p.kind === 'smoke' || p.kind === 'dust') continue;
      const t = p.life / p.maxLife;
      ctx.save();
      ctx.translate(p.x, p.y);
      if (p.kind === 'blood') {
        const r = Math.max(1.2, p.size * (1 - t * 0.55));
        ctx.rotate(Math.atan2(p.vy, p.vx));
        ctx.fillStyle = p.color;
        ctx.strokeStyle = '#050408';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 2.1, r * 0.85, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (p.kind === 'shard') {
        ctx.globalAlpha = clamp(1 - t * 0.45, 0, 1);
        ctx.rotate(p.rot);
        const s = p.size;
        ctx.fillStyle = p.color;
        ctx.strokeStyle = '#050408';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(-s * 0.8, -s * 0.3);
        ctx.lineTo(s * 0.2, -s);
        ctx.lineTo(s * 0.9, s * 0.1);
        ctx.lineTo(-s * 0.1, s * 0.85);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = p.secondaryColor ?? '#ff5a1f';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(-s * 0.3, -s * 0.4);
        ctx.lineTo(s * 0.4, s * 0.2);
        ctx.stroke();
      } else if (p.kind === 'spark') {
        ctx.globalAlpha = clamp(1 - t, 0, 1);
        ctx.rotate(Math.atan2(p.vy, p.vx));
        ctx.fillStyle = p.color;
        ctx.strokeStyle = '#050408';
        ctx.lineWidth = 1.4;
        ctx.fillRect(-p.size * 2.6, -p.size * 0.5, p.size * 5.2, p.size);
        ctx.strokeRect(-p.size * 2.6, -p.size * 0.5, p.size * 5.2, p.size);
      } else if (p.kind === 'orb') {
        ctx.globalAlpha = clamp(1 - t * 0.4, 0, 1);
        const r = p.size * (1 - t * 0.35);
        ctx.fillStyle = p.color;
        ctx.strokeStyle = '#050408';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = p.secondaryColor ?? '#fde047';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 4. 4-Point Arcade Cross Hit-Sparks
    for (const sp of this.sparks) {
      const t = sp.life / sp.maxLife;
      const sc = t < 0.35 ? 0.35 + (t / 0.35) * 0.95 : 1.3 + (t - 0.35) * 0.45;
      const alpha = 1 - Math.pow(t, 1.8);
      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.translate(sp.x, sp.y);
      ctx.rotate(sp.rot + t * 0.42);
      ctx.scale(sc, sc);
      const r = sp.size * 0.5;
      const inner = r * 0.2;
      ctx.fillStyle = sp.color;
      ctx.strokeStyle = '#050408';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(inner, -inner);
      ctx.lineTo(r, 0);
      ctx.lineTo(inner, inner);
      ctx.lineTo(0, r);
      ctx.lineTo(-inner, inner);
      ctx.lineTo(-r, 0);
      ctx.lineTo(-inner, -inner);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.62);
      ctx.lineTo(inner * 0.55, -inner * 0.55);
      ctx.lineTo(r * 0.62, 0);
      ctx.lineTo(inner * 0.55, inner * 0.55);
      ctx.lineTo(0, r * 0.62);
      ctx.lineTo(-inner * 0.55, inner * 0.55);
      ctx.lineTo(-r * 0.62, 0);
      ctx.lineTo(-inner * 0.55, -inner * 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 5. Tilted Comic Onomatopoeia Stamps
    for (const st of this.stamps) {
      const t = st.life / st.maxLife;
      const pop = t < 0.16 ? 0.35 + (t / 0.16) * 0.96 : t < 0.3 ? 1.31 - (t - 0.16) * 1.8 : 1.05;
      const alpha = t > 0.72 ? 1 - (t - 0.72) / 0.28 : 1;
      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.translate(st.x, st.y - t * 28);
      ctx.rotate(st.angle);
      ctx.scale(pop * st.scale, pop * st.scale);
      ctx.font = '900 34px "Cinzel", "Noto Sans TC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      // Hard comic drop offset
      ctx.fillStyle = st.strokeColor;
      ctx.strokeStyle = '#050408';
      ctx.lineWidth = 8;
      ctx.strokeText(st.text, 4, 4);
      ctx.fillText(st.text, 4, 4);
      // Foreground ink outline & bold fill
      ctx.strokeStyle = '#050408';
      ctx.lineWidth = 6.5;
      ctx.strokeText(st.text, 0, 0);
      ctx.fillStyle = st.color;
      ctx.fillText(st.text, 0, 0);
      ctx.restore();
    }

    // 6. Floating World-Space Damage Numbers
    for (const f of this.floaters) {
      const t = f.life / f.maxLife;
      const pop = t < 0.15 ? 0.65 + (t / 0.15) * 0.62 : t < 0.3 ? 1.27 - (t - 0.15) * 1.6 : 1.02;
      const alpha = t > 0.65 ? 1 - (t - 0.65) / 0.35 : 1;
      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.translate(f.x, f.y);
      ctx.scale(pop, pop);
      ctx.font = `900 ${f.size}px "Cinzel", "Noto Sans TC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#050408';
      ctx.lineWidth = 6;
      ctx.strokeText(f.text, 0, 0);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, 0, 0);
      ctx.restore();
    }
  }
}
