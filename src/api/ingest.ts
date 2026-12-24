/* ==========================================================================
   BSH (Banshee) — Ingest API
   POST /api/deezer/ingest | /api/youtube/ingest | /api/tracks/upload | GET /api/jobs/{id}
   ========================================================================== */

import { apiRequest } from './client.ts';

export type JobStatus = 'queued' | 'processing' | 'ready' | 'failed';

export interface IngestJob {
  readonly job_id: string;
  readonly track_id?: string | null;
  readonly title: string;
  readonly artist: string;
  readonly status: JobStatus;
  readonly progress: number;
  readonly stage: string;
  readonly error_message?: string | null;
  readonly chip_refunded?: boolean;
  readonly source: 'deezer' | 'youtube' | 'indie';
}

export interface IndieUploadPayload {
  readonly audio: File;
  readonly cover?: File | null;
  readonly title: string;
  readonly artist: string;
  readonly album?: string;
  readonly visibility: 'public' | 'unlisted';
}

export async function ingestFromDeezer(deezerId: string, title: string, artist: string): Promise<IngestJob> {
  const res = await apiRequest<Partial<IngestJob>>('/api/deezer/ingest', {
    method: 'POST',
    body: { deezer_id: deezerId },
  });
  return {
    job_id: res.data.job_id ?? `dz-${deezerId}`,
    track_id: res.data.track_id ?? null,
    title: res.data.title ?? title,
    artist: res.data.artist ?? artist,
    status: res.data.status ?? 'queued',
    progress: res.data.progress ?? 0,
    stage: res.data.stage ?? 'en cola de ingesta',
    source: 'deezer',
  };
}

export async function ingestFromYouTube(url: string, title = 'Pista YouTube', artist = 'Externo'): Promise<IngestJob> {
  const res = await apiRequest<Partial<IngestJob>>('/api/youtube/ingest', {
    method: 'POST',
    body: { url },
  });
  return {
    job_id: res.data.job_id ?? `yt-${Date.now()}`,
    track_id: res.data.track_id ?? null,
    title: res.data.title ?? title,
    artist: res.data.artist ?? artist,
    status: res.data.status ?? 'queued',
    progress: res.data.progress ?? 0,
    stage: res.data.stage ?? 'en cola de ingesta',
    source: 'youtube',
  };
}

export async function uploadIndieTrack(payload: IndieUploadPayload): Promise<IngestJob> {
  const form = new FormData();
  form.append('audio', payload.audio);
  if (payload.cover) {
    form.append('cover', payload.cover);
  }
  form.append('title', payload.title);
  form.append('artist', payload.artist);
  if (payload.album) {
    form.append('album', payload.album);
  }
  form.append('visibility', payload.visibility);

  const res = await apiRequest<Partial<IngestJob>>('/api/tracks/upload', {
    method: 'POST',
    body: form,
    timeoutMs: 60_000,
  });

  return {
    job_id: res.data.job_id ?? `indie-${Date.now()}`,
    track_id: res.data.track_id ?? null,
    title: res.data.title ?? payload.title,
    artist: res.data.artist ?? payload.artist,
    status: res.data.status ?? 'queued',
    progress: res.data.progress ?? 0,
    stage: res.data.stage ?? 'validando con ffprobe',
    source: 'indie',
  };
}

export async function fetchIngestJob(jobId: string): Promise<IngestJob> {
  const res = await apiRequest<IngestJob>(`/api/jobs/${encodeURIComponent(jobId)}`, {
    method: 'GET',
  });
  return res.data;
}
