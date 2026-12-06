import type { AuraMode } from './types';

/**
 * Synthesized Web Audio sound effects for the Ten Rings simulator.
 * Zero external audio files required; gracefully handles browser autoplay policies.
 */
export class RingSoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private lastWhooshTime = 0;
  private lastShieldTime = 0;

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public playLaunch(aura: AuraMode): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    if (now - this.lastWhooshTime < 0.045) return;
    this.lastWhooshTime = now;

    const osc = ctx.createOscillator();
    const harmonic = ctx.createOscillator();
    const gain = ctx.createGain();

    const baseFreq = aura === 'shang-chi' ? 520 : 380;
    osc.type = aura === 'shang-chi' ? 'sine' : 'triangle';
    harmonic.type = 'sine';

    osc.frequency.setValueAtTime(baseFreq * 1.45, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.55, now + 0.16);

    harmonic.frequency.setValueAtTime(baseFreq * 2.8, now);
    harmonic.frequency.exponentialRampToValueAtTime(baseFreq * 1.2, now + 0.12);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.065, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.18);

    osc.connect(gain);
    harmonic.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    harmonic.start(now);
    osc.stop(now + 0.19);
    harmonic.stop(now + 0.19);
  }

  public playImpact(aura: AuraMode, intensity = 1): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const clamped = Math.min(1.4, Math.max(0.35, intensity));

    // Metallic ring chime + sub thump
    const sub = ctx.createOscillator();
    const bell = ctx.createOscillator();
    const subGain = ctx.createGain();
    const bellGain = ctx.createGain();

    sub.type = 'sine';
    sub.frequency.setValueAtTime(aura === 'shang-chi' ? 145 : 115, now);
    sub.frequency.exponentialRampToValueAtTime(42, now + 0.22);

    subGain.gain.setValueAtTime(0.11 * clamped, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    bell.type = 'triangle';
    const bellFreq = aura === 'shang-chi' ? 880 : 660;
    bell.frequency.setValueAtTime(bellFreq, now);
    bell.frequency.exponentialRampToValueAtTime(bellFreq * 0.88, now + 0.28);

    bellGain.gain.setValueAtTime(0.045 * clamped, now);
    bellGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.3);

    sub.connect(subGain);
    subGain.connect(ctx.destination);
    bell.connect(bellGain);
    bellGain.connect(ctx.destination);

    sub.start(now);
    bell.start(now);
    sub.stop(now + 0.25);
    bell.stop(now + 0.31);
  }

  public playTargetDestroy(aura: AuraMode): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const freqs = aura === 'shang-chi' ? [523.25, 783.99, 1174.66] : [392.0, 587.33, 880.0];

    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.02);
      osc.frequency.exponentialRampToValueAtTime(f * 0.75, now + 0.34);

      gain.gain.setValueAtTime(0.001, now + idx * 0.02);
      gain.gain.linearRampToValueAtTime(0.055 / (idx + 1), now + idx * 0.02 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.36);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.02);
      osc.stop(now + 0.38);
    });
  }

  public playShieldDeploy(aura: AuraMode): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    if (now - this.lastShieldTime < 0.25) return;
    this.lastShieldTime = now;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const startF = aura === 'shang-chi' ? 240 : 185;
    osc.frequency.setValueAtTime(startF, now);
    osc.frequency.exponentialRampToValueAtTime(startF * 1.9, now + 0.22);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.28);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  public playDeflect(aura: AuraMode): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const base = aura === 'shang-chi' ? 980 : 740;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.65, now + 0.14);

    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.16);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playAuraSwitch(aura: AuraMode): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    if (aura === 'shang-chi') {
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(680, now + 0.24);
    } else {
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(260, now + 0.24);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.05, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.26);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.28);
  }
}
