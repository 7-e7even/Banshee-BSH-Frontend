/* ==========================================================================
   BSH (Banshee) — Haptic Feedback Utility
   Uses Web Vibration API with a clean seam for native Capacitor Haptics in APK.
   ========================================================================== */

export type HapticPattern = 'tap' | 'select' | 'confirm' | 'error' | 'pulse';

const PATTERNS: Readonly<Record<HapticPattern, number | number[]>> = {
  tap: 10,
  select: 18,
  confirm: [14, 28, 22],
  error: [35, 30, 35],
  pulse: [8, 16, 12],
};

let hapticsEnabled = true;

export function setHapticsEnabled(enabled: boolean): void {
  hapticsEnabled = enabled;
}

export function isHapticsEnabled(): boolean {
  return hapticsEnabled;
}

export function triggerHaptic(pattern: HapticPattern = 'tap'): void {
  if (!hapticsEnabled) {
    return;
  }
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(PATTERNS[pattern]);
    }
  } catch {
    // Ignore unsupported or blocked vibration calls.
  }
}
