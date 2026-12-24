/* ==========================================================================
   BSH (Banshee) — Hybrid Search API
   GET /api/search?q=&min_s=60&max_s=600&mode=local|deezer|vector
   ========================================================================== */

import { apiRequest } from './client.ts';
import type { TrackSummary } from '../state/store.ts';

export type SearchMode = 'local' | 'deezer' | 'vector';

export interface DeezerResultItem {
  readonly deezer_id: string;
  readonly title: string;
  readonly artist: string;
  readonly duration_s: number;
  readonly preview_url?: string | null;
  readonly external_url?: string | null;
  readonly cover_url?: string | null;
}

export interface SearchResponse {
  readonly mode: SearchMode;
  readonly local: readonly TrackSummary[];
  readonly deezer: readonly DeezerResultItem[];
  readonly vector: readonly TrackSummary[];
}

export interface SearchQuery {
  readonly q: string;
  readonly minS?: number;
  readonly maxS?: number;
  readonly mode: SearchMode;
}

export async function searchCatalog(query: SearchQuery): Promise<SearchResponse> {
  const minS = Math.max(60, Math.min(600, Math.round(query.minS ?? 60)));
  const maxS = Math.max(minS, Math.min(600, Math.round(query.maxS ?? 600)));
  const params = new URLSearchParams({
    q: query.q.trim(),
    min_s: String(minS),
    max_s: String(maxS),
    mode: query.mode,
  });

  const res = await apiRequest<Partial<SearchResponse>>(`/api/search?${params.toString()}`, {
    method: 'GET',
  });

  return {
    mode: query.mode,
    local: res.data.local ?? [],
    deezer: res.data.deezer ?? [],
    vector: res.data.vector ?? [],
  };
}
