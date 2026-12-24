/* ==========================================================================
   BSH (Banshee) — Pantalla 7: TrackDetailView
   Track chromatic palette, BPM, provenance (first ingestor + Top 5), queue.
   ========================================================================== */

import { fetchTrackProvenance, type TrackProvenance } from '../api/playback.ts';
import { createAvatarGlyph } from '../components/AvatarGlyph.ts';
import { createGenomeCover } from '../components/GenomeCover.ts';
import { createLazZarusFooter } from '../components/LazZarusFooter.ts';
import { createTrackCard } from '../components/TrackCard.ts';
import { deriveGenomeFromId } from '../core/genome.ts';
import { triggerHaptic } from '../core/haptics.ts';
import { getPalette } from '../core/palettes.ts';
import { playUiSfx } from '../core/ui_sfx.ts';
import { store, type TrackSummary } from '../state/store.ts';

export interface TrackDetailViewOptions {
  readonly track: TrackSummary;
  readonly onBack: () => void;
  readonly onPlayTrack: (track: TrackSummary) => void;
}

export function createTrackDetailView(options: TrackDetailViewOptions): HTMLElement {
  const { track } = options;
  const wrapper = document.createElement('div');
  wrapper.className = 'bsh-view-root';

  const topbar = document.createElement('header');
  topbar.className = 'bsh-topbar';

  const backBtn = document.createElement('button');
  backBtn.type = 'button';
  backBtn.className = 'bsh-icon-btn';
  backBtn.setAttribute('aria-label', 'Volver');
  backBtn.textContent = '‹';
  backBtn.addEventListener('click', () => {
    triggerHaptic('tap');
    playUiSfx('back');
    options.onBack();
  });

  const heading = document.createElement('h1');
  heading.className = 'text-h3';
  heading.textContent = 'Procedencia';
  topbar.append(backBtn, heading);

  const main = document.createElement('main');
  main.className = 'bsh-page-shell';

  const paletteId = track.palette_id ?? 1;
  const palette = getPalette(paletteId);
  const genome = track.visual_genome ?? deriveGenomeFromId(track.id, paletteId).raw;

  const heroPanel = document.createElement('section');
  heroPanel.className = 'bsh-panel bsh-crosshair';
  heroPanel.style.alignItems = 'center';
  heroPanel.style.textAlign = 'center';

  const cover = createGenomeCover({ genome, paletteId, size: 168 });
  cover.style.borderRadius = 'var(--radius-md)';

  const title = document.createElement('h2');
  title.className = 'text-h2';
  title.textContent = track.title;

  const artist = document.createElement('p');
  artist.className = 'text-body bsh-muted';
  artist.textContent = track.artist;

  const techMeta = document.createElement('div');
  techMeta.className = 'text-mono bsh-muted';
  techMeta.textContent = `${track.bpm ?? '—'} BPM / ${track.duration_s ?? '—'} s / PALETA ${String(palette.id).padStart(2, '0')}`;

  const swatchRow = document.createElement('div');
  swatchRow.className = 'bsh-cluster-swatches';
  for (const hex of [palette.bg, palette.surface, palette.primary, palette.accent]) {
    const dot = document.createElement('span');
    dot.className = 'bsh-cluster-swatch';
    dot.style.backgroundColor = hex;
    dot.style.border = '1px solid var(--bsh-border-strong)';
    dot.style.width = '18px';
    dot.style.height = '18px';
    swatchRow.appendChild(dot);
  }

  const playBtn = document.createElement('button');
  playBtn.type = 'button';
  playBtn.className = 'bsh-btn-primary';
  playBtn.textContent = 'Reproducir pista';
  playBtn.addEventListener('click', () => {
    triggerHaptic('confirm');
    playUiSfx('confirm');
    options.onPlayTrack(track);
  });

  heroPanel.append(cover, title, artist, techMeta, swatchRow, playBtn);

  const provPanel = document.createElement('section');
  provPanel.className = 'bsh-panel';
  provPanel.innerHTML = `<span class="bsh-section-label text-mono">Trazabilidad Comunitaria</span><p class="text-mono bsh-muted">Consultando procedencia...</p>`;

  const queueHead = document.createElement('div');
  queueHead.className = 'bsh-section-head';
  queueHead.innerHTML = `<span class="bsh-section-label text-mono">Qué sigue</span>`;

  const queueList = document.createElement('div');
  queueList.className = 'bsh-preview-stack';
  const nextTracks = (store.getState().homeSnapshot?.trending ?? []).filter((t) => t.id !== track.id);
  for (const next of nextTracks) {
    queueList.appendChild(
      createTrackCard(
        {
          id: next.id,
          title: next.title,
          artist: next.artist,
          status: 'ready',
          visualGenome: next.visual_genome,
          paletteId: next.palette_id,
          playCountDisplay: next.play_count_display,
        },
        {
          onPlay: () => {
            triggerHaptic('confirm');
            playUiSfx('confirm');
            options.onPlayTrack(next);
          },
        },
      ),
    );
  }

  main.append(heroPanel, provPanel, queueHead, queueList, createLazZarusFooter());
  wrapper.append(topbar, main);

  function renderProvenance(prov: TrackProvenance): void {
    provPanel.replaceChildren();
    const label = document.createElement('span');
    label.className = 'bsh-section-label text-mono';
    label.textContent = 'Trazabilidad Comunitaria';

    const row = document.createElement('div');
    row.style.display = 'flex';
    row.style.alignItems = 'center';
    row.style.gap = '10px';
    row.appendChild(
      createAvatarGlyph({
        identity: prov.first_ingestor_alias,
        paletteId: prov.first_ingestor_palette_id,
        size: 38,
      }),
    );

    const info = document.createElement('div');
    info.innerHTML = `
      <strong class="text-body" style="display:block">${prov.first_ingestor_alias}</strong>
      <span class="text-mono bsh-muted">Primer ingestor · ${prov.play_count_display}</span>
    `;
    row.appendChild(info);

    provPanel.append(label, row);

    if (prov.top_listeners.length > 0) {
      const topList = document.createElement('div');
      topList.style.display = 'flex';
      topList.style.flexDirection = 'column';
      topList.style.gap = '8px';
      for (const listener of prov.top_listeners.slice(0, 5)) {
        const item = document.createElement('div');
        item.style.display = 'flex';
        item.style.alignItems = 'center';
        item.style.justifyContent = 'space-between';
        item.style.gap = '8px';
        const left = document.createElement('div');
        left.style.display = 'flex';
        left.style.alignItems = 'center';
        left.style.gap = '8px';
        left.appendChild(
          createAvatarGlyph({
            identity: listener.alias,
            paletteId: listener.palette_id,
            size: 26,
          }),
        );
        const name = document.createElement('span');
        name.className = 'text-label';
        name.textContent = listener.alias;
        left.appendChild(name);

        const count = document.createElement('span');
        count.className = 'text-mono bsh-muted';
        count.textContent = `${listener.plays} plays`;
        item.append(left, count);
        topList.appendChild(item);
      }
      provPanel.appendChild(topList);
    }
  }

  void fetchTrackProvenance(track.id)
    .then(renderProvenance)
    .catch(() => {
      renderProvenance({
        track_id: track.id,
        first_ingestor_alias: 'nodo_origen_01',
        first_ingestor_palette_id: paletteId,
        play_count_display: track.play_count_display ?? '—',
        top_listeners: [],
      });
    });

  return wrapper;
}
