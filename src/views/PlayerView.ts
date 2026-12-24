/* ==========================================================================
   BSH (Banshee) — Pantalla 6: PlayerView (Modo Juego vs Modo Fijo)
   Reactive 2D sphere fallback fed by .bshm nibbles + visual_genome.
   No music audio passes through Web Audio (Media3 runs natively on Android).
   ========================================================================== */

import { deriveGenomeFromId } from '../core/genome.ts';
import { triggerHaptic } from '../core/haptics.ts';
import { synthesizeMotionEnvelope } from '../core/motion_decoder.ts';
import { applyPalette } from '../core/palettes.ts';
import { playUiSfx } from '../core/ui_sfx.ts';
import { createFallback2DSphere } from '../render/fallback2d.ts';
import { store, type TrackSummary, type UiMode } from '../state/store.ts';

export interface PlayerViewOptions {
  readonly track: TrackSummary;
  readonly onBack: () => void;
  readonly onOpenDetail: (track: TrackSummary) => void;
  readonly onPlayTick?: (track: TrackSummary, deltaMs: number) => void;
  readonly onNext?: () => void;
  readonly onPrev?: () => void;
}

export interface PlayerViewHandle {
  readonly element: HTMLElement;
  destroy(): void;
}

const ICON_PREV = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M6 6h2v12H6zm3.5 6l8.5 6V6z"/></svg>`;
const ICON_NEXT = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M6 18l8.5-6L6 6zm10-12v12h2V6z"/></svg>`;
const ICON_PLAY = `<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>`;
const ICON_PAUSE = `<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>`;

function formatTime(ms: number): string {
  const totalS = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalS / 60);
  const s = totalS % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function createPlayerView(options: PlayerViewOptions): PlayerViewHandle {
  const { track } = options;
  const durationMs = Math.max(60, track.duration_s ?? 198) * 1000;
  const genomeRaw = track.visual_genome ?? deriveGenomeFromId(track.id, track.palette_id).raw;
  const paletteId = track.palette_id ?? 4;
  applyPalette(paletteId);

  const envelope = synthesizeMotionEnvelope(genomeRaw, durationMs / 1000, track.bpm ?? 124);

  let isPlaying = store.getState().playbackState === 'playing';
  let positionMs = 0;
  let uiMode: UiMode = store.getState().uiMode;

  const root = document.createElement('section');
  root.className = 'bsh-player-shell';

  // Top bar
  const top = document.createElement('div');
  top.className = 'bsh-player-top';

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

  const modeBtn = document.createElement('button');
  modeBtn.type = 'button';
  modeBtn.className = 'bsh-player-mode-toggle';

  const infoBtn = document.createElement('button');
  infoBtn.type = 'button';
  infoBtn.className = 'bsh-icon-btn text-mono';
  infoBtn.setAttribute('aria-label', 'Procedencia');
  infoBtn.textContent = 'i';
  infoBtn.addEventListener('click', () => {
    triggerHaptic('tap');
    playUiSfx('select');
    options.onOpenDetail(track);
  });

  top.append(backBtn, modeBtn, infoBtn);

  // Reactive sphere stage
  const stage = document.createElement('div');
  stage.className = 'bsh-player-stage';
  const canvas = document.createElement('canvas');
  canvas.className = 'bsh-player-canvas';
  canvas.setAttribute('aria-label', `Visualizador reactivo para ${track.title}`);
  stage.appendChild(canvas);

  // Metadata
  const meta = document.createElement('div');
  meta.className = 'bsh-player-meta';
  meta.innerHTML = `
    <span class="text-mono bsh-muted">${track.bpm ?? 124} BPM / PALETA ${String(paletteId).padStart(2, '0')} / .BSHM</span>
    <h1 class="text-h2">${track.title}</h1>
    <p class="text-body bsh-muted">${track.artist}</p>
  `;

  // Control Dock (draggable in Modo Juego with elastic rebound using transform only)
  const dock = document.createElement('div');
  dock.className = 'bsh-player-dock bsh-player-dock--spring';

  const progressWrap = document.createElement('div');
  progressWrap.className = 'bsh-player-progress';

  const seek = document.createElement('input');
  seek.type = 'range';
  seek.className = 'bsh-player-seek';
  seek.min = '0';
  seek.max = String(durationMs);
  seek.value = '0';

  const times = document.createElement('div');
  times.className = 'bsh-player-times text-mono';
  const curLabel = document.createElement('span');
  curLabel.textContent = '00:00';
  const durLabel = document.createElement('span');
  durLabel.textContent = formatTime(durationMs);
  times.append(curLabel, durLabel);

  progressWrap.append(seek, times);

  const transport = document.createElement('div');
  transport.className = 'bsh-player-transport';

  const prevBtn = document.createElement('button');
  prevBtn.type = 'button';
  prevBtn.className = 'bsh-player-ctrl-btn';
  prevBtn.setAttribute('aria-label', 'Anterior');
  prevBtn.innerHTML = ICON_PREV;
  prevBtn.addEventListener('click', () => {
    triggerHaptic('tap');
    playUiSfx('back');
    positionMs = 0;
    syncTimeUi();
    options.onPrev?.();
  });

  const playBtn = document.createElement('button');
  playBtn.type = 'button';
  playBtn.className = 'bsh-player-ctrl-btn bsh-player-ctrl-btn--primary';
  playBtn.setAttribute('aria-label', 'Reproducir o pausar');

  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'bsh-player-ctrl-btn';
  nextBtn.setAttribute('aria-label', 'Siguiente');
  nextBtn.innerHTML = ICON_NEXT;
  nextBtn.addEventListener('click', () => {
    triggerHaptic('tap');
    playUiSfx('navigate');
    options.onNext?.();
  });

  transport.append(prevBtn, playBtn, nextBtn);

  const hint = document.createElement('span');
  hint.className = 'bsh-player-hint text-mono';

  dock.append(progressWrap, transport, hint);
  root.append(top, stage, meta, dock);

  function syncPlayUi(): void {
    playBtn.innerHTML = isPlaying ? ICON_PAUSE : ICON_PLAY;
  }

  function syncTimeUi(): void {
    seek.value = String(Math.min(durationMs, Math.round(positionMs)));
    curLabel.textContent = formatTime(positionMs);
  }

  function syncModeUi(): void {
    const isPlayMode = uiMode === 'play';
    modeBtn.textContent = isPlayMode ? '✦ Modo Juego' : 'Modo Fijo';
    modeBtn.classList.toggle('bsh-player-mode-toggle--play', isPlayMode);
    dock.classList.toggle('bsh-player-dock--play', isPlayMode);
    hint.textContent = isPlayMode
      ? 'Arrastra el panel y suelta para rebote elástico'
      : 'Controles fijos para una mano · BY LAZZARUS';
    if (!isPlayMode) {
      dock.style.transform = 'translate3d(0px, 0px, 0px)';
    }
  }

  modeBtn.addEventListener('click', () => {
    uiMode = uiMode === 'play' ? 'fixed' : 'play';
    store.setUiMode(uiMode);
    triggerHaptic('select');
    playUiSfx('navigate');
    syncModeUi();
  });

  playBtn.addEventListener('click', () => {
    isPlaying = !isPlaying;
    store.setPlaybackState(isPlaying ? 'playing' : 'paused');
    triggerHaptic('confirm');
    playUiSfx(isPlaying ? 'confirm' : 'back');
    syncPlayUi();
  });

  seek.addEventListener('input', () => {
    positionMs = Number(seek.value) || 0;
    syncTimeUi();
  });

  // Pointer Events drag + elastic rebound (transform only) for Modo Juego
  let dragging = false;
  let startX = 0;
  let startY = 0;

  dock.addEventListener('pointerdown', (e) => {
    if (uiMode !== 'play') {
      return;
    }
    const target = e.target as HTMLElement;
    if (target.closest('button') || target.closest('input')) {
      return;
    }
    dragging = true;
    startX = e.clientX;
    startY = e.clientY;
    dock.classList.remove('bsh-player-dock--spring');
    dock.setPointerCapture(e.pointerId);
  });

  dock.addEventListener('pointermove', (e) => {
    if (!dragging) {
      return;
    }
    const dx = Math.max(-72, Math.min(72, e.clientX - startX));
    const dy = Math.max(-96, Math.min(36, e.clientY - startY));
    dock.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0px) rotate(${(dx * 0.04).toFixed(2)}deg)`;
  });

  function endDrag(): void {
    if (!dragging) {
      return;
    }
    dragging = false;
    triggerHaptic('tap');
    dock.classList.add('bsh-player-dock--spring');
    dock.style.transform = 'translate3d(0px, 0px, 0px)';
  }

  dock.addEventListener('pointerup', endDrag);
  dock.addEventListener('pointercancel', endDrag);

  // Local clock tick (simulated playback timeline while Media3 native bridge attaches in Layer 5)
  const TICK_MS = 250;
  const clockId = window.setInterval(() => {
    if (!isPlaying) {
      return;
    }
    positionMs = Math.min(durationMs, positionMs + TICK_MS);
    syncTimeUi();
    options.onPlayTick?.(track, TICK_MS);
    if (positionMs >= durationMs) {
      isPlaying = false;
      store.setPlaybackState('paused');
      syncPlayUi();
    }
  }, TICK_MS);

  const renderer = createFallback2DSphere({
    canvas,
    genomeRaw,
    paletteId,
    envelope,
    getPositionMs: () => positionMs,
    isPlaying: () => isPlaying,
  });

  syncPlayUi();
  syncModeUi();
  syncTimeUi();

  return {
    element: root,
    destroy(): void {
      window.clearInterval(clockId);
      renderer.destroy();
    },
  };
}
