# Nik's Performance Hacks

![Foundry v14](https://img.shields.io/badge/Foundry-v14-orange)
[![Latest Downloads](https://img.shields.io/github/downloads/nschoenwald/niks-performance-hacks/latest/module.zip?label=latest%20downloads)](https://github.com/nschoenwald/niks-performance-hacks/releases/latest)
[![Total Downloads](https://img.shields.io/github/downloads/nschoenwald/niks-performance-hacks/module.zip?label=total%20downloads)](https://github.com/nschoenwald/niks-performance-hacks/releases)

**Nik's Performance Hacks** makes Foundry's canvas cheaper to draw, and has a profiler that shows what each part of the
canvas costs on your computer.

---

## Compatibility

- **Foundry VTT**: V14, build 14.371 or newer
- **System**: System-agnostic
- **Optional**: [libWrapper](https://github.com/ruipin/fvtt-lib-wrapper) is used when active
- **Not together with**: Prime Performance. While it is active, this module stays inactive and tells you so.
- **Languages**: English and German, see [Languages](#languages)

---

## Installation

In Foundry, open *Add-on Modules → Install Module*, paste this link into the **Manifest URL** field and click **Install**:

```text
https://github.com/nschoenwald/niks-performance-hacks/releases/latest/download/module.json
```

---

## Features

All settings are per browser, so every player can choose what helps on their own computer. All except
Canvas Render Scale are on by default.

- **Canvas Render Scale**: draws the map at 85%, 75%, 60% or 50% of Foundry's resolution and stretches it to the window.
  Helps weak graphics cards and high-resolution screens. Everything on the canvas gets softer, also names and icons.
  Sheets, chat and menus stay sharp. Changing this needs a reload.
  - The percentage is per side: at 75% Foundry draws 56% of the pixels, at 50% only a quarter.
  - 100% is what Foundry uses on your screen. Foundry's own *Pixel Ratio Resolution Scaling* setting decides that. Leave
    it on, otherwise high-resolution screens already start with fewer pixels.
- **Faster Light Animations**: animated lights such as fog, smoke patch, flame, ghost light, fairy light, vortex, star
  light and light dome, and the darkness animations, read their noise from a prepared texture instead of computing it
  for every pixel. The style stays the same, but single wisps can have another shape. Changing this needs a reload.
- **Simplify Fog, Ghost and Fairy Lights**: computes the soft movement inside these three light animations at a lower
  resolution. The light itself keeps its full resolution. Needs Faster Light Animations.
- **Faster Token Overlays**: draws the bars, borders, target marks and effect icons of all tokens together instead of
  one by one. Helps most in scenes with many tokens. Edges can look very slightly different at some zoom levels.
- **Faster Walls**: draws all walls together instead of one by one. Only matters while walls are shown, so mostly for
  GMs editing scenes with many walls.
- **Skip Empty Darkness Layer**: doesn't draw the layer for darkness sources while the scene has none. Looks the same.

### Canvas Profiler

**Configure Settings → Nik's Performance Hacks → Open Profiler** shows how many milliseconds the graphics card and the
processor need for the whole canvas and each of its layers. **Copy as Table** copies the numbers, so you can compare two
settings. Above the table you see with how many pixels the canvas is drawn.

- Compare the same scene at the same zoom, and wait a few seconds after a change.
- The milliseconds say more than the FPS, which are limited by Foundry's *Max Framerate* setting and your screen.
- Not every browser lets modules measure the graphics card. Then only the processor times are shown.
- Measuring runs only while the window is open.

---

## Languages

🇬🇧 English · 🇩🇪 Deutsch

Translations into other languages by native speakers are welcome as an issue or pull request.

---

## Credits

The ideas for the noise texture, the light fields, the token overlays and the wall sprites are from
[Prime Performance](https://github.com/Codas/foundryvtt-performance-hacks) by Codas (MIT license).

---

## Modules by Nik

All modules by Nik, with what they do: **[nschoenwald.github.io](https://nschoenwald.github.io/)**
