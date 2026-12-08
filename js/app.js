/* ASCII Art Studio — application bootstrap & actions */
'use strict';
window.AA = window.AA || {};

(function (AA) {
  AA.VERSION = '1.0.0';

  AA.CHANGELOG = [
    {
      version: '1.0.0',
      date: '2026-12-07',
      items: [
        { tag: 'new', text: 'Full drawing engine: brush, pencil, marker, airbrush, pattern, eraser with hardness, shape and size controls' },
        { tag: 'new', text: 'Auto size & auto opacity dynamics driven by stroke velocity' },
        { tag: 'new', text: 'Selection suite: rectangular marquee, freehand lasso, magic wand with tolerance & contiguity' },
        { tag: 'new', text: 'Layer system with visibility, opacity, lock, rename, reorder, merge, flatten and image layers' },
        { tag: 'new', text: 'Full HSV color picker, alpha channel, recent colors, ANSI/web/retro palettes and a custom user palette' },
        { tag: 'new', text: 'Gradient tool with linear/radial types, angle control and primary→secondary colors' },
        { tag: 'new', text: 'Image → ASCII converter with ramps, brightness/contrast/gamma, Bayer & Floyd–Steinberg dithering, color modes' },
        { tag: 'new', text: 'Reference image layer with opacity, scale, flip and drag tool for tracing' },
        { tag: 'new', text: 'Export: PNG, SVG, TXT, ANSI truecolor, standalone HTML, JSON project + clipboard copy as text/HTML/PNG' },
        { tag: 'new', text: 'Import: JSON projects, plain text, ANSI colored text, images (drag-drop or paste)' },
        { tag: 'new', text: 'Filters: invert colors/chars, grayscale, brightness/contrast, randomize, densify/sparse, flip, rotate, palette quantize' },
        { tag: 'new', text: 'Shape tools (line/rect/ellipse) with shift-constrain and fill toggle' },
        { tag: 'new', text: 'Text tool, eyedropper, flood fill with tolerance, 11 character sets incl. braille' },
        { tag: 'new', text: 'Undo/redo history panel with click-to-jump, autosave to browser storage' },
        { tag: 'new', text: 'Responsive UI with touch/pen support: pinch-zoom, two-finger gestures, Apple Pencil ready' },
        { tag: 'new', text: 'Dark & light themes, ASCII-drawn logo & favicons, release notes and user guide pages' }
      ]
    }
  ];

  /* ══════════════════════════════════════════════════════
     Core document lifecycle
     ══════════════════════════════════════════════════════ */

  function newDocument(opts) {
    const doc = AA.doc.createDocument(opts);
    AA.state.doc = doc;
    AA.state.selection = null;
    AA.history.reset();
    AA.renderer.fitView();
    AA.renderer.render();
    AA.panels.renderLayers();
    AA.events.emit('doc:open');
    AA.markDirty();
    updateStatus();
    AA.ui.toast('New ' + doc.width + '×' + doc.height + ' document', 'ok');
    return doc;
  }

  async function openDocument(doc, opts) {
    AA.state.doc = doc;
    AA.state.selection = null;
    AA.history.reset();
    if (!opts || opts.fit !== false) AA.renderer.fitView();
    AA.renderer.render();
    AA.panels.renderLayers();
    AA.events.emit('doc:open');
    updateStatus();
    if (!opts || !opts.silent) AA.ui.toast('Opened “' + doc.name + '”', 'ok');
  }

  function updateStatus() {
    const doc = AA.state.doc;
    const stDoc = document.getElementById('st-doc');
    const stTool = document.getElementById('st-tool');
    const stSel = document.getElementById('st-selection');
    const stSaved = document.getElementById('st-saved');
    if (stDoc && doc) stDoc.textContent = doc.width + '×' + doc.height + ' · ' + doc.layers.length + ' layer' + (doc.layers.length > 1 ? 's' : '');
    if (stTool) {
      const t = AA.tools.get(AA.state.tool);
      stTool.textContent = t ? t.icon + ' ' + t.name : '';
      stTool.title = t ? t.hint || '' : '';
    }
    if (stSel && doc) {
      const sel = AA.state.selection;
      if (sel && !AA.selection.isEmpty(sel)) {
        const indices = AA.selection.indices(sel, doc.width, doc.height);
        stSel.textContent = 'sel ' + sel.w + '×' + sel.h + ' (' + indices.length + ')';
      } else {
        stSel.textContent = '';
      }
    }
    if (stSaved) {
      if (AA.state.ui.dirty) {
        stSaved.textContent = '● unsaved';
        stSaved.className = 'st-cell st-saved dirty';
      } else if (AA.state.ui.lastSaved) {
        stSaved.textContent = '✓ saved ' + AA.utils.timeLabel(AA.state.ui.lastSaved);
        stSaved.className = 'st-cell st-saved ok';
      } else {
        stSaved.textContent = '';
        stSaved.className = 'st-cell st-saved';
      }
    }
  }

  /* ══════════════════════════════════════════════════════
     View helpers
     ══════════════════════════════════════════════════════ */
  function zoomBy(factor, ax, ay) {
    AA.renderer.setZoom(AA.state.view.zoom * factor, ax, ay);
  }
  function zoomTo(z) {
    AA.renderer.setZoom(z);
  }
  function toggleGrid() {
    AA.state.view.showGrid = !AA.state.view.showGrid;
    AA.state.settings.showGrid = AA.state.view.showGrid;
    AA.persistStateDebounced();
    AA.renderer.render();
  }
  function setPanel(open) {
    const panel = document.getElementById('side-panel');
    AA.state.ui.panelOpen = !!open;
    panel.classList.toggle('closed', !open);
    setTimeout(function () { AA.renderer.resize(); }, 200);
  }

  function togglePanel() {
    setPanel(!AA.state.ui.panelOpen);
  }
  function toggleTheme() {
    AA.state.settings.theme = AA.state.settings.theme === 'dark' ? 'light' : 'dark';
    AA.dialogs.applySettings();
  }
  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(function () {});
    } else {
      document.exitFullscreen().catch(function () {});
    }
  }

  /* ══════════════════════════════════════════════════════
     Selection actions
     ══════════════════════════════════════════════════════ */
  function selectAll() {
    const doc = AA.state.doc;
    if (!doc) return;
    const sel = AA.selection.create(doc.width, doc.height);
    AA.selection.setRect(sel, 0, 0, doc.width - 1, doc.height - 1, doc.width, doc.height);
    sel.mask = AA.selection.maskFromRect(0, 0, doc.width, doc.height, doc.width, doc.height);
    AA.state.selection = sel;
    AA.events.emit('selection:change');
    AA.renderer.render();
    updateStatus();
  }

  function deselect() {
    const doc = AA.state.doc;
    const sel = AA.state.selection;
    if (sel && sel.float && doc) {
      const layer = AA.doc.activeLayer(doc);
      if (layer && layer.type === 'ascii') {
        const journal = AA.gridops.makeJournal();
        journal.begin(layer);
        const f = sel.float;
        for (let y = 0; y < f.h; y++) {
          for (let x = 0; x < f.w; x++) {
            const di = y * f.w + x;
            if (f.chars[di] === ' ' && !f.fg[di] && !f.bg[di]) continue;
            const tx = f.x + x, ty = f.y + y;
            if (tx < 0 || ty < 0 || tx >= doc.width || ty >= doc.height) continue;
            AA.gridops.setCell(layer, doc.width, tx, ty, f.chars[di], f.fg[di], f.bg[di], journal);
          }
        }
        const diff = journal.commit();
        if (diff) AA.history.pushCellDiff('Move pixels', diff);
      }
      AA.renderer.render();
    }
    AA.state.selection = null;
    AA._pastePending = false;
    AA.events.emit('selection:change');
    AA.renderer.render();
    updateStatus();
  }

  function invertSelection() {
    const doc = AA.state.doc;
    if (!doc) return;
    if (!AA.state.selection) return selectAll();
    AA.state.selection = AA.selection.invert(AA.state.selection, doc.width, doc.height);
    AA.events.emit('selection:change');
    AA.renderer.render();
    updateStatus();
  }

  function growSelection(n) {
    const doc = AA.state.doc;
    if (!doc || !AA.state.selection) return;
    AA.state.selection = AA.selection.grow(AA.state.selection, doc.width, doc.height, n);
    AA.events.emit('selection:change');
    AA.renderer.render();
    updateStatus();
  }

  function selectSimilarChars() {
    const doc = AA.state.doc;
    const layer = doc && AA.doc.activeLayer(doc);
    if (!layer || layer.type !== 'ascii') return;
    const ch = AA.state.char;
    const mask = new Uint8Array(doc.width * doc.height);
    let n = 0;
    for (let i = 0; i < mask.length; i++) {
      if (layer.chars[i] === ch) { mask[i] = 1; n++; }
    }
    if (!n) return AA.ui.toast('No \'' + ch + '\' on layer', 'warn');
    const sel = AA.selection.create(doc.width, doc.height);
    sel.kind = 'custom';
    sel.mask = mask;
    AA.state.selection = AA.selection.normalize(sel, doc.width, doc.height);
    AA.events.emit('selection:change');
    AA.renderer.render();
    updateStatus();
    AA.ui.toast('Selected ' + n + ' × \'' + ch + '\'', 'ok');
  }

  function selectionIndices() {
    const doc = AA.state.doc;
    const sel = AA.state.selection;
    if (!doc || !sel || AA.selection.isEmpty(sel)) return null;
    return AA.selection.indices(sel, doc.width, doc.height);
  }

  /* ══════════════════════════════════════════════════════
     Clipboard ops (internal region clipboard)
     ══════════════════════════════════════════════════════ */
  function clipboardOp(op) {
    const doc = AA.state.doc;
    if (!doc) return;
    const layer = AA.doc.activeLayer(doc);
    if (!layer || layer.type !== 'ascii') {
      AA.ui.toast('Select an ASCII layer', 'warn');
      return;
    }
    if (layer.locked) {
      AA.ui.toast('Layer locked', 'warn');
      return;
    }
    const sel = AA.state.selection;

    if (op === 'copy' || op === 'cut') {
      if (!sel || AA.selection.isEmpty(sel)) {
        AA.ui.toast('No selection', 'warn');
        return;
      }
      if (op === 'cut') {
        const journal = AA.gridops.makeJournal();
        journal.begin(layer);
        const indices = AA.selection.indices(sel, doc.width, doc.height);
        const region = AA.io.extractSelectionGrid(doc);
        for (const i of indices) {
          AA.gridops.setCell(layer, doc.width, i % doc.width, Math.floor(i / doc.width), ' ', null, null, journal);
        }
        const diff = journal.commit();
        if (diff) AA.history.pushCellDiff('Cut', diff);
        AA._clipboard = region;
        AA.markDirty();
        AA.renderer.render();
        AA.ui.toast('Cut ' + indices.length + ' cells', 'ok');
      } else {
        AA._clipboard = AA.io.extractSelectionGrid(doc);
        AA.ui.toast('Copied selection', 'ok');
      }
      return;
    }

    if (op === 'paste') {
      if (!AA._clipboard) return;
      const region = AA._clipboard;
      let x, y;
      if (sel && !AA.selection.isEmpty(sel)) { x = sel.x; y = sel.y; }
      else {
        x = Math.floor((doc.width - region.w) / 2);
        y = Math.floor((doc.height - region.h) / 2);
      }
      AA.state.selection = AA.selection.pasteAsFloat(null, region, x, y);
      AA.events.emit('selection:change');
      AA.renderer.render();
      updateStatus();
      AA.ui.toast('Pasted — drag to position, Enter to commit', 'ok');
      AA._pastePending = true;
      return;
    }

    if (op === 'clear') {
      if (!sel || AA.selection.isEmpty(sel)) {
        AA.ui.toast('No selection — use Select ▸ All first, or the Eraser', 'warn');
        return;
      }
      const journal = AA.gridops.makeJournal();
      journal.begin(layer);
      const indices = AA.selection.indices(sel, doc.width, doc.height);
      for (const i of indices) {
        AA.gridops.setCell(layer, doc.width, i % doc.width, Math.floor(i / doc.width), ' ', null, null, journal);
      }
      const diff = journal.commit();
      if (diff) AA.history.pushCellDiff('Clear', diff);
      AA.markDirty();
      AA.renderer.render();
      AA.ui.toast('Cleared ' + indices.length + ' cells', 'ok');
      return;
    }
  }

  function commitPaste() {
    if (!AA._pastePending) return;
    AA._pastePending = false;
    const doc = AA.state.doc;
    const sel = AA.state.selection;
    if (!doc || !sel || !sel.float) return;
    const layer = AA.doc.activeLayer(doc);
    if (!layer || layer.type !== 'ascii') return;
    const journal = AA.gridops.makeJournal();
    journal.begin(layer);
    const f = sel.float;
    for (let y = 0; y < f.h; y++) {
      for (let x = 0; x < f.w; x++) {
        const di = y * f.w + x;
        if (f.chars[di] === ' ' && !f.fg[di] && !f.bg[di]) continue;
        const tx = f.x + x, ty = f.y + y;
        if (tx < 0 || ty < 0 || tx >= doc.width || ty >= doc.height) continue;
        AA.gridops.setCell(layer, doc.width, tx, ty, f.chars[di], f.fg[di], f.bg[di], journal);
      }
    }
    const diff = journal.commit();
    if (diff) AA.history.pushCellDiff('Paste', diff);
    AA.state.selection = null;
    AA.events.emit('selection:change');
    AA.markDirty();
    AA.renderer.render();
    updateStatus();
  }

  /* ══════════════════════════════════════════════════════
     Layers actions
     ══════════════════════════════════════════════════════ */
  function structural(label, mutate) {
    const doc = AA.state.doc;
    if (!doc) return;

    function capture() {
      return {
        width: doc.width,
        height: doc.height,
        activeId: doc.activeLayerId,
        layers: doc.layers.map(function (l) {
          if (l.type === 'image') return { type: 'image', ref: l };
          return {
            id: l.id, name: l.name, type: 'ascii',
            visible: l.visible, opacity: l.opacity, locked: l.locked,
            width: l.width, height: l.height,
            chars: l.chars.join('\u0001'),
            fg: l.fg.map(function (c) { return c || ''; }).join('\u0002'),
            bg: l.bg.map(function (c) { return c || ''; }).join('\u0002')
          };
        })
      };
    }

    function apply(snap) {
      doc.width = snap.width;
      doc.height = snap.height;
      doc.layers = snap.layers.map(function (sl) {
        if (sl.type === 'image') return sl.ref;
        return {
          id: sl.id, name: sl.name, type: 'ascii',
          visible: sl.visible, opacity: sl.opacity, locked: sl.locked,
          width: sl.width, height: sl.height,
          chars: sl.chars.split('\u0001'),
          fg: sl.fg.split('\u0002').map(function (c) { return c || null; }),
          bg: sl.bg.split('\u0002').map(function (c) { return c || null; })
        };
      });
      doc.activeLayerId = doc.layers.find(function (l) { return l.id === snap.activeId; })
        ? snap.activeId
        : ((doc.layers[doc.layers.length - 1] || {}).id);
      AA.events.emit('doc:layers');
      AA.renderer.render();
    }

    const before = capture();
    mutate();
    const after = capture();
    AA.history.pushStructural(label, function () { apply(before); }, function () { apply(after); });

    AA.markDirty();
    AA.panels.renderLayers();
    AA.renderer.render();
    updateStatus();
  }

  function addLayer() {
    const doc = AA.state.doc;
    if (!doc) return;
    structural('Add layer', function () {
      AA.doc.addLayer(doc, AA.doc.createAsciiLayer('Layer ' + (doc.layers.length + 1), doc.width, doc.height));
    });
    AA.ui.toast('Layer added', 'ok');
  }

  function duplicateLayer() {
    const doc = AA.state.doc;
    if (!doc) return;
    structural('Duplicate layer', function () {
      AA.doc.duplicateLayer(doc);
    });
  }

  async function deleteLayer() {
    const doc = AA.state.doc;
    if (!doc || doc.layers.length <= 1) return;
    if (AA.state.settings.confirmDeleteLayer) {
      const ok = await AA.dialogs.confirm('Delete layer', 'Delete the active layer? This can be undone.', { danger: true, okLabel: 'Delete' });
      if (!ok) return;
    }
    structural('Delete layer', function () {
      AA.doc.removeLayer(doc);
    });
  }

  function moveLayer(dir) {
    const doc = AA.state.doc;
    if (!doc) return;
    structural('Move layer', function () {
      AA.doc.moveLayer(doc, null, dir);
    });
  }

  function mergeDown() {
    const doc = AA.state.doc;
    if (!doc) return;
    if (!AA.doc.mergeDown(doc)) {
      AA.ui.toast('Nothing to merge (need an ASCII layer above another)', 'warn');
      return;
    }
    AA.markDirty();
    AA.panels.renderLayers();
    AA.renderer.render();
    updateStatus();
  }

  function flatten() {
    const doc = AA.state.doc;
    if (!doc) return;
    structural('Flatten', function () {
      AA.doc.flatten(doc);
    });
    AA.ui.toast('Flattened', 'ok');
  }

  function resizeDocument(newW, newH, anchor) {
    const doc = AA.state.doc;
    if (!doc) return;
    newW = Math.max(1, Math.min(600, Math.round(newW)));
    newH = Math.max(1, Math.min(400, Math.round(newH)));
    if (newW === doc.width && newH === doc.height) return;
    structural('Resize canvas', function () {
      const oldW = doc.width, oldH = doc.height;
      let ox = 0, oy = 0;
      if (anchor === 'center') {
        ox = Math.floor((newW - oldW) / 2);
        oy = Math.floor((newH - oldH) / 2);
      } else if (anchor === 'top') {
        ox = Math.floor((newW - oldW) / 2);
        oy = 0;
      } else if (anchor === 'bottom') {
        ox = Math.floor((newW - oldW) / 2);
        oy = newH - oldH;
      } else if (anchor === 'left') {
        ox = 0;
        oy = Math.floor((newH - oldH) / 2);
      } else if (anchor === 'right') {
        ox = newW - oldW;
        oy = Math.floor((newH - oldH) / 2);
      }
      for (const l of doc.layers) {
        if (l.type !== 'ascii') continue;
        const nc = {
          chars: new Array(newW * newH).fill(' '),
          fg: new Array(newW * newH).fill(null),
          bg: new Array(newW * newH).fill(null)
        };
        for (let y = 0; y < oldH; y++) {
          for (let x = 0; x < oldW; x++) {
            const tx = x + ox, ty = y + oy;
            if (tx < 0 || ty < 0 || tx >= newW || ty >= newH) continue;
            const si = y * oldW + x, di = ty * newW + tx;
            nc.chars[di] = l.chars[si];
            nc.fg[di] = l.fg[si];
            nc.bg[di] = l.bg[si];
          }
        }
        l.chars = nc.chars;
        l.fg = nc.fg;
        l.bg = nc.bg;
        l.width = newW;
        l.height = newH;
      }
      doc.width = newW;
      doc.height = newH;
      AA.renderer.fitView();
    });
    AA.ui.toast('Canvas resized to ' + newW + '×' + newH, 'ok');
  }

  function toggleLayerVisibility() {
    const doc = AA.state.doc;
    const layer = doc && AA.doc.activeLayer(doc);
    if (!layer) return;
    layer.visible = !layer.visible;
    AA.renderer.render();
    AA.panels.renderLayers();
    AA.markDirty();
  }

  function toggleLayerLock() {
    const doc = AA.state.doc;
    const layer = doc && AA.doc.activeLayer(doc);
    if (!layer) return;
    layer.locked = !layer.locked;
    AA.panels.renderLayers();
  }

  /* ══════════════════════════════════════════════════════
     Images: import layer, reference, converter
     ══════════════════════════════════════════════════════ */
  function pickFile(accept) {
    return new Promise(function (resolve) {
      const input = document.getElementById('file-input');
      input.accept = accept || '';
      input.onchange = function () {
        const f = input.files && input.files[0];
        input.value = '';
        resolve(f || null);
      };
      input.click();
    });
  }

  async function handleFiles(files) {
    const file = files[0];
    if (!file) return;
    const isImage = /^image\//.test(file.type) || /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(file.name);
    if (isImage && files.length === 1) {
      const choice = await askImageDestination();
      if (choice === 'cancel') return;
      if (choice === 'convert') return openImageConverter(file);
      if (choice === 'layer') return addImageLayerFromFile(file);
      if (choice === 'reference') return setReferenceFromFile(file);
      return;
    }
    try {
      const result = await AA.io.importFile(file);
      if (result.kind === 'project') {
        await openDocument(result.doc);
      } else if (result.kind === 'text' || result.kind === 'ansi') {
        await openDocument(result.doc, { silent: true });
        AA.ui.toast('Imported ' + result.kind.toUpperCase() + ' — ' + result.doc.width + '×' + result.doc.height, 'ok');
      } else if (result.kind === 'image') {
        return openImageConverter(null, result.img, result.name);
      }
    } catch (err) {
      console.error(err);
      AA.ui.toast('Import failed: ' + err.message, 'err');
    }
  }

  function askImageDestination() {
    return new Promise(function (resolve) {
      const body = document.createElement('div');
      body.innerHTML = '<p style="margin:0 0 4px;color:var(--text-dim);line-height:1.6">Where should this image go?</p>';
      AA.dialogs.open({
        title: 'Import image',
        body: body,
        narrow: true,
        buttons: [
          { label: 'Cancel', onClick: function (c) { resolve('cancel'); c(); } },
          { label: 'Reference', onClick: function (c) { resolve('reference'); c(); } },
          { label: 'Image layer', onClick: function (c) { resolve('layer'); c(); } },
          { label: '→ ASCII', primary: true, onClick: function (c) { resolve('convert'); c(); } }
        ],
        onClose: function () { resolve('cancel'); }
      });
    });
  }

  async function addImageLayer() {
    const file = await pickFile('image/*');
    if (file) await addImageLayerFromFile(file);
  }

  async function addImageLayerFromFile(file) {
    const doc = AA.state.doc;
    if (!doc) return;
    try {
      const dataUrl = await AA.utils.readFileAsDataURL(file);
      const img = await AA.utils.loadImage(dataUrl);
      const layer = AA.doc.createImageLayer(file.name.replace(/\.[^.]+$/, '') || 'Image', img);
      const iw = img.naturalWidth, ih = img.naturalHeight;
      const fit = Math.min(doc.width / iw, doc.height / ih, 1);
      layer.scale = fit;
      layer.x = Math.floor((doc.width - iw * fit) / 2);
      layer.y = Math.floor((doc.height - ih * fit) / 2);
      structural('Add image layer', function () {
        AA.doc.addLayer(doc, layer);
      });
      AA.ui.toast('Image layer added — use “To ASCII” to convert', 'ok');
    } catch (err) {
      AA.ui.toast('Could not load image', 'err');
    }
  }

  async function imageLayerToAscii() {
    const doc = AA.state.doc;
    const layer = doc && AA.doc.activeLayer(doc);
    if (!layer || layer.type !== 'image' || !layer.img) {
      AA.ui.toast('Select an image layer first', 'warn');
      return;
    }
    try {
      const result = AA.imageToAscii.convert(layer.img, {
        cols: doc.width,
        ramp: ' .:-=+*#%@',
        colorMode: 'fg',
        aspect: AA.state.settings.cellAspect
      });
      const asciiTarget = AA.doc.createAsciiLayer(layer.name + ' (ASCII)', doc.width, doc.height);
      const journal = AA.gridops.makeJournal();
      journal.begin(asciiTarget);
      AA.imageToAscii.applyToLayer(result, asciiTarget, doc.width, doc.height, 0, 0, journal, 'replace');
      const diff = journal.commit();
      const idx = doc.layers.indexOf(layer);
      doc.layers.splice(idx, 0, asciiTarget);
      doc.activeLayerId = asciiTarget.id;
      if (diff) AA.history.pushCellDiff('Image → ASCII', diff);
      AA.markDirty();
      AA.renderer.render();
      AA.panels.renderLayers();
      AA.ui.toast('Converted image to ASCII', 'ok');
    } catch (err) {
      AA.ui.toast('Conversion failed: ' + err.message, 'err');
    }
  }

  async function loadReference() {
    const file = await pickFile('image/*');
    if (file) await setReferenceFromFile(file);
  }

  async function setReferenceFromFile(file) {
    try {
      const dataUrl = await AA.utils.readFileAsDataURL(file);
      const img = await AA.utils.loadImage(dataUrl);
      const doc = AA.state.doc;
      const ref = { img: img, x: 0, y: 0, scale: 1, opacity: 0.5, visible: true, flipH: false };
      if (doc) {
        const fit = Math.min(doc.width / img.naturalWidth, doc.height / img.naturalHeight, 1);
        ref.scale = fit;
        ref.x = Math.floor((doc.width - img.naturalWidth * fit) / 2);
        ref.y = Math.floor((doc.height - img.naturalHeight * fit) / 2);
      }
      AA.state.reference = ref;
      AA.events.emit('ref:change');
      AA.renderer.render();
      AA.setTool('reference');
      AA.ui.toast('Reference loaded — drag it with the Reference tool', 'ok');
    } catch (err) {
      AA.ui.toast('Could not load reference', 'err');
    }
  }

  /* ── Image → ASCII dialog ────────────────────────────── */
  async function openImageConverter(fileOrImg, imgMaybe, nameMaybe) {
    let img = null;
    let name = 'image';
    if (fileOrImg && (fileOrImg instanceof HTMLImageElement)) {
      img = fileOrImg;
      name = nameMaybe || 'image';
    } else if (fileOrImg && typeof fileOrImg === 'object' && fileOrImg.name && fileOrImg.size != null) {
      name = fileOrImg.name;
      try {
        const dataUrl = await AA.utils.readFileAsDataURL(fileOrImg);
        img = await AA.utils.loadImage(dataUrl);
      } catch (e) {
        AA.ui.toast('Could not load image', 'err');
        return;
      }
    } else if (imgMaybe) {
      img = imgMaybe;
      name = nameMaybe || 'image';
    } else {
      const f = await pickFile('image/*');
      if (!f) return;
      return openImageConverter(f);
    }

    const opts = {
      cols: Math.min(160, (AA.state.doc && AA.state.doc.width) || 120),
      ramp: ' .:-=+*#%@',
      invert: false,
      brightness: 0,
      contrast: 0,
      gamma: 1,
      colorMode: 'fg',
      dither: 'none',
      aspect: AA.state.settings.cellAspect,
      crop: 'contain',
      threshold: -1
    };

    const body = document.createElement('div');
    body.innerHTML =
      '<div class="i2a-layout">' +
        '<div class="i2a-pane">' +
          '<div class="pane-title">Source</div>' +
          '<div class="preview-box" id="i2a-src"><img id="i2a-img" alt="source"></div>' +
          '<div class="drop-zone" id="i2a-drop">Drop / click to choose another image<br><b>or paste from clipboard</b></div>' +
        '</div>' +
        '<div class="i2a-pane">' +
          '<div class="pane-title">ASCII preview</div>' +
          '<div class="preview-box"><pre id="i2a-out"></pre></div>' +
          '<div class="form-row">' +
            '<label class="check"><input type="checkbox" id="i2a-color" checked> keep colors</label>' +
            '<label class="check"><input type="checkbox" id="i2a-invert"> invert</label>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<fieldset style="margin-top:14px">' +
        '<legend>Conversion</legend>' +
        '<div class="form-grid">' +
          '<label>Width (cols)</label>' +
          '<input type="number" id="i2a-cols" min="8" max="400" value="' + opts.cols + '">' +
          '<label>Character ramp</label>' +
          '<select id="i2a-ramp">' + AA.charsets.ramps().map(function (r) { return '<option value="' + r.id + '">' + AA.utils.escapeHtml(r.name) + '</option>'; }).join('') + '</select>' +
          '<label>Dithering</label>' +
          '<select id="i2a-dither">' +
            '<option value="none">None</option>' +
            '<option value="bayer">Bayer 8×8</option>' +
            '<option value="fs">Floyd–Steinberg</option>' +
          '</select>' +
          '<label>Brightness</label>' +
          '<input type="range" id="i2a-bright" min="-100" max="100" value="0">' +
          '<label>Contrast</label>' +
          '<input type="range" id="i2a-contrast" min="-100" max="100" value="0">' +
          '<label>Gamma</label>' +
          '<input type="range" id="i2a-gamma" min="20" max="300" value="100">' +
          '<label>Crop mode</label>' +
          '<select id="i2a-crop">' +
            '<option value="contain">Contain (fit whole image)</option>' +
            '<option value="cover">Cover (fill frame)</option>' +
            '<option value="stretch">Stretch</option>' +
          '</select>' +
        '</div>' +
      '</fieldset>';

    const previewImg = body.querySelector('#i2a-img');
    try {
      previewImg.src = img.src || (img.toDataURL ? img.toDataURL() : '');
    } catch (e) {}

    const api = AA.dialogs.open({
      title: 'Image → ASCII',
      body: body,
      wide: true,
      buttons: [
        { label: 'Cancel', onClick: function (c) { c(); } },
        { label: 'Add as new layer', onClick: function (c) { c(); doConvert('layer'); } },
        { label: 'Replace document', primary: true, onClick: function (c) { c(); doConvert('replace'); } }
      ]
    });

    let renderTimer = null;
    function scheduleRender() {
      clearTimeout(renderTimer);
      renderTimer = setTimeout(renderPreview, 80);
    }

    function readOpts() {
      opts.cols = Number(body.querySelector('#i2a-cols').value) || 120;
      opts.ramp = AA.charsets.getRamp(body.querySelector('#i2a-ramp').value).ramp;
      opts.dither = body.querySelector('#i2a-dither').value;
      opts.brightness = Number(body.querySelector('#i2a-bright').value);
      opts.contrast = Number(body.querySelector('#i2a-contrast').value);
      opts.gamma = Number(body.querySelector('#i2a-gamma').value) / 100;
      opts.crop = body.querySelector('#i2a-crop').value;
      opts.invert = body.querySelector('#i2a-invert').checked;
      opts.colorMode = body.querySelector('#i2a-color').checked ? 'fg' : 'none';
      opts.aspect = AA.state.settings.cellAspect;
    }

    function renderPreview() {
      try {
        readOpts();
        const result = AA.imageToAscii.convert(img, opts);
        body.querySelector('#i2a-out').textContent = AA.io.gridToText(result, { trimEnd: false });
      } catch (err) {
        console.error(err);
      }
    }

    body.querySelectorAll('input,select').forEach(function (el) {
      el.addEventListener('input', scheduleRender);
      el.addEventListener('change', scheduleRender);
    });

    const drop = body.querySelector('#i2a-drop');
    drop.addEventListener('click', async function () {
      const f = await pickFile('image/*');
      if (!f) return;
      try {
        const dataUrl = await AA.utils.readFileAsDataURL(f);
        img = await AA.utils.loadImage(dataUrl);
        previewImg.src = dataUrl;
        renderPreview();
      } catch (e) {
        AA.ui.toast('Load failed', 'err');
      }
    });
    drop.addEventListener('dragover', function (e) { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', function () { drop.classList.remove('over'); });
    drop.addEventListener('drop', async function (e) {
      e.preventDefault();
      drop.classList.remove('over');
      const f = e.dataTransfer.files && e.dataTransfer.files[0];
      if (!f) return;
      try {
        const dataUrl = await AA.utils.readFileAsDataURL(f);
        img = await AA.utils.loadImage(dataUrl);
        previewImg.src = dataUrl;
        renderPreview();
      } catch (err) {}
    });

    async function doConvert(mode) {
      readOpts();
      try {
        const result = AA.imageToAscii.convert(img, opts);
        if (mode === 'replace') {
          const doc = AA.doc.createDocument({
            name: name.replace(/\.[^.]+$/, ''),
            width: result.width,
            height: result.height
          });
          const journal = AA.gridops.makeJournal();
          journal.begin(doc.layers[0]);
          AA.imageToAscii.applyToLayer(result, doc.layers[0], doc.width, doc.height, 0, 0, journal, 'replace');
          journal.commit();
          await openDocument(doc, { silent: true });
          AA.ui.toast('Converted ' + result.width + '×' + result.height + ' from image', 'ok');
        } else {
          let doc = AA.state.doc;
          if (!doc) {
            doc = AA.doc.createDocument({ name: 'converted', width: result.width, height: result.height });
            await openDocument(doc, { silent: true });
          }
          const layer = AA.doc.createAsciiLayer(name.replace(/\.[^.]+$/, '') || 'ASCII', doc.width, doc.height);
          const journal = AA.gridops.makeJournal();
          journal.begin(layer);
          AA.imageToAscii.applyToLayer(result, layer, doc.width, doc.height, 0, 0, journal, 'replace');
          const diff = journal.commit();
          AA.doc.addLayer(doc, layer);
          if (diff) AA.history.pushCellDiff('Image → ASCII', diff);
          AA.markDirty();
          AA.renderer.render();
          AA.panels.renderLayers();
          AA.ui.toast('Added ASCII layer', 'ok');
        }
      } catch (err) {
        console.error(err);
        AA.ui.toast('Conversion failed: ' + err.message, 'err');
      }
    }

    renderPreview();
    return api;
  }

  /* ══════════════════════════════════════════════════════
     Filters
     ══════════════════════════════════════════════════════ */
  function filterAction(name) {
    const doc = AA.state.doc;
    const layer = doc && AA.doc.activeLayer(doc);
    if (!layer || layer.type !== 'ascii') {
      AA.ui.toast('Select an ASCII layer', 'warn');
      return;
    }
    if (layer.locked) {
      AA.ui.toast('Layer locked', 'warn');
      return;
    }
    const indices = selectionIndices();
    const journal = AA.gridops.makeJournal();
    journal.begin(layer);
    const n = layer.chars.length;
    const list = indices || Array.from({ length: n }, function (_, i) { return i; });
    const ramp = ' .:-=+*#%@';

    const label = {
      invertColors: 'Invert colors', invertChars: 'Invert chars', grayscale: 'Grayscale',
      brightUp: 'Brightness +', brightDown: 'Brightness −', contrastUp: 'Contrast +',
      randomize: 'Randomize', densify: 'Densify', sparse: 'Sparse',
      flipH: 'Flip H', flipV: 'Flip V', rot90: 'Rotate 90°', rot270: 'Rotate 90° CCW'
    }[name] || 'Filter';

    if (name === 'invertColors') {
      for (const i of list) {
        const fg = layer.fg[i];
        if (fg) {
          journal.touch(i);
          const p = AA.color.parseColor(fg);
          layer.fg[i] = AA.color.toCss(255 - p.r, 255 - p.g, 255 - p.b, p.a);
        }
        const bg = layer.bg[i];
        if (bg) {
          journal.touch(i);
          const p = AA.color.parseColor(bg);
          layer.bg[i] = AA.color.toCss(255 - p.r, 255 - p.g, 255 - p.b, p.a);
        }
      }
    } else if (name === 'invertChars') {
      for (const i of list) {
        const idx = ramp.indexOf(layer.chars[i]);
        if (idx >= 0) {
          journal.touch(i);
          layer.chars[i] = ramp[ramp.length - 1 - idx];
        }
      }
    } else if (name === 'grayscale') {
      for (const i of list) {
        const fg = layer.fg[i];
        if (fg) {
          journal.touch(i);
          const p = AA.color.parseColor(fg);
          const g = Math.round(0.2126 * p.r + 0.7152 * p.g + 0.0722 * p.b);
          layer.fg[i] = AA.color.toCss(g, g, g, p.a);
        }
      }
    } else if (name === 'brightUp' || name === 'brightDown') {
      const d = name === 'brightUp' ? 24 : -24;
      for (const i of list) {
        const fg = layer.fg[i];
        if (fg) {
          journal.touch(i);
          const p = AA.color.parseColor(fg);
          layer.fg[i] = AA.color.toCss(
            AA.utils.clamp(p.r + d, 0, 255),
            AA.utils.clamp(p.g + d, 0, 255),
            AA.utils.clamp(p.b + d, 0, 255),
            p.a
          );
        }
      }
    } else if (name === 'contrastUp') {
      for (const i of list) {
        const fg = layer.fg[i];
        if (fg) {
          journal.touch(i);
          const p = AA.color.parseColor(fg);
          layer.fg[i] = AA.color.toCss(
            AA.utils.clamp((p.r - 128) * 1.25 + 128, 0, 255),
            AA.utils.clamp((p.g - 128) * 1.25 + 128, 0, 255),
            AA.utils.clamp((p.b - 128) * 1.25 + 128, 0, 255),
            p.a
          );
        }
      }
    } else if (name === 'randomize') {
      for (const i of list) {
        journal.touch(i);
        layer.chars[i] = ramp[Math.floor(Math.random() * ramp.length)];
      }
    } else if (name === 'densify' || name === 'sparse') {
      const dir = name === 'densify' ? 1 : -1;
      for (const i of list) {
        const idx = ramp.indexOf(layer.chars[i]);
        if (idx >= 0) {
          const ni = AA.utils.clamp(idx + dir, 0, ramp.length - 1);
          if (ni !== idx) {
            journal.touch(i);
            layer.chars[i] = ramp[ni];
          }
        }
      }
    } else if (name === 'flipH' || name === 'flipV' || name === 'rot90' || name === 'rot270') {
      const w = layer.width, h = layer.height;
      const old = { chars: layer.chars.slice(), fg: layer.fg.slice(), bg: layer.bg.slice() };
      const setAt = function (x, y, srcI) {
        if (x < 0 || y < 0 || x >= w || y >= h) return;
        journal.touch(y * w + x);
        layer.chars[y * w + x] = old.chars[srcI];
        layer.fg[y * w + x] = old.fg[srcI];
        layer.bg[y * w + x] = old.bg[srcI];
      };
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const si = y * w + x;
          if (name === 'flipH') setAt(w - 1 - x, y, si);
          else if (name === 'flipV') setAt(x, h - 1 - y, si);
          else if (name === 'rot90') setAt(h - 1 - y, x, si);
          else if (name === 'rot270') setAt(y, w - 1 - x, si);
        }
      }
      if ((name === 'rot90' || name === 'rot270') && w !== h) {
        const nw = h, nh = w;
        for (const l of doc.layers) {
          if (l.type !== 'ascii') continue;
          const nc = { chars: new Array(nw * nh).fill(' '), fg: new Array(nw * nh).fill(null), bg: new Array(nw * nh).fill(null) };
          if (l === layer) {
            for (let y = 0; y < h; y++) {
              for (let x = 0; x < w; x++) {
                let tx, ty;
                if (name === 'rot90') { tx = h - 1 - y; ty = x; }
                else { tx = y; ty = w - 1 - x; }
                const di = ty * nw + tx;
                nc.chars[di] = old.chars[y * w + x];
                nc.fg[di] = old.fg[y * w + x];
                nc.bg[di] = old.bg[y * w + x];
              }
            }
          } else {
            for (let y = 0; y < Math.min(h, nh); y++) {
              for (let x = 0; x < Math.min(w, nw); x++) {
                nc.chars[y * nw + x] = l.chars[y * w + x];
                nc.fg[y * nw + x] = l.fg[y * w + x];
                nc.bg[y * nw + x] = l.bg[y * w + x];
              }
            }
          }
          l.chars = nc.chars;
          l.fg = nc.fg;
          l.bg = nc.bg;
          l.width = nw;
          l.height = nh;
        }
        doc.width = nw;
        doc.height = nh;
        AA.renderer.fitView();
      }
    }

    const diff = journal.commit();
    if (diff) {
      AA.history.pushCellDiff(label, diff);
      AA.markDirty();
      AA.renderer.render();
      AA.panels.renderLayers();
      AA.ui.toast(label + ' applied', 'ok');
    } else {
      AA.ui.toast('Nothing to change', 'warn');
    }
  }

  function quantizeDialog() {
    const doc = AA.state.doc;
    if (!doc) return;
    const palettes = AA.palettes.list();
    const body = document.createElement('div');
    body.innerHTML =
      '<div class="form-grid">' +
        '<label>Palette</label>' +
        '<select id="q-pal">' + palettes.map(function (p) { return '<option value="' + p.id + '">' + AA.utils.escapeHtml(p.name) + '</option>'; }).join('') + '</select>' +
      '</div>' +
      '<p class="hint">Maps every painted cell’s foreground color to the nearest palette color.</p>';
    AA.dialogs.open({
      title: 'Quantize to palette',
      body: body,
      narrow: true,
      buttons: [
        { label: 'Cancel', onClick: function (c) { c(); } },
        {
          label: 'Apply',
          primary: true,
          onClick: function (c) {
            const palId = body.querySelector('#q-pal').value;
            c();
            const layer = AA.doc.activeLayer(doc);
            if (!layer || layer.type !== 'ascii') return;
            const idxs = selectionIndices();
            const journal = AA.gridops.makeJournal();
            journal.begin(layer);
            const list = idxs || Array.from({ length: layer.chars.length }, function (_, i) { return i; });
            for (const i of list) {
              const fg = layer.fg[i];
              if (fg) {
                journal.touch(i);
                layer.fg[i] = AA.palettes.nearest(fg, palId);
              }
            }
            const diff = journal.commit();
            if (diff) {
              AA.history.pushCellDiff('Quantize', diff);
              AA.markDirty();
              AA.renderer.render();
              AA.ui.toast('Quantized to palette', 'ok');
            }
          }
        }
      ]
    });
  }

  /* ══════════════════════════════════════════════════════
     Fill / stroke dialogs
     ══════════════════════════════════════════════════════ */
  function fillSelectionDialog() {
    const doc = AA.state.doc;
    const layer = doc && AA.doc.activeLayer(doc);
    if (!layer || layer.type !== 'ascii') return;
    const body = document.createElement('div');
    body.innerHTML =
      '<div class="form-grid">' +
        '<label>Character</label>' +
        '<input type="text" id="fl-ch" maxlength="2" value="' + AA.utils.escapeHtml(AA.state.char) + '" style="width:70px;font-family:var(--font-mono)">' +
        '<label>Color</label>' +
        '<select id="fl-color">' +
          '<option value="fg">Primary (' + AA.state.colors.fg + ')</option>' +
          '<option value="bg">Secondary (' + AA.state.colors.bg + ')</option>' +
          '<option value="none">Transparent (keep)</option>' +
        '</select>' +
        '<label>Scope</label>' +
        '<select id="fl-scope">' +
          '<option value="selection" ' + (AA.state.selection ? '' : 'disabled') + '>Selection</option>' +
          '<option value="layer">Whole layer</option>' +
        '</select>' +
      '</div>';
    AA.dialogs.open({
      title: 'Fill',
      body: body,
      narrow: true,
      buttons: [
        { label: 'Cancel', onClick: function (c) { c(); } },
        {
          label: 'Fill',
          primary: true,
          onClick: function (c) {
            const ch = body.querySelector('#fl-ch').value || AA.state.char;
            const colorMode = body.querySelector('#fl-color').value;
            const scope = body.querySelector('#fl-scope').value;
            c();
            const journal = AA.gridops.makeJournal();
            journal.begin(layer);
            const repl = {
              char: Array.from(ch)[0],
              fg: colorMode === 'fg' ? AA.state.colors.fg : colorMode === 'bg' ? AA.state.colors.bg : undefined
            };
            if (scope === 'selection' && AA.state.selection && !AA.selection.isEmpty(AA.state.selection)) {
              const idxs = AA.selection.indices(AA.state.selection, doc.width, doc.height);
              AA.gridops.fillAll(layer, doc.width, doc.height, repl, journal, idxs);
            } else {
              AA.gridops.fillAll(layer, doc.width, doc.height, repl, journal, null);
            }
            const diff = journal.commit();
            if (diff) {
              AA.history.pushCellDiff('Fill', diff);
              AA.markDirty();
              AA.renderer.render();
              AA.ui.toast('Filled', 'ok');
            }
          }
        }
      ]
    });
  }

  function strokeDialog() {
    const doc = AA.state.doc;
    const layer = doc && AA.doc.activeLayer(doc);
    if (!layer || layer.type !== 'ascii' || !AA.state.selection) {
      AA.ui.toast('Make a selection first', 'warn');
      return;
    }
    const journal = AA.gridops.makeJournal();
    journal.begin(layer);
    const mask = AA.selection.ensureMask(AA.state.selection, doc.width, doc.height);
    for (let y = 0; y < doc.height; y++) {
      for (let x = 0; x < doc.width; x++) {
        if (!mask[y * doc.width + x]) continue;
        const edge =
          x === 0 || y === 0 || x === doc.width - 1 || y === doc.height - 1 ||
          !mask[y * doc.width + x - 1] || !mask[y * doc.width + x + 1] ||
          !mask[(y - 1) * doc.width + x] || !mask[(y + 1) * doc.width + x];
        if (edge) {
          AA.gridops.setCell(layer, doc.width, x, y, AA.state.char, AA.state.colors.fg, undefined, journal);
        }
      }
    }
    const diff = journal.commit();
    if (diff) {
      AA.history.pushCellDiff('Stroke', diff);
      AA.markDirty();
      AA.renderer.render();
      AA.ui.toast('Stroked selection', 'ok');
    }
  }

  /* ══════════════════════════════════════════════════════
     Save / Open
     ══════════════════════════════════════════════════════ */
  function saveProject(saveAs) {
    const doc = AA.state.doc;
    if (!doc) return;
    if (saveAs) {
      AA.dialogs.prompt('Save project as', 'File name:', doc.name, 'Save').then(function (v) {
        if (v == null) return;
        doc.name = v.replace(/\.aa\.json$/i, '') || doc.name;
        doSave();
      });
      return;
    }
    doSave();

    function doSave() {
      const json = AA.io.projectToJSON(doc);
      const fname = AA.utils.safeFilename(doc.name, 'untitled') + '.aa.json';
      AA.utils.download(new Blob([json], { type: 'application/json' }), fname);
      AA.state.ui.dirty = false;
      AA.state.ui.lastSaved = Date.now();
      updateStatus();
      AA.ui.toast('Project saved: ' + fname, 'ok');
    }
  }

  function autosaveNow() {
    if (!AA.state.doc) return;
    try {
      const data = AA.io.projectToJSON(AA.state.doc);
      const ok = AA.storage.set('autosave', { t: Date.now(), name: AA.state.doc.name, data: data });
      if (ok) {
        AA.state.ui.lastSaved = Date.now();
        AA.state.ui.dirty = false;
        updateStatus();
        AA.ui.toast('Autosaved to browser', 'ok');
      } else {
        AA.ui.toast('Autosave storage full', 'err');
      }
    } catch (e) {
      AA.ui.toast('Autosave failed', 'err');
    }
  }

  async function openImport() {
    const input = document.getElementById('file-input');
    input.accept = '.json,.aa.json,.txt,.ans,.png,.jpg,.jpeg,.gif,.webp,.bmp,.svg,.md';
    input.onchange = async function () {
      const f = input.files && input.files[0];
      input.value = '';
      if (f) await handleFiles([f]);
    };
    input.click();
  }

  /* ══════════════════════════════════════════════════════
     Export dialog
     ══════════════════════════════════════════════════════ */
  function openExportDialog(presetFmt) {
    const doc = AA.state.doc;
    if (!doc) return;
    const body = document.createElement('div');
    body.innerHTML =
      '<div class="form-grid">' +
        '<label>Format</label>' +
        '<select id="ex-fmt">' +
          '<option value="png" ' + (presetFmt === 'png' ? 'selected' : '') + '>PNG image</option>' +
          '<option value="svg" ' + (presetFmt === 'svg' ? 'selected' : '') + '>SVG vector</option>' +
          '<option value="txt" ' + (presetFmt === 'txt' ? 'selected' : '') + '>Plain text (.txt)</option>' +
          '<option value="ansi" ' + (presetFmt === 'ansi' ? 'selected' : '') + '>ANSI truecolor</option>' +
          '<option value="html" ' + (presetFmt === 'html' ? 'selected' : '') + '>Standalone HTML</option>' +
          '<option value="json" ' + (presetFmt === 'json' ? 'selected' : '') + '>Project (.aa.json)</option>' +
        '</select>' +
        '<label>Scale (PNG)</label>' +
        '<select id="ex-scale">' +
          '<option value="1">1×</option>' +
          '<option value="2" selected>2×</option>' +
          '<option value="4">4×</option>' +
        '</select>' +
        '<label>Background</label>' +
        '<select id="ex-bg">' +
          '<option value="transparent">Transparent</option>' +
          '<option value="#0d1117">Dark</option>' +
          '<option value="#ffffff">White</option>' +
          '<option value="current">Canvas color</option>' +
        '</select>' +
        '<label>Selection only</label>' +
        '<label class="check"><input type="checkbox" id="ex-sel" ' + (AA.state.selection ? '' : 'disabled') + '> export selection bounds only</label>' +
      '</div>' +
      '<div class="export-preview" id="ex-prev" style="margin-top:12px"></div>';

    const sel = body.querySelector('#ex-sel');

    function updatePreview() {
      const prev = body.querySelector('#ex-prev');
      const fmt = body.querySelector('#ex-fmt').value;
      const grid = sel.checked && !sel.disabled && AA.state.selection
        ? AA.io.extractSelectionGrid(doc)
        : AA.io.flattenToGrid(doc);
      if (fmt === 'png') {
        const canvas = AA.io.gridToCanvas(grid, {
          scale: 1,
          cellW: AA.renderer.metrics().cellW,
          cellH: AA.renderer.metrics().cellH,
          fontSize: AA.state.settings.fontSize,
          background: 'transparent'
        });
        prev.innerHTML = '';
        canvas.style.maxWidth = '100%';
        canvas.style.maxHeight = '200px';
        prev.appendChild(canvas);
      } else if (fmt === 'json') {
        prev.innerHTML = '<pre>' + AA.utils.escapeHtml(JSON.stringify({ name: doc.name, size: doc.width + '×' + doc.height, layers: doc.layers.length })) + '</pre>';
      } else {
        const text = (fmt === 'ansi' ? AA.io.gridToANSI(grid) : AA.io.gridToText(grid, { trimEnd: false })).slice(0, 4000);
        prev.innerHTML = '<pre></pre>';
        prev.querySelector('pre').textContent = text;
      }
    }
    body.querySelectorAll('select,input[type="checkbox"]').forEach(function (el) {
      el.addEventListener('change', updatePreview);
    });
    updatePreview();

    AA.dialogs.open({
      title: 'Export',
      body: body,
      wide: true,
      buttons: [
        { label: 'Cancel', onClick: function (c) { c(); } },
        {
          label: 'Copy',
          onClick: async function () {
            const fmt = body.querySelector('#ex-fmt').value;
            const grid = sel.checked && !sel.disabled && AA.state.selection
              ? AA.io.extractSelectionGrid(doc)
              : AA.io.flattenToGrid(doc);
            let ok = false;
            if (fmt === 'txt') ok = await AA.io.copyText(AA.io.gridToText(grid, { trimEnd: false }));
            else if (fmt === 'ansi') ok = await AA.io.copyText(AA.io.gridToANSI(grid));
            else if (fmt === 'html') ok = await AA.io.copyHTML(grid);
            else if (fmt === 'png') ok = await AA.io.copyPNG(grid, { scale: 2, cellW: AA.renderer.metrics().cellW, cellH: AA.renderer.metrics().cellH, fontSize: AA.state.settings.fontSize });
            else ok = await AA.utils.copyText(AA.io.projectToJSON(doc));
            AA.ui.toast(ok ? 'Copied to clipboard' : 'Clipboard blocked by browser', ok ? 'ok' : 'err');
          }
        },
        {
          label: 'Download',
          primary: true,
          onClick: function (c) {
            const fmt = body.querySelector('#ex-fmt').value;
            const scale = Number(body.querySelector('#ex-scale').value);
            let bg = body.querySelector('#ex-bg').value;
            if (bg === 'current') bg = doc.bg || 'transparent';
            c();
            AA.io.exportFile(fmt, doc, {
              scale: scale,
              background: bg,
              selectionOnly: sel.checked && !sel.disabled
            });
            AA.ui.toast('Exporting ' + fmt.toUpperCase() + '…', 'ok');
          }
        }
      ]
    });
  }

  /* ══════════════════════════════════════════════════════
     Restore autosave
     ══════════════════════════════════════════════════════ */
  async function tryRestoreAutosave() {
    const saved = AA.storage.get('autosave');
    if (!saved || !saved.data) return false;
    try {
      const doc = await AA.io.loadProject(saved.data);
      await openDocument(doc, { silent: true, fit: true });
      AA.state.ui.lastSaved = saved.t;
      AA.state.ui.dirty = false;
      updateStatus();
      AA.ui.toast('Restored autosave “' + doc.name + '” from ' + AA.utils.timeLabel(saved.t) + ' — File ▸ Save to keep', 'info', 5000);
      return true;
    } catch (e) {
      console.warn('autosave restore failed', e);
      return false;
    }
  }

  async function offerRestore() {
    const saved = AA.storage.get('autosave');
    if (!saved || !saved.data) return false;
    const ok = await AA.dialogs.confirm(
      'Restore work?',
      'An autosave of “' + (saved.name || 'untitled') + '” from ' + new Date(saved.t).toLocaleString() + ' exists in this browser. Restore it?',
      { okLabel: 'Restore' }
    );
    if (!ok) {
      AA.storage.remove('autosave');
      return false;
    }
    return tryRestoreAutosave();
  }

  /* ══════════════════════════════════════════════════════
     Boot
     ══════════════════════════════════════════════════════ */
  function bindChrome() {
    document.getElementById('btn-theme').addEventListener('click', toggleTheme);
    document.getElementById('btn-panel-toggle').addEventListener('click', togglePanel);

    AA.events.on('tool:change', updateStatus);
    AA.events.on('selection:change', updateStatus);
    AA.events.on('doc:dirty', updateStatus);
    AA.events.on('doc:saved', updateStatus);
    AA.events.on('doc:open', updateStatus);
    AA.events.on('doc:layers', updateStatus);

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && AA._pastePending) {
        e.preventDefault();
        commitPaste();
      }
    });
    AA.events.on('tool:change', function () {
      if (AA._pastePending) commitPaste();
    });
  }

  async function boot() {
    AA.loadPersistedState();
    AA.renderer.init();
    AA.menus.init();
    AA.toolbar.init();
    AA.panels.init();
    AA.shortcuts.init();
    AA.viewport.init();
    bindChrome();

    // narrow screens: keep the canvas clear — panel starts as an overlay drawer
    if (window.innerWidth <= 820) setPanel(false);
    let wasNarrow = window.innerWidth <= 820;
    window.addEventListener('resize', function () {
      const narrow = window.innerWidth <= 820;
      if (narrow && !wasNarrow) setPanel(false);
      wasNarrow = narrow;
    });

    AA.dialogs.openExport = openExportDialog;

    const restored = await offerRestore();
    if (!restored) {
      newDocument({ name: 'untitled', width: 120, height: 40 });
    }
    AA.events.emit('app:ready');

    if (!AA.storage.get('welcomed')) {
      AA.storage.set('welcomed', 1);
      setTimeout(function () {
        AA.ui.toast('Welcome — drag an image in to convert it to ASCII, or pick a brush and draw', 'info', 6000);
      }, 600);
    }
  }

  AA.app = {
    VERSION: AA.VERSION,
    newDocument: newDocument,
    openDocument: openDocument,
    updateStatus: updateStatus,
    zoomBy: zoomBy,
    zoomTo: zoomTo,
    toggleGrid: toggleGrid,
    togglePanel: togglePanel,
    setPanel: setPanel,
    toggleTheme: toggleTheme,
    toggleFullscreen: toggleFullscreen,
    selectAll: selectAll,
    deselect: deselect,
    invertSelection: invertSelection,
    growSelection: growSelection,
    selectSimilarChars: selectSimilarChars,
    clipboardOp: clipboardOp,
    commitPaste: commitPaste,
    addLayer: addLayer,
    duplicateLayer: duplicateLayer,
    deleteLayer: deleteLayer,
    moveLayer: moveLayer,
    mergeDown: mergeDown,
    flatten: flatten,
    resizeDocument: resizeDocument,
    toggleLayerVisibility: toggleLayerVisibility,
    toggleLayerLock: toggleLayerLock,
    addImageLayer: addImageLayer,
    imageLayerToAscii: imageLayerToAscii,
    loadReference: loadReference,
    openImageConverter: openImageConverter,
    filterAction: filterAction,
    quantizeDialog: quantizeDialog,
    fillSelectionDialog: fillSelectionDialog,
    strokeDialog: strokeDialog,
    saveProject: saveProject,
    autosaveNow: autosaveNow,
    openImport: openImport,
    openExportDialog: openExportDialog,
    handleFiles: handleFiles,
    tryRestoreAutosave: tryRestoreAutosave,
    offerRestore: offerRestore,
    structural: structural,
    boot: boot
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window.AA);
