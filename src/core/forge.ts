import { createHash } from 'node:crypto';
import {
  addOutline,
  buildMetadata,
  cleanAlpha,
  countColors,
  despeckleWithInfo,
  detectGrid,
  mapToPalette,
  medianCut,
  packSheet,
  snapToGrid,
  trim,
  upscaleNearest,
} from 'pixel-snap';
import type {
  GridDetection,
  PackFrameInput,
  PackOptions,
  Palette,
  PixelGrid,
  SpriteFrameRect,
  SpriteMetadata,
  SpriteSheetLayout,
} from 'pixel-snap';
import { extractSprites } from 'sprite-lift';
import type { ExtractOptions, ExtractedSprite, RgbaImage } from 'sprite-lift';
import { VERSION } from '../version';
import { resolveForgeOptions } from './options';
import type {
  ForgeDuplicate,
  ForgeGridInfo,
  ForgeInfo,
  ForgeOptions,
  ForgeResult,
  ForgeSprite,
  ResolvedForgeOptions,
} from '../types';

interface WorkingSprite {
  sprite: ExtractedSprite;
  gridSize: number;
  gridDetected: boolean;
  snappedWidth: number;
  snappedHeight: number;
  despeckled: number;
  trimmed: boolean;
  image: PixelGrid;
}

function buildExtractOptions(resolved: ResolvedForgeOptions): ExtractOptions {
  const options: ExtractOptions = {
    scene: resolved.scene,
    group: resolved.group,
    minArea: resolved.minArea,
    innerTolerance: resolved.innerTolerance,
    outerTolerance: resolved.outerTolerance,
    removeLines: resolved.removeLines,
    removeText: resolved.removeText,
    removePockets: resolved.removePockets,
    namePrefix: resolved.namePrefix,
    padding: 0,
  };
  if (resolved.background !== null) {
    options.background = resolved.background;
  }
  return options;
}

/**
 * Picks one shared block size from per-sprite detections. A candidate must
 * be detected by a strict majority of all sprites, so a minority of sparse
 * or hole-punched cutouts cannot halve a native sheet; flat sprites count
 * against every candidate. Among qualifying sizes the highest summed
 * confidence wins (ties: more votes, then smaller size), and the grid falls
 * back to 1x1 when no size has majority support.
 */
function chooseSharedGrid(detections: readonly GridDetection[]): {
  size: number;
  detected: boolean;
} {
  const total = detections.length;
  const tally = new Map<number, { votes: number; confidence: number }>();
  for (const detection of detections) {
    if (!detection.detected) continue;
    const entry = tally.get(detection.size) ?? { votes: 0, confidence: 0 };
    entry.votes += 1;
    entry.confidence += detection.confidence;
    tally.set(detection.size, entry);
  }
  if (tally.size === 0) return { size: 1, detected: false };

  const ranked = [...tally.entries()]
    .filter(([, entry]) => entry.votes * 2 > total)
    .sort((a, b) => {
      if (Math.abs(b[1].confidence - a[1].confidence) > 1e-9) {
        return b[1].confidence - a[1].confidence;
      }
      if (b[1].votes !== a[1].votes) return b[1].votes - a[1].votes;
      return a[0] - b[0];
    });
  const best = ranked[0];
  if (!best) return { size: 1, detected: false };
  return { size: best[0], detected: true };
}

/**
 * Packs every visible pixel of the given images into one 1-pixel-tall strip
 * so Median-Cut can build a single palette for the whole sprite set.
 */
function unionPixels(images: readonly PixelGrid[]): PixelGrid {
  let opaque = 0;
  for (const image of images) {
    const data = image.data;
    for (let i = 3; i < data.length; i += 4) {
      if ((data[i] ?? 0) > 0) opaque += 1;
    }
  }
  if (opaque === 0) {
    return { width: 1, height: 1, data: new Uint8ClampedArray(4) };
  }

  const data = new Uint8ClampedArray(opaque * 4);
  let offset = 0;
  for (const image of images) {
    const src = image.data;
    for (let i = 0; i < src.length; i += 4) {
      if ((src[i + 3] ?? 0) === 0) continue;
      data[offset] = src[i] ?? 0;
      data[offset + 1] = src[i + 1] ?? 0;
      data[offset + 2] = src[i + 2] ?? 0;
      data[offset + 3] = 255;
      offset += 4;
    }
  }
  return { width: opaque, height: 1, data };
}

/** Pads a frame into a larger transparent cell, anchored bottom-center. */
function padBottomCenter(image: PixelGrid, cellWidth: number, cellHeight: number): PixelGrid {
  if (image.width === cellWidth && image.height === cellHeight) return image;
  const output: PixelGrid = {
    width: cellWidth,
    height: cellHeight,
    data: new Uint8ClampedArray(cellWidth * cellHeight * 4),
  };
  const dx = Math.floor((cellWidth - image.width) / 2);
  const dy = cellHeight - image.height;
  const rowBytes = image.width * 4;
  for (let row = 0; row < image.height; row += 1) {
    const srcStart = row * rowBytes;
    const dstStart = ((dy + row) * cellWidth + dx) * 4;
    output.data.set(image.data.subarray(srcStart, srcStart + rowBytes), dstStart);
  }
  return output;
}

/** Content hash over dimensions and raw RGBA bytes. */
function imageKey(image: PixelGrid): string {
  const hash = createHash('sha256');
  hash.update(`${image.width}x${image.height}:`);
  hash.update(image.data);
  return hash.digest('hex');
}

function sourceRect(sprite: ExtractedSprite): ForgeSprite['source'] {
  return { x: sprite.x, y: sprite.y, width: sprite.width, height: sprite.height };
}

/** Stamps the builder identity into the metadata "meta" block. */
function brandMetadata(metadata: SpriteMetadata): SpriteMetadata {
  const meta = metadata.meta;
  if (meta === null || typeof meta !== 'object' || Array.isArray(meta)) {
    return metadata;
  }
  return {
    ...metadata,
    meta: { ...(meta as Record<string, unknown>), app: 'sprite-foundry', version: VERSION },
  };
}

/**
 * Full sprite-foundry pipeline: extract sprites from a decorated asset sheet
 * or game scene (sprite-lift), snap every cutout to a consistent pixel grid
 * with a shared palette lock (pixel-snap), then pack a clean sprite sheet with
 * engine metadata.
 *
 * Order of operations:
 *   1. Extract cutouts with sprite-lift (tight bounding boxes, no padding).
 *   2. Resolve the snap grid: fixed size, one shared auto-detected size, or
 *      one auto-detected size per sprite.
 *   3. Snap blocks, clean alpha, and optionally despeckle stray isolated
 *      pixels so noise never reaches the palette.
 *   4. Map every sprite to one shared palette (explicit palette, or one
 *      Median-Cut palette built from all sprites).
 *   5. Add the optional outline, crop transparent borders (trim), and apply
 *      the integer upscale.
 *   6. Optionally drop duplicate frames.
 *   7. Optionally pad frames into a common bottom-center aligned cell.
 *   8. Pack a uniform sheet and build engine metadata.
 */
export function forgeSprites(input: RgbaImage, options: ForgeOptions = {}): ForgeResult {
  const resolved = resolveForgeOptions(options);

  // 1. Extract tight cutouts: forge trims sprites to their exact bounds so
  //    snapping and alignment are not thrown off by source padding.
  const extracted = extractSprites(input, buildExtractOptions(resolved));
  if (extracted.sprites.length === 0) {
    throw new Error('No sprites were extracted from the input image.');
  }

  // 2. Resolve the snap grid.
  const detections = extracted.sprites.map((sprite) => detectGrid(sprite.image));
  const fixedSize = typeof resolved.grid === 'number' ? resolved.grid : null;
  const perSprite = resolved.perSpriteGrid;
  const shared = fixedSize !== null || perSprite
    ? { size: fixedSize ?? 1, detected: false }
    : chooseSharedGrid(detections);

  let gridInfo: ForgeGridInfo;
  if (fixedSize !== null) {
    gridInfo = { requested: fixedSize, mode: 'fixed', size: fixedSize, detected: false };
  } else if (perSprite) {
    gridInfo = {
      requested: 'auto',
      mode: 'per-sprite',
      size: null,
      detected: detections.some((detection) => detection.detected),
    };
  } else {
    gridInfo = { requested: 'auto', mode: 'shared', size: shared.size, detected: shared.detected };
  }

  // 3. Snap blocks, clean alpha, and optionally despeckle.
  const working: WorkingSprite[] = extracted.sprites.map((sprite, index) => {
    const detection = detections[index];
    const gridSize = fixedSize !== null
      ? fixedSize
      : perSprite
        ? (detection?.size ?? 1)
        : shared.size;
    const gridDetected = fixedSize !== null
      ? false
      : perSprite
        ? Boolean(detection?.detected)
        : shared.detected;

    const snapped = snapToGrid(sprite.image, {
      gridSize,
      mode: resolved.mode,
      alphaThreshold: resolved.alphaThreshold,
      scale: 1,
    });
    const cleaned = cleanAlpha(snapped, { threshold: resolved.alphaThreshold });
    let image = cleaned;
    let despeckled = 0;
    if (resolved.despeckle !== null) {
      const outcome = despeckleWithInfo(cleaned, resolved.despeckle);
      image = outcome.image;
      despeckled = outcome.info.changed;
    }

    return {
      sprite,
      gridSize,
      gridDetected,
      snappedWidth: snapped.width,
      snappedHeight: snapped.height,
      despeckled,
      trimmed: false,
      image,
    };
  });

  // 4. Palette lock: one explicit palette, or one Median-Cut palette built
  //    from the opaque pixels of every cleaned sprite.
  let palette: Palette | null = resolved.palette;
  if (palette === null && resolved.colors !== null) {
    palette = medianCut(unionPixels(working.map((item) => item.image)), resolved.colors);
  }
  if (palette !== null) {
    for (const item of working) {
      item.image = mapToPalette(item.image, palette, resolved.metric);
    }
  }

  // 5. Outline, optional trim, and integer upscale.
  for (const item of working) {
    let image = item.image;
    if (resolved.outline !== null) {
      image = addOutline(image, resolved.outline, resolved.outlineMode, resolved.outlineExpand);
    }
    if (resolved.trim) {
      const cropped = trim(image, { padding: resolved.trimPadding });
      image = cropped.image;
      item.trimmed = cropped.trimmed;
    }
    if (resolved.scale > 1) {
      image = upscaleNearest(image, resolved.scale);
    }
    item.image = image;
  }

  // 6. Dedupe identical frames (first occurrence wins).
  const frames: WorkingSprite[] = [];
  const duplicates: ForgeDuplicate[] = [];
  const seen = new Map<string, string>();
  for (const item of working) {
    if (resolved.dedupe) {
      const key = imageKey(item.image);
      const keptName = seen.get(key);
      if (keptName !== undefined) {
        duplicates.push({
          name: item.sprite.name,
          duplicateOf: keptName,
          source: sourceRect(item.sprite),
        });
        continue;
      }
      seen.set(key, item.sprite.name);
    }
    frames.push(item);
  }

  // 7. Optional bottom-center alignment into the largest frame cell.
  if (resolved.align === 'bottom-center') {
    let cellWidth = 0;
    let cellHeight = 0;
    for (const frame of frames) {
      if (frame.image.width > cellWidth) cellWidth = frame.image.width;
      if (frame.image.height > cellHeight) cellHeight = frame.image.height;
    }
    for (const frame of frames) {
      frame.image = padBottomCenter(frame.image, cellWidth, cellHeight);
    }
  }

  // 8. Pack the sheet and build engine metadata.
  const durationMs = resolved.fps !== null ? 1000 / resolved.fps : undefined;
  const packInputs: PackFrameInput[] = frames.map((frame) => {
    const entry: PackFrameInput = { image: frame.image, name: frame.sprite.name };
    if (durationMs !== undefined) entry.duration = durationMs;
    return entry;
  });
  const packOptions: PackOptions = {
    padding: resolved.padding,
    imageName: resolved.imageName,
  };
  if (resolved.columns !== null) packOptions.columns = resolved.columns;
  const packed = packSheet(packInputs, packOptions);

  const rectByName = new Map<string, SpriteFrameRect>();
  for (const rect of packed.frames) rectByName.set(rect.name, rect);

  const sprites: ForgeSprite[] = frames.map((frame, index) => {
    const rect = rectByName.get(frame.sprite.name);
    if (!rect) {
      throw new Error(`Internal error: packed sheet is missing frame "${frame.sprite.name}".`);
    }
    return {
      index,
      name: frame.sprite.name,
      source: sourceRect(frame.sprite),
      area: frame.sprite.area,
      parts: frame.sprite.parts,
      grid: frame.gridSize,
      gridDetected: frame.gridDetected,
      snappedWidth: frame.snappedWidth,
      snappedHeight: frame.snappedHeight,
      despeckled: frame.despeckled,
      trimmed: frame.trimmed,
      frame: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
      image: frame.image,
      colors: countColors(frame.image),
    };
  });

  const layout: SpriteSheetLayout = {
    width: packed.width,
    height: packed.height,
    frames: packed.frames,
    imageName: packed.imageName,
    defaultDuration: durationMs ?? 100,
  };
  const metadata = brandMetadata(buildMetadata(resolved.format, layout));

  // 9. Assemble diagnostics.
  const sheetColors = countColors(packed.image);
  const stats = {
    extracted: extracted.sprites.length,
    kept: sprites.length,
    duplicates: duplicates.length,
    paletteColors: palette === null ? 0 : palette.colors.length,
    sheetColors,
    despeckled: frames.reduce((total, frame) => total + frame.despeckled, 0),
    trimmedFrames: frames.filter((frame) => frame.trimmed).length,
  };
  const info: ForgeInfo = {
    inputWidth: input.width,
    inputHeight: input.height,
    mode: extracted.info.mode,
    background: extracted.info.background,
    extractStats: extracted.info.stats,
    grid: gridInfo,
    sheet: {
      width: packed.width,
      height: packed.height,
      columns: packed.columns,
      rows: packed.rows,
      cellWidth: packed.cellWidth,
      cellHeight: packed.cellHeight,
    },
    settings: resolved,
    stats,
    detections,
  };

  return {
    sheet: packed.image,
    sprites,
    duplicates,
    palette,
    metadata,
    info,
  };
}
