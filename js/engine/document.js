/* ASCII Art Studio — document & layer model */
'use strict';
window.AA = window.AA || {};

(function (AA) {
  const uid = AA.utils.uid;

  function createCells(w, h) {
    return {
      chars: new Array(w * h).fill(' '),
      fg: new Array(w * h).fill(null),
      bg: new Array(w * h).fill(null)
    };
  }

  function createAsciiLayer(name, w, h) {
    const cells = createCells(w, h);
    return {
      id: uid('layer'),
      name: name || 'Layer',
      type: 'ascii',
      visible: true,
      opacity: 1,
      locked: false,
      chars: cells.chars,
      fg: cells.fg,
      bg: cells.bg,
      width: w,
      height: h
    };
  }

  function createImageLayer(name, img) {
    return {
      id: uid('layer'),
      name: name || 'Image',
      type: 'image',
      visible: true,
      opacity: 1,
      locked: false,
      img, // HTMLImageElement or canvas
      // transform within doc (cell-space origin)
      x: 0,
      y: 0,
      scale: 1,
      flipH: false
    };
  }

  function createDocument(opts) {
    opts = opts || {};
    const w = AA.utils.clamp(opts.width || 120, 4, 600);
    const h = AA.utils.clamp(opts.height || 40, 4, 400);
    const layer = createAsciiLayer('Background', w, h);
    return {
      id: uid('doc'),
      name: opts.name || 'untitled',
      width: w,
      height: h,
      layers: [layer],
      activeLayerId: layer.id,
      bg: opts.bg || null // null = transparent (checkerboard)
    };
  }

  function getLayer(doc, id) {
    return doc.layers.find((l) => l.id === (id || doc.activeLayerId)) || null;
  }

  function activeLayer(doc) {
    return getLayer(doc, doc.activeLayerId);
  }

  function activeAsciiLayer(doc) {
    const l = activeLayer(doc);
    return l && l.type === 'ascii' ? l : null;
  }

  function addLayer(doc, layer, opts) {
    opts = opts || {};
    const idx = opts.index != null
      ? opts.index
      : doc.layers.findIndex((l) => l.id === doc.activeLayerId) + 1;
    doc.layers.splice(idx, 0, layer);
    doc.activeLayerId = layer.id;
    AA.events.emit('doc:layers');
    return layer;
  }

  function removeLayer(doc, id) {
    id = id || doc.activeLayerId;
    if (doc.layers.length <= 1) return false;
    const i = doc.layers.findIndex((l) => l.id === id);
    if (i < 0) return false;
    doc.layers.splice(i, 1);
    if (doc.activeLayerId === id) {
      doc.activeLayerId = doc.layers[Math.max(0, i - 1)].id;
    }
    AA.events.emit('doc:layers');
    return true;
  }

  function duplicateLayer(doc, id) {
    const src = getLayer(doc, id);
    if (!src) return null;
    const copy = AA.utils.clone(
      src.type === 'ascii'
        ? {
            id: src.id, name: src.name, type: src.type, visible: src.visible,
            opacity: src.opacity, locked: src.locked,
            width: src.width, height: src.height
          }
        : src
    );
    copy.id = uid('layer');
    copy.name = src.name + ' copy';
    if (src.type === 'ascii') {
      copy.chars = src.chars.slice();
      copy.fg = src.fg.slice();
      copy.bg = src.bg.slice();
    }
    const i = doc.layers.findIndex((l) => l.id === src.id);
    doc.layers.splice(i + 1, 0, copy);
    doc.activeLayerId = copy.id;
    AA.events.emit('doc:layers');
    return copy;
  }

  function moveLayer(doc, id, dir) {
    const i = doc.layers.findIndex((l) => l.id === (id || doc.activeLayerId));
    if (i < 0) return false;
    const j = i + dir;
    if (j < 0 || j >= doc.layers.length) return false;
    const [l] = doc.layers.splice(i, 1);
    doc.layers.splice(j, 0, l);
    AA.events.emit('doc:layers');
    return true;
  }

  /** Merge layer at index i into the one below (i-1). Layers[0] is bottom. */
  function mergeDown(doc, id) {
    const i = doc.layers.findIndex((l) => l.id === (id || doc.activeLayerId));
    if (i <= 0) return false;
    const top = doc.layers[i];
    const bottom = doc.layers[i - 1];
    if (top.type !== 'ascii' || bottom.type !== 'ascii') {
      // allow merging ascii onto ascii only (image layers: rasterize first)
      return false;
    }
    if (top.width !== bottom.width || top.height !== bottom.height) return false;
    const n = top.chars.length;
    for (let k = 0; k < n; k++) {
      if (top.chars[k] !== ' ' || top.fg[k]) {
        // composite top over bottom with top opacity
        if (top.opacity >= 0.999 || !bottom.chars[k] || bottom.chars[k] === ' ') {
          bottom.chars[k] = top.chars[k];
          bottom.fg[k] = top.fg[k];
          bottom.bg[k] = top.bg[k] != null ? top.bg[k] : bottom.bg[k];
        } else {
          // partial opacity: blend colors, keep top char if painted
          bottom.chars[k] = top.chars[k];
          if (top.fg[k] && bottom.fg[k]) {
            const a = AA.color.parseColor(top.fg[k]);
            const b = AA.color.parseColor(bottom.fg[k]);
            const t = top.opacity;
            bottom.fg[k] = AA.color.toCss(
              AA.utils.lerp(b.r, a.r, t),
              AA.utils.lerp(b.g, a.g, t),
              AA.utils.lerp(b.b, a.b, t)
            );
          } else if (top.fg[k]) {
            bottom.fg[k] = top.fg[k];
          }
        }
      }
    }
    doc.layers.splice(i, 1);
    doc.activeLayerId = bottom.id;
    AA.events.emit('doc:layers');
    return true;
  }

  /** Flatten all visible layers into one ascii layer (image layers rasterized). */
  function flatten(doc) {
    const base = createAsciiLayer('Flattened', doc.width, doc.height);
    const canvas = document.createElement('canvas');
    canvas.width = doc.width;
    canvas.height = doc.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingEnabled = false;

    for (const layer of doc.layers) {
      if (!layer.visible) continue;
      ctx.globalAlpha = layer.opacity;
      if (layer.type === 'ascii') {
        // draw ascii cells as pixels into a temp canvas then composite colors:
        // simpler: composite ascii directly into base with per-cell opacity handled below
        for (let i = 0; i < layer.chars.length; i++) {
          const ch = layer.chars[i];
          const fg = layer.fg[i];
          if (ch === ' ' && !fg && !layer.bg[i]) continue;
          let targetFg = fg;
          if (layer.opacity < 0.999 && fg) {
            // blend toward transparent → keep as is; true alpha needs rgba strings
            const p = AA.color.parseColor(fg);
            targetFg = AA.color.toCss(p.r, p.g, p.b, p.a * layer.opacity);
          }
          if (ch !== ' ') base.chars[i] = ch;
          if (targetFg) base.fg[i] = targetFg;
          if (layer.bg[i]) base.bg[i] = layer.bg[i];
        }
      } else if (layer.type === 'image' && layer.img) {
        // sample image pixels → cell colors (nearest), chars from luminance
        rasterizeImageInto(base, layer, doc);
      }
      ctx.globalAlpha = 1;
    }

    doc.layers = [base];
    doc.activeLayerId = base.id;
    AA.events.emit('doc:layers');
    return base;
  }

  function rasterizeImageInto(target, layer, doc) {
    const img = layer.img;
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    if (!iw || !ih) return;
    const w = doc.width, h = doc.height;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, w, h);
    const dw = iw * layer.scale;
    const dh = ih * layer.scale;
    ctx.save();
    if (layer.flipH) {
      ctx.translate(layer.x + dw, layer.y);
      ctx.scale(-1, 1);
      ctx.drawImage(img, 0, 0, dw, dh);
    } else {
      ctx.drawImage(img, layer.x, layer.y, dw, dh);
    }
    ctx.restore();
    let data;
    try {
      data = ctx.getImageData(0, 0, w, h).data;
    } catch (e) {
      return;
    }
    const ramp = ' .:-=+*#%@';
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = (y * w + x) * 4;
        const a = data[p + 3] / 255;
        if (a < 0.08) continue;
        const r = data[p], g = data[p + 1], b = data[p + 2];
        const lum = AA.color.luminance(r, g, b);
        const ci = Math.min(ramp.length - 1, Math.round((1 - lum) * (ramp.length - 1)));
        const i = y * w + x;
        target.chars[i] = ramp[ci];
        target.fg[i] = AA.color.toCss(r, g, b, a * layer.opacity);
      }
    }
  }

  /** Resize document; content resampled by crop/pad (no distortion) */
  function resizeDocument(doc, newW, newH, anchor) {
    newW = AA.utils.clamp(newW, 4, 600);
    newH = AA.utils.clamp(newH, 4, 400);
    anchor = anchor || 'center';
    const oldW = doc.width, oldH = doc.height;
    const dxAll = anchor === 'left' ? 0 : anchor === 'right' ? newW - oldW : Math.floor((newW - oldW) / 2);
    const dyAll = anchor === 'top' ? 0 : anchor === 'bottom' ? newH - oldH : Math.floor((newH - oldH) / 2);

    for (const layer of doc.layers) {
      if (layer.type !== 'ascii') continue;
      const nc = createCells(newW, newH);
      for (let y = 0; y < oldH; y++) {
        const ty = y + dyAll;
        if (ty < 0 || ty >= newH) continue;
        for (let x = 0; x < oldW; x++) {
          const tx = x + dxAll;
          if (tx < 0 || tx >= newW) continue;
          const si = y * oldW + x;
          const di = ty * newW + tx;
          nc.chars[di] = layer.chars[si];
          nc.fg[di] = layer.fg[si];
          nc.bg[di] = layer.bg[si];
        }
      }
      layer.chars = nc.chars;
      layer.fg = nc.fg;
      layer.bg = nc.bg;
      layer.width = newW;
      layer.height = newH;
    }
    doc.width = newW;
    doc.height = newH;
    AA.events.emit('doc:resize');
  }

  /** Build an offscreen preview canvas of a layer (for thumbnails) */
  function layerThumb(layer, maxW, maxH, cellPx) {
    const doc = AA.state.doc;
    const w = layer.type === 'ascii' ? layer.width : (doc ? doc.width : 1);
    const h = layer.type === 'ascii' ? layer.height : (doc ? doc.height : 1);
    cellPx = cellPx || 3;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.min(maxW, w * cellPx));
    canvas.height = Math.max(1, Math.min(maxH, h * cellPx));
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    if (layer.type === 'image' && layer.img) {
      ctx.drawImage(layer.img, 0, 0, canvas.width, canvas.height);
      return canvas;
    }
    const sx = canvas.width / w, sy = canvas.height / h;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const bg = layer.bg[i];
        if (bg) {
          ctx.fillStyle = bg;
          ctx.fillRect(Math.floor(x * sx), Math.floor(y * sy), Math.ceil(sx), Math.ceil(sy));
        }
        const ch = layer.chars[i];
        const fg = layer.fg[i];
        if (ch !== ' ' && fg) {
          ctx.fillStyle = fg;
          ctx.fillRect(Math.floor(x * sx), Math.floor(y * sy), Math.max(1, Math.ceil(sx)), Math.max(1, Math.ceil(sy)));
        }
      }
    }
    return canvas;
  }

  AA.doc = {
    createDocument,
    createAsciiLayer,
    createImageLayer,
    getLayer,
    activeLayer,
    activeAsciiLayer,
    addLayer,
    removeLayer,
    duplicateLayer,
    moveLayer,
    mergeDown,
    flatten,
    resizeDocument,
    layerThumb,
    rasterizeImageInto
  };
})(window.AA);
