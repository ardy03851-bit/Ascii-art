/* ASCII Art Studio — viewport: pointer/touch/pen input, pan, zoom, drawing */
'use strict';
window.AA = window.AA || {};

(function (AA) {
  let viewport = null;
  let activeStroke = null;     // tool stroke state or preview
  let activePointerId = null;
  let spaceHeld = false;
  let panning = null;          // {x,y,panX,panY}
  let pinch = null;            // {dist, zoom, cx, cy, panX, panY}
  const pointers = new Map();  // pointerId → {x,y}
  let lastCell = null;
  let isCoarse = false;

  function getCell(e) {
    const rect = viewport.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    return AA.renderer.screenToCell(sx, sy);
  }

  function getLocal(e) {
    const rect = viewport.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function isPrimaryPaint() {
    return e_isSecondary === false;
  }
  let e_isSecondary = false;

  function beginStroke(e) {
    const tool = AA.tools.get(AA.state.tool);
    const cell = getCell(e);

    // secondary color: right click, or two-finger tap handled separately
    e_isSecondary = e.button === 2;
    if (e_isSecondary && tool.kind === 'paint') {
      // paint with secondary color + secondary char? use bg color
      const saveFg = AA.state.colors.fg;
      AA.state.colors.fg = AA.state.colors.bg;
      const result = tool.onDown(cell, e);
      AA.state.colors.fg = saveFg;
      if (result === false || result == null) return;
      activeStroke = result;
      activeStroke._swap = true;
      activePointerId = e.pointerId;
      return;
    }

    if (tool.kind === 'paint' && (e.altKey || e.button === 1)) {
      // alt = eyedropper quick pick
      AA.tools.registry.eyedropper.onDown(cell, e);
      return;
    }

    const result = tool.onDown(cell, e);
    if (result === false) return;
    activeStroke = result; // may be null for point tools
    if (result) activeStroke._tool = tool;
    activePointerId = e.pointerId;
    AA._lastModEvent = { shiftKey: e.shiftKey, altKey: e.altKey, ctrlKey: e.ctrlKey };

    // for marquee/lasso previews etc.
    if (result && tool.kind === 'shape') {
      AA.renderer.overlayState.shapePreview = result;
    }
  }

  function moveStroke(e) {
    const tool = AA.tools.get(AA.state.tool);
    const cell = getCell(e);
    lastCell = cell;

    // update hover cursor / brush preview
    if (!activeStroke && (tool.kind === 'paint' || tool.kind === 'text')) {
      AA.renderer.overlayState.brushPreview = {
        x: cell.x,
        y: cell.y,
        size: Math.max(0, (AA.state.toolOpts.size || 1) - 1)
      };
      AA.renderer.render();
    } else if (!activeStroke) {
      if (AA.renderer.overlayState.brushPreview) {
        AA.renderer.overlayState.brushPreview = null;
        AA.renderer.render();
      }
    }

    if (!activeStroke || e.pointerId !== activePointerId) return;

    AA._lastModEvent = { shiftKey: e.shiftKey, altKey: e.altKey, ctrlKey: e.ctrlKey };

    if (activeStroke.panning || (spaceHeld && panning)) return;

    if (activeStroke.mode === 'float') {
      tool.onMove(activeStroke, cell, e);
      return;
    }
    if (activeStroke.mode === 'ref') {
      tool.onMove(activeStroke, cell, e);
      return;
    }
    if (activeStroke.path) {
      // lasso
      tool.onMove(activeStroke, cell, e);
      AA.renderer.render();
      return;
    }
    if (activeStroke.sel0 !== undefined || activeStroke.pending !== undefined) {
      tool.onMove(activeStroke, cell, e);
      return;
    }
    if (activeStroke.type && ['line', 'rect', 'ellipse', 'gradient'].includes(activeStroke.type)) {
      tool.onMove(activeStroke, cell, e);
      AA.renderer.overlayState.shapePreview = activeStroke.type === 'gradient'
        ? { type: activeStroke.type === 'gradient' ? 'rect' : activeStroke.type, ...activeStroke }
        : activeStroke;
      AA.renderer.render();
      return;
    }
    if (activeStroke.type === 'text-caret') {
      // clicking elsewhere commits text handled in tool
      return;
    }

    // paint stroke
    if (tool.kind === 'paint') {
      tool.onMove(activeStroke, cell, e);
    }
  }

  function endStroke(e) {
    if (e && e.pointerId !== activePointerId) {
      // pointerup of secondary pointer
    }
    const tool = activeStroke && activeStroke._tool
      ? activeStroke._tool
      : AA.tools.get(AA.state.tool);

    if (panning) {
      panning = null;
      viewport.classList.remove('dragging');
      return;
    }

    if (!activeStroke) return;

    const cell = e ? getCell(e) : lastCell;
    AA._lastModEvent = e
      ? { shiftKey: e.shiftKey, altKey: e.altKey, ctrlKey: e.ctrlKey }
      : AA._lastModEvent || {};

    // clear previews
    AA.renderer.overlayState.shapePreview = null;
    AA.renderer.overlayState.lassoPath = null;
    AA.renderer.overlayState.gradientRect = null;

    try {
      tool.onUp(activeStroke, cell, e);
    } catch (err) {
      console.error('tool onUp error', err);
    }

    // float stays for move tool; other tools stamp float? keep float until deselect
    activeStroke = null;
    activePointerId = null;
    AA.renderer.render();
    AA.panels.renderLayers();
  }

  /* ── pinch zoom / two-finger pan ─────────────────────── */
  function updatePinch() {
    if (pointers.size < 2) { pinch = null; return; }
    const pts = Array.from(pointers.values());
    const dx = pts[0].x - pts[1].x;
    const dy = pts[0].y - pts[1].y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const cx = (pts[0].x + pts[1].x) / 2;
    const cy = (pts[0].y + pts[1].y) / 2;
    if (!pinch) {
      pinch = {
        dist,
        zoom: AA.state.view.zoom,
        cx, cy,
        panX: AA.state.view.panX,
        panY: AA.state.view.panY
      };
      // cancel active stroke when pinch starts
      if (activeStroke) {
        if (activeStroke.journal && activeStroke.journal.abort) {
          try { activeStroke.journal.abort(); } catch (err) {}
        }
        activeStroke = null;
        activePointerId = null;
        AA.renderer.overlayState.shapePreview = null;
        AA.renderer.overlayState.lassoPath = null;
      }
      return;
    }
    const scale = dist / (pinch.dist || 1);
    const newZoom = AA.utils.clamp(pinch.zoom * scale, 0.08, 16);
    // pan to midpoint
    const st = AA.state.view;
    st.zoom = newZoom;
    st.panX = pinch.panX + (cx - pinch.cx) + (pinch.cx - (AA.renderer.cssSize().w / 2)) * (1 - scale);
    st.panY = pinch.panY + (cy - pinch.cy) + (pinch.cy - (AA.renderer.cssSize().h / 2)) * (1 - scale);
    // simpler robust pinch:
    const rect = viewport.getBoundingClientRect();
    const lx = pinch.cx, ly = pinch.cy;
    const z0 = pinch.zoom;
    const dx0 = (lx - pinch.panX) / z0;
    const dy0 = (ly - pinch.panY) / z0;
    st.zoom = newZoom;
    st.panX = lx - dx0 * newZoom + (cx - pinch.cx);
    st.panY = ly - dy0 * newZoom + (cy - pinch.cy);

    AA.renderer.markFull();
    AA.renderer.render();
    AA.events.emit('view:change');
  }

  function init() {
    viewport = document.getElementById('viewport');
    if (!viewport) return;
    isCoarse = window.matchMedia('(pointer: coarse)').matches;

    /* ── Pointer events ── */
    viewport.addEventListener('pointerdown', (e) => {
      if (AA.dialogsHasOpen && AA.dialogsHasOpen()) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      // two-finger gesture takes over
      if (pointers.size === 2) {
        updatePinch();
        e.preventDefault();
        return;
      }
      if (pointers.size > 2) return;

      // text tool: commit on outside click handled by tool
      if (e.button === 2) {
        // context menu suppressed; right-drag paints secondary
        e.preventDefault();
      }

      // middle button or space or hand tool → pan
      if (e.button === 1 || spaceHeld || AA.state.tool === 'hand') {
        panning = {
          x: e.clientX, y: e.clientY,
          panX: AA.state.view.panX,
          panY: AA.state.view.panY
        };
        viewport.classList.add('dragging');
        activePointerId = e.pointerId;
        activeStroke = { panning: true, _tool: AA.tools.get('hand') };
        viewport.setPointerCapture(e.pointerId);
        e.preventDefault();
        return;
      }

      if (e.button !== 0 && e.button !== 2) return;

      try {
        viewport.setPointerCapture(e.pointerId);
      } catch (err) {}

      // commit text if clicking with another tool
      if (AA.tools.textActive && AA.state.tool !== 'text') AA.tools.commitText();

      beginStroke(e);
      e.preventDefault();
    }, { passive: false });

    viewport.addEventListener('pointermove', (e) => {
      if (pointers.has(e.pointerId)) {
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }
      if (pointers.size >= 2 && pinch) {
        updatePinch();
        e.preventDefault();
        return;
      }
      if (panning) {
        AA.state.view.panX = panning.panX + (e.clientX - panning.x);
        AA.state.view.panY = panning.panY + (e.clientY - panning.y);
        AA.renderer.markFull();
        AA.renderer.render();
        e.preventDefault();
        return;
      }
      // status coords
      const cell = getCell(e);
      const st = document.getElementById('st-coords');
      if (st) {
        const doc = AA.state.doc;
        if (doc && cell.x >= 0 && cell.y >= 0 && cell.x < doc.width && cell.y < doc.height) {
          st.textContent = `${cell.x}, ${cell.y}`;
        } else {
          st.textContent = '—';
        }
      }
      moveStroke(e);
      if (activeStroke) e.preventDefault();
    }, { passive: false });

    const finish = (e) => {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch = null;
      if (activePointerId === e.pointerId || panning) {
        endStroke(e);
      }
    };
    viewport.addEventListener('pointerup', finish);
    viewport.addEventListener('pointercancel', (e) => {
      pointers.delete(e.pointerId);
      pinch = null;
      if (activeStroke && activeStroke.journal) {
        try { activeStroke.journal.abort(); } catch (err) {}
      }
      activeStroke = null;
      activePointerId = null;
      panning = null;
      AA.renderer.overlayState.shapePreview = null;
      AA.renderer.overlayState.lassoPath = null;
      AA.renderer.render();
    });
    viewport.addEventListener('pointerleave', () => {
      if (!activeStroke) {
        AA.renderer.overlayState.brushPreview = null;
        AA.renderer.render();
      }
      const st = document.getElementById('st-coords');
      if (st && !activeStroke) st.textContent = '—';
    });

    viewport.addEventListener('contextmenu', (e) => e.preventDefault());

    /* ── Wheel zoom / pan ── */
    viewport.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        // pinch-zoom trackpad → zoom
        const local = getLocal(e);
        const factor = Math.exp(-e.deltaY * 0.0025);
        AA.app.zoomBy(factor, local.x, local.y);
      } else if (e.shiftKey) {
        AA.state.view.panX -= e.deltaY;
        AA.renderer.markFull();
        AA.renderer.render();
        AA.events.emit('view:change');
      } else {
        // zoom at cursor (default for art apps)
        const local = getLocal(e);
        const factor = Math.exp(-e.deltaY * 0.0015);
        AA.app.zoomBy(factor, local.x, local.y);
      }
    }, { passive: false });

    /* ── Keyboard: space pan ── */
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space' && !e.repeat) {
        const t = e.target;
        if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
        spaceHeld = true;
        viewport.classList.add('tool-hand');
        e.preventDefault();
      }
    });
    window.addEventListener('keyup', (e) => {
      if (e.code === 'Space') {
        spaceHeld = false;
        if (AA.state.tool !== 'hand') viewport.classList.remove('tool-hand');
      }
    });

    /* ── Tool cursor classes ── */
    AA.events.on('tool:change', ({ id }) => {
      viewport.classList.remove('tool-hand', 'tool-text', 'tool-eyedropper', 'tool-wand');
      if (id === 'hand') viewport.classList.add('tool-hand');
      if (id === 'text') viewport.classList.add('tool-text');
      if (id === 'eyedropper') viewport.classList.add('tool-eyedropper');
      if (id === 'wand') viewport.classList.add('tool-wand');
      // leaving text tool commits
      if (id !== 'text' && AA.tools.textActive) AA.tools.commitText();
      // changing tools commits float? keep float
      AA.panels.renderLayers();
    });

    /* ── Drag & drop images ── */
    const dropHint = document.getElementById('drop-hint');
    let dragDepth = 0;
    window.addEventListener('dragenter', (e) => {
      e.preventDefault();
      dragDepth++;
      if (dropHint) dropHint.hidden = false;
    });
    window.addEventListener('dragleave', (e) => {
      e.preventDefault();
      dragDepth--;
      if (dragDepth <= 0) { dragDepth = 0; if (dropHint) dropHint.hidden = true; }
    });
    window.addEventListener('dragover', (e) => e.preventDefault());
    window.addEventListener('drop', async (e) => {
      e.preventDefault();
      dragDepth = 0;
      if (dropHint) dropHint.hidden = true;
      const files = Array.from(e.dataTransfer.files || []);
      if (!files.length) return;
      await AA.app.handleFiles(files);
    });

    /* ── Paste images/text ── */
    window.addEventListener('paste', async (e) => {
      if (isEditableTargetEl(e.target)) return;
      const items = Array.from(e.clipboardData.items || []);
      const imgItem = items.find((it) => it.type.startsWith('image/'));
      if (imgItem) {
        e.preventDefault();
        const file = imgItem.getAsFile();
        if (file) await AA.app.handleFiles([file]);
        return;
      }
      const text = e.clipboardData.getData('text/plain');
      if (text && text.length > 5 && text.includes('\n')) {
        // offer paste as text layer content? only if clipboard region exists
        if (AA._clipboard) {
          e.preventDefault();
          AA.app.clipboardOp('paste');
        }
      }
    });

    function isEditableTargetEl(t) {
      if (!t) return false;
      const tag = t.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t.isContentEditable;
    }

    /* ── Zoom buttons ── */
    document.getElementById('zoom-in').addEventListener('click', () => AA.app.zoomBy(1.25));
    document.getElementById('zoom-out').addEventListener('click', () => AA.app.zoomBy(1 / 1.25));
    document.getElementById('zoom-fit').addEventListener('click', () => AA.renderer.fitView());
    document.getElementById('zoom-level').addEventListener('click', () => AA.app.zoomTo(1));

    AA.events.on('view:change', syncZoomLabel);
    syncZoomLabel();
  }

  function syncZoomLabel() {
    const el = document.getElementById('zoom-level');
    const st = document.getElementById('st-zoom');
    const z = Math.round(AA.state.view.zoom * 100) + '%';
    if (el) el.textContent = z;
    if (st) st.textContent = z;
  }

  AA.viewport = { init, syncZoomLabel };
})(window.AA);
