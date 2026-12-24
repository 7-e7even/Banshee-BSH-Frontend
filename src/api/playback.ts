/* ==========================================================================
   BSH (Banshee) — Playback & Provenance API
   GET /api/tracks/{id}/provenance | /api/plays/batch (completed in Layer 4)
   ========================================================================== */

import { apiRequest } from './client.ts';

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

export async function fetchTrackProvenance(trackId: string): Promise<TrackProvenance> {
  const res = await apiRequest<TrackProvenance>(
    `/api/tracks/${encodeURIComponent(trackId)}/provenance`,
    { method: 'GET' },
  );
  return res.data;
}
