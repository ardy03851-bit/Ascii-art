/* ASCII Art Studio — grid operations on layers
   Layer cell storage: { chars: Array<string>(w*h), fg: Array<#rrggbb|null>, bg: Array<#rrggbb|null> }
   fg/bg null = transparent (show layer below / doc bg).
   All ops record touched indices into an optional journal for undo.
*/
'use strict';
window.AA = window.AA || {};

(function (AA) {
  /**
   * Journal collects before/after states for a set of indices.
   * journal.begin() / journal.set(layer, idx) records first-touch "before"
   * journal.commit() returns {indices, before:{chars,fg,bg}, after:{...}} or null
   */
  function makeJournal() {
    let active = false;
    let layerRef = null;
    const idxSet = new Set();
    let before = null;

    return {
      begin(layer) {
        active = true;
        layerRef = layer;
        idxSet.clear();
        before = null;
      },
      /** note that index i on the active layer is about to change */
      touch(i) {
        if (!active) return;
        if (idxSet.has(i)) return;
        idxSet.add(i);
        if (!before) before = { chars: [], fg: [], bg: [] };
        before.chars.push(layerRef.chars[i]);
        before.fg.push(layerRef.fg[i]);
        before.bg.push(layerRef.bg[i]);
      },
      get is_active() { return active; },
      get size() { return idxSet.size; },
      /** capture "after" values and package diff */
      commit() {
        if (!active || !before || idxSet.size === 0) {
          active = false;
          layerRef = null;
          before = null;
          idxSet.clear();
          return null;
        }
        const indices = Array.from(idxSet).sort((a, b) => a - b);
        const after = { chars: [], fg: [], bg: [] };
        for (const i of indices) {
          after.chars.push(layerRef.chars[i]);
          after.fg.push(layerRef.fg[i]);
          after.bg.push(layerRef.bg[i]);
        }
        const diff = { layerId: layerRef.id, indices, before, after };
        active = false;
        layerRef = null;
        before = null;
        idxSet.clear();
        return diff;
      },
      abort() {
        // restore before values
        if (active && before && layerRef) {
          const indices = Array.from(idxSet);
          for (let k = 0; k < indices.length; k++) {
            const i = indices[k];
            layerRef.chars[i] = before.chars[k];
            layerRef.fg[i] = before.fg[k];
            layerRef.bg[i] = before.bg[k];
          }
        }
        active = false;
        layerRef = null;
        before = null;
        idxSet.clear();
      }
    };
  }

  function idx(w, x, y) { return y * w + x; }

  function inBounds(w, h, x, y) {
    return x >= 0 && y >= 0 && x < w && y < h;
  }

  /** Set a cell (records journal touch). char may be null → keep existing char */
  function setCell(layer, w, x, y, char, fg, bg, journal) {
    if (!inBounds(w, layer.height, x, y)) return false;
    const i = y * w + x;
    if (journal) journal.touch(i);
    if (char != null) layer.chars[i] = char;
    if (fg !== undefined) layer.fg[i] = fg;
    if (bg !== undefined) layer.bg[i] = bg;
    return true;
  }

  /** Flood fill on char/color similarity. mode: 'char' | 'color' | 'both' */
  function floodFill(layer, w, h, sx, sy, repl, opts, journal) {
    if (!inBounds(w, h, sx, sy)) return 0;
    opts = opts || {};
    const tolerance = opts.tolerance != null ? opts.tolerance : 0; // 0 exact for char
    const matchMode = opts.mode || 'both'; // what counts as "same"
    const startI = sy * w + sx;
    const sc = layer.chars[startI];
    const sfg = layer.fg[startI];
    const sbg = layer.bg[startI];
    const useChar = matchMode === 'char' || matchMode === 'both' || matchMode === 'global';
    const useColor = matchMode === 'color' || matchMode === 'both';

    const target = {
      r: sfg ? AA.color.hexToRgb(sfg).r : -1,
      g: sfg ? AA.color.hexToRgb(sfg).g : -1,
      b: sfg ? AA.color.hexToRgb(sfg).b : -1
    };
    const tolSq = tolerance * tolerance;

    function matches(i) {
      const sameChar = layer.chars[i] === sc;
      let sameColor = true;
      if (useColor) {
        const f = layer.fg[i];
        if (target.r < 0) {
          sameColor = f == null;
        } else if (!f) {
          sameColor = false;
        } else {
          const rgb = AA.color.hexToRgb(f);
          sameColor = AA.utils.colorDistSq(rgb.r, rgb.g, rgb.b, target.r, target.g, target.b) <= tolSq;
        }
      }
      if (matchMode === 'char') return sameChar;
      if (matchMode === 'color') return sameColor;
      if (matchMode === 'global') return sameChar;
      return sameChar && sameColor;
    }

    const globalMode = opts.global === true || matchMode === 'global';
    const visited = new Uint8Array(w * h);
    const stack = [startI];
    visited[startI] = 1;
    let count = 0;
    const sameReplacement =
      (repl.char == null || repl.char === sc) &&
      (repl.fg === undefined || repl.fg === sfg) &&
      (repl.bg === undefined || repl.bg === sbg);

    while (stack.length) {
      const i = stack.pop();
      if (!matches(i)) continue;
      // apply
      if (repl.char != null) layer.chars[i] = repl.char;
      if (repl.fg !== undefined) layer.fg[i] = repl.fg;
      if (repl.bg !== undefined) layer.bg[i] = repl.bg;
      if (journal) journal.touch(i);
      count++;
      const x = i % w, y = (i / w) | 0;
      const neighbors = [];
      if (x > 0) neighbors.push(i - 1);
      if (x < w - 1) neighbors.push(i + 1);
      if (y > 0) neighbors.push(i - w);
      if (y < h - 1) neighbors.push(i + w);
      for (const n of neighbors) {
        if (!visited[n]) {
          visited[n] = 1;
          stack.push(n);
        }
      }
    }

    // global mode: replace everywhere matching regardless of contiguity
    if (globalMode) {
      for (let i = 0; i < w * h; i++) {
        if (visited[i]) continue;
        if (matches(i)) {
          if (repl.char != null) layer.chars[i] = repl.char;
          if (repl.fg !== undefined) layer.fg[i] = repl.fg;
          if (repl.bg !== undefined) layer.bg[i] = repl.bg;
          if (journal) journal.touch(i);
          count++;
        }
      }
    }

    if (sameReplacement) return 0;
    return count;
  }

  /** Draw a thick point (brush footprint) centered at (x,y) with radius r cells */
  function stampBrush(layer, w, h, cx, cy, radius, opts, journal) {
    opts = opts || {};
    const shape = opts.shape || 'round';
    const hardness = opts.hardness != null ? opts.hardness : 100;
    const opacity = opts.opacity != null ? opts.opacity : 1;
    const char = opts.char;
    const fg = opts.fg;
    const bg = opts.bg;
    const r = Math.max(0, radius);
    const rInt = Math.ceil(r);
    const soft = (100 - hardness) / 100; // 0 hard .. 1 fully soft
    let count = 0;

    for (let dy = -rInt; dy <= rInt; dy++) {
      for (let dx = -rInt; dx <= rInt; dx++) {
        const x = cx + dx, y = cy + dy;
        if (!inBounds(w, h, x, y)) continue;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (r > 0) {
          if (dist > r + 0.5) continue;
          if (soft > 0 && dist > r * (1 - soft)) {
            // feather: probabilistic edge based on falloff
            const t = (dist - r * (1 - soft)) / (r * soft + 0.001);
            const prob = 1 - AA.utils.clamp(t, 0, 1);
            if (Math.random() > prob * (opacity / 100) + 0.15) continue;
          } else if (opacity < 100 && soft === 0) {
            if (Math.random() > opacity / 100) continue;
          }
        } else if (opacity < 100) {
          if (Math.random() > opacity / 100) continue;
        }
        if (shape === 'square' && r > 0 && Math.max(Math.abs(dx), Math.abs(dy)) > r + 0.5) continue;

        if (setCell(layer, w, x, y, char, fg, bg, journal)) count++;
      }
    }
    return count;
  }

  /** Interpolate stamp along a segment with spacing (smooth strokes) */
  function stampSegment(layer, w, h, x0, y0, x1, y1, opts, journal) {
    const spacing = opts.spacing != null ? opts.spacing : 0.35;
    const dx = x1 - x0, dy = y1 - y0;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const steps = Math.max(1, Math.ceil(dist / Math.max(0.1, spacing)));
    let count = 0;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const x = Math.round(x0 + dx * t);
      const y = Math.round(y0 + dy * t);
      count += stampBrush(layer, w, h, x, y, opts.size || 0, opts, journal);
    }
    return count;
  }

  /** Draw line with brush (size 0 = single cell) */
  function drawLine(layer, w, h, x0, y0, x1, y1, opts, journal) {
    if ((opts.size || 0) <= 0) {
      const pts = AA.utils.linePoints(x0, y0, x1, y1);
      let n = 0;
      for (const p of pts) {
        if (setCell(layer, w, p.x, p.y, opts.char, opts.fg, opts.bg, journal)) n++;
      }
      return n;
    }
    return stampSegment(layer, w, h, x0, y0, x1, y1, opts, journal);
  }

  /** Rectangle outline or fill */
  function drawRect(layer, w, h, x0, y0, x1, y1, opts, journal) {
    const rx0 = Math.min(x0, x1), rx1 = Math.max(x0, x1);
    const ry0 = Math.min(y0, y1), ry1 = Math.max(y0, y1);
    let n = 0;
    if (opts.fill) {
      for (let y = ry0; y <= ry1; y++) {
        for (let x = rx0; x <= rx1; x++) {
          if (setCell(layer, w, x, y, opts.char, opts.fg, opts.bg, journal)) n++;
        }
      }
    } else {
      for (let x = rx0; x <= rx1; x++) {
        if (setCell(layer, w, x, ry0, opts.char, opts.fg, opts.bg, journal)) n++;
        if (setCell(layer, w, x, ry1, opts.char, opts.fg, opts.bg, journal)) n++;
      }
      for (let y = ry0 + 1; y < ry1; y++) {
        if (setCell(layer, w, rx0, y, opts.char, opts.fg, opts.bg, journal)) n++;
        if (setCell(layer, w, rx1, y, opts.char, opts.fg, opts.bg, journal)) n++;
      }
    }
    return n;
  }

  /** Ellipse outline or fill (midpoint-ish via parametric sampling) */
  function drawEllipse(layer, w, h, x0, y0, x1, y1, opts, journal) {
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const rx = Math.abs(x1 - x0) / 2, ry = Math.abs(y1 - y0) / 2;
    let n = 0;
    if (opts.fill) {
      const rIntY = Math.ceil(ry);
      for (let dy = -rIntY; dy <= rIntY; dy++) {
        const t = ry ? dy / ry : 0;
        if (Math.abs(t) > 1) continue;
        const halfW = rx * Math.sqrt(Math.max(0, 1 - t * t));
        const hx = Math.round(halfW);
        for (let dx = -hx; dx <= hx; dx++) {
          if (setCell(layer, w, Math.round(cx + dx), Math.round(cy + dy), opts.char, opts.fg, opts.bg, journal)) n++;
        }
      }
    } else {
      const steps = Math.max(16, Math.ceil((rx + ry) * 2.4));
      let px = -1, py = -1;
      for (let s = 0; s <= steps; s++) {
        const a = (s / steps) * Math.PI * 2;
        const x = Math.round(cx + Math.cos(a) * rx);
        const y = Math.round(cy + Math.sin(a) * ry);
        if (x !== px || y !== py) {
          if (setCell(layer, w, x, y, opts.char, opts.fg, opts.bg, journal)) n++;
          px = x; py = y;
        }
      }
    }
    return n;
  }

  /** Draw text starting at (x,y); text may contain \n. Returns end point */
  function drawText(layer, w, h, x, y, text, opts, journal) {
    const lines = String(text).split('\n');
    let cx = x;
    let cy = y;
    for (const line of lines) {
      cx = x;
      for (const ch of Array.from(line)) {
        if (ch !== ' ' || opts.paintSpaces) {
          setCell(layer, w, cx, cy, ch, opts.fg, opts.bg, journal);
        }
        cx++;
      }
      cy++;
    }
    return { x: cx, y: cy };
  }

  /** Replace colors across layer (or selection indices) */
  function mapColors(layer, indices, fn) {
    const list = indices || null;
    const n = list ? list.length : layer.chars.length;
    for (let k = 0; k < n; k++) {
      const i = list ? list[k] : k;
      const fg = layer.fg[i];
      if (fg) {
        const p = AA.color.parseColor(fg);
        const out = fn(p, i);
        if (out === null) layer.fg[i] = null;
        else if (typeof out === 'string') layer.fg[i] = out;
        else layer.fg[i] = AA.color.toCss(out.r, out.g, out.b, out.a);
      }
      const bg = layer.bg[i];
      if (bg) {
        const p = AA.color.parseColor(bg);
        const out = fn(p, i);
        if (out === null) layer.bg[i] = null;
        else if (typeof out === 'string') layer.bg[i] = out;
        else layer.bg[i] = AA.color.toCss(out.r, out.g, out.b, out.a);
      }
    }
  }

  /** Replace characters via mapping fn (or from→to) */
  function mapChars(layer, indices, fn) {
    const list = indices || null;
    const n = list ? list.length : layer.chars.length;
    for (let k = 0; k < n; k++) {
      const i = list ? list[k] : k;
      const out = fn(layer.chars[i], i);
      if (out != null) layer.chars[i] = out;
    }
  }

  /** Copy a rect region from src layer → {w,h,chars,fg,bg} */
  function extractRect(layer, w, h, x0, y0, x1, y1) {
    const rx0 = Math.max(0, Math.min(x0, x1));
    const ry0 = Math.max(0, Math.min(y0, y1));
    const rx1 = Math.min(w - 1, Math.max(x0, x1));
    const ry1 = Math.min(h - 1, Math.max(y0, y1));
    const rw = rx1 - rx0 + 1, rh = ry1 - ry0 + 1;
    if (rw <= 0 || rh <= 0) return null;
    const out = { w: rw, h: rh, chars: [], fg: [], bg: [] };
    for (let y = ry0; y <= ry1; y++) {
      for (let x = rx0; x <= rx1; x++) {
        const i = y * w + x;
        out.chars.push(layer.chars[i]);
        out.fg.push(layer.fg[i]);
        out.bg.push(layer.bg[i]);
      }
    }
    return out;
  }

  /** Paste region into layer at (x,y). Returns count of cells written. */
  function pasteRect(layer, w, h, region, x, y, journal, clearFirst) {
    if (!region) return 0;
    let n = 0;
    for (let ry = 0; ry < region.h; ry++) {
      for (let rx = 0; rx < region.w; rx++) {
        const tx = x + rx, ty = y + ry;
        if (!inBounds(w, h, tx, ty)) continue;
        const si = ry * region.w + rx;
        if (clearFirst && journal) {
          // clearing handled by caller
        }
        setCell(layer, w, tx, ty, region.chars[si], region.fg[si], region.bg[si], journal);
        n++;
      }
    }
    return n;
  }

  /** Fill entire layer/selection with char+color */
  function fillAll(layer, w, h, repl, journal, indices) {
    let n = 0;
    if (indices) {
      for (const i of indices) {
        if (journal) journal.touch(i);
        if (repl.char != null) layer.chars[i] = repl.char;
        if (repl.fg !== undefined) layer.fg[i] = repl.fg;
        if (repl.bg !== undefined) layer.bg[i] = repl.bg;
        n++;
      }
    } else {
      for (let i = 0; i < w * h; i++) {
        if (journal) journal.touch(i);
        if (repl.char != null) layer.chars[i] = repl.char;
        if (repl.fg !== undefined) layer.fg[i] = repl.fg;
        if (repl.bg !== undefined) layer.bg[i] = repl.bg;
        n++;
      }
    }
    return n;
  }

  /** Count non-empty cells (char not space OR fg set) */
  function countPainted(layer) {
    let n = 0;
    for (let i = 0; i < layer.chars.length; i++) {
      if (layer.chars[i] !== ' ' || layer.fg[i]) n++;
    }
    return n;
  }

  AA.gridops = {
    makeJournal,
    idx,
    inBounds,
    setCell,
    floodFill,
    stampBrush,
    stampSegment,
    drawLine,
    drawRect,
    drawEllipse,
    drawText,
    mapColors,
    mapChars,
    extractRect,
    pasteRect,
    fillAll,
    countPainted
  };
})(window.AA);
