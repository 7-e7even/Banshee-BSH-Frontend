/* ==========================================================================
   BSH (Banshee) — Pantalla 3: HomeView
   Matches Antonio Leal mockups: HeaderQuota, organic wave hero, Exclusivos BSH
   carousel, live-animated Tu Clúster Acústico card, trending list, BY LAZZARUS.
   ========================================================================== */

import { fetchHomeSnapshot } from '../api/home.ts';
import { createHeaderQuota } from '../components/HeaderQuota.ts';
import { createLazZarusFooter } from '../components/LazZarusFooter.ts';
import { createTrackCard } from '../components/TrackCard.ts';
import { unpackVisualGenome } from '../core/genome.ts';
import { triggerHaptic } from '../core/haptics.ts';
import { getPalette } from '../core/palettes.ts';
import { playUiSfx } from '../core/ui_sfx.ts';
import { store, type HomeSnapshot, type TrackSummary } from '../state/store.ts';

export interface HomeViewOptions {
  readonly onOpenSearch: () => void;
  readonly onOpenQueue: () => void;
  readonly onPlayTrack: (track: TrackSummary) => void;
  readonly onSelectTrack: (track: TrackSummary) => void;
  readonly onOpenCluster: () => void;
}

export interface HomeViewHandle {
  readonly element: HTMLElement;
  destroy(): void;
}

const SEARCH_ICON_SVG = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.2 4.2"/></svg>`;
const FILTER_ICON_SVG = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h10M18 7h2M4 17h4M12 17h8M4 12h16"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>`;

function startOrganicWaveCanvas(
  canvas: HTMLCanvasElement,
  genomeRaw: number,
  primaryHex: string,
  accentHex: string,
  mode: 'hero' | 'cluster',
): () => void {
  const rawCtx = canvas.getContext('2d');
  if (!rawCtx) {
    return () => {};
  }
  const ctx: CanvasRenderingContext2D = rawCtx;
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const g = unpackVisualGenome(genomeRaw);
  const ribbons = mode === 'hero' ? 14 : 18;
  let rafId: number | null = null;
  let paused = document.hidden;
  let lastFrame = 0;
  let t = g.seed * 0.01;

  function resize(): void {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(120, Math.round(rect.width * dpr));
    const h = Math.max(80, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  function drawFrame(now: number): void {
    if (paused) {
      return;
    }
    if (now - lastFrame < 33) {
      rafId = window.requestAnimationFrame(drawFrame);
      return;
    }
    lastFrame = now;
    resize();

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    if (mode === 'cluster') {
      const cx = w * 0.5;
      const cy = h * 0.5;
      const radius = Math.min(w, h) * 0.42;

      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(cx, 6);
      ctx.lineTo(cx, h - 6);
      ctx.moveTo(6, cy);
      ctx.lineTo(w - 6, cy);
      ctx.stroke();

      for (let i = 0; i < ribbons; i++) {
        const p = i / ribbons;
        const mixColor = i % 2 === 0 ? primaryHex : accentHex;
        ctx.strokeStyle = mixColor;
        ctx.globalAlpha = 0.18 + p * 0.55;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        const steps = 64;
        for (let s = 0; s <= steps; s++) {
          const ang = (s / steps) * Math.PI * 2;
          const wave =
            Math.sin(ang * (2 + (g.symmetry % 4)) + t * 0.9 + p * 2.8) * 0.22 +
            Math.cos(ang * (3 + (g.shape % 3)) - t * 0.6 + p * 1.9) * 0.14;
          const r = radius * (0.45 + p * 0.46) * (1 + wave);
          const x = cx + Math.cos(ang) * r;
          const y = cy + Math.sin(ang) * r;
          if (s === 0) {
            ctx.moveTo(x, y);
          } else {
            ctx.lineTo(x, y);
          }
        }
        ctx.closePath();
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    } else {
      for (let i = 0; i < ribbons; i++) {
        const p = i / ribbons;
        ctx.strokeStyle = p < 0.5 ? accentHex : primaryHex;
        ctx.globalAlpha = 0.08 + p * 0.22;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        const steps = 48;
        for (let s = 0; s <= steps; s++) {
          const u = s / steps;
          const x = w * (0.28 + u * 0.78);
          const env = Math.sin(u * Math.PI);
          const y =
            h * (0.62 - p * 0.34) +
            Math.sin(u * 6.5 + t * 0.75 + p * 2.6) * h * 0.2 * env +
            Math.cos(u * 3.2 - t * 0.45 + p * 1.4) * h * 0.08;
          if (s === 0) {
            ctx.moveTo(x, y);
          } else {
            ctx.lineTo(x, y);
          }
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    t += 0.025 + (g.motion % 5) * 0.004;
    if (!prefersReduced) {
      rafId = window.requestAnimationFrame(drawFrame);
    }
  }

  function onVisibility(): void {
    paused = document.hidden;
    if (!paused && !prefersReduced && rafId === null) {
      rafId = window.requestAnimationFrame(drawFrame);
    } else if (paused && rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  document.addEventListener('visibilitychange', onVisibility);
  drawFrame(performance.now());

  return () => {
    document.removeEventListener('visibilitychange', onVisibility);
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
    }
  };
}

export function createHomeView(options: HomeViewOptions): HomeViewHandle {
  const wrapper = document.createElement('div');
  wrapper.className = 'bsh-view-root';

  const cleanups: Array<() => void> = [];

  const initial = store.getState().homeSnapshot;
  const header = createHeaderQuota({
    remainingChips: initial?.quota.remaining_chips ?? 2,
    maxChips: initial?.quota.max_chips ?? 3,
    resetsAt: initial?.quota.resets_at ?? Date.now() + 8 * 3600 * 1000,
  });
  cleanups.push(() => header.destroy());

  const main = document.createElement('main');
  main.className = 'bsh-page-shell';

  wrapper.append(header.element, main);

  let stopHeroCanvas: (() => void) | null = null;
  let stopClusterCanvas: (() => void) | null = null;

  function clearCanvases(): void {
    stopHeroCanvas?.();
    stopHeroCanvas = null;
    stopClusterCanvas?.();
    stopClusterCanvas = null;
  }

  function render(snapshot: HomeSnapshot): void {
    clearCanvases();
    header.update({
      remainingChips: snapshot.quota.remaining_chips,
      maxChips: snapshot.quota.max_chips,
      resetsAt: snapshot.quota.resets_at,
    });

    const p0 = getPalette(snapshot.cluster.accent_palette_ids[0] ?? 1);
    const p1 = getPalette(snapshot.cluster.accent_palette_ids[1] ?? 4);

    // Hero with organic animated ribbon canvas
    const hero = document.createElement('section');
    hero.className = 'bsh-home-hero';

    const heroCanvas = document.createElement('canvas');
    heroCanvas.className = 'bsh-home-hero__canvas';
    heroCanvas.setAttribute('aria-hidden', 'true');

    const heroContent = document.createElement('div');
    heroContent.className = 'bsh-home-hero__content';
    heroContent.innerHTML = `
      <h1 class="text-display">Descubre tu <span class="bsh-text-accent">frecuencia.</span></h1>
      <p class="text-mono bsh-home-tagline">EXPLORA · CONECTA · DESCARGA</p>
    `;
    hero.append(heroCanvas, heroContent);

    // Search trigger bar
    const searchBar = document.createElement('button');
    searchBar.type = 'button';
    searchBar.className = 'bsh-search-trigger';
    searchBar.innerHTML = `
      <span class="bsh-search-trigger__left">${SEARCH_ICON_SVG}<span>Buscar canciones, artistas o bandas...</span></span>
      <span class="bsh-search-trigger__right">${FILTER_ICON_SVG}</span>
    `;
    searchBar.addEventListener('click', () => {
      triggerHaptic('tap');
      playUiSfx('select');
      options.onOpenSearch();
    });

    // Exclusivos BSH / Bandas Locales Carousel
    const exclHead = document.createElement('div');
    exclHead.className = 'bsh-section-head';
    exclHead.innerHTML = `<span class="bsh-section-label text-mono">Exclusivos BSH / Bandas Locales</span>`;
    const seeQueueBtn = document.createElement('button');
    seeQueueBtn.type = 'button';
    seeQueueBtn.className = 'bsh-section-action text-mono';
    seeQueueBtn.textContent = 'COLA →';
    seeQueueBtn.addEventListener('click', () => {
      triggerHaptic('tap');
      playUiSfx('navigate');
      options.onOpenQueue();
    });
    exclHead.appendChild(seeQueueBtn);

    const carousel = document.createElement('div');
    carousel.className = 'bsh-horizontal-carousel';
    for (const track of snapshot.exclusives) {
      const card = createTrackCard(
        {
          id: track.id,
          title: track.title,
          artist: track.artist,
          status: 'ready',
          isIndie: track.is_indie ?? true,
          featured: true,
          coverUrl: track.cover_url ?? track.cover_96_url,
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
      );
      card.classList.add('bsh-carousel-card');
      carousel.appendChild(card);
    }

    // Tu Clúster Acústico Card
    const clusterHead = document.createElement('div');
    clusterHead.className = 'bsh-section-head';
    clusterHead.innerHTML = `<span class="bsh-section-label text-mono">Tu Clúster Acústico</span>`;

    const clusterCard = document.createElement('button');
    clusterCard.type = 'button';
    clusterCard.className = 'bsh-cluster-card bsh-crosshair';

    const clusterCanvas = document.createElement('canvas');
    clusterCanvas.className = 'bsh-cluster-card__canvas';
    clusterCanvas.setAttribute('aria-hidden', 'true');

    const clusterInfo = document.createElement('div');
    clusterInfo.className = 'bsh-cluster-card__info';

    const swatchRow = document.createElement('div');
    swatchRow.className = 'bsh-cluster-swatches';
    for (const pid of snapshot.cluster.accent_palette_ids) {
      const p = getPalette(pid);
      const dot = document.createElement('span');
      dot.className = 'bsh-cluster-swatch';
      dot.style.backgroundColor = p.primary;
      swatchRow.appendChild(dot);
    }

    clusterInfo.innerHTML = `
      <strong class="text-h3">${snapshot.cluster.node_label}</strong>
      <span class="text-label bsh-muted">${snapshot.cluster.archetype}</span>
    `;
    clusterInfo.appendChild(swatchRow);
    if (snapshot.cluster.description) {
      const desc = document.createElement('p');
      desc.className = 'text-mono bsh-muted';
      desc.style.fontSize = '11px';
      desc.textContent = snapshot.cluster.description;
      clusterInfo.appendChild(desc);
    }

    const chevron = document.createElement('span');
    chevron.className = 'bsh-cluster-card__chevron';
    chevron.textContent = '›';

    clusterCard.append(clusterCanvas, clusterInfo, chevron);
    clusterCard.addEventListener('click', () => {
      triggerHaptic('select');
      playUiSfx('navigate');
      options.onOpenCluster();
    });

    // Qué se escucha en tu nodo
    const trendHead = document.createElement('div');
    trendHead.className = 'bsh-section-head';
    trendHead.innerHTML = `<span class="bsh-section-label text-mono">Qué se escucha en tu nodo</span>`;

    const trendList = document.createElement('div');
    trendList.className = 'bsh-preview-stack';
    for (const track of snapshot.trending) {
      trendList.appendChild(
        createTrackCard(
          {
            id: track.id,
            title: track.title,
            artist: track.artist,
            status: 'ready',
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

    main.replaceChildren(
      hero,
      searchBar,
      exclHead,
      carousel,
      clusterHead,
      clusterCard,
      trendHead,
      trendList,
      createLazZarusFooter(),
    );

    stopHeroCanvas = startOrganicWaveCanvas(
      heroCanvas,
      snapshot.cluster.cluster_genome,
      p0.primary,
      p1.accent,
      'hero',
    );
    stopClusterCanvas = startOrganicWaveCanvas(
      clusterCanvas,
      snapshot.cluster.cluster_genome,
      p0.primary,
      p1.accent,
      'cluster',
    );
  }

  if (initial) {
    render(initial);
  }
  void fetchHomeSnapshot().then((snapshot) => {
    render(snapshot);
  });

  return {
    element: wrapper,
    destroy(): void {
      clearCanvases();
      for (const fn of cleanups) {
        fn();
      }
    },
  };
}
