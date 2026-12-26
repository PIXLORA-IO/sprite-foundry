import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { runCli } from '../src/cli';
import type { ForgeManifest, ForgeSummary, ManifestSprite } from '../src/cli';
import { DEFAULT_FORGE_OPTIONS, VERSION, forgeSprites, readPngFile, writePngFile } from '../src/index';
import type { RgbaImage } from '../src/index';
import {
  BG,
  BLUE,
  CLEAR,
  GREEN,
  INK,
  ORANGE,
  OUTLINE_HEX,
  OUTLINE_RGBA,
  PINK,
  ensureDir,
  getPixel,
  makeAssetSheet,
  makeFlagpoleSheet,
  makeImage,
  makeScaledSheet,
  makeScene,
  makeSpeckledSheet,
  makeTempDir,
  opaqueColors,
  removeTempDir,
} from './helpers';

interface CliResult {
  code: number;
  stdout: string;
  stderr: string;
}

async function run(args: string[], cwd: string): Promise<CliResult> {
  let stdout = '';
  let stderr = '';
  const code = await runCli(args, {
    cwd,
    writeStdout: (chunk) => {
      stdout += chunk;
    },
    writeStderr: (chunk) => {
      stderr += chunk;
    },
  });
  return { code, stdout, stderr };
}

function writeInput(directory: string, name: string, image: RgbaImage): string {
  const filePath = path.join(directory, name);
  writePngFile(filePath, image);
  return filePath;
}

function readManifest(outputDir: string): ForgeManifest {
  return JSON.parse(readFileSync(path.join(outputDir, 'manifest.json'), 'utf8')) as ForgeManifest;
}

const EXPECTED_SHEET_SPRITES: ManifestSprite[] = [
  {
    name: 'sprite-001',
    file: null,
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
    name: 'sprite-002',
    file: null,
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
    name: 'sprite-003',
    file: null,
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
    name: 'sprite-004',
    file: null,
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
];

const PICO8_COLORS = [
  '#000000',
  '#1d2b53',
  '#7e2553',
  '#008751',
  '#ab5236',
  '#5f574f',
  '#c2c3c7',
  '#fff1e8',
  '#ff004d',
  '#ffa300',
  '#ffec27',
  '#00e436',
  '#29adff',
  '#83769c',
  '#ff77a8',
  '#ffccaa',
];

describe('sprite-foundry CLI', () => {
  let dir: string;

  beforeEach(() => {
    dir = makeTempDir('sprite-foundry-cli-');
  });

  afterEach(() => {
    removeTempDir(dir);
  });

  it('prints the version and help text', async () => {
    const version = await run(['--version'], dir);
    expect(version.code).toBe(0);
    expect(version.stdout.trim()).toBe(VERSION);
    expect(version.stderr).toBe('');
    expect((await run(['-V'], dir)).stdout.trim()).toBe(VERSION);

    const help = await run(['--help'], dir);
    expect(help.code).toBe(0);
    expect(help.stderr).toBe('');
    for (const snippet of [
      'Usage: sprite-foundry [options] <inputs...>',
      '-o, --output <dir>',
      '--prefix <name>',
      '--background <hex>',
      '--scene',
      '--no-scene',
      '--inner-tolerance <n>',
      '--outer-tolerance <n>',
      '--min-area <n>',
      '--group <mode>',
      '--no-lines',
      '--no-text',
      '--no-pockets',
      '-g, --grid <size>',
      '--per-sprite-grid',
      '--mode <mode>',
      '--alpha-threshold <0-255>',
      '--despeckle',
      '-c, --colors <n>',
      '-p, --palette <name|path>',
      '--metric <metric>',
      '--outline <hex>',
      '--outline-mode <4|8>',
      '--outline-expand',
      '--trim',
      '--trim-padding <n>',
      '-s, --scale <n>',
      '--align <mode>',
      '--dedupe',
      '--columns <n>',
      '--padding <n>',
      '--fps <n>',
      '--format <format>',
      '--frames',
      '--json',
      'Examples:',
      'Grid modes:',
      'Palette lock:',
      'Built-in palettes: pico8, gameboy, endesga32, sweetie16, cga, c64, zxspectrum, slso8, nyx8, steam-lords',
      'Palette files:     .hex (Lospec), .gpl (GIMP), .pal (JASC-PAL)',
      'Without -o, a single input writes next to the image in <name>-forge/.',
    ]) {
      expect(help.stdout, snippet).toContain(snippet);
    }
  });

  it('writes <name>-forge next to a single input with sheet, metadata, and manifest', async () => {
    writeInput(dir, 'sheet.png', makeAssetSheet());
    const result = await run(['sheet.png'], dir);
    expect(result.code).toBe(0);
    expect(result.stderr).toBe('');

    const outputDir = path.join(dir, 'sheet-forge');
    expect(result.stdout).toContain(
      'sheet.png -> sheet-forge: 4 sprites (300x200, background #a9bac2, sheet mode, grid 1 shared, no palette lock, sheet 104x80)',
    );
    expect(result.stdout).toContain(`Wrote ${path.join('sheet-forge', 'sheet.png')}`);
    expect(result.stdout).toContain(
      `Wrote ${path.join('sheet-forge', 'sheet.json')} (phaser metadata)`,
    );
    expect(result.stdout).toContain(`Wrote ${path.join('sheet-forge', 'manifest.json')}`);
    expect(existsSync(path.join(outputDir, 'frames'))).toBe(false);

    const manifest = readManifest(outputDir);
    expect(manifest).toEqual({
      generator: { name: 'sprite-foundry', version: VERSION },
      source: { file: 'sheet.png', width: 300, height: 200 },
      mode: 'sheet',
      background: { inner: '#a9bac2', outer: '#7c8c9c', explicit: false },
      grid: { requested: 'auto', mode: 'shared', size: 1, detected: false },
      settings: DEFAULT_FORGE_OPTIONS,
      palette: null,
      stats: { extracted: 4, kept: 4, duplicates: 0, paletteColors: 0, sheetColors: 5, despeckled: 0, trimmedFrames: 0 },
      sheet: {
        file: 'sheet.png',
        width: 104,
        height: 80,
        columns: 2,
        rows: 2,
        cellWidth: 52,
        cellHeight: 40,
      },
      metadata: 'sheet.json',
      count: 4,
      sprites: EXPECTED_SHEET_SPRITES,
      duplicates: [],
    });

    const rawManifest = readFileSync(path.join(outputDir, 'manifest.json'), 'utf8');
    expect(rawManifest).toBe(`${JSON.stringify(manifest, null, 2)}\n`);

    const sheet = readPngFile(path.join(outputDir, 'sheet.png'));
    const expected = forgeSprites(makeAssetSheet());
    expect(sheet.width).toBe(104);
    expect(sheet.height).toBe(80);
    expect(Array.from(sheet.data)).toEqual(Array.from(expected.sheet.data));
    expect(getPixel(sheet, 0, 0)).toEqual(BLUE);
    expect(getPixel(sheet, 4, 44)).toEqual(CLEAR);
    expect(getPixel(sheet, 52 + 42, 40 + 2)).toEqual(ORANGE);

    const rawMetadata = readFileSync(path.join(outputDir, 'sheet.json'), 'utf8');
    expect(rawMetadata).toBe(`${JSON.stringify(expected.metadata, null, 2)}\n`);
    const metadata = JSON.parse(rawMetadata) as {
      frames: Record<string, unknown>;
      meta: Record<string, unknown>;
    };
    expect(metadata.meta).toEqual({
      app: 'sprite-foundry',
      version: VERSION,
      image: 'sheet.png',
      format: 'RGBA8888',
      size: { w: 104, h: 80 },
      scale: 1,
    });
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

    // The input image is left untouched.
    expect(readPngFile(path.join(dir, 'sheet.png')).width).toBe(300);
  });

  it('prints a pure JSON summary with absolute output paths', async () => {
    writeInput(dir, 'sheet.png', makeAssetSheet());
    const result = await run(['sheet.png', '-o', 'out', '--json'], dir);
    expect(result.code).toBe(0);
    expect(result.stderr).toBe('');
    expect(result.stdout).not.toContain(' -> ');
    expect(result.stdout).not.toContain('Wrote ');

    const summary = JSON.parse(result.stdout) as ForgeSummary;
    expect(summary.ok).toBe(true);
    expect(summary.command).toBe('forge');
    expect(summary.outputs).toHaveLength(1);

    const outDir = path.join(dir, 'out');
    const sheetPath = path.join(outDir, 'sheet.png');
    const metadataPath = path.join(outDir, 'sheet.json');
    const manifestPath = path.join(outDir, 'manifest.json');
    const entry = summary.outputs[0]!;
    expect(entry.input).toBe(path.join(dir, 'sheet.png'));
    expect(entry.outputDir).toBe(outDir);
    expect(entry.sheet).toBe(sheetPath);
    expect(entry.metadata).toBe(metadataPath);
    expect(entry.manifest).toBe(manifestPath);
    expect(entry.framesDir).toBeNull();
    expect(entry.width).toBe(300);
    expect(entry.height).toBe(200);
    expect(entry.mode).toBe('sheet');
    expect(entry.background).toEqual({ inner: '#a9bac2', outer: '#7c8c9c', explicit: false });
    expect(entry.grid).toEqual({ requested: 'auto', mode: 'shared', size: 1, detected: false });
    expect(entry.palette).toBeNull();
    expect(entry.count).toBe(4);
    expect(entry.stats).toEqual({
      extracted: 4,
      kept: 4,
      duplicates: 0,
      paletteColors: 0,
      sheetColors: 5,
      despeckled: 0,
      trimmedFrames: 0,
    });
    expect(entry.layout).toEqual({
      width: 104,
      height: 80,
      columns: 2,
      rows: 2,
      cellWidth: 52,
      cellHeight: 40,
    });
    expect(entry.sprites).toEqual(EXPECTED_SHEET_SPRITES);
    expect(entry.duplicates).toEqual([]);

    expect(existsSync(sheetPath)).toBe(true);
    expect(existsSync(metadataPath)).toBe(true);
    expect(existsSync(manifestPath)).toBe(true);
    expect(readManifest(outDir).count).toBe(4);
  });

  it('writes per-frame PNGs with --frames', async () => {
    writeInput(dir, 'sheet.png', makeAssetSheet());
    const result = await run(['sheet.png', '-o', 'out', '--frames'], dir);
    expect(result.code).toBe(0);
    expect(result.stderr).toBe('');
    const outDir = path.join(dir, 'out');
    expect(result.stdout).toContain(
      `Wrote ${path.join('out', 'frames')}${path.sep} (4 frames)`,
    );

    const manifest = readManifest(outDir);
    expect(manifest.sprites.map((sprite) => sprite.file)).toEqual([
      'frames/sprite-001.png',
      'frames/sprite-002.png',
      'frames/sprite-003.png',
      'frames/sprite-004.png',
    ]);

    const first = readPngFile(path.join(outDir, 'frames', 'sprite-001.png'));
    expect([first.width, first.height]).toEqual([40, 32]);
    expect(getPixel(first, 0, 0)).toEqual(BLUE);
    const ring = readPngFile(path.join(outDir, 'frames', 'sprite-003.png'));
    expect([ring.width, ring.height]).toEqual([22, 22]);
    expect(getPixel(ring, 0, 0)).toEqual(INK);
    expect(getPixel(ring, 4, 4)).toEqual(CLEAR);
    const fourth = readPngFile(path.join(outDir, 'frames', 'sprite-004.png'));
    expect([fourth.width, fourth.height]).toEqual([52, 40]);
    expect(getPixel(fourth, 42, 2)).toEqual(ORANGE);
    expect(getPixel(fourth, 50, 38)).toEqual(CLEAR);

    // JSON summaries carry absolute frame paths; manifests keep POSIX paths.
    const jsonRun = await run(['sheet.png', '-o', 'frames-json', '--frames', '--json'], dir);
    expect(jsonRun.code).toBe(0);
    const summary = JSON.parse(jsonRun.stdout) as ForgeSummary;
    const framesOut = path.join(dir, 'frames-json');
    const entry = summary.outputs[0]!;
    expect(entry.framesDir).toBe(path.join(framesOut, 'frames'));
    expect(entry.sprites[0]?.file).toBe(
      path.join(framesOut, 'frames', 'sprite-001.png'),
    );
    expect(entry.sprites[3]?.file).toBe(
      path.join(framesOut, 'frames', 'sprite-004.png'),
    );
    expect(readManifest(framesOut).sprites[0]?.file).toBe('frames/sprite-001.png');
    expect(existsSync(path.join(framesOut, 'frames', 'sprite-004.png'))).toBe(true);
  });

  it('applies the full option set in a single pass', async () => {
    writeInput(dir, 'sheet.png', makeAssetSheet());
    const result = await run(
      [
        'sheet.png',
        '-o',
        'out',
        '--prefix',
        'item',
        '--palette',
        'pico8',
        '--despeckle',
        '--outline',
        '#141013',
        '--outline-expand',
        '--trim',
        '--align',
        'bottom-center',
        '--columns',
        '2',
        '--padding',
        '1',
        '--fps',
        '10',
        '--format',
        'godot',
      ],
      dir,
    );
    expect(result.code).toBe(0);
    expect(result.stderr).toBe('');
    expect(result.stdout).toContain(
      'sheet.png -> out: 4 sprites (300x200, background #a9bac2, sheet mode, grid 1 shared, palette pico8 (16 colors), sheet 109x85)',
    );
    expect(result.stdout).toContain(
      `Wrote ${path.join('out', 'sheet.json')} (godot metadata)`,
    );

    const outDir = path.join(dir, 'out');
    const manifest = readManifest(outDir);
    expect(manifest.settings).toEqual({
      ...DEFAULT_FORGE_OPTIONS,
      namePrefix: 'item',
      palette: 'pico8',
      despeckle: { minNeighbors: 1, connectivity: 8, passes: 1, alphaThreshold: 128 },
      outline: '#141013',
      outlineExpand: true,
      trim: true,
      align: 'bottom-center',
      columns: 2,
      padding: 1,
      fps: 10,
      format: 'godot',
    });
    expect(manifest.palette).toEqual({ name: 'pico8', colors: PICO8_COLORS });
    expect(manifest.sheet).toEqual({
      file: 'sheet.png',
      width: 109,
      height: 85,
      columns: 2,
      rows: 2,
      cellWidth: 54,
      cellHeight: 42,
    });
    expect(manifest.stats.extracted).toBe(4);
    expect(manifest.stats.kept).toBe(4);
    expect(manifest.stats.paletteColors).toBe(16);
    expect(manifest.stats.sheetColors).toBeLessThanOrEqual(17);
    expect(
      manifest.sprites.map((sprite) => [
        sprite.name,
        sprite.frame,
        sprite.snappedWidth,
        sprite.snappedHeight,
      ]),
    ).toEqual([
      ['item-001', { x: 0, y: 0, width: 54, height: 42 }, 40, 32],
      ['item-002', { x: 55, y: 0, width: 54, height: 42 }, 48, 36],
      ['item-003', { x: 0, y: 43, width: 54, height: 42 }, 22, 22],
      ['item-004', { x: 55, y: 43, width: 54, height: 42 }, 52, 40],
    ]);

    const sheet = readPngFile(path.join(outDir, 'sheet.png'));
    expect([sheet.width, sheet.height]).toEqual([109, 85]);
    // Both the palette-locked interior and the later outline are present.
    expect(getPixel(sheet, 6, 9)).toEqual(OUTLINE_RGBA);
    const palette = new Set(manifest.palette?.colors ?? []);
    const interior = getPixel(sheet, 7, 9);
    expect(interior[3]).toBe(255);
    const interiorHex = `#${interior
      .slice(0, 3)
      .map((channel) => channel.toString(16).padStart(2, '0'))
      .join('')}`;
    expect(palette.has(interiorHex), interiorHex).toBe(true);
    for (const color of opaqueColors(sheet)) {
      expect(color === OUTLINE_HEX || palette.has(color), color).toBe(true);
    }

    const metadata = JSON.parse(readFileSync(path.join(outDir, 'sheet.json'), 'utf8')) as {
      texture: string;
      format: string;
      size: { width: number; height: number };
      frames: Array<{
        index: number;
        name: string;
        region: { x: number; y: number; width: number; height: number };
        duration: number;
      }>;
      animations: unknown;
      meta: Record<string, unknown>;
    };
    expect(metadata.texture).toBe('sheet.png');
    expect(metadata.format).toBe('RGBA8888');
    expect(metadata.size).toEqual({ width: 109, height: 85 });
    expect(metadata.frames.map((frame) => [frame.index, frame.name, frame.region])).toEqual([
      [0, 'item-001', { x: 0, y: 0, width: 54, height: 42 }],
      [1, 'item-002', { x: 55, y: 0, width: 54, height: 42 }],
      [2, 'item-003', { x: 0, y: 43, width: 54, height: 42 }],
      [3, 'item-004', { x: 55, y: 43, width: 54, height: 42 }],
    ]);
    expect(metadata.frames.every((frame) => frame.duration === 0.1)).toBe(true);
    expect(metadata.animations).toEqual([
      { name: 'default', frames: [0, 1, 2, 3], loop: true },
    ]);
    expect(metadata.meta).toEqual({ app: 'sprite-foundry', version: VERSION });
  });

  it('builds a shared Median-Cut palette with --colors and forces a fixed grid with --grid', async () => {
    writeInput(dir, 'sheet.png', makeAssetSheet());
    const result = await run(['sheet.png', '-o', 'out', '--colors', '8', '--grid', '4'], dir);
    expect(result.code).toBe(0);
    expect(result.stderr).toBe('');
    expect(result.stdout).toContain(
      'sheet.png -> out: 4 sprites (300x200, background #a9bac2, sheet mode, grid 4 fixed, palette median-cut (5 colors), sheet 26x20)',
    );

    const outDir = path.join(dir, 'out');
    const manifest = readManifest(outDir);
    expect(manifest.settings.colors).toBe(8);
    expect(manifest.settings.grid).toBe(4);
    expect(manifest.settings.palette).toBeNull();
    expect(manifest.grid).toEqual({ requested: 4, mode: 'fixed', size: 4, detected: false });
    expect(manifest.palette?.name).toBe('median-cut');
    expect([...(manifest.palette?.colors ?? [])].sort()).toEqual([
      '#242c34',
      '#2e60a8',
      '#784696',
      '#b2404a',
      '#eb8c28',
    ]);
    expect(manifest.stats.paletteColors).toBe(5);
    expect(manifest.stats.sheetColors).toBe(5);
    expect(manifest.sheet).toEqual({
      file: 'sheet.png',
      width: 26,
      height: 20,
      columns: 2,
      rows: 2,
      cellWidth: 13,
      cellHeight: 10,
    });
    expect(
      manifest.sprites.map((sprite) => [
        sprite.grid,
        sprite.snappedWidth,
        sprite.snappedHeight,
        sprite.frame,
      ]),
    ).toEqual([
      [4, 10, 8, { x: 0, y: 0, width: 10, height: 8 }],
      [4, 12, 9, { x: 13, y: 0, width: 12, height: 9 }],
      [4, 6, 6, { x: 0, y: 10, width: 6, height: 6 }],
      [4, 13, 10, { x: 13, y: 10, width: 13, height: 10 }],
    ]);

    const sheet = readPngFile(path.join(outDir, 'sheet.png'));
    expect(opaqueColors(sheet)).toEqual([
      '#242c34',
      '#2e60a8',
      '#784696',
      '#b2404a',
      '#eb8c28',
    ]);
    expect(getPixel(sheet, 0, 0)).toEqual(BLUE);
    expect(getPixel(sheet, 13 + 11, 10 + 1)).toEqual(ORANGE);
  });

  it('loads a palette file and maps colors with the perceptual metric', async () => {
    writeInput(dir, 'sheet.png', makeAssetSheet());
    writeFileSync(path.join(dir, 'palette.hex'), '#000000\n#ffffff\n', 'utf8');
    const result = await run(
      ['sheet.png', '-o', 'out', '--palette', 'palette.hex', '--metric', 'perceptual'],
      dir,
    );
    expect(result.code).toBe(0);
    expect(result.stderr).toBe('');
    expect(result.stdout).toContain('grid 1 shared, palette palette (2 colors), sheet 104x80)');

    const outDir = path.join(dir, 'out');
    const manifest = readManifest(outDir);
    expect(manifest.palette).toEqual({ name: 'palette', colors: ['#000000', '#ffffff'] });
    expect(manifest.settings.palette).toBe('palette');
    expect(manifest.settings.metric).toBe('perceptual');
    expect(manifest.stats.paletteColors).toBe(2);
    expect(manifest.stats.sheetColors).toBe(2);
    expect(opaqueColors(readPngFile(path.join(outDir, 'sheet.png')))).toEqual([
      '#000000',
      '#ffffff',
    ]);
  });

  it('loads JASC .pal palette files and resolves modern built-in palette names', async () => {
    writeInput(dir, 'sheet.png', makeAssetSheet());
    writeFileSync(path.join(dir, 'jasc.pal'), 'JASC-PAL\n0100\n2\n0 0 0\n255 255 255\n', 'utf8');
    const jasc = await run(['sheet.png', '-o', 'out-pal', '--palette', 'jasc.pal'], dir);
    expect(jasc.code).toBe(0);
    expect(jasc.stderr).toBe('');
    expect(jasc.stdout).toContain('grid 1 shared, palette jasc (2 colors), sheet 104x80)');
    const jascDir = path.join(dir, 'out-pal');
    const jascManifest = readManifest(jascDir);
    expect(jascManifest.palette).toEqual({ name: 'jasc', colors: ['#000000', '#ffffff'] });
    expect(jascManifest.settings.palette).toBe('jasc');
    expect(jascManifest.stats.sheetColors).toBe(2);
    expect(opaqueColors(readPngFile(path.join(jascDir, 'sheet.png')))).toEqual([
      '#000000',
      '#ffffff',
    ]);

    const steam = await run(['sheet.png', '-o', 'out-steam', '--palette', 'STEAM LORDS'], dir);
    expect(steam.code).toBe(0);
    expect(steam.stderr).toBe('');
    expect(steam.stdout).toContain(
      'grid 1 shared, palette steam-lords (16 colors), sheet 104x80)',
    );
    const steamManifest = readManifest(path.join(dir, 'out-steam'));
    expect(steamManifest.palette?.name).toBe('steam-lords');
    expect(steamManifest.palette?.colors).toHaveLength(16);
    expect(steamManifest.settings.palette).toBe('steam-lords');
  });

  it('reports cleanup counts for --despeckle and --trim', async () => {
    writeInput(dir, 'speckled.png', makeSpeckledSheet());
    const despeckled = await run(['speckled.png', '-o', 'clean', '--despeckle', '--trim'], dir);
    expect(despeckled.code).toBe(0);
    expect(despeckled.stderr).toBe('');
    expect(despeckled.stdout).toContain(
      'speckled.png -> clean: 2 sprites (300x200, background #a9bac2, sheet mode, grid 1 shared, no palette lock, sheet 80x32, 1 despeckled)',
    );
    const cleanDir = path.join(dir, 'clean');
    const cleanManifest = readManifest(cleanDir);
    expect(cleanManifest.settings).toEqual({
      ...DEFAULT_FORGE_OPTIONS,
      despeckle: { minNeighbors: 1, connectivity: 8, passes: 1, alphaThreshold: 128 },
      trim: true,
    });
    expect(cleanManifest.stats).toEqual({
      extracted: 2,
      kept: 2,
      duplicates: 0,
      paletteColors: 0,
      sheetColors: 2,
      despeckled: 1,
      trimmedFrames: 0,
    });
    expect(cleanManifest.sprites[0]).toMatchObject({ despeckled: 1, trimmed: false, colors: 1 });
    expect(cleanManifest.sprites[1]).toMatchObject({ despeckled: 0, trimmed: false, colors: 1 });

    writeInput(dir, 'flagpole.png', makeFlagpoleSheet());
    const trimmed = await run(
      ['flagpole.png', '-o', 'trimmed', '--grid', '4', '--trim', '--trim-padding', '1'],
      dir,
    );
    expect(trimmed.code).toBe(0);
    expect(trimmed.stderr).toBe('');
    expect(trimmed.stdout).toContain(
      'flagpole.png -> trimmed: 1 sprite (300x200, background #a9bac2, sheet mode, grid 4 fixed, no palette lock, sheet 5x2, 1 trimmed)',
    );
    const trimmedDir = path.join(dir, 'trimmed');
    const trimManifest = readManifest(trimmedDir);
    expect(trimManifest.settings).toEqual({
      ...DEFAULT_FORGE_OPTIONS,
      grid: 4,
      trim: true,
      trimPadding: 1,
    });
    expect(trimManifest.stats).toEqual({
      extracted: 1,
      kept: 1,
      duplicates: 0,
      paletteColors: 0,
      sheetColors: 1,
      despeckled: 0,
      trimmedFrames: 1,
    });
    expect(trimManifest.sprites).toEqual([
      {
        name: 'sprite-001',
        file: null,
        source: { x: 40, y: 108, width: 20, height: 16 },
        area: 92,
        parts: 1,
        grid: 4,
        gridDetected: false,
        snappedWidth: 5,
        snappedHeight: 4,
        despeckled: 0,
        trimmed: true,
        frame: { x: 0, y: 0, width: 5, height: 2 },
        colors: 1,
      },
    ]);
    const trimmedSheet = readPngFile(path.join(trimmedDir, 'sheet.png'));
    expect([trimmedSheet.width, trimmedSheet.height]).toEqual([5, 2]);
    expect(getPixel(trimmedSheet, 0, 0)).toEqual(CLEAR);
    expect(getPixel(trimmedSheet, 0, 1)).toEqual(GREEN);
    expect(getPixel(trimmedSheet, 4, 1)).toEqual(GREEN);
  });

  it('detects a separate grid per sprite with --per-sprite-grid', async () => {
    writeInput(dir, 'scaled.png', makeScaledSheet());
    const result = await run(['scaled.png', '-o', 'out', '--per-sprite-grid'], dir);
    expect(result.code).toBe(0);
    expect(result.stderr).toBe('');
    expect(result.stdout).toContain(
      'scaled.png -> out: 3 sprites (300x200, background #a9bac2, sheet mode, grid per-sprite, no palette lock, sheet 40x40)',
    );

    const outDir = path.join(dir, 'out');
    const manifest = readManifest(outDir);
    expect(manifest.grid).toEqual({
      requested: 'auto',
      mode: 'per-sprite',
      size: null,
      detected: true,
    });
    expect(manifest.settings.perSpriteGrid).toBe(true);
    expect(
      manifest.sprites.map((sprite) => [sprite.grid, sprite.gridDetected, sprite.frame]),
    ).toEqual([
      [4, true, { x: 0, y: 0, width: 8, height: 8 }],
      [4, true, { x: 20, y: 0, width: 10, height: 8 }],
      [1, false, { x: 0, y: 20, width: 20, height: 20 }],
    ]);

    const sheet = readPngFile(path.join(outDir, 'sheet.png'));
    expect([sheet.width, sheet.height]).toEqual([40, 40]);
    expect(getPixel(sheet, 0, 20)).toEqual(PINK);
    expect(getPixel(sheet, 20, 20)).toEqual(CLEAR);
  });

  it('switches between sheet and scene pipelines with --scene and --no-scene', async () => {
    writeInput(dir, 'scene.png', makeScene());
    writeInput(dir, 'sheet.png', makeAssetSheet());

    const auto = await run(['scene.png', '-o', 'scene-out', '--json'], dir);
    expect(auto.code).toBe(0);
    expect(auto.stderr).toBe('');
    const summary = JSON.parse(auto.stdout) as ForgeSummary;
    const entry = summary.outputs[0]!;
    expect(entry.mode).toBe('scene');
    expect(entry.count).toBe(3);
    expect(entry.stats).toMatchObject({ extracted: 3, kept: 3, duplicates: 0, paletteColors: 0 });
    expect(entry.background).toEqual({ inner: '#74bcfa', outer: '#64b4fa', explicit: false });
    expect(entry.grid).toEqual({ requested: 'auto', mode: 'shared', size: 1, detected: false });
    expect(entry.layout).toEqual({
      width: 180,
      height: 168,
      columns: 2,
      rows: 2,
      cellWidth: 90,
      cellHeight: 84,
    });
    expect(entry.sprites.map((sprite) => [sprite.name, sprite.source, sprite.frame])).toEqual([
      ['sprite-001', { x: 236, y: 18, width: 36, height: 14 }, { x: 0, y: 0, width: 36, height: 14 }],
      ['sprite-002', { x: 21, y: 97, width: 90, height: 84 }, { x: 90, y: 0, width: 90, height: 84 }],
      ['sprite-003', { x: 136, y: 105, width: 89, height: 79 }, { x: 0, y: 84, width: 89, height: 79 }],
    ]);

    const autoManifest = readManifest(path.join(dir, 'scene-out'));
    expect(autoManifest.mode).toBe('scene');
    expect(autoManifest.settings.scene).toBe('auto');
    expect(autoManifest.background).toEqual({
      inner: '#74bcfa',
      outer: '#64b4fa',
      explicit: false,
    });
    const sceneSheet = readPngFile(path.join(dir, 'scene-out', 'sheet.png'));
    expect(getPixel(sceneSheet, 0, 0)).toEqual([244, 248, 252, 255]);
    // Building cutouts only keep the object pixels; the surrounding backdrop is clear.
    expect(getPixel(sceneSheet, 90, 0)).toEqual(CLEAR);
    expect(getPixel(sceneSheet, 90 + 15, 15)).toEqual([35, 28, 22, 255]);
    expect(getPixel(sceneSheet, 90 + 17, 17)).toEqual([205, 150, 90, 255]);
    expect(getPixel(sceneSheet, 0, 84)).toEqual(CLEAR);
    expect(getPixel(sceneSheet, 14, 84 + 15)).toEqual([35, 28, 22, 255]);
    expect(getPixel(sceneSheet, 16, 84 + 17)).toEqual([150, 170, 200, 255]);

    const logged = await run(['scene.png', '-o', 'scene-log'], dir);
    expect(logged.code).toBe(0);
    expect(logged.stderr).toBe('');
    expect(logged.stdout).toContain(
      'scene.png -> scene-log: 3 sprites (320x200, background #74bcfa, scene mode, grid 1 shared, no palette lock, sheet 180x168)',
    );

    const off = await run(['scene.png', '-o', 'scene-off', '--no-scene'], dir);
    expect(off.code).toBe(0);
    expect(off.stderr).toBe('');
    expect(off.stdout).toContain('scene.png -> scene-off: 4 sprites (320x200,');
    expect(off.stdout).not.toContain('scene mode');
    const offManifest = readManifest(path.join(dir, 'scene-off'));
    expect(offManifest.mode).toBe('sheet');
    expect(offManifest.settings.scene).toBe('off');
    expect(offManifest.stats.extracted).toBe(4);
    expect(offManifest.count).toBe(4);

    const forced = await run(['sheet.png', '-o', 'forced', '--scene'], dir);
    expect(forced.code).toBe(0);
    expect(forced.stderr).toBe('');
    expect(forced.stdout).toContain('sheet.png -> forced: 1 sprite (300x200,');
    expect(forced.stdout).toContain('scene mode');
    const forcedManifest = readManifest(path.join(dir, 'forced'));
    expect(forcedManifest.mode).toBe('scene');
    expect(forcedManifest.settings.scene).toBe('force');
    expect(forcedManifest.count).toBe(1);

    const sheetRun = await run(['sheet.png', '-o', 'sheet-default'], dir);
    expect(sheetRun.code).toBe(0);
    expect(readManifest(path.join(dir, 'sheet-default')).mode).toBe('sheet');
  });

  it('accepts an explicit --background color', async () => {
    writeInput(dir, 'sheet.png', makeAssetSheet());
    const result = await run(['sheet.png', '-o', 'out', '--background', '#A9BAC2'], dir);
    expect(result.code).toBe(0);
    expect(result.stderr).toBe('');
    expect(result.stdout).toContain(
      'sheet.png -> out: 4 sprites (300x200, background #a9bac2 explicit, sheet mode, grid 1 shared, no palette lock, sheet 104x80)',
    );

    const outDir = path.join(dir, 'out');
    const manifest = readManifest(outDir);
    expect(manifest.background).toEqual({ inner: '#a9bac2', outer: '#a9bac2', explicit: true });
    expect(manifest.settings.background).toBe('#a9bac2');
    expect(manifest.count).toBe(4);
    expect(manifest.stats.extracted).toBe(4);
    expect(manifest.stats.sheetColors).toBe(5);
    expect(manifest.sprites[2]).toMatchObject({
      name: 'sprite-003',
      area: 288,
      parts: 1,
      snappedWidth: 22,
      snappedHeight: 22,
      colors: 1,
    });
    const sheet = readPngFile(path.join(outDir, 'sheet.png'));
    expect(getPixel(sheet, 4, 44)).toEqual(CLEAR);
    expect(getPixel(sheet, 0, 40)).toEqual(INK);
  });

  it('maps --group, --no-lines, --no-text, and --no-pockets into manifest settings', async () => {
    writeInput(dir, 'sheet.png', makeAssetSheet());
    const result = await run(
      [
        'sheet.png',
        '-o',
        'out',
        '--prefix',
        'hero',
        '--group',
        'none',
        '--no-lines',
        '--no-text',
        '--no-pockets',
      ],
      dir,
    );
    expect(result.code).toBe(0);
    expect(result.stderr).toBe('');
    const manifest = readManifest(path.join(dir, 'out'));
    expect(manifest.settings).toEqual({
      ...DEFAULT_FORGE_OPTIONS,
      namePrefix: 'hero',
      group: 'none',
      removeLines: false,
      removeText: false,
      removePockets: false,
    });
    expect(manifest.count).toBe(manifest.sprites.length);
    expect(manifest.count).toBeGreaterThanOrEqual(4);
    expect(manifest.sprites.every((sprite) => sprite.name.startsWith('hero-'))).toBe(true);
    expect(manifest.sprites[0]?.name).toBe('hero-001');
  });

  it('expands directories and globs, sorts inputs naturally, and writes batch output', async () => {
    const sheets = ensureDir(path.join(dir, 'sheets'));
    writePngFile(path.join(sheets, 'sheet-10.png'), makeAssetSheet());
    writePngFile(path.join(sheets, 'sheet-2.png'), makeAssetSheet());
    writeFileSync(path.join(sheets, 'notes.txt'), 'not an image');
    const nested = ensureDir(path.join(sheets, 'nested'));
    writePngFile(path.join(nested, 'extra.png'), makeAssetSheet());

    // A directory input with several PNGs becomes a batch and requires -o.
    const noOutput = await run(['sheets'], dir);
    expect(noOutput.code).toBe(1);
    expect(noOutput.stdout).toBe('');
    expect(noOutput.stderr).toBe(
      'sprite-foundry: error: An output directory is required for multiple inputs (use -o <dir>).\n',
    );

    const batch = await run(['sheets', '-o', 'out', '--json'], dir);
    expect(batch.code).toBe(0);
    expect(batch.stderr).toBe('');
    const batchSummary = JSON.parse(batch.stdout) as ForgeSummary;
    expect(batchSummary.outputs.map((entry) => path.basename(entry.input))).toEqual([
      'sheet-2.png',
      'sheet-10.png',
    ]);
    expect(batchSummary.outputs.map((entry) => path.basename(entry.outputDir))).toEqual([
      'sheet-2-forge',
      'sheet-10-forge',
    ]);
    for (const entry of batchSummary.outputs) {
      expect(entry.input).toBe(path.join(sheets, path.basename(entry.input)));
      expect(entry.outputDir).toBe(path.join(dir, 'out', path.basename(entry.outputDir)));
      expect(entry.sheet).toBe(path.join(entry.outputDir, 'sheet.png'));
      expect(entry.metadata).toBe(path.join(entry.outputDir, 'sheet.json'));
      expect(entry.manifest).toBe(path.join(entry.outputDir, 'manifest.json'));
      expect(entry.count).toBe(4);
      expect(existsSync(entry.sheet)).toBe(true);
      expect(existsSync(entry.metadata)).toBe(true);
      expect(existsSync(entry.manifest)).toBe(true);
      expect(readManifest(entry.outputDir).count).toBe(4);
    }

    const glob = await run(['sheets/*.png', '-o', 'glob-out', '--json'], dir);
    expect(glob.code).toBe(0);
    expect(glob.stderr).toBe('');
    const globSummary = JSON.parse(glob.stdout) as ForgeSummary;
    expect(globSummary.outputs.map((entry) => path.basename(entry.input))).toEqual([
      'sheet-2.png',
      'sheet-10.png',
    ]);

    const deep = await run(['sheets/**/*.png', '-o', 'deep-out', '--json'], dir);
    expect(deep.code).toBe(0);
    expect(deep.stderr).toBe('');
    const deepSummary = JSON.parse(deep.stdout) as ForgeSummary;
    expect(deepSummary.outputs.map((entry) => path.basename(entry.input))).toEqual([
      'extra.png',
      'sheet-2.png',
      'sheet-10.png',
    ]);
    expect(deepSummary.outputs.map((entry) => path.basename(entry.outputDir))).toEqual([
      'extra-forge',
      'sheet-2-forge',
      'sheet-10-forge',
    ]);

    const dup1 = ensureDir(path.join(dir, 'dup1'));
    const dup2 = ensureDir(path.join(dir, 'dup2'));
    writePngFile(path.join(dup1, 'same.png'), makeAssetSheet());
    writePngFile(path.join(dup2, 'same.png'), makeAssetSheet());
    const collision = await run(['dup1', 'dup2', '-o', 'dup-out'], dir);
    expect(collision.code).toBe(1);
    expect(collision.stdout).toBe('');
    expect(collision.stderr).toBe(
      'sprite-foundry: error: Multiple inputs map to the same output directory "same-forge". Rename the inputs or forge them separately.\n',
    );
  });

  it('treats repeated inputs once and a single-PNG directory as one job', async () => {
    writeInput(dir, 'sheet.png', makeAssetSheet());
    const repeated = await run(['sheet.png', './sheet.png', '-o', 'out'], dir);
    expect(repeated.code).toBe(0);
    expect(repeated.stderr).toBe('');
    expect(repeated.stdout).toContain('sheet.png -> out: 4 sprites (300x200,');
    expect(existsSync(path.join(dir, 'out', 'manifest.json'))).toBe(true);
    expect(existsSync(path.join(dir, 'out', 'sheet-forge'))).toBe(false);

    const solo = ensureDir(path.join(dir, 'solo'));
    writePngFile(path.join(solo, 'only.png'), makeAssetSheet());
    const single = await run(['solo'], dir);
    expect(single.code).toBe(0);
    expect(single.stderr).toBe('');
    expect(single.stdout).toContain(
      `${path.join('solo', 'only.png')} -> ${path.join('solo', 'only-forge')}: 4 sprites (300x200,`,
    );
    expect(readManifest(path.join(solo, 'only-forge')).source.file).toBe('only.png');
  });

  it('rejects invalid option values before reading inputs', async () => {
    const invalidCases: Array<[string[], string]> = [
      [
        ['--prefix', 'bad prefix'],
        'Invalid --prefix "bad prefix": expected letters, digits, "_" or "-", starting with a letter or digit.',
      ],
      [
        ['--background', 'teal'],
        'Invalid --background "teal": expected a hex color such as "#a9bac2".',
      ],
      [
        ['--outline', 'nope'],
        'Invalid --outline "nope": expected a hex color such as "#141013".',
      ],
      [
        ['--inner-tolerance', 'abc'],
        'Invalid --inner-tolerance "abc": expected a number >= 0.',
      ],
      [
        ['--outer-tolerance', '1e2'],
        'Invalid --outer-tolerance "1e2": expected a number >= 0.',
      ],
      [['--min-area', '1.5'], 'Invalid --min-area "1.5": expected an integer >= 0.'],
      [
        ['--group', 'bogus'],
        'Invalid --group "bogus": expected one of satellite, bbox, gap, none.',
      ],
      [['--grid', '0'], 'Invalid --grid "0": expected an integer >= 1.'],
      [['--grid', 'abc'], 'Invalid --grid "abc": expected an integer >= 1.'],
      [['--mode', 'median'], 'Invalid --mode "median": expected majority or center.'],
      [
        ['--alpha-threshold', '256'],
        'Invalid --alpha-threshold "256": expected an integer between 0 and 255.',
      ],
      [['--colors', '0'], 'Invalid --colors "0": expected an integer between 1 and 65536.'],
      [
        ['--metric', 'manhattan'],
        'Invalid --metric "manhattan": expected euclidean or perceptual.',
      ],
      [['--outline-mode', '6'], 'Invalid --outline-mode "6": expected 4 or 8.'],
      [['--scale', '0'], 'Invalid --scale "0": expected an integer >= 1.'],
      [['--align', 'top'], 'Invalid --align "top": expected one of none, bottom-center.'],
      [['--columns', '0'], 'Invalid --columns "0": expected an integer >= 1.'],
      [['--padding', '1.5'], 'Invalid --padding "1.5": expected an integer >= 0.'],
      [['--trim', '--trim-padding', '1.5'], 'Invalid --trim-padding "1.5": expected an integer >= 0.'],
      [['--trim', '--trim-padding', 'abc'], 'Invalid --trim-padding "abc": expected an integer >= 0.'],
      [['--fps', '0'], 'Invalid --fps "0": expected a number > 0.'],
      [['--fps', 'abc'], 'Invalid --fps "abc": expected a number > 0.'],
      [
        ['--format', 'tiled'],
        'Invalid --format "tiled": expected one of phaser, godot, aseprite, unity.',
      ],
      [
        ['--palette', ''],
        'Invalid --palette "": expected a palette name or a .hex/.gpl/.pal file path.',
      ],
    ];

    for (const [args, message] of invalidCases) {
      const result = await run(['sheet.png', ...args], dir);
      expect(result.code, args.join(' ')).toBe(1);
      expect(result.stdout, args.join(' ')).toBe('');
      expect(result.stderr, args.join(' ')).toBe(`sprite-foundry: error: ${message}\n`);
    }

    // Cross-option conflicts surface from the forge options resolver.
    writeInput(dir, 'sheet.png', makeAssetSheet());
    const conflicts: Array<[string[], string]> = [
      [
        ['--palette', 'pico8', '--colors', '8'],
        'Specify either "colors" or "palette", not both.',
      ],
      [
        ['--grid', '4', '--per-sprite-grid'],
        'Specify either a fixed grid size or perSpriteGrid, not both.',
      ],
      [['--trim-padding', '2'], '--trim-padding requires --trim.'],
    ];
    for (const [args, message] of conflicts) {
      const result = await run(['sheet.png', ...args], dir);
      expect(result.code, args.join(' ')).toBe(1);
      expect(result.stdout, args.join(' ')).toBe('');
      expect(result.stderr, args.join(' ')).toBe(`sprite-foundry: error: ${message}\n`);
    }

    const unknownPalette = await run(['sheet.png', '--palette', 'no-such-palette'], dir);
    expect(unknownPalette.code).toBe(1);
    expect(unknownPalette.stdout).toBe('');
    expect(unknownPalette.stderr).toContain(
      'sprite-foundry: error: Unknown palette "no-such-palette".',
    );
  });

  it('reports input, output, and pipeline errors with exit code 1', async () => {
    writeInput(dir, 'sheet.png', makeAssetSheet());
    writeInput(dir, 'blank.png', makeImage(64, 64, BG));
    writeFileSync(path.join(dir, 'notes.txt'), 'not an image');
    writeFileSync(path.join(dir, 'bad.png'), 'not a png');
    ensureDir(path.join(dir, 'empty'));

    const cases: Array<[string[], string | RegExp]> = [
      [['missing.png'], 'Input file or directory not found: "missing.png".'],
      [['notes.txt'], 'Unsupported input "notes.txt": sprite-foundry accepts PNG files only.'],
      [['empty'], 'No PNG files found in directory "empty".'],
      [['none/*.png'], 'No PNG files matched pattern "none/*.png".'],
      [[''], 'Input path must not be empty.'],
      [['sheet.png', '-o', 'out.png'], 'Output must be a directory (received "out.png").'],
      [['sheet.png', '-o', 'notes.txt'], 'Output must be a directory (received "notes.txt").'],
      [['blank.png'], 'No sprites were extracted from the input image.'],
      [
        ['sheet.png', '-o', 'out', '--columns', '9'],
        'columns (9) cannot exceed the number of frames (4).',
      ],
      [['bad.png'], /^sprite-foundry: error: Failed to read PNG file ".+bad\.png"/],
    ];

    for (const [args, message] of cases) {
      const result = await run(args, dir);
      expect(result.code, args.join(' ')).toBe(1);
      expect(result.stdout, args.join(' ')).toBe('');
      if (typeof message === 'string') {
        expect(result.stderr, args.join(' ')).toBe(`sprite-foundry: error: ${message}\n`);
      } else {
        expect(result.stderr, args.join(' ')).toMatch(message);
      }
    }
    expect(existsSync(path.join(dir, 'bad-forge'))).toBe(false);
    expect(existsSync(path.join(dir, 'blank-forge'))).toBe(false);

    // The default output folder already exists as a file.
    writeInput(dir, 'taken.png', makeAssetSheet());
    writeFileSync(path.join(dir, 'taken-forge'), 'occupied');
    const occupied = await run(['taken.png'], dir);
    expect(occupied.code).toBe(1);
    expect(occupied.stdout).toBe('');
    expect(occupied.stderr).toBe(
      'sprite-foundry: error: Output path "taken-forge" exists and is not a directory.\n',
    );

    // Commander argument and syntax errors.
    const missingInput = await run([], dir);
    expect(missingInput.code).toBe(1);
    expect(missingInput.stdout).toBe('');
    expect(missingInput.stderr).toContain('missing required argument');

    const unknownOption = await run(['--bogus'], dir);
    expect(unknownOption.code).toBe(1);
    expect(unknownOption.stderr).toContain('unknown option');

    const missingValue = await run(['sheet.png', '-o'], dir);
    expect(missingValue.code).toBe(1);
    expect(missingValue.stderr).toContain('argument missing');

    // Errors are emitted as JSON on stdout when --json is present.
    const missing = await run(['missing.png', '--json'], dir);
    expect(missing.code).toBe(1);
    expect(missing.stderr).toBe('');
    expect(JSON.parse(missing.stdout)).toEqual({
      ok: false,
      error: 'Input file or directory not found: "missing.png".',
    });

    const invalidOption = await run(['sheet.png', '--group', 'bogus', '--json'], dir);
    expect(invalidOption.code).toBe(1);
    expect(invalidOption.stderr).toBe('');
    expect(JSON.parse(invalidOption.stdout)).toEqual({
      ok: false,
      error: 'Invalid --group "bogus": expected one of satellite, bbox, gap, none.',
    });

    const badOutput = await run(['sheet.png', '-o', 'notes.txt', '--json'], dir);
    expect(badOutput.code).toBe(1);
    expect(badOutput.stderr).toBe('');
    expect(JSON.parse(badOutput.stdout)).toEqual({
      ok: false,
      error: 'Output must be a directory (received "notes.txt").',
    });
  });
});
