/* ASCII Art Studio — color conversions & utilities */
'use strict';
window.AA = window.AA || {};

(function (AA) {
  function hexToRgb(hex) {
    let h = String(hex || '').trim().replace(/^#/, '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    if (h.length === 8) h = h.slice(0, 6); // strip alpha from #rrggbbaa
    if (h.length !== 6 || /[^0-9a-fA-F]/.test(h)) return { r: 255, g: 255, b: 255 };
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16)
    };
  }

  function rgbToHex(r, g, b) {
    const c = (v) => AA.utils.clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
    return '#' + c(r) + c(g) + c(b);
  }

  /** rgb → hsv  (h 0..360, s 0..1, v 0..1) */
  function rgbToHsv(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const d = max - min;
    let h = 0;
    if (d !== 0) {
      if (max === r) h = ((g - b) / d) % 6;
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
      if (h < 0) h += 360;
    }
    return { h, s: max === 0 ? 0 : d / max, v: max };
  }

  /** hsv → rgb (0..255 ints) */
  function hsvToRgb(h, s, v) {
    h = ((h % 360) + 360) % 360;
    s = AA.utils.clamp(s, 0, 1);
    v = AA.utils.clamp(v, 0, 1);
    const c = v * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = v - c;
    let r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; }
    else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; }
    else { r = c; b = x; }
    return {
      r: Math.round((r + m) * 255),
      g: Math.round((g + m) * 255),
      b: Math.round((b + m) * 255)
    };
  }

  function hsvToHex(h, s, v) {
    const { r, g, b } = hsvToRgb(h, s, v);
    return rgbToHex(r, g, b);
  }

  /** Parse '#rgb', '#rrggbb', '#rrggbbaa', 'rgb()', 'rgba()' → {r,g,b,a 0..1} */
  function parseColor(str) {
    if (str == null) return { r: 255, g: 255, b: 255, a: 1 };
    const s = String(str).trim();
    if (s[0] === '#') {
      let h = s.slice(1);
      if (h.length === 3 || h.length === 4) {
        h = h.split('').map((c) => c + c).join('');
      }
      if (h.length === 8) {
        return {
          r: parseInt(h.slice(0, 2), 16),
          g: parseInt(h.slice(2, 4), 16),
          b: parseInt(h.slice(4, 6), 16),
          a: parseInt(h.slice(6, 8), 16) / 255
        };
      }
      if (h.length === 6) {
        const { r, g, b } = hexToRgb('#' + h);
        return { r, g, b, a: 1 };
      }
      return { r: 255, g: 255, b: 255, a: 1 };
    }
    const m = s.match(/rgba?\(([^)]+)\)/i);
    if (m) {
      const parts = m[1].split(/[,/\s]+/).filter(Boolean).map(parseFloat);
      return {
        r: parts[0] || 0,
        g: parts[1] || 0,
        b: parts[2] || 0,
        a: parts.length > 3 ? parts[3] : 1
      };
    }
    return { r: 255, g: 255, b: 255, a: 1 };
  }

  function toCss(r, g, b, a) {
    a = a == null ? 1 : a;
    if (a >= 1) return rgbToHex(r, g, b);
    return `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${AA.utils.round(a, 3)})`;
  }

  function cssFromHex(hex, alpha) {
    const { r, g, b } = hexToRgb(hex);
    return toCss(r, g, b, alpha == null ? 1 : alpha);
  }

  /** Relative luminance 0..1 (sRGB approx) */
  function luminance(r, g, b) {
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  }

  /** Pick black or white text for contrast */
  function bestText(r, g, b) {
    return luminance(r, g, b) > 0.55 ? '#000000' : '#ffffff';
  }

  /** Parse a "recent color" chip entry: '#rrggbb' or '#rrggbbaa' */
  function parseChip(entry) {
    return parseColor(entry);
  }

  /** Blend two {r,g,b} by t */
  function mixRgb(c1, c2, t) {
    return {
      r: AA.utils.lerp(c1.r, c2.r, t),
      g: AA.utils.lerp(c1.g, c2.g, t),
      b: AA.utils.lerp(c1.b, c2.b, t)
    };
  }

  function hexToRgbaInt(hex, alpha) {
    const { r, g, b } = hexToRgb(hex);
    const a = alpha == null ? 255 : Math.round(AA.utils.clamp(alpha, 0, 1) * 255);
    // pack as 0xAABBGGRR? — we use canvas-friendly #rrggbbaa string internally for cells instead.
    return (a << 24) | (b << 16) | (g << 8) | r;
  }

  AA.color = {
    hexToRgb,
    rgbToHex,
    rgbToHsv,
    hsvToRgb,
    hsvToHex,
    parseColor,
    toCss,
    cssFromHex,
    luminance,
    bestText,
    parseChip,
    mixRgb,
    hexToRgbaInt
  };
})(window.AA);
