import {
  METADATA_FORMATS,
  formatHexColor,
  isMetadataFormat,
  loadPalette,
  parseHexColor,
} from 'pixel-snap';
import type {
  ColorValue,
  DistanceMetric,
  MetadataFormat,
  OutlineMode,
  Palette,
  SnapMode,
} from 'pixel-snap';
import { GROUP_MODES, SCENE_MODES } from 'sprite-lift';
import type { GroupMode, SceneMode } from 'sprite-lift';
import type {
  AlignMode,
  ForgeOptions,
  GridRequest,
  ResolvedForgeOptions,
} from '../types';

export const ALIGN_MODES: readonly AlignMode[] = Object.freeze(['none', 'bottom-center']);

export const DEFAULT_FORGE_OPTIONS: Readonly<ResolvedForgeOptions> = Object.freeze({
  background: null,
  scene: 'auto',
  group: 'satellite',
  minArea: 80,
  innerTolerance: 26,
  outerTolerance: 28,
  removeLines: true,
  removeText: true,
  removePockets: true,
  namePrefix: 'sprite',
  grid: 'auto',
  perSpriteGrid: false,
  mode: 'majority',
  alphaThreshold: 128,
  palette: null,
  colors: null,
  metric: 'euclidean',
  outline: null,
  outlineMode: 4,
  outlineExpand: false,
  scale: 1,
  align: 'none',
  dedupe: false,
  columns: null,
  padding: 0,
  fps: null,
  format: 'phaser',
  imageName: 'sheet.png',
});

const MAX_COLORS = 65536;
const PREFIX_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;

function assertInteger(
  value: number,
  name: string,
  min: number,
  max = Number.MAX_SAFE_INTEGER,
): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    const range = max === Number.MAX_SAFE_INTEGER ? `>= ${min}` : `between ${min} and ${max}`;
    throw new RangeError(`${name} must be an integer ${range} (received ${String(value)}).`);
  }
  return value;
}

function assertFiniteNumber(value: number, name: string, min: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min) {
    throw new RangeError(`${name} must be a number >= ${min} (received ${String(value)}).`);
  }
  return value;
}

function assertBoolean(value: boolean, name: string): boolean {
  if (typeof value !== 'boolean') {
    throw new TypeError(`${name} must be a boolean.`);
  }
  return value;
}

function normalizeHexColor(value: ColorValue, name: string): string {
  if (typeof value === 'string') {
    return formatHexColor(parseHexColor(value));
  }
  if (!value || typeof value !== 'object') {
    throw new TypeError(`${name} must be a hex string or an { r, g, b } object.`);
  }
  const channels = [value.r, value.g, value.b];
  if (channels.some((channel) => typeof channel !== 'number' || !Number.isFinite(channel))) {
    throw new RangeError(`${name} channels must be finite numbers.`);
  }
  return formatHexColor(value);
}

function parseGrid(value: GridRequest): GridRequest {
  if (value === 'auto') return 'auto';
  if (typeof value !== 'number') {
    throw new TypeError(`grid must be a positive integer or "auto" (received ${String(value)}).`);
  }
  return assertInteger(value, 'grid', 1);
}

function parseScene(value: SceneMode): SceneMode {
  if (!(SCENE_MODES as readonly string[]).includes(value)) {
    throw new RangeError(
      `scene must be one of ${SCENE_MODES.join(', ')} (received ${String(value)}).`,
    );
  }
  return value;
}

function parseGroup(value: GroupMode): GroupMode {
  if (!(GROUP_MODES as readonly string[]).includes(value)) {
    throw new RangeError(
      `group must be one of ${GROUP_MODES.join(', ')} (received ${String(value)}).`,
    );
  }
  return value;
}

function parseSnapMode(value: SnapMode): SnapMode {
  if (value !== 'majority' && value !== 'center') {
    throw new RangeError(
      `mode must be "majority" or "center" (received ${String(value)}).`,
    );
  }
  return value;
}

function parseMetric(value: DistanceMetric): DistanceMetric {
  if (value !== 'euclidean' && value !== 'perceptual') {
    throw new RangeError(
      `metric must be "euclidean" or "perceptual" (received ${String(value)}).`,
    );
  }
  return value;
}

function parseOutlineMode(value: OutlineMode): OutlineMode {
  if (value !== 4 && value !== 8) {
    throw new RangeError(`outlineMode must be 4 or 8 (received ${String(value)}).`);
  }
  return value;
}

function parseAlign(value: AlignMode): AlignMode {
  if (!(ALIGN_MODES as readonly string[]).includes(value)) {
    throw new RangeError(
      `align must be one of ${ALIGN_MODES.join(', ')} (received ${String(value)}).`,
    );
  }
  return value;
}

function parseFormat(value: MetadataFormat): MetadataFormat {
  if (typeof value !== 'string' || !isMetadataFormat(value)) {
    throw new RangeError(
      `Unsupported metadata format "${String(value)}". Expected one of: ${METADATA_FORMATS.join(', ')}.`,
    );
  }
  return value;
}

/**
 * Validates ForgeOptions and fills in every default.
 *
 * Throws TypeError / RangeError for invalid values; palette names and files
 * are resolved eagerly so mistakes surface before any image work starts.
 */
export function resolveForgeOptions(options: ForgeOptions = {}): ResolvedForgeOptions {
  if (options === null || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError('Forge options must be an object.');
  }

  const defaults = DEFAULT_FORGE_OPTIONS;

  const background =
    options.background === undefined || options.background === null
      ? null
      : normalizeHexColor(options.background, 'background');

  const scene = parseScene(options.scene ?? defaults.scene);
  const group = parseGroup(options.group ?? defaults.group);
  const minArea = assertInteger(options.minArea ?? defaults.minArea, 'minArea', 0);
  const innerTolerance = assertFiniteNumber(
    options.innerTolerance ?? defaults.innerTolerance,
    'innerTolerance',
    0,
  );
  const outerTolerance = assertFiniteNumber(
    options.outerTolerance ?? defaults.outerTolerance,
    'outerTolerance',
    0,
  );
  const removeLines = assertBoolean(options.removeLines ?? defaults.removeLines, 'removeLines');
  const removeText = assertBoolean(options.removeText ?? defaults.removeText, 'removeText');
  const removePockets = assertBoolean(
    options.removePockets ?? defaults.removePockets,
    'removePockets',
  );

  const rawPrefix = options.namePrefix ?? defaults.namePrefix;
  if (typeof rawPrefix !== 'string' || !PREFIX_PATTERN.test(rawPrefix.trim())) {
    throw new RangeError(
      'namePrefix must contain letters, digits, "_" or "-", starting with a letter or digit.',
    );
  }
  const namePrefix = rawPrefix.trim();

  const grid = parseGrid(options.grid ?? defaults.grid);
  const perSpriteGrid = assertBoolean(
    options.perSpriteGrid ?? defaults.perSpriteGrid,
    'perSpriteGrid',
  );
  if (perSpriteGrid && grid !== 'auto') {
    throw new Error('Specify either a fixed grid size or perSpriteGrid, not both.');
  }

  const mode = parseSnapMode(options.mode ?? defaults.mode);
  const alphaThreshold = assertInteger(
    options.alphaThreshold ?? defaults.alphaThreshold,
    'alphaThreshold',
    0,
    255,
  );

  const hasPalette = options.palette !== undefined && options.palette !== null;
  const hasColors = options.colors !== undefined && options.colors !== null;
  if (hasPalette && hasColors) {
    throw new Error('Specify either "colors" or "palette", not both.');
  }
  const palette: Palette | null = hasPalette
    ? loadPalette(options.palette as string | Palette)
    : null;
  const colors: number | null = hasColors
    ? assertInteger(options.colors as number, 'colors', 1, MAX_COLORS)
    : null;

  const metric = parseMetric(options.metric ?? defaults.metric);
  const outline =
    options.outline === undefined || options.outline === null
      ? null
      : normalizeHexColor(options.outline, 'outline');
  const outlineMode = parseOutlineMode(options.outlineMode ?? defaults.outlineMode);
  const outlineExpand = assertBoolean(
    options.outlineExpand ?? defaults.outlineExpand,
    'outlineExpand',
  );
  const scale = assertInteger(options.scale ?? defaults.scale, 'scale', 1);
  const align = parseAlign(options.align ?? defaults.align);
  const dedupe = assertBoolean(options.dedupe ?? defaults.dedupe, 'dedupe');

  const columns =
    options.columns === undefined || options.columns === null
      ? null
      : assertInteger(options.columns, 'columns', 1);
  const padding = assertInteger(options.padding ?? defaults.padding, 'padding', 0);

  let fps: number | null = null;
  if (options.fps !== undefined && options.fps !== null) {
    if (typeof options.fps !== 'number' || !Number.isFinite(options.fps) || options.fps <= 0) {
      throw new RangeError(`fps must be a positive number (received ${String(options.fps)}).`);
    }
    fps = options.fps;
  }

  const format = parseFormat(options.format ?? defaults.format);
  const rawImageName = options.imageName ?? defaults.imageName;
  if (typeof rawImageName !== 'string' || rawImageName.trim().length === 0) {
    throw new RangeError('imageName must be a non-empty string.');
  }

  return {
    background,
    scene,
    group,
    minArea,
    innerTolerance,
    outerTolerance,
    removeLines,
    removeText,
    removePockets,
    namePrefix,
    grid,
    perSpriteGrid,
    mode,
    alphaThreshold,
    palette,
    colors,
    metric,
    outline,
    outlineMode,
    outlineExpand,
    scale,
    align,
    dedupe,
    columns,
    padding,
    fps,
    format,
    imageName: rawImageName.trim(),
  };
}
