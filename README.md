<p align="center">
  <img src="assets/logo.svg" alt="sprite-foundry" width="560" />
</p>

<h3 align="center">Forge raw asset sheets and game screenshots into engine-ready sprite sheets.</h3>

<p align="center">
  An open-source CLI and TypeScript library from <a href="https://pixlora.io.vn">PIXLORA</a>.<br />
  Turn a decorated asset sheet or a full game-scene screenshot into palette-locked, grid-aligned, engine-ready sprite sheets in one offline pass — extraction, snapping, cleanup, palette locking, outlining, alignment, packing, and metadata.<br />
  Pure JavaScript. Zero native dependencies. No external AI APIs.
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-3b82f6?style=flat&labelColor=30363d" alt="License: MIT" /></a>
  <a href="https://www.npmjs.com/package/sprite-foundry"><img src="https://img.shields.io/badge/npm-not%20published%20yet-cb3837?style=flat&labelColor=30363d" alt="npm: not published yet" /></a>
  <a href="https://nodejs.org"><img src="https://img.shields.io/badge/node-%3E%3D18-3fb950?style=flat&labelColor=30363d" alt="Node.js >= 18" /></a>
  <a href="package.json"><img src="https://img.shields.io/badge/dependencies-3-8b5cf6?style=flat&labelColor=30363d" alt="Dependencies: 3" /></a>
</p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#demo">Demo</a> ·
  <a href="#features">Features</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#cli-reference">CLI reference</a> ·
  <a href="#library-usage">Library API</a> ·
  <a href="#contributing">Contributing</a>
</p>

---

## Install

Requires **Node.js 18 or newer**.

> **Not on npm yet.** Until the npm release goes live, install straight from GitHub — npm clones the repository and builds it locally through its `prepare` script, and fetches its `pixel-snap` and `sprite-lift` dependencies from GitHub automatically.

```bash
# Run the CLI without installing
npx github:PIXLORA-IO/sprite-foundry --help

# Or install it globally
npm install -g github:PIXLORA-IO/sprite-foundry

# Use it as a library in your project
npm install github:PIXLORA-IO/sprite-foundry
```

Once published, the shorter `npx sprite-foundry`, `npm install -g sprite-foundry`, and `npm install sprite-foundry` commands will work as usual.

`sprite-foundry` is the connector of the PIXLORA pixel-art toolchain: it runs [sprite-lift](https://github.com/PIXLORA-IO/sprite-lift) to lift clean cutouts off asset sheets and game scenes, then hands them to [pixel-snap](https://github.com/PIXLORA-IO/pixel-snap) for grid snapping, palette mapping, outlining, packing, and engine metadata. Both are included as dependencies, so one install brings the whole pipeline.

## Quick start

> Until the npm release is live, run the examples below with `npx github:PIXLORA-IO/sprite-foundry` instead of `npx sprite-foundry` (or install it globally from GitHub as shown above).

Forge every sprite out of a decorated asset sheet in one pass:

```bash
npx sprite-foundry sheet.png
# writes ./sheet-forge/ next to the input: sheet.png, sheet.json, manifest.json
```

Lock the output to a classic palette, add a dark outline, give every frame the same bottom-center aligned cell, and emit Godot metadata at 8 FPS:

```bash
npx sprite-foundry sheet.png -o ./out --palette pico8 --outline "#141013" --align bottom-center --padding 2 --fps 8 --format godot
```

> Quote hex colors (for example `"#141013"`): in Bash, PowerShell, and many shells an unquoted `#` starts a comment.

More examples:

```bash
# Shared 4x4 grid, a 16-color shared Median-Cut palette, and a 2x nearest-neighbor upscale
npx sprite-foundry sheet.png -o ./out --grid 4 --colors 16 --scale 2

# Strip stray pixels and transparent borders, then lock to a modern 8-color palette
npx sprite-foundry sheet.png -o ./clean --despeckle --trim --trim-padding 1 --palette nyx8

# Forge a full game-scene screenshot (scene mode auto-detects, or force it), dedupe repeated frames, keep per-frame PNGs
npx sprite-foundry scene.png -o ./scene-out --scene --dedupe --frames

# Keep every component separate, skip chrome removal, custom filename prefix
npx sprite-foundry sheet.png -o ./raw --group none --no-lines --no-text --no-pockets --prefix hero

# Batch forge a folder or glob (globs are expanded internally on every OS, including Windows)
npx sprite-foundry "./sheets/*.png" -o ./out --palette sweetie16 --json

# Use it from Node.js
node -e "const { forgeSprites, readPngFile, writePngFile } = require('sprite-foundry'); const r = forgeSprites(readPngFile('sheet.png'), { palette: 'pico8', outline: '#141013' }); writePngFile('out/sheet.png', r.sheet);"
```

## Demo

The 1868×1401 reference asset sheet (`assets/demo-sheet.png`) — a decorated "GAME COMPONENTS & ASSET SHEET" with an outer slate margin, a slate frame, panel dividers, title banners, tiny fragments, enclosed background pockets, and several sprites split into detached fragments — forged with `sprite-foundry assets/demo-sheet.png -o out --palette pico8 --outline "#141013" --align bottom-center --padding 2 --fps 8 --format godot`:

| Input sheet · 1868×1401 | Forged sheet · 4138×3638 · 16 colors |
| :---: | :---: |
| <img src="assets/demo-sheet.png" alt="Decorated reference asset sheet with background, frame, dividers, labels, and sprites" width="280" /> | <img src="assets/demo-forged.png" alt="Forged sprite sheet: 91 cutouts locked to PICO-8 with dark outlines, bottom-center aligned on a transparent background" width="280" /> |

- `91` sprites in reading order — extraction removes the background, frame, dividers, title, labels, and pockets automatically, and assembles satellite fragments.
- Auto-detected background: inner `#a9bac2`, outer `#7c8c9c` — no `--background` flag needed.
- Shared `1×1` snap grid: the demo sheet is native-resolution pixel art, so no periodic block grid is detected and every cutout keeps its native pixels.
- Locked to the built-in `pico8` palette (`16` colors). The final sheet uses `16` visible colors: `15` PICO-8 colors plus the `#141013` outline — the outline is applied after palette mapping, so it keeps its exact color.
- Every frame is padded into a uniform `412×362` cell, bottom-center aligned, with `2` px between cells, packed `10` columns wide (the default `ceil(sqrt(91))`).
- `--fps 8` records `0.125` s frame durations in the Godot atlas, with one `default` animation of `91` frames; `meta` records `app: "sprite-foundry"` and `version: "1.1.0"`.

## Features

- **One-pass pipeline** — extraction, grid detection, snapping, alpha cleanup, optional despeckle, palette locking, outlining, optional trim, upscaling, dedupe, alignment, packing, and engine metadata in a single offline call.
- **Scene mode** — full game-scene screenshots are detected automatically (largest foreground component covering at least 30% of the frame), or force scene mode with `--scene` / disable it with `--no-scene`.
- **Automatic or explicit background** — finds the flat inner sheet color and outer margin color, or skips detection with `--background <hex>`.
- **Chrome removal** — grid lines, the decorative frame, title banners, label pills, text, thin rules, tiny fragments, and enclosed background pockets are removed before snapping; each stage can be disabled.
- **Three grid strategies** — one shared auto-detected block size (strict-majority vote across all cutouts), a fixed size for every sprite, or a separate detected size per sprite.
- **Snap and alpha cleanup** — majority (modal color per block) or center sampling, followed by crisp 1-bit alpha at `--alpha-threshold`.
- **Despeckle and trim** — optional despeckle removes stray isolated pixels before palette mapping, and optional trim crops fully transparent borders after outlining and before scaling (`--trim-padding` keeps a transparent margin).
- **Palette lock** — ten built-in palettes (`pico8`, `gameboy`, `endesga32`, `sweetie16`, `cga`, `c64`, `zxspectrum`, `slso8`, `nyx8`, `steam-lords`), custom `.hex`/`.gpl`/`.pal` files, inline palettes, or one shared Median-Cut palette for the whole set (`--colors <n>`), with Euclidean or perceptual distance.
- **Outline and upscale** — optional 1px outer outline (4-way or 8-way, optional 1px frame expansion so it is never clipped) and integer nearest-neighbor upscaling applied after outlining and trimming.
- **Dedupe and alignment** — drop pixel-identical frames, and pad every frame into a uniform bottom-center aligned cell for ready-to-play animations.
- **Engine-ready packing** — uniform grid packing with custom `--columns`, `--padding`, per-frame durations from `--fps`, and Phaser, Godot, Aseprite, or Unity metadata branded with the generator identity.
- **Per-frame PNGs** — `--frames` writes every cleaned, palette-locked, outlined frame to `frames/<name>.png`.
- **Manifest and JSON summary** — `manifest.json` records source, background, grid, resolved settings, palette, stats, frames, and duplicates; `--json` prints a pure JSON summary with absolute paths.
- **Batch and glob inputs** — PNG files, directories, and portable globs (`*`, `?`, `**`) that behave identically on Windows, macOS, and Linux; duplicate paths process once and inputs sort naturally.
- **Scriptable** — stable exit codes, `--json` output, and a programmatic `runCli`.
- **Portable** — strict TypeScript, ESM + CommonJS + `.d.ts`, deterministic output, offline, and only three runtime dependencies (`commander`, `sprite-lift`, `pixel-snap`).

## How it works

```text
sheet.png ─▶ extract ─▶ detect grid ─▶ snap + clean alpha ─▶ despeckle ─▶ palette lock ─▶ outline ─▶ trim ─▶ upscale ─▶ dedupe ─▶ align ─▶ pack + metadata
scene.png ─▶ scene cutouts ─▶ (same forge stages)
```

### Pipeline order

`forgeSprites` runs these stages in order:

1. **Extract** — `extractSprites` from `sprite-lift` runs with tight bounding boxes (`padding: 0`) so snapping and alignment are not thrown off by source padding; the run fails with `No sprites were extracted from the input image.` when nothing is found. Extraction options (`background`, `scene`, `group`, `minArea`, `innerTolerance`, `outerTolerance`, `removeLines`, `removeText`, `removePockets`, `namePrefix`) are passed straight through. See [sprite-lift's How it works](https://github.com/PIXLORA-IO/sprite-lift#how-it-works) for the sheet chrome, pocket, satellite, and scene heuristics.
2. **Resolve the snap grid** — every cutout is measured with `detectGrid` (pixel-snap), then the run uses a fixed size, one shared auto-detected size, or one detected size per sprite (see below).
3. **Snap, clean alpha, and despeckle** — `snapToGrid` collapses each block with `mode` (`majority` or `center`) and `alphaThreshold`; `cleanAlpha` enforces crisp 1-bit transparency. With `despeckle` (`true` or a `DespeckleOptions` object), `despeckleWithInfo` removes stray isolated pixels so noise never reaches the palette; the changed pixel count is recorded per sprite. Snapped dimensions are recorded per sprite.
4. **Palette lock** — when a palette is given, it is resolved with `loadPalette` (built-in names, `.hex`/`.gpl`/`.pal` files, or inline palettes); when `colors` is given, one Median-Cut palette (named `median-cut`) is built from the opaque pixels of every snapped sprite. `mapToPalette` then maps every sprite with `metric`.
5. **Outline, trim, and upscale** — `addOutline` adds the optional 1px outer outline (`outlineMode`, `outlineExpand`); with `trim`, `trim` crops fully transparent borders and keeps `trimPadding` transparent pixels around the content; `upscaleNearest` applies the integer `scale` last, so outlines and trim padding scale with the frame.
6. **Dedupe** — with `dedupe`, frames are keyed by a SHA-256 hash of `${width}x${height}:` plus the raw RGBA bytes. The first occurrence wins; dropped frames are listed in `duplicates` with the name of the kept frame and their source rectangle.
7. **Align** — with `align: "bottom-center"`, every kept frame is padded into the largest kept frame's cell: horizontal offset `floor((cellWidth - width) / 2)`, vertical offset `cellHeight - height`.
8. **Pack and metadata** — `packSheet` places frames in uniform cells sized to the largest frame (top-left inside each cell, frames in order, `padding` as a transparent gap between cells, columns defaulting to `ceil(sqrt(frame count))`). With `fps`, each frame's duration is `1000 / fps` ms. `buildMetadata` renders the chosen format and the `meta` block is stamped with `app: "sprite-foundry"` and `version`.

The input `RgbaImage` is never mutated. PNG helpers (`readPngFile`, `writePngFile`) are re-exported from `pixel-snap`.

### Grid detection and the shared majority rule

`detectGrid` averages color-transition strength into horizontal and vertical edge profiles and tests candidate block sizes from 2 to 64 (bounded by half the smaller image side). A candidate is accepted when it shows a dominant edge phase at block boundaries with low interior activity (crisp grids) or a strong boundary band within 1–2 px (blurred/anti-aliased upscales), and falls back to `{ size: 1, confidence: 0, detected: false }` when no periodic structure exists.

| Mode | Flag / option | Behavior |
| --- | --- | --- |
| Shared auto (default) | `--grid auto`, `grid: "auto"` | Each cutout is detected independently, then one shared size is chosen. A candidate must be detected by a **strict majority of all cutouts** (`votes * 2 > total`), so sparse or hole-punched cutouts cannot halve a native sheet — flat sprites count against every candidate. Qualifying sizes rank by summed confidence, then vote count, then smaller size. When none qualify, the shared grid is `1×1` (`detected: false`). |
| Fixed | `--grid <n>`, `grid: <n>` | Every sprite snaps to the same explicit block size; no detection runs. |
| Per-sprite | `--per-sprite-grid`, `perSpriteGrid: true` | Each sprite uses its own detection result (`1×1` when nothing is detected). `grid.size` is `null` and `grid.detected` is `true` when at least one sprite was detected. |

`--grid <n>` and `--per-sprite-grid` are mutually exclusive, as are `--palette` and `--colors`.

### Palette lock

| Name | Aliases | Colors | Credit |
| --- | --- | --- | --- |
| `pico8` | `pico-8` | 16 | PICO-8 palette by Lexaloffle Games |
| `gameboy` | `game-boy`, `gameboy-dmg`, `gb`, `dmg` | 4 | Classic Game Boy (DMG) green palette |
| `endesga32` | `endesga-32`, `edg32` | 32 | Endesga 32 by Endesga |
| `sweetie16` | `sweetie-16` | 16 | Sweetie 16 by GrafxKid |
| `cga` | — | 4 | IBM CGA mode 4 hardware palette |
| `c64` | `commodore64`, `commodore-64` | 16 | Commodore 64 hardware palette |
| `zxspectrum` | `zx-spectrum`, `spectrum`, `zx` | 15 | ZX Spectrum by Polyducks |
| `slso8` | `slso-8` | 8 | SLSO8 by Luis Miguel Maldonado |
| `nyx8` | `nyx-8` | 8 | NYX8 by Javier Guerrero |
| `steam-lords` | `steamlords` | 16 | Steam Lords by Slynyrd |

- Built-in names are matched case-insensitively, and spaces or underscores normalize to hyphens (`STEAM LORDS` resolves to `steam-lords`). Palette values are included for convenience; check each palette's license/terms for your use case.
- **Custom files:** `.hex` (Lospec-style, one hex color per line, `#`-prefixed lines with non-hex text are comments), `.gpl` (GIMP palette, `GIMP Palette` header required, `Name:` sets the palette name), and `.pal` (JASC-PAL: `JASC-PAL` header, version line such as `0100`, color count, then one `R G B` line per color). The format is auto-detected from the content. The palette name for `.hex` and `.pal` files is the file's basename.
- **Shared Median-Cut palette:** `--colors <n>` (1–65536) builds one palette from the opaque pixels of every snapped sprite, so the whole output sheet shares the same colors. The palette is named `median-cut`.
- **Mapping metric:** `euclidean` (default, plain RGB distance) or `perceptual` (redmean-weighted RGB distance); ties keep the first palette entry, so results are stable. Transparent pixels stay transparent.
- **Ordering:** palette mapping runs before outlining, so the outline keeps its exact hex color. `stats.paletteColors` is the size of the resolved palette; `stats.sheetColors` counts the unique visible colors actually on the final sheet.

### Despeckle, trim, outline, dedupe, and alignment

- **Despeckle:** when `despeckle` is enabled, every snapped and alpha-cleaned sprite runs through `despeckleWithInfo` before palette mapping. Defaults are `minNeighbors: 1`, `connectivity: 8`, `passes: 1`, and `alphaThreshold: 128`. A visible pixel with fewer than `minNeighbors` same-color neighbors (5-bit RGB buckets across the 4-way or 8-way neighborhood) is recolored to the modal stable neighbor bucket, or cleared to transparent when transparent neighbors dominate the vote. Solid fills, blobs, and lines survive; `minNeighbors: 0` makes despeckle a no-op. `sprite.despeckled` counts pixels recolored or removed, and `stats.despeckled` sums it over packed frames.
- **Trim:** with `trim: true`, fully transparent borders are cropped from each frame after outlining (and palette/despeckle) and before scaling, keeping `trimPadding` transparent pixels around the content (`trimPadding` requires `trim` and must be an integer `>= 0`). `sprite.trimmed` is `true` when the frame shrank, `stats.trimmedFrames` counts trimmed packed frames, and `snappedWidth` / `snappedHeight` still report the pre-trim snapped size.
- **Outline:** `addOutline` outlines pixels with alpha `>= 128` without touching existing solid pixels; outline pixels never chain outward. In 4-way mode only N/S/E/W neighbors are outlined (diagonal corners stay transparent); 8-way mode includes diagonals. The outline is clipped at the frame edge unless `outlineExpand` pads every frame by 1px on every side first.
- **Dedupe:** frames that hash identically to an earlier final frame are dropped. Frame names keep the extractor's numbering, so gaps can appear (for example `sprite-001`, `sprite-003`, ...); `duplicates` lists each dropped frame with `name`, `duplicateOf`, and `source`.
- **Alignment:** `bottom-center` pads every kept frame into the largest kept frame's cell so every frame on the sheet has identical dimensions and stands on the same baseline.

### Packing and metadata formats

`packSheet` uses uniform cells and places each frame top-left in its cell, in sheet order. `padding` adds a transparent gap between cells (not on the outer border). `--columns` must not exceed the kept frame count.

With `--fps <n>`, each frame's duration is `1000 / fps` ms. Without it, no per-frame durations are recorded.

| Format | Shape | Notes |
| --- | --- | --- |
| `phaser` (default) | Phaser 3 JSON Hash atlas | `frames[name] = { frame: { x, y, w, h }, rotated, trimmed, spriteSourceSize, sourceSize }`, plus `meta` with `app`, `version`, `image`, `format: "RGBA8888"`, `size: { w, h }`, and `scale: 1`. |
| `godot` | Godot-oriented JSON atlas | `texture`, `format: "RGBA8888"`, `size: { width, height }`, `frames[]` with `index`, `name`, `region: { x, y, width, height }`, and `duration` in seconds, `animations` with a `default` entry listing all frame indices (`loop: true`), and `meta: { app, version }`. |
| `aseprite` | Aseprite JSON Hash | Same frame rects as Phaser, plus per-frame `duration` in milliseconds (rounded, minimum 1), `meta.scale: "1"`, and a `frameTags` entry named `animation` spanning all frames. |
| `unity` | TexturePacker-style JSON Hash | Adds `filename` and `pivot: { x: 0.5, y: 0.5 }` to each frame entry. |

The Godot output is a JSON atlas description rather than a native `.tres`/`.tscn` resource: use `texture` and each frame's `region` to build `AtlasTexture` regions, and `animations[].frames` for playback order. Every format records `meta.app: "sprite-foundry"` and the library `meta.version`.

Example Godot metadata from `sprite-foundry sheet.png -o out --palette pico8 --outline "#141013" --align bottom-center --padding 1 --fps 10 --format godot` on a 300×200 four-sprite sheet (abbreviated):

```json
{
  "texture": "sheet.png",
  "format": "RGBA8888",
  "size": { "width": 105, "height": 81 },
  "frames": [
    {
      "index": 0,
      "name": "sprite-001",
      "region": { "x": 0, "y": 0, "width": 52, "height": 40 },
      "duration": 0.1
    }
  ],
  "animations": [{ "name": "default", "frames": [0, 1, 2, 3], "loop": true }],
  "meta": { "app": "sprite-foundry", "version": "1.1.0" }
}
```

## CLI reference

```text
Usage: sprite-foundry [options] <inputs...>
```

Inputs may be PNG files, directories (all top-level `*.png` files inside are processed, non-recursively), or glob patterns (`*`, `?`, `**`). Glob and directory results are sorted naturally (case-insensitive, numeric-aware), and duplicate resolved paths are processed once.

### Options

| Option | Default | Description |
| --- | --- | --- |
| `-o, --output <dir>` | see below | Output directory. Required for multiple inputs. |
| `--prefix <name>` | `sprite` | Filename prefix for sprites. Letters, digits, `_`, and `-`, starting with a letter or digit. |
| `--background <hex>` | auto | Explicit sheet background color, skipping auto-detection (e.g. `"#a9bac2"`). |
| `--scene` | auto | Force scene mode: segment a full game scene into object cutouts. |
| `--no-scene` | auto | Disable automatic scene mode and always use the flat-sheet pipeline. |
| `--inner-tolerance <n>` | `26` | Max RGB distance from the inner background center. |
| `--outer-tolerance <n>` | `28` | Max RGB distance from the outer margin center. |
| `--min-area <n>` | `80` | Drop foreground components smaller than N pixels. |
| `--group <mode>` | `satellite` | Grouping mode: `satellite`, `bbox`, `gap`, or `none`. |
| `--no-lines` | off | Keep grid lines, separators, and the decorative frame. |
| `--no-text` | off | Keep title banners, label pills, text, and thin rules. |
| `--no-pockets` | off | Keep enclosed background-colored pockets. |
| `-g, --grid <size>` | `auto` | Pixel block size (`>= 1`), or `auto` to detect one shared grid. |
| `--per-sprite-grid` | off | Detect a separate grid size for every sprite. Cannot be combined with a fixed `--grid`. |
| `--mode <mode>` | `majority` | Snap sampling: `majority` (modal color per block) or `center`. |
| `--alpha-threshold <0-255>` | `128` | Alpha cutoff for crisp 1-bit transparency. |
| `--despeckle` | off | Remove stray isolated pixels after alpha cleanup, before palette mapping. |
| `-c, --colors <n>` | — | Build one shared Median-Cut palette of N colors (`1`–`65536`) for all sprites. Mutually exclusive with `--palette`. |
| `-p, --palette <name\|path>` | — | Lock all sprites to a built-in palette name or a `.hex`/`.gpl`/`.pal` palette file. Mutually exclusive with `--colors`. |
| `--metric <metric>` | `euclidean` | Palette distance metric: `euclidean` or `perceptual`. |
| `--outline <hex>` | — | Add a crisp 1px outer outline in this color (e.g. `"#141013"`). |
| `--outline-mode <4\|8>` | `4` | Outline connectivity: 4-way or 8-way. |
| `--outline-expand` | off | Expand each frame by 1px on every side so the outline is never clipped. |
| `--trim` | off | Crop fully transparent borders from each frame (after outlining, before scaling). |
| `--trim-padding <n>` | `0` | Transparent pixels kept around trimmed content. Requires `--trim`. |
| `-s, --scale <n>` | `1` | Integer nearest-neighbor upscale applied after outlining and trimming. |
| `--align <mode>` | `none` | Frame alignment inside the packed cell: `none` or `bottom-center`. |
| `--dedupe` | off | Drop frames whose final pixels duplicate an earlier frame. |
| `--columns <n>` | `ceil(sqrt(frame count))` | Number of columns on the output sheet. |
| `--padding <n>` | `0` | Transparent padding between packed cells. |
| `--fps <n>` | — | Frame rate used to compute frame durations (`1000 / fps` ms per frame). |
| `--format <format>` | `phaser` | Metadata format: `phaser`, `godot`, `aseprite`, or `unity`. |
| `--frames` | off | Also write each cleaned frame to `frames/<name>.png`. |
| `--json` | off | Print a machine-readable JSON summary to stdout instead of human-readable log lines. |
| `-V, --version` | — | Print the version number. |
| `-h, --help` | — | Print help. |

### Output behavior

**Single input** (one PNG file after input resolution)

- Without `-o`: writes `<input-dir>/<base>-forge/`.
- With `-o <dir>`: writes directly into `<dir>` (no `-forge` suffix).
- Output must be a directory: an existing file or a path ending in `.png` is rejected.

**Batch input** (directory, glob, or several files resolving to more than one PNG)

- Requires `-o <dir>`; writes each input to `<dir>/<base>-forge/`.
- Fails fast if multiple inputs map to the same output directory name.
- A single input that resolves from repeated matching paths is not treated as a batch.

**Files written into each output directory**

- `sheet.png` — the forged sprite sheet.
- `sheet.json` — engine metadata in the selected `--format` (`imageName` is always `sheet.png`).
- `manifest.json` — generator, source, background, grid, settings, palette, stats, sheet layout, sprites, and duplicates.
- `frames/<name>.png` — one PNG per kept frame, with `--frames`.

**Human-readable logs** (stdout, unless `--json`):

```text
sheet.png -> sheet-forge: 4 sprites (300x200, background #a9bac2, sheet mode, grid 1 shared, no palette lock, sheet 104x80)
Wrote sheet-forge/sheet.png
Wrote sheet-forge/sheet.json (phaser metadata)
Wrote sheet-forge/manifest.json
```

With palette lock, outline, alignment, padding, FPS, and Godot metadata:

```text
sheet.png -> out: 4 sprites (300x200, background #a9bac2, sheet mode, grid 1 shared, palette pico8 (16 colors), sheet 105x81)
Wrote out/sheet.png
Wrote out/sheet.json (godot metadata)
Wrote out/manifest.json
```

With `--frames`, one more line is logged: `Wrote out/frames/ (4 frames)` (the path separator follows the platform).

When `--despeckle` rewrites pixels or `--trim` crops frames, the summary line appends cleanup counts inside the parentheses — for example `..., sheet 80x32, 1 despeckled)` or `..., sheet 5x2, 1 trimmed)`. Each count is omitted when zero, so default logs are unchanged.

**Exit codes and errors**

- Exit code `0` on success, `1` on failure.
- Human-readable errors go to stderr as `sprite-foundry: error: <message>`.
- With `--json`, runtime errors are printed to stdout as `{ "ok": false, "error": "<message>" }`; Commander option syntax errors still go to stderr.

### JSON manifest

`manifest.json` records everything needed to trace, re-run, or place the forged frames:

```json
{
  "generator": { "name": "sprite-foundry", "version": "1.1.0" },
  "source": { "file": "sheet.png", "width": 300, "height": 200 },
  "mode": "sheet",
  "background": { "inner": "#a9bac2", "outer": "#7c8c9c", "explicit": false },
  "grid": { "requested": "auto", "mode": "shared", "size": 1, "detected": false },
  "settings": {
    "background": null,
    "scene": "auto",
    "group": "satellite",
    "minArea": 80,
    "innerTolerance": 26,
    "outerTolerance": 28,
    "removeLines": true,
    "removeText": true,
    "removePockets": true,
    "namePrefix": "sprite",
    "grid": "auto",
    "perSpriteGrid": false,
    "mode": "majority",
    "alphaThreshold": 128,
    "despeckle": null,
    "palette": null,
    "colors": null,
    "metric": "euclidean",
    "outline": null,
    "outlineMode": 4,
    "outlineExpand": false,
    "trim": false,
    "trimPadding": 0,
    "scale": 1,
    "align": "none",
    "dedupe": false,
    "columns": null,
    "padding": 0,
    "fps": null,
    "format": "phaser",
    "imageName": "sheet.png"
  },
  "palette": null,
  "stats": { "extracted": 4, "kept": 4, "duplicates": 0, "paletteColors": 0, "sheetColors": 5, "despeckled": 0, "trimmedFrames": 0 },
  "sheet": {
    "file": "sheet.png",
    "width": 104,
    "height": 80,
    "columns": 2,
    "rows": 2,
    "cellWidth": 52,
    "cellHeight": 40
  },
  "metadata": "sheet.json",
  "count": 4,
  "sprites": [
    {
      "name": "sprite-001",
      "file": null,
      "source": { "x": 40, "y": 58, "width": 40, "height": 32 },
      "area": 1280,
      "parts": 1,
      "grid": 1,
      "gridDetected": false,
      "snappedWidth": 40,
      "snappedHeight": 32,
      "despeckled": 0,
      "trimmed": false,
      "frame": { "x": 0, "y": 0, "width": 40, "height": 32 },
      "colors": 1
    },
    {
      "name": "sprite-002",
      "file": null,
      "source": { "x": 170, "y": 56, "width": 48, "height": 36 },
      "area": 1728,
      "parts": 1,
      "grid": 1,
      "gridDetected": false,
      "snappedWidth": 48,
      "snappedHeight": 36,
      "despeckled": 0,
      "trimmed": false,
      "frame": { "x": 52, "y": 0, "width": 48, "height": 36 },
      "colors": 1
    },
    {
      "name": "sprite-003",
      "file": null,
      "source": { "x": 52, "y": 104, "width": 22, "height": 22 },
      "area": 288,
      "parts": 1,
      "grid": 1,
      "gridDetected": false,
      "snappedWidth": 22,
      "snappedHeight": 22,
      "despeckled": 0,
      "trimmed": false,
      "frame": { "x": 0, "y": 40, "width": 22, "height": 22 },
      "colors": 1
    },
    {
      "name": "sprite-004",
      "file": null,
      "source": { "x": 168, "y": 108, "width": 52, "height": 40 },
      "area": 1700,
      "parts": 2,
      "grid": 1,
      "gridDetected": false,
      "snappedWidth": 52,
      "snappedHeight": 40,
      "despeckled": 0,
      "trimmed": false,
      "frame": { "x": 52, "y": 40, "width": 52, "height": 40 },
      "colors": 2
    }
  ],
  "duplicates": []
}
```

- `mode` is the extraction pipeline that produced the cutouts: `"sheet"` or `"scene"`.
- `background.explicit` is `true` when `--background` was supplied; `settings.background` then stores the normalized hex color, otherwise `null`.
- `grid.requested` is `"auto"` or the fixed size; `grid.mode` is `"shared"`, `"fixed"`, or `"per-sprite"`; `grid.size` is `null` in per-sprite mode; `grid.detected` is `true` only when auto-detection supplied the grid.
- `settings` echoes the fully resolved options. `settings.palette` is the resolved palette name (for example `"pico8"`, a `.hex`/`.pal` basename, `"median-cut"`, or a `.gpl` `Name:`), or `null`; the full color list lives in `palette`. `settings.despeckle` is `null` or the resolved `{ minNeighbors, connectivity, passes, alphaThreshold }` object.
- `palette` is `{ "name", "colors": ["#rrggbb", ...] }` when a palette lock is active, otherwise `null`.
- `stats.extracted` counts cutouts from extraction, `stats.kept` the frames packed onto the sheet, `stats.duplicates` the frames dropped by `--dedupe`, `stats.paletteColors` the resolved palette size (`0` without a palette lock), and `stats.sheetColors` the unique visible colors on the final sheet; `stats.despeckled` sums pixels despeckled over packed frames and `stats.trimmedFrames` counts packed frames cropped by `--trim`.
- `sheet` holds the packed sheet geometry: total size, grid shape, and the uniform cell size.
- Each sprite records `source` (tight box on the input image), `area` (opaque pixels in the cutout after pocket removal), `parts` (source components merged into the sprite), `grid` / `gridDetected` (block size used, and whether it was auto-detected), `snappedWidth` / `snappedHeight` (after snapping, before outline, trim, scale, and alignment padding), `despeckled` (pixels recolored or removed by despeckle), `trimmed` (true when trim cropped transparent borders from this frame), `frame` (rectangle on the packed sheet, equal to the final frame size), `colors` (unique visible colors in the final frame), and `file` (`frames/<name>.png` with `--frames`, otherwise `null`).
- `duplicates` lists dropped frames with `name`, `duplicateOf` (the kept frame it matched), and `source`.

### JSON summaries

With `--json`, stdout contains only JSON:

```json
{
  "ok": true,
  "command": "forge",
  "outputs": [
    {
      "input": "/abs/path/sheet.png",
      "outputDir": "/abs/path/out",
      "sheet": "/abs/path/out/sheet.png",
      "metadata": "/abs/path/out/sheet.json",
      "manifest": "/abs/path/out/manifest.json",
      "framesDir": null,
      "width": 300,
      "height": 200,
      "mode": "sheet",
      "background": { "inner": "#a9bac2", "outer": "#7c8c9c", "explicit": false },
      "grid": { "requested": "auto", "mode": "shared", "size": 1, "detected": false },
      "palette": null,
      "count": 4,
      "stats": { "extracted": 4, "kept": 4, "duplicates": 0, "paletteColors": 0, "sheetColors": 5, "despeckled": 0, "trimmedFrames": 0 },
      "layout": { "width": 104, "height": 80, "columns": 2, "rows": 2, "cellWidth": 52, "cellHeight": 40 },
      "sprites": [
        {
          "name": "sprite-001",
          "file": null,
          "source": { "x": 40, "y": 58, "width": 40, "height": 32 },
          "area": 1280,
          "parts": 1,
          "grid": 1,
          "gridDetected": false,
          "snappedWidth": 40,
          "snappedHeight": 32,
          "despeckled": 0,
          "trimmed": false,
          "frame": { "x": 0, "y": 0, "width": 40, "height": 32 },
          "colors": 1
        }
      ],
      "duplicates": []
    }
  ]
}
```

All paths in a summary are absolute (`framesDir` is `null` without `--frames`; each sprite's `file` is `null` or the absolute path of its PNG). `sprites` is abbreviated above for readability. `layout` mirrors the manifest's `sheet` geometry.

## Library usage

`sprite-foundry` ships ESM, CommonJS, and TypeScript declarations.

### TypeScript / ESM: full pipeline

```ts
import { writeFileSync } from 'node:fs';
import { forgeSprites, readPngFile, writePngFile } from 'sprite-foundry';

const sheet = readPngFile('sheet.png');

const result = forgeSprites(sheet, {
  despeckle: true,        // strip stray isolated pixels before palette mapping
  palette: 'pico8',        // built-in name, .hex/.gpl/.pal path, or inline Palette; or use colors: 16
  outline: '#141013',      // optional 1px outer outline
  outlineExpand: true,     // never clip the outline at the frame edge
  trim: true,              // crop transparent borders after outlining
  trimPadding: 1,          // keep a 1px transparent margin around trimmed content
  align: 'bottom-center',  // uniform animation frames
  padding: 2,              // transparent gap between packed cells
  fps: 10,                 // 100 ms frame durations
  format: 'godot',         // phaser | godot | aseprite | unity
});

writePngFile('out/sheet.png', result.sheet);
writeFileSync('out/sheet.json', `${JSON.stringify(result.metadata, null, 2)}\n`);

for (const sprite of result.sprites) {
  console.log(sprite.name, sprite.grid, sprite.frame, sprite.colors, sprite.despeckled, sprite.trimmed);
}
console.log(result.info.stats, result.info.grid, result.info.sheet);
```

`forgeSprites` returns the packed `sheet`, every kept frame in `sprites` (with its final `image`, sheet `frame`, `source` box, snap `grid`, `colors`, and cleanup `despeckled` / `trimmed` diagnostics), the resolved `palette` (explicit or Median-Cut, or `null`), engine `metadata`, dropped `duplicates`, and `info` diagnostics (input size, extraction `mode`, `background`, `grid`, `sheet` layout, resolved `settings`, `stats` including cleanup counts, and per-sprite `detections`). The input image is never mutated.

### CommonJS

```js
const { forgeSprites, readPngFile, writePngFile } = require('sprite-foundry');

const input = readPngFile('sheet.png');
const { sheet, metadata, sprites } = forgeSprites(input, {
  grid: 4,
  colors: 16,
  outline: '#141013',
  dedupe: true,
});

writePngFile('out/sheet.png', sheet);
console.log(sprites.length, 'frames', metadata.meta);
```

### Scene mode

```ts
import { forgeSprites, readPngFile, writePngFile } from 'sprite-foundry';

// scene: 'auto' (default) switches to scene mode when the largest foreground component covers >= 30% of the frame.
const result = forgeSprites(readPngFile('scene.png'), { palette: 'endesga32', dedupe: true });
if (result.info.mode === 'scene') {
  console.log(result.sprites.length, 'objects,', result.duplicates.length, 'duplicates dropped');
}
writePngFile('out/sheet.png', result.sheet);
```

### Palette lock options

```ts
import { forgeSprites, readPngFile } from 'sprite-foundry';

const input = readPngFile('sheet.png');

// Built-in palette (case-insensitive; aliases such as "pico-8", "edg32", "STEAM LORDS", or "nyx-8" work)
forgeSprites(input, { palette: 'pico8' });

// Modern 8-color built-in
forgeSprites(input, { palette: 'slso8' });

// Custom palette file (.hex, .gpl, or .pal; format is auto-detected from content)
forgeSprites(input, { palette: './palettes/ember.gpl', metric: 'perceptual' });
forgeSprites(input, { palette: './palettes/ember.pal' });

// Inline palette
forgeSprites(input, {
  palette: {
    name: 'ember',
    colors: [
      { r: 26, g: 28, b: 44, name: 'ink' },
      { r: 239, g: 125, b: 87, name: 'ember' },
      { r: 255, g: 205, b: 117, name: 'gold' },
    ],
  },
});

// One shared Median-Cut palette built from the opaque pixels of all sprites
forgeSprites(input, { colors: 16 });

// No palette lock: colors stay untouched
forgeSprites(input);
```

### Option reference (`ForgeOptions`)

| Option | Default | Description |
| --- | --- | --- |
| `background` | auto | Explicit background color: `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa` (alpha ignored; leading `#` optional), or `{ r, g, b }`. |
| `scene` | `auto` | Extraction pipeline: `auto` (switch to scene mode when one foreground component covers at least 30% of the frame), `off` (flat sheets only), or `force` (always scene mode). |
| `group` | `satellite` | How separate components merge into one sprite: `satellite`, `bbox`, `gap`, or `none`. |
| `minArea` | `80` | Drop foreground components smaller than this many pixels. |
| `innerTolerance` | `26` | Max RGB distance from the inner background center. |
| `outerTolerance` | `28` | Max RGB distance from the outer margin center. |
| `removeLines` | `true` | Remove grid lines, separators, and the decorative frame. |
| `removeText` | `true` | Remove title banners, label pills, text, and thin rules. |
| `removePockets` | `true` | Punch out enclosed background-colored pockets. |
| `namePrefix` | `sprite` | Filename prefix for sprites. Letters, digits, `_`, and `-`, starting with a letter or digit. |
| `grid` | `auto` | Block size (`>= 1`) or `auto` for the shared majority-rule detection. |
| `perSpriteGrid` | `false` | Detect a separate grid size per sprite; cannot be combined with a fixed `grid`. |
| `mode` | `majority` | Snap sampling: `majority` (modal color per block) or `center`. |
| `alphaThreshold` | `128` | Alpha cutoff (`0`–`255`) for crisp 1-bit transparency; pixels at or above become opaque. |
| `despeckle` | `false` | Remove stray isolated pixels after alpha cleanup and before palette mapping. `true` uses defaults, or pass `{ minNeighbors, connectivity, passes, alphaThreshold }`. |
| `palette` | — | Built-in palette name, `.hex`/`.gpl`/`.pal` path, or inline `Palette`. Mutually exclusive with `colors`. |
| `colors` | — | Build one shared Median-Cut palette of `1`–`65536` colors from all sprites; its name is `median-cut`. Mutually exclusive with `palette`. |
| `metric` | `euclidean` | Palette distance metric: `euclidean` or `perceptual` (redmean-weighted RGB). |
| `outline` | — | Outline color as a hex string or `{ r, g, b }`; omit to disable. |
| `outlineMode` | `4` | Outline connectivity: `4` (N/S/E/W) or `8` (includes diagonals). |
| `outlineExpand` | `false` | Pad every frame by 1px per side before outlining so the outline is never clipped. |
| `trim` | `false` | Crop fully transparent borders from each frame after outlining and before scaling. |
| `trimPadding` | `0` | Transparent pixels kept around trimmed content; requires `trim`. |
| `scale` | `1` | Integer nearest-neighbor upscale applied after outlining and trimming. |
| `align` | `none` | Frame alignment: `none` (tight frames) or `bottom-center` (pad into the largest cell). |
| `dedupe` | `false` | Drop frames whose final pixels duplicate an earlier frame (first occurrence wins). |
| `columns` | auto | Columns on the packed sheet; defaults to `ceil(sqrt(frame count))`. |
| `padding` | `0` | Transparent padding gap between packed cells. |
| `fps` | — | Frame rate; frame durations become `1000 / fps` ms. |
| `format` | `phaser` | Metadata format: `phaser`, `godot`, `aseprite`, or `unity`. |
| `imageName` | `sheet.png` | Texture filename recorded in metadata (library only; the CLI always writes `sheet.png`). |

Invalid values throw `TypeError`, `RangeError`, or `Error` from `resolveForgeOptions` before any image work starts. In `ResolvedForgeOptions`, `background` and `outline` are normalized `#rrggbb` strings (or `null`), `palette` is a resolved `Palette` object (or `null`), and `despeckle` is a resolved `Required<DespeckleOptions>` object (or `null`).

## API reference

### Pipeline

| Export | Description |
| --- | --- |
| `forgeSprites(image, options?)` | Full forge pipeline; returns `ForgeResult` without mutating the input. |
| `resolveForgeOptions(options?)` | Validates and resolves `ForgeOptions` into `ResolvedForgeOptions`. |
| `DEFAULT_FORGE_OPTIONS` | Frozen default `ResolvedForgeOptions`. |
| `ALIGN_MODES` | `['none', 'bottom-center']`. |

### PNG I/O and constants

| Export | Description |
| --- | --- |
| `readPngFile(filePath)` / `writePngFile(filePath, image)` | PNG file helpers re-exported from `pixel-snap` (parent directories are created on write). |
| `VERSION` | Library version string. |

Result and option shapes are exported as TypeScript types: `ForgeOptions`, `ResolvedForgeOptions`, `ForgeGridMode`, `ForgeGridInfo`, `ForgeSheetInfo`, `ForgeSprite`, `ForgeDuplicate`, `ForgeStats`, `ForgeInfo`, `ForgeResult`, `AlignMode`, and `GridRequest`, plus re-exported `BackgroundInfo`, `ColorValue`, `DespeckleOptions`, `DistanceMetric`, `ExtractMode`, `ExtractStats`, `GridDetection`, `GroupMode`, `MetadataFormat`, `OutlineMode`, `Palette`, `PixelGrid`, `Rect`, `RgbaImage`, `SceneMode`, `SnapMode`, and `SpriteMetadata`.

The CLI is also importable for programmatic use: `src/cli.ts` exports `runCli(argv, io?)` (returns the exit code; `io` accepts `writeStdout`, `writeStderr`, and `cwd`) and the manifest/summary types (`ForgeManifest`, `ForgeSummary`, `ForgeOutputSummary`, `ManifestSprite`, `ManifestDuplicate`, `ManifestPalette`, `ManifestSettings`, `ManifestBackground`).

## Development

```bash
npm install        # installs the git-pinned sprite-lift and pixel-snap (their prepare scripts build dist/)
npm run typecheck  # tsc --noEmit (strict)
npm test           # vitest run
npm run build      # tsup -> dist/ (ESM, CJS, .d.ts, CLI binary)
npm run dev        # tsup --watch
```

- `sprite-lift` and `pixel-snap` are pinned to exact GitHub commits in `package.json` and ship ESM, CJS, and `.d.ts` after their `prepare` build; installing from a clone therefore needs git and GitHub access.
- GitHub Actions CI runs `typecheck`, `test`, `build`, and a CLI smoke check on **Node 18, 20, and 22** across **Ubuntu, Windows, and macOS**.
- Tests use synthetic PNG fixtures generated in code (decorated asset sheets, scaled art, dedupe sheets, speckled and flagpole sheets for cleanup, and a gradient full scene) — there are no binary fixtures or network calls. CLI tests drive `runCli` in-process.

## Contributing

Contributions are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) before opening an issue or pull request, follow the [Code of Conduct](CODE_OF_CONDUCT.md), and report security issues privately as described in [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE) © PIXLORA

Built for the indie gamedev community by PIXLORA (https://pixlora.io.vn)

