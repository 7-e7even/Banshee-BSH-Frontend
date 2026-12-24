/* ==========================================================================
   BSH (Banshee) — Fallback 2D Reactive Sphere Renderer
   Asymmetric spring (attack 0.45, release 0.08), 30 fps cap, 64x64 grain,
   pauses on visibilitychange, respects prefers-reduced-motion.
   ========================================================================== */

import { unpackVisualGenome } from '../core/genome.ts';
import { readMotionNormalized, type MotionEnvelope } from '../core/motion_decoder.ts';
import { getPalette } from '../core/palettes.ts';

export interface SphereRendererOptions {
  readonly canvas: HTMLCanvasElement;
  readonly genomeRaw: number;
  readonly paletteId?: number;
  readonly envelope: MotionEnvelope;
  readonly getPositionMs: () => number;
  readonly isPlaying: () => boolean;
}

export interface SphereRendererHandle {
  updateTrack(next: {
    readonly genomeRaw: number;
    readonly paletteId?: number;
    readonly envelope: MotionEnvelope;
  }): void;
  destroy(): void;
}

const ATTACK_ALPHA = 0.45;
const RELEASE_ALPHA = 0.08;
const FRAME_INTERVAL_MS = 1000 / 30; // Strict 30 fps cap

function createGrainPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  const tile = document.createElement('canvas');
  tile.width = 64;
  tile.height = 64;
  const gctx = tile.getContext('2d');
  if (!gctx) {
    return null;
  }
  const img = gctx.createImageData(64, 64);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const v = Math.floor(Math.random() * 255);
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
    d[i + 3] = 16; // ~6% subtle tactile grain
  }
  gctx.putImageData(img, 0, 0);
  return ctx.createPattern(tile, 'repeat');
}

export function createFallback2DSphere(options: SphereRendererOptions): SphereRendererHandle {
  const rawCtx = options.canvas.getContext('2d');
  if (!rawCtx) {
    return {
      updateTrack() {},
      destroy() {},
    };
  }
  const ctx: CanvasRenderingContext2D = rawCtx;
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const grainPattern = createGrainPattern(ctx);

  let genome = unpackVisualGenome(options.genomeRaw);
  let palette = getPalette(options.paletteId ?? genome.paletteId);
  let envelope = options.envelope;

  let smoothedEnergy = 0.12;
  let phase = genome.seed * 0.015;
  let lastFrameMs = 0;
  let rafId: number | null = null;
  let paused = document.hidden;
  let destroyed = false;

  function resize(): void {
    const rect = options.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(180, Math.round(rect.width * dpr));
    const h = Math.max(180, Math.round(rect.height * dpr));
    if (options.canvas.width !== w || options.canvas.height !== h) {
      options.canvas.width = w;
      options.canvas.height = h;
    }
  }

  function renderFrame(now: number): void {
    if (destroyed || paused) {
      return;
    }
    if (now - lastFrameMs < FRAME_INTERVAL_MS) {
      rafId = window.requestAnimationFrame(renderFrame);
      return;
    }
    lastFrameMs = now;
    resize();

    const playing = options.isPlaying();
    const rawTarget = playing
      ? readMotionNormalized(envelope, options.getPositionMs())
      : 0.14 + 0.06 * Math.sin(phase * 0.8);

    // Asymmetric spring smoothing: fast attack (0.45), slow release (0.08)
    const alpha = rawTarget > smoothedEnergy ? ATTACK_ALPHA : RELEASE_ALPHA;
    smoothedEnergy += (rawTarget - smoothedEnergy) * alpha;

    const w = options.canvas.width;
    const h = options.canvas.height;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const baseR = Math.min(w, h) * 0.28;
    const activeR = baseR * (0.94 + smoothedEnergy * 0.24);

    ctx.clearRect(0, 0, w, h);

    // Outer ambient bloom
    const bloom = ctx.createRadialGradient(cx, cy, activeR * 0.2, cx, cy, baseR * 1.9);
    bloom.addColorStop(0, `rgba(${palette.primaryRgb.r}, ${palette.primaryRgb.g}, ${palette.primaryRgb.b}, ${0.18 + smoothedEnergy * 0.22})`);
    bloom.addColorStop(0.55, `rgba(${palette.accentRgb.r}, ${palette.accentRgb.g}, ${palette.accentRgb.b}, ${0.12 + smoothedEnergy * 0.14})`);
    bloom.addColorStop(1, 'rgba(7, 8, 10, 0)');
    ctx.fillStyle = bloom;
    ctx.fillRect(0, 0, w, h);

    // Subtle technical crosshair & reference ring
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, baseR * 1.42, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx, cy - baseR * 1.62);
    ctx.lineTo(cx, cy + baseR * 1.62);
    ctx.moveTo(cx - baseR * 1.62, cy);
    ctx.lineTo(cx + baseR * 1.62, cy);
    ctx.stroke();

    // Organic harmonic ribbon rings driven by genome & .bshm energy
    const ringCount = 10;
    const sym = 2 + (genome.symmetry % 5);
    const shapeHarm = 3 + (genome.shape % 4);
    for (let i = 0; i < ringCount; i++) {
      const p = i / ringCount;
      ctx.strokeStyle = i % 2 === 0 ? palette.primary : palette.accent;
      ctx.globalAlpha = (0.14 + p * 0.48) * (0.65 + smoothedEnergy * 0.55);
      ctx.lineWidth = 1.15 + smoothedEnergy * 0.8;
      ctx.beginPath();
      const segs = 72;
      for (let s = 0; s <= segs; s++) {
        const ang = (s / segs) * Math.PI * 2;
        const deform =
          Math.sin(ang * sym + phase * 1.2 + p * 2.4) * (0.08 + smoothedEnergy * 0.19) +
          Math.cos(ang * shapeHarm - phase * 0.85 + p * 1.6) * (0.04 + smoothedEnergy * 0.11);
        const r = activeR * (0.72 + p * 0.52) * (1 + deform);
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

    // Split-sphere core (Antonio Leal signature motif)
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, activeR * 0.68, 0, Math.PI * 2);
    ctx.clip();

    const leftGrad = ctx.createRadialGradient(
      cx - activeR * 0.25,
      cy - activeR * 0.2,
      activeR * 0.05,
      cx,
      cy,
      activeR * 0.78,
    );
    leftGrad.addColorStop(0, palette.accent);
    leftGrad.addColorStop(0.75, `rgba(${palette.accentRgb.r}, ${palette.accentRgb.g}, ${palette.accentRgb.b}, 0.26)`);
    leftGrad.addColorStop(1, palette.bg);
    ctx.fillStyle = leftGrad;
    ctx.fillRect(cx - activeR, cy - activeR, activeR, activeR * 2);

    const rightGrad = ctx.createRadialGradient(
      cx + activeR * 0.22,
      cy + activeR * 0.12,
      activeR * 0.05,
      cx,
      cy,
      activeR * 0.78,
    );
    rightGrad.addColorStop(0, palette.primary);
    rightGrad.addColorStop(0.6, `rgba(${palette.primaryRgb.r}, ${palette.primaryRgb.g}, ${palette.primaryRgb.b}, 0.2)`);
    rightGrad.addColorStop(1, palette.bg);
    ctx.fillStyle = rightGrad;
    ctx.fillRect(cx, cy - activeR, activeR, activeR * 2);

    ctx.restore();

    // Inner razor divider
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, cy - activeR * 0.72);
    ctx.lineTo(cx, cy + activeR * 0.72);
    ctx.stroke();

    // Subtle 64x64 film grain overlay
    if (grainPattern) {
      ctx.fillStyle = grainPattern;
      ctx.fillRect(0, 0, w, h);
    }

    phase += playing ? 0.032 + smoothedEnergy * 0.045 : 0.014;
    if (!prefersReduced) {
      rafId = window.requestAnimationFrame(renderFrame);
    }
  }

  function onVisibilityChange(): void {
    paused = document.hidden;
    if (!paused && !destroyed && !prefersReduced && rafId === null) {
      rafId = window.requestAnimationFrame(renderFrame);
    } else if (paused && rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  document.addEventListener('visibilitychange', onVisibilityChange);
  renderFrame(performance.now());

  return {
    updateTrack(next): void {
      genome = unpackVisualGenome(next.genomeRaw);
      palette = getPalette(next.paletteId ?? genome.paletteId);
      envelope = next.envelope;
      smoothedEnergy = 0.22;
      if (prefersReduced && !paused) {
        renderFrame(performance.now());
      }
    },
    destroy(): void {
      destroyed = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    },
  };
}
