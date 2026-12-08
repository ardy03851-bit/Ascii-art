/* ASCII Art Studio — color palettes (ANSI, grayscale, classics, custom) */
'use strict';
window.AA = window.AA || {};

(function (AA) {
  const C = AA.color;

  /** Build the 256-color xterm palette */
  function buildAnsi256() {
    const list = [];
    // 0-15
    const base16 = [
      '#000000', '#cd3131', '#0dbc79', '#e5e510', '#2472c8', '#bc3fbc', '#11a8cd', '#e5e5e5',
      '#666666', '#f14c4c', '#23d18b', '#f5f543', '#3b8eea', '#d670d6', '#29b8db', '#ffffff'
    ];
    base16.forEach((h) => list.push(h));
    // 16-231: 6x6x6 cube
    const lv = [0, 95, 135, 175, 215, 255];
    for (let r = 0; r < 6; r++) {
      for (let g = 0; g < 6; g++) {
        for (let b = 0; b < 6; b++) {
          list.push(C.rgbToHex(lv[r], lv[g], lv[b]));
        }
      }
    }
    // 232-255: grayscale
    for (let i = 0; i < 24; i++) {
      const v = 8 + i * 10;
      list.push(C.rgbToHex(v, v, v));
    }
    return list;
  }

  const BUILTIN = [
    {
      id: 'ansi16',
      name: 'ANSI 16',
      colors: [
        '#000000', '#cd3131', '#0dbc79', '#e5e510', '#2472c8', '#bc3fbc', '#11a8cd', '#e5e5e5',
        '#666666', '#f14c4c', '#23d18b', '#f5f543', '#3b8eea', '#d670d6', '#29b8db', '#ffffff'
      ]
    },
    {
      id: 'ansi256',
      name: 'ANSI 256',
      colors: buildAnsi256()
    },
    {
      id: 'gray',
      name: 'Grayscale',
      colors: Array.from({ length: 16 }, (_, i) => {
        const v = Math.round((i / 15) * 255);
        return C.rgbToHex(v, v, v);
      })
    },
    {
      id: 'mono',
      name: 'Mono ink',
      colors: ['#000000', '#1a1a1a', '#333333', '#4d4d4d', '#666666', '#808080', '#999999', '#b3b3b3',
        '#cccccc', '#e6e6e6', '#ffffff', '#0d1117', '#161b22', '#2d333b', '#58a6ff', '#3fb950']
    },
    {
      id: 'retro',
      name: 'Retro terminal',
      colors: ['#0c0c0c', '#7c7c7c', '#858585', '#c6c6c6', '#e6e6e6', '#f4f4f4',
        '#562401', '#d7875f', '#af875f', '#ffaf00', '#ffaf5f', '#ffff87',
        '#5faf5f', '#87ffaf', '#5f87d7', '#875fff', '#d787d7', '#ff5faf']
    },
    {
      id: 'gameboy',
      name: 'Game Boy',
      colors: ['#0f380f', '#306230', '#8bac0f', '#9bbc0f']
    },
    {
      id: 'c64',
      name: 'Commodore 64',
      colors: ['#000000', '#ffffff', '#68372b', '#70a4b2', '#6f3d86', '#588d43', '#352879', '#b8c76f',
        '#6f4f25', '#433900', '#9a6759', '#444444', '#6c6c6c', '#9ad284', '#6c5eb5', '#959595']
    },
    {
      id: 'solarized',
      name: 'Solarized',
      colors: ['#002b36', '#073642', '#586e75', '#657b83', '#839496', '#93a1a1', '#eee8d5', '#fdf6e3',
        '#b58900', '#cb4b16', '#dc322f', '#d33682', '#6c71c4', '#268bd2', '#2aa198', '#859900']
    },
    {
      id: 'web',
      name: 'Web core',
      colors: [
        '#000000', '#808080', '#c0c0c0', '#ffffff', '#ff0000', '#ffff00', '#00ff00', '#00ffff',
        '#0000ff', '#ff00ff', '#800000', '#808000', '#008000', '#008080', '#000080', '#800080',
        '#ff8080', '#ffff80', '#80ff80', '#80ffff', '#8080ff', '#ff80ff', '#ffc0c0', '#ffe0c0'
      ]
    }
  ];

  let custom = []; // array of hex strings

  AA.palettes = {
    list() {
      const out = BUILTIN.slice();
      if (custom.length) out.push({ id: 'custom', name: 'My palette', colors: custom.slice(), custom: true });
      return out;
    },
    get(id) {
      return this.list().find((p) => p.id === id) || this.list()[0];
    },
    setCustom(colors) {
      custom = (colors || []).slice(0, 256);
    },
    getCustom() {
      return custom.slice();
    },
    addCustom(hex) {
      if (!hex) return false;
      const h = hex.toLowerCase();
      if (!custom.includes(h)) {
        custom.push(h);
        AA.storage.set('customPalette', custom);
        return true;
      }
      return false;
    },
    removeCustomAt(idx) {
      if (idx >= 0 && idx < custom.length) {
        custom.splice(idx, 1);
        AA.storage.set('customPalette', custom);
      }
    },
    /** Nearest palette color (used by "quantize" actions) */
    nearest(hex, paletteId) {
      const pal = this.get(paletteId);
      const t = C.hexToRgb(hex);
      let best = pal.colors[0];
      let bestD = Infinity;
      for (const c of pal.colors) {
        const { r, g, b } = C.hexToRgb(c);
        const d = (t.r - r) ** 2 + (t.g - g) ** 2 + (t.b - b) ** 2;
        if (d < bestD) { bestD = d; best = c; }
      }
      return best;
    }
  };
})(window.AA);
