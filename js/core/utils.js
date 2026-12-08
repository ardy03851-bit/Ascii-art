/* ASCII Art Studio — core utilities */
'use strict';
window.AA = window.AA || {};

(function (AA) {
  AA.utils = {
    /** Generate a short unique id */
    uid(prefix) {
      return (prefix || 'id') + '_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
    },

    clamp(v, min, max) {
      return v < min ? min : v > max ? max : v;
    },

    lerp(a, b, t) {
      return a + (b - a) * t;
    },

    /** Round to N decimals */
    round(v, d) {
      const p = Math.pow(10, d == null ? 0 : d);
      return Math.round(v * p) / p;
    },

    /** Debounce that also supports flush() and trailing call */
    debounce(fn, ms) {
      let t = null;
      let pendingArgs = null;
      const d = function (...args) {
        pendingArgs = args;
        if (t) clearTimeout(t);
        t = setTimeout(() => {
          t = null;
          const a = pendingArgs;
          pendingArgs = null;
          fn.apply(null, a);
        }, ms);
      };
      d.flush = function () {
        if (t) {
          clearTimeout(t);
          t = null;
          const a = pendingArgs;
          pendingArgs = null;
          if (a) fn.apply(null, a);
        }
      };
      d.cancel = function () {
        if (t) clearTimeout(t);
        t = null;
        pendingArgs = null;
      };
      return d;
    },

    /** rAF-throttled fn: coalesces calls into one frame */
    rafThrottle(fn) {
      let scheduled = false;
      let lastArgs = null;
      return function (...args) {
        lastArgs = args;
        if (scheduled) return;
        scheduled = true;
        requestAnimationFrame(() => {
          scheduled = false;
          fn.apply(null, lastArgs);
        });
      };
    },

    /** Deep clone plain JSON-ish structures (no cycles, no functions) */
    clone(obj) {
      if (obj == null || typeof obj !== 'object') return obj;
      if (Array.isArray(obj)) return obj.map((x) => AA.utils.clone(x));
      const out = {};
      for (const k of Object.keys(obj)) out[k] = AA.utils.clone(obj[k]);
      return out;
    },

    /** Download a Blob/string as a file */
    download(blobOrString, filename, mime) {
      const blob = blobOrString instanceof Blob
        ? blobOrString
        : new Blob([blobOrString], { type: mime || 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    },

    /** Read a File as data URL */
    readFileAsDataURL(file) {
      return new Promise((resolve, reject) => {
        const fr = new FileReader();
        fr.onload = () => resolve(fr.result);
        fr.onerror = () => reject(fr.error);
        fr.readAsDataURL(file);
      });
    },

    /** Read a File as text */
    readFileAsText(file) {
      return new Promise((resolve, reject) => {
        const fr = new FileReader();
        fr.onload = () => resolve(fr.result);
        fr.onerror = () => reject(fr.error);
        fr.readAsText(file);
      });
    },

    /** Load an <img> from a data URL / URL */
    loadImage(src) {
      return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('Image failed to load'));
        img.src = src;
      });
    },

    /** Sanitize a string for use as a filename */
    safeFilename(name, fallback) {
      let n = String(name || fallback || 'untitled').trim();
      n = n.replace(/[\\/:*?"<>|\x00-\x1f]+/g, '_').replace(/\s+/g, ' ').slice(0, 80);
      return n || (fallback || 'untitled');
    },

    /** Escape HTML */
    escapeHtml(s) {
      return String(s).replace(/[&<>"']/g, (c) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
      }[c]));
    },

    /** Platform-aware modifier label for shortcuts display */
    isMac() {
      return /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
    },

    modLabel() {
      return AA.utils.isMac() ? '⌘' : 'Ctrl';
    },

    /** Distance metric for colors: squared RGB distance 0..(3*255^2) */
    colorDistSq(r1, g1, b1, r2, g2, b2) {
      const dr = r1 - r2, dg = g1 - g2, db = b1 - b2;
      return dr * dr + dg * dg + db * db;
    },

    /** Bresenham-ish line between two points → array of {x,y} */
    linePoints(x0, y0, x1, y1) {
      const pts = [];
      x0 = Math.round(x0); y0 = Math.round(y0);
      x1 = Math.round(x1); y1 = Math.round(y1);
      const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
      const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
      let err = dx + dy;
      let x = x0, y = y0;
      // guard against runaway loops
      const maxIter = Math.abs(dx) + Math.abs(dy) + 4;
      let i = 0;
      for (;;) {
        pts.push({ x, y });
        if ((x === x1 && y === y1) || i++ > maxIter) break;
        const e2 = 2 * err;
        if (e2 >= dy) { err += dy; x += sx; }
        if (e2 <= dx) { err += dx; y += sy; }
      }
      return pts;
    },

    /** Points along a quadratic bezier (for freehand smoothing) */
    quadPoints(p0, p1, p2, steps) {
      const pts = [];
      steps = steps || 8;
      for (let i = 1; i <= steps; i++) {
        const t = i / steps, it = 1 - t;
        pts.push({
          x: it * it * p0.x + 2 * it * t * p1.x + t * t * p2.x,
          y: it * it * p0.y + 2 * it * t * p1.y + t * t * p2.y
        });
      }
      return pts;
    },

    /** Is point inside polygon (ray casting). polygon: [{x,y}] */
    pointInPoly(px, py, poly) {
      let inside = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const xi = poly[i].x, yi = poly[i].y, xj = poly[j].x, yj = poly[j].y;
        const intersect = (yi > py) !== (yj > py) &&
          px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
        if (intersect) inside = !inside;
      }
      return inside;
    },

    /** Download-free copy to clipboard (text) */
    async copyText(text) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (e) {
        // fallback
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.cssText = 'position:fixed;opacity:0';
        document.body.appendChild(ta);
        ta.select();
        let ok = false;
        try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
        ta.remove();
        return ok;
      }
    },

    /** Time-ago for status */
    timeLabel(ts) {
      if (!ts) return '';
      const d = new Date(ts);
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
  };
})(window.AA);
