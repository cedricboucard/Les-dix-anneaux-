export type AuraMode = 'shang-chi' | 'wenwu';

export type ControlMode = 'orbit' | 'shield' | 'launch' | 'whip';

export type RingState = 'orbit' | 'launching' | 'returning' | 'shield' | 'whip';

export interface RGBColor {
  r: number;
  g: number;
  b: number;
}

export interface AuraPalette {
  primary: RGBColor;
  secondary: RGBColor;
  core: RGBColor;
  metalTint: RGBColor;
  mist: RGBColor;
  hexPrimary: string;
  hexSecondary: string;
}

export interface TrailPoint {
  x: number;
  y: number;
  speed: number;
  tilt: number;
}

export interface RingEntity {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  z: number; // -1 (back) to 1 (front) pseudo-depth
  orbitGroup: 0 | 1; // Two inclined elliptical orbits
  orbitIndex: number; // 0..4 within group
  orbitPhaseOffset: number;
  radius: number;
  spinAngle: number;
  tiltAngle: number;
  foreshorten: number; // 0.38..1.0 elliptical perspective ratio
  state: RingState;
  launchTargetX: number;
  launchTargetY: number;
  launchOriginX: number;
  launchOriginY: number;
  launchElapsed: number;
  launchCurveSign: number;
  impactFlash: number;
  energyCharge: number;
  trail: TrailPoint[];
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: RGBColor;
  kind: 'spark' | 'ember' | 'shard' | 'mist';
  drag: number;
}

export interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: RGBColor;
  lineWidth: number;
}

export interface TrainingTarget {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  rotation: number;
  hitFlash: number;
  spawnScale: number;
  orbitRingAngle: number;
  kind: 'orb' | 'sentinel';
}

export interface IncomingProjectile {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  deflected: boolean;
  life: number;
  trail: Array<{ x: number; y: number }>;
}

export interface AmbientMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
}

export interface GridRipple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  strength: number;
}

export interface SimulationConfig {
  aura: AuraMode;
  targetsEnabled: boolean;
  projectilesEnabled: boolean;
  soundEnabled: boolean;
}

export interface SimulationTelemetry {
  activeMode: ControlMode;
  orbitRadius: number;
  targetsDestroyed: number;
  projectilesDeflected: number;
  ringsInFlight: number;
}

export type HandGesture = 'none' | 'open' | 'fist' | 'pinch';

export interface HandTrackingInput {
  active: boolean;
  detected: boolean;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  gesture: HandGesture;
}

export const AURA_PALETTES: Record<AuraMode, AuraPalette> = {
  'shang-chi': {
    primary: { r: 56, g: 189, b: 248 }, // #38bdf8
    secondary: { r: 2, g: 132, b: 199 }, // #0284c7
    core: { r: 224, g: 242, b: 254 }, // #e0f2fe
    metalTint: { r: 148, g: 190, b: 222 },
    mist: { r: 14, g: 76, b: 128 },
    hexPrimary: '#38bdf8',
    hexSecondary: '#0284c7',
  },
  wenwu: {
    primary: { r: 245, g: 158, b: 11 }, // #f59e0b
    secondary: { r: 234, g: 88, b: 12 }, // #ea580c
    core: { r: 254, g: 243, b: 199 }, // #fef3c7
    metalTint: { r: 222, g: 182, b: 128 },
    mist: { r: 138, g: 52, b: 14 },
    hexPrimary: '#f59e0b',
    hexSecondary: '#ea580c',
  },
};
