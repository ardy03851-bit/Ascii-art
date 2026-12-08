/* ASCII Art Studio — global app state */
'use strict';
window.AA = window.AA || {};

(function (AA) {
  const DEFAULT_SETTINGS = {
    theme: 'dark',
    showGrid: true,
    showPixelGrid: false,      // per-cell borders
    fitOnOpen: true,
    autosave: true,
    autosaveInterval: 20000,
    cellAspect: 0.6,           // glyph width / height used for image import math
    fontFamily: 'mono',        // mono | custom
    customFont: '',
    fontSize: 15,
    smoothText: false,         // canvas text smoothing
    confirmDeleteLayer: true,
    autoSaveProjectName: 'untitled'
  };

  const state = {
    // document (managed by engine/document.js)
    doc: null,

    // view
    view: {
      zoom: 1,
      panX: 0,
      panY: 0,
      showGrid: true
    },

    // active tool id
    tool: 'brush',

    // tool option values (shared across tools, per-tool defaults merged)
    toolOpts: {
      size: 1,             // brush radius in cells
      char: '#',
      opacity: 100,        // 0-100
      autoOpacity: false,  // velocity-based opacity
      autoSize: false,     // velocity-based size
      hardness: 80,        // 0-100 soft brush falloff
      shape: 'round',      // round | square
      fillShape: false,    // shapes: fill instead of stroke
      tolerance: 32,       // wand
      contiguous: true,
      sampleMode: 'color', // color | char | both
      lineSmooth: true,
      gradientType: 'linear', // linear | radial | angle
      gradientAngle: 0,
      textFont: 'mono',
      textSize: 2,
      eraseTo: ' ',        // eraser char
      dither: false,
      stampCharMode: 'single' // single | ramp (cycle through ramp while drawing)
    },

    // colors: fg = primary, bg = secondary (gradient end / right-click paint)
    colors: {
      fg: '#ffffff',
      bg: '#000000',
      fgAlpha: 1,
      bgAlpha: 1
    },

    // active character
    char: '#',
    charsetId: 'standard',

    // selection (engine/selection.js owns the mask; this is the pointer)
    selection: null,

    // reference image
    reference: null, // {img, x, y, scale, opacity, visible, flipH}

    // recent colors
    recentColors: [],

    // settings (persisted)
    settings: Object.assign({}, DEFAULT_SETTINGS),

    // UI flags
    ui: {
      panelOpen: true,
      dirty: false,
      lastSaved: 0
    }
  };

  AA.state = state;
  AA.DEFAULT_SETTINGS = DEFAULT_SETTINGS;

  /** Load persisted settings/colors into state */
  AA.loadPersistedState = function () {
    const s = AA.storage.get('settings');
    if (s) state.settings = Object.assign({}, DEFAULT_SETTINGS, s);
    const recent = AA.storage.get('recentColors');
    if (Array.isArray(recent)) state.recentColors = recent.slice(0, 16);
    const customPalette = AA.storage.get('customPalette');
    if (Array.isArray(customPalette) && AA.palettes) {
      AA.palettes.setCustom(customPalette);
    }
    const toolOpts = AA.storage.get('toolOpts');
    if (toolOpts) state.toolOpts = Object.assign({}, state.toolOpts, toolOpts);
    const colors = AA.storage.get('colors');
    if (colors) state.colors = Object.assign({}, state.colors, colors);
    const char = AA.storage.get('char');
    if (char && typeof char.c === 'string') {
      state.char = char.c;
      state.charsetId = char.cs || 'standard';
    }
    // apply theme
    document.documentElement.setAttribute('data-theme', state.settings.theme);
    state.view.showGrid = state.settings.showGrid;
  };

  /** Persist settings (debounced externally by app.js) */
  AA.persistState = function () {
    AA.storage.set('settings', state.settings);
    AA.storage.set('recentColors', state.recentColors);
    AA.storage.set('toolOpts', state.toolOpts);
    AA.storage.set('colors', state.colors);
    AA.storage.set('char', { c: state.char, cs: state.charsetId });
  };

  AA.setTool = function (id) {
    if (state.tool === id) return;
    const prev = state.tool;
    state.tool = id;
    AA.events.emit('tool:change', { id, prev });
  };

  AA.setChar = function (c) {
    if (typeof c !== 'string' || !c.length) return;
    // keep single visible char (allow multi-byte like ▄ █)
    state.char = Array.from(c)[0] || c[0];
    AA.events.emit('char:change', state.char);
    AA.persistStateDebounced();
  };

  AA.setColor = function (which, hex, alpha) {
    const key = which === 'bg' ? 'bg' : 'fg';
    const aKey = key + 'Alpha';
    if (hex != null) state.colors[key] = hex.toLowerCase();
    if (alpha != null) state.colors[aKey] = AA.utils.clamp(alpha, 0, 1);
    AA.events.emit('color:change', { which: key });
    AA.persistStateDebounced();
  };

  AA.pushRecentColor = function (hex, alpha) {
    if (!hex) return;
    const entry = alpha != null && alpha < 1 ? hex + Math.round(alpha * 255).toString(16).padStart(2, '0') : hex;
    const arr = state.recentColors.filter((c) => c !== entry);
    arr.unshift(entry);
    state.recentColors = arr.slice(0, 16);
    AA.events.emit('colors:recent');
    AA.persistStateDebounced();
  };

  AA.persistStateDebounced = function () {
    if (!AA._persistDebounced) {
      AA._persistDebounced = AA.utils.debounce(() => AA.persistState(), 400);
    }
    AA._persistDebounced();
  };

  /** Mark document dirty + schedule autosave */
  AA.markDirty = function () {
    state.ui.dirty = true;
    AA.events.emit('doc:dirty');
    AA.scheduleAutosave();
  };

  AA.scheduleAutosave = function () {
    if (!state.settings.autosave || !state.doc) return;
    if (!AA._autosaveDebounced) {
      AA._autosaveDebounced = AA.utils.debounce(() => {
        if (!state.doc || !state.settings.autosave) return;
        try {
          const data = AA.io ? AA.io.projectToJSON(state.doc) : null;
          if (!data) return;
          const ok = AA.storage.set('autosave', {
            t: Date.now(),
            name: state.doc.name,
            data
          });
          if (ok) {
            state.ui.lastSaved = Date.now();
            state.ui.dirty = false;
            AA.events.emit('doc:saved');
          }
        } catch (e) {
          console.warn('autosave failed', e);
        }
      }, Math.max(3000, state.settings.autosaveInterval));
    }
    AA._autosaveDebounced();
  };
})(window.AA);
