import { useCallback, useEffect, useRef, useState } from 'react';
import p5 from 'p5';
import { ControlHud } from './components/ControlHud';
import { TenRingsEngine } from './simulation/engine';
import { HandTrackingController } from './simulation/handTracking';
import { createTenRingsSketch } from './simulation/renderer';
import type {
  AuraMode,
  HandGesture,
  SimulationConfig,
  SimulationTelemetry,
} from './simulation/types';

function isEventInsideHud(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest('[data-hud-panel="true"]'));
}

export default function App() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<TenRingsEngine | null>(null);
  const p5Ref = useRef<p5 | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const handControllerRef = useRef<HandTrackingController | null>(null);

  const [config, setConfig] = useState<SimulationConfig>({
    aura: 'shang-chi',
    targetsEnabled: true,
    projectilesEnabled: false,
    soundEnabled: true,
  });

  const [telemetry, setTelemetry] = useState<SimulationTelemetry>({
    activeMode: 'orbit',
    orbitRadius: 116,
    targetsDestroyed: 0,
    projectilesDeflected: 0,
    ringsInFlight: 0,
  });

  const [handStatus, setHandStatus] = useState<'idle' | 'loading' | 'active' | 'error'>('idle');
  const [handDetected, setHandDetected] = useState(false);
  const [handGesture, setHandGesture] = useState<HandGesture>('none');
  const [handError, setHandError] = useState<string | null>(null);

  // Sync React config changes into the physics engine
  useEffect(() => {
    engineRef.current?.setConfig(config);
  }, [config]);

  // Mount p5.js canvas and physics engine once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const engine = new TenRingsEngine(window.innerWidth, window.innerHeight);
    engineRef.current = engine;

    const sketch = createTenRingsSketch({
      engine,
      onTelemetry: (next) => {
        setTelemetry((prev) => {
          if (
            prev.activeMode === next.activeMode &&
            prev.orbitRadius === next.orbitRadius &&
            prev.targetsDestroyed === next.targetsDestroyed &&
            prev.projectilesDeflected === next.projectilesDeflected &&
            prev.ringsInFlight === next.ringsInFlight
          ) {
            return prev;
          }
          return next;
        });
      },
    });

    const instance = new p5(sketch, container);
    p5Ref.current = instance;

    // Mouse / Pointer / Wheel / Touch / Keyboard listeners
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      engine.setPointerPosition(e.clientX, e.clientY);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || isEventInsideHud(e.target)) return;
      engine.onPointerDown(e.button, e.clientX, e.clientY);
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      engine.onPointerUp(e.button);
    };

    const onWheel = (e: WheelEvent) => {
      if (isEventInsideHud(e.target)) return;
      engine.onWheel(e.deltaY);
    };

    const onTouchStart = (e: TouchEvent) => {
      if (isEventInsideHud(e.target)) return;
      if (e.touches.length >= 2) {
        engine.onPointerDown(2, e.touches[0].clientX, e.touches[0].clientY);
      } else if (e.touches.length === 1) {
        engine.onPointerDown(0, e.touches[0].clientX, e.touches[0].clientY);
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (isEventInsideHud(e.target)) return;
      if (e.touches.length > 0) {
        engine.setPointerPosition(e.touches[0].clientX, e.touches[0].clientY);
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        engine.onPointerUp(2);
      }
      if (e.touches.length === 0) {
        engine.onPointerUp(0);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        if (document.activeElement?.tagName !== 'BUTTON') {
          e.preventDefault();
          engine.onKeyDown('Space');
        }
      } else if (e.code === 'Tab') {
        e.preventDefault();
        setConfig((prev) => ({
          ...prev,
          aura: prev.aura === 'shang-chi' ? 'wenwu' : 'shang-chi',
        }));
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        engine.onKeyUp('Space');
      }
    };

    const onBlur = () => {
      engine.onPointerUp(0);
      engine.onPointerUp(2);
      engine.onKeyUp('Space');
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);

      handControllerRef.current?.stop();
      instance.remove();
      p5Ref.current = null;
      engineRef.current = null;
    };
  }, []);

  const handleAuraChange = useCallback((aura: AuraMode) => {
    setConfig((prev) => ({ ...prev, aura }));
  }, []);

  const handleToggleTargets = useCallback(() => {
    setConfig((prev) => ({ ...prev, targetsEnabled: !prev.targetsEnabled }));
  }, []);

  const handleToggleProjectiles = useCallback(() => {
    setConfig((prev) => ({ ...prev, projectilesEnabled: !prev.projectilesEnabled }));
  }, []);

  const handleToggleSound = useCallback(() => {
    setConfig((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }));
  }, []);

  const handleToggleHandTracking = useCallback(async () => {
    if (handStatus === 'active' || handStatus === 'loading') {
      handControllerRef.current?.stop();
      handControllerRef.current = null;
      setHandStatus('idle');
      setHandDetected(false);
      setHandGesture('none');
      setHandError(null);
      engineRef.current?.updateHandInput({
        active: false,
        detected: false,
        x: 0.5,
        y: 0.5,
        gesture: 'none',
      });
      return;
    }

    const videoEl = videoRef.current;
    if (!videoEl) return;

    setHandStatus('loading');
    setHandError(null);

    try {
      const controller = new HandTrackingController();
      handControllerRef.current = controller;
      await controller.start(videoEl, (input) => {
        engineRef.current?.updateHandInput(input);
        setHandDetected(input.detected);
        setHandGesture(input.gesture);
      });
      setHandStatus('active');
    } catch (err) {
      handControllerRef.current?.stop();
      handControllerRef.current = null;
      const message =
        err instanceof Error
          ? err.message
          : 'Accès webcam refusé ou MediaPipe indisponible.';
      setHandError(message);
      setHandStatus('error');
      engineRef.current?.updateHandInput({
        active: false,
        detected: false,
        x: 0.5,
        y: 0.5,
        gesture: 'none',
      });
    }
  }, [handStatus]);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#060913]">
      {/* Full-viewport p5.js Canvas Stage */}
      <div
        ref={containerRef}
        className="absolute inset-0 h-full w-full cursor-crosshair"
        aria-label="Zone interactive de simulation physique des Dix Anneaux"
      />

      {/* Minimalist Frosted-Glass HUD */}
      <ControlHud
        config={config}
        telemetry={telemetry}
        handStatus={handStatus}
        handDetected={handDetected}
        handGesture={handGesture}
        handError={handError}
        videoRef={videoRef}
        onAuraChange={handleAuraChange}
        onToggleTargets={handleToggleTargets}
        onToggleProjectiles={handleToggleProjectiles}
        onToggleSound={handleToggleSound}
        onToggleHandTracking={handleToggleHandTracking}
      />
    </main>
  );
}
