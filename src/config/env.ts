/// <reference types="vite/client" />

export interface EnvConfig {
  readonly apiBaseUrl: string;
}

const DEFAULT_API_BASE_URL = 'http://localhost:8000';

function normalizeBaseUrl(raw: string | undefined): string {
  const value = (raw ?? DEFAULT_API_BASE_URL).trim();
  return value.replace(/\/+$/, '');
}

export const env: EnvConfig = {
  apiBaseUrl: normalizeBaseUrl(import.meta.env.VITE_BSH_API_BASE_URL),
};
