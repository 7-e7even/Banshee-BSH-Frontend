/* ==========================================================================
   BSH (Banshee) — Auth API (+52 Phone Validation, OTP, Login, Register)
   ========================================================================== */

import { apiRequest } from './client.ts';
import { store, type BshUser } from '../state/store.ts';
import { storage } from '../core/storage.ts';

export const MX_PHONE_E164_REGEX = /^\+52[2-9]\d{9}$/;
export const MIN_PASSWORD_LENGTH = 10;
export const OTP_RESEND_COOLDOWN_S = 60;
export const OTP_MAX_PER_24H = 3;

export interface RegisterPayload {
  readonly username: string;
  readonly email: string;
  readonly phone_e164: string;
  readonly password: string;
  readonly palette_id: number;
  readonly is_artist?: boolean;
}

export interface LoginPayload {
  readonly identifier: string;
  readonly password: string;
}

export interface OtpRequestPayload {
  readonly phone_e164: string;
}

export interface OtpVerifyPayload {
  readonly phone_e164: string;
  readonly code: string;
}

export interface AuthSessionResponse {
  readonly access_token: string;
  readonly token_type?: string;
  readonly user: BshUser;
}

export interface OtpRequestResponse {
  readonly status?: string;
  readonly message?: string;
  readonly retry_after_s?: number;
}

export function normalizeMxPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('52') && digits.length === 12) {
    return `+${digits}`;
  }
  if (digits.length === 10) {
    return `+52${digits}`;
  }
  return raw.trim();
}

export function isValidMxPhone(phoneE164: string): boolean {
  return MX_PHONE_E164_REGEX.test(phoneE164);
}

export function getOtpCooldownRemainingS(now = Date.now()): number {
  const meta = storage.getOtpMeta();
  if (meta.lastSentAt === 0) {
    return 0;
  }
  const elapsedS = Math.floor((now - meta.lastSentAt) / 1000);
  return Math.max(0, OTP_RESEND_COOLDOWN_S - elapsedS);
}

export function getOtpDailyCount(): number {
  return storage.getOtpMeta().sentTimestamps.length;
}

export function canRequestOtp(now = Date.now()): {
  readonly allowed: boolean;
  readonly reason?: string;
  readonly cooldownS: number;
  readonly remaining24h: number;
} {
  const cooldownS = getOtpCooldownRemainingS(now);
  const count = getOtpDailyCount();
  const remaining24h = Math.max(0, OTP_MAX_PER_24H - count);

  if (remaining24h === 0) {
    return {
      allowed: false,
      reason: 'Alcanzaste el límite de 3 códigos OTP por 24 horas.',
      cooldownS,
      remaining24h: 0,
    };
  }
  if (cooldownS > 0) {
    return {
      allowed: false,
      reason: `Espera ${cooldownS} s antes de reenviar el código.`,
      cooldownS,
      remaining24h,
    };
  }
  return { allowed: true, cooldownS: 0, remaining24h };
}

export async function registerUser(payload: RegisterPayload): Promise<AuthSessionResponse> {
  if (!isValidMxPhone(payload.phone_e164)) {
    throw new Error('Ingresa un número válido de México (+52 seguido de 10 dígitos).');
  }
  if (payload.password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`);
  }
  const res = await apiRequest<AuthSessionResponse>('/api/auth/register', {
    method: 'POST',
    auth: false,
    body: payload,
  });
  store.setSession(res.data.access_token, res.data.user);
  return res.data;
}

export async function loginUser(payload: LoginPayload): Promise<AuthSessionResponse> {
  const res = await apiRequest<AuthSessionResponse>('/api/auth/login', {
    method: 'POST',
    auth: false,
    body: payload,
  });
  store.setSession(res.data.access_token, res.data.user);
  return res.data;
}

export async function requestOtp(payload: OtpRequestPayload): Promise<OtpRequestResponse> {
  if (!isValidMxPhone(payload.phone_e164)) {
    throw new Error('Número inválido. Usa formato +52XXXXXXXXXX.');
  }
  const gate = canRequestOtp();
  if (!gate.allowed) {
    throw new Error(gate.reason ?? 'No se puede solicitar un nuevo código ahora.');
  }
  const res = await apiRequest<OtpRequestResponse>('/api/auth/otp/request', {
    method: 'POST',
    auth: false,
    body: payload,
  });
  storage.recordOtpSent();
  return res.data;
}

export async function verifyOtp(payload: OtpVerifyPayload): Promise<AuthSessionResponse> {
  if (!isValidMxPhone(payload.phone_e164)) {
    throw new Error('Número inválido. Usa formato +52XXXXXXXXXX.');
  }
  const res = await apiRequest<AuthSessionResponse>('/api/auth/otp/verify', {
    method: 'POST',
    auth: false,
    body: payload,
  });
  store.setSession(res.data.access_token, res.data.user);
  return res.data;
}

export async function logoutAllDevices(): Promise<void> {
  try {
    await apiRequest<void>('/api/auth/logout-all', { method: 'POST' });
  } finally {
    store.clearSession();
  }
}
