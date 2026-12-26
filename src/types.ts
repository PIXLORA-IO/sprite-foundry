import type {
  BackgroundInfo,
  ExtractMode,
  ExtractStats,
  GroupMode,
  Rect,
  RgbaImage,
  SceneMode,
} from 'sprite-lift';
import type {
  ColorValue,
  DespeckleOptions,
  DistanceMetric,
  GridDetection,
  MetadataFormat,
  OutlineMode,
  Palette,
  PixelGrid,
  SnapMode,
  SpriteMetadata,
} from 'pixel-snap';

export type {
  BackgroundInfo,
  ColorValue,
  DespeckleOptions,
  DistanceMetric,
  ExtractMode,
  ExtractStats,
  GridDetection,
  GroupMode,
  MetadataFormat,
  OutlineMode,
  Palette,
  PixelGrid,
  Rect,
  RgbaImage,
  SceneMode,
  SnapMode,
  SpriteMetadata,
};

/** Bottom alignment mode: "none" keeps tight frames, "bottom-center" pads every frame into the largest cell. */
export type AlignMode = 'none' | 'bottom-center';

/** Pixel grid request: "auto" detects one shared grid, a number forces it. */
export type GridRequest = number | 'auto';

/** How the snap grid was chosen for the run. */
export type ForgeGridMode = 'fixed' | 'shared' | 'per-sprite';

export interface ForgeOptions {
  // -------------------------------------------------------------------------
  // Extraction (sprite-lift)
  // -------------------------------------------------------------------------
  /** Explicit sheet/scene background color; omit to auto-detect it. */
  background?: ColorValue | null;
  /** Extraction pipeline: "auto" (default), "off" for flat sheets only, or "force" for scene mode. */
  scene?: SceneMode;
  /** How separate components are grouped into one sprite. Defaults to "satellite". */
  group?: GroupMode;
  /** Drop foreground components smaller than this many pixels. Defaults to 80. */
  minArea?: number;
  /** Max RGB distance from the inner background center. Defaults to 26. */
  innerTolerance?: number;
  /** Max RGB distance from the outer margin center. Defaults to 28. */
  outerTolerance?: number;
  /** Remove grid lines, separators, and the decorative frame. Defaults to true. */
  removeLines?: boolean;
  /** Remove title banners, text, and thin rules. Defaults to true. */
  removeText?: boolean;
  /** Punch out enclosed background-colored pockets. Defaults to true. */
  removePockets?: boolean;
  /** Filename prefix for sprites. Defaults to "sprite". */
  namePrefix?: string;

  // -------------------------------------------------------------------------
  // Snap and cleanup (pixel-snap)
  // -------------------------------------------------------------------------
  /** Block size to snap to, or "auto" to detect one shared grid. Defaults to "auto". */
  grid?: GridRequest;
  /** Detect a separate grid size for every sprite instead of one shared size. Defaults to false. */
  perSpriteGrid?: boolean;
  /** Snap sampling: "majority" (modal color per block) or "center". Defaults to "majority". */
  mode?: SnapMode;
  /** Alpha cutoff (0-255) for crisp 1-bit transparency. Defaults to 128. */
  alphaThreshold?: number;
  /** Remove stray isolated pixels after alpha cleanup; true uses defaults, or pass DespeckleOptions. Defaults to false. */
  despeckle?: boolean | DespeckleOptions | null;
  /** Built-in palette name, .hex/.gpl/.pal path, or inline palette locked across all sprites. */
  palette?: string | Palette | null;
  /** Build one shared Median-Cut palette of N colors from all sprites. Mutually exclusive with palette. */
  colors?: number | null;
  /** Palette distance metric: "euclidean" (default) or "perceptual". */
  metric?: DistanceMetric;
  /** Outline color (e.g. "#141013"); omit to disable the outline. */
  outline?: ColorValue | null;
  /** Outline connectivity: 4-way (default) or 8-way. */
  outlineMode?: OutlineMode;
  /** Expand each frame by 1px on every side so the outline is never clipped. Defaults to false. */
  outlineExpand?: boolean;
  /** Crop fully transparent borders from each frame (after outlining, before scaling). Defaults to false. */
  trim?: boolean;
  /** Transparent pixels kept around trimmed content; requires trim. Defaults to 0. */
  trimPadding?: number | null;
  /** Integer nearest-neighbor upscale applied after outlining and trimming. Defaults to 1. */
  scale?: number;
  /** Frame alignment inside the packed cell: "none" (default) or "bottom-center". */
  align?: AlignMode;
  /** Drop frames whose final pixels duplicate an earlier frame. Defaults to false. */
  dedupe?: boolean;

  // -------------------------------------------------------------------------
  // Packing and metadata (pixel-snap)
  // -------------------------------------------------------------------------
  /** Number of columns on the output sheet. Defaults to ceil(sqrt(frame count)). */
  columns?: number;
  /** Transparent padding between packed cells. Defaults to 0. */
  padding?: number;
  /** Animation frame rate; frame duration becomes 1000 / fps ms. Omit for no durations. */
  fps?: number;
  /** Metadata format: "phaser" (default), "godot", "aseprite", or "unity". */
  format?: MetadataFormat;
  /** Texture filename recorded in metadata. Defaults to "sheet.png". */
  imageName?: string;
}

/** Validated options with every default filled in. */
export interface ResolvedForgeOptions {
  background: string | null;
  scene: SceneMode;
  group: GroupMode;
  minArea: number;
  innerTolerance: number;
  outerTolerance: number;
  removeLines: boolean;
  removeText: boolean;
  removePockets: boolean;
  namePrefix: string;
  grid: GridRequest;
  perSpriteGrid: boolean;
  mode: SnapMode;
  alphaThreshold: number;
  despeckle: Required<DespeckleOptions> | null;
  palette: Palette | null;
  colors: number | null;
  metric: DistanceMetric;
  outline: string | null;
  outlineMode: OutlineMode;
  outlineExpand: boolean;
  trim: boolean;
  trimPadding: number;
  scale: number;
  align: AlignMode;
  dedupe: boolean;
  columns: number | null;
  padding: number;
  fps: number | null;
  format: MetadataFormat;
  imageName: string;
}

export interface ForgeGridInfo {
  requested: GridRequest;
  mode: ForgeGridMode;
  /** Shared block size for "fixed" and "shared" modes; null in "per-sprite" mode. */
  size: number | null;
  /** True when the grid came from auto-detection rather than a fixed size or 1x1 fallback. */
  detected: boolean;
}

export interface ForgeSheetInfo {
  width: number;
  height: number;
  columns: number;
  rows: number;
  cellWidth: number;
  cellHeight: number;
}

export interface ForgeSprite {
  /** 0-based index on the packed sheet. */
  index: number;
  /** Sprite name used as the metadata frame name. */
  name: string;
  /** Tight bounding box of the sprite on the source image. */
  source: Rect;
  /** Opaque pixel count of the extracted cutout. */
  area: number;
  /** Number of source components merged into this sprite by sprite-lift. */
  parts: number;
  /** Snap block size used for this sprite. */
  grid: number;
  /** True when the grid size was auto-detected rather than fixed or a 1x1 fallback. */
  gridDetected: boolean;
  /** Dimensions after snapping (before outline, trim, scale, and alignment padding). */
  snappedWidth: number;
  snappedHeight: number;
  /** Pixels recolored or removed by despeckle (0 when despeckle is disabled). */
  despeckled: number;
  /** True when trim cropped transparent borders from this frame. */
  trimmed: boolean;
  /** Rectangle on the packed sheet; equals the final frame dimensions. */
  frame: Rect;
  /** Final cleaned frame: snapped, palette-locked, outlined/trimmed/scaled, and aligned. */
  image: PixelGrid;
  /** Unique visible colors in the final frame. */
  colors: number;
}

export interface ForgeDuplicate {
  /** Name the duplicate would have received on the sheet. */
  name: string;
  /** Name of the kept frame with identical pixels. */
  duplicateOf: string;
  /** Tight bounding box of the duplicate on the source image. */
  source: Rect;
}

export interface ForgeStats {
  /** Sprites extracted by sprite-lift. */
  extracted: number;
  /** Unique frames packed onto the sheet. */
  kept: number;
  /** Frames dropped by dedupe. */
  duplicates: number;
  /** Colors in the resolved palette (0 when no palette lock is active). */
  paletteColors: number;
  /** Unique visible colors on the final sheet. */
  sheetColors: number;
  /** Pixels recolored or removed by despeckle across the packed frames. */
  despeckled: number;
  /** Packed frames whose transparent borders were cropped by trim. */
  trimmedFrames: number;
}

export interface ForgeInfo {
  inputWidth: number;
  inputHeight: number;
  mode: ExtractMode;
  background: BackgroundInfo;
  extractStats: ExtractStats;
  grid: ForgeGridInfo;
  sheet: ForgeSheetInfo;
  settings: ResolvedForgeOptions;
  stats: ForgeStats;
  /** Per-sprite grid detections in source order (before dedupe). */
  detections: GridDetection[];
}

export interface ForgeResult {
  /** Packed output sheet. */
  sheet: PixelGrid;
  /** Unique packed frames in sheet order. */
  sprites: ForgeSprite[];
  /** Frames removed by dedupe in source order. */
  duplicates: ForgeDuplicate[];
  /** Shared palette used to lock colors (explicit palette or derived Median-Cut palette). */
  palette: Palette | null;
  /** Engine metadata for the packed sheet (see the format option). */
  metadata: SpriteMetadata;
  info: ForgeInfo;
}
