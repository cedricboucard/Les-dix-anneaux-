import React, { useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Loader2,
  Shield,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  AuraMode,
  ControlMode,
  HandGesture,
  SimulationConfig,
  SimulationTelemetry,
} from '../simulation/types';

interface ControlHudProps {
  config: SimulationConfig;
  telemetry: SimulationTelemetry;
  handStatus: 'idle' | 'loading' | 'active' | 'error';
  handDetected: boolean;
  handGesture: HandGesture;
  handError: string | null;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  onAuraChange: (aura: AuraMode) => void;
  onToggleTargets: () => void;
  onToggleProjectiles: () => void;
  onToggleSound: () => void;
  onToggleHandTracking: () => void;
}

const MODE_LABELS: Record<ControlMode, string> = {
  orbit: 'Orbite',
  shield: 'Bouclier',
  launch: 'Projection',
  whip: 'Fouet',
};

const GESTURE_LABELS: Record<HandGesture, string> = {
  none: 'Main non détectée',
  open: 'Main ouverte · Orbite',
  fist: 'Poing fermé · Bouclier',
  pinch: 'Pincement · Fouet',
};

export const ControlHud: React.FC<ControlHudProps> = ({
  config,
  telemetry,
  handStatus,
  handDetected,
  handGesture,
  handError,
  videoRef,
  onAuraChange,
  onToggleTargets,
  onToggleProjectiles,
  onToggleSound,
  onToggleHandTracking,
}) => {
  const [collapsed, setCollapsed] = useState(false);

  const isShangChi = config.aura === 'shang-chi';
  const accentText = isShangChi ? 'text-sky-300' : 'text-amber-300';
  const accentBorder = isShangChi ? 'border-sky-400/35' : 'border-amber-400/35';

  return (
    <aside
      data-hud-panel="true"
      className="fixed top-4 left-4 z-20 w-[296px] max-w-[calc(100vw-2rem)] rounded-xl border border-white/10 hud-glass text-slate-100 transition-colors duration-200"
      aria-label="Commandes du simulateur des Dix Anneaux"
    >
      {/* Header row */}
      <div className="flex items-center justify-between gap-2 px-4 py-3">
        <div className="min-w-0">
          <h1 className="font-display text-[15px] font-semibold tracking-wide text-slate-50 truncate">
            Les Dix Anneaux
          </h1>
          <div className="mt-0.5 flex items-center gap-1.5 text-[12px] text-slate-400">
            <span className={`font-medium ${accentText}`}>
              {MODE_LABELS[telemetry.activeMode]}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-slate-300">
              {telemetry.orbitRadius} px
            </span>
            {config.targetsEnabled && telemetry.targetsDestroyed > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-slate-300">
                  {telemetry.targetsDestroyed} cibles
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={config.soundEnabled ? 'Couper le son' : 'Activer le son'}
            aria-pressed={config.soundEnabled}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70 transition-colors"
          >
            {config.soundEnabled ? (
              <Volume2 className="h-4 w-4" />
            ) : (
              <VolumeX className="h-4 w-4 text-slate-500" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-label={collapsed ? 'Déplier le panneau' : 'Replier le panneau'}
            aria-expanded={!collapsed}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70 transition-colors"
          >
            {collapsed ? (
              <ChevronDown className="h-4 w-4" />
            ) : (
              <ChevronUp className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {/* Expandable body */}
      {!collapsed && (
        <div className="border-t border-white/10 px-4 py-3.5 space-y-3.5">
          {/* Aura selector (segmented interactive buttons) */}
          <div className="space-y-1.5">
            <span className="block text-[12px] font-medium text-slate-400">
              Aura énergétique
            </span>
            <div
              role="group"
              aria-label="Choix de l'aura"
              className="grid grid-cols-2 gap-1 rounded-lg bg-slate-950/70 p-1 border border-white/5"
            >
              <button
                type="button"
                onClick={() => onAuraChange('shang-chi')}
                aria-pressed={isShangChi}
                className={`px-3 py-2 text-[12.5px] font-medium rounded-md whitespace-nowrap transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                  isShangChi
                    ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40 shadow-[0_0_16px_rgba(56,189,248,0.22)]'
                    : 'text-slate-400 border border-transparent hover:text-slate-200 hover:bg-white/5'
                }`}
              >
                Shang-Chi
              </button>
              <button
                type="button"
                onClick={() => onAuraChange('wenwu')}
                aria-pressed={!isShangChi}
                className={`px-3 py-2 text-[12.5px] font-medium rounded-md whitespace-nowrap transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                  !isShangChi
                    ? 'bg-amber-500/20 text-amber-200 border border-amber-400/40 shadow-[0_0_16px_rgba(245,158,11,0.22)]'
                    : 'text-slate-400 border border-transparent hover:text-slate-200 hover:bg-white/5'
                }`}
              >
                Wenwu
              </button>
            </div>
          </div>

          {/* Training toggles */}
          <div className="space-y-2">
            <button
              type="button"
              onClick={onToggleTargets}
              aria-pressed={config.targetsEnabled}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-[13px] border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70 ${
                config.targetsEnabled
                  ? `bg-white/[0.06] ${accentBorder} text-slate-100`
                  : 'bg-white/[0.02] border-white/8 text-slate-400 hover:bg-white/[0.05] hover:text-slate-200'
              }`}
            >
              <span className="flex items-center gap-2 whitespace-nowrap">
                <Crosshair className="h-3.5 w-3.5 shrink-0" />
                <span>Cibles d&apos;entraînement</span>
              </span>
              <span className="text-[12px] font-medium text-slate-300">
                {config.targetsEnabled ? 'Actif' : 'Inactif'}
              </span>
            </button>

            <button
              type="button"
              onClick={onToggleProjectiles}
              aria-pressed={config.projectilesEnabled}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-[13px] border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70 ${
                config.projectilesEnabled
                  ? `bg-white/[0.06] ${accentBorder} text-slate-100`
                  : 'bg-white/[0.02] border-white/8 text-slate-400 hover:bg-white/[0.05] hover:text-slate-200'
              }`}
            >
              <span className="flex items-center gap-2 whitespace-nowrap">
                <Shield className="h-3.5 w-3.5 shrink-0" />
                <span>Projectiles entrants</span>
              </span>
              <span className="text-[12px] font-medium text-slate-300">
                {config.projectilesEnabled ? 'Actif' : 'Inactif'}
              </span>
            </button>

            <button
              type="button"
              onClick={onToggleHandTracking}
              disabled={handStatus === 'loading'}
              aria-pressed={handStatus === 'active'}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-[13px] border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70 disabled:opacity-70 ${
                handStatus === 'active'
                  ? `bg-white/[0.06] ${accentBorder} text-slate-100`
                  : 'bg-white/[0.02] border-white/8 text-slate-400 hover:bg-white/[0.05] hover:text-slate-200'
              }`}
            >
              <span className="flex items-center gap-2 whitespace-nowrap">
                {handStatus === 'loading' ? (
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                ) : (
                  <Camera className="h-3.5 w-3.5 shrink-0" />
                )}
                <span>Suivi des mains</span>
              </span>
              <span className="text-[12px] font-medium text-slate-300">
                {handStatus === 'loading'
                  ? 'Chargement'
                  : handStatus === 'active'
                    ? 'Webcam'
                    : 'Activer'}
              </span>
            </button>
          </div>

          {handStatus === 'error' && handError && (
            <p className="text-[12px] leading-snug text-rose-300">{handError}</p>
          )}

          {/* Discreet deflected counter when projectiles active */}
          {config.projectilesEnabled && telemetry.projectilesDeflected > 0 && (
            <div className="text-[12px] text-slate-400">
              Projectiles repoussés :{' '}
              <span className="font-mono tabular-nums text-slate-200">
                {telemetry.projectilesDeflected}
              </span>
            </div>
          )}

          {/* Discreet controls reminder */}
          <div className="border-t border-white/10 pt-3 space-y-1.5 text-[12px] text-slate-400">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-300">Clic gauche</span>
              <span>Attaque · Maintenir : Fouet</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-300">Clic droit / Espace</span>
              <span>Bouclier</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-300">Molette</span>
              <span>Rayon d&apos;orbite</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-300">Tab</span>
              <span>Changer d&apos;aura</span>
            </div>
          </div>
        </div>
      )}

      {/* Persistent webcam video element so MediaPipe continues even if panel is collapsed */}
      <div
        className={
          handStatus === 'active' && !collapsed
            ? 'px-4 pb-3.5'
            : 'sr-only pointer-events-none'
        }
      >
        <div className="relative overflow-hidden rounded-lg border border-white/10 bg-slate-950 aspect-[4/3]">
          <video
            ref={videoRef}
            playsInline
            muted
            className="h-full w-full object-cover -scale-x-100 opacity-80"
          />
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-2.5 py-1.5 text-[11.5px] text-slate-200">
            {handDetected ? GESTURE_LABELS[handGesture] : 'Montrez une main à la caméra'}
          </div>
        </div>
      </div>
    </aside>
  );
};
