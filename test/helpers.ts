import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { PixelGrid } from 'pixel-snap';
import type { RgbaImage } from 'sprite-lift';

export type RGBA = [number, number, number, number];

/** Sheet background used by the synthetic asset sheet fixture. */
export const BG: RGBA = [169, 186, 194, 255];
/** Outer margin / slate line color used by the synthetic fixture. */
export const OUTER: RGBA = [124, 140, 156, 255];
export const INK: RGBA = [36, 44, 52, 255];
export const WHITE: RGBA = [255, 255, 255, 255];
export const BLUE: RGBA = [46, 96, 168, 255];
export const RED: RGBA = [178, 64, 74, 255];
export const PURPLE: RGBA = [120, 70, 150, 255];
export const ORANGE: RGBA = [235, 140, 40, 255];
export const GREEN: RGBA = [58, 168, 84, 255];
export const CYAN: RGBA = [60, 180, 220, 255];
export const PINK: RGBA = [214, 96, 140, 255];

export const CLEAR: RGBA = [0, 0, 0, 0];
/** Hex/RGBA values for the outline tests ("#141013"). */
export const OUTLINE_HEX = '#141013';
export const OUTLINE_RGBA: RGBA = [20, 16, 19, 255];

export function makeImage(
  width: number,
  height: number,
  fill: RGBA = [0, 0, 0, 0],
): RgbaImage {
  const image: RgbaImage = {
    width,
    height,
    data: new Uint8ClampedArray(width * height * 4),
  };
  for (let i = 0; i < width * height; i += 1) {
    image.data[i * 4] = fill[0];
    image.data[i * 4 + 1] = fill[1];
    image.data[i * 4 + 2] = fill[2];
    image.data[i * 4 + 3] = fill[3];
  }
  return image;
}

export function setPixel(image: RgbaImage, x: number, y: number, color: RGBA): void {
  const index = (y * image.width + x) * 4;
  image.data[index] = color[0];
  image.data[index + 1] = color[1];
  image.data[index + 2] = color[2];
  image.data[index + 3] = color[3];
}

export function getPixel(image: RgbaImage, x: number, y: number): RGBA {
  const index = (y * image.width + x) * 4;
  return [
    image.data[index] ?? 0,
    image.data[index + 1] ?? 0,
    image.data[index + 2] ?? 0,
    image.data[index + 3] ?? 0,
  ];
}

export function fillRect(
  image: RgbaImage,
  x: number,
  y: number,
  width: number,
  height: number,
  color: RGBA,
): void {
  for (let py = y; py < y + height; py += 1) {
    for (let px = x; px < x + width; px += 1) {
      if (px < 0 || py < 0 || px >= image.width || py >= image.height) continue;
      setPixel(image, px, py, color);
    }
  }
}

export function countOpaque(image: RgbaImage): number {
  let count = 0;
  for (let i = 0; i < image.width * image.height; i += 1) {
    if ((image.data[i * 4 + 3] ?? 0) !== 0) count += 1;
  }
  return count;
}

/** Unique opaque colors of an image as lowercase "#rrggbb" strings. */
export function opaqueColors(image: RgbaImage): string[] {
  const colors = new Set<string>();
  for (let i = 0; i < image.width * image.height; i += 1) {
    const offset = i * 4;
    if ((image.data[offset + 3] ?? 0) === 0) continue;
    const hex = (value: number): string => (value ?? 0).toString(16).padStart(2, '0');
    colors.add(
      `#${hex(image.data[offset] ?? 0)}${hex(image.data[offset + 1] ?? 0)}${hex(image.data[offset + 2] ?? 0)}`,
    );
  }
  return [...colors].sort();
}

/** Deterministic PRNG (mulberry32) so synthetic fixtures are reproducible. */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Nearest-neighbor integer upscale used to build scaled synthetic art. */
export function upscaleImage(image: RgbaImage, factor: number): RgbaImage {
  const output = makeImage(image.width * factor, image.height * factor);
  for (let y = 0; y < output.height; y += 1) {
    for (let x = 0; x < output.width; x += 1) {
      const sourceIndex =
        (Math.floor(y / factor) * image.width + Math.floor(x / factor)) * 4;
      const targetIndex = (y * output.width + x) * 4;
      output.data[targetIndex] = image.data[sourceIndex] ?? 0;
      output.data[targetIndex + 1] = image.data[sourceIndex + 1] ?? 0;
      output.data[targetIndex + 2] = image.data[sourceIndex + 2] ?? 0;
      output.data[targetIndex + 3] = image.data[sourceIndex + 3] ?? 0;
    }
  }
  return output;
}

/** Copies an opaque rectangle from `source` onto `target` at (x, y). */
function blit(target: RgbaImage, source: RgbaImage, x: number, y: number): void {
  for (let py = 0; py < source.height; py += 1) {
    for (let px = 0; px < source.width; px += 1) {
      setPixel(target, x + px, y + py, getPixel(source, px, py));
    }
  }
}

const ART_COLORS: readonly RGBA[] = [
  [255, 0, 77, 255],
  [41, 173, 255, 255],
  [0, 228, 54, 255],
  [255, 163, 0, 255],
  [255, 236, 39, 255],
  [131, 118, 156, 255],
  [255, 119, 168, 255],
  [255, 204, 170, 255],
  [29, 43, 83, 255],
  [255, 241, 232, 255],
];

/** Small native-resolution opaque pixel art tile with random palette colors. */
export function makePixelArt(columns: number, rows: number, seed: number): PixelGrid {
  const rng = mulberry32(seed);
  const image = makeImage(columns, rows);
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < columns; x += 1) {
      const color = ART_COLORS[Math.floor(rng() * ART_COLORS.length)] ?? ART_COLORS[0];
      setPixel(image, x, y, color ?? WHITE);
    }
  }
  return image;
}

/**
 * Paints the shared sheet chrome of the 300x200 fixtures: outer margin,
 * decorative frame, panel divider, bright title word, thin rule, and two
 * tiny ornaments that the extractor is expected to drop.
 */
function paintSheetChrome(image: RgbaImage): void {
  fillRect(image, 0, 0, 300, 4, OUTER);
  fillRect(image, 0, 196, 300, 4, OUTER);
  fillRect(image, 0, 0, 4, 200, OUTER);
  fillRect(image, 296, 0, 4, 200, OUTER);

  fillRect(image, 14, 8, 272, 2, OUTER);
  fillRect(image, 14, 190, 272, 2, OUTER);
  fillRect(image, 14, 8, 2, 184, OUTER);
  fillRect(image, 284, 8, 2, 184, OUTER);

  fillRect(image, 148, 12, 2, 176, OUTER);

  fillRect(image, 40, 24, 80, 8, WHITE);
  fillRect(image, 40, 44, 20, 3, WHITE);

  fillRect(image, 44, 160, 5, 5, INK);
  fillRect(image, 60, 174, 10, 10, INK);
}

/**
 * Builds a deterministic 300x200 "illustrated asset sheet" that exercises
 * every stage of the extractor:
 *
 * - slate outer margin (4 px) for the outer background detector
 * - slate decorative frame and a vertical panel divider (grid lines)
 * - bright title bar (text band) and a thin bright rule
 * - tiny dark fragment (small) and a frame ornament (frame)
 * - two solid sprites (blue, red)
 * - a dark ring with an enclosed 14x14 background pocket (pocket)
 * - a purple block plus a detached orange satellite (satellite grouping)
 */
export function makeAssetSheet(): RgbaImage {
  const image = makeImage(300, 200, BG);
  paintSheetChrome(image);

  fillRect(image, 40, 58, 40, 32, BLUE);
  fillRect(image, 170, 56, 48, 36, RED);

  // sprite C: ring with an enclosed 14x14 background pocket (196 px)
  fillRect(image, 52, 104, 22, 22, INK);
  fillRect(image, 56, 108, 14, 14, BG);

  // sprite D: purple block plus a detached orange satellite fragment
  fillRect(image, 168, 108, 40, 40, PURPLE);
  fillRect(image, 210, 110, 10, 10, ORANGE);

  return image;
}

/**
 * Builds a 300x200 sheet with three objects: two cleanly upscaled 4x
 * pixel-art sprites (32x32 and 40x32) plus one flat native 20x20 block.
 * Used to exercise fixed, shared auto, and per-sprite grid modes.
 */
export function makeScaledSheet(): RgbaImage {
  const image = makeImage(300, 200, BG);
  paintSheetChrome(image);

  blit(image, upscaleImage(makePixelArt(8, 8, 11), 4), 40, 58);
  blit(image, upscaleImage(makePixelArt(10, 8, 23), 4), 170, 56);
  fillRect(image, 60, 140, 20, 20, PINK);

  return image;
}

/**
 * Builds a 300x200 sheet with three solid blocks: two identical 24x24 green
 * blocks and one different 16x16 cyan block, for dedupe tests.
 */
export function makeDedupeSheet(): RgbaImage {
  const image = makeImage(300, 200, BG);
  paintSheetChrome(image);

  fillRect(image, 40, 50, 24, 24, GREEN);
  fillRect(image, 88, 50, 24, 24, GREEN);
  fillRect(image, 170, 110, 16, 16, CYAN);

  return image;
}

/**
 * Builds a 300x200 sheet with two solid blocks: a 40x32 blue block with one
 * stray red pixel inside it, and a clean 24x24 green block. Used by the
 * despeckle cleanup tests.
 */
export function makeSpeckledSheet(): RgbaImage {
  const image = makeImage(300, 200, BG);
  paintSheetChrome(image);

  fillRect(image, 40, 58, 40, 32, BLUE);
  setPixel(image, 59, 74, RED);
  fillRect(image, 170, 56, 24, 24, GREEN);

  return image;
}

/**
 * Builds a 300x200 sheet with one 20x16 "flagpole" sprite: a solid 20x4
 * green base with a 1px-wide pole rising 12px from its center. At a 4x4
 * snap grid the pole loses the block majority, leaving fully transparent
 * rows above the base that trim can crop.
 */
export function makeFlagpoleSheet(): RgbaImage {
  const image = makeImage(300, 200, BG);
  paintSheetChrome(image);

  fillRect(image, 40, 120, 20, 4, GREEN);
  fillRect(image, 50, 108, 1, 12, GREEN);

  return image;
}

/**
 * Builds a deterministic 320x200 full game scene fixture:
 *
 * - smooth sky and ground gradients (absorbed by the scene background flood)
 * - a large foreground landscape component covering 36% of the frame, so
 *   `scene: "auto"` switches to scene mode
 * - two dense-outline buildings inside the landscape (scene objects)
 * - a detached bright cloud island kept whole, plus a tiny sky speck dropped
 *   as backdrop
 */
export function makeScene(): RgbaImage {
  const width = 320;
  const height = 200;
  const image = makeImage(width, height);
  for (let y = 0; y < height; y += 1) {
    let color: RGBA;
    if (y < 120) {
      const t = y / 119;
      color = [Math.round(100 + 50 * t), Math.round(180 + 25 * t), 250, 255];
    } else {
      const t = (y - 120) / 79;
      color = [Math.round(70 - 30 * t), Math.round(110 - 40 * t), Math.round(60 - 20 * t), 255];
    }
    fillRect(image, 0, y, width, 1, color);
  }

  // Landscape backdrop component (240x96 = 23040 px = 36% of the frame).
  fillRect(image, 16, 96, 240, 96, [125, 95, 70, 255]);

  // Detached cloud island (36x14 = 504 px) and a tiny dropped speck.
  fillRect(image, 236, 18, 36, 14, [244, 248, 252, 255]);
  fillRect(image, 90, 18, 10, 10, [50, 60, 70, 255]);

  const CHALK: RGBA = [35, 28, 22, 255];
  const drawBuilding = (
    x: number,
    y: number,
    w: number,
    h: number,
    wall: RGBA,
  ): void => {
    fillRect(image, x, y, w, h, wall);
    fillRect(image, x, y, w, 2, CHALK);
    fillRect(image, x, y + h - 2, w, 2, CHALK);
    fillRect(image, x, y, 2, h, CHALK);
    fillRect(image, x + w - 2, y, 2, h, CHALK);
    for (let gx = x + 5; gx < x + w - 3; gx += 7) {
      fillRect(image, gx, y + 2, 2, h - 4, CHALK);
    }
    for (let gy = y + 5; gy < y + h - 3; gy += 7) {
      fillRect(image, x + 2, gy, w - 4, 2, CHALK);
    }
  };
  drawBuilding(36, 112, 60, 55, [205, 150, 90, 255]);
  drawBuilding(150, 120, 60, 50, [150, 170, 200, 255]);

  return image;
}

export function makeTempDir(prefix = 'sprite-foundry-test-'): string {
  return mkdtempSync(path.join(tmpdir(), prefix));
}

export function removeTempDir(dir: string): void {
  rmSync(dir, { recursive: true, force: true });
}

export function ensureDir(dir: string): string {
  mkdirSync(dir, { recursive: true });
  return dir;
}
