/* ==========================================================================
   BSH (Banshee) — Deterministic Genome Cover (Lightweight SVG)
   Used when a track has no raster cover URL. Zero heavy 3D libraries.
   ========================================================================== */

import { unpackVisualGenome } from '../core/genome.ts';
import { getPalette } from '../core/palettes.ts';

export interface GenomeCoverOptions {
  readonly genome: number;
  readonly paletteId?: number;
  readonly size?: number;
  readonly className?: string;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function el<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number>,
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    node.setAttribute(k, String(v));
  }
  return node;
}

export function createGenomeCover(options: GenomeCoverOptions): HTMLDivElement {
  const g = unpackVisualGenome(options.genome);
  const palette = getPalette(options.paletteId ?? g.paletteId);
  const uid = `${g.raw.toString(16)}-${palette.id}`;

  const container = document.createElement('div');
  container.className = options.className ? `bsh-genome-cover ${options.className}` : 'bsh-genome-cover';
  if (options.size) {
    container.style.width = `${options.size}px`;
    container.style.height = `${options.size}px`;
  }

  const svg = el('svg', {
    viewBox: '0 0 120 120',
    preserveAspectRatio: 'xMidYMid slice',
    'aria-hidden': 'true',
  });

  const defs = el('defs', {});
  const leftClip = el('clipPath', { id: `bsh-cl-${uid}` });
  leftClip.appendChild(el('rect', { x: 0, y: 0, width: 60, height: 120 }));
  defs.appendChild(leftClip);

  const rightClip = el('clipPath', { id: `bsh-cr-${uid}` });
  rightClip.appendChild(el('rect', { x: 60, y: 0, width: 60, height: 120 }));
  defs.appendChild(rightClip);

  const g1 = el('radialGradient', { id: `bsh-g1-${uid}`, cx: '32%', cy: '45%', r: '72%' });
  g1.appendChild(el('stop', { offset: '0%', 'stop-color': palette.accent, 'stop-opacity': '0.95' }));
  g1.appendChild(el('stop', { offset: '70%', 'stop-color': palette.accent, 'stop-opacity': '0.28' }));
  g1.appendChild(el('stop', { offset: '100%', 'stop-color': palette.bg, 'stop-opacity': '0' }));
  defs.appendChild(g1);

  const g2 = el('radialGradient', { id: `bsh-g2-${uid}`, cx: '72%', cy: '52%', r: '68%' });
  g2.appendChild(el('stop', { offset: '0%', 'stop-color': palette.primary, 'stop-opacity': '0.9' }));
  g2.appendChild(el('stop', { offset: '62%', 'stop-color': palette.primary, 'stop-opacity': '0.2' }));
  g2.appendChild(el('stop', { offset: '100%', 'stop-color': palette.bg, 'stop-opacity': '0' }));
  defs.appendChild(g2);

  svg.appendChild(defs);

  // Base obsidian
  svg.appendChild(el('rect', { x: 0, y: 0, width: 120, height: 120, fill: palette.bg }));

  const sphereR = 32 + (g.shape % 4) * 5;
  const cxOffset = ((g.seed % 11) - 5) * 1.4;
  const cyOffset = ((g.symmetry % 7) - 3) * 2;

  // Left quadrant field
  const leftGroup = el('g', { 'clip-path': `url(#bsh-cl-${uid})` });
  leftGroup.appendChild(el('rect', { x: 0, y: 0, width: 120, height: 120, fill: `url(#bsh-g1-${uid})` }));
  leftGroup.appendChild(
    el('circle', {
      cx: 60 + cxOffset,
      cy: 60 + cyOffset,
      r: sphereR,
      fill: palette.accent,
      'fill-opacity': '0.58',
    }),
  );
  svg.appendChild(leftGroup);

  // Right quadrant field (inverted split-sphere aesthetic from Antonio mockups)
  const rightGroup = el('g', { 'clip-path': `url(#bsh-cr-${uid})` });
  rightGroup.appendChild(el('rect', { x: 0, y: 0, width: 120, height: 120, fill: `url(#bsh-g2-${uid})` }));
  rightGroup.appendChild(
    el('circle', {
      cx: 60 + cxOffset,
      cy: 60 + cyOffset,
      r: sphereR,
      fill: palette.bg,
      'fill-opacity': '0.78',
      stroke: palette.primary,
      'stroke-width': 1.2,
    }),
  );
  svg.appendChild(rightGroup);

  // Technical crosshair lines
  svg.appendChild(
    el('line', { x1: 60, y1: 0, x2: 60, y2: 120, stroke: 'rgba(255,255,255,0.42)', 'stroke-width': 0.8 }),
  );
  svg.appendChild(
    el('line', { x1: 0, y1: 60, x2: 120, y2: 60, stroke: 'rgba(255,255,255,0.28)', 'stroke-width': 0.8 }),
  );

  // Minimal corner star mark
  svg.appendChild(
    el('path', {
      d: 'M18 11 L19.4 16.6 L25 18 L19.4 19.4 L18 25 L16.6 19.4 L11 18 L16.6 16.6 Z',
      fill: 'none',
      stroke: 'rgba(255,255,255,0.68)',
      'stroke-width': 0.8,
    }),
  );

  container.appendChild(svg);
  return container;
}
