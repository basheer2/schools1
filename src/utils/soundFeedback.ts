let sharedAudioCtx: AudioContext | null = null;
let lastSoundAt = 0;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {
      // Ignore autoplay resume rejection when triggered outside gesture
    });
  }
  return sharedAudioCtx;
}

function scheduleTone(
  ctx: AudioContext,
  freqHz: number,
  startOffsetSec: number,
  durationSec: number,
  peakGain: number,
  type: OscillatorType
) {
  const startTime = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqHz, startTime);

  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.exponentialRampToValueAtTime(peakGain, startTime + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(startTime);
  osc.stop(startTime + durationSec + 0.02);
}

export function playSaveSuccessSound(): void {
  const now = Date.now();
  if (now - lastSoundAt < 450) return;
  lastSoundAt = now;

  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    // Ascending crisp confirmation triad (C5 -> E5 -> G5)
    scheduleTone(ctx, 523.25, 0, 0.09, 0.08, 'sine');
    scheduleTone(ctx, 659.25, 0.07, 0.1, 0.09, 'sine');
    scheduleTone(ctx, 783.99, 0.14, 0.16, 0.1, 'sine');
  } catch {
    // Ignore audio synthesis errors on unsupported environments
  }
}

export function playSaveErrorSound(): void {
  const now = Date.now();
  if (now - lastSoundAt < 450) return;
  lastSoundAt = now;

  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    // Descending clear warning double tone (320Hz -> 210Hz)
    scheduleTone(ctx, 320, 0, 0.11, 0.09, 'triangle');
    scheduleTone(ctx, 210, 0.11, 0.18, 0.1, 'triangle');
  } catch {
    // Ignore audio synthesis errors on unsupported environments
  }
}
