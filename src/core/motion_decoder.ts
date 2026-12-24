/* ==========================================================================
   BSH (Banshee) — .bshm Binary Motion Decoder (4-bit Nibbles)
   Header (12 bytes):
     0..3  : ASCII magic "BSHM"
     4..5  : uint16 LE version
     6..7  : uint16 LE sample rate (fps)
     8..11 : uint32 LE sample count
     12..  : packed 4-bit nibbles (2 samples per byte, high nibble first)
   ========================================================================== */

import { unpackVisualGenome } from './genome.ts';

export const BSHM_HEADER_SIZE = 12;
export const BSHM_MAGIC = 'BSHM';

export interface MotionEnvelope {
  readonly version: number;
  readonly fps: number;
  readonly sampleCount: number;
  readonly samples: Uint8Array; // raw nibbles 0..15
}

export function parseBshm(buffer: ArrayBuffer): MotionEnvelope {
  if (buffer.byteLength < BSHM_HEADER_SIZE) {
    throw new Error(`Invalid .bshm buffer: expected at least ${BSHM_HEADER_SIZE} bytes`);
  }
  const bytes = new Uint8Array(buffer);
  const magic = String.fromCharCode(bytes[0]!, bytes[1]!, bytes[2]!, bytes[3]!);
  if (magic !== BSHM_MAGIC) {
    throw new Error(`Invalid .bshm magic: expected "${BSHM_MAGIC}", got "${magic}"`);
  }

  const view = new DataView(buffer);
  const version = view.getUint16(4, true);
  const fps = Math.max(1, view.getUint16(6, true));
  const declaredCount = view.getUint32(8, true);

  const maxAvailable = (buffer.byteLength - BSHM_HEADER_SIZE) * 2;
  const sampleCount = Math.min(declaredCount, maxAvailable);
  const samples = new Uint8Array(sampleCount);

  for (let i = 0; i < sampleCount; i++) {
    const byteIndex = BSHM_HEADER_SIZE + (i >>> 1);
    const packed = bytes[byteIndex]!;
    samples[i] = (i & 1) === 0 ? (packed >>> 4) & 0x0f : packed & 0x0f;
  }

  return { version, fps, sampleCount, samples };
}

/** Reads a normalized energy value [0..1] at a playback position in milliseconds. */
export function readMotionNormalized(envelope: MotionEnvelope, positionMs: number): number {
  if (envelope.sampleCount === 0) {
    return 0;
  }
  const index = Math.floor((Math.max(0, positionMs) / 1000) * envelope.fps);
  const clamped = Math.min(envelope.sampleCount - 1, Math.max(0, index));
  return envelope.samples[clamped]! / 15;
}

/**
 * Generates a deterministic synthetic .bshm envelope from visual_genome & bpm
 * when a track's remote binary envelope has not been fetched yet.
 */
export function synthesizeMotionEnvelope(
  genomeRaw: number,
  durationS = 180,
  bpm = 122,
  fps = 20,
): MotionEnvelope {
  const g = unpackVisualGenome(genomeRaw);
  const totalSamples = Math.max(fps * 10, Math.min(fps * 600, Math.round(durationS * fps)));
  const samples = new Uint8Array(totalSamples);
  const beatsPerSec = Math.max(60, Math.min(200, bpm)) / 60;
  const seedPhase = (g.seed / 1024) * Math.PI * 2;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / fps;
    const beatPhase = (t * beatsPerSec) % 1;
    // Punchy kick envelope with sharp attack and smooth decay
    const kick = Math.pow(Math.max(0, 1 - beatPhase * 1.45), 2.2);
    const barMod = 0.55 + 0.45 * Math.sin(t * 0.42 + seedPhase);
    const shimmer = 0.18 * Math.abs(Math.sin(t * beatsPerSec * Math.PI * (1 + (g.motion % 3)) + seedPhase));
    const energy = Math.min(1, Math.max(0, (kick * 0.78 + shimmer) * barMod));
    samples[i] = Math.round(energy * 15);
  }

  return {
    version: 1,
    fps,
    sampleCount: totalSamples,
    samples,
  };
}
