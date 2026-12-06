import p5 from 'p5';
import type { TenRingsEngine } from './engine';
import type { RGBColor, RingEntity, SimulationTelemetry, TrainingTarget } from './types';

function rgba(c: RGBColor, a: number): string {
  return `rgba(${Math.round(c.r)}, ${Math.round(c.g)}, ${Math.round(c.b)}, ${a.toFixed(3)})`;
}

function rgb(c: RGBColor): string {
  return `rgb(${Math.round(c.r)}, ${Math.round(c.g)}, ${Math.round(c.b)})`;
}

export interface RendererOptions {
  engine: TenRingsEngine;
  onTelemetry: (telemetry: SimulationTelemetry) => void;
}

/**
 * Creates a p5.js instance-mode sketch for rendering the Ten Rings simulation
 * at 60 FPS with HTML5 Canvas 2D shadowBlur, additive ('lighter') blending,
 * engraved metallic ring bands, mist, and responsive energetic grid.
 */
export function createTenRingsSketch({ engine, onTelemetry }: RendererOptions) {
  return (p: p5) => {
    let lastTimestamp = performance.now();
    let telemetryTimer = 0;

    p.setup = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const canvas = p.createCanvas(w, h);
      p.pixelDensity(Math.min(window.devicePixelRatio || 1, 2));
      p.frameRate(60);
      engine.resize(w, h);

      // Prevent browser context menu on right-click shield hold
      canvas.elt.addEventListener('contextmenu', (e: MouseEvent) => e.preventDefault());
    };

    p.windowResized = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      p.resizeCanvas(w, h);
      engine.resize(w, h);
    };

    p.draw = () => {
      const now = performance.now();
      const dt = Math.min(0.033, Math.max(0.001, (now - lastTimestamp) / 1000));
      lastTimestamp = now;

      engine.step(dt);

      // Throttled HUD telemetry sync (~12 Hz to avoid unnecessary React renders)
      telemetryTimer += dt;
      if (telemetryTimer >= 0.08) {
        telemetryTimer = 0;
        onTelemetry(engine.getTelemetry());
      }

      const ctx = p.drawingContext as CanvasRenderingContext2D;
      const w = engine.width;
      const h = engine.height;
      const colors = engine.getInterpolatedColors();

      ctx.save();

      // Subtle camera shake on high-energy impacts
      if (engine.screenShake > 0.05) {
        const sx = (Math.random() - 0.5) * engine.screenShake * 1.4;
        const sy = (Math.random() - 0.5) * engine.screenShake * 1.4;
        ctx.translate(sx, sy);
      }

      // 1. Deep nocturnal dojo backdrop (#060913)
      drawBackdropAndMist(ctx, w, h, engine, colors);

      // 2. Discreet energetic grid & sacred dojo floor sigil
      drawEnergeticGrid(ctx, w, h, engine, colors);

      // 3. Ambient floating dust / chi motes
      drawAmbientMotes(ctx, engine, colors);

      // 4. Training targets
      if (engine.config.targetsEnabled) {
        for (const target of engine.targets) {
          drawTrainingTarget(ctx, target, colors, engine.time);
        }
      }

      // 5. Incoming / deflected projectiles
      drawProjectiles(ctx, engine, colors);

      // 6. Shield force field (behind front rings)
      if (engine.shieldStrength > 0.02) {
        drawShieldField(ctx, engine, colors);
      }

      // 7. Whip energy chain filament
      if (engine.isWhipActive()) {
        drawWhipChain(ctx, engine, colors);
      }

      // 8. Back-plane rings (z < 0), cursor focal chi, then front-plane rings (z >= 0)
      const sortedRings = [...engine.rings].sort((a, b) => a.z - b.z);
      let focalDrawn = false;
      for (const ring of sortedRings) {
        if (!focalDrawn && ring.z >= 0) {
          drawCursorFocus(ctx, engine, colors);
          focalDrawn = true;
        }
        drawRingTrail(ctx, ring, colors);
        drawRingBody(ctx, ring, colors, engine.auraBlend);
      }
      if (!focalDrawn) {
        drawCursorFocus(ctx, engine, colors);
      }

      // 9. Shockwaves & additive particles
      drawShockwaves(ctx, engine);
      drawParticles(ctx, engine);

      ctx.restore();
    };
  };
}

function drawBackdropAndMist(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  engine: TenRingsEngine,
  colors: ReturnType<TenRingsEngine['getInterpolatedColors']>
): void {
  // Base midnight cosmic dojo fill
  ctx.fillStyle = '#060913';
  ctx.fillRect(-20, -20, w + 40, h + 40);

  // Subtle radial atmospheric depth vignette
  const bgGrad = ctx.createRadialGradient(w * 0.5, h * 0.45, 40, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
  bgGrad.addColorStop(0, rgba(colors.mist, 0.22));
  bgGrad.addColorStop(0.5, 'rgba(9, 14, 30, 0.14)');
  bgGrad.addColorStop(1, 'rgba(3, 5, 11, 0.65)');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // Slow drifting nocturnal mist plumes
  const t = engine.time * 0.18;
  const mist1X = w * 0.3 + Math.sin(t) * w * 0.14;
  const mist1Y = h * 0.35 + Math.cos(t * 0.8) * h * 0.12;
  const mist2X = w * 0.72 + Math.cos(t * 0.7) * w * 0.13;
  const mist2Y = h * 0.68 + Math.sin(t * 0.9) * h * 0.11;

  const g1 = ctx.createRadialGradient(mist1X, mist1Y, 10, mist1X, mist1Y, Math.max(w, h) * 0.36);
  g1.addColorStop(0, rgba(colors.mist, 0.15));
  g1.addColorStop(1, 'rgba(6, 9, 19, 0)');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, w, h);

  const g2 = ctx.createRadialGradient(mist2X, mist2Y, 10, mist2X, mist2Y, Math.max(w, h) * 0.34);
  g2.addColorStop(0, rgba(colors.secondary, 0.08));
  g2.addColorStop(1, 'rgba(6, 9, 19, 0)');
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, w, h);

  // Cursor ambient illumination pool
  const cursorPool = ctx.createRadialGradient(
    engine.anchorX,
    engine.anchorY,
    8,
    engine.anchorX,
    engine.anchorY,
    260 + engine.shieldStrength * 90
  );
  cursorPool.addColorStop(0, rgba(colors.primary, 0.11 + engine.shieldStrength * 0.08));
  cursorPool.addColorStop(0.55, rgba(colors.secondary, 0.035));
  cursorPool.addColorStop(1, 'rgba(6, 9, 19, 0)');
  ctx.fillStyle = cursorPool;
  ctx.fillRect(0, 0, w, h);
}

function drawEnergeticGrid(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  engine: TenRingsEngine,
  colors: ReturnType<TenRingsEngine['getInterpolatedColors']>
): void {
  const cell = 64;
  ctx.save();
  ctx.lineWidth = 1;

  // Base ultra-discreet grid lines
  ctx.strokeStyle = rgba(colors.primary, 0.042);
  ctx.beginPath();
  for (let x = (w % cell) * 0.5; x <= w; x += cell) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
  }
  for (let y = (h % cell) * 0.5; y <= h; y += cell) {
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  ctx.stroke();

  // Subtle glowing grid intersections reacting to cursor proximity & shockwave ripples
  const startX = (w % cell) * 0.5;
  const startY = (h % cell) * 0.5;
  for (let x = startX; x <= w; x += cell) {
    for (let y = startY; y <= h; y += cell) {
      const dCursor = Math.hypot(x - engine.anchorX, y - engine.anchorY);
      let glow = dCursor < 230 ? (1 - dCursor / 230) * 0.34 : 0;

      for (const ripple of engine.gridRipples) {
        const dRipple = Math.abs(Math.hypot(x - ripple.x, y - ripple.y) - ripple.radius);
        if (dRipple < 44) {
          glow = Math.max(glow, (1 - dRipple / 44) * 0.65 * ripple.strength);
        }
      }

      if (glow > 0.03) {
        ctx.fillStyle = rgba(colors.primary, glow);
        const s = 1.5 + glow * 2.2;
        ctx.fillRect(x - s * 0.5, y - s * 0.5, s, s);
      }
    }
  }

  // Faint sacred dojo floor rings centered in the viewport
  const cx = w * 0.5;
  const cy = h * 0.5;
  const baseR = Math.min(w, h) * 0.32;
  ctx.strokeStyle = rgba(colors.primary, 0.05);
  ctx.beginPath();
  ctx.arc(cx, cy, baseR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.setLineDash([4, 14]);
  ctx.beginPath();
  ctx.arc(cx, cy, baseR * 0.68, engine.time * 0.04, engine.time * 0.04 + Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.restore();
}

function drawAmbientMotes(
  ctx: CanvasRenderingContext2D,
  engine: TenRingsEngine,
  colors: ReturnType<TenRingsEngine['getInterpolatedColors']>
): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const m of engine.ambientMotes) {
    const twinkle = 0.55 + 0.45 * Math.sin(engine.time * 2.2 + m.phase);
    ctx.fillStyle = rgba(colors.primary, m.alpha * twinkle * 0.55);
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawCursorFocus(
  ctx: CanvasRenderingContext2D,
  engine: TenRingsEngine,
  colors: ReturnType<TenRingsEngine['getInterpolatedColors']>
): void {
  const { anchorX: x, anchorY: y } = engine;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Soft core chi halo
  const r = 18 + engine.shieldStrength * 10;
  const grad = ctx.createRadialGradient(x, y, 1, x, y, r * 2.1);
  grad.addColorStop(0, rgba(colors.core, 0.55));
  grad.addColorStop(0.35, rgba(colors.primary, 0.24));
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, r * 2.1, 0, Math.PI * 2);
  ctx.fill();

  // Delicate rotating focus reticle
  ctx.translate(x, y);
  ctx.rotate(engine.time * 0.9);
  ctx.strokeStyle = rgba(colors.primary, 0.45);
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    ctx.beginPath();
    ctx.arc(0, 0, 11, a - 0.3, a + 0.3);
    ctx.stroke();
  }

  // Hand tracking active indicator arc
  if (engine.handInput.active && engine.handInput.detected) {
    ctx.strokeStyle = rgba(colors.core, 0.65);
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

function drawShieldField(
  ctx: CanvasRenderingContext2D,
  engine: TenRingsEngine,
  colors: ReturnType<TenRingsEngine['getInterpolatedColors']>
): void {
  const s = engine.shieldStrength;
  const { anchorX: x, anchorY: y } = engine;
  const radius = Math.max(68, Math.min(118, engine.orbitRadius * 0.76)) + 16;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Translucent dome energy glow
  const domeGrad = ctx.createRadialGradient(x, y, radius * 0.15, x, y, radius * 1.22);
  domeGrad.addColorStop(0, rgba(colors.secondary, 0.04 * s));
  domeGrad.addColorStop(0.68, rgba(colors.primary, (0.14 + engine.shieldDeflectFlash * 0.22) * s));
  domeGrad.addColorStop(0.92, rgba(colors.core, (0.32 + engine.shieldDeflectFlash * 0.35) * s));
  domeGrad.addColorStop(1, 'rgba(0,0,0,0)');

  ctx.fillStyle = domeGrad;
  ctx.beginPath();
  ctx.arc(x, y, radius * 1.22, 0, Math.PI * 2);
  ctx.fill();

  // Outer barrier circumference with glow
  ctx.shadowBlur = 22 * s;
  ctx.shadowColor = rgb(colors.primary);
  ctx.strokeStyle = rgba(colors.core, (0.55 + engine.shieldDeflectFlash * 0.4) * s);
  ctx.lineWidth = 2.0 + engine.shieldDeflectFlash * 2.0;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.stroke();

  // Counter-rotating sacred geometric decagon / mandala arcs inside the shield
  ctx.shadowBlur = 10 * s;
  ctx.translate(x, y);
  ctx.rotate(-engine.shieldSpinAngle * 0.45);
  ctx.strokeStyle = rgba(colors.primary, 0.35 * s);
  ctx.lineWidth = 1.1;

  const sides = 10;
  ctx.beginPath();
  for (let i = 0; i <= sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    const px = Math.cos(a) * (radius * 0.84);
    const py = Math.sin(a) * (radius * 0.84);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();

  // Inner concentric sigil ring
  ctx.rotate(engine.shieldSpinAngle * 0.85);
  ctx.setLineDash([12, 10]);
  ctx.strokeStyle = rgba(colors.core, 0.4 * s);
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.56, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.restore();
}

function drawWhipChain(
  ctx: CanvasRenderingContext2D,
  engine: TenRingsEngine,
  colors: ReturnType<TenRingsEngine['getInterpolatedColors']>
): void {
  const rings = engine.rings;
  if (rings.length < 2) return;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Outer plasma glow tether
  ctx.shadowBlur = 18;
  ctx.shadowColor = rgb(colors.primary);
  ctx.strokeStyle = rgba(colors.primary, 0.52);
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  ctx.moveTo(engine.anchorX, engine.anchorY);
  for (let i = 0; i < rings.length; i++) {
    if (rings[i].state === 'whip') {
      ctx.lineTo(rings[i].x, rings[i].y);
    }
  }
  ctx.stroke();

  // Hot white-tinted core filament
  ctx.shadowBlur = 8;
  ctx.strokeStyle = rgba(colors.core, 0.85);
  ctx.lineWidth = 1.8;
  ctx.stroke();

  ctx.restore();
}

function drawRingTrail(
  ctx: CanvasRenderingContext2D,
  ring: RingEntity,
  colors: ReturnType<TenRingsEngine['getInterpolatedColors']>
): void {
  const trail = ring.trail;
  if (trail.length < 2) return;

  const leadSpeed = trail[0].speed;
  if (leadSpeed < 95 && ring.state === 'orbit') return;

  const speedFactor = Math.min(1, leadSpeed / 950);
  const baseAlpha =
    ring.state === 'launching'
      ? 0.65
      : ring.state === 'whip'
        ? 0.52
        : 0.34 * speedFactor;

  if (baseAlpha < 0.03) return;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';

  for (let i = 0; i < trail.length - 1; i++) {
    const p0 = trail[i];
    const p1 = trail[i + 1];
    const t = 1 - i / trail.length;
    const width = (ring.state === 'launching' ? 11 : 7.5) * t * (0.4 + 0.6 * speedFactor);

    ctx.strokeStyle = rgba(i < 3 ? colors.core : colors.primary, baseAlpha * t * t);
    ctx.lineWidth = Math.max(0.8, width);
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.stroke();
  }

  ctx.restore();
}

function drawRingBody(
  ctx: CanvasRenderingContext2D,
  ring: RingEntity,
  colors: ReturnType<TenRingsEngine['getInterpolatedColors']>,
  auraBlend: number
): void {
  const depthScale = 0.86 + (ring.z + 1) * 0.14; // 0.86..1.14
  const rx = ring.radius * depthScale;
  const ry = rx * ring.foreshorten;
  const bandWidth = (4.4 + ring.impactFlash * 1.4) * depthScale;
  const glowBoost = 0.65 + ring.energyCharge * 0.65 + ring.impactFlash * 0.8;

  ctx.save();
  ctx.translate(ring.x, ring.y);
  ctx.rotate(ring.tiltAngle);

  // Pass 1: Additive luminous aura bloom
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.shadowBlur = 18 * glowBoost;
  ctx.shadowColor = rgb(colors.primary);
  ctx.strokeStyle = rgba(colors.primary, 0.62 + ring.impactFlash * 0.35);
  ctx.lineWidth = bandWidth + 3.4;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Pass 2: Forged metallic ring body (dark iron-bronze base with specular sheen)
  const metalGrad = ctx.createLinearGradient(-rx, -ry, rx, ry);
  if (auraBlend < 0.5) {
    // Cool celestial forged bronze-steel for Shang-Chi
    metalGrad.addColorStop(0, '#172033');
    metalGrad.addColorStop(0.28, '#647999');
    metalGrad.addColorStop(0.5, '#d7e6f5');
    metalGrad.addColorStop(0.72, '#3a4a66');
    metalGrad.addColorStop(1, '#121929');
  } else {
    // Warm imperial forged bronze-gold for Wenwu
    metalGrad.addColorStop(0, '#261a10');
    metalGrad.addColorStop(0.28, '#926736');
    metalGrad.addColorStop(0.5, '#f6dfb0');
    metalGrad.addColorStop(0.72, '#5c3f1e');
    metalGrad.addColorStop(1, '#1f140b');
  }

  ctx.strokeStyle = metalGrad;
  ctx.lineWidth = bandWidth;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Pass 3: Engraved ancient geometric runes/segments rotating around the ring band
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const engravingCount = 8;
  ctx.strokeStyle = rgba(colors.core, 0.72 + ring.impactFlash * 0.28);
  ctx.lineWidth = 1.45 * depthScale;

  for (let k = 0; k < engravingCount; k++) {
    const aStart = ring.spinAngle + (k / engravingCount) * Math.PI * 2;
    const aEnd = aStart + 0.34;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, aStart, aEnd);
    ctx.stroke();

    // Small etched transverse notch between ancient glyphs
    const notchA = aStart - 0.14;
    const nx1 = Math.cos(notchA) * (rx - bandWidth * 0.32);
    const ny1 = Math.sin(notchA) * (ry - bandWidth * 0.32);
    const nx2 = Math.cos(notchA) * (rx + bandWidth * 0.32);
    const ny2 = Math.sin(notchA) * (ry + bandWidth * 0.32);
    ctx.beginPath();
    ctx.moveTo(nx1, ny1);
    ctx.lineTo(nx2, ny2);
    ctx.stroke();
  }

  // Pass 4: Crisp inner core highlight rim
  ctx.strokeStyle = rgba(colors.core, 0.45 + ring.energyCharge * 0.35 + ring.impactFlash * 0.2);
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx - bandWidth * 0.42, Math.max(1, ry - bandWidth * 0.42), 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

function drawTrainingTarget(
  ctx: CanvasRenderingContext2D,
  target: TrainingTarget,
  colors: ReturnType<TenRingsEngine['getInterpolatedColors']>,
  time: number
): void {
  const s = target.spawnScale;
  const r = target.radius * s;
  const hpRatio = Math.max(0, target.hp / target.maxHp);

  ctx.save();
  ctx.translate(target.x, target.y);

  // Base target hue: jade-teal / parchment-ivory energy core distinct from player's rings
  const baseColor: RGBColor =
    target.kind === 'sentinel'
      ? { r: 168, g: 138, b: 255 }
      : { r: 94, g: 234, b: 212 };

  // Soft outer aura
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 1.85);
  glow.addColorStop(0, rgba(target.hitFlash > 0.2 ? colors.core : baseColor, 0.34 + target.hitFlash * 0.45));
  glow.addColorStop(0.55, rgba(baseColor, 0.1));
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.85, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Outer armored gyro-ring
  ctx.save();
  ctx.rotate(target.rotation);
  ctx.strokeStyle =
    target.hitFlash > 0.15
      ? rgba(colors.core, 0.95)
      : 'rgba(186, 204, 232, 0.55)';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();

  // Four dojo anchor notches
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * (r - 4), Math.sin(a) * (r - 4));
    ctx.lineTo(Math.cos(a) * (r + 4), Math.sin(a) * (r + 4));
    ctx.stroke();
  }
  ctx.restore();

  // Inner counter-rotating elliptical gyro
  ctx.save();
  ctx.rotate(target.orbitRingAngle);
  ctx.strokeStyle = rgba(baseColor, 0.65);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.72, r * 0.36, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Glowing inner core orb
  const pulse = 1 + Math.sin(time * 4.5 + target.id) * 0.08;
  const coreR = r * 0.36 * pulse;
  const coreGrad = ctx.createRadialGradient(0, 0, 1, 0, 0, coreR);
  coreGrad.addColorStop(0, '#ffffff');
  coreGrad.addColorStop(0.55, rgba(target.hitFlash > 0.2 ? colors.primary : baseColor, 0.95));
  coreGrad.addColorStop(1, rgba(baseColor, 0.2));
  ctx.fillStyle = coreGrad;
  ctx.beginPath();
  ctx.arc(0, 0, coreR, 0, Math.PI * 2);
  ctx.fill();

  // Integrity arc (only shown once target has taken damage)
  if (hpRatio < 0.99) {
    ctx.strokeStyle = rgba(colors.primary, 0.92);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, r + 7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * hpRatio);
    ctx.stroke();
  }

  ctx.restore();
}

function drawProjectiles(
  ctx: CanvasRenderingContext2D,
  engine: TenRingsEngine,
  colors: ReturnType<TenRingsEngine['getInterpolatedColors']>
): void {
  const hostileColor: RGBColor = { r: 244, g: 63, b: 94 };
  const hostileCore: RGBColor = { r: 255, g: 228, b: 230 };

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  for (const proj of engine.projectiles) {
    const pColor = proj.deflected ? colors.primary : hostileColor;
    const cColor = proj.deflected ? colors.core : hostileCore;

    // Comet trail
    if (proj.trail.length > 1) {
      ctx.lineCap = 'round';
      for (let i = 0; i < proj.trail.length - 1; i++) {
        const t = 1 - i / proj.trail.length;
        ctx.strokeStyle = rgba(pColor, 0.6 * t * t);
        ctx.lineWidth = proj.radius * 1.35 * t;
        ctx.beginPath();
        ctx.moveTo(proj.trail[i].x, proj.trail[i].y);
        ctx.lineTo(proj.trail[i + 1].x, proj.trail[i + 1].y);
        ctx.stroke();
      }
    }

    // Glowing projectile head
    ctx.shadowBlur = 16;
    ctx.shadowColor = rgb(pColor);
    ctx.fillStyle = rgba(pColor, 0.85);
    ctx.beginPath();
    ctx.arc(proj.x, proj.y, proj.radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = rgb(cColor);
    ctx.beginPath();
    ctx.arc(proj.x, proj.y, proj.radius * 0.48, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawShockwaves(ctx: CanvasRenderingContext2D, engine: TenRingsEngine): void {
  if (engine.shockwaves.length === 0) return;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  for (const s of engine.shockwaves) {
    const progress = s.life / s.maxLife;
    const alpha = Math.pow(1 - progress, 1.6);
    ctx.shadowBlur = 14 * alpha;
    ctx.shadowColor = rgb(s.color);
    ctx.strokeStyle = rgba(s.color, alpha * 0.85);
    ctx.lineWidth = Math.max(0.6, s.lineWidth * (1 - progress * 0.7));
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

function drawParticles(ctx: CanvasRenderingContext2D, engine: TenRingsEngine): void {
  if (engine.particles.length === 0) return;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  for (const p of engine.particles) {
    const progress = p.life / p.maxLife;
    const alpha = 1 - progress;

    if (p.kind === 'spark') {
      // Velocity-stretched glowing spark streak
      const tailX = p.x - p.vx * 0.028;
      const tailY = p.y - p.vy * 0.028;
      ctx.strokeStyle = rgba(p.color, alpha * 0.9);
      ctx.lineWidth = Math.max(0.8, p.size * alpha);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(tailX, tailY);
      ctx.stroke();
    } else if (p.kind === 'shard') {
      // Geometric angular shard from shattered targets
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(p.vy, p.vx));
      ctx.fillStyle = rgba(p.color, alpha * 0.92);
      const sz = p.size * (0.4 + 0.6 * alpha);
      ctx.beginPath();
      ctx.moveTo(sz * 1.4, 0);
      ctx.lineTo(-sz, sz * 0.7);
      ctx.lineTo(-sz * 0.5, -sz * 0.7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (p.kind === 'mist') {
      const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size * (1 + progress * 0.8));
      grad.addColorStop(0, rgba(p.color, alpha * 0.25));
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1 + progress * 0.8), 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = rgba(p.color, alpha * 0.85);
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(0.7, p.size * alpha), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}
