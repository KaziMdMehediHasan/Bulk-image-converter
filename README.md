# Facet

A liquid-glass desktop image converter with built-in background removal. Drop any number of images, pick a format, press Convert.

Built with Electron, React and TypeScript. Decoding and encoding is done by [sharp](https://sharp.pixelplumbing.com/) (libvips); background removal runs locally with [ONNX Runtime](https://onnxruntime.ai/) and the open-source IS-Net / U²-Net networks published by the [rembg](https://github.com/danielgatis/rembg) project.

## Features

- **Batch conversion** between PNG, JPG, WebP, AVIF, TIFF and GIF, or **Keep format** to leave each file in its own format (handy for background removal on its own). Reads those plus SVG, BMP and HEIC. Drop files or folders anywhere on the window, use the picker, or paste an image with Ctrl+V.
- **Quality slider** for lossy formats, optional **fit to size** (longest side, never enlarged), animated GIF/WebP kept animated.
- **Background removal** on this computer, nothing uploaded. Two networks: *Quality* (IS-Net, 176 MB) and *Fast* (U²-Net small, 5 MB), downloaded once on first use. Cut-outs keep transparency in PNG/WebP/AVIF/TIFF/GIF; for JPG output you choose the fill colour, and with Keep format a JPG original is written as PNG so the cut-out stays transparent.
- **Window materials**: Mica or Acrylic on Windows 11, native vibrancy on macOS (Tinted / Frosted), or a solid window; the glass panels skip their own blur when the OS draws the material.
- **Output control**: save beside the originals (into a folder named after the format, e.g. `webp/`, so a converted folder is already sorted) or into one folder of your choice; add a file-name suffix, overwrite or auto-number (`name (2).png`).
- **Batches**: once every image in the list has been processed, adding more starts a new batch; the finished one stays in Results.
- **Results** with before/after sizes and a side-by-side compare view on a checkerboard.
- **Liquid-glass UI** in a flat four-colour palette (white, teal `#096B72`, magenta `#D62566`, graphite `#444545`), light and dark themes, optional Mica/Acrylic on Windows 11, and a Lite rendering mode for small machines.

## Development

```bash
npm install
npm run dev
```

| Script | What it does |
| --- | --- |
| `npm run build` | Compile main, preload and renderer bundles into `out/` |
| `npm run preview` | Run the compiled app |
| `npm run typecheck` | Type-check both the Node and browser projects |
| `npm test` | Run the unit tests (Vitest) in `tests/` |
| `npm run dist` | Build the Windows installer into `release/` (`Facet-Setup-<version>.exe`, per-user NSIS installer with desktop and Start menu shortcuts; unsigned, so SmartScreen may ask once) |
| `npm run dist:mac` | On a Mac: build the macOS app into `release/` as a `.dmg` and a `.zip` for the Mac's own architecture (`dist:mac:arm64` / `dist:mac:x64` pick one). Unsigned, so the first launch is right-click → Open. A DMG can only be built on macOS; the GitHub Actions workflow in `.github/workflows/release.yml` builds Windows, Apple Silicon and Intel packages on every tag |

If `node_modules/electron/dist` is missing after install, run `node node_modules/electron/install.js`.

## Project layout

```
src/
  main/          Electron main process
    bgremove.ts    model download, ONNX inference, mask → alpha
    convert.ts     probe / thumbnail / convert pipeline (sharp)
    queue.ts       job queue with concurrency and cancel
    naming.ts      output path rules (pure, tested)
  preload/       contextBridge API (window.api)
  renderer/      React UI
    components/    ConvertTab, ResultsTab, SettingsTab, CompareModal, ui.tsx
                   Switch.tsx – the liquid-glass toggle (component + its SVG filter)
    styles/        global.css – the design system; switch.css – the toggle's styles
    assets/        displacement maps for the glass filters (generated, see tools/)
  shared/        types shared by all three
tests/           Vitest unit tests
tools/           startup-bench.mjs – launches the built app several times and reports time to first paint and to an interactive UI (`node tools/startup-bench.mjs`)
                 glassmap.py / edgemap.py – regenerate the knob and scroll-edge displacement maps (commands in their headers)
                 appicon.py – regenerates build/icon.png (1024, macOS) and build/icon.ico (Windows)
```

Models and settings live in `%APPDATA%\Facet` (`models/`, `settings.json`).

## Performance notes

Following Electron's performance guide, measured with `tools/startup-bench.mjs`:

- The default application menu is not built on Windows and Linux (`Menu.setApplicationMenu(null)`).
- sharp, the model code and ONNX Runtime load on first use, not at startup; sharp is warmed up just after the window appears.
- The main process does no synchronous disk work on hot paths: folders are expanded asynchronously and settings are written debounced.
- Queue updates are sent as patches (only the jobs that changed), and tiles and result rows are memoised.
- The Results and Settings tabs and the compare view are separate chunks, loaded when the renderer is idle.
- All three bundles are minified.
