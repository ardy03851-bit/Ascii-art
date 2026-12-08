/* ASCII Art Studio — side panels: color picker, layers, chars, history, reference */
'use strict';
window.AA = window.AA || {};

(function (AA) {
  const C = () => AA.color;

  /* ── collapsible panels ────────────────────────────────── */
  function initPanelToggles() {
    document.querySelectorAll('.panel-head[data-toggle]').forEach((head) => {
      head.addEventListener('click', () => {
        const sec = document.getElementById(head.dataset.toggle);
        if (!sec) return;
        const open = sec.dataset.open === 'true';
        sec.dataset.open = open ? 'false' : 'true';
        if (!open && head.dataset.toggle === 'panel-color') {
          // redraw pickers when opened (canvas may have been hidden)
          setTimeout(() => { drawSV(); drawHue(); drawAlpha(); syncColorUI(); }, 10);
        }
      });
    });
  }

  /* ══════════════════════════════════════════════════════
     COLOR PICKER
     ══════════════════════════════════════════════════════ */
  let hsv = { h: 0, s: 0, v: 1 };
  let alpha = 1;
  let editingFg = true; // which swatch the picker edits

  function currentHex() {
    return editingFg ? AA.state.colors.fg : AA.state.colors.bg;
  }
  function currentAlpha() {
    return editingFg ? AA.state.colors.fgAlpha : AA.state.colors.bgAlpha;
  }

  function setHSVFromHex(hex) {
    const p = C().parseColor(hex);
    const h = C().rgbToHsv(p.r, p.g, p.b);
    hsv = h;
    alpha = p.a;
  }

  function commitColor(pushRecent) {
    const hex = C().hsvToHex(hsv.h, hsv.s, hsv.v);
    AA.setColor(editingFg ? 'fg' : 'bg', hex, alpha);
    if (pushRecent) AA.pushRecentColor(hex, alpha);
    syncColorUI();
    drawSV();
    drawHue();
    drawAlpha();
  }

  function drawSV() {
    const canvas = document.getElementById('sv-canvas');
    if (!canvas) return;
    const w = canvas.width, h = canvas.height;
    const ctx = canvas.getContext('2d');
    // base hue
    ctx.fillStyle = C().hsvToHex(hsv.h, 1, 1);
    ctx.fillRect(0, 0, w, h);
    // white → transparent
    let g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // black → transparent
    g = ctx.createLinearGradient(0, h, 0, 0);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    positionSVCursor();
  }

  function positionSVCursor() {
    const cur = document.getElementById('sv-cursor');
    const wrap = cur && cur.parentElement;
    if (!cur || !wrap) return;
    const r = wrap.getBoundingClientRect();
    const x = (hsv.s) * r.width;
    const y = (1 - hsv.v) * r.height;
    cur.style.left = x + 'px';
    cur.style.top = y + 'px';
  }

  function drawHue() {
    const canvas = document.getElementById('hue-canvas');
    if (!canvas) return;
    const w = canvas.width, h = canvas.height;
    const ctx = canvas.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, w, 0);
    for (let i = 0; i <= 12; i++) {
      g.addColorStop(i / 12, C().hsvToHex((i / 12) * 360, 1, 1));
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const cur = document.getElementById('hue-cursor');
    if (cur) {
      const wrap = cur.parentElement.getBoundingClientRect();
      cur.style.left = (hsv.h / 360) * wrap.width + 'px';
    }
  }

  function drawAlpha() {
    const canvas = document.getElementById('alpha-canvas');
    if (!canvas) return;
    const w = canvas.width, h = canvas.height;
    const ctx = canvas.getContext('2d');
    // checker
    ctx.fillStyle = '#888';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ccc';
    for (let y = 0; y < h; y += 8) {
      for (let x = ((y / 8) % 2) * 8; x < w; x += 16) ctx.fillRect(x, y, 8, 8);
    }
    const hex = C().hsvToHex(hsv.h, hsv.s, hsv.v);
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, hex);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const cur = document.getElementById('alpha-cursor');
    if (cur) {
      const wrap = cur.parentElement.getBoundingClientRect();
      cur.style.left = alpha * wrap.width + 'px';
    }
  }

  function syncColorUI() {
    const hex = currentHex();
    const a = currentAlpha();
    const hex8 = a < 1
      ? hex + Math.round(a * 255).toString(16).padStart(2, '0')
      : hex;
    const hexInput = document.getElementById('hex-input');
    if (hexInput && document.activeElement !== hexInput) hexInput.value = hex8;
    const aInput = document.getElementById('alpha-input');
    if (aInput && document.activeElement !== aInput) aInput.value = Math.round(a * 255).toString(16).padStart(2, '0');
    const rgb = C().hexToRgb(hex);
    const setN = (id, v) => {
      const el = document.getElementById(id);
      if (el && document.activeElement !== el) el.value = v;
    };
    setN('in-r', rgb.r);
    setN('in-g', rgb.g);
    setN('in-b', rgb.b);
    const native = document.getElementById('fg-native');
    const nativeBg = document.getElementById('bg-native');
    if (native) native.value = hex.slice(0, 7);
    if (nativeBg) nativeBg.value = AA.state.colors.bg.slice(0, 7);
    const swFg = document.getElementById('swatch-fg');
    const swBg = document.getElementById('swatch-bg');
    if (swFg) swFg.style.setProperty('--swatch-color', AA.state.colors.fg);
    if (swBg) swBg.style.setProperty('--swatch-color', AA.state.colors.bg);
    if (swFg) swFg.classList.toggle('editing', editingFg);
    if (swBg) swBg.classList.toggle('editing', !editingFg);
    positionSVCursor();
    renderRecent();
  }

  function bindSV() {
    const wrap = document.querySelector('.sv-wrap');
    if (!wrap) return;
    let dragging = false;
    const apply = (e) => {
      const r = wrap.getBoundingClientRect();
      const x = AA.utils.clamp((e.clientX - r.left) / r.width, 0, 1);
      const y = AA.utils.clamp((e.clientY - r.top) / r.height, 0, 1);
      hsv.s = x;
      hsv.v = 1 - y;
      commitColor(false);
    };
    wrap.addEventListener('pointerdown', (e) => {
      dragging = true;
      wrap.setPointerCapture(e.pointerId);
      apply(e);
      e.preventDefault();
    });
    wrap.addEventListener('pointermove', (e) => { if (dragging) apply(e); });
    wrap.addEventListener('pointerup', (e) => {
      if (dragging) { dragging = false; commitColor(true); }
    });
    wrap.addEventListener('pointercancel', () => { dragging = false; });
  }

  function bindStrip(canvasId, cursorId, apply) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const strip = canvas.parentElement;
    let dragging = false;
    const doApply = (e) => {
      const r = strip.getBoundingClientRect();
      const x = AA.utils.clamp((e.clientX - r.left) / r.width, 0, 1);
      apply(x);
      commitColor(false);
    };
    strip.addEventListener('pointerdown', (e) => {
      dragging = true;
      strip.setPointerCapture(e.pointerId);
      doApply(e);
      e.preventDefault();
    });
    strip.addEventListener('pointermove', (e) => { if (dragging) doApply(e); });
    strip.addEventListener('pointerup', () => {
      if (dragging) { dragging = false; commitColor(true); }
    });
    strip.addEventListener('pointercancel', () => { dragging = false; });
  }

  function renderRecent() {
    const el = document.getElementById('recent-colors');
    if (!el) return;
    el.innerHTML = '';
    for (const entry of AA.state.recentColors) {
      const b = document.createElement('button');
      b.className = 'recent-chip';
      b.title = entry;
      b.style.setProperty('--c', entry.length > 7
        ? C().toCss(...Object.values(C().hexToRgb(entry.slice(0, 7))), parseInt(entry.slice(7, 9) || 'ff', 16) / 255)
        : entry);
      b.addEventListener('click', () => {
        const p = C().parseColor(entry);
        AA.setColor(editingFg ? 'fg' : 'bg', C().rgbToHex(p.r, p.g, p.b), p.a);
        setHSVFromHex(entry);
        syncColorUI();
        drawSV(); drawHue(); drawAlpha();
      });
      el.appendChild(b);
    }
  }

  function renderPalette() {
    const sel = document.getElementById('palette-select');
    const grid = document.getElementById('palette-grid');
    if (!sel || !grid) return;
    const list = AA.palettes.list();
    const cur = sel.value || 'ansi16';
    sel.innerHTML = '';
    for (const p of list) {
      const o = document.createElement('option');
      o.value = p.id;
      o.textContent = p.name + (p.custom ? ` (${p.colors.length})` : '');
      sel.appendChild(o);
    }
    sel.value = list.find((p) => p.id === cur) ? cur : list[0].id;
    const pal = AA.palettes.get(sel.value);
    grid.innerHTML = '';
    pal.colors.forEach((hex, i) => {
      const b = document.createElement('button');
      b.className = 'swatch-chip' + (hex === currentHex() ? ' selected' : '');
      b.title = hex + (pal.custom ? '  (click = select, right-click = remove)' : '');
      b.style.setProperty('--c', hex);
      b.addEventListener('click', () => {
        AA.setColor(editingFg ? 'fg' : 'bg', hex, 1);
        setHSVFromHex(hex);
        syncColorUI();
        drawSV(); drawHue(); drawAlpha();
        renderPalette();
      });
      if (pal.custom) {
        b.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          AA.palettes.removeCustomAt(i);
          renderPalette();
          AA.ui.toast('Removed from palette', 'info');
        });
      }
      grid.appendChild(b);
    });
  }

  function initColorPanel() {
    setHSVFromHex(AA.state.colors.fg);
    drawSV();
    drawHue();
    drawAlpha();
    syncColorUI();
    bindSV();
    bindStrip('hue-canvas', 'hue-cursor', (x) => { hsv.h = x * 360; });
    bindStrip('alpha-canvas', 'alpha-cursor', (x) => { alpha = x; });

    // swatch click = edit target
    document.getElementById('swatch-fg').addEventListener('click', () => {
      editingFg = true;
      setHSVFromHex(AA.state.colors.fg);
      drawSV(); drawHue(); drawAlpha(); syncColorUI(); renderPalette();
    });
    document.getElementById('swatch-bg').addEventListener('click', () => {
      editingFg = false;
      setHSVFromHex(AA.state.colors.bg);
      drawSV(); drawHue(); drawAlpha(); syncColorUI(); renderPalette();
    });
    // swap
    document.querySelector('.swatch-pair').addEventListener('dblclick', () => {
      const f = AA.state.colors.fg, b = AA.state.colors.bg;
      AA.setColor('fg', b);
      AA.setColor('bg', f);
      setHSVFromHex(AA.state.colors.fg);
      drawSV(); drawHue(); drawAlpha(); syncColorUI();
      AA.ui.toast('Swapped colors', 'info');
    });

    const hexInput = document.getElementById('hex-input');
    hexInput.addEventListener('focus', () => { hexInput.select(); });
    hexInput.addEventListener('change', () => {
      let v = hexInput.value.trim();
      if (!v.startsWith('#')) v = '#' + v;
      const p = C().parseColor(v);
      const hex = C().rgbToHex(p.r, p.g, p.b);
      alpha = v.length === 9 ? parseInt(v.slice(7, 9), 16) / 255 : (v.length === 7 ? 1 : p.a);
      AA.setColor(editingFg ? 'fg' : 'bg', hex, alpha);
      setHSVFromHex(hex);
      drawSV(); drawHue(); drawAlpha(); syncColorUI();
      AA.pushRecentColor(hex, alpha);
    });

    document.getElementById('alpha-input').addEventListener('change', (e) => {
      const a = parseInt(e.target.value, 16) / 255;
      alpha = isNaN(a) ? 1 : a;
      commitColor(true);
    });

    ['in-r', 'in-g', 'in-b'].forEach((id) => {
      document.getElementById(id).addEventListener('change', () => {
        const r = Number(document.getElementById('in-r').value);
        const g = Number(document.getElementById('in-g').value);
        const b = Number(document.getElementById('in-b').value);
        const hex = C().rgbToHex(r, g, b);
        AA.setColor(editingFg ? 'fg' : 'bg', hex, alpha);
        setHSVFromHex(hex);
        drawSV(); drawHue(); drawAlpha(); syncColorUI();
      });
    });

    document.getElementById('fg-native').addEventListener('input', (e) => {
      editingFg = true;
      AA.setColor('fg', e.target.value, alpha);
      setHSVFromHex(e.target.value);
      drawSV(); drawHue(); drawAlpha(); syncColorUI();
    });
    document.getElementById('bg-native').addEventListener('input', (e) => {
      AA.setColor('bg', e.target.value, alpha);
      setHSVFromHex(e.target.value);
      drawSV(); drawHue(); drawAlpha(); syncColorUI();
    });

    document.getElementById('palette-select').addEventListener('change', renderPalette);
    document.getElementById('palette-add').addEventListener('click', () => {
      const hex = currentHex();
      if (AA.palettes.addCustom(hex)) {
        document.getElementById('palette-select').value = 'custom';
        renderPalette();
        AA.ui.toast(`Added ${hex} to My palette`, 'ok');
      } else {
        AA.ui.toast('Already in palette', 'warn');
      }
    });
    document.getElementById('palette-del').addEventListener('click', () => {
      const grid = document.getElementById('palette-grid');
      const chips = Array.from(grid.children);
      const idx = chips.findIndex((c) => c.classList.contains('selected'));
      if (idx >= 0) {
        AA.palettes.removeCustomAt(idx);
        renderPalette();
      } else {
        AA.ui.toast('Click a swatch first, then ×', 'warn');
      }
    });

    AA.events.on('color:change', () => syncColorUI());
    AA.events.on('colors:recent', renderRecent);
    renderPalette();
    renderRecent();
  }

  /* ══════════════════════════════════════════════════════
     LAYERS PANEL
     ══════════════════════════════════════════════════════ */
  function renderLayers() {
    const list = document.getElementById('layer-list');
    const doc = AA.state.doc;
    if (!list || !doc) return;
    list.innerHTML = '';
    // show top layer first (visual order)
    const layers = doc.layers.slice().reverse();
    for (const layer of layers) {
      const li = document.createElement('li');
      li.className = 'layer-item' + (layer.id === doc.activeLayerId ? ' active' : '') + (layer.visible ? '' : ' hidden-layer');
      li.dataset.id = layer.id;

      const vis = document.createElement('button');
      vis.className = 'layer-vis';
      vis.title = 'Toggle visibility';
      vis.textContent = layer.visible ? '👁' : '–';
      vis.addEventListener('click', (e) => {
        e.stopPropagation();
        layer.visible = !layer.visible;
        AA.renderer.markFull();
        AA.renderer.render();
        AA.markDirty();
        renderLayers();
      });

      const thumb = document.createElement('div');
      thumb.className = 'layer-thumb';
      const canvas = AA.doc.layerThumb(layer, 68, 48, 3);
      thumb.appendChild(canvas);

      const name = document.createElement('span');
      name.className = 'layer-name';
      name.textContent = layer.name;
      name.title = 'Double-click to rename';

      const badge = document.createElement('span');
      badge.className = 'layer-badge' + (layer.type === 'image' ? ' img' : '');
      badge.textContent = layer.type === 'image' ? 'img' : 'A';

      const lock = document.createElement('button');
      lock.className = 'layer-lock' + (layer.locked ? ' on' : '');
      lock.title = 'Toggle lock';
      lock.textContent = layer.locked ? '🔒' : '🔓';
      lock.style.fontSize = '11px';
      lock.addEventListener('click', (e) => {
        e.stopPropagation();
        layer.locked = !layer.locked;
        renderLayers();
      });

      li.appendChild(vis);
      li.appendChild(thumb);
      li.appendChild(name);
      li.appendChild(badge);
      li.appendChild(lock);

      li.addEventListener('click', () => {
        doc.activeLayerId = layer.id;
        AA.events.emit('layer:active');
        renderLayers();
      });
      li.addEventListener('dblclick', () => {
        const input = document.createElement('input');
        input.className = 'layer-rename';
        input.value = layer.name;
        li.replaceChild(input, name);
        input.focus();
        input.select();
        const done = () => {
          layer.name = input.value.trim() || layer.name;
          renderLayers();
          AA.markDirty();
        };
        input.addEventListener('blur', done);
        input.addEventListener('keydown', (e) => {
          e.stopPropagation();
          if (e.key === 'Enter') input.blur();
          if (e.key === 'Escape') { input.value = layer.name; input.blur(); }
        });
      });

      list.appendChild(li);
    }

    // opacity control
    const active = AA.doc.activeLayer(doc);
    const op = document.getElementById('layer-opacity');
    const opVal = document.getElementById('layer-opacity-val');
    if (active && op) {
      op.value = Math.round(active.opacity * 100);
      opVal.textContent = Math.round(active.opacity * 100) + '%';
    }
  }

  function initLayersPanel() {
    document.getElementById('layer-add').addEventListener('click', () => AA.app.addLayer());
    document.getElementById('layer-dup').addEventListener('click', () => AA.app.duplicateLayer());
    document.getElementById('layer-up').addEventListener('click', () => AA.app.moveLayer(-1));
    document.getElementById('layer-down').addEventListener('click', () => AA.app.moveLayer(1));
    document.getElementById('layer-merge').addEventListener('click', () => AA.app.mergeDown());
    document.getElementById('layer-flat').addEventListener('click', () => AA.app.flatten());
    document.getElementById('layer-del').addEventListener('click', () => AA.app.deleteLayer());
    document.getElementById('layer-add-image').addEventListener('click', () => AA.app.addImageLayer());
    document.getElementById('layer-img2ascii').addEventListener('click', () => AA.app.imageLayerToAscii());
    document.getElementById('layer-opacity').addEventListener('input', (e) => {
      const doc = AA.state.doc;
      const layer = doc && AA.doc.activeLayer(doc);
      if (!layer) return;
      layer.opacity = Number(e.target.value) / 100;
      document.getElementById('layer-opacity-val').textContent = e.target.value + '%';
      AA.renderer.render();
      AA.markDirty();
    });
    AA.events.on('doc:layers', renderLayers);
    AA.events.on('layer:active', renderLayers);
    AA.events.on('doc:changed', renderLayers);
    renderLayers();
  }

  /* ══════════════════════════════════════════════════════
     CHARACTERS PANEL
     ══════════════════════════════════════════════════════ */
  function renderCharset() {
    const sel = document.getElementById('charset-select');
    if (!sel) return;
    sel.innerHTML = '';
    for (const s of AA.charsets.list()) {
      const o = document.createElement('option');
      o.value = s.id;
      o.textContent = s.name;
      sel.appendChild(o);
    }
    sel.value = AA.state.charsetId;
    renderCharGrid();
    updateCharPreview();
  }

  function renderCharGrid() {
    const grid = document.getElementById('char-grid');
    if (!grid) return;
    grid.innerHTML = '';
    const set = AA.charsets.get(AA.state.charsetId);
    for (const ch of set.chars) {
      const b = document.createElement('button');
      b.className = 'char-cell' + (ch === AA.state.char ? ' active' : '');
      b.textContent = ch;
      b.title = JSON.stringify(ch);
      b.addEventListener('click', () => {
        AA.setChar(ch);
        renderCharGrid();
        updateCharPreview();
      });
      grid.appendChild(b);
    }
  }

  function updateCharPreview() {
    const el = document.getElementById('char-preview');
    if (el) {
      el.textContent = AA.state.char;
      el.style.setProperty('--fg-preview', AA.state.colors.fg);
    }
  }

  function initCharsPanel() {
    document.getElementById('charset-select').addEventListener('change', (e) => {
      AA.state.charsetId = e.target.value;
      const set = AA.charsets.get(AA.state.charsetId);
      if (!set.chars.includes(AA.state.char)) AA.setChar(set.chars[Math.floor(set.chars.length / 2)]);
      renderCharGrid();
      updateCharPreview();
      AA.persistStateDebounced();
    });
    document.getElementById('brush-char-follow').addEventListener('change', () => {});
    document.getElementById('custom-ramp-apply').addEventListener('click', () => {
      const ramp = AA.charsets.sanitizeRamp(document.getElementById('custom-ramp').value);
      if (!ramp) {
        AA.ui.toast('Ramp needs at least 2 characters', 'warn');
        return;
      }
      // inject as a dynamic set
      const id = 'custom';
      const existing = AA.charsets.list().find((s) => s.id === id);
      const chars = Array.from(ramp);
      if (existing) {
        existing.chars = chars;
        existing.name = 'Custom ramp';
      } else {
        AA.charsets.list().push({ id, name: 'Custom ramp', chars });
      }
      AA.state.charsetId = id;
      renderCharset();
      AA.ui.toast('Custom ramp active', 'ok');
    });
    AA.events.on('char:change', () => {
      renderCharGrid();
      updateCharPreview();
    });
    AA.events.on('color:change', updateCharPreview);
    renderCharset();
  }

  /* ══════════════════════════════════════════════════════
     HISTORY PANEL
     ══════════════════════════════════════════════════════ */
  function renderHistory() {
    const list = document.getElementById('history-list');
    if (!list) return;
    const entries = AA.history.entries();
    list.innerHTML = '';
    if (!entries.length) {
      list.innerHTML = '<li class="empty-note">No actions yet</li>';
      return;
    }
    entries.forEach((e) => {
      const li = document.createElement('li');
      li.className = 'history-item' + (e.current ? ' current' : '') + (e.future ? ' future' : '');
      li.innerHTML = `<span class="h-idx">${e.index + 1}</span><span class="h-label"></span>`;
      li.querySelector('.h-label').textContent = e.label;
      li.addEventListener('click', () => {
        AA.history.jumpTo(e.index);
      });
      list.appendChild(li);
    });
    list.scrollTop = list.scrollHeight;
  }

  function initHistoryPanel() {
    document.getElementById('hist-undo').addEventListener('click', () => AA.history.undo());
    document.getElementById('hist-redo').addEventListener('click', () => AA.history.redo());
    AA.events.on('history:change', renderHistory);
    renderHistory();
  }

  /* ══════════════════════════════════════════════════════
     REFERENCE PANEL
     ══════════════════════════════════════════════════════ */
  function initReferencePanel() {
    document.getElementById('ref-load').addEventListener('click', () => AA.app.loadReference());
    document.getElementById('ref-visible').addEventListener('change', (e) => {
      if (AA.state.reference) {
        AA.state.reference.visible = e.target.checked;
        AA.renderer.render();
      }
    });
    document.getElementById('ref-opacity').addEventListener('input', (e) => {
      document.getElementById('ref-opacity-val').textContent = e.target.value + '%';
      if (AA.state.reference) {
        AA.state.reference.opacity = Number(e.target.value) / 100;
        AA.renderer.render();
      }
    });
    document.getElementById('ref-scale').addEventListener('input', (e) => {
      document.getElementById('ref-scale-val').textContent = e.target.value + '%';
      if (AA.state.reference) {
        AA.state.reference.scale = Number(e.target.value) / 100;
        AA.renderer.render();
      }
    });
    document.getElementById('ref-flip').addEventListener('click', () => {
      if (AA.state.reference) {
        AA.state.reference.flipH = !AA.state.reference.flipH;
        AA.renderer.render();
      }
    });
    document.getElementById('ref-center').addEventListener('click', () => {
      if (AA.state.reference && AA.state.doc) {
        const ref = AA.state.reference;
        ref.x = 0;
        ref.y = 0;
        // center roughly
        const iw = (ref.img.naturalWidth || ref.img.width) * ref.scale;
        const ih = (ref.img.naturalHeight || ref.img.height) * ref.scale;
        ref.x = Math.max(0, (AA.state.doc.width - iw) / 2);
        ref.y = Math.max(0, (AA.state.doc.height - ih) / 2);
        AA.renderer.render();
        AA.events.emit('ref:change');
      }
    });
    document.getElementById('ref-clear').addEventListener('click', () => {
      AA.state.reference = null;
      document.getElementById('ref-controls').hidden = true;
      document.getElementById('ref-load').hidden = false;
      AA.renderer.render();
      AA.ui.toast('Reference removed', 'info');
    });

    AA.events.on('ref:change', () => {
      const ref = AA.state.reference;
      const controls = document.getElementById('ref-controls');
      const loadBtn = document.getElementById('ref-load');
      if (!controls || !loadBtn) return;
      if (ref) {
        controls.hidden = false;
        loadBtn.hidden = true;
        document.getElementById('ref-visible').checked = ref.visible;
        document.getElementById('ref-opacity').value = Math.round(ref.opacity * 100);
        document.getElementById('ref-opacity-val').textContent = Math.round(ref.opacity * 100) + '%';
        document.getElementById('ref-scale').value = Math.round(ref.scale * 100);
        document.getElementById('ref-scale-val').textContent = Math.round(ref.scale * 100) + '%';
      } else {
        controls.hidden = true;
        loadBtn.hidden = false;
      }
    });
  }

  function init() {
    initPanelToggles();
    initColorPanel();
    initLayersPanel();
    initCharsPanel();
    initHistoryPanel();
    initReferencePanel();
    AA.events.on('layer:active', updateCharPreview);
  }

  AA.panels = { init, renderLayers, renderHistory, renderCharset, syncColorUI };
})(window.AA);
