/* ==========================================================================
   BSH (Banshee) — Deterministic Geometric Avatar Glyph (Zero Bitmaps)
   Derived purely from identity hash (user_id / alias) + palette_id.
   ========================================================================== */

import { hashString32 } from '../core/genome.ts';
import { getPalette } from '../core/palettes.ts';

export interface AvatarGlyphOptions {
  readonly identity: string;
  readonly paletteId: number;
  readonly size?: number;
  readonly label?: string;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function createSvgElement<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number>,
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    el.setAttribute(key, String(value));
  }
  return el;
}

function buildPolygonPoints(sides: number, cx: number, cy: number, r: number, rotationRad: number): string {
  const points: string[] = [];
  for (let i = 0; i < sides; i++) {
    const angle = rotationRad + (i * Math.PI * 2) / sides;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    points.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return points.join(' ');
}

export function createAvatarGlyph(options: AvatarGlyphOptions): HTMLDivElement {
  const size = options.size ?? 44;
  const palette = getPalette(options.paletteId);
  const hash = hashString32(options.identity);

  const outerSides = 4 + (hash % 5); // 4..8 sides
  const innerSides = 3 + ((hash >>> 4) % 4); // 3..6 sides
  const rotation = (((hash >>> 8) % 360) * Math.PI) / 180;
  const ringCount = 1 + ((hash >>> 16) % 2);
  const asymmetricDot = (hash >>> 20) & 1;

  const wrapper = document.createElement('div');
  wrapper.className = 'bsh-avatar';
  wrapper.style.width = `${size}px`;
  wrapper.style.height = `${size}px`;
  wrapper.setAttribute('role', 'img');
  wrapper.setAttribute('aria-label', options.label ?? `Glifo de ${options.identity}`);

  const svg = createSvgElement('svg', {
    viewBox: '0 0 64 64',
    width: size,
    height: size,
    'aria-hidden': 'true',
  });

  // Obsidian background
  svg.appendChild(createSvgElement('rect', { x: 0, y: 0, width: 64, height: 64, fill: palette.bg }));

  // Subtle radial accent wash
  const gradId = `bsh-av-${hash.toString(16)}-${palette.id}`;
  const defs = createSvgElement('defs', {});
  const radial = createSvgElement('radialGradient', { id: gradId, cx: '35%', cy: '30%', r: '75%' });
  radial.appendChild(
    createSvgElement('stop', { offset: '0%', 'stop-color': palette.accent, 'stop-opacity': '0.32' }),
  );
  radial.appendChild(
    createSvgElement('stop', { offset: '100%', 'stop-color': palette.bg, 'stop-opacity': '0' }),
  );
  defs.appendChild(radial);
  svg.appendChild(defs);
  svg.appendChild(createSvgElement('rect', { x: 0, y: 0, width: 64, height: 64, fill: `url(#${gradId})` }));

  // Technical crosshair
  svg.appendChild(
    createSvgElement('line', {
      x1: 32,
      y1: 6,
      x2: 32,
      y2: 58,
      stroke: 'rgba(255,255,255,0.12)',
      'stroke-width': 1,
    }),
  );
  svg.appendChild(
    createSvgElement('line', {
      x1: 6,
      y1: 32,
      x2: 58,
      y2: 32,
      stroke: 'rgba(255,255,255,0.12)',
      'stroke-width': 1,
    }),
  );

  // Outer geometric ring(s)
  for (let i = 0; i < ringCount; i++) {
    svg.appendChild(
      createSvgElement('circle', {
        cx: 32,
        cy: 32,
        r: 22 - i * 5,
        fill: 'none',
        stroke: i === 0 ? palette.accent : palette.primary,
        'stroke-opacity': i === 0 ? '0.6' : '0.45',
        'stroke-width': 1,
      }),
    );
  }

  // Outer polygon
  svg.appendChild(
    createSvgElement('polygon', {
      points: buildPolygonPoints(outerSides, 32, 32, 18, rotation),
      fill: palette.accent,
      'fill-opacity': '0.22',
      stroke: palette.accent,
      'stroke-width': 1.2,
    }),
  );

  // Inner polygon
  svg.appendChild(
    createSvgElement('polygon', {
      points: buildPolygonPoints(innerSides, 32, 32, 10, -rotation),
      fill: palette.primary,
      'fill-opacity': '0.88',
    }),
  );

  // Core node
  svg.appendChild(
    createSvgElement('circle', {
      cx: 32,
      cy: 32,
      r: 3,
      fill: palette.bg,
    }),
  );

  if (asymmetricDot) {
    const dotAngle = rotation + Math.PI * 0.25;
    svg.appendChild(
      createSvgElement('circle', {
        cx: (32 + Math.cos(dotAngle) * 21).toFixed(1),
        cy: (32 + Math.sin(dotAngle) * 21).toFixed(1),
        r: 2.2,
        fill: palette.primary,
      }),
    );
  }

  wrapper.appendChild(svg);
  return wrapper;
}
