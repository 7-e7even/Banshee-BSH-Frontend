/* ==========================================================================
   BSH (Banshee) — Local & Memory Storage Wrapper
   Stores JWT, ETag cache, pending plays queue, and OTP rate-limit metadata.
   NEVER deletes offline encrypted vault keys (prefix: bsh_vault_).
   ========================================================================== */

const KEYS = {
  token: 'bsh_auth_token',
  user: 'bsh_auth_user',
  etagPrefix: 'bsh_etag_',
  cachePrefix: 'bsh_cache_',
  pendingPlays: 'bsh_pending_plays',
  onboardingSeen: 'bsh_onboarding_seen',
  otpMeta: 'bsh_otp_meta',
  uiMode: 'bsh_ui_mode',
} as const;

const VAULT_PREFIX = 'bsh_vault_';

const memoryFallback = new Map<string, string>();

function readRaw(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return memoryFallback.get(key) ?? null;
  }
}

function writeRaw(key: string, value: string): void {
  memoryFallback.set(key, value);
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage quota full or disabled; memory fallback already holds value.
  }
}

function removeRaw(key: string): void {
  memoryFallback.delete(key);
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage access errors.
  }
}

function readJson<T>(key: string): T | null {
  const raw = readRaw(key);
  if (!raw) {
    return null;
  }
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    writeRaw(key, JSON.stringify(value));
  } catch {
    // Ignore serialization failures.
  }
}

export interface EtagEntry<T> {
  readonly etag: string;
  readonly data: T;
  readonly updatedAt: number;
}

export interface OtpRateMeta {
  readonly lastSentAt: number;
  readonly sentTimestamps: number[];
}

export const storage = {
  VAULT_PREFIX,

  getToken(): string | null {
    return readRaw(KEYS.token);
  },

  setToken(token: string): void {
    writeRaw(KEYS.token, token);
  },

  getUser<T>(): T | null {
    return readJson<T>(KEYS.user);
  },

  setUser(user: unknown): void {
    writeJson(KEYS.user, user);
  },

  getEtagEntry<T>(cacheKey: string): EtagEntry<T> | null {
    const etag = readRaw(`${KEYS.etagPrefix}${cacheKey}`);
    const data = readJson<T>(`${KEYS.cachePrefix}${cacheKey}`);
    if (!etag || data === null) {
      return null;
    }
    return {
      etag,
      data,
      updatedAt: Date.now(),
    };
  },

  setEtagEntry<T>(cacheKey: string, etag: string, data: T): void {
    writeRaw(`${KEYS.etagPrefix}${cacheKey}`, etag);
    writeJson(`${KEYS.cachePrefix}${cacheKey}`, data);
  },

  getPendingPlays<T>(): T[] {
    return readJson<T[]>(KEYS.pendingPlays) ?? [];
  },

  setPendingPlays<T>(events: T[]): void {
    writeJson(KEYS.pendingPlays, events);
  },

  getOnboardingSeen(): boolean {
    return readRaw(KEYS.onboardingSeen) === '1';
  },

  setOnboardingSeen(seen: boolean): void {
    writeRaw(KEYS.onboardingSeen, seen ? '1' : '0');
  },

  getOtpMeta(): OtpRateMeta {
    const meta = readJson<OtpRateMeta>(KEYS.otpMeta);
    if (!meta) {
      return { lastSentAt: 0, sentTimestamps: [] };
    }
    const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
    const recent = meta.sentTimestamps.filter((ts) => ts >= dayAgo);
    return {
      lastSentAt: meta.lastSentAt,
      sentTimestamps: recent,
    };
  },

  recordOtpSent(now = Date.now()): OtpRateMeta {
    const current = storage.getOtpMeta();
    const next: OtpRateMeta = {
      lastSentAt: now,
      sentTimestamps: [...current.sentTimestamps, now],
    };
    writeJson(KEYS.otpMeta, next);
    return next;
  },

  getUiMode(): 'fixed' | 'play' {
    return readRaw(KEYS.uiMode) === 'play' ? 'play' : 'fixed';
  },

  setUiMode(mode: 'fixed' | 'play'): void {
    writeRaw(KEYS.uiMode, mode);
  },

  /**
   * Clears authentication session state on 401 or logout.
   * Explicitly preserves offline encrypted vault keys (`bsh_vault_*`).
   */
  clearSession(): void {
    removeRaw(KEYS.token);
    removeRaw(KEYS.user);
    // Keep KEYS.pendingPlays and any key starting with VAULT_PREFIX intact.
  },
};
