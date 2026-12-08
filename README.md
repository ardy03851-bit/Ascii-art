# ASCII Art Studio

A professional, browser-based ASCII art studio. Draw, paint, select, layer, convert images to ASCII, and export — on desktop, iPad and phone (mouse, touch and Apple Pencil).

**Zero runtime dependencies.** Plain HTML/CSS/JavaScript — no build step, no framework.

## Quick start

```bash
npm start          # serves the app at http://localhost:8080
```

Or just open `index.html` directly in a browser (everything works from `file://` too).

## Tests

```bash
npm test           # unit tests (node:test) — engine, color, history, grids
npm run test:e2e   # browser E2E (puppeteer-core) — ~97 checks + screenshots
npm run test:all   # both
```

E2E writes screenshots to `tests/screenshots/` (git-ignored).

> **E2E browser note:** `tests/e2e.js` launches Chromium via `puppeteer-core` + `@sparticuz/chromium` (dev-only deps). If `/tmp` was cleared, the binary re-extracts automatically on launch; shared libraries come from `LD_LIBRARY_PATH=/tmp/chromium-libs/lib` (see `tests/e2e.js` for the recipe).

## Project layout

```
index.html            App shell — loads CSS + JS as classic scripts in dependency order
css/
  base.css            Design tokens, dark/light themes, resets
  layout.css          App grid: menubar, tool rail, viewport, side panel, statusbar
  components.css      Buttons, menus, dialogs, color picker, layers, toasts, changelog
js/
  core/               utils, events (pub/sub), storage (namespaced localStorage), state, history
  color/              HSV/hex/rgb math, 9+ palettes + custom palette, gradients
  ascii/              charsets (11 sets), image→ASCII pipeline (tone, dither, color)
  engine/             gridops (journal cell ops), document/layers, selection, renderer
  tools/              16-tool registry with velocity-driven auto size/opacity
  io/                 import (JSON/TXT/ANSI/image) + export (PNG/SVG/TXT/ANSI/HTML/JSON)
  ui/                 toasts, dialogs, menus, toolbar, panels, shortcuts, viewport (touch)
  app.js              Orchestration: document lifecycle, actions, AA.app public API
pages/                changelog, help, about, 404 (standalone, share the theme)
assets/               favicons (svg/ico/png), webmanifest
tools/serve.js        Zero-dependency static server
tests/                unit + e2e suites
```

## Architecture at a glance

- **`window.AA` namespace** — every module attaches to it (`AA.utils`, `AA.gridops`, `AA.renderer`, …). Scripts are classic `<script>` tags in a fixed load order in `index.html`; new files must follow that order.
- **State** — single source of truth in `AA.state` (`doc`, `selection`, `view`, `tool`, `colors`, `settings`, `ui`). Changes are broadcast through `AA.events` (`tool:change`, `selection:change`, `doc:layers`, …); UI subscribes.
- **Undo model** — `gridops` records per-cell `{chars,fg,bg}` diffs into a journal → `AA.history.pushCellDiff`. Structural changes (add/delete layer, resize) snapshot layer data and push undo/redo closures via `AA.history.pushStructural`. Limit: 80 entries.
- **Rendering** — single `<canvas>`; `AA.renderer.render()` paints background → reference → layers → floats → selection → grid → brush preview. `AA.renderer.resize()/fitView()/setZoom()` manage the viewport; touch pinch/two-finger pan live in `js/ui/viewport.js`.
- **Persistence** — settings/panel state via `AA.storage` (namespaced localStorage); autosave of the whole project every ~20 s with a restore prompt on next load.

## How to update & extend

**Add a tool** — register it in `js/tools/tools.js`:

```js
tools.myTool = {
  id: 'myTool', name: 'My tool', icon: '✎', key: 'Y',
  kind: 'draw', // draw | select | shape | fill | gradient | text | eyedropper | move | reference
  hint: 'One-line description',
  cursor: 'crosshair',
  opts: [{ id: 'size', label: 'Size', type: 'range', min: 1, max: 40 }],
  begin(st) { /* pointerdown: return drag state */ },
  move(st, cell, ev) { /* pointermove */ },
  end(st, cell, ev)  { /* pointerup: commit + AA.history.pushCellDiff(...) */ }
};
```

The rail button, options bar, shortcuts and status bar pick it up automatically.

**Add a palette** — `AA.palettes.add(name, hexArray)` at boot, or append to `PALETTES` in `js/color/palettes.js`.

**Add a charset / ramp** — `js/ascii/charsets.js` (`CHARSETS` / `RAMPS` arrays).

**Add a filter** — handle it in `filterAction()` in `js/app.js` and add a menu item in `js/ui/menus.js`.

**Add an export format** — add a branch in `js/io/export.js` (`exportFile`) and an `<option>` in the export dialog (`openExportDialog` in `js/app.js`).

**Theme / colors** — edit CSS custom properties in `css/base.css` (`:root` dark, `[data-theme="light"]`). Everything else inherits.

**Changelog** — append to `AA.CHANGELOG` in `js/app.js`; the Help ▸ What's new dialog and `pages/changelog.html` read from it.

## Feature highlights

- 16 tools incl. brush/pencil/marker/airbrush/pattern/eraser, shapes, fill, gradient, text, eyedropper, move, reference
- Auto size & auto opacity driven by stroke velocity
- Marquee, freehand lasso, magic wand (tolerance/contiguity), grow/invert/similar-chars
- Layers: visibility, opacity, lock, rename, reorder, merge, flatten, image layers
- Full HSV picker with alpha, recents, ANSI/web/retro palettes + custom palette
- Image → ASCII with 14 ramps, brightness/contrast/gamma, Bayer & Floyd–Steinberg dithering
- Export PNG (1–4×), SVG, TXT, ANSI truecolor, standalone HTML, JSON project; copy as text/HTML/PNG
- Import JSON projects, TXT, ANSI, images (drag-drop / paste)
- Dark & light themes, responsive to 390 px, touch/pen support, autosave

## License

MIT
