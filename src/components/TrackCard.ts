/* ==========================================================================
   BSH (Banshee) — TrackCard Component
   States: ready | processing (0..100 segmented + stage) | failed | indie badge
   ========================================================================== */

import { deriveGenomeFromId } from '../core/genome.ts';
import { createGenomeCover } from './GenomeCover.ts';

export type TrackCardStatus = 'ready' | 'processing' | 'failed';

export interface TrackCardData {
  readonly id: string;
  readonly title: string;
  readonly artist: string;
  readonly status: TrackCardStatus;
  readonly isIndie?: boolean;
  readonly featured?: boolean;
  readonly coverUrl?: string | null;
  readonly visualGenome?: number;
  readonly paletteId?: number;
  readonly playCountDisplay?: string;
  /** Processing state fields */
  readonly progress?: number;
  readonly stage?: string;
  /** Failed state fields (user-safe message, no stack traces) */
  readonly errorMessage?: string;
  readonly chipRefunded?: boolean;
}

export interface TrackCardCallbacks {
  readonly onPlay?: (trackId: string) => void;
  readonly onRetry?: (trackId: string) => void;
  readonly onSelect?: (trackId: string) => void;
}

const PLAY_ICON_SVG = `<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M4 2.5l9.5 5.5L4 13.5V2.5z"/></svg>`;

function buildCoverElement(track: TrackCardData): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'bsh-track-card__cover';

  if (track.coverUrl) {
    const img = document.createElement('img');
    img.src = track.coverUrl;
    img.alt = `${track.title} — ${track.artist}`;
    img.loading = 'lazy';
    wrap.appendChild(img);
    return wrap;
  }

  const genome =
    track.visualGenome ?? deriveGenomeFromId(`${track.id}:${track.title}`, track.paletteId).raw;
  const cover = createGenomeCover({
    genome,
    paletteId: track.paletteId,
  });
  cover.style.width = '100%';
  cover.style.height = '100%';
  cover.style.border = 'none';
  wrap.appendChild(cover);
  return wrap;
}

function buildSegmentedProgress(progress: number): HTMLElement {
  const totalSegments = 12;
  const clamped = Math.max(0, Math.min(100, Math.round(progress)));
  const activeCount = Math.round((clamped / 100) * totalSegments);

  const bar = document.createElement('div');
  bar.className = 'bsh-segmented-progress';
  bar.setAttribute('role', 'progressbar');
  bar.setAttribute('aria-valuemin', '0');
  bar.setAttribute('aria-valuemax', '100');
  bar.setAttribute('aria-valuenow', String(clamped));

  for (let i = 0; i < totalSegments; i++) {
    const seg = document.createElement('span');
    seg.className =
      i < activeCount
        ? 'bsh-segmented-progress__seg bsh-segmented-progress__seg--active'
        : 'bsh-segmented-progress__seg';
    bar.appendChild(seg);
  }
  return bar;
}

export function createTrackCard(
  track: TrackCardData,
  callbacks: TrackCardCallbacks = {},
): HTMLElement {
  const card = document.createElement('article');
  const classes = ['bsh-track-card', `bsh-track-card--${track.status}`];
  if (track.featured) {
    classes.push('bsh-track-card--featured');
  }
  card.className = classes.join(' ');
  card.dataset.trackId = track.id;

  const cover = buildCoverElement(track);
  card.appendChild(cover);

  const body = document.createElement('div');
  body.className = 'bsh-track-card__body';

  const topRow = document.createElement('div');
  topRow.className = 'bsh-track-card__top-row';

  if (track.isIndie) {
    const badge = document.createElement('span');
    badge.className = 'bsh-badge bsh-badge--indie';
    badge.textContent = 'INDIE';
    topRow.appendChild(badge);
  }

  if (track.status === 'processing') {
    const badge = document.createElement('span');
    badge.className = 'bsh-badge bsh-badge--processing';
    badge.textContent = `${Math.max(0, Math.min(100, Math.round(track.progress ?? 0)))}%`;
    topRow.appendChild(badge);
  } else if (track.status === 'failed') {
    const badge = document.createElement('span');
    badge.className = 'bsh-badge bsh-badge--failed';
    badge.textContent = 'ERROR';
    topRow.appendChild(badge);
  }

  if (topRow.childElementCount > 0) {
    body.appendChild(topRow);
  }

  const title = document.createElement('h3');
  title.className = track.featured ? 'bsh-track-card__title text-h3' : 'bsh-track-card__title text-body';
  title.style.fontWeight = '600';
  title.textContent = track.title;
  body.appendChild(title);

  const artist = document.createElement('p');
  artist.className = 'bsh-track-card__artist';
  artist.textContent = track.artist;
  body.appendChild(artist);

  if (track.status === 'ready') {
    const meta = document.createElement('div');
    meta.className = 'bsh-track-card__meta text-mono';
    meta.textContent = track.playCountDisplay ? `▶ ${track.playCountDisplay}` : '▶ Lista para escuchar';
    body.appendChild(meta);
  } else if (track.status === 'processing') {
    body.appendChild(buildSegmentedProgress(track.progress ?? 0));
    const stage = document.createElement('div');
    stage.className = 'bsh-track-card__meta text-mono';
    stage.textContent = track.stage ?? 'procesando audio';
    body.appendChild(stage);
  } else {
    const err = document.createElement('div');
    err.className = 'bsh-track-card__meta bsh-track-card__error-note text-mono';
    const baseMsg = track.errorMessage ?? 'No se pudo procesar la pista.';
    err.textContent = track.chipRefunded ? `${baseMsg} · Ficha reembolsada` : baseMsg;
    body.appendChild(err);
  }

  card.appendChild(body);

  if (track.status === 'ready') {
    const playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.className = 'bsh-track-card__play-btn';
    playBtn.setAttribute('aria-label', `Reproducir ${track.title}`);
    playBtn.innerHTML = PLAY_ICON_SVG;
    playBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onPlay?.(track.id);
    });
    card.appendChild(playBtn);
  } else if (track.status === 'failed' && callbacks.onRetry) {
    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'bsh-track-card__retry-btn';
    retryBtn.textContent = 'Reintentar';
    retryBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onRetry?.(track.id);
    });
    card.appendChild(retryBtn);
  }

  if (callbacks.onSelect) {
    card.style.cursor = 'pointer';
    card.addEventListener('click', () => callbacks.onSelect?.(track.id));
  }

  return card;
}
