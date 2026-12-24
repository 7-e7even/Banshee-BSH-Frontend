/* ==========================================================================
   BSH (Banshee) — Optional PS2-Style Micro UI Chimes
   Purely subtle UI tactile chimes (< 140 ms). Music playback NEVER uses Web Audio.
   Toggleable in ProfileView; silently no-ops if disabled or unavailable.
   ========================================================================== */

export type UiSfxKind = 'select' | 'navigate' | 'confirm' | 'back' | 'error';

const SFX_STORAGE_KEY = 'bsh_ui_sfx_enabled';

let sfxEnabled = (() => {
  try {
    return window.localStorage.getItem(SFX_STORAGE_KEY) !== '0';
  } catch {
    return true;
  }
})();

let audioCtx: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) {
    return null;
  }
  if (!audioCtx) {
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function isUiSfxEnabled(): boolean {
  return sfxEnabled;
}

export function setUiSfxEnabled(enabled: boolean): void {
  sfxEnabled = enabled;
  try {
    window.localStorage.setItem(SFX_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage error.
  }
}

function playTone(
  ctx: AudioContext,
  freqStart: number,
  freqEnd: number,
  durationS: number,
  peakGain: number,
  delayS = 0,
): void {
  const now = ctx.currentTime + delayS;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freqStart, now);
  osc.frequency.exponentialRampToValueAtTime(freqEnd, now + durationS);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationS);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationS + 0.01);
}

/** Play a subtle PS2-inspired crystalline glass chime for UI interactions. */
export function playUiSfx(kind: UiSfxKind): void {
  if (!sfxEnabled) {
    return;
  }
  try {
    const ctx = getContext();
    if (!ctx) {
      return;
    }
    switch (kind) {
      case 'select':
        playTone(ctx, 520, 780, 0.09, 0.032);
        break;
      case 'navigate':
        playTone(ctx, 440, 660, 0.11, 0.028);
        playTone(ctx, 660, 880, 0.12, 0.022, 0.032);
        break;
      case 'confirm':
        playTone(ctx, 392, 587, 0.12, 0.032);
        playTone(ctx, 587, 987, 0.16, 0.026, 0.045);
        break;
      case 'back':
        playTone(ctx, 520, 320, 0.09, 0.024);
        break;
      case 'error':
        playTone(ctx, 240, 170, 0.14, 0.032);
        break;
    }
  } catch {
    // Never interrupt UI interactions if audio context fails.
  }
}
