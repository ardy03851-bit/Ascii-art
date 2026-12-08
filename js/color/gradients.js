/* ASCII Art Studio — gradient model & evaluation */
'use strict';
window.AA = window.AA || {};

(function (AA) {
  const C = AA.color;

  /**
   * Gradient: { type:'linear'|'radial'|'angle', angle:deg, stops:[{pos:0..1, color:'#rrggbb'}] }
   * Evaluate along a rect: for cell (x,y) within rect w×h → color
   */
  function makeGradient(stops, type, angle) {
    let s = (stops && stops.length ? stops : [
      { pos: 0, color: '#ffffff' },
      { pos: 1, color: '#000000' }
    ]).map((st) => ({
      pos: AA.utils.clamp(Number(st.pos) || 0, 0, 1),
      color: C.parseColor(st.color)
    }));
    s.sort((a, b) => a.pos - b.pos);
    if (s.length === 1) s = [s[0], { pos: 1, color: s[0].color }];
    return {
      type: type || 'linear',
      angle: angle == null ? 0 : angle,
      stops: s
    };
  }

  /** sample gradient at t in 0..1 → {r,g,b} */
  function sampleAt(grad, t) {
    t = AA.utils.clamp(t, 0, 1);
    const stops = grad.stops;
    if (t <= stops[0].pos) return stops[0].color;
    for (let i = 1; i < stops.length; i++) {
      if (t <= stops[i].pos) {
        const a = stops[i - 1], b = stops[i];
        const span = b.pos - a.pos;
        const lt = span <= 0 ? 0 : (t - a.pos) / span;
        return C.mixRgb(a.color, b.color, lt);
      }
    }
    return stops[stops.length - 1].color;
  }

  /**
   * t for cell (cx,cy) in a rect of size (w,h) starting at (ox,oy)
   */
  function coordT(grad, cx, cy, ox, oy, w, h) {
    if (w <= 1 && h <= 1) return 0;
    if (grad.type === 'radial') {
      const dx = (cx - ox - w / 2) / (w / 2 || 1);
      const dy = (cy - oy - h / 2) / (h / 2 || 1);
      return AA.utils.clamp(Math.sqrt(dx * dx + dy * dy) / Math.SQRT2, 0, 1);
    }
    // CSS angle convention: 0deg = to top, 90deg = to right
    const rad = ((grad.angle || 0) * Math.PI) / 180;
    const nx = Math.sin(rad), ny = -Math.cos(rad);
    // project normalized offset onto direction; normalize by extent
    const px = w > 1 ? (cx - ox) / (w - 1) - 0.5 : 0;
    const py = h > 1 ? (cy - oy) / (h - 1) - 0.5 : 0;
    const proj = px * nx + py * ny;
    // extent of projection for this rect
    const ex = Math.abs(nx) * 0.5, ey = Math.abs(ny) * 0.5;
    const extent = ex + ey || 1;
    return AA.utils.clamp((proj + extent) / (2 * extent), 0, 1);
  }

  /** Build CSS linear-gradient string for previews */
  function toCss(grad) {
    const parts = grad.stops
      .map((s) => `${C.toCss(s.color.r, s.color.g, s.color.b, s.color.a)} ${Math.round(s.pos * 100)}%`)
      .join(', ');
    if (grad.type === 'radial') return `radial-gradient(circle, ${parts})`;
    return `linear-gradient(${grad.angle}deg, ${parts})`;
  }

  const PRESETS = [
    { id: 'mono', name: 'Black → White', type: 'linear', angle: 90, stops: [{ pos: 0, color: '#000000' }, { pos: 1, color: '#ffffff' }] },
    { id: 'fire', name: 'Fire', type: 'linear', angle: 90, stops: [{ pos: 0, color: '#1a0000' }, { pos: 0.4, color: '#d22' }, { pos: 0.75, color: '#f80' }, { pos: 1, color: '#ff4' }] },
    { id: 'ocean', name: 'Ocean', type: 'linear', angle: 90, stops: [{ pos: 0, color: '#00121f' }, { pos: 0.5, color: '#0a5c8a' }, { pos: 1, color: '#7fd8ff' }] },
    { id: 'forest', name: 'Forest', type: 'linear', angle: 90, stops: [{ pos: 0, color: '#04120a' }, { pos: 0.55, color: '#1d6b34' }, { pos: 1, color: '#b8f2c0' }] },
    { id: 'sunset', name: 'Sunset', type: 'linear', angle: 90, stops: [{ pos: 0, color: '#2b1055' }, { pos: 0.5, color: '#e44d7c' }, { pos: 1, color: '#ffd166' }] },
    { id: 'neon', name: 'Neon', type: 'linear', angle: 90, stops: [{ pos: 0, color: '#0ff0fc' }, { pos: 0.5, color: '#ff00e5' }, { pos: 1, color: '#7d2eff' }] },
    { id: 'sepia', name: 'Sepia', type: 'linear', angle: 90, stops: [{ pos: 0, color: '#1b0f0a' }, { pos: 1, color: '#e8d3b8' }] },
    { id: 'rainbow', name: 'Rainbow', type: 'linear', angle: 90, stops: [
      { pos: 0, color: '#ff0000' }, { pos: 0.17, color: '#ff8800' }, { pos: 0.33, color: '#ffee00' },
      { pos: 0.5, color: '#00dd00' }, { pos: 0.67, color: '#0088ff' }, { pos: 0.83, color: '#6600ff' },
      { pos: 1, color: '#ff00cc' }
    ] },
    { id: 'gold', name: 'Gold', type: 'linear', angle: 90, stops: [{ pos: 0, color: '#3a2500' }, { pos: 0.5, color: '#e6a700' }, { pos: 1, color: '#fff3c4' }] },
    { id: 'ice', name: 'Ice', type: 'radial', angle: 0, stops: [{ pos: 0, color: '#ffffff' }, { pos: 0.5, color: '#9ed8ff' }, { pos: 1, color: '#0b2d5c' }] }
  ];

  AA.gradients = {
    make: makeGradient,
    sampleAt,
    coordT,
    toCss,
    presets() {
      return PRESETS.map((p) => ({ ...p, stops: p.stops.map((s) => ({ ...s })) }));
    },
    preset(id) {
      const p = PRESETS.find((x) => x.id === id);
      return p ? makeGradient(p.stops, p.type, p.angle) : makeGradient();
    }
  };
})(window.AA);
