# Changelog

All notable changes to this project will be documented in this file.

## 14.3.0

### Changed
- **Canvas Resolution** is now **Canvas Render Scale**, with percentages: 100%, 85%, 75%, 60% or 50% of the resolution Foundry uses on your screen. Before, some steps did nothing on normal screens. Your old choice is changed to the closest percentage.

### Added
- The **Canvas Profiler** shows with how many pixels the canvas is drawn.

## 14.2.2

### Changed
- The **Canvas Profiler** is back at the top of the module settings, where Foundry puts it. **Canvas Resolution** follows right below.

## 14.2.1

### Changed
- In the module settings, **Canvas Resolution** is now at the top and the **Canvas Profiler** at the bottom.

## 14.2.0

### Added
- **Canvas Resolution**: A new setting draws the map with fewer pixels. This helps weak graphics cards and high-resolution screens, but makes the map softer. Off by default.

## 14.1.0

### Added
- **Faster Token Overlays**: Scenes with many tokens are smoother, because bars, borders, target marks and effect icons are drawn together.
- **Skip Empty Darkness Layer**: Scenes without darkness sources need less of the graphics card.

## 14.0.0

First release. Requires Foundry 14.371 or newer.

### Added
- **Faster Light Animations**: Fog, smoke, flames, ghost light and similar lights need less of the graphics card.
- **Simplify Fog, Ghost and Fairy Lights**: Makes these three light animations cheaper still.
- **Faster Walls**: Scenes with many walls are smoother to edit.
- **Canvas Profiler**: Shows what the canvas and each of its layers cost on your computer.
