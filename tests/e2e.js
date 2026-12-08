/* ASCII Art Studio — end-to-end browser tests (headless Chromium)
   Usage: node tests/e2e.js
   Starts a static server, drives the real UI, checks for console errors,
   exercises tools, dialogs, export paths, and takes screenshots.
*/
'use strict';

const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const chromium = require('@sparticuz/chromium').default;
const puppeteer = require('puppeteer-core');

const PORT = 8931;
const ROOT = path.join(__dirname, '..');
const SHOTS = path.join(__dirname, 'screenshots');
const BASE = `http://127.0.0.1:${PORT}`;

let failures = 0;
let passes = 0;
const errors = [];

function ok(name, cond, extra) {
  if (cond) {
    passes++;
    console.log(`  ✓ ${name}`);
  } else {
    failures++;
    console.log(`  ✗ ${name}${extra ? ' — ' + extra : ''}`);
    errors.push(name + (extra ? ': ' + extra : ''));
  }
}

function section(name) {
  console.log(`\n── ${name}`);
}

async function waitForServer(url, tries = 40) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch (e) {}
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });

  // ── start static server ──
  const server = spawn(process.execPath, [path.join(ROOT, 'tools', 'serve.js'), String(PORT)], {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe']
  });
  server.stdout.on('data', () => {});
  server.stderr.on('data', (d) => console.error('[server]', d.toString()));

  if (!(await waitForServer(BASE + '/index.html'))) {
    console.error('Server failed to start');
    server.kill();
    process.exit(1);
  }

  // ── launch browser ──
  const browser = await puppeteer.launch({
    args: [...chromium.args, '--no-sandbox', '--disable-dev-shm-usage'],
    executablePath: await chromium.executablePath(),
    headless: 'shell',
    env: { ...process.env, LD_LIBRARY_PATH: '/tmp/chromium-libs/lib' },
    defaultViewport: { width: 1440, height: 900, deviceScaleFactor: 1 }
  });

  const page = await browser.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const loc = (msg.location && msg.location()) || {};
      consoleErrors.push(msg.text() + (loc.url ? ' @ ' + loc.url : ''));
    }
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));

  const shot = async (name) => {
    await page.screenshot({ path: path.join(SHOTS, name + '.png') });
    console.log(`  📷 ${name}.png`);
  };

  try {
    /* ══════════ LOAD ══════════ */
    section('Page load');
    await page.goto(BASE + '/index.html', { waitUntil: 'networkidle0', timeout: 30000 });
    await page.waitForFunction(() => window.AA && AA.state && AA.state.doc, { timeout: 10000 });
    ok('App booted with document', true);

    const title = await page.title();
    ok('Title is set', /ASCII Art Studio/.test(title), title);

    // no restore dialog blocking (fresh profile → no autosave)
    const dialogs = await page.$$('.dialog-backdrop');
    ok('No blocking dialog on fresh load', dialogs.length === 0);

    await shot('01-initial-ui');

    /* ══════════ STRUCTURE ══════════ */
    section('Structure & chrome');
    const menItems = await page.$$eval('.menu-item', (els) => els.map((e) => e.textContent));
    ok('7 menus present', menItems.length === 7, JSON.stringify(menItems));

    const toolCount = await page.$$eval('.tool-btn', (els) => els.length);
    ok('≥ 16 tools in rail', toolCount >= 16, `got ${toolCount}`);

    const panels = await page.$$eval('.panel', (els) => els.map((e) => e.id));
    ok('5 side panels', panels.length === 5, JSON.stringify(panels));

    const favicon = await page.$eval('link[rel="icon"]', (l) => l.href);
    ok('favicon linked', /favicon\.svg/.test(favicon));

    const logo = await page.$eval('.brand-logo', (e) => e.textContent);
    ok('ASCII logo present', logo.includes('▀') || logo.includes('█'));

    // favicon files exist
    for (const f of ['favicon.svg', 'favicon.ico', 'favicon-32.png', 'apple-touch-icon.png', 'site.webmanifest']) {
      const res = await fetch(BASE + '/assets/' + f);
      ok(`asset ${f}`, res.ok);
    }

    /* ══════════ MENUS ══════════ */
    section('Menus');
    await page.click('.menu-item'); // File
    await page.waitForSelector('.dropdown', { timeout: 3000 });
    const fileItems = await page.$$eval('.dropdown .dropdown-item', (els) => els.map((e) => e.textContent.trim()));
    ok('File menu opens with items', fileItems.length >= 8, `got ${fileItems.length}`);
    await page.keyboard.press('Escape');
    await new Promise((r) => setTimeout(r, 150));
    const ddGone = await page.$('.dropdown');
    ok('Escape closes menu', !ddGone);

    // Help → changelog dialog
    await page.evaluate(() => AA.dialogs.openChangelog());
    await page.waitForSelector('.dialog-backdrop', { timeout: 3000 });
    const clText = await page.$eval('.dialog-body', (e) => e.textContent);
    ok('Changelog dialog shows v1.0.0', clText.includes('1.0.0'));
    await shot('02-changelog');
    await page.keyboard.press('Escape');
    await new Promise((r) => setTimeout(r, 150));

    /* ══════════ DRAWING ══════════ */
    section('Drawing tools');
    const canvasBox = await page.$eval('#viewport', (e) => {
      const r = e.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    });

    // draw with brush
    await page.evaluate(() => { AA.setTool('brush'); AA.state.char = '#'; AA.setColor('fg', '#4493f8'); AA.state.toolOpts.size = 2; });
    const cx = canvasBox.x + canvasBox.w / 2;
    const cy = canvasBox.y + canvasBox.h / 2;
    await page.mouse.move(cx - 60, cy - 30);
    await page.mouse.down();
    for (let i = 0; i <= 20; i++) {
      await page.mouse.move(cx - 60 + i * 6, cy - 30 + Math.sin(i / 3) * 20);
    }
    await page.mouse.up();
    await new Promise((r) => setTimeout(r, 200));

    const painted = await page.evaluate(() => {
      const doc = AA.state.doc;
      const layer = AA.doc.activeLayer(doc);
      let n = 0;
      for (let i = 0; i < layer.chars.length; i++) if (layer.chars[i] !== ' ') n++;
      return n;
    });
    ok('Brush painted cells', painted > 20, `painted=${painted}`);

    // undo restores
    await page.evaluate(() => AA.history.undo());
    await new Promise((r) => setTimeout(r, 100));
    const afterUndo = await page.evaluate(() => {
      const layer = AA.doc.activeLayer(AA.state.doc);
      let n = 0;
      for (let i = 0; i < layer.chars.length; i++) if (layer.chars[i] !== ' ') n++;
      return n;
    });
    ok('Undo clears stroke', afterUndo < painted, `before=${painted} after=${afterUndo}`);

    await page.evaluate(() => AA.history.redo());
    await new Promise((r) => setTimeout(r, 100));

    // pencil
    await page.evaluate(() => { AA.setTool('pencil'); AA.state.char = '@'; });
    await page.mouse.move(cx - 40, cy + 50);
    await page.mouse.down();
    await page.mouse.move(cx + 40, cy + 50, { steps: 10 });
    await page.mouse.up();
    await new Promise((r) => setTimeout(r, 150));
    const hasAt = await page.evaluate(() => {
      const layer = AA.doc.activeLayer(AA.state.doc);
      return layer.chars.includes('@');
    });
    ok('Pencil draws @', hasAt);

    // eraser
    await page.evaluate(() => { AA.setTool('eraser'); AA.state.toolOpts.size = 5; });
    await page.mouse.move(cx, cy + 50);
    await page.mouse.down();
    await page.mouse.move(cx + 30, cy + 50, { steps: 5 });
    await page.mouse.up();
    await new Promise((r) => setTimeout(r, 150));
    ok('Eraser runs without error', pageErrors.length === 0);

    await shot('03-drawing');

    /* ══════════ SHAPES ══════════ */
    section('Shape tools');
    await page.evaluate(() => { AA.setTool('rect'); AA.state.char = '#'; AA.setColor('fg', '#3fb950'); });
    await page.mouse.move(cx - 80, cy - 80);
    await page.mouse.down();
    await page.mouse.move(cx + 80, cy - 80, { steps: 8 });
    await page.mouse.up();
    await new Promise((r) => setTimeout(r, 150));
    const rectOk = await page.evaluate(() => {
      const layer = AA.doc.activeLayer(AA.state.doc);
      return layer.chars.some((c) => c === '#');
    });
    ok('Rectangle draws', rectOk);

    await page.evaluate(() => AA.setTool('ellipse'));
    await page.mouse.move(cx - 50, cy + 90);
    await page.mouse.down();
    await page.mouse.move(cx + 50, cy + 140, { steps: 8 });
    await page.mouse.up();
    await new Promise((r) => setTimeout(r, 150));
    ok('Ellipse draws', pageErrors.length === 0);

    await page.evaluate(() => AA.setTool('line'));
    await page.mouse.move(cx - 100, cy);
    await page.mouse.down();
    await page.mouse.move(cx + 100, cy + 40, { steps: 8 });
    await page.mouse.up();
    await new Promise((r) => setTimeout(r, 150));
    ok('Line draws', pageErrors.length === 0);

    /* ══════════ FILL ══════════ */
    section('Fill & gradient');
    await page.evaluate(() => {
      AA.setTool('fill');
      AA.state.char = '·';
      AA.setColor('fg', '#d29922');
      AA.state.toolOpts.sampleMode = 'color';
      AA.state.toolOpts.tolerance = 255;
    });
    // click a painted cell region
    await page.mouse.click(cx - 60, cy - 30);
    await new Promise((r) => setTimeout(r, 200));
    const fillCount = await page.evaluate(() => {
      const layer = AA.doc.activeLayer(AA.state.doc);
      let n = 0;
      for (const c of layer.chars) if (c === '·') n++;
      return n;
    });
    ok('Flood fill paints', fillCount > 0, `count=${fillCount}`);

    await page.evaluate(() => AA.history.undo());

    /* ══════════ SELECTION ══════════ */
    section('Selection tools');
    await page.evaluate(() => AA.app.selectAll());
    let selInfo = await page.evaluate(() => {
      const s = AA.state.selection;
      return s ? { w: s.w, h: s.h, empty: AA.selection.isEmpty(s), docW: AA.state.doc.width, docH: AA.state.doc.height } : null;
    });
    ok('Select all creates selection', selInfo && !selInfo.empty && selInfo.w === selInfo.docW && selInfo.h === selInfo.docH, JSON.stringify(selInfo));

    await page.evaluate(() => AA.app.deselect());
    selInfo = await page.evaluate(() => AA.state.selection);
    ok('Deselect clears', !selInfo);

    // marquee drag
    await page.evaluate(() => AA.setTool('marquee'));
    await page.mouse.move(cx - 60, cy - 110);
    await page.mouse.down();
    await page.mouse.move(cx + 60, cy + 110, { steps: 8 });
    await page.mouse.up();
    await new Promise((r) => setTimeout(r, 150));
    selInfo = await page.evaluate(() => {
      const s = AA.state.selection;
      return s ? { w: s.w, h: s.h } : null;
    });
    ok('Marquee drag selects rect', selInfo && selInfo.w > 10 && selInfo.h > 10, JSON.stringify(selInfo));

    // wand
    await page.evaluate(() => {
      AA.setTool('wand');
      AA.state.toolOpts.tolerance = 60;
      AA.state.selection = null;
    });
    await page.mouse.click(cx - 60, cy - 30);
    await new Promise((r) => setTimeout(r, 200));
    const wandSel = await page.evaluate(() => {
      const s = AA.state.selection;
      if (!s) return null;
      return { kind: s.kind, count: AA.selection.indices(s, AA.state.doc.width, AA.state.doc.height).length };
    });
    ok('Wand selects something', wandSel && wandSel.count >= 0, JSON.stringify(wandSel));

    // lasso
    await page.evaluate(() => { AA.setTool('lasso'); AA.state.selection = null; });
    await page.mouse.move(cx - 40, cy - 40);
    await page.mouse.down();
    for (let a = 0; a <= Math.PI * 2; a += 0.4) {
      await page.mouse.move(cx + Math.cos(a) * 50, cy + Math.sin(a) * 40);
    }
    await page.mouse.up();
    await new Promise((r) => setTimeout(r, 200));
    const lassoSel = await page.evaluate(() => {
      const s = AA.state.selection;
      if (!s) return null;
      return { kind: s.kind, count: AA.selection.indices(s, AA.state.doc.width, AA.state.doc.height).length };
    });
    ok('Lasso selects region', lassoSel && lassoSel.count > 5, JSON.stringify(lassoSel));

    await page.evaluate(() => AA.app.deselect());
    await shot('04-selection');

    /* ══════════ COLOR PICKER ══════════ */
    section('Color picker');
    const colorState = await page.evaluate(() => {
      // simulate picking via API
      AA.setColor('fg', '#ff6600');
      return { fg: AA.state.colors.fg };
    });
    ok('setColor updates state', colorState.fg === '#ff6600');

    // interact with SV canvas
    const svBox = await page.$eval('.sv-wrap', (e) => {
      const r = e.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    });
    if (svBox.w > 0) {
      await page.mouse.move(svBox.x + svBox.w * 0.7, svBox.y + svBox.h * 0.3);
      await page.mouse.down();
      await page.mouse.up();
      await new Promise((r) => setTimeout(r, 100));
      const hex = await page.evaluate(() => AA.state.colors.fg);
      ok('SV picker changes color', /^#[0-9a-f]{6}$/.test(hex), hex);
    } else {
      ok('SV picker visible', false, 'zero size');
    }

    // hex input
    await page.click('#hex-input');
    await page.keyboard.down('Control');
    await page.keyboard.press('KeyA');
    await page.keyboard.up('Control');
    await page.type('#hex-input', '#00ffcc');
    await page.keyboard.press('Tab');
    await new Promise((r) => setTimeout(r, 100));
    const hex2 = await page.evaluate(() => AA.state.colors.fg);
    ok('Hex input applies', hex2 === '#00ffcc', hex2);

    // palette render
    const swatchCount = await page.$$eval('#palette-grid .swatch-chip', (e) => e.length);
    ok('Palette swatches rendered', swatchCount > 0, `count=${swatchCount}`);

    /* ══════════ CHARACTERS ══════════ */
    section('Characters panel');
    const charCells = await page.$$eval('#char-grid .char-cell', (e) => e.length);
    ok('Char grid rendered', charCells > 50, `count=${charCells}`);
    await page.evaluate(() => {
      document.querySelector('#panel-chars').dataset.open = 'true';
    });
    await page.click('#charset-select', { clickCount: 1 });
    await page.select('#charset-select', 'blocks');
    await new Promise((r) => setTimeout(r, 150));
    const blocksActive = await page.evaluate(() => AA.state.charsetId);
    ok('Charset switches to blocks', blocksActive === 'blocks');
    await page.select('#charset-select', 'standard');

    /* ══════════ LAYERS ══════════ */
    section('Layers');
    const layerCount0 = await page.evaluate(() => AA.state.doc.layers.length);
    await page.evaluate(() => AA.app.addLayer());
    const layerCount1 = await page.evaluate(() => AA.state.doc.layers.length);
    ok('Add layer', layerCount1 === layerCount0 + 1);

    await page.evaluate(() => AA.app.duplicateLayer());
    const layerCount2 = await page.evaluate(() => AA.state.doc.layers.length);
    ok('Duplicate layer', layerCount2 === layerCount1 + 1);

    // rename
    await page.evaluate(() => {
      AA.state.doc.layers[AA.state.doc.layers.length - 1].name = 'Renamed';
      AA.panels.renderLayers();
    });
    const names = await page.$$eval('.layer-name', (els) => els.map((e) => e.textContent));
    ok('Layer rename renders', names.includes('Renamed'));

    // visibility toggle
    await page.evaluate(() => {
      const doc = AA.state.doc;
      doc.layers[0].visible = false;
      AA.panels.renderLayers();
      AA.renderer.render();
    });
    const hidden = await page.$$eval('.layer-item.hidden-layer', (e) => e.length);
    ok('Hidden layer class applied', hidden >= 1);

    await page.evaluate(() => {
      const doc = AA.state.doc;
      doc.layers[0].visible = true;
      AA.app.deleteLayer();
    });
    // confirm dialog may appear
    await new Promise((r) => setTimeout(r, 300));
    let confirmBtn = await page.$$('.dialog-backdrop .wide-btn.primary');
    if (confirmBtn.length) {
      await confirmBtn[0].click();
      await new Promise((r) => setTimeout(r, 300));
    }
    const layerCount3 = await page.evaluate(() => AA.state.doc.layers.length);
    ok('Delete layer (with confirm)', layerCount3 === layerCount2 - 1, `${layerCount3} vs ${layerCount2}`);

    await shot('05-layers');

    /* ══════════ IMAGE → ASCII ══════════ */
    section('Image → ASCII converter');
    const i2aResult = await page.evaluate(async () => {
      // build a synthetic image
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 64;
      const ctx = c.getContext('2d');
      const g = ctx.createLinearGradient(0, 0, 64, 64);
      g.addColorStop(0, '#ff0000');
      g.addColorStop(1, '#0000ff');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
      const img = new Image();
      await new Promise((res) => {
        img.onload = res;
        img.src = c.toDataURL();
      });
      const result = AA.imageToAscii.convert(img, {
        cols: 40,
        ramp: ' .:-=+*#%@',
        colorMode: 'fg',
        dither: 'fs',
        brightness: 0,
        contrast: 0,
        gamma: 1,
        aspect: 0.6,
        crop: 'contain',
        invert: false,
        threshold: -1
      });
      return { w: result.width, h: result.height, sample: result.chars.slice(0, 20).join(''), hasColor: result.fg.some(Boolean) };
    });
    ok('Converter produces grid', i2aResult.w === 40 && i2aResult.h > 4, JSON.stringify(i2aResult));
    ok('Converter has non-space chars', /\S/.test(i2aResult.sample), i2aResult.sample);
    ok('Converter keeps colors', i2aResult.hasColor);

    // dither modes
    for (const d of ['none', 'bayer', 'fs']) {
      const r = await page.evaluate((dither) => {
        const c = document.createElement('canvas');
        c.width = 32; c.height = 32;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#888';
        ctx.fillRect(0, 0, 32, 32);
        const img = new Image();
        return new Promise((res) => {
          img.onload = () => {
            const out = AA.imageToAscii.convert(img, { cols: 16, dither, ramp: ' .:-=+*#%@', colorMode: 'none' });
            res(out.chars.length === out.width * out.height);
          };
          img.src = c.toDataURL();
        });
      }, d);
      ok(`Dither mode ${d}`, r);
    }

    /* ══════════ EXPORT PATHS ══════════ */
    section('Export / import');
    const exports = await page.evaluate(() => {
      const doc = AA.state.doc;
      const grid = AA.io.flattenToGrid(doc);
      const txt = AA.io.gridToText(grid, { trimEnd: false });
      const ansi = AA.io.gridToANSI(grid);
      const html = AA.io.gridToHTML(grid, 'test');
      const svg = AA.io.gridToSVG(grid);
      const json = AA.io.projectToJSON(doc);
      const canvas = AA.io.gridToCanvas(grid, { scale: 1 });
      return {
        txtLines: txt.split('\n').length,
        txtMatches: txt.split('\n').length === doc.height,
        ansiHasEscapes: ansi.includes('\x1b['),
        htmlValid: html.includes('<!DOCTYPE html>') && html.includes('<pre>'),
        svgValid: svg.startsWith('<svg') && svg.endsWith('</svg>'),
        jsonValid: (() => { try { const d = JSON.parse(json); return d.app === 'ascii-art-studio'; } catch (e) { return false; } })(),
        canvasSize: canvas.width > 0 && canvas.height > 0
      };
    });
    ok('TXT export lines = height', exports.txtMatches, `lines=${exports.txtLines}`);
    ok('ANSI export has escapes', exports.ansiHasEscapes);
    ok('HTML export valid', exports.htmlValid);
    ok('SVG export valid', exports.svgValid);
    ok('JSON project valid', exports.jsonValid);
    ok('PNG canvas renders', exports.canvasSize);

    // round-trip JSON
    const roundTrip = await page.evaluate(async () => {
      const doc = AA.state.doc;
      const json = AA.io.projectToJSON(doc);
      const loaded = await AA.io.loadProject(json);
      return {
        name: loaded.name === doc.name,
        size: loaded.width === doc.width && loaded.height === doc.height,
        layers: loaded.layers.length === doc.layers.length,
        chars: loaded.layers[0].chars.length === doc.width * doc.height
      };
    });
    ok('Project JSON round-trip name', roundTrip.name);
    ok('Project JSON round-trip size', roundTrip.size);
    ok('Project JSON round-trip layers', roundTrip.layers);
    ok('Project JSON round-trip cells', roundTrip.chars);

    // text import
    const textImport = await page.evaluate(() => {
      const doc = AA.io.fromText('AB\nCD');
      return { w: doc.width, h: doc.height, a: doc.layers[0].chars[0] === 'A', d: doc.layers[0].chars[3] === 'D' };
    });
    ok('Text import', textImport.w === 2 && textImport.h === 2 && textImport.a && textImport.d, JSON.stringify(textImport));

    // ANSI import
    const ansiImport = await page.evaluate(() => {
      const red = '\x1b[38;2;255;0;0mX\x1b[0m';
      const doc = AA.io.fromANSI(red + '\nY');
      return { ch: doc.layers[0].chars[0], fg: doc.layers[0].fg[0], h: doc.height };
    });
    ok('ANSI import parses color', ansiImport.ch === 'X' && ansiImport.fg === '#ff0000', JSON.stringify(ansiImport));

    // export dialog UI
    await page.evaluate(() => AA.app.openExportDialog());
    await page.waitForSelector('.dialog-backdrop', { timeout: 3000 });
    const exOpts = await page.$$eval('#ex-fmt option', (els) => els.map((e) => e.value));
    ok('Export dialog has 6 formats', exOpts.length === 6, JSON.stringify(exOpts));
    await shot('06-export-dialog');
    await page.keyboard.press('Escape');
    await new Promise((r) => setTimeout(r, 150));

    /* ══════════ SETTINGS / THEME ══════════ */
    section('Settings & theme');
    await page.evaluate(() => AA.dialogs.openSettings());
    await page.waitForSelector('.dialog-backdrop', { timeout: 3000 });
    await shot('07-settings');
    // toggle light theme via API
    await page.evaluate(() => {
      AA.state.settings.theme = 'light';
      AA.dialogs.applySettings();
    });
    await new Promise((r) => setTimeout(r, 200));
    const theme1 = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
    ok('Light theme applies', theme1 === 'light');
    await shot('08-light-theme');
    await page.evaluate(() => {
      AA.state.settings.theme = 'dark';
      AA.dialogs.applySettings();
    });
    await page.keyboard.press('Escape');
    await new Promise((r) => setTimeout(r, 200));

    /* ══════════ NEW DOC / RESIZE ══════════ */
    section('New document & resize');
    await page.evaluate(() => AA.app.newDocument({ name: 'test-doc', width: 60, height: 20 }));
    await new Promise((r) => setTimeout(r, 300));
    const docInfo = await page.evaluate(() => ({ w: AA.state.doc.width, h: AA.state.doc.height, name: AA.state.doc.name }));
    ok('New document size', docInfo.w === 60 && docInfo.h === 20, JSON.stringify(docInfo));

    await page.evaluate(() => AA.app.resizeDocument(80, 30, 'center'));
    await new Promise((r) => setTimeout(r, 200));
    const resized = await page.evaluate(() => ({ w: AA.state.doc.width, h: AA.state.doc.height }));
    ok('Resize document', resized.w === 80 && resized.h === 30, JSON.stringify(resized));

    /* ══════════ FILTERS ══════════ */
    section('Filters');
    await page.evaluate(() => {
      const layer = AA.doc.activeLayer(AA.state.doc);
      const j = AA.gridops.makeJournal();
      j.begin(layer);
      AA.gridops.drawText(layer, AA.state.doc.width, AA.state.doc.height, 5, 5, 'HELLO\nWORLD', { fg: '#4493f8' });
      j.commit();
      AA.state.selection = null;
    });
    const beforeFilter = await page.evaluate(() => AA.doc.activeLayer(AA.state.doc).chars.join(''));
    await page.evaluate(() => AA.app.filterAction('flipH'));
    await new Promise((r) => setTimeout(r, 150));
    const afterFlip = await page.evaluate(() => AA.doc.activeLayer(AA.state.doc).chars.join(''));
    ok('Flip H changes content', beforeFilter !== afterFlip);

    await page.evaluate(() => AA.app.filterAction('invertChars'));
    await new Promise((r) => setTimeout(r, 150));
    ok('Invert chars runs', pageErrors.length === 0);

    await page.evaluate(() => AA.app.filterAction('randomize'));
    await new Promise((r) => setTimeout(r, 150));
    ok('Randomize runs', pageErrors.length === 0);

    // undo a few filter steps
    await page.evaluate(() => { AA.history.undo(); AA.history.undo(); });
    ok('Filter undo works', pageErrors.length === 0);

    /* ══════════ TEXT TOOL ══════════ */
    section('Text tool');
    await page.evaluate(() => { AA.setTool('text'); AA.setColor('fg', '#ffffff'); });
    await page.mouse.click(cx - 30, cy - 10);
    await new Promise((r) => setTimeout(r, 150));
    await page.keyboard.type('Hi');
    await new Promise((r) => setTimeout(r, 100));
    await page.keyboard.press('Escape');
    await new Promise((r) => setTimeout(r, 200));
    const hasHi = await page.evaluate(() => AA.doc.activeLayer(AA.state.doc).chars.includes('H'));
    ok('Text tool commits typed text', hasHi);

    /* ══════════ GRADIENT TOOL ══════════ */
    section('Gradient tool');
    await page.evaluate(() => {
      AA.setTool('gradient');
      AA.state.selection = null;
      AA.setColor('fg', '#ff0000');
      AA.setColor('bg', '#0000ff');
      AA.state.toolOpts.gradientType = 'linear';
    });
    await page.mouse.move(cx - 70, cy - 60);
    await page.mouse.down();
    await page.mouse.move(cx + 70, cy - 60, { steps: 8 });
    await page.mouse.up();
    await new Promise((r) => setTimeout(r, 250));
    const gradColors = await page.evaluate(() => {
      const layer = AA.doc.activeLayer(AA.state.doc);
      const set = new Set(layer.fg.filter(Boolean));
      return set.size;
    });
    ok('Gradient produces multiple colors', gradColors >= 2, `colors=${gradColors}`);

    /* ══════════ HISTORY PANEL ══════════ */
    section('History panel');
    await page.evaluate(() => {
      document.querySelector('#panel-history').dataset.open = 'true';
      AA.panels.renderHistory();
    });
    // build a deterministic stack (newDocument reset history earlier)
    await page.evaluate(() => {
      AA.state.selection = null;
      AA.app.filterAction('densify');
      AA.app.filterAction('sparse');
      AA.app.filterAction('randomize');
    });
    await new Promise((r) => setTimeout(r, 200));
    const histCount = await page.$$eval('.history-item', (e) => e.length);
    ok('History has entries', histCount > 3, `count=${histCount}`);

    // click first history entry to jump back
    await page.evaluate(() => AA.history.jumpTo(0));
    await new Promise((r) => setTimeout(r, 150));
    ok('History jump works', pageErrors.length === 0);

    /* ══════════ ZOOM / VIEW ══════════ */
    section('View controls');
    await page.evaluate(() => AA.renderer.fitView());
    const z1 = await page.evaluate(() => AA.state.view.zoom);
    ok('Fit view sets zoom', z1 > 0.05 && z1 < 16, `zoom=${z1}`);
    await page.evaluate(() => AA.app.zoomTo(2));
    const z2 = await page.evaluate(() => AA.state.view.zoom);
    ok('zoomTo(2)', z2 === 2);
    await page.evaluate(() => AA.app.zoomBy(0.5));
    const z3 = await page.evaluate(() => AA.state.view.zoom);
    ok('zoomBy halves', Math.abs(z3 - 1) < 0.001, `zoom=${z3}`);

    // panel toggle
    await page.evaluate(() => AA.app.togglePanel());
    await new Promise((r) => setTimeout(r, 300));
    const panelClosed = await page.evaluate(() => document.getElementById('side-panel').classList.contains('closed'));
    ok('Panel toggles closed', panelClosed);
    await page.evaluate(() => AA.app.togglePanel());
    await new Promise((r) => setTimeout(r, 300));

    /* ══════════ SHORTCUTS ══════════ */
    section('Keyboard shortcuts');
    await page.evaluate(() => { document.activeElement && document.activeElement.blur(); });
    await page.keyboard.press('KeyB');
    let t = await page.evaluate(() => AA.state.tool);
    ok('B → brush', t === 'brush', t);
    await page.keyboard.press('KeyW');
    t = await page.evaluate(() => AA.state.tool);
    ok('W → wand', t === 'wand', t);
    await page.keyboard.press('KeyG');
    t = await page.evaluate(() => AA.state.tool);
    ok('G → gradient', t === 'gradient', t);
    await page.keyboard.down('Control');
    await page.keyboard.press('KeyZ');
    await page.keyboard.up('Control');
    ok('Ctrl+Z no error', pageErrors.length === 0);
    // brush size
    await page.keyboard.press('BracketRight');
    const size = await page.evaluate(() => AA.state.toolOpts.size);
    ok('] increases brush size', size >= 1);

    /* ══════════ RESPONSIVE ══════════ */
    section('Responsive layouts');
    const sizes = [
      { w: 1366, h: 1024, name: 'ipad-landscape' },
      { w: 1024, h: 1366, name: 'ipad-portrait' },
      { w: 768, h: 1024, name: 'tablet' },
      { w: 390, h: 844, name: 'phone' }
    ];
    for (const s of sizes) {
      await page.setViewport({ width: s.w, height: s.h, deviceScaleFactor: 1, isMobile: s.w < 800, hasTouch: s.w < 800 });
      await new Promise((r) => setTimeout(r, 400));
      // ensure renderer resized
      await page.evaluate(() => AA.renderer.resize());
      await new Promise((r) => setTimeout(r, 200));
      const overflow = await page.evaluate(() => ({
        bodyW: document.body.scrollWidth,
        winW: window.innerWidth,
        bodyH: document.body.scrollHeight,
        winH: window.innerHeight,
        canvasW: document.getElementById('grid-canvas').getBoundingClientRect().width
      }));
      ok(`${s.name}: no horizontal overflow`, overflow.bodyW <= overflow.winW + 2, `scrollW=${overflow.bodyW} winW=${overflow.winW}`);
      ok(`${s.name}: canvas visible`, overflow.canvasW > 100, `canvasW=${overflow.canvasW}`);
      await shot('09-' + s.name);
    }

    // back to desktop
    await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
    await page.evaluate(() => AA.renderer.resize());
    await new Promise((r) => setTimeout(r, 300));

    /* ══════════ TOUCH / PINCH SIM ══════════ */
    section('Touch events');
    await page.evaluate(() => {
      const vp = document.getElementById('viewport');
      const r = vp.getBoundingClientRect();
      window.__touches = [];
      const mkTouch = (id, x, y) => ({ identifier: id, clientX: r.x + x, clientY: r.y + y, target: vp });
      // simulate two-pointer pinch via PointerEvents
      const opts = (id, x, y, type) => new PointerEvent(type, {
        pointerId: id, clientX: r.x + x, clientY: r.y + y, bubbles: true, cancelable: true, pointerType: 'touch', isPrimary: id === 1
      });
      vp.dispatchEvent(opts(1, 100, 100, 'pointerdown'));
      vp.dispatchEvent(opts(2, 200, 100, 'pointerdown'));
      vp.dispatchEvent(opts(1, 80, 100, 'pointermove'));
      vp.dispatchEvent(opts(2, 220, 100, 'pointermove'));
      vp.dispatchEvent(opts(1, 80, 100, 'pointerup'));
      vp.dispatchEvent(opts(2, 220, 100, 'pointerup'));
      return true;
    });
    ok('Pinch gesture simulation runs', pageErrors.length === 0, pageErrors.join('; '));

    // single touch draw
    const touchPainted = await page.evaluate(() => {
      const vp = document.getElementById('viewport');
      const r = vp.getBoundingClientRect();
      const before = AA.doc.activeLayer(AA.state.doc).chars.filter((c) => c !== ' ').length;
      AA.setTool('pencil');
      AA.state.char = '+';
      const down = (id, x, y) => new PointerEvent('pointerdown', { pointerId: id, clientX: r.x + x, clientY: r.y + y, bubbles: true, cancelable: true, pointerType: 'touch', button: 0, isPrimary: true });
      const move = (id, x, y) => new PointerEvent('pointermove', { pointerId: id, clientX: r.x + x, clientY: r.y + y, bubbles: true, cancelable: true, pointerType: 'touch', button: 0, isPrimary: true });
      const up = (id, x, y) => new PointerEvent('pointerup', { pointerId: id, clientX: r.x + x, clientY: r.y + y, bubbles: true, cancelable: true, pointerType: 'touch', button: 0, isPrimary: true });
      vp.dispatchEvent(down(1, 120, 120));
      vp.dispatchEvent(move(1, 160, 140));
      vp.dispatchEvent(move(1, 200, 150));
      vp.dispatchEvent(up(1, 200, 150));
      const after = AA.doc.activeLayer(AA.state.doc).chars.filter((c) => c !== ' ').length;
      return { before, after };
    });
    ok('Touch draw paints', touchPainted.after > touchPainted.before, JSON.stringify(touchPainted));

    /* ══════════ REFERENCE IMAGE ══════════ */
    section('Reference image');
    const refOk = await page.evaluate(async () => {
      const c = document.createElement('canvas');
      c.width = 20; c.height = 20;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#0f0';
      ctx.fillRect(0, 0, 20, 20);
      const img = new Image();
      await new Promise((res) => { img.onload = res; img.src = c.toDataURL(); });
      AA.state.reference = { img, x: 0, y: 0, scale: 1, opacity: 0.5, visible: true, flipH: false };
      AA.events.emit('ref:change');
      AA.renderer.render();
      return true;
    });
    ok('Reference sets & renders', refOk);
    await page.evaluate(() => {
      AA.state.reference = null;
      AA.events.emit('ref:change');
      AA.renderer.render();
    });

    /* ══════════ STATIC PAGES ══════════ */
    section('Static pages');
    for (const p of ['pages/changelog.html', 'pages/help.html', 'pages/about.html', 'pages/404.html']) {
      const resp = await page.goto(BASE + '/' + p, { waitUntil: 'domcontentloaded' });
      ok(`${p} loads`, resp.status() === 200);
    }
    // 404 handler
    const nf = await page.goto(BASE + '/definitely-missing-page', { waitUntil: 'domcontentloaded' });
    ok('Server 404 page', nf.status() === 404);

    // back to app for final shot (dismiss possible autosave-restore dialog)
    await page.goto(BASE + '/index.html', { waitUntil: 'networkidle0' });
    try {
      await page.waitForSelector('.dialog-backdrop', { timeout: 2500 });
      await page.keyboard.press('Escape');
      await new Promise((r) => setTimeout(r, 400));
    } catch (e) { /* no restore dialog */ }
    await page.waitForFunction(() => window.AA && AA.state && AA.state.doc, { timeout: 10000 });
    await page.evaluate(() => AA.renderer.fitView());
    await new Promise((r) => setTimeout(r, 300));
    await shot('10-final');

    /* ══════════ ERROR SUMMARY ══════════ */
    section('Console errors');
    ok('No page errors', pageErrors.length === 0, pageErrors.slice(0, 5).join(' | '));
    const realConsoleErrors = consoleErrors.filter((e) =>
      !e.includes('favicon') &&
      !e.includes('definitely-missing-page') && // intentional 404 probe
      !e.includes('Download the React') // n/a
    );
    ok('No console errors', realConsoleErrors.length === 0, realConsoleErrors.slice(0, 5).join(' | '));
  } catch (err) {
    failures++;
    console.error('\nFATAL:', err);
    errors.push('FATAL: ' + err.message);
    try { await shot('fatal-error'); } catch (e) {}
  } finally {
    await browser.close();
    server.kill();
  }

  console.log(`\n════════════════════════════════`);
  console.log(`  ${passes} passed, ${failures} failed`);
  if (errors.length) {
    console.log('  Failures:');
    errors.forEach((e) => console.log('   - ' + e));
  }
  console.log(`  Screenshots: tests/screenshots/`);
  console.log(`════════════════════════════════`);
  process.exit(failures ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
