/* ==========================================================================
   BSH (Banshee) — HTTP Client
   Injects Bearer token, supports ETag (If-None-Match / 304), request timeouts,
   and clears session on 401 without deleting encrypted offline vault keys.
   ========================================================================== */

import { env } from '../config/env.ts';
import { storage } from '../core/storage.ts';

const DEFAULT_TIMEOUT_MS = 12_000;

export class ApiError extends Error {
  readonly status: number;
  readonly detail: unknown;

  constructor(status: number, message: string, detail?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
  }
}

export interface RequestOptions {
  readonly method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  readonly body?: unknown;
  readonly headers?: Record<string, string>;
  readonly auth?: boolean;
  readonly timeoutMs?: number;
  readonly etagKey?: string;
}

export interface ApiResponse<T> {
  readonly status: number;
  readonly data: T;
  readonly etag: string | null;
  readonly fromCache: boolean;
}

type UnauthorizedHandler = () => void;

let onUnauthorizedHandler: UnauthorizedHandler | null = null;

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  onUnauthorizedHandler = handler;
}

function buildUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) {
    return path;
  }
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${env.apiBaseUrl}${normalized}`;
}

function extractErrorMessage(payload: unknown, fallback: string): string {
  if (typeof payload === 'object' && payload !== null) {
    const obj = payload as Record<string, unknown>;
    if (typeof obj.detail === 'string' && obj.detail.trim().length > 0) {
      return obj.detail;
    }
    if (typeof obj.message === 'string' && obj.message.trim().length > 0) {
      return obj.message;
    }
    if (typeof obj.error === 'string' && obj.error.trim().length > 0) {
      return obj.error;
    }
  }
  return fallback;
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<ApiResponse<T>> {
  const method = options.method ?? 'GET';
  const auth = options.auth ?? true;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...options.headers,
  };

  if (auth) {
    const token = storage.getToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  let body: BodyInit | undefined;
  if (options.body !== undefined) {
    if (options.body instanceof FormData || typeof options.body === 'string') {
      body = options.body;
    } else {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(options.body);
    }
  }

  const cachedEntry =
    method === 'GET' && options.etagKey ? storage.getEtagEntry<T>(options.etagKey) : null;
  if (cachedEntry?.etag) {
    headers['If-None-Match'] = cachedEntry.etag;
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetch(buildUrl(path), {
      method,
      headers,
      body,
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiError(408, 'La solicitud tardó demasiado. Intenta nuevamente.');
    }
    throw new ApiError(0, 'Sin conexión con el servidor BSH.');
  } finally {
    window.clearTimeout(timeoutId);
  }

  // Handle 304 Not Modified cleanly using cached payload
  if (response.status === 304 && cachedEntry) {
    return {
      status: 304,
      data: cachedEntry.data,
      etag: cachedEntry.etag,
      fromCache: true,
    };
  }

  // Handle 401 Unauthorized: clear session without touching offline vault
  if (response.status === 401) {
    storage.clearSession();
    onUnauthorizedHandler?.();
    let payload: unknown = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
    throw new ApiError(
      401,
      extractErrorMessage(payload, 'Tu sesión expiró. Inicia sesión de nuevo.'),
      payload,
    );
  }

  const contentType = response.headers.get('content-type') ?? '';
  let payload: unknown = null;
  if (response.status !== 204) {
    if (contentType.includes('application/json')) {
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }
    } else {
      try {
        payload = await response.text();
      } catch {
        payload = null;
      }
    }
  }

  if (!response.ok) {
    throw new ApiError(
      response.status,
      extractErrorMessage(payload, `Error de servidor (${response.status}).`),
      payload,
    );
  }

  const etag = response.headers.get('etag');
  if (method === 'GET' && options.etagKey && etag) {
    storage.setEtagEntry(options.etagKey, etag, payload as T);
  }

  return {
    status: response.status,
    data: payload as T,
    etag,
    fromCache: false,
  };
}
