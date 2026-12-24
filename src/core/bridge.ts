/* ==========================================================================
   BSH (Banshee) — Unified Web <-> Native Bridge Interface
   Talks to Kotlin Media3 / Hardware Vault / OpenGL ES 3.0 Shader on Android.
   Gracefully degrades to no-op/web fallback in desktop/mobile browsers.
   ========================================================================== */

export type CachePolicy = 'saving' | 'smart' | 'offline';

export interface ShaderParamsPayload {
  readonly visualGenome: number;
  readonly paletteId: number;
  readonly primaryHex: string;
  readonly accentHex: string;
  readonly bshmBase64?: string;
}

export interface BshNativePlugin {
  isNativeAvailable(): boolean;
  playTrack(params: { readonly trackId: string; readonly streamUrl: string; readonly mediaToken?: string }): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  seekTo(positionMs: number): Promise<void>;
  getPositionMs(): Promise<number>;
  setCachePolicy(policy: CachePolicy): Promise<void>;
  downloadOfflineTrack(params: { readonly trackId: string; readonly packageUrl: string; readonly bearerToken: string }): Promise<{ readonly vaultPath: string }>;
  setShaderParams(params: ShaderParamsPayload): Promise<void>;
  triggerHaptic(pattern: 'tap' | 'select' | 'confirm' | 'error' | 'pulse'): Promise<void>;
}

interface CapacitorWindow {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    Plugins?: {
      BshBridge?: Partial<BshNativePlugin>;
    };
  };
}

function getNativePlugin(): Partial<BshNativePlugin> | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const w = window as unknown as CapacitorWindow;
  if (!w.Capacitor?.isNativePlatform?.()) {
    return null;
  }
  return w.Capacitor.Plugins?.BshBridge ?? null;
}

export const bshBridge: BshNativePlugin = {
  isNativeAvailable(): boolean {
    return getNativePlugin() !== null;
  },

  async playTrack(params): Promise<void> {
    const plugin = getNativePlugin();
    await plugin?.playTrack?.(params);
  },

  async pause(): Promise<void> {
    const plugin = getNativePlugin();
    await plugin?.pause?.();
  },

  async resume(): Promise<void> {
    const plugin = getNativePlugin();
    await plugin?.resume?.();
  },

  async seekTo(positionMs): Promise<void> {
    const plugin = getNativePlugin();
    await plugin?.seekTo?.(positionMs);
  },

  async getPositionMs(): Promise<number> {
    const plugin = getNativePlugin();
    return (await plugin?.getPositionMs?.()) ?? 0;
  },

  async setCachePolicy(policy): Promise<void> {
    const plugin = getNativePlugin();
    await plugin?.setCachePolicy?.(policy);
  },

  async downloadOfflineTrack(params): Promise<{ readonly vaultPath: string }> {
    const plugin = getNativePlugin();
    if (!plugin?.downloadOfflineTrack) {
      throw new Error('La bóveda cifrada offline solo está disponible en la APK de Android.');
    }
    return plugin.downloadOfflineTrack(params);
  },

  async setShaderParams(params): Promise<void> {
    const plugin = getNativePlugin();
    await plugin?.setShaderParams?.(params);
  },

  async triggerHaptic(pattern): Promise<void> {
    const plugin = getNativePlugin();
    await plugin?.triggerHaptic?.(pattern);
  },
};
