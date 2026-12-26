# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.1.0] - 2026-12-26

### Added

- **Despeckle cleanup** — `ForgeOptions.despeckle` accepts `true` or a `DespeckleOptions` object (`minNeighbors`, `connectivity`, `passes`, `alphaThreshold`) and removes stray isolated pixels after alpha cleanup and before palette mapping so noise never reaches the palette. CLI: `--despeckle`.
- **Transparent border trim** — `ForgeOptions.trim` and `trimPadding` crop fully transparent borders from each frame after outlining and before scaling, keeping `trimPadding` transparent pixels around the content. CLI: `--trim`, `--trim-padding <n>`.
- **Cleanup diagnostics** — `ForgeSprite.despeckled` and `ForgeSprite.trimmed`, `ForgeStats.despeckled` and `ForgeStats.trimmedFrames`, the matching manifest sprite and stats fields, and a cleanup suffix on the CLI log line when pixels were despeckled or frames were trimmed.
- **Expanded palette support** — all ten pixel-snap built-in palettes (`pico8`, `gameboy`, `endesga32`, `sweetie16`, `cga`, `c64`, `zxspectrum`, `slso8`, `nyx8`, `steam-lords`) with aliases such as `commodore64`, `spectrum`, `slso-8`, `nyx-8`, and `steamlords`, plus JASC-PAL `.pal` palette files.
- Re-exported the `DespeckleOptions` type from pixel-snap.

### Changed

- Upgraded the `pixel-snap` dependency from v1.0.0 to v1.1.0 (`323b7fc`).
- `ResolvedForgeOptions`, manifest `settings`, and manifest `stats` include the new `despeckle`, `trim`, `trimPadding`, `despeckled`, and `trimmedFrames` fields; every manifest sprite includes `despeckled` and `trimmed`.
- CLI help documents the new cleanup flags, all ten built-in palettes, and `.hex`/`.gpl`/`.pal` palette file formats; `--palette` accepts `.pal` files and all palette aliases.
- `trimPadding` requires `trim` (library and CLI), and CLI `--trim-padding` requires `--trim`.
- Palette and trim error messages mention `.pal` files and the trim prerequisite.

## [1.0.0] - 2026-12-23

### Added

- Initial public release: one-pass forge pipeline combining sprite-lift extraction (asset sheets and scene mode) with pixel-snap grid detection, snapping, alpha cleanup, palette lock (built-in palettes, `.hex`/`.gpl` files, inline palettes, shared Median-Cut), outlining, integer upscaling, dedupe, bottom-center alignment, sheet packing, and engine metadata (Phaser, Godot, Aseprite, Unity), plus batch and glob inputs, `manifest.json`, JSON summaries, and a programmatic `runCli`.

[Unreleased]: https://github.com/PIXLORA-IO/sprite-foundry/compare/v1.1.0...HEAD
[1.1.0]: https://github.com/PIXLORA-IO/sprite-foundry/releases/tag/v1.1.0
[1.0.0]: https://github.com/PIXLORA-IO/sprite-foundry/releases/tag/v1.0.0
