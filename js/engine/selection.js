/* ASCII Art Studio — selection model (rect, lasso, magic wand) */
'use strict';
window.AA = window.AA || {};

(function (AA) {
  const G = () => AA.gridops;

  /**
   * Selection: {
   *   kind: 'rect'|'lasso'|'wand'|'custom',
   *   mask: Uint8Array(w*h) | null,  // null for simple rect (use x,y,w,h)
   *   x,y,w,h : rect bounds (always maintained for rect; derived for others),
   *   path: [{x,y}] for lasso display,
   *   float: null | {chars,fg,bg,x,y,w,h}  // floating (moved) pixels
   * }
   */

  function create(w, h) {
    return {
      kind: 'rect',
      x: 0, y: 0, w: 0, h: 0,
      mask: null,
      path: null,
      float: null
    };
  }

  function isEmpty(sel) {
    if (!sel) return true;
    if (sel.float) return false;
    if (sel.mask) {
      for (let i = 0; i < sel.mask.length; i++) if (sel.mask[i]) return false;
      return true;
    }
    return sel.w <= 0 || sel.h <= 0;
  }

  function clear() {
    return null;
  }

  function setRect(sel, x0, y0, x1, y1, docW, docH) {
    const x = Math.max(0, Math.min(x0, x1));
    const y = Math.max(0, Math.min(y0, y1));
    const x2 = Math.min(docW - 1, Math.max(x0, x1));
    const y2 = Math.min(docH - 1, Math.max(y0, y1));
    sel.kind = 'rect';
    sel.mask = null;
    sel.path = null;
    sel.x = x;
    sel.y = y;
    sel.w = x2 - x + 1;
    sel.h = y2 - y + 1;
    return sel;
  }

  function maskFromRect(x, y, w, h, docW, docH) {
    const mask = new Uint8Array(docW * docH);
    for (let yy = y; yy < y + h; yy++) {
      if (yy < 0 || yy >= docH) continue;
      for (let xx = x; xx < x + w; xx++) {
        if (xx < 0 || xx >= docW) continue;
        mask[yy * docW + xx] = 1;
      }
    }
    return mask;
  }

  /** Ensure selection has a full mask; convert rect → mask if needed */
  function ensureMask(sel, docW, docH) {
    if (sel.mask && sel.mask.length === docW * docH) return sel.mask;
    if (sel.kind === 'rect' && sel.w > 0 && sel.h > 0) {
      sel.mask = maskFromRect(sel.x, sel.y, sel.w, sel.h, docW, docH);
      return sel.mask;
    }
    if (!sel.mask) {
      sel.mask = new Uint8Array(docW * docH);
    }
    return sel.mask;
  }

  function boundsFromMask(mask, docW, docH) {
    let minX = docW, minY = docH, maxX = -1, maxY = -1, count = 0;
    for (let y = 0; y < docH; y++) {
      const row = y * docW;
      for (let x = 0; x < docW; x++) {
        if (mask[row + x]) {
          count++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0) return { x: 0, y: 0, w: 0, h: 0, count: 0 };
    return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1, count };
  }

  function normalize(sel, docW, docH) {
    if (!sel) return sel;
    if (sel.mask) {
      const b = boundsFromMask(sel.mask, docW, docH);
      sel.x = b.x; sel.y = b.y; sel.w = b.w; sel.h = b.h;
      if (b.count === 0) sel.mask = null;
    }
    return sel;
  }

  function contains(sel, x, y, docW) {
    if (!sel) return false;
    if (sel.float) {
      const f = sel.float;
      if (x >= f.x && y >= f.y && x < f.x + f.w && y < f.y + f.h) {
        const li = (y - f.y) * f.w + (x - f.x);
        return f.chars[li] !== undefined;
      }
    }
    if (sel.mask) return !!sel.mask[y * docW + x];
    return x >= sel.x && y >= sel.y && x < sel.x + sel.w && y < sel.y + sel.h;
  }

  /** Invert selection across whole doc */
  function invert(sel, docW, docH) {
    const mask = ensureMask(sel || create(docW, docH), docW, docH);
    for (let i = 0; i < mask.length; i++) mask[i] = mask[i] ? 0 : 1;
    const out = sel || create(docW, docH);
    out.mask = mask;
    out.kind = 'custom';
    return normalize(out, docW, docH);
  }

  /** Grow/shrink selection by n cells (chebyshev-ish) */
  function grow(sel, docW, docH, n) {
    if (!sel) return sel;
    const mask = ensureMask(sel, docW, docH);
    if (n === 0) return sel;
    const src = mask.slice();
    const r = Math.abs(n);
    const add = n > 0;
    for (let y = 0; y < docH; y++) {
      for (let x = 0; x < docW; x++) {
        const i = y * docW + x;
        if (add) {
          if (src[i]) continue;
          let near = false;
          for (let dy = -r; dy <= r && !near; dy++) {
            for (let dx = -r; dx <= r; dx++) {
              const nx = x + dx, ny = y + dy;
              if (nx < 0 || ny < 0 || nx >= docW || ny >= docH) continue;
              if (src[ny * docW + nx]) { near = true; break; }
            }
          }
          if (near) mask[i] = 1;
        } else {
          if (!src[i]) continue;
          let edge = false;
          for (let dy = -r; dy <= r && !edge; dy++) {
            for (let dx = -r; dx <= r; dx++) {
              const nx = x + dx, ny = y + dy;
              if (nx < 0 || ny < 0 || nx >= docW || ny >= docH) { edge = true; break; }
              if (!src[ny * docW + nx]) { edge = true; break; }
            }
          }
          if (edge) mask[i] = 0;
        }
      }
    }
    sel.mask = mask;
    sel.kind = 'custom';
    return normalize(sel, docW, docH);
  }

  /** Magic wand: flood by color/char similarity from (sx,sy) */
  function wand(layer, docW, docH, sx, sy, opts) {
    opts = opts || {};
    const tolerance = opts.tolerance != null ? opts.tolerance : 32;
    const mode = opts.sampleMode || 'color';
    const contiguous = opts.contiguous !== false;
    const mask = new Uint8Array(docW * docH);
    const i0 = sy * docW + sx;
    const sc = layer.chars[i0];
    const sfg = layer.fg[i0];
    const sbg = layer.bg[i0];
    const tolSq = tolerance * tolerance;
    const tRgb = sfg ? AA.color.hexToRgb(sfg) : null;

    function match(i) {
      const sameChar = layer.chars[i] === sc;
      let sameFg = false;
      if (mode === 'char') return sameChar;
      if (!sfg) {
        sameFg = !layer.fg[i];
      } else if (layer.fg[i]) {
        const rgb = AA.color.hexToRgb(layer.fg[i]);
        sameFg = AA.utils.colorDistSq(rgb.r, rgb.g, rgb.b, tRgb.r, tRgb.g, tRgb.b) <= tolSq;
      }
      let sameBg = false;
      if (!sbg) sameBg = !layer.bg[i];
      else if (layer.bg[i]) {
        const b1 = AA.color.hexToRgb(sbg), b2 = AA.color.hexToRgb(layer.bg[i]);
        sameBg = AA.utils.colorDistSq(b1.r, b1.g, b1.b, b2.r, b2.g, b2.b) <= tolSq;
      }
      if (mode === 'color') return sameFg;
      return sameChar && sameFg && sameBg;
    }

    if (contiguous) {
      const visited = new Uint8Array(docW * docH);
      const stack = [i0];
      visited[i0] = 1;
      while (stack.length) {
        const i = stack.pop();
        if (!match(i)) continue;
        mask[i] = 1;
        const x = i % docW, y = (i / docW) | 0;
        if (x > 0 && !visited[i - 1]) { visited[i - 1] = 1; stack.push(i - 1); }
        if (x < docW - 1 && !visited[i + 1]) { visited[i + 1] = 1; stack.push(i + 1); }
        if (y > 0 && !visited[i - docW]) { visited[i - docW] = 1; stack.push(i - docW); }
        if (y < docH - 1 && !visited[i + docW]) { visited[i + docW] = 1; stack.push(i + docW); }
      }
    } else {
      for (let i = 0; i < mask.length; i++) {
        if (match(i)) mask[i] = 1;
      }
    }

    const sel = create(docW, docH);
    sel.kind = 'wand';
    sel.mask = mask;
    return normalize(sel, docW, docH);
  }

  /** Lasso: polygon path (cell coords) → mask via point-in-poly on cell centers */
  function lasso(docW, docH, path) {
    const sel = create(docW, docH);
    if (!path || path.length < 3) return null;
    sel.kind = 'lasso';
    sel.path = path.slice();
    const mask = new Uint8Array(docW * docH);
    // bounding box for speed
    let minX = docW, minY = docH, maxX = 0, maxY = 0;
    for (const p of path) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    minX = Math.max(0, Math.floor(minX));
    minY = Math.max(0, Math.floor(minY));
    maxX = Math.min(docW - 1, Math.ceil(maxX));
    maxY = Math.min(docH - 1, Math.ceil(maxY));
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        if (AA.utils.pointInPoly(x + 0.5, y + 0.5, path)) {
          mask[y * docW + x] = 1;
        }
      }
    }
    sel.mask = mask;
    return normalize(sel, docW, docH);
  }

  /** List of selected indices */
  function indices(sel, docW, docH) {
    if (!sel) return null;
    if (sel.mask) {
      const out = [];
      for (let i = 0; i < sel.mask.length; i++) if (sel.mask[i]) out.push(i);
      return out;
    }
    if (sel.w <= 0 || sel.h <= 0) return [];
    const out = [];
    for (let y = sel.y; y < sel.y + sel.h; y++) {
      for (let x = sel.x; x < sel.x + sel.w; x++) out.push(y * docW + x);
    }
    return out;
  }

  /**
   * Lift selected cells from layer into sel.float (like Photoshop float).
   * Cleared cells become ' '/null.
   */
  function liftFloat(sel, layer, docW, docH) {
    if (!sel || sel.float) return false;
    const idxs = indices(sel, docW, docH);
    if (!idxs.length) return false;
    const b = boundsFromMask(sel.mask || maskFromRect(sel.x, sel.y, sel.w, sel.h, docW, docH), docW, docH);
    if (b.count === 0) return false;
    const f = {
      x: b.x, y: b.y, w: b.w, h: b.h,
      chars: new Array(b.w * b.h).fill(' '),
      fg: new Array(b.w * b.h).fill(null),
      bg: new Array(b.w * b.h).fill(null)
    };
    for (let y = 0; y < b.h; y++) {
      for (let x = 0; x < b.w; x++) {
        const si = (b.y + y) * docW + (b.x + x);
        if (sel.mask && !sel.mask[si]) continue;
        if (!sel.mask && !contains(sel, b.x + x, b.y + y, docW)) continue;
        const di = y * b.w + x;
        f.chars[di] = layer.chars[si];
        f.fg[di] = layer.fg[si];
        f.bg[di] = layer.bg[si];
        layer.chars[si] = ' ';
        layer.fg[si] = null;
        layer.bg[si] = null;
      }
    }
    sel.float = f;
    sel.kind = 'float';
    return true;
  }

  /** Stamp float back at its (possibly moved) position */
  function stampFloat(sel, layer, docW, docH) {
    if (!sel || !sel.float) return false;
    const f = sel.float;
    for (let y = 0; y < f.h; y++) {
      for (let x = 0; x < f.w; x++) {
        const di = y * f.w + x;
        if (f.chars[di] === ' ' && !f.fg[di] && !f.bg[di]) continue;
        const tx = f.x + x, ty = f.y + y;
        if (tx < 0 || ty < 0 || tx >= docW || ty >= docH) continue;
        const ti = ty * docW + tx;
        layer.chars[ti] = f.chars[di];
        layer.fg[ti] = f.fg[di];
        layer.bg[ti] = f.bg[di];
      }
    }
    sel.float = null;
    return true;
  }

  /** Cut: extract selection region, then clear it. Returns region. */
  function cutRegion(sel, layer, docW, docH) {
    const idxs = indices(sel, docW, docH);
    if (!idxs.length) return null;
    const b = boundsFromMask(sel.mask || maskFromRect(sel.x, sel.y, sel.w, sel.h, docW, docH), docW, docH);
    const region = { w: b.w, h: b.h, chars: new Array(b.w * b.h).fill(' '), fg: new Array(b.w * b.h).fill(null), bg: new Array(b.w * b.h).fill(null) };
    for (let y = 0; y < b.h; y++) {
      for (let x = 0; x < b.w; x++) {
        const si = (b.y + y) * docW + (b.x + x);
        if (sel.mask && !sel.mask[si]) continue;
        const di = y * b.w + x;
        region.chars[di] = layer.chars[si];
        region.fg[di] = layer.fg[si];
        region.bg[di] = layer.bg[si];
        layer.chars[si] = ' ';
        layer.fg[si] = null;
        layer.bg[si] = null;
      }
    }
    return region;
  }

  /** Paste region at (x,y) into selection (new float) */
  function pasteAsFloat(sel, region, x, y) {
    if (!region) return null;
    const s = sel || create(region.w, region.h);
    s.float = {
      x, y, w: region.w, h: region.h,
      chars: region.chars.slice(),
      fg: region.fg.slice(),
      bg: region.bg.slice()
    };
    s.kind = 'float';
    s.mask = null;
    s.path = null;
    s.x = x; s.y = y; s.w = region.w; s.h = region.h;
    return s;
  }

  AA.selection = {
    create,
    isEmpty,
    clear,
    setRect,
    maskFromRect,
    ensureMask,
    boundsFromMask,
    normalize,
    contains,
    invert,
    grow,
    wand,
    lasso,
    indices,
    liftFloat,
    stampFloat,
    cutRegion,
    pasteAsFloat
  };
})(window.AA);
