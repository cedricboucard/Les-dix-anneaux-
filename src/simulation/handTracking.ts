import type { HandGesture, HandTrackingInput } from './types';

interface Landmark {
  x: number;
  y: number;
  z: number;
}

interface MediaPipeResults {
  multiHandLandmarks?: Landmark[][];
}

interface MediaPipeHandsInstance {
  setOptions(options: Record<string, unknown>): void;
  onResults(cb: (results: MediaPipeResults) => void): void;
  send(input: { image: HTMLVideoElement }): Promise<void>;
  close(): Promise<void> | void;
}

type MediaPipeHandsConstructor = new (config: {
  locateFile: (file: string) => string;
}) => MediaPipeHandsInstance;

const MEDIAPIPE_HANDS_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240';

let scriptLoadPromise: Promise<void> | null = null;

function loadMediaPipeHandsScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Environnement navigateur requis.'));
  }
  if ((window as unknown as { Hands?: MediaPipeHandsConstructor }).Hands) {
    return Promise.resolve();
  }
  if (scriptLoadPromise) return scriptLoadPromise;

  scriptLoadPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `${MEDIAPIPE_HANDS_CDN}/hands.js`;
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.onload = () => resolve();
    script.onerror = () => {
      scriptLoadPromise = null;
      reject(new Error('Impossible de charger MediaPipe Hands depuis le CDN.'));
    };
    document.head.appendChild(script);
  });

  return scriptLoadPromise;
}

function classifyGesture(landmarks: Landmark[]): HandGesture {
  const wrist = landmarks[0];
  const thumbTip = landmarks[4];
  const indexTip = landmarks[8];
  const middleTip = landmarks[12];
  const ringTip = landmarks[16];
  const pinkyTip = landmarks[20];

  const indexPip = landmarks[6];
  const middlePip = landmarks[10];
  const ringPip = landmarks[14];
  const pinkyPip = landmarks[18];

  const dist = (a: Landmark, b: Landmark) => Math.hypot(a.x - b.x, a.y - b.y);

  // Palm reference scale
  const palmSize = Math.max(0.06, dist(wrist, landmarks[9]));

  // Pinch: thumb tip & index tip close together, other fingers reasonably extended
  const pinchDist = dist(thumbTip, indexTip) / palmSize;
  const middleExtended = dist(middleTip, wrist) > dist(middlePip, wrist) * 1.06;

  // Fist: all four non-thumb fingertips curled close to palm
  const curledIndex = dist(indexTip, wrist) < dist(indexPip, wrist) * 1.12;
  const curledMiddle = dist(middleTip, wrist) < dist(middlePip, wrist) * 1.12;
  const curledRing = dist(ringTip, wrist) < dist(ringPip, wrist) * 1.12;
  const curledPinky = dist(pinkyTip, wrist) < dist(pinkyPip, wrist) * 1.12;

  if (curledIndex && curledMiddle && curledRing && curledPinky) {
    return 'fist';
  }
  if (pinchDist < 0.36 && middleExtended) {
    return 'pinch';
  }
  return 'open';
}

export class HandTrackingController {
  private hands: MediaPipeHandsInstance | null = null;
  private stream: MediaStream | null = null;
  private rafId: number | null = null;
  private running = false;
  private busy = false;
  private smoothX = 0.5;
  private smoothY = 0.5;

  public async start(
    videoEl: HTMLVideoElement,
    onUpdate: (input: HandTrackingInput) => void
  ): Promise<void> {
    this.stop();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Caméra indisponible dans ce navigateur.');
    }

    await loadMediaPipeHandsScript();
    const HandsCtor = (window as unknown as { Hands?: MediaPipeHandsConstructor }).Hands;
    if (!HandsCtor) {
      throw new Error('Module MediaPipe Hands introuvable.');
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        width: { ideal: 320 },
        height: { ideal: 240 },
        facingMode: 'user',
      },
      audio: false,
    });
    this.stream = stream;
    videoEl.srcObject = stream;
    await videoEl.play();

    const hands = new HandsCtor({
      locateFile: (file: string) => `${MEDIAPIPE_HANDS_CDN}/${file}`,
    });

    hands.setOptions({
      maxNumHands: 1,
      modelComplexity: 0,
      minDetectionConfidence: 0.65,
      minTrackingConfidence: 0.55,
    });

    hands.onResults((results: MediaPipeResults) => {
      if (!this.running) return;
      const landmarks = results.multiHandLandmarks?.[0];
      if (!landmarks || landmarks.length < 21) {
        onUpdate({
          active: true,
          detected: false,
          x: this.smoothX,
          y: this.smoothY,
          gesture: 'none',
        });
        return;
      }

      // Mirror X so moving your hand right moves the rings right
      const palm = landmarks[9];
      const rawX = 1 - palm.x;
      const rawY = palm.y;

      this.smoothX += (rawX - this.smoothX) * 0.38;
      this.smoothY += (rawY - this.smoothY) * 0.38;

      const gesture = classifyGesture(landmarks);

      onUpdate({
        active: true,
        detected: true,
        x: this.smoothX,
        y: this.smoothY,
        gesture,
      });
    });

    this.hands = hands;
    this.running = true;

    const processFrame = async () => {
      if (!this.running || !this.hands) return;
      if (videoEl.readyState >= 2 && !this.busy) {
        this.busy = true;
        try {
          await this.hands.send({ image: videoEl });
        } catch {
          // Ignore transient frame errors during teardown
        } finally {
          this.busy = false;
        }
      }
      if (this.running) {
        this.rafId = requestAnimationFrame(processFrame);
      }
    };

    this.rafId = requestAnimationFrame(processFrame);
  }

  public stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.hands) {
      try {
        this.hands.close();
      } catch {
        // Ignore cleanup errors
      }
      this.hands = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((track) => track.stop());
      this.stream = null;
    }
    this.busy = false;
  }
}
