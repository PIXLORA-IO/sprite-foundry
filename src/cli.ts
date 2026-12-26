#!/usr/bin/env node
import { Command, CommanderError } from 'commander';
import { existsSync, mkdirSync, readdirSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import type { Dirent } from 'node:fs';
import path from 'node:path';
import {
  BUILTIN_PALETTE_NAMES,
  METADATA_FORMATS,
  formatHexColor,
  isMetadataFormat,
  parseHexColor,
} from 'pixel-snap';
import type { MetadataFormat, OutlineMode } from 'pixel-snap';
import { GROUP_MODES } from 'sprite-lift';
import type { GroupMode, SceneMode } from 'sprite-lift';
import { ALIGN_MODES, VERSION, forgeSprites, readPngFile, writePngFile } from './index';
import type {
  AlignMode,
  ExtractMode,
  ForgeGridInfo,
  ForgeOptions,
  ForgeSheetInfo,
  ForgeStats,
  GridRequest,
  Rect,
  ResolvedForgeOptions,
  SnapMode,
} from './index';

export interface CliIO {
  writeStdout?: (chunk: string) => void;
  writeStderr?: (chunk: string) => void;
  cwd?: string;
}

export interface ManifestBackground {
  inner: string;
  outer: string;
  explicit: boolean;
}

export type ManifestSettings = Omit<ResolvedForgeOptions, 'palette'> & {
  palette: string | null;
};

export interface ManifestPalette {
  name: string;
  colors: string[];
}

export interface ManifestSprite {
  name: string;
  file: string | null;
  source: Rect;
  area: number;
  parts: number;
  grid: number;
  gridDetected: boolean;
  snappedWidth: number;
  snappedHeight: number;
  despeckled: number;
  trimmed: boolean;
  frame: Rect;
  colors: number;
}

export interface ManifestDuplicate {
  name: string;
  duplicateOf: string;
  source: Rect;
}

export interface ForgeManifest {
  generator: { name: 'sprite-foundry'; version: string };
  source: { file: string; width: number; height: number };
  mode: ExtractMode;
  background: ManifestBackground;
  grid: ForgeGridInfo;
  settings: ManifestSettings;
  palette: ManifestPalette | null;
  stats: ForgeStats;
  sheet: { file: string } & ForgeSheetInfo;
  metadata: string;
  count: number;
  sprites: ManifestSprite[];
  duplicates: ManifestDuplicate[];
}

export interface ForgeOutputSummary {
  input: string;
  outputDir: string;
  sheet: string;
  metadata: string;
  manifest: string;
  framesDir: string | null;
  width: number;
  height: number;
  mode: ExtractMode;
  background: ManifestBackground;
  grid: ForgeGridInfo;
  palette: ManifestPalette | null;
  count: number;
  stats: ForgeStats;
  layout: ForgeSheetInfo;
  sprites: ManifestSprite[];
  duplicates: ManifestDuplicate[];
}

export interface ForgeSummary {
  ok: true;
  command: 'forge';
  outputs: ForgeOutputSummary[];
}

interface CommandOptions {
  output?: string;
  prefix: string;
  background?: string;
  scene?: boolean;
  innerTolerance: string;
  outerTolerance: string;
  minArea: string;
  group: string;
  lines: boolean;
  text: boolean;
  pockets: boolean;
  grid: string;
  perSpriteGrid: boolean;
  mode: string;
  alphaThreshold: string;
  despeckle: boolean;
  colors?: string;
  palette?: string;
  metric: string;
  outline?: string;
  outlineMode: string;
  outlineExpand: boolean;
  trim: boolean;
  trimPadding?: string;
  scale: string;
  align: string;
  dedupe: boolean;
  columns?: string;
  padding: string;
  fps?: string;
  format: string;
  frames: boolean;
  json: boolean;
}

interface RunContext {
  cwd: string;
  log: (message: string) => void;
}

const PREFIX_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function normalizeKey(filePath: string): string {
  const resolved = path.resolve(filePath);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function displayPath(target: string, cwd: string): string {
  const relative = path.relative(cwd, target);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
    return relative || '.';
  }
  return relative;
}

function isFile(filePath: string): boolean {
  try {
    return statSync(filePath).isFile();
  } catch {
    return false;
  }
}

function isDirectory(filePath: string): boolean {
  try {
    return statSync(filePath).isDirectory();
  } catch {
    return false;
  }
}

function writeTextFile(filePath: string, content: string): void {
  mkdirSync(path.dirname(path.resolve(filePath)), { recursive: true });
  writeFileSync(filePath, content, 'utf8');
}

function comparePaths(first: string, second: string): number {
  return first.localeCompare(second, 'en', { numeric: true, sensitivity: 'base' });
}

// ---------------------------------------------------------------------------
// Input resolution (files, directories, and portable glob expansion)
// ---------------------------------------------------------------------------

function hasGlobMagic(value: string): boolean {
  return value.includes('*') || value.includes('?');
}

function globToRegExp(glob: string): RegExp {
  let pattern = '^';
  for (let i = 0; i < glob.length; i += 1) {
    const char = glob[i] ?? '';
    if (char === '*') {
      if (glob[i + 1] === '*') {
        i += 1;
        if (glob[i + 1] === '/') {
          i += 1;
          pattern += '(?:.*/)?';
        } else {
          pattern += '.*';
        }
      } else {
        pattern += '[^/]*';
      }
    } else if (char === '?') {
      pattern += '[^/]';
    } else {
      pattern += char.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }
  }
  pattern += '$';
  return new RegExp(pattern, process.platform === 'win32' ? 'i' : '');
}

function expandGlob(rawPattern: string, cwd: string): string[] {
  const normalized = rawPattern.replace(/\\/g, '/');
  const segments = normalized.split('/');
  const firstMagic = segments.findIndex((segment) => hasGlobMagic(segment));
  if (firstMagic === -1) return [];

  const prefixSegments = segments.slice(0, firstMagic);
  const globPattern = segments.slice(firstMagic).join('/');
  let root: string;
  if (prefixSegments.length === 0) {
    root = cwd;
  } else {
    const prefix = prefixSegments.join('/');
    const adjusted = /^[A-Za-z]:$/.test(prefix) ? `${prefix}/` : prefix;
    root = path.resolve(cwd, adjusted);
  }
  if (!isDirectory(root)) return [];

  const matcher = globToRegExp(globPattern);
  const maxDepth = globPattern.includes('**')
    ? Number.POSITIVE_INFINITY
    : globPattern.split('/').length;
  const matches: string[] = [];

  const walk = (dir: string, relativePrefix: string, depth: number): void => {
    let entries: Dirent[];
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const entryName = String(entry.name);
      const relative = relativePrefix ? `${relativePrefix}/${entryName}` : entryName;
      const fullPath = path.join(dir, entryName);
      if (entry.isDirectory()) {
        if (depth + 1 < maxDepth) walk(fullPath, relative, depth + 1);
      } else if (entry.isFile()) {
        if (matcher.test(relative)) matches.push(fullPath);
      }
    }
  };

  walk(root, '', 0);
  matches.sort(comparePaths);
  return matches;
}

function resolveInputs(patterns: string[], cwd: string): string[] {
  const resolved: string[] = [];
  const seen = new Set<string>();

  const add = (absolutePath: string): void => {
    const key = normalizeKey(absolutePath);
    if (seen.has(key)) return;
    seen.add(key);
    resolved.push(absolutePath);
  };

  for (const raw of patterns) {
    if (!raw || raw.trim().length === 0) {
      throw new Error('Input path must not be empty.');
    }
    const direct = path.resolve(cwd, raw);
    if (existsSync(direct)) {
      if (isDirectory(direct)) {
        const files = readdirSync(direct, { withFileTypes: true })
          .filter((entry) => entry.isFile() && /\.png$/i.test(String(entry.name)))
          .map((entry) => String(entry.name))
          .sort(comparePaths);
        if (files.length === 0) {
          throw new Error(`No PNG files found in directory "${raw}".`);
        }
        for (const file of files) add(path.join(direct, file));
      } else if (isFile(direct)) {
        if (!/\.png$/i.test(direct)) {
          throw new Error(`Unsupported input "${raw}": sprite-foundry accepts PNG files only.`);
        }
        add(direct);
      } else {
        throw new Error(`Input "${raw}" is neither a file nor a directory.`);
      }
      continue;
    }

    if (hasGlobMagic(raw)) {
      const pngFiles = expandGlob(raw, cwd).filter((file) => /\.png$/i.test(file));
      if (pngFiles.length === 0) {
        throw new Error(`No PNG files matched pattern "${raw}".`);
      }
      for (const file of pngFiles) add(file);
      continue;
    }

    throw new Error(`Input file or directory not found: "${raw}".`);
  }

  return resolved;
}

// ---------------------------------------------------------------------------
// Option parsing and validation
// ---------------------------------------------------------------------------

function rangeDescription(min: number, max: number): string {
  return max === Number.MAX_SAFE_INTEGER ? `>= ${min}` : `between ${min} and ${max}`;
}

function parseIntegerOption(
  raw: string,
  flag: string,
  min: number,
  max = Number.MAX_SAFE_INTEGER,
): number {
  const trimmed = raw.trim();
  const value = /^\d+$/.test(trimmed) ? Number(trimmed) : Number.NaN;
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new Error(
      `Invalid ${flag} "${raw}": expected an integer ${rangeDescription(min, max)}.`,
    );
  }
  return value;
}

function parseNumberOption(raw: string, flag: string, min: number): number {
  const trimmed = raw.trim();
  const validSyntax = /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(trimmed);
  const value = validSyntax ? Number(trimmed) : Number.NaN;
  if (!Number.isFinite(value) || value < min) {
    throw new Error(`Invalid ${flag} "${raw}": expected a number >= ${min}.`);
  }
  return value;
}

function parseFpsOption(raw: string): number {
  const trimmed = raw.trim();
  const value = /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(trimmed) ? Number(trimmed) : Number.NaN;
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`Invalid --fps "${raw}": expected a number > 0.`);
  }
  return value;
}

function parseGridOption(raw: string): GridRequest {
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === 'auto') return 'auto';
  return parseIntegerOption(raw, '--grid', 1);
}

function parseGroupOption(raw: string): GroupMode {
  const value = raw.trim().toLowerCase();
  if (!(GROUP_MODES as readonly string[]).includes(value)) {
    throw new Error(`Invalid --group "${raw}": expected one of ${GROUP_MODES.join(', ')}.`);
  }
  return value as GroupMode;
}

function parseModeOption(raw: string): SnapMode {
  const value = raw.trim().toLowerCase();
  if (value !== 'majority' && value !== 'center') {
    throw new Error(`Invalid --mode "${raw}": expected majority or center.`);
  }
  return value;
}

function parseMetricOption(raw: string): 'euclidean' | 'perceptual' {
  const value = raw.trim().toLowerCase();
  if (value !== 'euclidean' && value !== 'perceptual') {
    throw new Error(`Invalid --metric "${raw}": expected euclidean or perceptual.`);
  }
  return value;
}

function parseOutlineModeOption(raw: string): OutlineMode {
  const value = raw.trim();
  if (value !== '4' && value !== '8') {
    throw new Error(`Invalid --outline-mode "${raw}": expected 4 or 8.`);
  }
  return value === '4' ? 4 : 8;
}

function parseAlignOption(raw: string): AlignMode {
  const value = raw.trim().toLowerCase();
  if (!(ALIGN_MODES as readonly string[]).includes(value)) {
    throw new Error(`Invalid --align "${raw}": expected one of ${ALIGN_MODES.join(', ')}.`);
  }
  return value as AlignMode;
}

function parseFormatOption(raw: string): MetadataFormat {
  const value = raw.trim().toLowerCase();
  if (!isMetadataFormat(value)) {
    throw new Error(
      `Invalid --format "${raw}": expected one of ${METADATA_FORMATS.join(', ')}.`,
    );
  }
  return value;
}

function parseBackgroundOption(raw: string): string {
  try {
    return formatHexColor(parseHexColor(raw));
  } catch {
    throw new Error(`Invalid --background "${raw}": expected a hex color such as "#a9bac2".`);
  }
}

function parseOutlineOption(raw: string): string {
  try {
    return formatHexColor(parseHexColor(raw));
  } catch {
    throw new Error(`Invalid --outline "${raw}": expected a hex color such as "#141013".`);
  }
}

function resolvePaletteOption(raw: string, cwd: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('Invalid --palette "": expected a palette name or a .hex/.gpl/.pal file path.');
  }
  if ((BUILTIN_PALETTE_NAMES as readonly string[]).includes(trimmed.toLowerCase())) {
    return trimmed;
  }
  const candidate = path.resolve(cwd, trimmed);
  if (existsSync(candidate) && statSync(candidate).isFile()) {
    return candidate;
  }
  return trimmed;
}

function parsePrefixOption(raw: string): string {
  const trimmed = raw.trim();
  if (!PREFIX_PATTERN.test(trimmed)) {
    throw new Error(
      `Invalid --prefix "${raw}": expected letters, digits, "_" or "-", starting with a letter or digit.`,
    );
  }
  return trimmed;
}

function manifestBackground(background: { inner: { r: number; g: number; b: number }; outer: { r: number; g: number; b: number }; explicit: boolean }): ManifestBackground {
  return {
    inner: formatHexColor(background.inner),
    outer: formatHexColor(background.outer),
    explicit: background.explicit,
  };
}

function manifestSettings(settings: ResolvedForgeOptions): ManifestSettings {
  return {
    background: settings.background,
    scene: settings.scene,
    group: settings.group,
    minArea: settings.minArea,
    innerTolerance: settings.innerTolerance,
    outerTolerance: settings.outerTolerance,
    removeLines: settings.removeLines,
    removeText: settings.removeText,
    removePockets: settings.removePockets,
    namePrefix: settings.namePrefix,
    grid: settings.grid,
    perSpriteGrid: settings.perSpriteGrid,
    mode: settings.mode,
    alphaThreshold: settings.alphaThreshold,
    despeckle: settings.despeckle,
    palette: settings.palette === null ? null : settings.palette.name,
    colors: settings.colors,
    metric: settings.metric,
    outline: settings.outline,
    outlineMode: settings.outlineMode,
    outlineExpand: settings.outlineExpand,
    trim: settings.trim,
    trimPadding: settings.trimPadding,
    scale: settings.scale,
    align: settings.align,
    dedupe: settings.dedupe,
    columns: settings.columns,
    padding: settings.padding,
    fps: settings.fps,
    format: settings.format,
    imageName: settings.imageName,
  };
}

function resolveOutputDirectory(rawOutput: string, cwd: string): string {
  const absolute = path.resolve(cwd, rawOutput);
  if (existsSync(absolute) ? !isDirectory(absolute) : /\.png$/i.test(rawOutput.trim())) {
    throw new Error(`Output must be a directory (received "${rawOutput}").`);
  }
  return absolute;
}

function assertDirectoryTarget(directory: string, cwd: string): void {
  if (existsSync(directory) && !isDirectory(directory)) {
    throw new Error(
      `Output path "${displayPath(directory, cwd)}" exists and is not a directory.`,
    );
  }
}

// ---------------------------------------------------------------------------
// Forge command
// ---------------------------------------------------------------------------

function runForge(inputs: string[], opts: CommandOptions, ctx: RunContext): ForgeSummary {
  const prefix = parsePrefixOption(opts.prefix);
  const background =
    opts.background !== undefined ? parseBackgroundOption(opts.background) : undefined;
  const innerTolerance = parseNumberOption(opts.innerTolerance, '--inner-tolerance', 0);
  const outerTolerance = parseNumberOption(opts.outerTolerance, '--outer-tolerance', 0);
  const minArea = parseIntegerOption(opts.minArea, '--min-area', 0);
  const group = parseGroupOption(opts.group);
  const scene: SceneMode =
    opts.scene === true ? 'force' : opts.scene === false ? 'off' : 'auto';
  const grid = parseGridOption(opts.grid);
  const mode = parseModeOption(opts.mode);
  const alphaThreshold = parseIntegerOption(opts.alphaThreshold, '--alpha-threshold', 0, 255);
  const colors = opts.colors !== undefined ? parseIntegerOption(opts.colors, '--colors', 1, 65536) : undefined;
  const palette = opts.palette !== undefined ? resolvePaletteOption(opts.palette, ctx.cwd) : undefined;
  const metric = parseMetricOption(opts.metric);
  const outline = opts.outline !== undefined ? parseOutlineOption(opts.outline) : undefined;
  const outlineMode = parseOutlineModeOption(opts.outlineMode);
  if (opts.trimPadding !== undefined && !opts.trim) {
    throw new Error('--trim-padding requires --trim.');
  }
  const trimPadding =
    opts.trimPadding !== undefined
      ? parseIntegerOption(opts.trimPadding, '--trim-padding', 0)
      : undefined;
  const scale = parseIntegerOption(opts.scale, '--scale', 1);
  const align = parseAlignOption(opts.align);
  const columns = opts.columns !== undefined ? parseIntegerOption(opts.columns, '--columns', 1) : undefined;
  const padding = parseIntegerOption(opts.padding, '--padding', 0);
  const fps = opts.fps !== undefined ? parseFpsOption(opts.fps) : undefined;
  const format = parseFormatOption(opts.format);
  if (palette !== undefined && colors !== undefined) {
    throw new Error('Specify either "colors" or "palette", not both.');
  }
  if (opts.perSpriteGrid && grid !== 'auto') {
    throw new Error('Specify either a fixed grid size or perSpriteGrid, not both.');
  }

  const forgeOptions: ForgeOptions = {
    scene,
    group,
    minArea,
    innerTolerance,
    outerTolerance,
    removeLines: opts.lines,
    removeText: opts.text,
    removePockets: opts.pockets,
    namePrefix: prefix,
    grid,
    perSpriteGrid: Boolean(opts.perSpriteGrid),
    mode,
    alphaThreshold,
    despeckle: Boolean(opts.despeckle),
    metric,
    outlineMode,
    outlineExpand: Boolean(opts.outlineExpand),
    trim: Boolean(opts.trim),
    scale,
    align,
    dedupe: Boolean(opts.dedupe),
    padding,
    format,
    imageName: 'sheet.png',
  };
  if (background !== undefined) forgeOptions.background = background;
  if (colors !== undefined) forgeOptions.colors = colors;
  if (palette !== undefined) forgeOptions.palette = palette;
  if (outline !== undefined) forgeOptions.outline = outline;
  if (trimPadding !== undefined) forgeOptions.trimPadding = trimPadding;
  if (columns !== undefined) forgeOptions.columns = columns;
  if (fps !== undefined) forgeOptions.fps = fps;

  const inputFiles = resolveInputs(inputs, ctx.cwd);
  const batch = inputFiles.length > 1;
  const jobs: Array<{ input: string; outputDir: string }> = [];

  if (!batch) {
    const inputPath = inputFiles[0] as string;
    const base = path.basename(inputPath, path.extname(inputPath));
    let outputDir: string;
    if (opts.output === undefined) {
      outputDir = path.join(path.dirname(inputPath), `${base}-forge`);
    } else {
      outputDir = resolveOutputDirectory(opts.output, ctx.cwd);
    }
    assertDirectoryTarget(outputDir, ctx.cwd);
    jobs.push({ input: inputPath, outputDir });
  } else {
    if (opts.output === undefined) {
      throw new Error('An output directory is required for multiple inputs (use -o <dir>).');
    }
    const outputRoot = resolveOutputDirectory(opts.output, ctx.cwd);
    assertDirectoryTarget(outputRoot, ctx.cwd);
    const seenOutputs = new Set<string>();
    for (const inputPath of inputFiles) {
      const base = path.basename(inputPath, path.extname(inputPath));
      const outputDir = path.join(outputRoot, `${base}-forge`);
      const key = normalizeKey(outputDir);
      if (seenOutputs.has(key)) {
        throw new Error(
          `Multiple inputs map to the same output directory "${base}-forge". Rename the inputs or forge them separately.`,
        );
      }
      seenOutputs.add(key);
      assertDirectoryTarget(outputDir, ctx.cwd);
      jobs.push({ input: inputPath, outputDir });
    }
  }

  const outputs: ForgeOutputSummary[] = [];
  for (const job of jobs) {
    const image = readPngFile(job.input);
    const result = forgeSprites(image, forgeOptions);
    const backgroundOut = manifestBackground(result.info.background);
    const settingsOut = manifestSettings(result.info.settings);
    const paletteOut: ManifestPalette | null =
      result.palette === null
        ? null
        : {
            name: result.palette.name,
            colors: result.palette.colors.map((color) => formatHexColor(color)),
          };

    const sheetPath = path.join(job.outputDir, 'sheet.png');
    writePngFile(sheetPath, result.sheet);

    const metadataPath = path.join(job.outputDir, 'sheet.json');
    writeTextFile(metadataPath, `${JSON.stringify(result.metadata, null, 2)}\n`);

    let framesDir: string | null = null;
    if (opts.frames) {
      framesDir = path.join(job.outputDir, 'frames');
      mkdirSync(framesDir, { recursive: true });
    }

    const manifestSprites: ManifestSprite[] = [];
    const summarySprites: ManifestSprite[] = [];
    for (const sprite of result.sprites) {
      let relativeFile: string | null = null;
      if (framesDir !== null) {
        relativeFile = `frames/${sprite.name}.png`;
        writePngFile(path.join(framesDir, `${sprite.name}.png`), sprite.image);
      }
      const entry: ManifestSprite = {
        name: sprite.name,
        file: relativeFile,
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
      };
      manifestSprites.push(entry);
      summarySprites.push({
        ...entry,
        file: relativeFile === null ? null : path.join(job.outputDir, relativeFile),
      });
    }

    const manifestPath = path.join(job.outputDir, 'manifest.json');
    const manifest: ForgeManifest = {
      generator: { name: 'sprite-foundry', version: VERSION },
      source: {
        file: path.basename(job.input),
        width: result.info.inputWidth,
        height: result.info.inputHeight,
      },
      mode: result.info.mode,
      background: backgroundOut,
      grid: result.info.grid,
      settings: settingsOut,
      palette: paletteOut,
      stats: result.info.stats,
      sheet: { file: 'sheet.png', ...result.info.sheet },
      metadata: 'sheet.json',
      count: result.sprites.length,
      sprites: manifestSprites,
      duplicates: result.duplicates,
    };
    writeTextFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

    const gridLabel =
      result.info.grid.mode === 'per-sprite'
        ? 'per-sprite'
        : `${result.info.grid.size} ${result.info.grid.mode}`;
    const paletteLabel =
      paletteOut === null
        ? 'no palette lock'
        : `palette ${paletteOut.name} (${paletteOut.colors.length} colors)`;
    const cleanupNotes: string[] = [];
    if (result.info.stats.despeckled > 0) {
      cleanupNotes.push(`${result.info.stats.despeckled} despeckled`);
    }
    if (result.info.stats.trimmedFrames > 0) {
      cleanupNotes.push(`${result.info.stats.trimmedFrames} trimmed`);
    }
    const cleanupLabel = cleanupNotes.length > 0 ? `, ${cleanupNotes.join(', ')}` : '';
    ctx.log(
      `${displayPath(job.input, ctx.cwd)} -> ${displayPath(job.outputDir, ctx.cwd)}: ` +
        `${result.sprites.length} sprite${result.sprites.length === 1 ? '' : 's'} ` +
        `(${result.info.inputWidth}x${result.info.inputHeight}, background ${backgroundOut.inner}` +
        `${backgroundOut.explicit ? ' explicit' : ''}, ${result.info.mode} mode, grid ${gridLabel}, ` +
        `${paletteLabel}, sheet ${result.info.sheet.width}x${result.info.sheet.height}${cleanupLabel})`,
    );
    ctx.log(`Wrote ${displayPath(sheetPath, ctx.cwd)}`);
    ctx.log(`Wrote ${displayPath(metadataPath, ctx.cwd)} (${format} metadata)`);
    ctx.log(`Wrote ${displayPath(manifestPath, ctx.cwd)}`);
    if (framesDir !== null) {
      ctx.log(
        `Wrote ${displayPath(framesDir, ctx.cwd)}${path.sep} (${result.sprites.length} frame${result.sprites.length === 1 ? '' : 's'})`,
      );
    }

    outputs.push({
      input: job.input,
      outputDir: job.outputDir,
      sheet: sheetPath,
      metadata: metadataPath,
      manifest: manifestPath,
      framesDir,
      width: result.info.inputWidth,
      height: result.info.inputHeight,
      mode: result.info.mode,
      background: backgroundOut,
      grid: result.info.grid,
      palette: paletteOut,
      count: result.sprites.length,
      stats: result.info.stats,
      layout: result.info.sheet,
      sprites: summarySprites,
      duplicates: result.duplicates,
    });
  }

  return { ok: true, command: 'forge', outputs };
}

// ---------------------------------------------------------------------------
// CLI entry point
// ---------------------------------------------------------------------------

/**
 * Runs the CLI programmatically. Returns the process exit code (0 success,
 * 1 failure) and writes all output through the provided streams.
 */
export async function runCli(argv: string[], io: CliIO = {}): Promise<number> {
  const writeOut = io.writeStdout ?? ((chunk: string) => { process.stdout.write(chunk); });
  const writeErr = io.writeStderr ?? ((chunk: string) => { process.stderr.write(chunk); });
  const cwd = io.cwd ?? process.cwd();
  let jsonRequested = argv.includes('--json');

  const program = new Command();
  program
    .name('sprite-foundry')
    .description(
      'Forge raw asset sheets and game screenshots into palette-locked, grid-aligned, engine-ready sprite sheets in one offline pass. Extraction by sprite-lift, cleanup and packing by pixel-snap.',
    )
    .version(VERSION, '-V, --version', 'output the version number')
    .argument('<inputs...>', 'PNG file(s), directories, or glob patterns')
    .option('-o, --output <dir>', 'output directory (required for multiple inputs)')
    .option('--prefix <name>', 'filename prefix for sprites', 'sprite')
    .option(
      '--background <hex>',
      'explicit sheet background color, skipping auto-detection (quote it, e.g. "#a9bac2")',
    )
    .option('--scene', 'force scene mode: segment a full game scene into object cutouts')
    .option('--no-scene', 'disable automatic scene mode and always use the sheet pipeline')
    .option('--inner-tolerance <n>', 'max RGB distance from the inner background center', '26')
    .option('--outer-tolerance <n>', 'max RGB distance from the outer margin center', '28')
    .option('--min-area <n>', 'drop foreground components smaller than N pixels', '80')
    .option('--group <mode>', 'grouping mode: satellite, bbox, gap, or none', 'satellite')
    .option('--no-lines', 'keep grid lines, separators, and the decorative frame')
    .option('--no-text', 'keep title banners, label pills, text, and thin rules')
    .option('--no-pockets', 'keep enclosed background-colored pockets')
    .option('-g, --grid <size>', 'pixel block size (>= 1), or auto to detect one shared grid', 'auto')
    .option('--per-sprite-grid', 'detect a separate grid size for every sprite', false)
    .option('--mode <mode>', 'snap sampling: majority (modal color per block) or center', 'majority')
    .option('--alpha-threshold <0-255>', 'alpha cutoff for crisp 1-bit transparency', '128')
    .option('--despeckle', 'remove stray isolated pixels after alpha cleanup', false)
    .option('-c, --colors <n>', 'build one shared Median-Cut palette of N colors for all sprites')
    .option('-p, --palette <name|path>', 'lock all sprites to a built-in palette name or a .hex/.gpl/.pal file')
    .option('--metric <metric>', 'palette distance metric: euclidean or perceptual', 'euclidean')
    .option('--outline <hex>', 'add a crisp 1px outer outline in this color (e.g. "#141013")')
    .option('--outline-mode <4|8>', 'outline connectivity: 4-way or 8-way', '4')
    .option('--outline-expand', 'expand each frame by 1px on every side so the outline is never clipped', false)
    .option('--trim', 'crop fully transparent borders from each frame (after outlining, before scaling)', false)
    .option('--trim-padding <n>', 'transparent pixels kept around trimmed content (requires --trim)')
    .option('-s, --scale <n>', 'integer nearest-neighbor upscale applied after outlining and trimming', '1')
    .option('--align <mode>', 'frame alignment inside the packed cell: none or bottom-center', 'none')
    .option('--dedupe', 'drop frames whose final pixels duplicate an earlier frame', false)
    .option('--columns <n>', 'number of columns on the output sheet (default ceil(sqrt(frame count)))')
    .option('--padding <n>', 'transparent padding between packed cells', '0')
    .option('--fps <n>', 'frame rate used to compute frame durations (1000 / fps ms)')
    .option('--format <format>', 'metadata format: phaser, godot, aseprite, or unity', 'phaser')
    .option('--frames', 'also write each cleaned frame to frames/<name>.png', false)
    .option('--json', 'print a machine-readable JSON summary to stdout', false)
    .configureOutput({ writeOut, writeErr })
    .addHelpText(
      'after',
      `
Examples:
  # Extract, snap, palette-lock and pack in one pass
  $ sprite-foundry sheet.png --palette pico8 --outline "#141013" --format godot

  # Shared 4x4 grid, 16-color shared palette, bottom-center aligned frames at 10 FPS
  $ sprite-foundry sheet.png -o ./out --grid 4 --colors 16 --align bottom-center --fps 10 --format aseprite

  # Forge a full game scene screenshot, dedupe repeated frames and keep cleaned frames
  $ sprite-foundry scene.png -o ./scene-out --palette endesga32 --dedupe --frames

  # Strip stray pixels and transparent borders, then lock to a modern 8-color palette
  $ sprite-foundry sheet.png -o ./clean --despeckle --trim --trim-padding 1 --palette nyx8

  # batch forge (globs are expanded internally on every OS)
  $ sprite-foundry "./sheets/*.png" -o ./out --json

Grid modes:
  --grid auto (default)   detect one shared block size across all sprites
  --grid <n>              force the same block size for every sprite
  --per-sprite-grid       detect a separate block size for each sprite

Palette lock:
  --palette <name|path>   map every sprite to one built-in or file palette
  --colors <n>            build one shared Median-Cut palette from all sprites

Built-in palettes: pico8, gameboy, endesga32, sweetie16, cga, c64, zxspectrum, slso8, nyx8, steam-lords
Palette files:     .hex (Lospec), .gpl (GIMP), .pal (JASC-PAL)

Without -o, a single input writes next to the image in <name>-forge/.`,
    )
    .exitOverride()
    .action((inputs: string[], opts: CommandOptions) => {
      jsonRequested = Boolean(opts.json);
      const log = (message: string): void => {
        if (!opts.json) writeOut(`${message}\n`);
      };
      const summary = runForge(inputs, opts, { cwd, log });
      if (opts.json) {
        writeOut(`${JSON.stringify(summary, null, 2)}\n`);
      }
    });

  try {
    await program.parseAsync(argv, { from: 'user' });
  } catch (error) {
    if (error instanceof CommanderError) {
      if (error.exitCode === 0) return 0;
      // Commander already printed the diagnostic through writeErr.
      return error.exitCode || 1;
    }
    const message = errorMessage(error);
    if (jsonRequested) {
      writeOut(`${JSON.stringify({ ok: false, error: message }, null, 2)}\n`);
    } else {
      writeErr(`sprite-foundry: error: ${message}\n`);
    }
    return 1;
  }

  return 0;
}

function isDirectRun(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  let resolved = entry;
  try {
    resolved = realpathSync(entry);
  } catch {
    // Keep the original path when it cannot be resolved.
  }
  const entryName = path.basename(resolved).toLowerCase();
  // Matches \`node dist/cli.js\`, \`npx sprite-foundry\`, and npm bin symlinks (which
  // resolve to cli.js on POSIX and remain named sprite-foundry when copied).
  return /^(?:cli\.(?:js|cjs|mjs|ts)|sprite-foundry(?:\.(?:js|cjs|mjs))?)$/.test(entryName);
}

if (isDirectRun()) {
  runCli(process.argv.slice(2))
    .then((code) => {
      process.exitCode = code;
    })
    .catch((error: unknown) => {
      process.stderr.write(`sprite-foundry: fatal: ${errorMessage(error)}\n`);
      process.exitCode = 1;
    });
}
