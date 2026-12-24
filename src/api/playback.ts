/* ==========================================================================
   BSH (Banshee) — Playback, Provenance & Batched Offline-Resilient Telemetry
   GET  /api/tracks/{id}/provenance
   POST /api/plays/batch  (batches up to 100 events, >= 30s or >= 50% duration)
   ========================================================================== */

import { apiRequest } from './client.ts';
import { store, type PendingPlayEvent, type TrackSummary } from '../state/store.ts';

export const PLAY_THRESHOLD_MS = 30_000;
export const PLAY_THRESHOLD_RATIO = 0.5;
export const PLAY_BATCH_MAX = 100;

export interface ProvenanceTopListener {
  readonly alias: string;
  readonly palette_id: number;
  readonly plays: number;
}

export interface TrackProvenance {
  readonly track_id: string;
  readonly first_ingestor_alias: string;
  readonly first_ingestor_palette_id: number;
  readonly play_count_display: string;
  readonly top_listeners: readonly ProvenanceTopListener[];
}

export interface PlayBatchResponse {
  readonly accepted: readonly string[];
  readonly duplicates: readonly string[];
}

interface ActiveSession {
  readonly trackId: string;
  readonly durationMs: number;
  listenedMs: number;
  recorded: boolean;
}

let activeSession: ActiveSession | null = null;
let flushing = false;
let autoFlushInitialized = false;

function generateUuidV4(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export async function fetchTrackProvenance(trackId: string): Promise<TrackProvenance> {
  const res = await apiRequest<TrackProvenance>(
    `/api/tracks/${encodeURIComponent(trackId)}/provenance`,
    { method: 'GET' },
  );
  return res.data;
}

function enqueuePlayEvent(event: PendingPlayEvent): void {
  const current = store.getState().pendingPlays;
  store.setPendingPlays([...current, event]);
}

/**
 * Accumulates real playback time for the active track.
 * Registers a play event ONLY after >= 30,000 ms OR >= 50% of track duration.
 */
export function recordPlayTick(track: TrackSummary, deltaMs: number): void {
  if (!Number.isFinite(deltaMs) || deltaMs <= 0) {
    return;
  }
  ensureAutoFlush();

  const durationMs = Math.max(1000, (track.duration_s ?? 180) * 1000);
  if (!activeSession || activeSession.trackId !== track.id) {
    activeSession = {
      trackId: track.id,
      durationMs,
      listenedMs: 0,
      recorded: false,
    };
  }

  activeSession.listenedMs += deltaMs;
  if (activeSession.recorded) {
    return;
  }

  const meetsTime = activeSession.listenedMs >= PLAY_THRESHOLD_MS;
  const meetsRatio = activeSession.listenedMs >= activeSession.durationMs * PLAY_THRESHOLD_RATIO;
  if (meetsTime || meetsRatio) {
    activeSession.recorded = true;
    enqueuePlayEvent({
      event_id: generateUuidV4(),
      track_id: track.id,
      listened_ms: Math.round(activeSession.listenedMs),
      completed_at: new Date().toISOString(),
    });
    void flushPendingPlays();
  }
}

export function resetPlaySession(): void {
  activeSession = null;
}

/** Flushes up to 100 queued play events to POST /api/plays/batch. */
export async function flushPendingPlays(): Promise<number> {
  if (flushing || !store.getState().token) {
    return 0;
  }
  const queue = store.getState().pendingPlays;
  if (queue.length === 0) {
    return 0;
  }

  flushing = true;
  const batch = queue.slice(0, PLAY_BATCH_MAX);
  try {
    const res = await apiRequest<Partial<PlayBatchResponse>>('/api/plays/batch', {
      method: 'POST',
      body: { events: batch },
    });
    const confirmed = new Set<string>([
      ...(res.data.accepted ?? []),
      ...(res.data.duplicates ?? []),
    ]);
    // If server returned empty arrays without error, keep safety check on explicit IDs
    if (confirmed.size > 0) {
      const remaining = store.getState().pendingPlays.filter((ev) => !confirmed.has(ev.event_id));
      store.setPendingPlays(remaining);
    }
    return confirmed.size;
  } catch {
    // Keep queue persisted locally for retry on reconnect.
    return 0;
  } finally {
    flushing = false;
  }
}

function ensureAutoFlush(): void {
  if (autoFlushInitialized || typeof window === 'undefined') {
    return;
  }
  autoFlushInitialized = true;
  window.addEventListener('online', () => {
    void flushPendingPlays();
  });
  window.setInterval(() => {
    if (navigator.onLine) {
      void flushPendingPlays();
    }
  }, 30_000);
}
