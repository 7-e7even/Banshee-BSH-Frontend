/* ==========================================================================
   BSH (Banshee) — Offline Device & Hardware-Backed License API
   POST /api/offline/devices/register
   POST /api/tracks/{id}/offline-license
   POST /api/offline/licenses/renew
   ========================================================================== */

import { apiRequest } from './client.ts';

export interface DeviceRegisterRequest {
  readonly device_id: string;
  readonly platform: 'android';
  readonly hardware_backed: boolean;
  readonly public_key_pem?: string;
}

export interface DeviceRegisterResponse {
  readonly device_id: string;
  readonly dwk_wrapped_b64: string;
  readonly expires_at: string;
}

export interface OfflineLicenseResponse {
  readonly track_id: string;
  readonly license_id: string;
  readonly wrapped_key_b64: string;
  readonly iv_b64: string;
  readonly expires_at: string;
}

export async function registerOfflineDevice(
  payload: DeviceRegisterRequest,
): Promise<DeviceRegisterResponse> {
  const res = await apiRequest<DeviceRegisterResponse>('/api/offline/devices/register', {
    method: 'POST',
    body: payload,
  });
  return res.data;
}

export async function requestOfflineLicense(
  trackId: string,
  deviceId: string,
): Promise<OfflineLicenseResponse> {
  const res = await apiRequest<OfflineLicenseResponse>(
    `/api/tracks/${encodeURIComponent(trackId)}/offline-license`,
    {
      method: 'POST',
      body: { device_id: deviceId },
    },
  );
  return res.data;
}

export async function renewOfflineLicenses(
  deviceId: string,
  licenseIds: readonly string[],
): Promise<readonly OfflineLicenseResponse[]> {
  const res = await apiRequest<readonly OfflineLicenseResponse[]>('/api/offline/licenses/renew', {
    method: 'POST',
    body: { device_id: deviceId, license_ids: licenseIds },
  });
  return res.data;
}
