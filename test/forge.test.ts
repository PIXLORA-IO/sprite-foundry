import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FORGE_OPTIONS,
  VERSION,
  forgeSprites,
} from '../src/index';
import type { ForgeSprite } from '../src/index';
import {
  BG,
  BLUE,
  CLEAR,
  CYAN,
  GREEN,
  INK,
  ORANGE,
  OUTLINE_HEX,
  OUTLINE_RGBA,
  PINK,
  PURPLE,
  RED,
  countOpaque,
  getPixel,
  makeAssetSheet,
  makeDedupeSheet,
  makeFlagpoleSheet,
  makeImage,
  makeScaledSheet,
  makeScene,
  makeSpeckledSheet,
  opaqueColors,
} from './helpers';

function rgbHex(color: { r: number; g: number; b: number }): string {
  const hex = (value: number): string => value.toString(16).padStart(2, '0');
  return `#${hex(color.r)}${hex(color.g)}${hex(color.b)}`;
}

interface FrameEntry {
  frame: { x: number; y: number; w: number; h: number };
  rotated: boolean;
  trimmed: boolean;
  spriteSourceSize: { x: number; y: number; w: number; h: number };
  sourceSize: { w: number; h: number };
}

describe('forgeSprites: default pipeline', () => {
  it('extracts, snaps, and packs the asset sheet with defaults', () => {
    const input = makeAssetSheet();
    const before = Uint8ClampedArray.from(input.data);
    const result = forgeSprites(input);

    // The input image is never mutated.
    expect(Array.from(input.data)).toEqual(Array.from(before));

    expect(result.palette).toBeNull();
    expect(result.info.mode).toBe('sheet');
    expect(result.info.inputWidth).toBe(300);
    expect(result.info.inputHeight).toBe(200);
    expect(result.info.background).toEqual({
      inner: { r: 169, g: 186, b: 194 },
      outer: { r: 124, g: 140, b: 156 },
      explicit: false,
    });
    expect(result.info.extractStats.backgroundPixels).toBe(53983);
    expect(result.info.extractStats.objectCount).toBe(4);
    expect(result.info.extractStats.pocketCount).toBe(1);
    expect(result.info.extractStats.verticalLineBands).toHaveLength(3);
    expect(result.info.settings).toEqual(DEFAULT_FORGE_OPTIONS);

    expect(result.info.grid).toEqual({
      requested: 'auto',
      mode: 'shared',
      size: 1,
      detected: false,
    });
    expect(result.info.detections).toHaveLength(4);
    expect(result.info.detections.map((detection) => [detection.size, detection.detected])).toEqual([
      [1, false],
      [1, false],
      [2, true],
      [2, true],
    ]);
    expect(result.info.detections[0]?.confidence).toBe(0);
    expect(result.info.detections[1]?.confidence).toBe(0);
    expect(result.info.detections[2]?.confidence).toBeGreaterThan(0.9);
    expect(result.info.detections[3]?.confidence).toBeGreaterThan(0.9);
    // Only 2 of 4 sprites vote for 2x2, so the shared grid falls back to 1x1.

    expect(result.info.sheet).toEqual({
      width: 104,
      height: 80,
      columns: 2,
      rows: 2,
      cellWidth: 52,
      cellHeight: 40,
    });
    expect(result.info.stats).toEqual({
      extracted: 4,
      kept: 4,
      duplicates: 0,
      paletteColors: 0,
      sheetColors: 5,
      despeckled: 0,
      trimmedFrames: 0,
    });
    expect(result.duplicates).toEqual([]);

    expect(
      result.sprites.map((sprite) => ({
        index: sprite.index,
        name: sprite.name,
        source: sprite.source,
        area: sprite.area,
        parts: sprite.parts,
        grid: sprite.grid,
        gridDetected: sprite.gridDetected,
        snappedWidth: sprite.snappedWidth,
        snappedHeight: sprite.snappedHeight,
        despeckled: sprite.despeckled,
        trimmed: sprite.trimmed,
        frame: sprite.frame,
        colors: sprite.colors,
      })),
    ).toEqual([
      {
        index: 0,
        name: 'sprite-001',
        source: { x: 40, y: 58, width: 40, height: 32 },
        area: 1280,
        parts: 1,
        grid: 1,
        gridDetected: false,
        snappedWidth: 40,
        snappedHeight: 32,
        despeckled: 0,
        trimmed: false,
        frame: { x: 0, y: 0, width: 40, height: 32 },
        colors: 1,
      },
      {
        index: 1,
        name: 'sprite-002',
        source: { x: 170, y: 56, width: 48, height: 36 },
        area: 1728,
        parts: 1,
        grid: 1,
        gridDetected: false,
        snappedWidth: 48,
        snappedHeight: 36,
        despeckled: 0,
        trimmed: false,
        frame: { x: 52, y: 0, width: 48, height: 36 },
        colors: 1,
      },
      {
        index: 2,
        name: 'sprite-003',
        source: { x: 52, y: 104, width: 22, height: 22 },
        area: 288,
        parts: 1,
        grid: 1,
        gridDetected: false,
        snappedWidth: 22,
        snappedHeight: 22,
        despeckled: 0,
        trimmed: false,
        frame: { x: 0, y: 40, width: 22, height: 22 },
        colors: 1,
      },
      {
        index: 3,
        name: 'sprite-004',
        source: { x: 168, y: 108, width: 52, height: 40 },
        area: 1700,
        parts: 2,
        grid: 1,
        gridDetected: false,
        snappedWidth: 52,
        snappedHeight: 40,
        despeckled: 0,
        trimmed: false,
        frame: { x: 52, y: 40, width: 52, height: 40 },
        colors: 2,
      },
    ]);

    // Packed sheet pixels mirror the trimmed frames exactly.
    expect(result.sheet.width).toBe(104);
    expect(result.sheet.height).toBe(80);
    expect(getPixel(result.sheet, 0, 0)).toEqual(BLUE);
    expect(getPixel(result.sheet, 39, 31)).toEqual(BLUE);
    expect(getPixel(result.sheet, 45, 0)).toEqual(CLEAR); // rest of the 52-wide cell
    expect(getPixel(result.sheet, 52, 0)).toEqual(RED);
    expect(getPixel(result.sheet, 99, 35)).toEqual(RED);
    expect(getPixel(result.sheet, 0, 40)).toEqual(INK);
    expect(getPixel(result.sheet, 4, 44)).toEqual(CLEAR); // pocket was punched out
    expect(getPixel(result.sheet, 18, 58)).toEqual(INK);
    expect(getPixel(result.sheet, 52, 40)).toEqual(PURPLE);
    expect(getPixel(result.sheet, 52 + 42, 40 + 2)).toEqual(ORANGE);
    expect(getPixel(result.sheet, 52 + 50, 40 + 38)).toEqual(CLEAR);

    expect(opaqueColors(result.sheet)).toEqual([
      '#242c34',
      '#2e60a8',
      '#784696',
      '#b2404a',
      '#eb8c28',
    ]);
    expect(countOpaque(result.sheet)).toBe(1280 + 1728 + 288 + 1700);
  });

  it('builds branded phaser metadata by default', () => {
    const result = forgeSprites(makeAssetSheet());
    const metadata = result.metadata as {
      frames: Record<string, FrameEntry>;
      meta: Record<string, unknown>;
    };

    expect(Object.keys(metadata.frames)).toEqual([
      'sprite-001',
      'sprite-002',
      'sprite-003',
      'sprite-004',
    ]);
    expect(metadata.frames['sprite-001']).toEqual({
      frame: { x: 0, y: 0, w: 40, h: 32 },
      rotated: false,
      trimmed: false,
      spriteSourceSize: { x: 0, y: 0, w: 40, h: 32 },
      sourceSize: { w: 40, h: 32 },
    });
    expect(metadata.frames['sprite-004']).toEqual({
      frame: { x: 52, y: 40, w: 52, h: 40 },
      rotated: false,
      trimmed: false,
      spriteSourceSize: { x: 0, y: 0, w: 52, h: 40 },
      sourceSize: { w: 52, h: 40 },
    });
    expect(metadata.meta).toMatchObject({
      app: 'sprite-foundry',
      version: VERSION,
      image: 'sheet.png',
      format: 'RGBA8888',
      size: { w: 104, h: 80 },
      scale: 1,
    });
  });

  it('never mutates the input image across the full pipeline', () => {
    const fixtures = [
      makeAssetSheet(),
      makeScaledSheet(),
      makeDedupeSheet(),
      makeScene(),
      makeSpeckledSheet(),
      makeFlagpoleSheet(),
    ];
    for (const fixture of fixtures) {
      const before = Uint8ClampedArray.from(fixture.data);
      forgeSprites(fixture, {
        palette: 'pico8',
        outline: OUTLINE_HEX,
        outlineExpand: true,
        despeckle: true,
        trim: true,
        trimPadding: 1,
        align: 'bottom-center',
        dedupe: true,
        scale: 2,
        padding: 1,
      });
      expect(Array.from(fixture.data)).toEqual(Array.from(before));
    }
  });
});

describe('forgeSprites: grid resolution', () => {
  it('auto-detects one shared grid across sprites', () => {
    const result = forgeSprites(makeScaledSheet());

    expect(result.info.grid).toEqual({
      requested: 'auto',
      mode: 'shared',
      size: 4,
      detected: true,
    });
    expect(
      result.info.detections.map((detection) => [
        detection.size,
        detection.detected,
        detection.confidence > 0,
      ]),
    ).toEqual([
      [4, true, true],
      [4, true, true],
      [1, false, false],
    ]);

    expect(
      result.sprites.map((sprite) => ({
        name: sprite.name,
        source: sprite.source,
        grid: sprite.grid,
        gridDetected: sprite.gridDetected,
        snappedWidth: sprite.snappedWidth,
        snappedHeight: sprite.snappedHeight,
        frame: sprite.frame,
      })),
    ).toEqual([
      {
        name: 'sprite-001',
        source: { x: 40, y: 58, width: 32, height: 32 },
        grid: 4,
        gridDetected: true,
        snappedWidth: 8,
        snappedHeight: 8,
        frame: { x: 0, y: 0, width: 8, height: 8 },
      },
      {
        name: 'sprite-002',
        source: { x: 170, y: 56, width: 40, height: 32 },
        grid: 4,
        gridDetected: true,
        snappedWidth: 10,
        snappedHeight: 8,
        frame: { x: 10, y: 0, width: 10, height: 8 },
      },
      {
        name: 'sprite-003',
        source: { x: 60, y: 140, width: 20, height: 20 },
        grid: 4,
        gridDetected: true,
        snappedWidth: 5,
        snappedHeight: 5,
        frame: { x: 0, y: 8, width: 5, height: 5 },
      },
    ]);

    expect(result.info.sheet).toEqual({
      width: 20,
      height: 16,
      columns: 2,
      rows: 2,
      cellWidth: 10,
      cellHeight: 8,
    });
    expect(result.info.stats.extracted).toBe(3);
    expect(result.info.stats.kept).toBe(3);

    // The flat pink block collapses to one 5x5 block of its exact color.
    const third = result.sprites[2] as ForgeSprite;
    expect(third.colors).toBe(1);
    expect(opaqueColors(third.image)).toEqual(['#d6608c']);
    expect(getPixel(result.sheet, 0, 8)).toEqual(PINK);

    // The snapped pixel-art sprites keep the art colors of their 4x4 blocks.
    const first = result.sprites[0] as ForgeSprite;
    expect(first.image.width).toBe(8);
    expect(first.image.height).toBe(8);
    expect(countOpaque(first.image)).toBe(64);
    expect(first.colors).toBeGreaterThan(1);
    expect(first.colors).toBeLessThanOrEqual(10);
    for (const color of opaqueColors(first.image)) {
      expect(color).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it('detects a separate grid per sprite when perSpriteGrid is enabled', () => {
    const result = forgeSprites(makeScaledSheet(), { perSpriteGrid: true });

    expect(result.info.grid).toEqual({
      requested: 'auto',
      mode: 'per-sprite',
      size: null,
      detected: true,
    });
    expect(
      result.sprites.map((sprite) => [
        sprite.grid,
        sprite.gridDetected,
        sprite.snappedWidth,
        sprite.snappedHeight,
        sprite.frame,
      ]),
    ).toEqual([
      [4, true, 8, 8, { x: 0, y: 0, width: 8, height: 8 }],
      [4, true, 10, 8, { x: 20, y: 0, width: 10, height: 8 }],
      [1, false, 20, 20, { x: 0, y: 20, width: 20, height: 20 }],
    ]);
    expect(result.info.sheet).toEqual({
      width: 40,
      height: 40,
      columns: 2,
      rows: 2,
      cellWidth: 20,
      cellHeight: 20,
    });
    expect(getPixel(result.sheet, 0, 20)).toEqual(PINK);
    expect(getPixel(result.sheet, 19, 39)).toEqual(PINK);
    expect(getPixel(result.sheet, 20, 20)).toEqual(CLEAR);

    // With no periodic art anywhere, per-sprite detection reports nothing.
    const flat = forgeSprites(makeDedupeSheet(), { perSpriteGrid: true });
    expect(flat.info.grid).toEqual({
      requested: 'auto',
      mode: 'per-sprite',
      size: null,
      detected: false,
    });
    expect(flat.sprites.map((sprite) => sprite.grid)).toEqual([1, 1, 1]);
    expect(flat.sprites.map((sprite) => sprite.gridDetected)).toEqual([false, false, false]);

    // A minority detection is kept per sprite when the grid is per-sprite
    // (the ring pocket and the satellite gap align to 2x2 blocks).
    const mixed = forgeSprites(makeAssetSheet(), { perSpriteGrid: true });
    expect(mixed.info.grid).toEqual({
      requested: 'auto',
      mode: 'per-sprite',
      size: null,
      detected: true,
    });
    expect(mixed.sprites.map((sprite) => [sprite.grid, sprite.gridDetected])).toEqual([
      [1, false],
      [1, false],
      [2, true],
      [2, true],
    ]);
    expect(mixed.sprites.map((sprite) => [sprite.snappedWidth, sprite.snappedHeight])).toEqual([
      [40, 32],
      [48, 36],
      [11, 11],
      [26, 20],
    ]);
  });

  it('forces one fixed grid size on every sprite and rounds up partial blocks', () => {
    const scaled = forgeSprites(makeScaledSheet(), { grid: 4 });
    const shared = forgeSprites(makeScaledSheet());
    expect(scaled.info.grid).toEqual({
      requested: 4,
      mode: 'fixed',
      size: 4,
      detected: false,
    });
    expect(scaled.sprites.map((sprite) => [sprite.grid, sprite.gridDetected])).toEqual([
      [4, false],
      [4, false],
      [4, false],
    ]);
    // Fixed 4x4 produces the same pixels as the auto-detected shared 4x4 grid.
    expect(Array.from(scaled.sheet.data)).toEqual(Array.from(shared.sheet.data));
    expect(scaled.info.detections).toHaveLength(3);

    const fixed = forgeSprites(makeAssetSheet(), { grid: 4 });
    expect(fixed.info.grid).toEqual({ requested: 4, mode: 'fixed', size: 4, detected: false });
    expect(
      fixed.sprites.map((sprite) => [
        sprite.grid,
        sprite.gridDetected,
        sprite.snappedWidth,
        sprite.snappedHeight,
        sprite.colors,
      ]),
    ).toEqual([
      [4, false, 10, 8, 1],
      [4, false, 12, 9, 1],
      [4, false, 6, 6, 1],
      [4, false, 13, 10, 2],
    ]);
    expect(fixed.info.sheet).toEqual({
      width: 26,
      height: 20,
      columns: 2,
      rows: 2,
      cellWidth: 13,
      cellHeight: 10,
    });
    expect(fixed.sprites.map((sprite) => sprite.frame)).toEqual([
      { x: 0, y: 0, width: 10, height: 8 },
      { x: 13, y: 0, width: 12, height: 9 },
      { x: 0, y: 10, width: 6, height: 6 },
      { x: 13, y: 10, width: 13, height: 10 },
    ]);
    // Majority sampling keeps the flat colors exact.
    expect(getPixel(fixed.sheet, 0, 0)).toEqual(BLUE);
    expect(getPixel(fixed.sheet, 13, 0)).toEqual(RED);
    expect(getPixel(fixed.sheet, 0, 10)).toEqual(INK);
    // The ring's 14x14 pocket spans blocks, so the center of the snapped
    // 6x6 ring stays transparent.
    expect(getPixel(fixed.sheet, 2, 12)).toEqual(CLEAR);
    expect(getPixel(fixed.sheet, 13, 10)).toEqual(PURPLE);
    // The 10x10 orange satellite has no strict majority in edge blocks; its
    // 2x2-block core survives at frame-local (11,1)..(12,2).
    expect(getPixel(fixed.sheet, 13 + 10, 10 + 1)).toEqual(CLEAR);
    expect(getPixel(fixed.sheet, 13 + 11, 10 + 1)).toEqual(ORANGE);
    expect(getPixel(fixed.sheet, 13 + 12, 10 + 2)).toEqual(ORANGE);
  });

  it('supports center sampling mode', () => {
    const result = forgeSprites(makeAssetSheet(), { grid: 4, mode: 'center' });
    expect(result.info.settings.mode).toBe('center');
    expect(getPixel(result.sheet, 0, 0)).toEqual(BLUE);
    expect(getPixel(result.sheet, 13, 0)).toEqual(RED);
    expect(getPixel(result.sheet, 13, 10)).toEqual(PURPLE);
  });
});

describe('forgeSprites: palette lock', () => {
  it('locks every sprite to a built-in palette', () => {
    const result = forgeSprites(makeAssetSheet(), { palette: 'pico8' });
    expect(result.palette?.name).toBe('pico8');
    expect(result.palette?.colors).toHaveLength(16);
    expect(result.info.settings.palette?.name).toBe('pico8');
    expect(result.info.settings.colors).toBeNull();

    const allowed = new Set((result.palette?.colors ?? []).map(rgbHex));
    const used = opaqueColors(result.sheet);
    expect(used.length).toBeGreaterThan(0);
    for (const color of used) {
      expect(allowed.has(color), color).toBe(true);
    }
    expect(result.info.stats.paletteColors).toBe(16);
    expect(result.info.stats.sheetColors).toBe(used.length);
    expect(result.info.stats.sheetColors).toBeLessThanOrEqual(16);

    // A flat source color collapses to exactly one palette entry per sprite.
    for (const sprite of result.sprites.slice(0, 3)) {
      expect(opaqueColors(sprite.image)).toHaveLength(1);
    }
  });

  it('supports the perceptual metric and inline palettes', () => {
    const sheet = makeAssetSheet();
    const perceptual = forgeSprites(sheet, { palette: 'pico8', metric: 'perceptual' });
    expect(perceptual.info.settings.metric).toBe('perceptual');
    const pico8 = new Set((perceptual.palette?.colors ?? []).map(rgbHex));
    for (const color of opaqueColors(perceptual.sheet)) {
      expect(pico8.has(color), color).toBe(true);
    }

    const inline = {
      name: 'duo',
      colors: [
        { r: 0, g: 0, b: 0 },
        { r: 255, g: 255, b: 255 },
      ],
    };
    const duo = forgeSprites(sheet, { palette: inline });
    expect(duo.palette).toEqual(inline);
    expect(duo.info.settings.palette).toEqual(inline);
    expect(opaqueColors(duo.sheet)).toEqual(['#000000', '#ffffff']);
    expect(duo.info.stats.paletteColors).toBe(2);
    expect(duo.info.stats.sheetColors).toBe(2);
  });

  it('builds one shared Median-Cut palette across all sprites', () => {
    const result = forgeSprites(makeAssetSheet(), { colors: 4 });
    expect(result.palette).not.toBeNull();
    expect(result.palette?.name).toBe('median-cut');
    const paletteColors = result.palette?.colors ?? [];
    expect(paletteColors.length).toBeGreaterThan(0);
    expect(paletteColors.length).toBeLessThanOrEqual(4);
    expect(result.info.stats.paletteColors).toBe(paletteColors.length);
    expect(result.info.settings.colors).toBe(4);
    expect(result.info.settings.palette).toBeNull();

    const allowed = new Set(paletteColors.map(rgbHex));
    const allSpriteColors = new Set(result.sprites.flatMap((sprite) => opaqueColors(sprite.image)));
    for (const color of allSpriteColors) {
      expect(allowed.has(color), color).toBe(true);
    }
    const used = opaqueColors(result.sheet);
    expect(used.length).toBeLessThanOrEqual(paletteColors.length);
    expect(result.info.stats.sheetColors).toBe(used.length);
  });

  it('keeps exact colors when the shared palette is large enough', () => {
    const result = forgeSprites(makeAssetSheet(), { colors: 256 });
    expect(result.palette?.name).toBe('median-cut');
    expect(result.palette?.colors).toHaveLength(5);
    expect(opaqueColors(result.sheet)).toEqual([
      '#242c34',
      '#2e60a8',
      '#784696',
      '#b2404a',
      '#eb8c28',
    ]);
    expect(result.info.stats.sheetColors).toBe(5);
    expect(result.info.stats.paletteColors).toBe(5);
    expect(getPixel(result.sheet, 0, 0)).toEqual(BLUE);
    expect(getPixel(result.sheet, 52 + 42, 40 + 2)).toEqual(ORANGE);
  });
});

describe('forgeSprites: outline, scale, dedupe, alignment', () => {
  it('adds a crisp expanded 4-way outline', () => {
    const result = forgeSprites(makeAssetSheet(), {
      outline: OUTLINE_HEX,
      outlineExpand: true,
    });
    expect(result.info.settings.outline).toBe('#141013');
    expect(result.info.sheet).toEqual({
      width: 108,
      height: 84,
      columns: 2,
      rows: 2,
      cellWidth: 54,
      cellHeight: 42,
    });

    const [first, second, third, fourth] = result.sprites as [
      ForgeSprite,
      ForgeSprite,
      ForgeSprite,
      ForgeSprite,
    ];
    expect(first.image.width).toBe(42);
    expect(first.image.height).toBe(34);
    expect(first.frame).toEqual({ x: 0, y: 0, width: 42, height: 34 });
    expect(first.snappedWidth).toBe(40);
    expect(first.snappedHeight).toBe(32);
    expect(first.colors).toBe(2);
    expect(getPixel(first.image, 0, 0)).toEqual(CLEAR);
    expect(getPixel(first.image, 0, 1)).toEqual(OUTLINE_RGBA);
    expect(getPixel(first.image, 1, 0)).toEqual(OUTLINE_RGBA);
    expect(getPixel(first.image, 1, 1)).toEqual(BLUE);
    expect(getPixel(first.image, 41, 0)).toEqual(CLEAR);
    expect(getPixel(first.image, 40, 0)).toEqual(OUTLINE_RGBA);
    expect(getPixel(first.image, 41, 32)).toEqual(OUTLINE_RGBA);
    expect(getPixel(first.image, 40, 33)).toEqual(OUTLINE_RGBA);
    // 4-way connectivity leaves the outer diagonal corner transparent.
    expect(getPixel(first.image, 41, 33)).toEqual(CLEAR);

    expect(second.frame).toEqual({ x: 54, y: 0, width: 50, height: 38 });
    expect(third.frame).toEqual({ x: 0, y: 42, width: 24, height: 24 });
    expect(fourth.frame).toEqual({ x: 54, y: 42, width: 54, height: 42 });

    // The ring's pocket edge is outlined; the pocket center stays clear.
    expect(getPixel(third.image, 0, 0)).toEqual(CLEAR);
    expect(getPixel(third.image, 0, 1)).toEqual(OUTLINE_RGBA);
    expect(getPixel(third.image, 1, 0)).toEqual(OUTLINE_RGBA);
    expect(getPixel(third.image, 1, 1)).toEqual(INK);
    expect(getPixel(third.image, 5, 5)).toEqual(OUTLINE_RGBA);
    expect(getPixel(third.image, 12, 12)).toEqual(CLEAR);

    expect(opaqueColors(result.sheet)).toContain(OUTLINE_HEX);
    expect(getPixel(result.sheet, 0, 1)).toEqual(OUTLINE_RGBA);
    expect(getPixel(result.sheet, 1, 1)).toEqual(BLUE);
    expect(getPixel(result.sheet, 54, 0)).toEqual(CLEAR);
    expect(getPixel(result.sheet, 54, 1)).toEqual(OUTLINE_RGBA);

    // The RGB object form normalizes to the same color.
    const fromRgb = forgeSprites(makeAssetSheet(), {
      outline: { r: 20, g: 16, b: 19 },
      outlineExpand: true,
    });
    expect(fromRgb.info.settings.outline).toBe(OUTLINE_HEX);
    expect(Array.from(fromRgb.sheet.data)).toEqual(Array.from(result.sheet.data));
  });

  it('clips outlines inside the frame when expand is false and supports 8-way mode', () => {
    const result = forgeSprites(makeAssetSheet(), { outline: OUTLINE_HEX });
    expect(result.info.sheet).toEqual({
      width: 104,
      height: 80,
      columns: 2,
      rows: 2,
      cellWidth: 52,
      cellHeight: 40,
    });
    const third = result.sprites[2] as ForgeSprite;
    expect(third.image.width).toBe(22);
    expect(third.image.height).toBe(22);
    // Sprite-001 is fully solid, so the clipped outline has nothing to paint.
    const first = result.sprites[0] as ForgeSprite;
    expect(first.colors).toBe(1);
    expect(getPixel(first.image, 0, 0)).toEqual(BLUE);
    // The ring's pocket edge is outlined in place.
    expect(getPixel(third.image, 0, 0)).toEqual(INK);
    expect(getPixel(third.image, 4, 4)).toEqual(OUTLINE_RGBA);
    expect(getPixel(third.image, 11, 11)).toEqual(CLEAR);

    const eight = forgeSprites(makeAssetSheet(), {
      outline: OUTLINE_HEX,
      outlineMode: 8,
      outlineExpand: true,
    });
    const eightFirst = eight.sprites[0] as ForgeSprite;
    expect(eight.info.settings.outlineMode).toBe(8);
    expect(getPixel(eightFirst.image, 0, 0)).toEqual(OUTLINE_RGBA);
    expect(getPixel(eightFirst.image, 1, 1)).toEqual(BLUE);

    const four = forgeSprites(makeAssetSheet(), {
      outline: OUTLINE_HEX,
      outlineMode: 4,
      outlineExpand: true,
    });
    expect(getPixel((four.sprites[0] as ForgeSprite).image, 0, 0)).toEqual(CLEAR);
  });

  it('applies integer upscale after the outline', () => {
    const result = forgeSprites(makeAssetSheet(), { scale: 2 });
    expect(result.info.sheet).toEqual({
      width: 208,
      height: 160,
      columns: 2,
      rows: 2,
      cellWidth: 104,
      cellHeight: 80,
    });
    const first = result.sprites[0] as ForgeSprite;
    expect(first.frame).toEqual({ x: 0, y: 0, width: 80, height: 64 });
    expect(first.snappedWidth).toBe(40);
    expect(first.snappedHeight).toBe(32);
    expect(first.image.width).toBe(80);
    expect(first.image.height).toBe(64);
    expect(getPixel(first.image, 0, 0)).toEqual(BLUE);
    expect(getPixel(first.image, 1, 1)).toEqual(BLUE);
    expect(getPixel(first.image, 79, 63)).toEqual(BLUE);
    expect(getPixel(result.sheet, 90, 100)).toEqual(CLEAR);
    expect(getPixel(result.sheet, 160, 100)).toEqual(PURPLE);

    const outlined = forgeSprites(makeAssetSheet(), {
      outline: OUTLINE_HEX,
      outlineExpand: true,
      scale: 2,
    });
    expect(outlined.info.sheet.cellWidth).toBe(108);
    expect(outlined.info.sheet.cellHeight).toBe(84);
    const outlinedFirst = outlined.sprites[0] as ForgeSprite;
    expect(outlinedFirst.frame).toEqual({ x: 0, y: 0, width: 84, height: 68 });
    expect(getPixel(outlinedFirst.image, 0, 0)).toEqual(CLEAR);
    expect(getPixel(outlinedFirst.image, 1, 1)).toEqual(CLEAR);
    expect(getPixel(outlinedFirst.image, 2, 1)).toEqual(OUTLINE_RGBA);
    expect(getPixel(outlinedFirst.image, 0, 2)).toEqual(OUTLINE_RGBA);
    expect(getPixel(outlinedFirst.image, 2, 2)).toEqual(BLUE);
  });

  it('drops duplicate frames when dedupe is enabled', () => {
    const sheet = makeDedupeSheet();
    const keptAll = forgeSprites(sheet);
    expect(keptAll.info.stats).toMatchObject({ extracted: 3, kept: 3, duplicates: 0 });
    expect(keptAll.sprites.map((sprite) => sprite.name)).toEqual([
      'sprite-001',
      'sprite-002',
      'sprite-003',
    ]);
    expect(keptAll.sprites.map((sprite) => sprite.source)).toEqual([
      { x: 40, y: 50, width: 24, height: 24 },
      { x: 88, y: 50, width: 24, height: 24 },
      { x: 170, y: 110, width: 16, height: 16 },
    ]);

    const result = forgeSprites(sheet, { dedupe: true });
    expect(result.info.stats).toEqual({
      extracted: 3,
      kept: 2,
      duplicates: 1,
      paletteColors: 0,
      sheetColors: 2,
      despeckled: 0,
      trimmedFrames: 0,
    });
    expect(result.duplicates).toEqual([
      {
        name: 'sprite-002',
        duplicateOf: 'sprite-001',
        source: { x: 88, y: 50, width: 24, height: 24 },
      },
    ]);
    expect(
      result.sprites.map((sprite) => ({ index: sprite.index, name: sprite.name, frame: sprite.frame })),
    ).toEqual([
      { index: 0, name: 'sprite-001', frame: { x: 0, y: 0, width: 24, height: 24 } },
      { index: 1, name: 'sprite-003', frame: { x: 24, y: 0, width: 16, height: 16 } },
    ]);
    expect(result.info.detections).toHaveLength(3);
    expect(result.info.sheet).toEqual({
      width: 48,
      height: 24,
      columns: 2,
      rows: 1,
      cellWidth: 24,
      cellHeight: 24,
    });
    expect(getPixel(result.sheet, 0, 0)).toEqual(GREEN);
    expect(getPixel(result.sheet, 23, 23)).toEqual(GREEN);
    expect(getPixel(result.sheet, 24, 0)).toEqual(CYAN);
    expect(getPixel(result.sheet, 47, 23)).toEqual(CLEAR);
    const metadata = result.metadata as { frames: Record<string, unknown> };
    expect(Object.keys(metadata.frames)).toEqual(['sprite-001', 'sprite-003']);
  });

  it('aligns frames bottom-center inside the largest cell', () => {
    const result = forgeSprites(makeAssetSheet(), { align: 'bottom-center' });
    expect(result.info.settings.align).toBe('bottom-center');
    expect(result.info.sheet).toEqual({
      width: 104,
      height: 80,
      columns: 2,
      rows: 2,
      cellWidth: 52,
      cellHeight: 40,
    });
    expect(result.sprites.map((sprite) => sprite.frame)).toEqual([
      { x: 0, y: 0, width: 52, height: 40 },
      { x: 52, y: 0, width: 52, height: 40 },
      { x: 0, y: 40, width: 52, height: 40 },
      { x: 52, y: 40, width: 52, height: 40 },
    ]);

    const [first, second, third, fourth] = result.sprites as [
      ForgeSprite,
      ForgeSprite,
      ForgeSprite,
      ForgeSprite,
    ];
    for (const sprite of result.sprites) {
      expect(sprite.image.width).toBe(52);
      expect(sprite.image.height).toBe(40);
      expect(sprite.snappedWidth).toBe(sprite.source.width);
      expect(sprite.snappedHeight).toBe(sprite.source.height);
    }

    // Blue 40x32 -> dx 6, dy 8: anchored on the bottom edge, centered horizontally.
    expect(getPixel(first.image, 6, 8)).toEqual(BLUE);
    expect(getPixel(first.image, 5, 8)).toEqual(CLEAR);
    expect(getPixel(first.image, 6, 7)).toEqual(CLEAR);
    expect(getPixel(first.image, 45, 39)).toEqual(BLUE);
    expect(getPixel(first.image, 46, 39)).toEqual(CLEAR);

    // Red 48x36 -> dx 2, dy 4.
    expect(getPixel(second.image, 2, 4)).toEqual(RED);
    expect(getPixel(second.image, 1, 4)).toEqual(CLEAR);
    expect(getPixel(second.image, 49, 39)).toEqual(RED);
    expect(getPixel(second.image, 50, 39)).toEqual(CLEAR);

    // Ring 22x22 -> dx 15, dy 18.
    expect(getPixel(third.image, 15, 18)).toEqual(INK);
    expect(getPixel(third.image, 14, 18)).toEqual(CLEAR);
    expect(getPixel(third.image, 15, 17)).toEqual(CLEAR);
    expect(getPixel(third.image, 36, 39)).toEqual(INK);
    expect(getPixel(third.image, 37, 39)).toEqual(CLEAR);

    // The largest sprite fills its cell.
    expect(getPixel(fourth.image, 0, 0)).toEqual(PURPLE);
    expect(getPixel(fourth.image, 42, 2)).toEqual(ORANGE);

    // Packed sheet carries the aligned pixels.
    expect(getPixel(result.sheet, 52 + 2, 4)).toEqual(RED);
    expect(getPixel(result.sheet, 15, 40 + 18)).toEqual(INK);
  });
});

describe('forgeSprites: despeckle and trim', () => {
  it('removes stray isolated pixels when despeckle is enabled', () => {
    const sheet = makeSpeckledSheet();
    const plain = forgeSprites(sheet);
    expect(plain.info.settings.despeckle).toBeNull();
    expect(plain.info.stats).toEqual({
      extracted: 2,
      kept: 2,
      duplicates: 0,
      paletteColors: 0,
      sheetColors: 3,
      despeckled: 0,
      trimmedFrames: 0,
    });
    expect(plain.sprites[0]?.colors).toBe(2);
    expect(plain.sprites[0]?.despeckled).toBe(0);
    expect(plain.sprites[1]?.despeckled).toBe(0);

    const cleaned = forgeSprites(sheet, { despeckle: true });
    expect(cleaned.info.settings.despeckle).toEqual({
      minNeighbors: 1,
      connectivity: 8,
      passes: 1,
      alphaThreshold: 128,
    });
    expect(cleaned.info.stats).toEqual({
      extracted: 2,
      kept: 2,
      duplicates: 0,
      paletteColors: 0,
      sheetColors: 2,
      despeckled: 1,
      trimmedFrames: 0,
    });
    const first = cleaned.sprites[0] as ForgeSprite;
    expect(first.despeckled).toBe(1);
    expect(first.trimmed).toBe(false);
    expect(first.colors).toBe(1);
    expect(opaqueColors(first.image)).toEqual(['#2e60a8']);
    expect(getPixel(first.image, 19, 16)).toEqual(BLUE);
    expect(getPixel(cleaned.sheet, 19, 16)).toEqual(BLUE);
    expect(getPixel(cleaned.sheet, 40, 0)).toEqual(GREEN);
    const second = cleaned.sprites[1] as ForgeSprite;
    expect(second.despeckled).toBe(0);
    expect(second.colors).toBe(1);
  });

  it('passes custom despeckle options through to pixel-snap', () => {
    const sheet = makeSpeckledSheet();
    const relaxed = forgeSprites(sheet, { despeckle: { minNeighbors: 0 } });
    expect(relaxed.info.settings.despeckle).toEqual({
      minNeighbors: 0,
      connectivity: 8,
      passes: 1,
      alphaThreshold: 128,
    });
    expect(relaxed.info.stats.despeckled).toBe(0);
    expect(relaxed.sprites[0]?.colors).toBe(2);

    const fourWay = forgeSprites(sheet, { despeckle: { connectivity: 4 } });
    expect(fourWay.info.settings.despeckle).toEqual({
      minNeighbors: 1,
      connectivity: 4,
      passes: 1,
      alphaThreshold: 128,
    });
    expect(fourWay.info.stats.despeckled).toBe(1);
    expect(fourWay.sprites[0]?.colors).toBe(1);
  });

  it('crops transparent borders after snapping and keeps padding', () => {
    const sheet = makeFlagpoleSheet();
    const untrimmed = forgeSprites(sheet, { grid: 4 });
    expect(untrimmed.info.settings.trim).toBe(false);
    expect(untrimmed.info.stats.trimmedFrames).toBe(0);
    expect(untrimmed.sprites[0]).toMatchObject({
      snappedWidth: 5,
      snappedHeight: 4,
      trimmed: false,
      frame: { x: 0, y: 0, width: 5, height: 4 },
    });
    expect(untrimmed.info.sheet).toEqual({
      width: 5,
      height: 4,
      columns: 1,
      rows: 1,
      cellWidth: 5,
      cellHeight: 4,
    });

    const trimmed = forgeSprites(sheet, { grid: 4, trim: true });
    expect(trimmed.info.settings.trim).toBe(true);
    expect(trimmed.info.settings.trimPadding).toBe(0);
    expect(trimmed.info.stats).toEqual({
      extracted: 1,
      kept: 1,
      duplicates: 0,
      paletteColors: 0,
      sheetColors: 1,
      despeckled: 0,
      trimmedFrames: 1,
    });
    const cropped = trimmed.sprites[0] as ForgeSprite;
    expect(cropped.snappedWidth).toBe(5);
    expect(cropped.snappedHeight).toBe(4);
    expect(cropped.trimmed).toBe(true);
    expect(cropped.frame).toEqual({ x: 0, y: 0, width: 5, height: 1 });
    expect(cropped.image.width).toBe(5);
    expect(cropped.image.height).toBe(1);
    expect(getPixel(cropped.image, 0, 0)).toEqual(GREEN);
    expect(getPixel(cropped.image, 4, 0)).toEqual(GREEN);
    expect(trimmed.info.sheet).toEqual({
      width: 5,
      height: 1,
      columns: 1,
      rows: 1,
      cellWidth: 5,
      cellHeight: 1,
    });

    const padded = forgeSprites(sheet, { grid: 4, trim: true, trimPadding: 1 });
    const paddedSprite = padded.sprites[0] as ForgeSprite;
    expect(paddedSprite.frame).toEqual({ x: 0, y: 0, width: 5, height: 2 });
    expect(getPixel(paddedSprite.image, 0, 0)).toEqual(CLEAR);
    expect(getPixel(paddedSprite.image, 0, 1)).toEqual(GREEN);
    expect(getPixel(paddedSprite.image, 4, 1)).toEqual(GREEN);

    const scaled = forgeSprites(sheet, { grid: 4, trim: true, trimPadding: 1, scale: 2 });
    expect(scaled.info.sheet).toEqual({
      width: 10,
      height: 4,
      columns: 1,
      rows: 1,
      cellWidth: 10,
      cellHeight: 4,
    });
    const scaledSprite = scaled.sprites[0] as ForgeSprite;
    expect(scaledSprite.frame).toEqual({ x: 0, y: 0, width: 10, height: 4 });
    expect(getPixel(scaledSprite.image, 0, 0)).toEqual(CLEAR);
    expect(getPixel(scaledSprite.image, 0, 1)).toEqual(CLEAR);
    expect(getPixel(scaledSprite.image, 0, 2)).toEqual(GREEN);
    expect(getPixel(scaledSprite.image, 9, 3)).toEqual(GREEN);

    // Without snapping there are no transparent borders to crop.
    const native = forgeSprites(sheet, { grid: 1, trim: true });
    expect(native.info.stats.trimmedFrames).toBe(0);
    expect(native.sprites[0]?.trimmed).toBe(false);
    expect(native.sprites[0]?.frame).toEqual({ x: 0, y: 0, width: 20, height: 16 });
  });

  it('trims after outlining and before scaling', () => {
    const result = forgeSprites(makeFlagpoleSheet(), {
      grid: 4,
      outline: OUTLINE_HEX,
      trim: true,
    });
    const sprite = result.sprites[0] as ForgeSprite;
    expect(sprite.trimmed).toBe(true);
    expect(sprite.frame).toEqual({ x: 0, y: 0, width: 5, height: 2 });
    expect(sprite.colors).toBe(2);
    expect(getPixel(sprite.image, 0, 0)).toEqual(OUTLINE_RGBA);
    expect(getPixel(sprite.image, 4, 0)).toEqual(OUTLINE_RGBA);
    expect(getPixel(sprite.image, 0, 1)).toEqual(GREEN);
    expect(getPixel(sprite.image, 4, 1)).toEqual(GREEN);
  });
});

describe('forgeSprites: packing, metadata, and errors', () => {
  it('packs with custom columns, padding, image names, and prefix', () => {
    const stacked = forgeSprites(makeAssetSheet(), { columns: 1 });
    expect(stacked.info.sheet).toEqual({
      width: 52,
      height: 160,
      columns: 1,
      rows: 4,
      cellWidth: 52,
      cellHeight: 40,
    });
    expect(stacked.sprites.map((sprite) => sprite.frame)).toEqual([
      { x: 0, y: 0, width: 40, height: 32 },
      { x: 0, y: 40, width: 48, height: 36 },
      { x: 0, y: 80, width: 22, height: 22 },
      { x: 0, y: 120, width: 52, height: 40 },
    ]);
    expect(getPixel(stacked.sheet, 0, 40)).toEqual(RED);
    expect(getPixel(stacked.sheet, 0, 80)).toEqual(INK);
    expect(getPixel(stacked.sheet, 51, 81)).toEqual(CLEAR);

    const padded = forgeSprites(makeAssetSheet(), {
      padding: 2,
      imageName: 'atlas.png',
      namePrefix: 'item',
    });
    expect(padded.info.sheet).toEqual({
      width: 106,
      height: 82,
      columns: 2,
      rows: 2,
      cellWidth: 52,
      cellHeight: 40,
    });
    expect(padded.sprites.map((sprite) => [sprite.name, sprite.frame])).toEqual([
      ['item-001', { x: 0, y: 0, width: 40, height: 32 }],
      ['item-002', { x: 54, y: 0, width: 48, height: 36 }],
      ['item-003', { x: 0, y: 42, width: 22, height: 22 }],
      ['item-004', { x: 54, y: 42, width: 52, height: 40 }],
    ]);
    expect(getPixel(padded.sheet, 52, 0)).toEqual(CLEAR);
    expect(getPixel(padded.sheet, 52, 41)).toEqual(CLEAR);
    expect(getPixel(padded.sheet, 54, 0)).toEqual(RED);
    expect(getPixel(padded.sheet, 0, 42)).toEqual(INK);
    const meta = padded.metadata as { meta: Record<string, unknown>; frames: Record<string, unknown> };
    expect(meta.meta.image).toBe('atlas.png');
    expect(meta.meta.size).toEqual({ w: 106, h: 82 });
    expect(Object.keys(meta.frames)).toEqual(['item-001', 'item-002', 'item-003', 'item-004']);

    expect(() => forgeSprites(makeAssetSheet(), { columns: 5 })).toThrow(RangeError);
    expect(() => forgeSprites(makeAssetSheet(), { columns: 5 })).toThrow(
      /cannot exceed the number of frames/,
    );
  });

  it('builds engine metadata for every supported format', () => {
    const sheet = makeAssetSheet();

    const aseprite = forgeSprites(sheet, { format: 'aseprite', fps: 3 });
    const asepriteMeta = aseprite.metadata as {
      frames: Record<string, FrameEntry & { duration: number }>;
      meta: Record<string, unknown>;
    };
    expect(Object.keys(asepriteMeta.frames)).toEqual([
      'sprite-001',
      'sprite-002',
      'sprite-003',
      'sprite-004',
    ]);
    expect(asepriteMeta.frames['sprite-001']?.duration).toBe(333);
    expect(asepriteMeta.frames['sprite-004']).toMatchObject({
      frame: { x: 52, y: 40, w: 52, h: 40 },
      duration: 333,
    });
    expect(asepriteMeta.meta.scale).toBe('1');
    expect(asepriteMeta.meta.frameTags).toEqual([
      { name: 'animation', from: 0, to: 3, direction: 'forward' },
    ]);
    expect(asepriteMeta.meta.app).toBe('sprite-foundry');
    expect(asepriteMeta.meta.version).toBe(VERSION);
    expect(asepriteMeta.meta.image).toBe('sheet.png');

    const defaultAseprite = forgeSprites(sheet, { format: 'aseprite' });
    expect(
      (defaultAseprite.metadata as typeof asepriteMeta).frames['sprite-001']?.duration,
    ).toBe(100);

    const godot = forgeSprites(sheet, { format: 'godot', fps: 10 });
    expect(godot.metadata).toEqual({
      texture: 'sheet.png',
      format: 'RGBA8888',
      size: { width: 104, height: 80 },
      frames: [
        {
          index: 0,
          name: 'sprite-001',
          region: { x: 0, y: 0, width: 40, height: 32 },
          duration: 0.1,
        },
        {
          index: 1,
          name: 'sprite-002',
          region: { x: 52, y: 0, width: 48, height: 36 },
          duration: 0.1,
        },
        {
          index: 2,
          name: 'sprite-003',
          region: { x: 0, y: 40, width: 22, height: 22 },
          duration: 0.1,
        },
        {
          index: 3,
          name: 'sprite-004',
          region: { x: 52, y: 40, width: 52, height: 40 },
          duration: 0.1,
        },
      ],
      animations: [{ name: 'default', frames: [0, 1, 2, 3], loop: true }],
      meta: { app: 'sprite-foundry', version: VERSION },
    });

    const godotDefault = forgeSprites(sheet, { format: 'godot' });
    expect(
      (godotDefault.metadata as { frames: Array<{ duration: number }> }).frames[0]?.duration,
    ).toBe(0.1);

    const unity = forgeSprites(sheet, { format: 'unity' });
    const unityMeta = unity.metadata as {
      frames: Record<string, FrameEntry & { filename: string; pivot: { x: number; y: number } }>;
      meta: Record<string, unknown>;
    };
    expect(unityMeta.frames['sprite-002']?.filename).toBe('sprite-002');
    expect(unityMeta.frames['sprite-002']?.pivot).toEqual({ x: 0.5, y: 0.5 });
    expect(unityMeta.frames['sprite-002']?.frame).toEqual({ x: 52, y: 0, w: 48, h: 36 });
    expect(unityMeta.meta.image).toBe('sheet.png');
    expect(unityMeta.meta.app).toBe('sprite-foundry');
  });

  it('composes the full pipeline in the documented order', () => {
    const result = forgeSprites(makeAssetSheet(), {
      palette: 'pico8',
      outline: OUTLINE_HEX,
      outlineExpand: true,
      align: 'bottom-center',
      padding: 1,
      columns: 2,
      fps: 10,
      format: 'godot',
    });

    // Snap 1x1 -> palette -> outline (+1 px per side) -> align (54x42 cell) ->
    // pack 2x2 with 1 px padding.
    expect(result.info.sheet).toEqual({
      width: 109,
      height: 85,
      columns: 2,
      rows: 2,
      cellWidth: 54,
      cellHeight: 42,
    });
    expect(result.sprites.map((sprite) => sprite.frame)).toEqual([
      { x: 0, y: 0, width: 54, height: 42 },
      { x: 55, y: 0, width: 54, height: 42 },
      { x: 0, y: 43, width: 54, height: 42 },
      { x: 55, y: 43, width: 54, height: 42 },
    ]);
    expect(result.info.stats.paletteColors).toBe(16);
    expect(result.info.stats.sheetColors).toBeLessThanOrEqual(17);

    const first = result.sprites[0] as ForgeSprite;
    // Blue block 42x34 centred horizontally in 54 px: dx 6, bottom aligned (dy 8).
    expect(getPixel(first.image, 6 + 0, 8 + 1)).toEqual(OUTLINE_RGBA);
    expect(getPixel(first.image, 6 + 1, 8 + 1)).toEqual(getPixel(first.image, 6 + 20, 8 + 20));
    const interior = opaqueColors(first.image).filter((color) => color !== OUTLINE_HEX);
    expect(interior).toHaveLength(1);
    expect((result.palette?.colors ?? []).map(rgbHex)).toContain(interior[0]);

    const godot = result.metadata as {
      texture: string;
      size: { width: number; height: number };
      frames: Array<{ name: string; region: { x: number; y: number; width: number; height: number }; duration: number }>;
    };
    expect(godot.texture).toBe('sheet.png');
    expect(godot.size).toEqual({ width: 109, height: 85 });
    expect(godot.frames.map((frame) => [frame.name, frame.region])).toEqual([
      ['sprite-001', { x: 0, y: 0, width: 54, height: 42 }],
      ['sprite-002', { x: 55, y: 0, width: 54, height: 42 }],
      ['sprite-003', { x: 0, y: 43, width: 54, height: 42 }],
      ['sprite-004', { x: 55, y: 43, width: 54, height: 42 }],
    ]);
    expect(godot.frames.every((frame) => frame.duration === 0.1)).toBe(true);
  });

  it('rejects empty inputs and invalid option combinations', () => {
    const blank = makeImage(64, 64, BG);
    expect(() => forgeSprites(blank)).toThrow('No sprites were extracted from the input image.');
    expect(() => forgeSprites(blank, { palette: 'pico8' })).toThrow(
      /No sprites were extracted/,
    );
    expect(() => forgeSprites(makeAssetSheet(), { palette: 'pico8', colors: 4 })).toThrow(
      'Specify either "colors" or "palette", not both.',
    );
    expect(() => forgeSprites(makeAssetSheet(), { grid: 4, perSpriteGrid: true })).toThrow(
      'Specify either a fixed grid size or perSpriteGrid, not both.',
    );
    expect(() => forgeSprites(makeAssetSheet(), { grid: 0 })).toThrow(RangeError);
    expect(() => forgeSprites(makeAssetSheet(), { grid: 1.5 })).toThrow(RangeError);
    expect(() => forgeSprites(makeAssetSheet(), { format: 'tiled' as never })).toThrow(RangeError);
    expect(() => forgeSprites(makeAssetSheet(), { namePrefix: 'bad prefix' })).toThrow(RangeError);
    expect(() => forgeSprites(makeAssetSheet(), { palette: 'nope' })).toThrow(/Unknown palette/);
    expect(() => forgeSprites(makeAssetSheet(), { align: 'top' as never })).toThrow(RangeError);
    expect(() => forgeSprites(makeAssetSheet(), { trimPadding: 1 })).toThrow(
      'trimPadding requires trim to be enabled (set trim: true).',
    );
  });
});

describe('forgeSprites: scene pipeline', () => {
  it('auto-detects full game screenshots and extracts scene objects', () => {
    const auto = forgeSprites(makeScene());
    expect(auto.info.mode).toBe('scene');
    expect(auto.info.stats.extracted).toBe(3);
    expect(auto.sprites.map((sprite) => sprite.name)).toEqual([
      'sprite-001',
      'sprite-002',
      'sprite-003',
    ]);

    const result = forgeSprites(makeScene(), { grid: 1 });
    expect(result.info.mode).toBe('scene');
    expect(result.info.background).toEqual({
      inner: { r: 116, g: 188, b: 250 },
      outer: { r: 100, g: 180, b: 250 },
      explicit: false,
    });
    expect(result.info.grid).toEqual({ requested: 1, mode: 'fixed', size: 1, detected: false });
    expect(
      result.sprites.map((sprite) => ({
        name: sprite.name,
        source: sprite.source,
        grid: sprite.grid,
        gridDetected: sprite.gridDetected,
        snappedWidth: sprite.snappedWidth,
        snappedHeight: sprite.snappedHeight,
        frame: sprite.frame,
      })),
    ).toEqual([
      {
        name: 'sprite-001',
        source: { x: 236, y: 18, width: 36, height: 14 },
        grid: 1,
        gridDetected: false,
        snappedWidth: 36,
        snappedHeight: 14,
        frame: { x: 0, y: 0, width: 36, height: 14 },
      },
      {
        name: 'sprite-002',
        source: { x: 21, y: 97, width: 90, height: 84 },
        grid: 1,
        gridDetected: false,
        snappedWidth: 90,
        snappedHeight: 84,
        frame: { x: 90, y: 0, width: 90, height: 84 },
      },
      {
        name: 'sprite-003',
        source: { x: 136, y: 105, width: 89, height: 79 },
        grid: 1,
        gridDetected: false,
        snappedWidth: 89,
        snappedHeight: 79,
        frame: { x: 0, y: 84, width: 89, height: 79 },
      },
    ]);
    expect(result.info.sheet).toEqual({
      width: 180,
      height: 168,
      columns: 2,
      rows: 2,
      cellWidth: 90,
      cellHeight: 84,
    });
    expect(result.info.extractStats.backdropPixels).toBe(10783);
    expect(result.info.stats.extracted).toBe(3);
    expect(result.info.stats.kept).toBe(3);

    // Cloud island cutout.
    expect(getPixel(result.sheet, 0, 0)).toEqual([244, 248, 252, 255]);
    expect(getPixel(result.sheet, 35, 13)).toEqual([244, 248, 252, 255]);
    expect(getPixel(result.sheet, 36, 0)).toEqual(CLEAR);
    // Building 1 cutout: bbox (21,97) puts the drawn building top-left
    // (36,112) at frame-local (15,15); everything outside the object is clear.
    expect(getPixel(result.sheet, 90, 0)).toEqual(CLEAR);
    expect(getPixel(result.sheet, 90 + 15, 15)).toEqual([35, 28, 22, 255]);
    expect(getPixel(result.sheet, 90 + 17, 17)).toEqual([205, 150, 90, 255]);
    // Building 2 cutout: bbox (136,105) puts the drawn building top-left
    // (150,120) at frame-local (14,15).
    expect(getPixel(result.sheet, 0, 84)).toEqual(CLEAR);
    expect(getPixel(result.sheet, 14, 84 + 15)).toEqual([35, 28, 22, 255]);
    expect(getPixel(result.sheet, 16, 84 + 17)).toEqual([150, 170, 200, 255]);
    expect(getPixel(result.sheet, 89, 84 + 78)).toEqual(CLEAR);
  });

  it('honours explicit backgrounds and scene flags', () => {
    const forced = forgeSprites(makeAssetSheet(), { scene: 'force', grid: 1 });
    expect(forced.info.mode).toBe('scene');
    expect(forced.info.stats.extracted).toBe(1);

    const off = forgeSprites(makeScene(), { scene: 'off', grid: 1 });
    expect(off.info.mode).toBe('sheet');
    expect(off.info.settings.scene).toBe('off');
    expect(off.info.stats.extracted).toBe(4);
    expect(off.info.extractStats.backdropPixels).toBe(0);

    const explicit = forgeSprites(makeScene(), {
      scene: 'force',
      background: '#64b4fa',
      grid: 1,
    });
    expect(explicit.info.mode).toBe('scene');
    expect(explicit.info.background).toEqual({
      inner: { r: 100, g: 180, b: 250 },
      outer: { r: 100, g: 180, b: 250 },
      explicit: true,
    });
    expect(explicit.info.stats.extracted).toBe(3);
    expect(explicit.info.extractStats.backdropPixels).toBe(19103);

    const backgrounded = forgeSprites(makeAssetSheet(), {
      background: { r: 169, g: 186, b: 194 },
    });
    expect(backgrounded.info.background.explicit).toBe(true);
    expect(backgrounded.info.background.inner).toEqual({ r: 169, g: 186, b: 194 });
    expect(backgrounded.info.background.outer).toEqual({ r: 169, g: 186, b: 194 });
    expect(backgrounded.info.stats.extracted).toBe(4);
  });
});
