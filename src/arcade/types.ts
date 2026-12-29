export type HandPose = 'claw_open' | 'fist_grab' | 'finger_crack' | 'guard_cross';

export interface Vec2 {
  x: number;
  y: number;
}

export interface TentacleTarget {
  ctrl1: Vec2;
  ctrl2: Vec2;
  tip: Vec2;
  waveAmp: number;
  waveFreq: number;
  waveSpeed: number;
  phase: number;
  baseRadius: number;
  frontLayer: boolean;
  spiralTarget?: {
    cx: number;
    cy: number;
    radius: number;
    turns: number;
    startFrac: number;
  };
  straightDrill?: boolean;
}

export interface KanekiPose {
  // Root world position (feet ground origin when grounded)
  x: number;
  y: number;
  facing: 1 | -1;
  // Pelvis offset relative to root (x, y)
  pelvisX: number;
  pelvisY: number;
  // Body rotations (radians)
  torsoAngle: number;
  headAngle: number;
  // Mouth open 0..1 (for CHOMP / MORI)
  mouthOpen: number;
  // Foot IK targets relative to root (x, y). y = 0 means strictly pinned to GROUND_Y!
  footLX: number;
  footLY: number;
  footRX: number;
  footRY: number;
  // Arm angles (radians relative to torso/world shoulder)
  armLAngle: number;
  elbowLAngle: number;
  armRAngle: number;
  elbowRAngle: number;
  handL: HandPose;
  handR: HandPose;
  // Overall tuck spin rotation (for aerial somersault)
  bodySpin: number;
  // Squash/stretch around root
  scaleX: number;
  scaleY: number;
  // Tentacles: 0=upper-back, 1=upper-front, 2=lower-back, 3=lower-front
  tentacles: [TentacleTarget, TentacleTarget, TentacleTarget, TentacleTarget];
  // Visual states
  eyeFlare: number;
  smokeIntensity: number;
  shieldDome: number; // 0..1 for kaneki_02 dome
  braidDrill: {
    active: boolean;
    targetX: number;
    targetY: number;
    progress: number;
  };
  jawsFx: {
    active: boolean;
    x: number;
    y: number;
    open: number;
    scale: number;
  };
  isShadowOnly?: boolean;
}

export type EnemyAnimState =
  | 'idle'
  | 'attack_windup'
  | 'attack_swing'
  | 'flinch'
  | 'grabbed_lifted'
  | 'knockback'
  | 'wall_slam'
  | 'dragged'
  | 'airborne'
  | 'impaled_hoist'
  | 'scream'
  | 'dead';

export interface EnemyRenderState {
  id: string;
  slot: 'MELEE' | 'MID' | 'BACK';
  x: number;
  y: number;
  offsetX: number;
  offsetY: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
  animState: EnemyAnimState;
  hitFlash: number;
  alpha: number;
  beamIntensity: number;
  stunned: boolean;
  marked: boolean;
  hpRatio: number;
  shieldActive: boolean;
}

export interface BarrierRenderState {
  x: number;
  y: number;
  hpRatio: number;
  broken: boolean;
  hitFlash: number;
  rattle: number;
}

export interface CameraState {
  x: number;
  y: number;
  zoom: number;
  targetX: number;
  targetY: number;
  targetZoom: number;
  shakeX: number;
  shakeY: number;
  shakeAmp: number;
  shakeDecay: number;
}

export type CrtMode = 'strong' | 'light';

export interface AfterimageSnapshot {
  pose: KanekiPose;
  life: number;
  maxLife: number;
  tint: string;
}

export interface WallCrater {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  size: number;
}

export interface GroundTargetInfo {
  slot: 'BARRIER' | 'MELEE' | 'MID' | 'BACK';
  x: number;
  valid: boolean;
  selected: boolean;
  isDevour?: boolean;
  isLeap?: boolean;
  isPull?: boolean;
  isMoriReady?: boolean;
}

export interface RedStainInfo {
  active: boolean;
  fromX: number;
  toX: number;
  color: string;
}

export interface TrajectoryArcInfo {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  overhead: boolean;
  color: string;
}

export interface StageOverlayState {
  targets: GroundTargetInfo[];
  redStain: RedStainInfo | null;
  arcs: TrajectoryArcInfo[];
  hyperBackdrop: number; // 0..1 intensity
  hyperColor: string;
  invertFlash: number; // 0..1
  chromaSplit: number; // px RGB shift
  screenTint: { color: string; alpha: number } | null;
  showBlueprint: boolean;
}
