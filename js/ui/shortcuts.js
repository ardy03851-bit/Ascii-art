/* ASCII Art Studio — keyboard shortcuts */
'use strict';
window.AA = window.AA || {};

(function (AA) {
  const TOOL_KEYS = {
    b: 'brush', p: 'pencil', a: 'airbrush', e: 'eraser',
    f: 'fill', g: 'gradient', l: 'line', r: 'rect', o: 'ellipse',
    w: 'wand', s: 'lasso', m: 'marquee', v: 'move', i: 'eyedropper',
    x: 'text', t: 'pattern', h: 'hand', j: 'reference', d: 'brush'
  };

  function isEditableTarget(e) {
    const t = e.target;
    if (!t) return false;
    const tag = t.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t.isContentEditable;
  }

  function init() {
    document.addEventListener('keydown', (e) => {
      // text tool captures typing first
      if (AA.tools.textActive && !isEditableTarget(e)) {
        if (AA.tools.registry.text.onKey(e)) {
          e.preventDefault();
          return;
        }
      }

      if (isEditableTarget(e)) return;

      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      // Undo / redo
      if (mod && key === 'z' && !e.shiftKey) {
        e.preventDefault();
        AA.history.undo();
        return;
      }
      if ((mod && key === 'y') || (mod && e.shiftKey && key === 'z')) {
        e.preventDefault();
        AA.history.redo();
        return;
      }

      // File ops
      if (mod && key === 'n') { e.preventDefault(); AA.dialogs.openNewDocument(); return; }
      if (mod && key === 'o') { e.preventDefault(); AA.app.openImport(); return; }
      if (mod && key === 's') { e.preventDefault(); AA.app.saveProject(!!e.shiftKey); return; }
      if (mod && key === 'e') { e.preventDefault(); AA.dialogs.openExport ? AA.dialogs.openExport() : AA.io.exportFile('png', AA.state.doc, { scale: 2 }); return; }
      if (mod && key === 'i' && !e.shiftKey) { e.preventDefault(); AA.app.openImageConverter(); return; }
      if (mod && key === ',') { e.preventDefault(); AA.dialogs.openSettings(); return; }
      if (mod && key === '/') { e.preventDefault(); AA.dialogs.openShortcuts(); return; }

      // Select ops
      if (mod && key === 'a') { e.preventDefault(); AA.app.selectAll(); return; }
      if (mod && key === 'd') { e.preventDefault(); AA.app.deselect(); return; }
      if (mod && e.shiftKey && key === 'i') { e.preventDefault(); AA.app.invertSelection(); return; }
      if (mod && key === 'i') { e.preventDefault(); AA.app.invertSelection(); return; }
      if (mod && key === 'c' && !e.shiftKey) { e.preventDefault(); AA.app.clipboardOp('copy'); return; }
      if (mod && key === 'x') { e.preventDefault(); AA.app.clipboardOp('cut'); return; }
      if (mod && key === 'v' && !e.shiftKey) { e.preventDefault(); AA.app.clipboardOp('paste'); return; }
      if (mod && key === 'g') { e.preventDefault(); AA.app.fillSelectionDialog(); return; }

      // View
      if (key === 'tab') {
        e.preventDefault();
        AA.app.togglePanel();
        return;
      }
      if (!mod && key === '1') { e.preventDefault(); AA.renderer.fitView(); return; }
      if (!mod && key === '0') { e.preventDefault(); AA.app.zoomTo(1); return; }
      if ((key === '+' || key === '=') && !mod) { e.preventDefault(); AA.app.zoomBy(1.25); return; }
      if ((key === '-' || key === '_') && !mod) { e.preventDefault(); AA.app.zoomBy(1 / 1.25); return; }
      if (mod && (key === '+' || key === '=')) { e.preventDefault(); AA.app.zoomBy(1.25); return; }
      if (mod && (key === '-' || key === '_')) { e.preventDefault(); AA.app.zoomBy(1 / 1.25); return; }

      // Brush size
      if (key === '[') { e.preventDefault(); AA.toolbar.setBrushSize(AA.state.toolOpts.size - (e.shiftKey ? 5 : 1)); return; }
      if (key === ']') { e.preventDefault(); AA.toolbar.setBrushSize(AA.state.toolOpts.size + (e.shiftKey ? 5 : 1)); return; }

      // Character cycling
      if (key === "'" || key === ';') {
        e.preventDefault();
        AA.setChar(AA.charsets.next(AA.state.charsetId, AA.state.char));
        return;
      }

      // Delete
      if (key === 'delete' || key === 'backspace') {
        e.preventDefault();
        AA.app.clipboardOp('clear');
        return;
      }
      if (key === 'escape') {
        if (AA.state.selection) {
          AA.app.deselect();
        }
        AA.menus.close();
        return;
      }

      // Tool keys (no modifiers)
      if (!mod && !e.altKey && TOOL_KEYS[key]) {
        // avoid hijacking single letters while any dialog open? allow.
        const toolId = TOOL_KEYS[key];
        if (AA.tools.registry[toolId]) {
          e.preventDefault();
          AA.setTool(toolId);
        }
        return;
      }

      // Layer shortcuts
      if (mod && e.shiftKey && key === 'n') {
        e.preventDefault();
        AA.app.addLayer();
        return;
      }

      // Grow/shrink selection
      if (mod && (key === 'equal' || key === '+')) { AA.app.growSelection(1); e.preventDefault(); return; }
      if (mod && (key === 'minus' || key === '-')) { AA.app.growSelection(-1); e.preventDefault(); return; }

      // Fullscreen
      if (key === 'f11') {
        e.preventDefault();
        AA.app.toggleFullscreen();
        return;
      }

      // '?' help
      if (key === '?' || (e.shiftKey && key === '/')) {
        e.preventDefault();
        AA.dialogs.openShortcuts();
        return;
      }
    });

    // number keys for brush presets 1-5 with Alt
    document.addEventListener('keydown', (e) => {
      if (isEditableTarget(e) || e.ctrlKey || e.metaKey) return;
      if (e.altKey && e.key >= '1' && e.key <= '5') {
        e.preventDefault();
        const sizes = [1, 3, 5, 9, 15];
        AA.toolbar.setBrushSize(sizes[Number(e.key) - 1]);
      }
    });
  }

  AA.shortcuts = { init };
})(window.AA);
