/* ==========================================================================
   BSH (Banshee) — 64-Palette LUT Loader (768 bytes)
   Format: 64 palettes × 4 roles (bg, surface, primary, accent) × 3 bytes RGB
   ========================================================================== */

export const PALETTE_COUNT = 64;
export const ROLES_PER_PALETTE = 4;
export const BYTES_PER_ROLE = 3;
export const PALETTE_BIN_SIZE = PALETTE_COUNT * ROLES_PER_PALETTE * BYTES_PER_ROLE; // 768 bytes

export interface RgbColor {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

export interface BshPalette {
  readonly id: number;
  readonly name: string;
  readonly bg: string;
  readonly surface: string;
  readonly primary: string;
  readonly accent: string;
  readonly bgRgb: RgbColor;
  readonly surfaceRgb: RgbColor;
  readonly primaryRgb: RgbColor;
  readonly accentRgb: RgbColor;
}

const REFERENCE_THEMES: ReadonlyArray<{
  readonly name: string;
  readonly bg: string;
  readonly surface: string;
  readonly primary: string;
  readonly accent: string;
}> = [
  {
    name: 'Monocromo Lazarus',
    bg: '#07080A',
    surface: '#1F242C',
    primary: '#818894',
    accent: '#EEEEEE',
  },
  {
    name: 'Helio Neón',
    bg: '#07080A',
    surface: '#14171D',
    primary: '#B5F34D',
    accent: '#7928E8',
  },
  {
    name: 'Cobalto',
    bg: '#07080A',
    surface: '#121826',
    primary: '#426BFF',
    accent: '#56C8DF',
  },
  {
    name: 'Sepia',
    bg: '#07080A',
    surface: '#1A1410',
    primary: '#C58B65',
    accent: '#82624E',
  },
  {
    name: 'Obsidiana Coral',
    bg: '#07080A',
    surface: '#171316',
    primary: '#FF7950',
    accent: '#9985DC',
  },
];

function clampPaletteId(id: number): number {
  const n = Math.trunc(Number.isFinite(id) ? id : 0);
  return ((n % PALETTE_COUNT) + PALETTE_COUNT) % PALETTE_COUNT;
}

function byteToHex(value: number): string {
  return Math.max(0, Math.min(255, Math.round(value)))
    .toString(16)
    .padStart(2, '0');
}

function rgbToHex(rgb: RgbColor): string {
  return `#${byteToHex(rgb.r)}${byteToHex(rgb.g)}${byteToHex(rgb.b)}`.toUpperCase();
}

function hexToRgb(hex: string): RgbColor {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function hslToRgb(h: number, s: number, l: number): RgbColor {
  const hue = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = l - c / 2;
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (hue < 60) {
    r1 = c;
    g1 = x;
  } else if (hue < 120) {
    r1 = x;
    g1 = c;
  } else if (hue < 180) {
    g1 = c;
    b1 = x;
  } else if (hue < 240) {
    g1 = x;
    b1 = c;
  } else if (hue < 300) {
    r1 = x;
    b1 = c;
  } else {
    r1 = c;
    b1 = x;
  }
  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255),
  };
}

function buildPalette(
  id: number,
  name: string,
  bgRgb: RgbColor,
  surfaceRgb: RgbColor,
  primaryRgb: RgbColor,
  accentRgb: RgbColor,
): BshPalette {
  return {
    id,
    name,
    bg: rgbToHex(bgRgb),
    surface: rgbToHex(surfaceRgb),
    primary: rgbToHex(primaryRgb),
    accent: rgbToHex(accentRgb),
    bgRgb,
    surfaceRgb,
    primaryRgb,
    accentRgb,
  };
}

function buildFallbackLut(): BshPalette[] {
  const list: BshPalette[] = [];
  for (let i = 0; i < PALETTE_COUNT; i++) {
    const ref = REFERENCE_THEMES[i];
    if (ref) {
      list.push(
        buildPalette(
          i,
          ref.name,
          hexToRgb(ref.bg),
          hexToRgb(ref.surface),
          hexToRgb(ref.primary),
          hexToRgb(ref.accent),
        ),
      );
      continue;
    }
    const baseHue = (i * 137.508) % 360;
    const accentHue = (baseHue + 65 + (i % 5) * 22) % 360;
    const bgRgb = { r: 7, g: 8, b: 10 };
    const surfaceRgb = hslToRgb(baseHue, 0.16, 0.11);
    const primaryRgb = hslToRgb(baseHue, 0.72, 0.62);
    const accentRgb = hslToRgb(accentHue, 0.68, 0.56);
    list.push(
      buildPalette(i, `Nodo ${String(i).padStart(2, '0')}`, bgRgb, surfaceRgb, primaryRgb, accentRgb),
    );
  }
  return list;
}

let paletteLut: BshPalette[] = buildFallbackLut();
let currentPaletteId = 1; // Helio Neón default

export function parsePalettesBin(buffer: ArrayBuffer): BshPalette[] {
  if (buffer.byteLength !== PALETTE_BIN_SIZE) {
    throw new Error(
      `Invalid palettes.bin size: expected ${PALETTE_BIN_SIZE} bytes, got ${buffer.byteLength}`,
    );
  }
  const bytes = new Uint8Array(buffer);
  const parsed: BshPalette[] = [];
  for (let i = 0; i < PALETTE_COUNT; i++) {
    const base = i * ROLES_PER_PALETTE * BYTES_PER_ROLE;
    const bgRgb: RgbColor = { r: bytes[base]!, g: bytes[base + 1]!, b: bytes[base + 2]! };
    const surfaceRgb: RgbColor = { r: bytes[base + 3]!, g: bytes[base + 4]!, b: bytes[base + 5]! };
    const primaryRgb: RgbColor = { r: bytes[base + 6]!, g: bytes[base + 7]!, b: bytes[base + 8]! };
    const accentRgb: RgbColor = { r: bytes[base + 9]!, g: bytes[base + 10]!, b: bytes[base + 11]! };
    const name = REFERENCE_THEMES[i]?.name ?? `Nodo ${String(i).padStart(2, '0')}`;
    parsed.push(buildPalette(i, name, bgRgb, surfaceRgb, primaryRgb, accentRgb));
  }
  return parsed;
}

export async function loadPalettes(apiBaseUrl: string): Promise<BshPalette[]> {
  try {
    const response = await fetch(`${apiBaseUrl}/api/palettes.bin`, {
      headers: { Accept: 'application/octet-stream' },
    });
    if (!response.ok) {
      return paletteLut;
    }
    const buffer = await response.arrayBuffer();
    if (buffer.byteLength === PALETTE_BIN_SIZE) {
      paletteLut = parsePalettesBin(buffer);
      applyPalette(currentPaletteId);
    }
  } catch {
    // Graceful offline fallback using built-in 64-palette LUT
  }
  return paletteLut;
}

export function getPalette(paletteId: number): BshPalette {
  return paletteLut[clampPaletteId(paletteId)]!;
}

export function getAllPalettes(): readonly BshPalette[] {
  return paletteLut;
}

export function getCurrentPaletteId(): number {
  return currentPaletteId;
}

function relativeLuminance(rgb: RgbColor): number {
  return (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255;
}

export function applyPalette(paletteId: number): BshPalette {
  const palette = getPalette(paletteId);
  currentPaletteId = palette.id;

  const root = document.documentElement;
  root.style.setProperty('--bsh-bg', palette.bg);
  root.style.setProperty('--bsh-surface', palette.surface);
  root.style.setProperty('--bsh-primary', palette.primary);
  root.style.setProperty('--bsh-accent', palette.accent);

  root.style.setProperty('--bsh-bg-rgb', `${palette.bgRgb.r}, ${palette.bgRgb.g}, ${palette.bgRgb.b}`);
  root.style.setProperty(
    '--bsh-surface-rgb',
    `${palette.surfaceRgb.r}, ${palette.surfaceRgb.g}, ${palette.surfaceRgb.b}`,
  );
  root.style.setProperty(
    '--bsh-primary-rgb',
    `${palette.primaryRgb.r}, ${palette.primaryRgb.g}, ${palette.primaryRgb.b}`,
  );
  root.style.setProperty(
    '--bsh-accent-rgb',
    `${palette.accentRgb.r}, ${palette.accentRgb.g}, ${palette.accentRgb.b}`,
  );

  const onPrimary = relativeLuminance(palette.primaryRgb) > 0.52 ? '#07080A' : '#EEEEEE';
  root.style.setProperty('--bsh-on-primary', onPrimary);
  root.dataset.paletteId = String(palette.id);

  return palette;
}
