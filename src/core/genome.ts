/* ==========================================================================
   BSH (Banshee) — Visual Genome uint32 Unpacker
   Bit layout (32 bits unsigned):
     bits  0..3  (4 bits): shape      (0..15)
     bits  4..7  (4 bits): symmetry   (0..15)
     bits  8..11 (4 bits): texture    (0..15)
     bits 12..15 (4 bits): motion     (0..15)
     bits 16..21 (6 bits): paletteId  (0..63)
     bits 22..31 (10 bits): seed      (0..1023)
   ========================================================================== */

export interface VisualGenome {
  readonly raw: number;
  readonly shape: number;
  readonly symmetry: number;
  readonly texture: number;
  readonly motion: number;
  readonly paletteId: number;
  readonly seed: number;
}

export function unpackVisualGenome(rawUint32: number): VisualGenome {
  const raw = rawUint32 >>> 0;
  return {
    raw,
    shape: raw & 0x0f,
    symmetry: (raw >>> 4) & 0x0f,
    texture: (raw >>> 8) & 0x0f,
    motion: (raw >>> 12) & 0x0f,
    paletteId: (raw >>> 16) & 0x3f,
    seed: (raw >>> 22) & 0x3ff,
  };
}

export function packVisualGenome(fields: Omit<VisualGenome, 'raw'>): number {
  const shape = fields.shape & 0x0f;
  const symmetry = fields.symmetry & 0x0f;
  const texture = fields.texture & 0x0f;
  const motion = fields.motion & 0x0f;
  const paletteId = fields.paletteId & 0x3f;
  const seed = fields.seed & 0x3ff;
  return (
    (shape |
      (symmetry << 4) |
      (texture << 8) |
      (motion << 12) |
      (paletteId << 16) |
      (seed << 22)) >>>
    0
  );
}

/** FNV-1a 32-bit hash for deterministic visual identity derivation. */
export function hashString32(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function deriveGenomeFromId(id: string, paletteOverride?: number): VisualGenome {
  const raw = hashString32(id);
  const unpacked = unpackVisualGenome(raw);
  if (paletteOverride === undefined) {
    return unpacked;
  }
  const patchedRaw = packVisualGenome({
    shape: unpacked.shape,
    symmetry: unpacked.symmetry,
    texture: unpacked.texture,
    motion: unpacked.motion,
    paletteId: paletteOverride,
    seed: unpacked.seed,
  });
  return unpackVisualGenome(patchedRaw);
}
