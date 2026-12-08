/* ASCII Art Studio — tools: 12+ brushes & interactive tools
   Tools: brush, pencil, airbrush, eraser, fill, gradient, line, rect,
          ellipse, text, eyedropper, wand, lasso, marquee, move, hand, reference
*/
'use strict';
window.AA = window.AA || {};

(function (AA) {
  const G = () => AA.gridops;

  /* ── shared helpers ─────────────────────────────────────── */

  function activeLayerForPaint() {
    const doc = AA.state.doc;
    if (!doc) return null;
    const layer = AA.doc.activeLayer(doc);
    if (!layer) return null;
    if (layer.type !== 'ascii') {
      AA.ui.toast('Select an ASCII layer to paint', 'warn');
      return null;
    }
    if (layer.locked) {
      AA.ui.toast('Layer is locked', 'warn');
      return null;
    }
    return layer;
  }

  /** Velocity-based dynamics: returns {sizeMul, opacityMul} */
  function velocityDynamics(vel) {
    const o = AA.state.toolOpts;
    let sizeMul = 1, opMul = 1;
    // vel in cells/ms
    const speed = AA.utils.clamp(vel * 60, 0, 1); // normalized-ish
    if (o.autoSize) {
      // faster → thinner (calligraphy feel), range 0.45..1
      sizeMul = AA.utils.lerp(1, 0.45, speed);
    }
    if (o.autoOpacity) {
      // faster → lighter, range 0.35..1
      opMul = AA.utils.lerp(1, 0.35, speed);
    }
    return { sizeMul, opMul };
  }

  function paintOpts(extra) {
    const st = AA.state;
    const o = st.toolOpts;
    return Object.assign({
      char: o.char || st.char,
      fg: st.colors.fg,
      bg: undefined,          // bg only set when explicitly painting bg
      size: Math.max(0, (o.size || 1) - 1), // size 1 = radius 0
      hardness: o.hardness != null ? o.hardness : 100,
      shape: o.shape || 'round',
      opacity: o.opacity != null ? o.opacity : 100,
      spacing: 0.4
    }, extra || {});
  }

  /* ── stroke session (shared by freehand tools) ──────────── */

  function makeStroke(toolId) {
    return {
      toolId,
      active: false,
      last: null,       // {x,y,t}
      journal: null,
      layer: null,
      moved: false,
      startCell: null,
      snapshot: null
    };
  }

  /* ══════════════════════════════════════════════════════
     TOOL REGISTRY
     each tool: { id, name, icon, key, cursor, hint,
       onDown(st, cell, ev), onMove(st, cell, ev), onUp(st, cell, ev),
       optionsRender(el) }  — options bar content is handled by toolbar.js
     ══════════════════════════════════════════════════════ */

  const tools = {};

  /* ── BRUSH (soft/hard round or square, dynamics) ────────── */
  tools.brush = {
    id: 'brush', name: 'Brush', icon: '✐', key: 'B',
    kind: 'paint',
    hint: 'Paint characters — [ and ] resize, Alt picks color',
    onDown(cell, ev) {
      const layer = activeLayerForPaint();
      if (!layer) return false;
      const st = makeStroke('brush');
      st.layer = layer;
      st.journal = G().makeJournal();
      st.journal.begin(layer);
      st.last = { x: cell.x, y: cell.y, t: performance.now(), v: 0 };
      st.startCell = { x: cell.x, y: cell.y };
      this._stamp(st, cell.x, cell.y, 1, 1);
      return st;
    },
    onMove(st, cell, ev) {
      if (!st || !st.active && !st.last) return;
      const now = performance.now();
      const dt = Math.max(1, now - st.last.t);
      const dx = cell.x - st.last.x, dy = cell.y - st.last.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const v = dist / dt; // cells per ms
      const dyn = velocityDynamics(v);
      if (dist >= 0.01 || st.toolOptsMoved) {
        G().stampSegment(st.layer, st.layer.width, st.layer.height,
          st.last.x, st.last.y, cell.x, cell.y,
          this._opts(dyn), st.journal);
        st.moved = true;
      }
      st.last = { x: cell.x, y: cell.y, t: now, v };
      AA.events.emit('stroke:preview', { x: cell.x, y: cell.y, size: this._opts(dyn).size });
    },
    onUp(st, cell) {
      if (!st) return null;
      const diff = st.journal.commit();
      AA.history.pushCellDiff('Paint', diff);
      AA.markDirty();
      return diff;
    },
    _opts(dyn) {
      const o = paintOpts();
      const baseSize = Math.max(0, (AA.state.toolOpts.size || 1) - 1);
      o.size = baseSize * (dyn ? dyn.sizeMul : 1);
      if (dyn && dyn.opMul < 1) o.opacity = o.opacity * dyn.opMul;
      return o;
    },
    _stamp(st, x, y, sm, om) {
      const o = this._opts({ sizeMul: sm, opMul: om });
      G().stampBrush(st.layer, st.layer.width, st.layer.height, x, y, o.size, o, st.journal);
    }
  };

  /* ── PENCIL (1px hard, optional auto dynamics on size→1) ── */
  tools.pencil = {
    id: 'pencil', name: 'Pencil', icon: '✎', key: 'P',
    kind: 'paint',
    hint: 'Hard single-character pencil',
    onDown(cell) {
      const layer = activeLayerForPaint();
      if (!layer) return false;
      const st = makeStroke('pencil');
      st.layer = layer;
      st.journal = G().makeJournal();
      st.journal.begin(layer);
      st.last = { x: cell.x, y: cell.y, t: performance.now() };
      G().setCell(layer, layer.width, cell.x, cell.y, AA.state.char, AA.state.colors.fg, undefined, st.journal);
      return st;
    },
    onMove(st, cell) {
      if (!st) return;
      G().drawLine(st.layer, st.layer.width, st.layer.height,
        st.last.x, st.last.y, cell.x, cell.y,
        { char: AA.state.char, fg: AA.state.colors.fg, size: 0 }, st.journal);
      st.last = { x: cell.x, y: cell.y };
      st.moved = true;
      AA.events.emit('stroke:preview', { x: cell.x, y: cell.y, size: 0 });
    },
    onUp(st) {
      if (!st) return null;
      const diff = st.journal.commit();
      AA.history.pushCellDiff('Pencil', diff);
      AA.markDirty();
      return diff;
    }
  };

  /* ── AIRBRUSH (spray with rate) ─────────────────────────── */
  tools.airbrush = {
    id: 'airbrush', name: 'Airbrush', icon: '∴', key: 'A',
    kind: 'paint',
    hint: 'Spray characters with density falloff',
    onDown(cell) {
      const layer = activeLayerForPaint();
      if (!layer) return false;
      const st = makeStroke('airbrush');
      st.layer = layer;
      st.journal = G().makeJournal();
      st.journal.begin(layer);
      st.last = { x: cell.x, y: cell.y, t: performance.now() };
      st.startCell = { x: cell.x, y: cell.y };
      this._spray(st, cell.x, cell.y, 1);
      st.timer = setInterval(() => {
        if (st.last) this._spray(st, st.last.x, st.last.y, 0.7);
      }, 60);
      return st;
    },
    onMove(st, cell) {
      if (!st) return;
      st.last = { x: cell.x, y: cell.y, t: performance.now() };
      st.moved = true;
      AA.events.emit('stroke:preview', { x: cell.x, y: cell.y, size: AA.state.toolOpts.size });
    },
    onUp(st) {
      if (!st) return null;
      if (st.timer) clearInterval(st.timer);
      const diff = st.journal.commit();
      AA.history.pushCellDiff('Airbrush', diff);
      AA.markDirty();
      return diff;
    },
    _spray(st, x, y, q) {
      const o = paintOpts();
      const r = Math.max(0, (AA.state.toolOpts.size || 1) - 1) + 1;
      const density = (AA.state.toolOpacityNorm || 1) * 0.35 * q;
      const n = Math.max(1, Math.round(r * r * density * 3));
      for (let k = 0; k < n; k++) {
        const a = Math.random() * Math.PI * 2;
        const rr = Math.sqrt(Math.random()) * r;
        const px = Math.round(x + Math.cos(a) * rr);
        const py = Math.round(y + Math.sin(a) * rr * (st.layer.height / st.layer.width || 1));
        G().setCell(st.layer, st.layer.width, px, py, o.char, o.fg, undefined, st.journal);
      }
    }
  };

  /* ── MARKER (angle-aware wide stroke, translucent) ──────── */
  tools.marker = {
    id: 'marker', name: 'Marker', icon: '▮', key: 'M2',
    kind: 'paint',
    hint: 'Wide chisel stroke that thins on fast moves',
    onDown(cell) {
      const layer = activeLayerForPaint();
      if (!layer) return false;
      const st = makeStroke('marker');
      st.layer = layer;
      st.journal = G().makeJournal();
      st.journal.begin(layer);
      st.last = { x: cell.x, y: cell.y, t: performance.now() };
      this._dab(st, cell.x, cell.y, 0);
      return st;
    },
    onMove(st, cell) {
      if (!st) return;
      const now = performance.now();
      const dt = Math.max(1, now - st.last.t);
      const dx = cell.x - st.last.x, dy = cell.y - st.last.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const v = dist / dt;
      const angle = Math.atan2(dy, dx);
      // stamp along segment with wide perpendicular footprint
      const o = paintOpts();
      const w = Math.max(1, ((AA.state.toolOpts.size || 2)) * velocityDynamics(v).sizeMul);
      const steps = Math.max(1, Math.ceil(dist / 0.3));
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        const px = Math.round(st.last.x + dx * t);
        const py = Math.round(st.last.y + dy * t);
        // ellipse footprint rotated: approximate with perp offset stamps
        const half = w;
        const nx = Math.cos(angle + Math.PI / 2);
        const ny = Math.sin(angle + Math.PI / 2);
        for (let k = -half; k <= half; k += 0.7) {
          const sx = Math.round(px + nx * k);
          const sy = Math.round(py + ny * k);
          G().setCell(st.layer, st.layer.width, sx, sy, o.char, o.fg, undefined, st.journal);
        }
      }
      st.last = { x: cell.x, y: cell.y, t: now };
      st.moved = true;
      AA.events.emit('stroke:preview', { x: cell.x, y: cell.y, size: AA.state.toolOpts.size });
    },
    onUp(st) {
      if (!st) return null;
      const diff = st.journal.commit();
      AA.history.pushCellDiff('Marker', diff);
      AA.markDirty();
      return diff;
    },
    _dab(st, x, y) {
      const o = paintOpts();
      const w = AA.state.toolOpts.size || 2;
      for (let k = -w; k <= w; k++) {
        G().setCell(st.layer, st.layer.width, Math.round(x + k), Math.round(y), o.char, o.fg, undefined, st.journal);
      }
    }
  };

  /* ── ERASER ─────────────────────────────────────────────── */
  tools.eraser = {
    id: 'eraser', name: 'Eraser', icon: '⌫', key: 'E',
    kind: 'paint',
    hint: 'Erase cells to blank',
    onDown(cell) {
      const layer = activeLayerForPaint();
      if (!layer) return false;
      const st = makeStroke('eraser');
      st.layer = layer;
      st.journal = G().makeJournal();
      st.journal.begin(layer);
      st.last = { x: cell.x, y: cell.y, t: performance.now() };
      this._erase(st, cell.x, cell.y);
      return st;
    },
    onMove(st, cell) {
      if (!st) return;
      const o = this._eraseOpts();
      G().stampSegment(st.layer, st.layer.width, st.layer.height,
        st.last.x, st.last.y, cell.x, cell.y, o, st.journal);
      st.last = { x: cell.x, y: cell.y, t: performance.now() };
      st.moved = true;
      AA.events.emit('stroke:preview', { x: cell.x, y: cell.y, size: o.size });
    },
    onUp(st) {
      if (!st) return null;
      const diff = st.journal.commit();
      AA.history.pushCellDiff('Erase', diff);
      AA.markDirty();
      return diff;
    },
    _eraseOpts() {
      const o = paintOpts();
      o.char = ' ';
      o.fg = null;
      o.bg = null;
      o.hardness = 100;
      return o;
    },
    _erase(st, x, y) {
      G().stampBrush(st.layer, st.layer.width, st.layer.height, x, y,
        Math.max(0, (AA.state.toolOpts.size || 1) - 1), this._eraseOpts(), st.journal);
    }
  };

  /* ── CHAR PATTERN BRUSH (cycles through ramp) ───────────── */
  tools.pattern = {
    id: 'pattern', name: 'Pattern brush', icon: '▒', key: 'T2',
    kind: 'paint',
    hint: 'Cycles through the active character ramp as you draw',
    onDown(cell) {
      const layer = activeLayerForPaint();
      if (!layer) return false;
      const st = makeStroke('pattern');
      st.layer = layer;
      st.journal = G().makeJournal();
      st.journal.begin(layer);
      st.last = { x: cell.x, y: cell.y, t: performance.now() };
      st.seq = 0;
      this._dab(st, cell.x, cell.y);
      return st;
    },
    onMove(st, cell) {
      if (!st) return;
      const dx = cell.x - st.last.x, dy = cell.y - st.last.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const steps = Math.max(1, Math.ceil(dist / 0.5));
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        this._dab(st, Math.round(st.last.x + dx * t), Math.round(st.last.y + dy * t));
      }
      st.last = { x: cell.x, y: cell.y };
      st.moved = true;
      AA.events.emit('stroke:preview', { x: cell.x, y: cell.y, size: 0 });
    },
    onUp(st) {
      if (!st) return null;
      const diff = st.journal.commit();
      AA.history.pushCellDiff('Pattern', diff);
      AA.markDirty();
      return diff;
    },
    _dab(st, x, y) {
      const set = AA.charsets.get(AA.state.charsetId);
      const ch = set.chars[st.seq % set.chars.length];
      st.seq++;
      G().setCell(st.layer, st.layer.width, x, y, ch, AA.state.colors.fg, undefined, st.journal);
    }
  };

  /* ── FLOOD FILL ─────────────────────────────────────────── */
  tools.fill = {
    id: 'fill', name: 'Fill', icon: '▾', key: 'F',
    kind: 'point',
    hint: 'Flood fill with tolerance',
    onDown(cell) {
      const layer = activeLayerForPaint();
      if (!layer) return false;
      const o = AA.state.toolOpts;
      const journal = G().makeJournal();
      journal.begin(layer);
      const count = G().floodFill(layer, layer.width, layer.height, cell.x, cell.y, {
        char: AA.state.char,
        fg: AA.state.colors.fg,
        bg: undefined
      }, {
        tolerance: o.tolerance,
        global: o.contiguous === false,
        mode: o.sampleMode === 'char' ? 'char' : o.sampleMode === 'both' ? 'both' : 'color'
      }, journal);
      const diff = journal.commit();
      if (diff) {
        AA.history.pushCellDiff('Fill', diff);
        AA.markDirty();
        if (count === 0) AA.ui.toast('Nothing to fill', 'warn');
      } else {
        AA.ui.toast('Nothing to fill', 'warn');
      }
      return null; // not a stroke
    }
  };

  /* ── GRADIENT FILL (drag rect) ──────────────────────────── */
  tools.gradient = {
    id: 'gradient', name: 'Gradient', icon: '◩', key: 'G',
    kind: 'drag',
    hint: 'Drag to fill selection/area with a gradient (uses primary → secondary)',
    onDown(cell) {
      return { type: 'gradient', x0: cell.x, y0: cell.y, x1: cell.x, y1: cell.y };
    },
    onMove(preview, cell) {
      preview.x1 = cell.x;
      preview.y1 = cell.y;
      return true;
    },
    onUp(preview, cell) {
      const doc = AA.state.doc;
      const layer = activeLayerForPaint();
      if (!layer || !doc) return null;
      preview.x1 = cell.x;
      preview.y1 = cell.y;

      let x0, y0, x1, y1;
      if (AA.state.selection && !AA.selection.isEmpty(AA.state.selection)) {
        const s = AA.state.selection;
        x0 = s.x; y0 = s.y; x1 = s.x + s.w - 1; y1 = s.y + s.h - 1;
      } else {
        x0 = Math.min(preview.x0, preview.x1);
        y0 = Math.min(preview.y0, preview.y1);
        x1 = Math.max(preview.x0, preview.x1);
        y1 = Math.max(preview.y0, preview.y1);
      }
      if (x1 < x0) [x0, x1] = [x1, x0];
      if (y1 < y0) [y0, y1] = [y1, y0];

      const st = AA.state;
      const grad = AA.gradients.make(
        [
          { pos: 0, color: st.colors.fg },
          { pos: 1, color: st.colors.bg }
        ],
        st.toolOpts.gradientType || 'linear',
        st.toolOpts.gradientAngle || 0
      );

      const journal = G().makeJournal();
      journal.begin(layer);
      const selMask = AA.state.selection && !AA.selection.isEmpty(AA.state.selection)
        ? AA.selection.ensureMask(AA.state.selection, doc.width, doc.height)
        : null;

      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          if (x < 0 || y < 0 || x >= doc.width || y >= doc.height) continue;
          const i = y * doc.width + x;
          if (selMask && !selMask[i]) continue;
          const t = AA.gradients.coordT(grad, x, y, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
          const c = AA.gradients.sampleAt(grad, t);
          const css = AA.color.toCss(c.r, c.g, c.b, 1);
          G().setCell(layer, doc.width, x, y, st.char, css, undefined, journal);
        }
      }
      const diff = journal.commit();
      if (diff) {
        AA.history.pushCellDiff('Gradient', diff);
        AA.markDirty();
      }
      return null;
    }
  };

  /* ── LINE ───────────────────────────────────────────────── */
  tools.line = {
    id: 'line', name: 'Line', icon: '╱', key: 'L',
    kind: 'shape',
    shapeType: 'line',
    hint: 'Drag to draw a line (Shift = horizontal/vertical)',
    onDown(cell) {
      return { type: 'line', x0: cell.x, y0: cell.y, x1: cell.x, y1: cell.y };
    },
    onMove(preview, cell, ev) {
      let x1 = cell.x, y1 = cell.y;
      if (ev && ev.shiftKey) {
        const dx = Math.abs(x1 - preview.x0), dy = Math.abs(y1 - preview.y0);
        if (dx > dy) y1 = preview.y0;
        else x1 = preview.x0;
      }
      preview.x1 = x1;
      preview.y1 = y1;
      return true;
    },
    onUp(preview) {
      return commitShapePreview(preview, 'line');
    }
  };

  /* ── RECTANGLE ──────────────────────────────────────────── */
  tools.rect = {
    id: 'rect', name: 'Rectangle', icon: '□', key: 'R',
    kind: 'shape',
    shapeType: 'rect',
    hint: 'Drag a rectangle (Shift = square, Alt = filled)',
    onDown(cell) {
      return { type: 'rect', x0: cell.x, y0: cell.y, x1: cell.x, y1: cell.y };
    },
    onMove(preview, cell, ev) {
      let x1 = cell.x, y1 = cell.y;
      if (ev && ev.shiftKey) {
        const dx = Math.abs(x1 - preview.x0), dy = Math.abs(y1 - preview.y0);
        const m = Math.max(dx, dy);
        x1 = preview.x0 + (x1 >= preview.x0 ? m : -m);
        y1 = preview.y0 + (y1 >= preview.y0 ? m : -m);
      }
      preview.x1 = x1;
      preview.y1 = y1;
      preview.fill = !!(ev && ev.altKey) || AA.state.toolOpts.fillShape;
      return true;
    },
    onUp(preview) {
      return commitShapePreview(preview, 'rect');
    }
  };

  /* ── ELLIPSE ────────────────────────────────────────────── */
  tools.ellipse = {
    id: 'ellipse', name: 'Ellipse', icon: '○', key: 'O',
    kind: 'shape',
    shapeType: 'ellipse',
    hint: 'Drag an ellipse (Shift = circle, Alt = filled)',
    onDown(cell) {
      return { type: 'ellipse', x0: cell.x, y0: cell.y, x1: cell.x, y1: cell.y };
    },
    onMove(preview, cell, ev) {
      let x1 = cell.x, y1 = cell.y;
      if (ev && ev.shiftKey) {
        const dx = Math.abs(x1 - preview.x0), dy = Math.abs(y1 - preview.y0);
        const m = Math.max(dx, dy);
        x1 = preview.x0 + (x1 >= preview.x0 ? m : -m);
        y1 = preview.y0 + (y1 >= preview.y0 ? m : -m);
      }
      preview.x1 = x1;
      preview.y1 = y1;
      preview.fill = !!(ev && ev.altKey) || AA.state.toolOpts.fillShape;
      return true;
    },
    onUp(preview) {
      return commitShapePreview(preview, 'ellipse');
    }
  };

  function commitShapePreview(preview, type) {
    const doc = AA.state.doc;
    const layer = activeLayerForPaint();
    if (!layer || !doc) return null;
    const journal = G().makeJournal();
    journal.begin(layer);
    const opts = {
      char: AA.state.char,
      fg: AA.state.colors.fg,
      fill: preview.fill || false
    };
    let n = 0;
    if (type === 'line') {
      n = G().drawLine(layer, doc.width, doc.height, preview.x0, preview.y0, preview.x1, preview.y1, opts, journal);
    } else if (type === 'rect') {
      n = G().drawRect(layer, doc.width, doc.height, preview.x0, preview.y0, preview.x1, preview.y1, opts, journal);
    } else {
      n = G().drawEllipse(layer, doc.width, doc.height, preview.x0, preview.y0, preview.x1, preview.y1, opts, journal);
    }
    const diff = journal.commit();
    if (diff) {
      const label = type.charAt(0).toUpperCase() + type.slice(1);
      AA.history.pushCellDiff(label, diff);
      AA.markDirty();
    } else if (n === 0) {
      AA.ui.toast('No cells changed', 'warn');
    }
    return null;
  }

  /* ── TEXT ───────────────────────────────────────────────── */
  let textBuffer = null; // {layer, journal, startX, startY, text, x, y}

  tools.text = {
    id: 'text', name: 'Text', icon: 'T', key: 'X',
    kind: 'text',
    hint: 'Click then type — Enter for newline, Esc to commit',
    onDown(cell) {
      commitText();
      const layer = activeLayerForPaint();
      if (!layer) return null;
      const journal = G().makeJournal();
      journal.begin(layer);
      textBuffer = {
        layer, journal,
        startX: cell.x, startY: cell.y,
        x: cell.x, y: cell.y,
        text: ''
      };
      AA.events.emit('text:begin', textBuffer);
      return { type: 'text-caret', x: cell.x, y: cell.y };
    },
    onKey(e) {
      if (!textBuffer) return false;
      const tb = textBuffer;
      if (e.key === 'Escape') {
        commitText();
        return true;
      }
      if (e.key === 'Enter') {
        tb.text += '\n';
        redrawText();
        return true;
      }
      if (e.key === 'Backspace') {
        if (tb.text.length) {
          tb.text = tb.text.slice(0, -1);
          redrawText();
        }
        return true;
      }
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        tb.text += e.key;
        redrawText();
        return true;
      }
      return false;
    },
    onUp() { return null; }
  };

  function redrawText() {
    if (!textBuffer) return;
    const tb = textBuffer;
    // clear previous render of textBuffer via journal abort-like restore is complex;
    // simplest: keep a snapshot of cells before text started
    if (!tb.snapshot) {
      // capture nothing — journal has before values of touched cells;
      // reset chars by replaying: restore all before, then redraw
      const indices = [];
      // restore by aborting journal then re-begin
      tb.journal.abort();
      tb.journal = G().makeJournal();
      tb.journal.begin(tb.layer);
    }
    const lines = tb.text.split('\n');
    tb.x = tb.startX;
    tb.y = tb.startY;
    for (const line of lines) {
      tb.x = tb.startX;
      for (const ch of Array.from(line)) {
        G().setCell(tb.layer, tb.layer.width, tb.x, tb.y, ch, AA.state.colors.fg, undefined, tb.journal);
        tb.x++;
      }
      tb.y++;
    }
    AA.renderer.markFull();
    AA.renderer.render();
  }

  function commitText() {
    if (!textBuffer) return;
    const tb = textBuffer;
    textBuffer = null;
    const diff = tb.journal.commit();
    if (diff && tb.text.length) {
      AA.history.pushCellDiff('Text', diff);
      AA.markDirty();
    }
    AA.events.emit('text:end');
  }

  AA.tools = {
    commitText,
    get textActive() { return !!textBuffer; }
  };

  /* ── EYEDROPPER ─────────────────────────────────────────── */
  tools.eyedropper = {
    id: 'eyedropper', name: 'Eyedropper', icon: '⌖', key: 'I',
    kind: 'point',
    hint: 'Pick color and character from canvas (Shift = secondary)',
    onDown(cell, ev) {
      const doc = AA.state.doc;
      if (!doc) return null;
      const layer = AA.doc.activeLayer(doc);
      if (!layer || layer.type !== 'ascii') return null;
      if (cell.x < 0 || cell.y < 0 || cell.x >= doc.width || cell.y >= doc.height) return null;
      const i = cell.y * doc.width + cell.x;
      const fg = layer.fg[i];
      const ch = layer.chars[i];
      const secondary = ev && ev.shiftKey;
      if (fg) AA.setColor(secondary ? 'bg' : 'fg', fg);
      if (ch && ch !== ' ') AA.setChar(ch);
      AA.pushRecentColor(fg || AA.state.colors.fg);
      AA.ui.toast(`Picked ${fg || 'transparent'} '${ch === ' ' ? '␣' : ch}'`, 'ok');
      return null;
    }
  };

  /* ── MAGIC WAND ─────────────────────────────────────────── */
  tools.wand = {
    id: 'wand', name: 'Magic wand', icon: '✧', key: 'W',
    kind: 'point',
    hint: 'Select contiguous similar cells (tolerance in options)',
    onDown(cell, ev) {
      const doc = AA.state.doc;
      if (!doc) return null;
      const layer = AA.doc.activeLayer(doc);
      if (!layer || layer.type !== 'ascii') return null;
      if (cell.x < 0 || cell.y < 0 || cell.x >= doc.width || cell.y >= doc.height) return null;
      const o = AA.state.toolOpts;
      const sel = AA.selection.wand(layer, doc.width, doc.height, cell.x, cell.y, {
        tolerance: o.tolerance,
        contiguous: o.contiguous,
        sampleMode: o.sampleMode
      });
      if (ev && ev.shiftKey && AA.state.selection && !AA.selection.isEmpty(AA.state.selection)) {
        // union
        const old = AA.selection.ensureMask(AA.state.selection, doc.width, doc.height);
        const m = AA.selection.ensureMask(sel, doc.width, doc.height);
        for (let i = 0; i < m.length; i++) if (old[i]) m[i] = 1;
        AA.state.selection = AA.selection.normalize(AA.state.selection, doc.width, doc.height);
      } else if (ev && ev.altKey && AA.state.selection) {
        // subtract
        const old = AA.selection.ensureMask(AA.state.selection, doc.width, doc.height);
        const m = AA.selection.ensureMask(sel, doc.width, doc.height);
        for (let i = 0; i < m.length; i++) if (m[i]) old[i] = 0;
        AA.state.selection = AA.selection.normalize(AA.state.selection, doc.width, doc.height);
      } else {
        AA.state.selection = sel;
      }
      AA.events.emit('selection:change');
      AA.renderer.render();
      const cnt = AA.state.selection ? AA.selection.indices(AA.state.selection, doc.width, doc.height).length : 0;
      if (!cnt) AA.ui.toast('No similar cells found', 'warn');
      return null;
    }
  };

  /* ── LASSO ──────────────────────────────────────────────── */
  tools.lasso = {
    id: 'lasso', name: 'Lasso', icon: '⌇', key: 'S',
    kind: 'free',
    hint: 'Draw a freehand loop to select — Shift adds, Alt subtracts',
    onDown(cell) {
      return { path: [{ x: cell.x + 0.5, y: cell.y + 0.5 }] };
    },
    onMove(preview, cell) {
      preview.path.push({ x: cell.x + 0.5, y: cell.y + 0.5 });
      AA.renderer.overlayState.lassoPath = preview.path;
      return true;
    },
    onUp(preview) {
      AA.renderer.overlayState.lassoPath = null;
      const doc = AA.state.doc;
      if (!doc || preview.path.length < 3) {
        AA.renderer.render();
        return null;
      }
      const sel = AA.selection.lasso(doc.width, doc.height, preview.path);
      if (!sel) { AA.renderer.render(); return null; }
      combineSelection(sel);
      AA.events.emit('selection:change');
      AA.renderer.render();
      return null;
    }
  };

  /* ── MARQUEE ────────────────────────────────────────────── */
  tools.marquee = {
    id: 'marquee', name: 'Marquee', icon: '⬚', key: 'M',
    kind: 'drag-select',
    hint: 'Rectangular selection — drag, Esc clears',
    onDown(cell) {
      return { sel0: { x: cell.x, y: cell.y } };
    },
    onMove(preview, cell) {
      const doc = AA.state.doc;
      if (!doc) return;
      const s = AA.selection.create(doc.width, doc.height);
      AA.selection.setRect(s, preview.sel0.x, preview.sel0.y, cell.x, cell.y, doc.width, doc.height);
      preview.pending = s;
      AA.state.selection = s;
      AA.events.emit('selection:change');
      AA.renderer.render();
      return true;
    },
    onUp(preview, cell) {
      const doc = AA.state.doc;
      if (!doc) return null;
      if (preview.pending) {
        AA.state.selection = preview.pending;
      } else {
        const s = AA.selection.create(doc.width, doc.height);
        AA.selection.setRect(s, preview.sel0.x, preview.sel0.y, cell.x, cell.y, doc.width, doc.height);
        AA.state.selection = s;
      }
      if (AA.selection.isEmpty(AA.state.selection)) AA.state.selection = null;
      AA.events.emit('selection:change');
      AA.renderer.render();
      return null;
    }
  };

  /* ── MOVE (floating selection / reference) ──────────────── */
  tools.move = {
    id: 'move', name: 'Move', icon: '✥', key: 'V',
    kind: 'move',
    hint: 'Move selected pixels (drag inside selection) or the reference image',
    onDown(cell, ev) {
      const doc = AA.state.doc;
      if (!doc) return null;
      const sel = AA.state.selection;

      // reference drag with modifier or when reference tool-ish
      if (AA.state.reference && AA.state.reference.visible && (ev && ev.altKey)) {
        return { mode: 'ref', last: cell };
      }

      if (sel && !AA.selection.isEmpty(sel)) {
        const layer = AA.doc.activeLayer(doc);
        if (layer && layer.type === 'ascii' && !layer.locked) {
          // lift float if clicking inside selection bounds
          if (AA.selection.contains(sel, cell.x, cell.y, doc.width) || sel.float) {
            const journal = G().makeJournal();
            journal.begin(layer);
            if (!sel.float) AA.selection.liftFloat(sel, layer, doc.width, doc.height);
            if (sel.float) {
              return { mode: 'float', journal, last: cell, dx: 0, dy: 0 };
            }
          }
        }
      }
      AA.ui.toast('Make a selection first (Marquee/Lasso/Wand)', 'warn');
      return null;
    },
    onMove(preview, cell) {
      if (preview.mode === 'float' && preview.last) {
        const sel = AA.state.selection;
        if (!sel || !sel.float) return;
        const dx = cell.x - preview.last.x;
        const dy = cell.y - preview.last.y;
        if (dx || dy) {
          sel.float.x += dx;
          sel.float.y += dy;
          preview.moved = true;
          AA.renderer.render();
        }
        preview.last = cell;
      } else if (preview.mode === 'ref') {
        const ref = AA.state.reference;
        if (ref && preview.last) {
          ref.x += cell.x - preview.last.x;
          ref.y += cell.y - preview.last.y;
          preview.last = cell;
          AA.renderer.render();
          AA.events.emit('ref:change');
        }
      }
      return true;
    },
    onUp(preview) {
      if (preview.mode === 'float') {
        // keep float active (user may continue moving); no commit yet
        preview.journal.commit(); // no cell changes during move — lift was the change
        // The lift itself needs history: push a special entry
        return null;
      }
      if (preview.mode === 'ref') {
        AA.events.emit('ref:change');
      }
      return null;
    }
  };

  /* ── REFERENCE (drag reference image) ───────────────────── */
  tools.reference = {
    id: 'reference', name: 'Reference', icon: '⧉', key: 'J',
    kind: 'reference',
    hint: 'Drag the reference image around; wheel/pinch scales it in panel',
    onDown(cell) {
      if (!AA.state.reference) {
        AA.ui.toast('Load a reference image in the Reference panel', 'warn');
        return null;
      }
      return { mode: 'ref', last: cell };
    },
    onMove(preview, cell) {
      const ref = AA.state.reference;
      if (ref && preview.last) {
        ref.x += cell.x - preview.last.x;
        ref.y += cell.y - preview.last.y;
        preview.last = cell;
        AA.renderer.render();
      }
      return true;
    },
    onUp() {
      AA.events.emit('ref:change');
      return null;
    }
  };

  /* ── HAND (pan — handled by viewport, but keep tool) ────── */
  tools.hand = {
    id: 'hand', name: 'Hand', icon: '✋', key: 'H',
    kind: 'pan',
    hint: 'Pan the view (Space also works with any tool)',
    onDown() { return { panning: true }; },
    onMove() { return true; },
    onUp() { return null; }
  };

  /* ── selection helper shared by wand/lasso/marquee ──────── */
  function combineSelection(sel) {
    const doc = AA.state.doc;
    const cur = AA.state.selection;
    const ev = AA._lastModEvent || {};
    if (ev.shiftKey && cur && !AA.selection.isEmpty(cur)) {
      const m = AA.selection.ensureMask(cur, doc.width, doc.height);
      const m2 = AA.selection.ensureMask(sel, doc.width, doc.height);
      for (let i = 0; i < m.length; i++) if (m2[i]) m[i] = 1;
      AA.state.selection = AA.selection.normalize(cur, doc.width, doc.height);
    } else if (ev.altKey && cur && !AA.selection.isEmpty(cur)) {
      const m = AA.selection.ensureMask(cur, doc.width, doc.h || doc.height);
      const m2 = AA.selection.ensureMask(sel, doc.width, doc.height);
      for (let i = 0; i < m.length; i++) if (m2[i]) m[i] = 0;
      AA.state.selection = AA.selection.normalize(cur, doc.width, doc.height);
    } else {
      AA.state.selection = sel;
    }
  }

  AA.tools.registry = tools;
  AA.tools.list = Object.values(tools);
  AA.tools.get = (id) => tools[id] || tools.brush;
  AA.tools.combineSelection = combineSelection;
  AA.tools.activeLayerForPaint = activeLayerForPaint;
  AA.tools.velocityDynamics = velocityDynamics;
  AA.tools.commitShapePreview = commitShapePreview;
})(window.AA);
