import { afterEach, describe, expect, it } from 'vitest';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { DEFAULT_FORGE_OPTIONS, resolveForgeOptions } from '../src/index';
import { ensureDir, makeTempDir, removeTempDir } from './helpers';

describe('resolveForgeOptions', () => {
  let tempDir: string | null = null;

  afterEach(() => {
    if (tempDir !== null) {
      removeTempDir(tempDir);
      tempDir = null;
    }
  });

  it('fills every default and returns a fresh object', () => {
    const first = resolveForgeOptions();
    const second = resolveForgeOptions({});
    expect(first).toEqual(DEFAULT_FORGE_OPTIONS);
    expect(second).toEqual(DEFAULT_FORGE_OPTIONS);
    expect(first).not.toBe(second);
    expect(first.palette).toBeNull();
    expect(first.colors).toBeNull();
    expect(first.outline).toBeNull();
    expect(first.background).toBeNull();
    expect(first.columns).toBeNull();
    expect(first.fps).toBeNull();
    expect(first.grid).toBe('auto');
    expect(first.align).toBe('none');
    expect(first.format).toBe('phaser');
    expect(first.imageName).toBe('sheet.png');
    expect(first.namePrefix).toBe('sprite');
    expect(first.scale).toBe(1);
    expect(first.alphaThreshold).toBe(128);
    expect(first.despeckle).toBeNull();
    expect(first.trim).toBe(false);
    expect(first.trimPadding).toBe(0);
    expect(Object.isFrozen(DEFAULT_FORGE_OPTIONS)).toBe(true);
  });

  it('normalizes colors, prefixes, and names', () => {
    const resolved = resolveForgeOptions({
      background: '#A9BAC2',
      outline: { r: 20, g: 16, b: 19 },
      namePrefix: '  item_1  ',
      imageName: '  atlas.png  ',
      grid: 4,
      perSpriteGrid: false,
      columns: 3,
      padding: 2,
      fps: 12,
      outlineMode: 8,
      outlineExpand: true,
      despeckle: { minNeighbors: 2, connectivity: 4, passes: 3, alphaThreshold: 200 },
      trim: true,
      trimPadding: 2,
      scale: 3,
      align: 'bottom-center',
      dedupe: true,
      metric: 'perceptual',
      mode: 'center',
      alphaThreshold: 0,
      minArea: 0,
      innerTolerance: 0,
      outerTolerance: 0,
      removeLines: false,
      removeText: false,
      removePockets: false,
      group: 'gap',
      scene: 'force',
      format: 'godot',
    });
    expect(resolved.background).toBe('#a9bac2');
    expect(resolved.outline).toBe('#141013');
    expect(resolved.namePrefix).toBe('item_1');
    expect(resolved.imageName).toBe('atlas.png');
    expect(resolved.grid).toBe(4);
    expect(resolved.columns).toBe(3);
    expect(resolved.padding).toBe(2);
    expect(resolved.fps).toBe(12);
    expect(resolved.outlineMode).toBe(8);
    expect(resolved.outlineExpand).toBe(true);
    expect(resolved.despeckle).toEqual({ minNeighbors: 2, connectivity: 4, passes: 3, alphaThreshold: 200 });
    expect(resolved.trim).toBe(true);
    expect(resolved.trimPadding).toBe(2);
    expect(resolved.scale).toBe(3);
    expect(resolved.align).toBe('bottom-center');
    expect(resolved.dedupe).toBe(true);
    expect(resolved.metric).toBe('perceptual');
    expect(resolved.mode).toBe('center');
    expect(resolved.alphaThreshold).toBe(0);
    expect(resolved.minArea).toBe(0);
    expect(resolved.innerTolerance).toBe(0);
    expect(resolved.outerTolerance).toBe(0);
    expect(resolved.removeLines).toBe(false);
    expect(resolved.removeText).toBe(false);
    expect(resolved.removePockets).toBe(false);
    expect(resolved.group).toBe('gap');
    expect(resolved.scene).toBe('force');
    expect(resolved.format).toBe('godot');

    expect(resolveForgeOptions({ background: { r: 169, g: 186, b: 194 } }).background).toBe(
      '#a9bac2',
    );
    expect(resolveForgeOptions({ background: '#ABC' }).background).toBe('#aabbcc');
    expect(resolveForgeOptions({ namePrefix: 'A1-b', grid: 'auto', perSpriteGrid: true })).toMatchObject({
      namePrefix: 'A1-b',
      grid: 'auto',
      perSpriteGrid: true,
    });
    expect(resolveForgeOptions({ palette: null, colors: null })).toMatchObject({
      palette: null,
      colors: null,
    });
    expect(resolveForgeOptions({ colors: 65536 }).colors).toBe(65536);
    expect(resolveForgeOptions({ alphaThreshold: 255 }).alphaThreshold).toBe(255);
    expect(resolveForgeOptions({ despeckle: true }).despeckle).toEqual({
      minNeighbors: 1,
      connectivity: 8,
      passes: 1,
      alphaThreshold: 128,
    });
    expect(resolveForgeOptions({ despeckle: false }).despeckle).toBeNull();
    expect(resolveForgeOptions({ despeckle: null }).despeckle).toBeNull();
    expect(resolveForgeOptions({ despeckle: { connectivity: 4 } }).despeckle).toEqual({
      minNeighbors: 1,
      connectivity: 4,
      passes: 1,
      alphaThreshold: 128,
    });
    expect(resolveForgeOptions({ despeckle: { minNeighbors: 0 } }).despeckle).toEqual({
      minNeighbors: 0,
      connectivity: 8,
      passes: 1,
      alphaThreshold: 128,
    });
    expect(resolveForgeOptions({ trim: true }).trim).toBe(true);
    expect(resolveForgeOptions({ fps: 0.5 }).fps).toBe(0.5);
  });

  it('loads built-in palettes and aliases eagerly', () => {
    const pico = resolveForgeOptions({ palette: 'pico8' });
    expect(pico.palette?.name).toBe('pico8');
    expect(pico.palette?.colors).toHaveLength(16);
    expect(pico.colors).toBeNull();

    const aliased = resolveForgeOptions({ palette: 'PICO-8' });
    expect(aliased.palette?.name).toBe('pico8');

    const gameboy = resolveForgeOptions({ palette: 'gameboy' });
    expect(gameboy.palette?.colors.map((c) => [c.r, c.g, c.b])).toEqual([
      [15, 56, 15],
      [48, 98, 48],
      [139, 172, 15],
      [155, 188, 15],
    ]);

    const nyx = resolveForgeOptions({ palette: 'nyx8' });
    expect(nyx.palette?.name).toBe('nyx8');
    expect(nyx.palette?.colors).toHaveLength(8);

    const steamLords = resolveForgeOptions({ palette: 'STEAM LORDS' });
    expect(steamLords.palette?.name).toBe('steam-lords');
    expect(steamLords.palette?.colors).toHaveLength(16);

    const commodore = resolveForgeOptions({ palette: 'commodore64' });
    expect(commodore.palette?.name).toBe('c64');
    expect(commodore.palette?.colors).toHaveLength(16);
  });

  it('accepts inline palettes and .hex/.pal palette files', () => {
    const inline = resolveForgeOptions({
      palette: { name: 'duo', colors: [{ r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 }] },
    });
    expect(inline.palette).toEqual({
      name: 'duo',
      colors: [
        { r: 0, g: 0, b: 0 },
        { r: 255, g: 255, b: 255 },
      ],
    });

    tempDir = makeTempDir();
    const palettePath = path.join(ensureDir(tempDir), 'duo.hex');
    writeFileSync(palettePath, '#000000\n#ffffff\n', 'utf8');
    const fromFile = resolveForgeOptions({ palette: palettePath });
    expect(fromFile.palette?.name).toBe('duo');
    expect(fromFile.palette?.colors).toEqual([
      { r: 0, g: 0, b: 0 },
      { r: 255, g: 255, b: 255 },
    ]);

    const jascPath = path.join(ensureDir(tempDir), 'jasc.pal');
    writeFileSync(jascPath, 'JASC-PAL\n0100\n2\n0 0 0\n255 255 255\n', 'utf8');
    const fromJasc = resolveForgeOptions({ palette: jascPath });
    expect(fromJasc.palette?.name).toBe('jasc');
    expect(fromJasc.palette?.colors).toEqual([
      { r: 0, g: 0, b: 0 },
      { r: 255, g: 255, b: 255 },
    ]);
  });

  it('rejects malformed option containers', () => {
    expect(() => resolveForgeOptions(null as never)).toThrow(TypeError);
    expect(() => resolveForgeOptions(null as never)).toThrow('Forge options must be an object.');
    expect(() => resolveForgeOptions([] as never)).toThrow(TypeError);
    expect(() => resolveForgeOptions('auto' as never)).toThrow(TypeError);
  });

  it('validates grid, per-sprite grid, and snap options', () => {
    expect(() => resolveForgeOptions({ grid: 0 })).toThrow(RangeError);
    expect(() => resolveForgeOptions({ grid: -2 })).toThrow(RangeError);
    expect(() => resolveForgeOptions({ grid: 1.5 })).toThrow(RangeError);
    expect(() => resolveForgeOptions({ grid: 'bogus' as never })).toThrow(TypeError);
    expect(() => resolveForgeOptions({ grid: 4, perSpriteGrid: true })).toThrow(
      'Specify either a fixed grid size or perSpriteGrid, not both.',
    );
    expect(() => resolveForgeOptions({ perSpriteGrid: 'yes' as never })).toThrow(TypeError);
    expect(() => resolveForgeOptions({ mode: 'median' as never })).toThrow(RangeError);
    expect(() => resolveForgeOptions({ alphaThreshold: 256 })).toThrow(RangeError);
    expect(() => resolveForgeOptions({ alphaThreshold: 1.5 })).toThrow(RangeError);
  });

  it('validates despeckle and trim options', () => {
    expect(() => resolveForgeOptions({ despeckle: 'yes' as never })).toThrow(TypeError);
    expect(() => resolveForgeOptions({ despeckle: 'yes' as never })).toThrow(
      'despeckle must be a boolean or an options object.',
    );
    expect(() => resolveForgeOptions({ despeckle: [] as never })).toThrow(TypeError);
    expect(() => resolveForgeOptions({ despeckle: { minNeighbors: -1 } })).toThrow(RangeError);
    expect(() => resolveForgeOptions({ despeckle: { minNeighbors: 9 } })).toThrow(RangeError);
    expect(() => resolveForgeOptions({ despeckle: { connectivity: 6 as never } })).toThrow(
      /despeckle.connectivity must be 4 or 8/,
    );
    expect(() => resolveForgeOptions({ despeckle: { passes: 0 } })).toThrow(RangeError);
    expect(() => resolveForgeOptions({ despeckle: { passes: 1.5 } })).toThrow(RangeError);
    expect(() => resolveForgeOptions({ despeckle: { alphaThreshold: 256 } })).toThrow(RangeError);
    expect(() => resolveForgeOptions({ trim: 'yes' as never })).toThrow(TypeError);
    expect(() => resolveForgeOptions({ trimPadding: 1 })).toThrow(
      'trimPadding requires trim to be enabled (set trim: true).',
    );
    expect(() => resolveForgeOptions({ trim: true, trimPadding: -1 })).toThrow(RangeError);
    expect(() => resolveForgeOptions({ trim: true, trimPadding: 1.5 })).toThrow(RangeError);
  });

  it('validates palette and color options', () => {
    expect(() => resolveForgeOptions({ palette: 'pico8', colors: 8 })).toThrow(
      'Specify either "colors" or "palette", not both.',
    );
    expect(() => resolveForgeOptions({ palette: 'no-such-palette' })).toThrow(/Unknown palette/);
    expect(() => resolveForgeOptions({ palette: '' })).toThrow('Palette source must not be empty.');
    expect(() => resolveForgeOptions({ colors: 0 })).toThrow(RangeError);
    expect(() => resolveForgeOptions({ colors: 1.5 })).toThrow(RangeError);
    expect(() => resolveForgeOptions({ colors: 65537 })).toThrow(RangeError);
    expect(() => resolveForgeOptions({ metric: 'manhattan' as never })).toThrow(RangeError);
  });

  it('validates extraction options', () => {
    expect(() => resolveForgeOptions({ scene: 'sometimes' as never })).toThrow(RangeError);
    expect(() => resolveForgeOptions({ group: 'cluster' as never })).toThrow(RangeError);
    expect(() => resolveForgeOptions({ minArea: -1 })).toThrow(RangeError);
    expect(() => resolveForgeOptions({ minArea: 1.5 })).toThrow(RangeError);
    expect(() => resolveForgeOptions({ innerTolerance: -1 })).toThrow(RangeError);
    expect(() => resolveForgeOptions({ innerTolerance: Number.NaN })).toThrow(RangeError);
    expect(() => resolveForgeOptions({ outerTolerance: Number.POSITIVE_INFINITY })).toThrow(
      RangeError,
    );
    expect(() => resolveForgeOptions({ removeLines: 1 as never })).toThrow(TypeError);
    expect(() => resolveForgeOptions({ removeText: 'no' as never })).toThrow(TypeError);
    expect(() => resolveForgeOptions({ removePockets: 0 as never })).toThrow(TypeError);
    expect(() => resolveForgeOptions({ background: 'not-a-color' })).toThrow();
    expect(() => resolveForgeOptions({ background: { r: 1, g: 2, b: Number.NaN } })).toThrow(
      RangeError,
    );
    expect(() => resolveForgeOptions({ background: 'blue' as never })).toThrow(
      /Invalid hex color/,
    );
    expect(() => resolveForgeOptions({ background: 5 as never })).toThrow(TypeError);
  });

  it('validates name prefixes and image names', () => {
    expect(() => resolveForgeOptions({ namePrefix: '' })).toThrow(RangeError);
    expect(() => resolveForgeOptions({ namePrefix: '   ' })).toThrow(RangeError);
    expect(() => resolveForgeOptions({ namePrefix: '-lead' })).toThrow(RangeError);
    expect(() => resolveForgeOptions({ namePrefix: 'has space' })).toThrow(RangeError);
    expect(() => resolveForgeOptions({ namePrefix: 'dot.name' })).toThrow(RangeError);
    expect(() => resolveForgeOptions({ namePrefix: 'a/b' })).toThrow(RangeError);
    expect(() => resolveForgeOptions({ namePrefix: 5 as never })).toThrow(RangeError);
    expect(() => resolveForgeOptions({ imageName: '' })).toThrow(RangeError);
    expect(() => resolveForgeOptions({ imageName: '  ' })).toThrow(RangeError);
    expect(() => resolveForgeOptions({ imageName: 5 as never })).toThrow(RangeError);
  });

  it('validates outline, scale, alignment, packing, fps, and format options', () => {
    expect(() => resolveForgeOptions({ outline: 'nope' })).toThrow();
    expect(() => resolveForgeOptions({ outlineMode: 6 as never })).toThrow(RangeError);
    expect(() => resolveForgeOptions({ outlineExpand: 1 as never })).toThrow(TypeError);
    expect(() => resolveForgeOptions({ scale: 0 })).toThrow(RangeError);
    expect(() => resolveForgeOptions({ scale: 2.5 })).toThrow(RangeError);
    expect(() => resolveForgeOptions({ align: 'top' as never })).toThrow(RangeError);
    expect(() => resolveForgeOptions({ dedupe: 'yes' as never })).toThrow(TypeError);
    expect(() => resolveForgeOptions({ columns: 0 })).toThrow(RangeError);
    expect(() => resolveForgeOptions({ padding: -1 })).toThrow(RangeError);
    expect(() => resolveForgeOptions({ fps: 0 })).toThrow(RangeError);
    expect(() => resolveForgeOptions({ fps: -12 })).toThrow(RangeError);
    expect(() => resolveForgeOptions({ fps: Number.NaN })).toThrow(RangeError);
    expect(() => resolveForgeOptions({ fps: Number.POSITIVE_INFINITY })).toThrow(RangeError);
    expect(() => resolveForgeOptions({ format: 'tiled' as never })).toThrow(RangeError);
    expect(() => resolveForgeOptions({ format: 'tiled' as never })).toThrow(
      /Unsupported metadata format "tiled"/,
    );
  });
});
