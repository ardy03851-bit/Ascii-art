/* ASCII Art Studio — canvas renderer (viewport, grid, layers, overlays) */
'use strict';
window.AA = window.AA || {};

(function (AA) {
  let gridCanvas = null;
  let overlayCanvas = null;
  let gctx = null;
  let octx = null;
  let dpr = 1;
  let cssW = 0, cssH = 0;

  // cached metrics
  let cellW = 9, cellH = 15;
  let fontStr = '15px monospace';

  const dirty = { full: true };

  function init() {
    gridCanvas = document.getElementById('grid-canvas');
    overlayCanvas = document.getElementById('overlay-canvas');
    gctx = gridCanvas.getContext('2d');
    octx = overlayCanvas.getContext('2d');
    resize();
    window.addEventListener('resize', AA.utils.rafThrottle(resize));
  }

  function resize() {
    const wrap = gridCanvas.parentElement;
    const rect = wrap.getBoundingClientRect();
    cssW = Math.max(1, Math.round(rect.width));
    cssH = Math.max(1, Math.round(rect.height));
    dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    for (const c of [gridCanvas, overlayCanvas]) {
      c.width = Math.round(cssW * dpr);
      c.height = Math.round(cssH * dpr);
    }
    gctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    octx.setTransform(dpr, 0, 0, dpr, 0, 0);
    markFull();
    render();
  }

  function computeMetrics() {
    const st = AA.state;
    const fs = st.settings.fontSize || 15;
    const fam = st.settings.fontFamily === 'custom' && st.settings.customFont
      ? st.settings.customFont
      : 'ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace';
    fontStr = `${fs}px ${fam}`;
    // measure
    gctx.save();
    gctx.font = fontStr;
    const m = gctx.measureText('M'.repeat(10));
    const w = m.width / 10;
    gctx.restore();
    cellW = Math.max(4, w);
    cellH = Math.max(6, Math.round(fs * 1.22));
    return { cellW, cellH, fontStr };
  }

  function metrics() {
    return { cellW, cellH, fontStr };
  }

  /** screen (css px relative to viewport) → cell coords */
  function screenToCell(sx, sy) {
    const z = AA.state.view.zoom;
    const { panX, panY } = AA.state.view;
    const x = Math.floor((sx - panX) / (cellW * z));
    const y = Math.floor((sy - panY) / (cellH * z));
    return { x, y };
  }

  function cellToScreen(cx, cy) {
    const z = AA.state.view.zoom;
    const { panX, panY } = AA.state.view;
    return {
      x: panX + cx * cellW * z,
      y: panY + cy * cellH * z
    };
  }

  function docPixelSize() {
    const doc = AA.state.doc;
    if (!doc) return { w: 0, h: 0 };
    return { w: doc.width * cellW, h: doc.height * cellH };
  }

  /** Fit document in viewport */
  function fitView() {
    const doc = AA.state.doc;
    if (!doc) return;
    computeMetrics();
    const pad = 36;
    const availW = cssW - pad * 2;
    const availH = cssH - pad * 2;
    const dw = doc.width * cellW;
    const dh = doc.height * cellH;
    if (dw <= 0 || dh <= 0) return;
    let z = Math.min(availW / dw, availH / dh);
    z = AA.utils.clamp(z, 0.1, 8);
    // prefer integer zoom when close
    if (z > 0.9 && z < 1.15) z = 1;
    AA.state.view.zoom = z;
    AA.state.view.panX = Math.round((cssW - dw * z) / 2);
    AA.state.view.panY = Math.round((cssH - dh * z) / 2);
    markFull();
    render();
    AA.events.emit('view:change');
  }

  function setZoom(z, anchorX, anchorY) {
    const st = AA.state;
    z = AA.utils.clamp(z, 0.08, 16);
    const ax = anchorX == null ? cssW / 2 : anchorX;
    const ay = anchorY == null ? cssH / 2 : anchorY;
    const { panX, panY } = st.view;
    const z0 = st.view.zoom;
    // keep point under anchor stationary
    const dx = (ax - panX) / z0;
    const dy = (ay - panY) / z0;
    st.view.zoom = z;
    st.view.panX = ax - dx * z;
    st.view.panY = ay - dy * z;
    markFull();
    render();
    AA.events.emit('view:change');
  }

  function markFull() {
    dirty.full = true;
  }

  /** Draw checkerboard behind doc */
  function drawChecker(ctx, x, y, w, h, size) {
    const st = document.documentElement;
    const a = getComputedStyle(document.documentElement).getPropertyValue('--checker-a').trim() || '#22272e';
    const b = getComputedStyle(document.documentElement).getPropertyValue('--checker-b').trim() || '#1a1f26';
    ctx.fillStyle = b;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = a;
    const s = size || 8;
    for (let yy = 0; yy < h; yy += s) {
      for (let xx = ((yy / s) % 2) * s; xx < w; xx += s * 2) {
        ctx.fillRect(x + xx, y + yy, s, s);
      }
    }
  }

  function render() {
    if (!gctx) return;
    computeMetrics();
    const st = AA.state;
    const doc = st.doc;
    const { zoom, panX, panY } = st.view;

    gctx.save();
    gctx.clearRect(0, 0, cssW, cssH);

    // canvas backdrop
    const bgStyle = getComputedStyle(document.documentElement).getPropertyValue('--canvas-bg').trim() || '#0d1117';
    gctx.fillStyle = bgStyle;
    gctx.fillRect(0, 0, cssW, cssH);

    if (doc) {
      const dw = doc.width * cellW * zoom;
      const dh = doc.height * cellH * zoom;

      // doc background / checker
      gctx.save();
      gctx.translate(panX, panY);
      if (doc.bg) {
        gctx.fillStyle = doc.bg;
        gctx.fillRect(0, 0, dw, dh);
      } else {
        // clip to doc
        gctx.beginPath();
        gctx.rect(0, 0, dw, dh);
        gctx.clip();
        drawChecker(gctx, 0, 0, dw, dh, 8);
      }

      // reference image under layers
      if (st.reference && st.reference.visible && st.reference.img) {
        const ref = st.reference;
        gctx.globalAlpha = ref.opacity;
        const iw = (ref.img.naturalWidth || ref.img.width) * ref.scale * zoom;
        const ih = (ref.img.naturalHeight || ref.img.height) * ref.scale * zoom;
        gctx.save();
        if (ref.flipH) {
          gctx.translate(ref.x * cellW * zoom + iw, ref.y * cellH * zoom);
          gctx.scale(-1, 1);
          gctx.drawImage(ref.img, 0, 0, iw, ih);
        } else {
          gctx.drawImage(ref.img, ref.x * cellW * zoom, ref.y * cellH * zoom, iw, ih);
        }
        gctx.restore();
        gctx.globalAlpha = 1;
      }

      // layers bottom→top
      for (const layer of doc.layers) {
        if (!layer.visible || layer.opacity <= 0.001) continue;
        if (layer.type === 'image') {
          drawImageLayer(gctx, layer, zoom, panX, panY);
          continue;
        }
        drawAsciiLayer(gctx, layer, doc, zoom);
      }

      // grid lines
      if (st.view.showGrid && cellW * zoom >= 5) {
        drawGrid(gctx, doc, zoom, dw, dh);
      }

      gctx.restore();

      // doc border
      gctx.strokeStyle = 'rgba(127,127,127,0.5)';
      gctx.lineWidth = 1;
      gctx.strokeRect(panX - 0.5, panY - 0.5, dw + 1, dh + 1);
    }

    gctx.restore();

    renderOverlay();
    dirty.full = false;
  }

  function drawAsciiLayer(ctx, layer, doc, zoom) {
    const { cellW: cw, cellH: ch, fontStr: fs } = computeMetricsCached();
    const z = zoom;
    const docW = doc.width;
    const docH = doc.height;

    // visible cell range
    const { panX, panY } = AA.state.view;
    const x0 = Math.max(0, Math.floor(-panX / (cw * z)));
    const y0 = Math.max(0, Math.floor(-panY / (ch * z)));
    const x1 = Math.min(docW - 1, Math.ceil((cssW - panX) / (cw * z)));
    const y1 = Math.min(docH - 1, Math.ceil((cssH - panY) / (ch * z)));

    const globalA = ctx.globalAlpha;
    if (layer.opacity < 0.999) ctx.globalAlpha = layer.opacity;

    ctx.font = fs;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';

    let lastFg = null;
    let lastBg = null;

    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = y * docW + x;
        const bg = layer.bg[i];
        const ch2 = layer.chars[i];
        const fg = layer.fg[i];
        const px = panX + x * cw * z;
        const py = panY + y * ch * z;
        const w = cw * z;
        const h = ch * z;

        if (bg) {
          if (bg !== lastBg) { ctx.fillStyle = bg; lastBg = bg; }
          ctx.fillRect(px, py, w + 0.5, h + 0.5);
        } else if (lastBg !== null) {
          // nothing; bg resets per cell only when set
        }

        if (ch2 && ch2 !== ' ') {
          const color = fg || '#888888';
          if (color !== lastFg) { ctx.fillStyle = color; lastFg = color; }
          // scale font with zoom for crisp glyphs
          if (z !== 1) {
            ctx.font = `${(AA.state.settings.fontSize || 15) * z}px ${fontFamilyOnly(fs)}`;
          } else {
            ctx.font = fs;
          }
          ctx.fillText(ch2, px, py + (h - (AA.state.settings.fontSize || 15) * z * 1.0) * 0.5 - h * 0.11);
        }
      }
    }
    ctx.globalAlpha = globalA;
    ctx.font = fs;
  }

  function fontFamilyOnly(fs) {
    const m = fs.match(/px\s+(.*)$/);
    return m ? m[1] : 'monospace';
  }

  // cache metrics between computeMetrics and draw within one frame
  let _cached = { cellW: 9, cellH: 15, fontStr: '15px monospace' };
  function computeMetricsCached() {
    _cached.cellW = cellW;
    _cached.cellH = cellH;
    _cached.fontStr = fontStr;
    return _cached;
  }

  function drawImageLayer(ctx, layer, zoom, panX, panY) {
    const img = layer.img;
    if (!img) return;
    const cw = cellW * zoom, ch = cellH * zoom;
    const iw = (img.naturalWidth || img.width) * layer.scale * zoom;
    const ih = (img.naturalHeight || img.height) * layer.scale * zoom;
    const x = panX + layer.x * cw;
    const y = panY + layer.y * ch;
    ctx.save();
    ctx.globalAlpha = layer.opacity;
    if (layer.flipH) {
      ctx.translate(x + iw, y);
      ctx.scale(-1, 1);
      ctx.drawImage(img, 0, 0, iw, ih);
    } else {
      ctx.drawImage(img, x, y, iw, ih);
    }
    ctx.restore();
  }

  function drawGrid(ctx, doc, zoom, dw, dh) {
    const cw = cellW * zoom, ch = cellH * zoom;
    const { panX, panY } = AA.state.view;
    const x0 = Math.max(0, Math.floor(-panX / cw));
    const y0 = Math.max(0, Math.floor(-panY / ch));
    const x1 = Math.min(doc.width, Math.ceil((cssW - panX) / cw));
    const y1 = Math.min(doc.height, Math.ceil((cssH - panY) / ch));

    ctx.beginPath();
    ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--grid-line').trim() || 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    for (let x = x0; x <= x1; x++) {
      const px = Math.round(panX + x * cw) + 0.5;
      ctx.moveTo(px, Math.max(0, panY));
      ctx.lineTo(px, Math.min(cssH, panY + dh));
    }
    for (let y = y0; y <= y1; y++) {
      const py = Math.round(panY + y * ch) + 0.5;
      ctx.moveTo(Math.max(0, panX), py);
      ctx.lineTo(Math.min(cssW, panX + dw), py);
    }
    ctx.stroke();

    // stronger line every 10 cells
    if (cw * 10 < cssW * 3) {
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(127,127,127,0.18)';
      for (let x = Math.ceil(x0 / 10) * 10; x <= x1; x += 10) {
        const px = Math.round(panX + x * cw) + 0.5;
        ctx.moveTo(px, Math.max(0, panY));
        ctx.lineTo(px, Math.min(cssH, panY + dh));
      }
      for (let y = Math.ceil(y0 / 10) * 10; y <= y1; y += 10) {
        const py = Math.round(panY + y * ch) + 0.5;
        ctx.moveTo(Math.max(0, panX), py);
        ctx.lineTo(Math.min(cssW, panX + dw), py);
      }
      ctx.stroke();
    }
  }

  /* ── Overlay: selection ants, brush cursor, shapes preview, text caret ── */
  const overlayState = {
    hoverCell: null,
    brushPreview: null,     // {x,y,size} in cells
    shapePreview: null,     // {type,x0,y0,x1,y1,fill}
    lassoPath: null,        // [{x,y}]
    marching: 0,
    floatPos: null,
    gradientRect: null
  };

  let antsTimer = null;
  function startAnts() {
    if (antsTimer) return;
    antsTimer = setInterval(() => {
      overlayState.marching = (overlayState.marching + 1) % 12;
      if (AA.state.selection || overlayState.shapePreview || overlayState.lassoPath) renderOverlay();
    }, 90);
  }
  function stopAnts() {
    if (antsTimer) { clearInterval(antsTimer); antsTimer = null; }
  }

  function renderOverlay() {
    if (!octx) return;
    const st = AA.state;
    const sel = st.selection;
    octx.save();
    octx.clearRect(0, 0, cssW, cssH);

    // selection ants
    if (sel && !AA.selection.isEmpty(sel)) {
      drawSelection(octx, sel);
      startAnts();
    } else {
      stopAnts();
    }

    // floating pixels preview
    if (sel && sel.float) {
      drawFloat(octx, sel.float);
    }

    // shape preview
    if (overlayState.shapePreview) {
      drawShapePreview(octx, overlayState.shapePreview);
    }

    // lasso in progress
    if (overlayState.lassoPath && overlayState.lassoPath.length > 1) {
      octx.save();
      octx.strokeStyle = '#4493f8';
      octx.lineWidth = 1.5;
      octx.setLineDash([4, 3]);
      octx.beginPath();
      const { panX, panY } = st.view;
      const { cellW: cw, cellH: ch } = computeMetricsCached();
      const z = st.view.zoom;
      overlayState.lassoPath.forEach((p, i) => {
        const sx = panX + p.x * cw * z;
        const sy = panY + p.y * ch * z;
        if (i === 0) octx.moveTo(sx, sy);
        else octx.lineTo(sx, sy);
      });
      octx.stroke();
      octx.restore();
    }

    // brush cursor
    if (overlayState.brushPreview && AA.state.tool !== 'eyedropper') {
      drawBrushCursor(octx, overlayState.brushPreview);
    }

    // gradient rect preview
    if (overlayState.gradientRect) {
      const r = overlayState.gradientRect;
      octx.save();
      octx.strokeStyle = '#4493f8';
      octx.setLineDash([5, 4]);
      octx.strokeRect(r.px, r.py, r.pw, r.ph);
      octx.restore();
    }

    octx.restore();
  }

  function drawSelection(ctx, sel) {
    const st = AA.state;
    const { panX, panY } = st.view;
    const { cellW: cw, cellH: ch } = computeMetricsCached();
    const z = st.view.zoom;
    const doc = st.doc;
    if (!doc) return;

    ctx.save();
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.lineDashOffset = -overlayState.marching;
    ctx.strokeStyle = '#ffffff';
    ctx.strokeRect(0.5, 0.5, 1, 1); // dummy to ensure dash works in some browsers

    // draw marching ants around each selected run: use mask edges or rect
    ctx.setLineDash([4, 4]);
    ctx.lineDashOffset = -overlayState.marching;

    if (sel.mask && sel.kind !== 'float') {
      // outline mask edges
      ctx.beginPath();
      for (let y = 0; y < doc.height; y++) {
        for (let x = 0; x < doc.width; x++) {
          if (!sel.mask[y * doc.width + x]) continue;
          const px = panX + x * cw * z;
          const py = panY + y * ch * z;
          const w = cw * z, h = ch * z;
          if (!sel.mask[y * doc.width + (x - 1)]) { ctx.moveTo(px, py); ctx.lineTo(px, py + h); }
          if (!sel.mask[y * doc.width + (x + 1)]) { ctx.moveTo(px + w, py); ctx.lineTo(px + w, py + h); }
          if (!sel.mask[(y - 1) * doc.width + x]) { ctx.moveTo(px, py); ctx.lineTo(px + w, py); }
          if (!sel.mask[(y + 1) * doc.width + x]) { ctx.moveTo(px, py + h); ctx.lineTo(px + w, py + h); }
        }
      }
      ctx.stroke();
      // white underlay for contrast
      ctx.lineDashOffset = -overlayState.marching + 4;
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.stroke();
    } else if (sel.kind !== 'float' && sel.w > 0 && sel.h > 0) {
      const px = panX + sel.x * cw * z;
      const py = panY + sel.y * ch * z;
      const w = sel.w * cw * z, h = sel.h * ch * z;
      ctx.strokeStyle = '#ffffff';
      ctx.strokeRect(px + 0.5, py + 0.5, w - 1, h - 1);
      ctx.lineDashOffset = -overlayState.marching + 4;
      ctx.strokeStyle = 'rgba(0,0,0,0.75)';
      ctx.strokeRect(px + 0.5, py + 0.5, w - 1, h - 1);
    }
    ctx.restore();
  }

  function drawFloat(ctx, f) {
    const st = AA.state;
    const { panX, panY } = st.view;
    const { cellW: cw, cellH: ch, fontStr } = computeMetricsCached();
    const z = st.view.zoom;
    ctx.save();
    ctx.font = z !== 1 ? `${(st.settings.fontSize || 15) * z}px ${fontFamilyOnly(fontStr)}` : fontStr;
    ctx.textBaseline = 'top';
    const fs = (st.settings.fontSize || 15) * z;
    for (let y = 0; y < f.h; y++) {
      for (let x = 0; x < f.w; x++) {
        const i = y * f.w + x;
        const ch2 = f.chars[i];
        const fg = f.fg[i];
        const bg = f.bg[i];
        const px = panX + (f.x + x) * cw * z;
        const py = panY + (f.y + y) * ch * z;
        if (bg) {
          ctx.fillStyle = bg;
          ctx.fillRect(px, py, cw * z + 0.5, ch * z + 0.5);
        }
        if (ch2 && ch2 !== ' ') {
          ctx.fillStyle = fg || '#ccc';
          ctx.fillText(ch2, px, py + (ch * z - fs) * 0.5 - ch * z * 0.11);
        }
      }
    }
    // outline
    ctx.setLineDash([4, 4]);
    ctx.lineDashOffset = -overlayState.marching;
    ctx.strokeStyle = '#4493f8';
    ctx.strokeRect(
      panX + f.x * cw * z,
      panY + f.y * ch * z,
      f.w * cw * z,
      f.h * ch * z
    );
    ctx.restore();
  }

  function drawShapePreview(ctx, s) {
    const st = AA.state;
    const { panX, panY } = st.view;
    const { cellW: cw, cellH: ch } = computeMetricsCached();
    const z = st.view.zoom;
    const toPx = (x, y) => ({ x: panX + x * cw * z, y: panY + y * ch * z });
    ctx.save();
    ctx.strokeStyle = '#4493f8';
    ctx.fillStyle = 'rgba(68,147,248,0.12)';
    ctx.lineWidth = 1.5;
    const a = toPx(s.x0, s.y0);
    const b = toPx(s.x1 + 1, s.y1 + 1);
    const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
    const w = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y);
    if (s.type === 'ellipse') {
      ctx.beginPath();
      ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      if (s.fill) ctx.fill();
      ctx.stroke();
    } else {
      if (s.fill) ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x, y, w, h);
    }
    ctx.restore();
  }

  function drawBrushCursor(ctx, bp) {
    const st = AA.state;
    const { panX, panY } = st.view;
    const { cellW: cw, cellH: ch } = computeMetricsCached();
    const z = st.view.zoom;
    ctx.save();
    const r = bp.size || 0;
    const cx = panX + (bp.x + 0.5) * cw * z;
    const cy = panY + (bp.y + 0.5) * ch * z;
    if (r <= 0.01) {
      // single cell outline
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 1;
      ctx.strokeRect(panX + bp.x * cw * z + 0.5, panY + bp.y * ch * z + 0.5, cw * z - 1, ch * z - 1);
    } else {
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(cx, cy, r * cw * z, r * ch * z, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.setLineDash([3, 3]);
      ctx.stroke();
    }
    ctx.restore();
  }

  AA.renderer = {
    init,
    resize,
    render,
    markFull,
    fitView,
    setZoom,
    metrics: () => computeMetrics(),
    screenToCell,
    cellToScreen,
    cssSize: () => ({ w: cssW, h: cssH }),
    overlayState,
    startAnts,
    stopAnts,
    drawChecker
  };
})(window.AA);
