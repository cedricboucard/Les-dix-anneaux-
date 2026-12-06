import { RingSoundEngine } from './audio';
import {
  AURA_PALETTES,
  type AmbientMote,
  type AuraMode,
  type ControlMode,
  type GridRipple,
  type HandTrackingInput,
  type IncomingProjectile,
  type Particle,
  type RGBColor,
  type RingEntity,
  type Shockwave,
  type SimulationConfig,
  type SimulationTelemetry,
  type TrainingTarget,
} from './types';

const RING_COUNT = 10;
const MAX_PARTICLES = 420;
const TRAIL_LENGTH = 15;
const TARGET_DESIRED_COUNT = 5;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lerpColor(a: RGBColor, b: RGBColor, t: number): RGBColor {
  return {
    r: lerp(a.r, b.r, t),
    g: lerp(a.g, b.g, t),
    b: lerp(a.b, b.b, t),
  };
}

export class TenRingsEngine {
  public width: number;
  public height: number;
  public time = 0;

  // Cursor / focal point state
  public anchorX: number;
  public anchorY: number;
  public targetAnchorX: number;
  public targetAnchorY: number;
  public anchorVx = 0;
  public anchorVy = 0;

  // Input states
  public leftMouseDown = false;
  public rightMouseDown = false;
  public spaceDown = false;
  private leftDownTime = 0;
  private leftDownX = 0;
  private leftDownY = 0;
  private whipEngaged = false;

  // Hand tracking override
  public handInput: HandTrackingInput = {
    active: false,
    detected: false,
    x: 0.5,
    y: 0.5,
    gesture: 'none',
  };
  private prevHandGesture: HandTrackingInput['gesture'] = 'none';
  private handFlickCooldown = 0;

  // Config & smooth color blend (0 = shang-chi, 1 = wenwu)
  public config: SimulationConfig = {
    aura: 'shang-chi',
    targetsEnabled: true,
    projectilesEnabled: false,
    soundEnabled: true,
  };
  public auraBlend = 0;

  // Orbit & Shield parameters
  public orbitRadius = 116;
  public targetOrbitRadius = 116;
  public shieldStrength = 0; // 0..1 smooth activation
  public shieldSpinAngle = 0;
  public shieldDeflectFlash = 0;
  public screenShake = 0;

  // Entities
  public rings: RingEntity[] = [];
  public particles: Particle[] = [];
  public shockwaves: Shockwave[] = [];
  public targets: TrainingTarget[] = [];
  public projectiles: IncomingProjectile[] = [];
  public ambientMotes: AmbientMote[] = [];
  public gridRipples: GridRipple[] = [];

  // Counters & trackers
  private nextRingLaunchIdx = 0;
  private nextTargetId = 1;
  private nextProjectileId = 1;
  private targetSpawnTimer = 0;
  private projectileSpawnTimer = 1.0;
  public targetsDestroyed = 0;
  public projectilesDeflected = 0;

  public sound = new RingSoundEngine();

  constructor(width: number, height: number) {
    this.width = Math.max(320, width);
    this.height = Math.max(320, height);
    this.anchorX = this.width * 0.55;
    this.anchorY = this.height * 0.5;
    this.targetAnchorX = this.anchorX;
    this.targetAnchorY = this.anchorY;

    this.initRings();
    this.initAmbientMotes();
    this.spawnInitialTargets();
  }

  private initRings(): void {
    this.rings = [];
    for (let i = 0; i < RING_COUNT; i++) {
      const orbitGroup: 0 | 1 = i < 5 ? 0 : 1;
      const orbitIndex = i % 5;
      const angle = (orbitIndex / 5) * Math.PI * 2 + orbitGroup * 0.62;
      const x = this.anchorX + Math.cos(angle) * this.orbitRadius;
      const y = this.anchorY + Math.sin(angle) * this.orbitRadius * 0.5;

      this.rings.push({
        id: i,
        x,
        y,
        vx: 0,
        vy: 0,
        z: Math.sin(angle),
        orbitGroup,
        orbitIndex,
        orbitPhaseOffset: (orbitIndex / 5) * Math.PI * 2 + orbitGroup * Math.PI * 0.35,
        radius: 17,
        spinAngle: i * 0.9,
        tiltAngle: orbitGroup === 0 ? 0.48 : -0.48,
        foreshorten: 0.72,
        state: 'orbit',
        launchTargetX: x,
        launchTargetY: y,
        launchOriginX: x,
        launchOriginY: y,
        launchElapsed: 0,
        launchCurveSign: i % 2 === 0 ? 1 : -1,
        impactFlash: 0,
        energyCharge: 0.35,
        trail: [],
      });
    }
  }

  private initAmbientMotes(): void {
    this.ambientMotes = [];
    const count = 48;
    for (let i = 0; i < count; i++) {
      this.ambientMotes.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        vx: (Math.random() - 0.5) * 14,
        vy: -5 - Math.random() * 14,
        size: 1.1 + Math.random() * 2.2,
        alpha: 0.16 + Math.random() * 0.4,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  private spawnInitialTargets(): void {
    this.targets = [];
    if (!this.config.targetsEnabled) return;
    for (let i = 0; i < TARGET_DESIRED_COUNT; i++) {
      this.spawnTarget(true);
    }
  }

  public resize(width: number, height: number): void {
    this.width = Math.max(320, width);
    this.height = Math.max(320, height);
    this.targetAnchorX = clamp(this.targetAnchorX, 40, this.width - 40);
    this.targetAnchorY = clamp(this.targetAnchorY, 40, this.height - 40);
  }

  public setConfig(partial: Partial<SimulationConfig>): void {
    const prevAura = this.config.aura;
    const prevTargets = this.config.targetsEnabled;
    const prevProjectiles = this.config.projectilesEnabled;

    this.config = { ...this.config, ...partial };
    this.sound.setEnabled(this.config.soundEnabled);

    if (partial.aura && partial.aura !== prevAura) {
      this.sound.playAuraSwitch(partial.aura);
      // Emit a resonant aura-shift wave from the cursor
      const colors = this.getInterpolatedColors(partial.aura === 'wenwu' ? 1 : 0);
      this.spawnShockwave(this.anchorX, this.anchorY, 210, colors.primary, 2.5, 0.55);
      this.spawnGridRipple(this.anchorX, this.anchorY, 320, 1.0);
    }

    if (partial.targetsEnabled !== undefined && partial.targetsEnabled !== prevTargets) {
      if (partial.targetsEnabled) {
        this.spawnInitialTargets();
      } else {
        this.targets = [];
      }
    }

    if (
      partial.projectilesEnabled !== undefined &&
      partial.projectilesEnabled !== prevProjectiles
    ) {
      if (!partial.projectilesEnabled) {
        this.projectiles = [];
      } else {
        this.projectileSpawnTimer = 0.35;
      }
    }
  }

  public getInterpolatedColors(overrideBlend?: number): {
    primary: RGBColor;
    secondary: RGBColor;
    core: RGBColor;
    metalTint: RGBColor;
    mist: RGBColor;
  } {
    const b = overrideBlend !== undefined ? overrideBlend : this.auraBlend;
    const sc = AURA_PALETTES['shang-chi'];
    const ww = AURA_PALETTES.wenwu;
    return {
      primary: lerpColor(sc.primary, ww.primary, b),
      secondary: lerpColor(sc.secondary, ww.secondary, b),
      core: lerpColor(sc.core, ww.core, b),
      metalTint: lerpColor(sc.metalTint, ww.metalTint, b),
      mist: lerpColor(sc.mist, ww.mist, b),
    };
  }

  public setPointerPosition(x: number, y: number): void {
    if (this.handInput.active && this.handInput.detected) return;
    this.targetAnchorX = clamp(x, 0, this.width);
    this.targetAnchorY = clamp(y, 0, this.height);

    if (this.leftMouseDown && !this.whipEngaged) {
      const dist = Math.hypot(x - this.leftDownX, y - this.leftDownY);
      if (dist > 16) {
        this.whipEngaged = true;
      }
    }
  }

  public onPointerDown(button: number, x: number, y: number): void {
    this.targetAnchorX = clamp(x, 0, this.width);
    this.targetAnchorY = clamp(y, 0, this.height);

    if (button === 0) {
      this.leftMouseDown = true;
      this.leftDownTime = this.time;
      this.leftDownX = x;
      this.leftDownY = y;
      this.whipEngaged = false;

      // Immediate zero-latency sequential ring projection unless shield is held
      if (!this.isShieldActive()) {
        this.launchNextRing(x, y);
      }
    } else if (button === 2) {
      this.rightMouseDown = true;
      this.sound.playShieldDeploy(this.config.aura);
    }
  }

  public onPointerUp(button: number): void {
    if (button === 0) {
      this.leftMouseDown = false;
      this.whipEngaged = false;
    } else if (button === 2) {
      this.rightMouseDown = false;
    }
  }

  public onKeyDown(code: string): void {
    if (code === 'Space') {
      if (!this.spaceDown) {
        this.spaceDown = true;
        this.sound.playShieldDeploy(this.config.aura);
      }
    }
  }

  public onKeyUp(code: string): void {
    if (code === 'Space') {
      this.spaceDown = false;
    }
  }

  public onWheel(deltaY: number): void {
    const step = deltaY > 0 ? 12 : -12;
    this.targetOrbitRadius = clamp(this.targetOrbitRadius + step, 56, 230);
  }

  public updateHandInput(input: HandTrackingInput): void {
    this.handInput = input;
    if (input.active && input.detected) {
      const hx = clamp(input.x * this.width, 20, this.width - 20);
      const hy = clamp(input.y * this.height, 20, this.height - 20);
      this.targetAnchorX = hx;
      this.targetAnchorY = hy;

      if (input.gesture === 'fist' && this.prevHandGesture !== 'fist') {
        this.sound.playShieldDeploy(this.config.aura);
      }

      // Opening from a fist or brisk flick while open launches a ring forward
      if (
        this.prevHandGesture === 'fist' &&
        input.gesture === 'open' &&
        this.handFlickCooldown <= 0
      ) {
        const dirX = this.anchorVx * 0.25;
        const dirY = this.anchorVy * 0.25;
        const mag = Math.hypot(dirX, dirY);
        const tx =
          mag > 40
            ? clamp(this.anchorX + (dirX / mag) * 260, 40, this.width - 40)
            : clamp(this.anchorX + 200, 40, this.width - 40);
        const ty =
          mag > 40
            ? clamp(this.anchorY + (dirY / mag) * 260, 40, this.height - 40)
            : this.anchorY;
        this.launchNextRing(tx, ty);
        this.launchNextRing(tx, ty);
        this.handFlickCooldown = 0.25;
      }

      this.prevHandGesture = input.gesture;
    } else {
      this.prevHandGesture = 'none';
    }
  }

  public isShieldActive(): boolean {
    if (this.handInput.active && this.handInput.detected && this.handInput.gesture === 'fist') {
      return true;
    }
    return this.rightMouseDown || this.spaceDown;
  }

  public isWhipActive(): boolean {
    if (this.isShieldActive()) return false;
    if (this.handInput.active && this.handInput.detected && this.handInput.gesture === 'pinch') {
      return true;
    }
    if (!this.leftMouseDown) return false;
    return this.whipEngaged || this.time - this.leftDownTime > 0.19;
  }

  public getActiveControlMode(): ControlMode {
    if (this.isShieldActive()) return 'shield';
    if (this.isWhipActive()) return 'whip';
    if (this.rings.some((r) => r.state === 'launching' || r.state === 'returning')) {
      return 'launch';
    }
    return 'orbit';
  }

  public launchNextRing(targetX: number, targetY: number): void {
    // Pick next available ring in sequence (prefer orbit/returning rings)
    let chosen: RingEntity | null = null;
    for (let offset = 0; offset < RING_COUNT; offset++) {
      const idx = (this.nextRingLaunchIdx + offset) % RING_COUNT;
      const candidate = this.rings[idx];
      if (candidate.state !== 'launching') {
        chosen = candidate;
        this.nextRingLaunchIdx = (idx + 1) % RING_COUNT;
        break;
      }
    }
    if (!chosen) {
      chosen = this.rings[this.nextRingLaunchIdx];
      this.nextRingLaunchIdx = (this.nextRingLaunchIdx + 1) % RING_COUNT;
    }

    // If user clicks right on top of the anchor (stationary click), project toward nearest target or forward
    let tx = targetX;
    let ty = targetY;
    const distToAnchor = Math.hypot(tx - this.anchorX, ty - this.anchorY);
    if (distToAnchor < 65) {
      // Aim at nearest training target if available, else project outward along ring angle
      const nearest = this.findNearestTarget(this.anchorX, this.anchorY);
      if (nearest) {
        tx = nearest.x;
        ty = nearest.y;
      } else {
        const angle = Math.atan2(chosen.y - this.anchorY, chosen.x - this.anchorX);
        tx = clamp(this.anchorX + Math.cos(angle) * 280, 40, this.width - 40);
        ty = clamp(this.anchorY + Math.sin(angle) * 280, 40, this.height - 40);
      }
    }

    chosen.state = 'launching';
    chosen.launchOriginX = chosen.x;
    chosen.launchOriginY = chosen.y;
    chosen.launchTargetX = tx;
    chosen.launchTargetY = ty;
    chosen.launchElapsed = 0;
    chosen.launchCurveSign = chosen.id % 2 === 0 ? 1 : -1;
    chosen.energyCharge = 1.0;

    // Initial explosive impulse toward target
    const dx = tx - chosen.x;
    const dy = ty - chosen.y;
    const dist = Math.max(1, Math.hypot(dx, dy));
    const isWenwu = this.config.aura === 'wenwu';
    const launchSpeed = isWenwu ? 1950 : 1580;

    chosen.vx = (dx / dist) * launchSpeed;
    chosen.vy = (dy / dist) * launchSpeed;

    const colors = this.getInterpolatedColors();
    this.emitParticles(chosen.x, chosen.y, 8, colors.primary, 160, 'spark');
    this.sound.playLaunch(this.config.aura);
  }

  private findNearestTarget(x: number, y: number): TrainingTarget | null {
    let best: TrainingTarget | null = null;
    let bestDist = Infinity;
    for (const t of this.targets) {
      const d = Math.hypot(t.x - x, t.y - y);
      if (d < bestDist) {
        bestDist = d;
        best = t;
      }
    }
    return best;
  }

  public step(rawDt: number): void {
    const dt = clamp(rawDt, 0.001, 0.033);
    this.time += dt;
    this.handFlickCooldown = Math.max(0, this.handFlickCooldown - dt);

    // Smooth aura color transition
    const targetAuraBlend = this.config.aura === 'wenwu' ? 1 : 0;
    this.auraBlend = lerp(this.auraBlend, targetAuraBlend, clamp(dt * 7.5, 0, 1));

    // Smooth orbit radius
    this.orbitRadius = lerp(this.orbitRadius, this.targetOrbitRadius, clamp(dt * 10, 0, 1));

    // Smooth anchor tracking with velocity estimation
    const prevAnchorX = this.anchorX;
    const prevAnchorY = this.anchorY;
    const anchorFollow = this.handInput.active && this.handInput.detected ? 14 : 26;
    this.anchorX = lerp(this.anchorX, this.targetAnchorX, clamp(dt * anchorFollow, 0, 1));
    this.anchorY = lerp(this.anchorY, this.targetAnchorY, clamp(dt * anchorFollow, 0, 1));
    this.anchorVx = (this.anchorX - prevAnchorX) / dt;
    this.anchorVy = (this.anchorY - prevAnchorY) / dt;

    // Decay screen shake & shield flash
    this.screenShake = Math.max(0, this.screenShake - dt * 28);
    this.shieldDeflectFlash = Math.max(0, this.shieldDeflectFlash - dt * 3.8);

    const shieldActive = this.isShieldActive();
    const whipActive = this.isWhipActive();

    // Update shield field state
    this.shieldStrength = lerp(
      this.shieldStrength,
      shieldActive ? 1 : 0,
      clamp(dt * (shieldActive ? 11 : 7), 0, 1)
    );
    const shieldSpinRate = lerp(10.5, 15.5, this.auraBlend);
    this.shieldSpinAngle += dt * (shieldActive ? shieldSpinRate : 2.5);

    this.updateRings(dt, shieldActive, whipActive);
    this.updateTargets(dt);
    this.updateProjectiles(dt, shieldActive);
    this.updateParticles(dt);
    this.updateShockwaves(dt);
    this.updateGridRipples(dt);
    this.updateAmbientMotes(dt);
  }

  private updateRings(dt: number, shieldActive: boolean, whipActive: boolean): void {
    const colors = this.getInterpolatedColors();
    const isWenwuBlend = this.auraBlend;

    // Physics personality: Shang-Chi = fluid, organic; Wenwu = sharp, high-tension
    const orbitSpringK = lerp(108, 185, isWenwuBlend);
    const orbitDamping = lerp(0.875, 0.825, isWenwuBlend);
    const orbitAngularSpeed = lerp(2.25, 3.15, isWenwuBlend);

    const shieldRadius = clamp(this.orbitRadius * 0.76, 68, 118);

    for (let i = 0; i < RING_COUNT; i++) {
      const ring = this.rings[i];
      ring.impactFlash = Math.max(0, ring.impactFlash - dt * 3.2);

      // Mode state transitions
      if (shieldActive) {
        ring.state = 'shield';
      } else if (whipActive) {
        if (ring.state !== 'launching') {
          ring.state = 'whip';
        }
      } else if (ring.state === 'shield' || ring.state === 'whip') {
        ring.state = 'orbit';
      }

      if (ring.state === 'shield') {
        // Tight rotating formation around cursor
        const angle = this.shieldSpinAngle + (i / RING_COUNT) * Math.PI * 2;
        const pulse = Math.sin(this.time * 12 + i * 0.8) * 3.5;
        const tx = this.anchorX + Math.cos(angle) * (shieldRadius + pulse);
        const ty = this.anchorY + Math.sin(angle) * (shieldRadius + pulse);

        const k = lerp(240, 320, isWenwuBlend);
        ring.vx += (tx - ring.x) * k * dt;
        ring.vy += (ty - ring.y) * k * dt;
        const damp = Math.pow(0.76, dt * 60);
        ring.vx *= damp;
        ring.vy *= damp;

        ring.z = 0.5 + 0.3 * Math.sin(angle * 2);
        ring.tiltAngle = angle + Math.PI / 2;
        ring.foreshorten = lerp(ring.foreshorten, 0.52, clamp(dt * 10, 0, 1));
        ring.spinAngle += dt * lerp(14, 20, isWenwuBlend);
        ring.energyCharge = lerp(ring.energyCharge, 1.0, clamp(dt * 10, 0, 1));
      } else if (ring.state === 'whip') {
        // Articulated chain whip behind cursor
        const segmentLen = lerp(28, 32, isWenwuBlend);
        let leaderX: number;
        let leaderY: number;

        if (i === 0) {
          leaderX = this.anchorX;
          leaderY = this.anchorY;
          const k = lerp(220, 295, isWenwuBlend);
          ring.vx += (leaderX - ring.x) * k * dt;
          ring.vy += (leaderY - ring.y) * k * dt;
        } else {
          const prev = this.rings[i - 1];
          const dx = prev.x - ring.x;
          const dy = prev.y - ring.y;
          const dist = Math.max(0.001, Math.hypot(dx, dy));

          // Target point trailing behind previous ring
          const desiredX = prev.x - (dx / dist) * segmentLen;
          const desiredY = prev.y - (dy / dist) * segmentLen;

          // Subtle sinusoidal wave traveling down the whip
          const perpX = -dy / dist;
          const perpY = dx / dist;
          const waveAmp = lerp(7.5, 4.0, isWenwuBlend) * (i / RING_COUNT);
          const wave = Math.sin(this.time * 13 - i * 0.72) * waveAmp;

          const k = lerp(195, 275, isWenwuBlend) * (1 + i * 0.045);
          ring.vx += (desiredX + perpX * wave - ring.x) * k * dt;
          ring.vy += (desiredY + perpY * wave - ring.y) * k * dt;

          // Hard distance limit so the chain stays cohesive when whipping fast
          if (dist > segmentLen * 1.95) {
            const pull = (dist - segmentLen * 1.95) * 0.55;
            ring.x += (dx / dist) * pull;
            ring.y += (dy / dist) * pull;
          }
        }

        const damp = Math.pow(lerp(0.84, 0.80, isWenwuBlend), dt * 60);
        ring.vx *= damp;
        ring.vy *= damp;

        const speed = Math.hypot(ring.vx, ring.vy);
        ring.z = 0.25 + (1 - i / RING_COUNT) * 0.4;
        ring.tiltAngle = Math.atan2(ring.vy, ring.vx);
        ring.foreshorten = lerp(
          ring.foreshorten,
          clamp(0.45 + (speed / 2200) * 0.45, 0.45, 0.92),
          clamp(dt * 12, 0, 1)
        );
        ring.spinAngle += dt * (6 + speed * 0.015);
        ring.energyCharge = lerp(
          ring.energyCharge,
          clamp(0.55 + speed / 1200, 0.55, 1.0),
          clamp(dt * 8, 0, 1)
        );
      } else if (ring.state === 'launching') {
        // High-speed guided strike toward clicked target
        ring.launchElapsed += dt;
        const dx = ring.launchTargetX - ring.x;
        const dy = ring.launchTargetY - ring.y;
        const dist = Math.hypot(dx, dy);

        const maxSpeed = lerp(1750, 2200, isWenwuBlend);
        const steering = lerp(28, 38, isWenwuBlend);
        if (dist > 1) {
          const desiredVx = (dx / dist) * maxSpeed;
          const desiredVy = (dy / dist) * maxSpeed;
          ring.vx = lerp(ring.vx, desiredVx, clamp(dt * steering, 0, 1));
          ring.vy = lerp(ring.vy, desiredVy, clamp(dt * steering, 0, 1));
        }

        ring.z = 0.85;
        ring.tiltAngle = Math.atan2(ring.vy, ring.vx);
        ring.foreshorten = 0.42;
        ring.spinAngle += dt * 26;
        ring.energyCharge = 1.0;

        // Reached impact point or timed out -> detonate shockwave and boomerang back
        if (dist < 34 || ring.launchElapsed > 0.65) {
          this.triggerRingImpact(ring, ring.launchTargetX, ring.launchTargetY, 1.0);
          ring.state = 'returning';
          ring.launchElapsed = 0;

          // Boomerang outward curve kick perpendicular to return vector
          const retDx = this.anchorX - ring.x;
          const retDy = this.anchorY - ring.y;
          const retDist = Math.max(1, Math.hypot(retDx, retDy));
          const perpX = (-retDy / retDist) * ring.launchCurveSign;
          const perpY = (retDx / retDist) * ring.launchCurveSign;
          const kick = lerp(420, 560, isWenwuBlend);
          ring.vx = (retDx / retDist) * 260 + perpX * kick;
          ring.vy = (retDy / retDist) * 260 + perpY * kick;
        }
      } else if (ring.state === 'returning') {
        // Smooth curved boomerang arc back into orbit
        ring.launchElapsed += dt;
        const { tx, ty, z } = this.computeOrbitPosition(ring, orbitAngularSpeed);
        const dx = tx - ring.x;
        const dy = ty - ring.y;
        const dist = Math.hypot(dx, dy);

        const k = lerp(125, 190, isWenwuBlend);
        ring.vx += dx * k * dt;
        ring.vy += dy * k * dt;

        // Subtle tangential curve on boomerang return
        const perpX = (-dy / Math.max(1, dist)) * ring.launchCurveSign;
        const perpY = (dx / Math.max(1, dist)) * ring.launchCurveSign;
        const curveForce = clamp(dist / 360, 0, 1) * lerp(240, 150, isWenwuBlend);
        ring.vx += perpX * curveForce * dt;
        ring.vy += perpY * curveForce * dt;

        const damp = Math.pow(0.86, dt * 60);
        ring.vx *= damp;
        ring.vy *= damp;

        ring.z = lerp(ring.z, z, clamp(dt * 6, 0, 1));
        ring.tiltAngle = Math.atan2(ring.vy, ring.vx);
        ring.foreshorten = lerp(ring.foreshorten, 0.62, clamp(dt * 8, 0, 1));
        ring.spinAngle += dt * 16;
        ring.energyCharge = lerp(ring.energyCharge, 0.72, clamp(dt * 4, 0, 1));

        if (dist < 42 || ring.launchElapsed > 1.3) {
          ring.state = 'orbit';
        }
      } else {
        // Default Orbit mode: two inclined ellipses + organic oscillation
        const { tx, ty, z, tilt } = this.computeOrbitPosition(ring, orbitAngularSpeed);

        ring.vx += (tx - ring.x) * orbitSpringK * dt;
        ring.vy += (ty - ring.y) * orbitSpringK * dt;

        const damp = Math.pow(orbitDamping, dt * 60);
        ring.vx *= damp;
        ring.vy *= damp;

        ring.z = lerp(ring.z, z, clamp(dt * 12, 0, 1));
        ring.tiltAngle = tilt;
        ring.foreshorten = lerp(
          ring.foreshorten,
          0.56 + Math.abs(z) * 0.28,
          clamp(dt * 8, 0, 1)
        );
        ring.spinAngle += dt * (ring.orbitGroup === 0 ? 4.2 : -4.2);
        ring.energyCharge = lerp(ring.energyCharge, 0.45, clamp(dt * 5, 0, 1));
      }

      // Integrate velocity
      ring.x += ring.vx * dt;
      ring.y += ring.vy * dt;

      const speed = Math.hypot(ring.vx, ring.vy);

      // Record trail
      ring.trail.unshift({
        x: ring.x,
        y: ring.y,
        speed,
        tilt: ring.tiltAngle,
      });
      if (ring.trail.length > TRAIL_LENGTH) {
        ring.trail.pop();
      }

      // Emit velocity-driven trail particles
      const emitThreshold = ring.state === 'launching' ? 220 : 480;
      if (speed > emitThreshold && Math.random() < clamp((speed - emitThreshold) / 1400, 0.12, 0.85)) {
        const pColor = Math.random() < 0.35 ? colors.core : colors.primary;
        this.particles.push({
          x: ring.x + (Math.random() - 0.5) * 10,
          y: ring.y + (Math.random() - 0.5) * 10,
          vx: -ring.vx * 0.08 + (Math.random() - 0.5) * 65,
          vy: -ring.vy * 0.08 + (Math.random() - 0.5) * 65,
          life: 0,
          maxLife: 0.28 + Math.random() * 0.32,
          size: ring.state === 'launching' ? 2.4 + Math.random() * 2.2 : 1.5 + Math.random() * 1.8,
          color: pColor,
          kind: Math.random() < 0.65 ? 'spark' : 'ember',
          drag: 0.94,
        });
      }
    }
  }

  private computeOrbitPosition(
    ring: RingEntity,
    angularSpeed: number
  ): { tx: number; ty: number; z: number; tilt: number } {
    const dir = ring.orbitGroup === 0 ? 1 : -1;
    const theta = this.time * angularSpeed * dir + ring.orbitPhaseOffset;

    // Subtle organic breathing modulation (stronger on Shang-Chi, tighter on Wenwu)
    const organicAmp = lerp(11, 5, this.auraBlend);
    const organicWave =
      Math.sin(this.time * 2.1 + ring.id * 1.3) * organicAmp +
      Math.cos(this.time * 1.35 + ring.orbitGroup * 2.4) * (organicAmp * 0.5);

    const rx = this.orbitRadius + organicWave;
    const ry = rx * 0.43;

    // Inclined ellipse plane (+29 deg for group 0, -29 deg for group 1)
    const inclination =
      (ring.orbitGroup === 0 ? 0.51 : -0.51) + Math.sin(this.time * 0.7) * 0.07;
    const cosI = Math.cos(inclination);
    const sinI = Math.sin(inclination);

    const localX = Math.cos(theta) * rx;
    const localY = Math.sin(theta) * ry;

    const tx = this.anchorX + localX * cosI - localY * sinI;
    const ty = this.anchorY + localX * sinI + localY * cosI;
    const z = Math.sin(theta); // -1 behind cursor, +1 in front of cursor

    return { tx, ty, z, tilt: inclination + Math.cos(theta) * 0.3 };
  }

  private triggerRingImpact(ring: RingEntity, x: number, y: number, strength: number): void {
    const colors = this.getInterpolatedColors();
    ring.impactFlash = 1.0;

    const waveRadius = lerp(95, 130, this.auraBlend) * strength;
    this.spawnShockwave(x, y, waveRadius, colors.primary, 2.8, 0.36);
    this.spawnShockwave(x, y, waveRadius * 0.65, colors.core, 1.6, 0.25);
    this.spawnGridRipple(x, y, waveRadius * 2.2, 0.85 * strength);

    this.emitParticles(x, y, Math.round(18 * strength), colors.primary, 320 * strength, 'spark');
    this.emitParticles(x, y, Math.round(8 * strength), colors.core, 190 * strength, 'ember');

    this.screenShake = Math.min(12, this.screenShake + lerp(3.5, 6.2, this.auraBlend) * strength);
    this.sound.playImpact(this.config.aura, strength);

    // Area-of-effect blast damage against nearby training targets
    if (this.config.targetsEnabled) {
      for (let i = this.targets.length - 1; i >= 0; i--) {
        const target = this.targets[i];
        const dx = target.x - x;
        const dy = target.y - y;
        const dist = Math.hypot(dx, dy);
        if (dist < waveRadius + target.radius) {
          const falloff = 1 - dist / (waveRadius + target.radius);
          const damage = (68 + 42 * this.auraBlend) * falloff * strength;
          this.damageTarget(target, i, damage, (dx / Math.max(1, dist)) * 420, (dy / Math.max(1, dist)) * 420);
        }
      }
    }
  }

  private spawnTarget(initial = false): void {
    const margin = 85;
    // Keep away from the top-left HUD area (approx 320x260) and current cursor
    let x = margin + Math.random() * (this.width - margin * 2);
    let y = margin + Math.random() * (this.height - margin * 2);

    for (let tries = 0; tries < 14; tries++) {
      const candidateX = margin + Math.random() * (this.width - margin * 2);
      const candidateY = margin + Math.random() * (this.height - margin * 2);
      const inHud = candidateX < 340 && candidateY < 290;
      const tooCloseCursor = Math.hypot(candidateX - this.anchorX, candidateY - this.anchorY) < 165;
      const tooCloseOther = this.targets.some(
        (t) => Math.hypot(t.x - candidateX, t.y - candidateY) < 105
      );
      if (!inHud && !tooCloseCursor && !tooCloseOther) {
        x = candidateX;
        y = candidateY;
        break;
      }
    }

    const kind: 'orb' | 'sentinel' = Math.random() < 0.45 ? 'sentinel' : 'orb';
    const maxHp = kind === 'sentinel' ? 120 : 85;
    const radius = kind === 'sentinel' ? 28 : 23;

    this.targets.push({
      id: this.nextTargetId++,
      x,
      y,
      vx: (Math.random() - 0.5) * 42,
      vy: (Math.random() - 0.5) * 42,
      radius,
      hp: maxHp,
      maxHp,
      rotation: Math.random() * Math.PI * 2,
      hitFlash: 0,
      spawnScale: initial ? 1 : 0.05,
      orbitRingAngle: Math.random() * Math.PI * 2,
      kind,
    });
  }

  private updateTargets(dt: number): void {
    if (!this.config.targetsEnabled) return;

    // Respawn missing training targets
    if (this.targets.length < TARGET_DESIRED_COUNT) {
      this.targetSpawnTimer += dt;
      if (this.targetSpawnTimer >= 1.25) {
        this.targetSpawnTimer = 0;
        this.spawnTarget(false);
      }
    }

    for (let i = this.targets.length - 1; i >= 0; i--) {
      const t = this.targets[i];
      t.spawnScale = lerp(t.spawnScale, 1, clamp(dt * 6, 0, 1));
      t.hitFlash = Math.max(0, t.hitFlash - dt * 4.5);
      t.rotation += dt * 0.85;
      t.orbitRingAngle += dt * (t.kind === 'sentinel' ? 1.8 : -1.4);

      // Gentle ambient hover drift
      t.vx += Math.cos(this.time * 0.9 + t.id * 1.7) * 14 * dt;
      t.vy += Math.sin(this.time * 1.1 + t.id * 2.1) * 14 * dt;

      // Damping
      const damp = Math.pow(0.965, dt * 60);
      t.vx *= damp;
      t.vy *= damp;

      t.x += t.vx * dt;
      t.y += t.vy * dt;

      // Soft boundary bounce + keep clear of top-left HUD zone
      const pad = t.radius + 32;
      if (t.x < pad) {
        t.x = pad;
        t.vx = Math.abs(t.vx) * 0.8;
      } else if (t.x > this.width - pad) {
        t.x = this.width - pad;
        t.vx = -Math.abs(t.vx) * 0.8;
      }
      if (t.y < pad) {
        t.y = pad;
        t.vy = Math.abs(t.vy) * 0.8;
      } else if (t.y > this.height - pad) {
        t.y = this.height - pad;
        t.vy = -Math.abs(t.vy) * 0.8;
      }

      if (t.x < 330 && t.y < 270) {
        t.vx += 110 * dt;
        t.vy += 85 * dt;
      }

      // Check collisions with each of the 10 rings
      for (let rIdx = 0; rIdx < RING_COUNT; rIdx++) {
        const ring = this.rings[rIdx];
        const dx = t.x - ring.x;
        const dy = t.y - ring.y;
        const dist = Math.hypot(dx, dy);
        const minDist = t.radius + ring.radius;

        if (dist < minDist) {
          const relVx = ring.vx - t.vx;
          const relVy = ring.vy - t.vy;
          const impactSpeed = Math.hypot(relVx, relVy);

          const nx = dx / Math.max(0.001, dist);
          const ny = dy / Math.max(0.001, dist);

          // Separate overlap gently
          t.x += nx * (minDist - dist) * 0.45;
          t.y += ny * (minDist - dist) * 0.45;

          // Impact velocity calculation
          if (impactSpeed > 180) {
            const modeMultiplier =
              ring.state === 'launching' ? 1.55 : ring.state === 'whip' ? 1.35 : 0.72;
            const damage = clamp((impactSpeed / 12) * modeMultiplier, 12, 160);
            const knockback = clamp(impactSpeed * 0.55, 160, 760);

            ring.impactFlash = 1.0;

            if (ring.state === 'launching') {
              // Direct hit while launching triggers full shockwave and boomerang return
              this.triggerRingImpact(ring, t.x, t.y, 1.15);
              ring.state = 'returning';
              ring.launchElapsed = 0;
              ring.vx = -ring.vx * 0.25 + ny * 380 * ring.launchCurveSign;
              ring.vy = -ring.vy * 0.25 - nx * 380 * ring.launchCurveSign;
            } else {
              const colors = this.getInterpolatedColors();
              this.emitParticles(
                ring.x + nx * ring.radius,
                ring.y + ny * ring.radius,
                10,
                colors.primary,
                240,
                'spark'
              );
              if (impactSpeed > 520) {
                this.spawnShockwave(t.x, t.y, 75, colors.primary, 2.0, 0.26);
                this.sound.playImpact(this.config.aura, clamp(impactSpeed / 1100, 0.4, 1.1));
                this.screenShake = Math.min(9, this.screenShake + 2.8);
              }
            }

            const destroyed = this.damageTarget(t, i, damage, nx * knockback, ny * knockback);
            if (destroyed) break;
          }
        }
      }
    }
  }

  private damageTarget(
    target: TrainingTarget,
    index: number,
    damage: number,
    impulseX: number,
    impulseY: number
  ): boolean {
    target.hp -= damage;
    target.hitFlash = 1.0;
    target.vx += impulseX;
    target.vy += impulseY;

    if (target.hp <= 0) {
      const colors = this.getInterpolatedColors();
      this.targetsDestroyed += 1;

      // Explosive destruction burst
      this.spawnShockwave(target.x, target.y, 138, colors.primary, 3.2, 0.44);
      this.spawnShockwave(target.x, target.y, 88, colors.core, 2.0, 0.3);
      this.spawnGridRipple(target.x, target.y, 260, 1.1);

      this.emitParticles(target.x, target.y, 28, colors.primary, 420, 'spark');
      this.emitParticles(target.x, target.y, 14, colors.core, 260, 'shard');
      this.emitParticles(target.x, target.y, 10, colors.secondary, 160, 'mist');

      this.screenShake = Math.min(13, this.screenShake + lerp(5.5, 8.2, this.auraBlend));
      this.sound.playTargetDestroy(this.config.aura);

      this.targets.splice(index, 1);
      return true;
    }

    return false;
  }

  private spawnProjectile(): void {
    // Pick a random screen edge
    const edge = Math.floor(Math.random() * 4);
    let x = 0;
    let y = 0;
    if (edge === 0) {
      x = Math.random() * this.width;
      y = -18;
    } else if (edge === 1) {
      x = this.width + 18;
      y = Math.random() * this.height;
    } else if (edge === 2) {
      x = Math.random() * this.width;
      y = this.height + 18;
    } else {
      x = -18;
      y = Math.random() * this.height;
    }

    const dx = this.anchorX - x;
    const dy = this.anchorY - y;
    const dist = Math.max(1, Math.hypot(dx, dy));
    const speed = 340 + Math.random() * 170;

    this.projectiles.push({
      id: this.nextProjectileId++,
      x,
      y,
      vx: (dx / dist) * speed,
      vy: (dy / dist) * speed,
      radius: 9,
      deflected: false,
      life: 0,
      trail: [],
    });
  }

  private updateProjectiles(dt: number, shieldActive: boolean): void {
    if (this.config.projectilesEnabled) {
      this.projectileSpawnTimer -= dt;
      if (this.projectileSpawnTimer <= 0 && this.projectiles.length < 10) {
        this.spawnProjectile();
        this.projectileSpawnTimer = 0.95 + Math.random() * 0.7;
      }
    }

    const colors = this.getInterpolatedColors();
    const shieldRadius = clamp(this.orbitRadius * 0.76, 68, 118) + 22;

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      p.trail.unshift({ x: p.x, y: p.y });
      if (p.trail.length > 10) p.trail.pop();

      // Remove when offscreen or expired
      if (
        p.life > 8 ||
        p.x < -80 ||
        p.x > this.width + 80 ||
        p.y < -80 ||
        p.y > this.height + 80
      ) {
        this.projectiles.splice(i, 1);
        continue;
      }

      if (!p.deflected) {
        // Check Shield force-field deflection
        const dx = p.x - this.anchorX;
        const dy = p.y - this.anchorY;
        const dist = Math.hypot(dx, dy);

        if ((shieldActive || this.shieldStrength > 0.35) && dist < shieldRadius + p.radius) {
          const nx = dx / Math.max(0.001, dist);
          const ny = dy / Math.max(0.001, dist);
          const speed = Math.max(760, Math.hypot(p.vx, p.vy) * 2.05);

          p.deflected = true;
          p.vx = nx * speed;
          p.vy = ny * speed;
          p.x = this.anchorX + nx * (shieldRadius + p.radius + 4);
          p.y = this.anchorY + ny * (shieldRadius + p.radius + 4);

          this.projectilesDeflected += 1;
          this.shieldDeflectFlash = 1.0;
          this.screenShake = Math.min(10, this.screenShake + 4.2);

          this.spawnShockwave(p.x, p.y, 78, colors.core, 2.5, 0.3);
          this.spawnGridRipple(p.x, p.y, 175, 0.75);
          this.emitParticles(p.x, p.y, 18, colors.primary, 360, 'spark');
          this.emitParticles(p.x, p.y, 8, colors.core, 220, 'ember');
          this.sound.playDeflect(this.config.aura);
          continue;
        }

        // Check direct interception by a fast-moving ring
        let intercepted = false;
        for (let rIdx = 0; rIdx < RING_COUNT; rIdx++) {
          const ring = this.rings[rIdx];
          const rDist = Math.hypot(p.x - ring.x, p.y - ring.y);
          if (rDist < ring.radius + p.radius + 4) {
            const ringSpeed = Math.hypot(ring.vx, ring.vy);
            if (ringSpeed > 320 || ring.state === 'launching' || ring.state === 'whip') {
              p.deflected = true;
              const angle = Math.atan2(ring.vy || p.y - ring.y, ring.vx || p.x - ring.x);
              p.vx = Math.cos(angle) * 820;
              p.vy = Math.sin(angle) * 820;
              ring.impactFlash = 0.9;
              this.projectilesDeflected += 1;
              this.emitParticles(p.x, p.y, 12, colors.primary, 280, 'spark');
              this.sound.playDeflect(this.config.aura);
              intercepted = true;
              break;
            }
          }
        }
        if (intercepted) continue;

        // Reached unshielded cursor center -> small red ripple dissipate
        if (dist < 18) {
          const crimson: RGBColor = { r: 244, g: 63, b: 94 };
          this.spawnShockwave(p.x, p.y, 58, crimson, 2.0, 0.28);
          this.emitParticles(p.x, p.y, 12, crimson, 190, 'ember');
          this.screenShake = Math.min(7, this.screenShake + 2.5);
          this.projectiles.splice(i, 1);
          continue;
        }
      } else {
        // Deflected projectiles can shatter training targets!
        for (let tIdx = this.targets.length - 1; tIdx >= 0; tIdx--) {
          const target = this.targets[tIdx];
          if (Math.hypot(p.x - target.x, p.y - target.y) < target.radius + p.radius + 6) {
            this.damageTarget(target, tIdx, 95, p.vx * 0.45, p.vy * 0.45);
            this.projectiles.splice(i, 1);
            break;
          }
        }
      }
    }
  }

  private emitParticles(
    x: number,
    y: number,
    count: number,
    color: RGBColor,
    speed: number,
    kind: Particle['kind']
  ): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= MAX_PARTICLES) {
        this.particles.shift();
      }
      const angle = Math.random() * Math.PI * 2;
      const mag = speed * (0.28 + Math.random() * 0.85);
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * mag,
        vy: Math.sin(angle) * mag,
        life: 0,
        maxLife: 0.26 + Math.random() * 0.42,
        size:
          kind === 'mist'
            ? 8 + Math.random() * 14
            : kind === 'shard'
              ? 3.2 + Math.random() * 3.5
              : 1.6 + Math.random() * 2.8,
        color,
        kind,
        drag: kind === 'mist' ? 0.92 : 0.94,
      });
    }
  }

  private spawnShockwave(
    x: number,
    y: number,
    maxRadius: number,
    color: RGBColor,
    lineWidth: number,
    maxLife: number
  ): void {
    this.shockwaves.push({
      x,
      y,
      radius: 10,
      maxRadius,
      life: 0,
      maxLife,
      color,
      lineWidth,
    });
  }

  private spawnGridRipple(x: number, y: number, maxRadius: number, strength: number): void {
    this.gridRipples.push({
      x,
      y,
      radius: 12,
      maxRadius,
      strength,
    });
    if (this.gridRipples.length > 8) {
      this.gridRipples.shift();
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      const damp = Math.pow(p.drag, dt * 60);
      p.vx *= damp;
      p.vy *= damp;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  private updateShockwaves(dt: number): void {
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.life += dt;
      if (s.life >= s.maxLife) {
        this.shockwaves.splice(i, 1);
        continue;
      }
      const t = s.life / s.maxLife;
      const eased = 1 - Math.pow(1 - t, 3);
      s.radius = lerp(10, s.maxRadius, eased);
    }
  }

  private updateGridRipples(dt: number): void {
    for (let i = this.gridRipples.length - 1; i >= 0; i--) {
      const r = this.gridRipples[i];
      r.radius += dt * 440;
      r.strength *= Math.pow(0.93, dt * 60);
      if (r.radius >= r.maxRadius || r.strength < 0.02) {
        this.gridRipples.splice(i, 1);
      }
    }
  }

  private updateAmbientMotes(dt: number): void {
    for (const m of this.ambientMotes) {
      m.x += (m.vx + Math.sin(this.time * 0.6 + m.phase) * 8) * dt;
      m.y += m.vy * dt;
      if (m.y < -10) {
        m.y = this.height + 10;
        m.x = Math.random() * this.width;
      }
      if (m.x < -10) m.x = this.width + 10;
      if (m.x > this.width + 10) m.x = -10;
    }
  }

  public getTelemetry(): SimulationTelemetry {
    let ringsInFlight = 0;
    for (const r of this.rings) {
      if (r.state === 'launching' || r.state === 'returning') {
        ringsInFlight++;
      }
    }
    return {
      activeMode: this.getActiveControlMode(),
      orbitRadius: Math.round(this.orbitRadius),
      targetsDestroyed: this.targetsDestroyed,
      projectilesDeflected: this.projectilesDeflected,
      ringsInFlight,
    };
  }
}
