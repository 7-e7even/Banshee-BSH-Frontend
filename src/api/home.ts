/* ==========================================================================
   BSH (Banshee) — Home API (GET /api/home with ETag)
   ========================================================================== */

import { apiRequest } from './client.ts';
import { store, type HomeSnapshot } from '../state/store.ts';
import { packVisualGenome } from '../core/genome.ts';

const HOME_ETAG_KEY = 'home_snapshot';

export const DEFAULT_HOME_SNAPSHOT: HomeSnapshot = {
  quota: {
    remaining_chips: 2,
    max_chips: 3,
    resets_at: new Date(Date.now() + (8 * 3600 + 12 * 60 + 47) * 1000).toISOString(),
  },
  exclusives: [
    {
      id: 'bsh-indie-01',
      title: 'Ritual Nocturno',
      artist: 'Los Fragmentos',
      duration_s: 214,
      bpm: 124,
      palette_id: 4,
      visual_genome: packVisualGenome({ shape: 3, symmetry: 6, texture: 2, motion: 8, paletteId: 4, seed: 312 }),
      is_indie: true,
      play_count_display: '12.4k escuchas',
    },
    {
      id: 'bsh-indie-02',
      title: 'Estática de Neón',
      artist: 'Bruma Sintética',
      duration_s: 198,
      bpm: 130,
      palette_id: 1,
      visual_genome: packVisualGenome({ shape: 5, symmetry: 4, texture: 7, motion: 9, paletteId: 1, seed: 511 }),
      is_indie: true,
      play_count_display: '8.9k escuchas',
    },
  ],
  cluster: {
    node_label: 'Nodo 12 · Sintético',
    archetype: 'Electrónica / Experimental',
    description: 'Tus gustos se inclinan hacia sonoridades electrónicas y vanguardistas.',
    accent_palette_ids: [4, 1, 2],
    cluster_genome: packVisualGenome({ shape: 4, symmetry: 8, texture: 3, motion: 6, paletteId: 4, seed: 777 }),
  },
  trending: [
    {
      id: 'bsh-node-01',
      title: 'Nebula Drive',
      artist: 'The Voiders',
      duration_s: 242,
      bpm: 118,
      palette_id: 0,
      visual_genome: packVisualGenome({ shape: 2, symmetry: 5, texture: 4, motion: 5, paletteId: 0, seed: 109 }),
      play_count_display: '98.7k escuchas',
    },
    {
      id: 'bsh-node-02',
      title: 'Códigos de Luz',
      artist: 'Resonancia 8',
      duration_s: 205,
      bpm: 128,
      palette_id: 2,
      visual_genome: packVisualGenome({ shape: 6, symmetry: 7, texture: 5, motion: 7, paletteId: 2, seed: 420 }),
      play_count_display: '54.1k escuchas',
    },
  ],
};

export async function fetchHomeSnapshot(): Promise<HomeSnapshot> {
  try {
    const res = await apiRequest<HomeSnapshot>('/api/home', {
      method: 'GET',
      etagKey: HOME_ETAG_KEY,
    });
    store.setHomeSnapshot(res.data);
    return res.data;
  } catch {
    const fallback = store.getState().homeSnapshot ?? DEFAULT_HOME_SNAPSHOT;
    store.setHomeSnapshot(fallback);
    return fallback;
  }
}
