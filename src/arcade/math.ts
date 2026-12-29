import type { Vec2 } from './types';

export function clamp(val: number, min: number, max: number): number {
  return val < min ? min : val > max ? max : val;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function easeOutCubic(t: number): number {
  const u = 1 - clamp(t, 0, 1);
  return 1 - u * u * u;
}

export function easeInCubic(t: number): number {
  const u = clamp(t, 0, 1);
  return u * u * u;
}

export function easeInOutQuad(t: number): number {
  const u = clamp(t, 0, 1);
  return u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
}

export function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const u = clamp(t, 0, 1);
  return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
}

export function cubicBezierPoint(p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, t: number): Vec2 {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;
  return {
    x: uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x,
    y: uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y
  };
}

/**
 * Analytical 2-Bone IK solver using the Law of Cosines.
 * Returns joint (knee/elbow) and clamped end-effector coordinates.
 * bendDir: +1 bends one side of the hip->target vector, -1 bends the other side.
 */
export function solveTwoBoneIK(
  hipX: number,
  hipY: number,
  targetX: number,
  targetY: number,
  len1: number,
  len2: number,
  bendDir: 1 | -1
): { jointX: number; jointY: number; endX: number; endY: number } {
  const dx = targetX - hipX;
  const dy = targetY - hipY;
  const rawDist = Math.hypot(dx, dy);
  const minDist = Math.abs(len1 - len2) + 0.5;
  const maxDist = len1 + len2 - 0.5;
  const dist = clamp(rawDist, minDist, maxDist);

  const baseAngle = Math.atan2(dy, dx);
  const cosAngle = clamp(
    (len1 * len1 + dist * dist - len2 * len2) / (2 * len1 * dist),
    -1,
    1
  );
  const jointOffset = Math.acos(cosAngle) * bendDir;
  const shoulderAngle = baseAngle + jointOffset;

  const jointX = hipX + Math.cos(shoulderAngle) * len1;
  const jointY = hipY + Math.sin(shoulderAngle) * len1;

  const invRaw = rawDist > 0.0001 ? dist / rawDist : 1;
  const endX = hipX + dx * invRaw;
  const endY = hipY + dy * invRaw;

  return { jointX, jointY, endX, endY };
}

export function seededNoise(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Build a Ben-Day comic halftone dot pattern offscreen canvas.
 */
export function createBenDayPattern(
  ctx: CanvasRenderingContext2D,
  cellSize: number,
  dotRadius: number,
  color: string,
  stagger = true
): CanvasPattern | null {
  const c = document.createElement('canvas');
  c.width = cellSize;
  c.height = stagger ? cellSize * 2 : cellSize;
  const g = c.getContext('2d');
  if (!g) return null;
  g.fillStyle = color;
  g.beginPath();
  g.arc(cellSize * 0.25, cellSize * 0.25, dotRadius, 0, Math.PI * 2);
  g.fill();
  if (stagger) {
    g.beginPath();
    g.arc(cellSize * 0.75, cellSize * 1.25, dotRadius, 0, Math.PI * 2);
    g.fill();
  }
  return ctx.createPattern(c, 'repeat');
}
