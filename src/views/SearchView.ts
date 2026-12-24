/* ==========================================================================
   BSH (Banshee) — Pantalla 4: SearchView (3-Mode Hybrid + 60–600s Filter)
   Tabs: Local / Bandas | Catálogo Global (Deezer) | Vector / Clúster
   ========================================================================== */

import { searchCatalog, type DeezerResultItem, type SearchMode } from '../api/search.ts';
import { openModalConfirmChip } from '../components/ModalConfirmChip.ts';
import { createTrackCard } from '../components/TrackCard.ts';
import { triggerHaptic } from '../core/haptics.ts';
import { playUiSfx } from '../core/ui_sfx.ts';
import { store, type TrackSummary } from '../state/store.ts';

export interface SearchViewOptions {
  readonly onBack: () => void;
  readonly onPlayTrack: (track: TrackSummary) => void;
  readonly onSelectTrack: (track: TrackSummary) => void;
  readonly onIngestDeezer: (item: DeezerResultItem) => Promise<void>;
}

export interface SearchViewHandle {
  readonly element: HTMLElement;
  destroy(): void;
}

const DEBOUNCE_MS = 280;

export function createSearchView(options: SearchViewOptions): SearchViewHandle {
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

  const title = document.createElement('h1');
  title.className = 'text-h3';
  title.textContent = 'Buscador híbrido';
  topbar.append(backBtn, title);

  const main = document.createElement('main');
  main.className = 'bsh-page-shell';

  const searchBox = document.createElement('div');
  searchBox.className = 'bsh-search-box';
  searchBox.innerHTML = `<span aria-hidden="true">⌕</span>`;
  const input = document.createElement('input');
  input.type = 'search';
  input.placeholder = 'Canción, artista, banda o nodo...';
  input.autocomplete = 'off';
  searchBox.appendChild(input);

  const tabs = document.createElement('div');
  tabs.className = 'bsh-mode-tabs';
  tabs.setAttribute('role', 'tablist');

  const filterRow = document.createElement('div');
  filterRow.className = 'bsh-filter-row';
  filterRow.innerHTML = `<span class="text-mono bsh-muted">DURACIÓN (S)</span>`;
  const durInputs = document.createElement('div');
  durInputs.className = 'bsh-duration-inputs';
  const minInput = document.createElement('input');
  minInput.type = 'number';
  minInput.min = '60';
  minInput.max = '600';
  minInput.value = '60';
  const dash = document.createElement('span');
  dash.className = 'text-mono bsh-muted';
  dash.textContent = '–';
  const maxInput = document.createElement('input');
  maxInput.type = 'number';
  maxInput.min = '60';
  maxInput.max = '600';
  maxInput.value = '600';
  durInputs.append(minInput, dash, maxInput);
  filterRow.appendChild(durInputs);

  const results = document.createElement('div');
  results.className = 'bsh-preview-stack';

  main.append(searchBox, tabs, filterRow, results);
  wrapper.append(topbar, main);

  let mode: SearchMode = 'local';
  let debounceTimer: number | null = null;
  let activePreviewAudio: HTMLAudioElement | null = null;
  let closeModal: (() => void) | null = null;

  function stopPreview(): void {
    if (activePreviewAudio) {
      activePreviewAudio.pause();
      activePreviewAudio.src = '';
      activePreviewAudio = null;
    }
  }

  function renderTabs(): void {
    tabs.replaceChildren();
    const defs: ReadonlyArray<{ readonly id: SearchMode; readonly label: string }> = [
      { id: 'local', label: 'Local / Bandas' },
      { id: 'deezer', label: 'Global (Deezer)' },
      { id: 'vector', label: 'Vector / Clúster' },
    ];
    for (const def of defs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = def.id === mode ? 'bsh-mode-tab bsh-mode-tab--active' : 'bsh-mode-tab';
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', String(def.id === mode));
      btn.textContent = def.label;
      btn.addEventListener('click', () => {
        if (mode === def.id) {
          return;
        }
        triggerHaptic('tap');
        playUiSfx('select');
        mode = def.id;
        renderTabs();
        void executeSearch();
      });
      tabs.appendChild(btn);
    }
  }

  function renderTrackList(items: readonly TrackSummary[], emptyMsg: string): void {
    results.replaceChildren();
    if (items.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'bsh-empty-state text-mono';
      empty.textContent = emptyMsg;
      results.appendChild(empty);
      return;
    }
    for (const track of items) {
      results.appendChild(
        createTrackCard(
          {
            id: track.id,
            title: track.title,
            artist: track.artist,
            status: 'ready',
            isIndie: track.is_indie,
            coverUrl: track.cover_96_url ?? track.cover_url,
            visualGenome: track.visual_genome,
            paletteId: track.palette_id,
            playCountDisplay: track.play_count_display,
          },
          {
            onPlay: () => {
              triggerHaptic('confirm');
              playUiSfx('confirm');
              options.onPlayTrack(track);
            },
            onSelect: () => {
              triggerHaptic('tap');
              playUiSfx('select');
              options.onSelectTrack(track);
            },
          },
        ),
      );
    }
  }

  function renderDeezerList(items: readonly DeezerResultItem[]): void {
    results.replaceChildren();
    if (items.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'bsh-empty-state text-mono';
      empty.textContent = 'Busca un título para consultar el catálogo global de Deezer.';
      results.appendChild(empty);
      return;
    }
    const quota = store.getState().homeSnapshot?.quota;
    const remaining = quota?.remaining_chips ?? 3;
    const maxChips = quota?.max_chips ?? 3;

    for (const item of items) {
      const card = document.createElement('article');
      card.className = 'bsh-deezer-card';

      const row = document.createElement('div');
      row.className = 'bsh-deezer-card__row';
      row.innerHTML = `
        <div style="min-width:0">
          <strong class="text-body" style="font-weight:600;display:block">${item.title}</strong>
          <span class="text-label bsh-muted">${item.artist} · ${item.duration_s} s</span>
        </div>
        <span class="bsh-badge bsh-badge--indie">1/${maxChips} FICHA</span>
      `;

      const notice = document.createElement('span');
      notice.className = 'text-mono bsh-muted';
      notice.textContent = `Requiere 1/${maxChips} ficha diaria · Preview 30 s sin cachear`;

      const actions = document.createElement('div');
      actions.className = 'bsh-deezer-card__actions';

      if (item.preview_url) {
        const previewBtn = document.createElement('button');
        previewBtn.type = 'button';
        previewBtn.className = 'bsh-track-card__retry-btn';
        previewBtn.textContent = 'Preview 30 s';
        previewBtn.addEventListener('click', () => {
          triggerHaptic('tap');
          stopPreview();
          // Non-cached ephemeral 30 s preview URL provided by Deezer
          activePreviewAudio = new Audio(item.preview_url!);
          activePreviewAudio.crossOrigin = 'anonymous';
          void activePreviewAudio.play().catch(() => {});
        });
        actions.appendChild(previewBtn);
      }

      if (item.external_url) {
        const ext = document.createElement('a');
        ext.className = 'bsh-track-card__retry-btn';
        ext.href = item.external_url;
        ext.target = '_blank';
        ext.rel = 'noopener noreferrer';
        ext.textContent = 'Abrir en Deezer';
        actions.appendChild(ext);
      }

      const ingestBtn = document.createElement('button');
      ingestBtn.type = 'button';
      ingestBtn.className = 'bsh-btn-primary';
      ingestBtn.style.width = 'auto';
      ingestBtn.style.padding = '7px 14px';
      ingestBtn.style.fontSize = '12px';
      ingestBtn.textContent = 'Traer a BSH';
      ingestBtn.addEventListener('click', () => {
        triggerHaptic('select');
        playUiSfx('select');
        closeModal?.();
        closeModal = openModalConfirmChip({
          title: item.title,
          artist: item.artist,
          sourceLabel: 'Deezer',
          remainingChips: remaining,
          maxChips,
          onConfirm: () => options.onIngestDeezer(item),
        });
      });
      actions.appendChild(ingestBtn);

      card.append(row, notice, actions);
      results.appendChild(card);
    }
  }

  async function executeSearch(): Promise<void> {
    const q = input.value.trim();
    const minS = Number(minInput.value) || 60;
    const maxS = Number(maxInput.value) || 600;

    if (!q && mode !== 'vector') {
      if (mode === 'deezer') {
        renderDeezerList([]);
      } else {
        const localDefault = store.getState().homeSnapshot?.exclusives ?? [];
        renderTrackList(localDefault, 'Escribe para buscar bandas locales o pistas listas.');
      }
      return;
    }

    try {
      const res = await searchCatalog({ q, minS, maxS, mode });
      if (mode === 'local') {
        renderTrackList(res.local, 'Sin resultados locales en ese rango de duración.');
      } else if (mode === 'deezer') {
        renderDeezerList(res.deezer);
      } else {
        renderTrackList(res.vector, 'Sin coincidencias vectoriales para tu clúster.');
      }
    } catch {
      const empty = document.createElement('div');
      empty.className = 'bsh-empty-state text-mono';
      empty.textContent = 'Sin conexión con el buscador BSH.';
      results.replaceChildren(empty);
    }
  }

  function scheduleSearch(): void {
    if (debounceTimer !== null) {
      window.clearTimeout(debounceTimer);
    }
    debounceTimer = window.setTimeout(() => {
      void executeSearch();
    }, DEBOUNCE_MS);
  }

  input.addEventListener('input', scheduleSearch);
  minInput.addEventListener('change', scheduleSearch);
  maxInput.addEventListener('change', scheduleSearch);

  renderTabs();
  void executeSearch();

  return {
    element: wrapper,
    destroy(): void {
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
      }
      stopPreview();
      closeModal?.();
    },
  };
}
