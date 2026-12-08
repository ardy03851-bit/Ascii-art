/* ASCII Art Studio — image → ASCII conversion engine */
'use strict';
window.AA = window.AA || {};

(function (AA) {
  const C = AA.color;

  const DEFAULTS = {
    cols: 100,
    ramp: ' .:-=+*#%@',
    invert: false,
    brightness: 0,      // -100..100
    contrast: 0,        // -100..100
    gamma: 1.0,         // 0.2..3
    colorMode: 'none',  // none | fg | bg
    dither: 'none',     // none | bayer | fs
    aspect: 0.6,        // char cell width/height
    crop: 'contain',    // contain | cover | stretch
    threshold: -1       // -1 off, else 0..255 hard threshold on luminance
  };

  function applyTone(v, opts) {
    // v 0..255 luminance
    let x = v / 255;
    // brightness
    const b = (opts.brightness || 0) / 100;
    x += b;
    // contrast around 0.5
    const c = (opts.contrast || 0) / 100;
    const k = c >= 0 ? 1 + c * 2 : 1 + c; // expand or compress
    x = (x - 0.5) * k + 0.5;
    // gamma
    const g = opts.gamma || 1;
    if (g !== 1 && x > 0) x = Math.pow(x, 1 / g);
    return AA.utils.clamp(x, 0, 1);
  }

  const BAYER8 = [
    [0, 32, 8, 40, 2, 34, 10, 42],
    [48, 16, 56, 24, 50, 18, 58, 26],
    [12, 44, 4, 36, 14, 46, 6, 38],
    [60, 28, 52, 20, 62, 30, 54, 22],
    [3, 35, 11, 43, 1, 33, 9, 41],
    [51, 19, 59, 27, 49, 17, 57, 25],
    [15, 47, 7, 39, 13, 45, 5, 37],
    [63, 31, 55, 23, 61, 29, 53, 21]
  ];

  /**
   * Convert an image to a char grid.
   * @param {HTMLImageElement|HTMLCanvasElement} img
   * @param {object} opts
   * @returns {{width:number,height:number,chars:string[],fg:(string|null)[],bg:(string|null)[]}}
   */
  function convert(img, optsIn) {
    const opts = Object.assign({}, DEFAULTS, optsIn || {});
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    if (!iw || !ih) throw new Error('Empty image');

    const cols = AA.utils.clamp(Math.round(opts.cols), 4, 400);
    const aspect = opts.aspect || 0.6;

    // compute rows preserving image aspect given char cell ratio
    let rows;
    let drawW, drawH, drawX, drawY;
    const targetRatio = aspect; // cell w/h

    if (opts.crop === 'stretch') {
      rows = Math.max(2, Math.round(cols * (ih / iw) * targetRatio));
      drawW = cols; drawH = rows; drawX = 0; drawY = 0;
    } else {
      // contain: fit whole image into cols×rows box where rows derived from image aspect
      rows = Math.max(2, Math.round(cols * (ih / iw) * targetRatio));
      if (opts.crop === 'cover') {
        // cover: rows may grow so image fills — we keep rows formula and scale image to cover
        drawW = cols; drawH = rows; drawX = 0; drawY = 0;
      } else {
        drawW = cols; drawH = rows; drawX = 0; drawY = 0;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = cols;
    canvas.height = rows;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, cols, rows);

    // cover/contain math in dest space
    if (opts.crop === 'cover') {
      const scale = Math.max(cols / iw, rows / ih);
      const dw = iw * scale, dh = ih * scale;
      ctx.drawImage(img, (cols - dw) / 2, (rows - dh) / 2, dw, dh);
    } else if (opts.crop === 'stretch') {
      ctx.drawImage(img, 0, 0, cols, rows);
    } else {
      const scale = Math.min(cols / iw, rows / ih);
      const dw = iw * scale, dh = ih * scale;
      ctx.drawImage(img, (cols - dw) / 2, (rows - dh) / 2, dw, dh);
    }

    const src = ctx.getImageData(0, 0, cols, rows);
    const data = src.data;

    // tone-mapped luminance buffer 0..1
    const lum = new Float32Array(cols * rows);
    for (let i = 0; i < cols * rows; i++) {
      const p = i * 4;
      const r = data[p], g = data[p + 1], b = data[p + 2];
      const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      lum[i] = applyTone(l, opts);
    }

    const ramp = Array.from(opts.ramp || DEFAULTS.ramp);
    if (ramp.length < 2) ramp.push(...Array.from(DEFAULTS.ramp));
    const levels = ramp.length - 1;

    // dither on tone buffer
    if (opts.dither === 'bayer') {
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const th = (BAYER8[y % 8][x % 8] + 0.5) / 64 - 0.5;
          lum[y * cols + x] = AA.utils.clamp(lum[y * cols + x] + th / levels, 0, 1);
        }
      }
    } else if (opts.dither === 'fs') {
      const buf = Float32Array.from(lum);
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const i = y * cols + x;
          const old = buf[i];
          const nv = levels > 0 ? Math.round(old * levels) / levels : (old < 0.5 ? 0 : 1);
          const err = old - nv;
          buf[i] = nv;
          if (x + 1 < cols) buf[i + 1] += err * 7 / 16;
          if (y + 1 < rows) {
            if (x > 0) buf[i + cols - 1] += err * 3 / 16;
            buf[i + cols] += err * 5 / 16;
            if (x + 1 < cols) buf[i + cols + 1] += err * 1 / 16;
          }
        }
      }
      lum.set(buf);
    }

    // hard threshold
    if (opts.threshold >= 0) {
      const t = opts.threshold / 255;
      for (let i = 0; i < lum.length; i++) lum[i] = lum[i] >= t ? 1 : 0;
    }

    const chars = new Array(cols * rows);
    const fg = new Array(cols * rows).fill(null);
    const bg = new Array(cols * rows).fill(null);

    for (let i = 0; i < cols * rows; i++) {
      let t = lum[i];
      if (opts.invert) t = 1 - t;
      // t: 0 dark → ramp start? Convention: ramp[0] = lightest/empty for dark bg.
      // Our ramps are ordered "empty/dark → dense/light" so index by (1-t) when painting on dark,
      // but for generality: ramp index by t if ramp starts with dense? We define ramps as
      // light→dense (dark ink builds up): index = round((1-t)*(n-1)) means white→' ', black→'@'
      // on dark background art usually uses dark→dense with t directly.
      // Use: brightest pixel → last char (dense) so images "glow" on dark bg:
      const idxR = Math.round(t * (ramp.length - 1));
      chars[i] = ramp[AA.utils.clamp(idxR, 0, ramp.length - 1)];

      if (opts.colorMode !== 'none') {
        const p = i * 4;
        const r = data[p], g = data[p + 1], b = data[p + 2];
        const a = data[p + 3] / 255;
        if (a > 0.05) {
          const css = C.toCss(r, g, b, a);
          if (opts.colorMode === 'fg') fg[i] = css;
          else bg[i] = css;
        }
      }
    }

    return { width: cols, height: rows, chars, fg, bg, opts };
  }

  /**
   * Paste converted grid into a layer (merge or replace), optionally journal'd
   */
  function applyToLayer(result, layer, docW, docH, offsetX, offsetY, journal, mode) {
    offsetX = offsetX || 0;
    offsetY = offsetY || 0;
    const ox = Math.floor((docW - result.width) / 2) + offsetX;
    const oy = Math.floor((docH - result.height) / 2) + offsetY;
    let n = 0;
    for (let y = 0; y < result.height; y++) {
      const ty = oy + y;
      if (ty < 0 || ty >= docH) continue;
      for (let x = 0; x < result.width; x++) {
        const tx = ox + x;
        if (tx < 0 || tx >= docW) continue;
        const si = y * result.width + x;
        const di = ty * docW + tx;
        if (mode === 'replace') {
          if (journal) journal.touch(di);
          layer.chars[di] = result.chars[si];
          layer.fg[di] = result.fg[si];
          layer.bg[di] = result.bg[si];
          n++;
        } else {
          // merge: only write non-space chars (and their color)
          if (result.chars[si] !== ' ' || result.fg[si]) {
            if (journal) journal.touch(di);
            layer.chars[di] = result.chars[si];
            if (result.fg[si]) layer.fg[di] = result.fg[si];
            if (result.bg[si]) layer.bg[di] = result.bg[si];
            n++;
          }
        }
      }
    }
    return n;
  }

  AA.imageToAscii = { convert, applyToLayer, DEFAULTS };
})(window.AA);
