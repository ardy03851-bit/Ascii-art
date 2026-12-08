/* ASCII Art Studio — menu bar & dropdown menus */
'use strict';
window.AA = window.AA || {};

(function (AA) {
  const MENUS = [
    {
      id: 'file', label: 'File',
      items: [
        { label: 'New…', icon: '＋', key: 'Ctrl+N', action: () => AA.dialogs.openNewDocument() },
        { label: 'Open / Import…', icon: '📂', key: 'Ctrl+O', action: () => AA.app.openImport() },
        { sep: true },
        { label: 'Save project', icon: '💾', key: 'Ctrl+S', action: () => AA.app.saveProject(false) },
        { label: 'Save project as…', icon: '▤', key: 'Ctrl+Shift+S', action: () => AA.app.saveProject(true) },
        { label: 'Autosave now', icon: '◷', action: () => AA.app.autosaveNow() },
        { sep: true },
        {
          label: 'Export…', icon: '↗', key: 'Ctrl+E', sub: [
            { label: 'PNG image…', action: () => AA.dialogs.openExport ? AA.dialogs.openExport('png') : AA.io.exportFile('png', AA.state.doc, {}) },
            { label: 'SVG vector…', action: () => AA.io.exportFile('svg', AA.state.doc, {}) },
            { label: 'Plain text (.txt)…', action: () => AA.io.exportFile('txt', AA.state.doc, {}) },
            { label: 'ANSI colors…', action: () => AA.io.exportFile('ansi', AA.state.doc, {}) },
            { label: 'HTML page…', action: () => AA.io.exportFile('html', AA.state.doc, {}) },
            { label: 'Project (.aa.json)…', action: () => AA.io.exportFile('json', AA.state.doc, {}) }
          ]
        },
        {
          label: 'Copy as', icon: '⧉', sub: [
            { label: 'Plain text', action: async () => { const ok = await AA.io.copyText(AA.io.flattenToGrid(AA.state.doc)); AA.ui.toast(ok ? 'Copied text' : 'Clipboard blocked', ok ? 'ok' : 'err'); } },
            { label: 'HTML', action: async () => { const ok = await AA.io.copyHTML(AA.io.flattenToGrid(AA.state.doc)); AA.ui.toast(ok ? 'Copied HTML' : 'Clipboard blocked', ok ? 'ok' : 'err'); } },
            { label: 'PNG image', action: async () => { const ok = await AA.io.copyPNG(AA.io.flattenToGrid(AA.state.doc), { scale: 2 }); AA.ui.toast(ok ? 'Copied PNG' : 'Clipboard blocked', ok ? 'ok' : 'err'); } }
          ]
        },
        { sep: true },
        { label: 'Image → ASCII…', icon: '⇄', key: 'Ctrl+I', action: () => AA.app.openImageConverter() },
        { label: 'Load reference image…', icon: '⧉', action: () => AA.app.loadReference() },
        { sep: true },
        { label: 'Print / PDF…', icon: '🖨', action: () => window.print() }
      ]
    },
    {
      id: 'edit', label: 'Edit',
      items: [
        { label: 'Undo', icon: '↩', key: 'Ctrl+Z', action: () => AA.history.undo(), disabled: () => !AA.history.canUndo() },
        { label: 'Redo', icon: '↪', key: 'Ctrl+Y', action: () => AA.history.redo(), disabled: () => !AA.history.canRedo() },
        { sep: true },
        { label: 'Cut', icon: '✂', key: 'Ctrl+X', action: () => AA.app.clipboardOp('cut'), disabled: () => !AA.state.selection },
        { label: 'Copy', icon: '⧉', key: 'Ctrl+C', action: () => AA.app.clipboardOp('copy'), disabled: () => !AA.state.selection },
        { label: 'Paste', icon: '📋', key: 'Ctrl+V', action: () => AA.app.clipboardOp('paste'), disabled: () => !AA._clipboard },
        { label: 'Clear selection', icon: '⌫', key: 'Del', action: () => AA.app.clipboardOp('clear'), disabled: () => !AA.state.selection },
        { sep: true },
        { label: 'Fill…', icon: '▾', key: 'Ctrl+G', action: () => AA.app.fillSelectionDialog() },
        { label: 'Stroke with character…', action: () => AA.app.strokeDialog() },
        { sep: true },
        { label: 'Preferences / Settings…', icon: '⚙', key: 'Ctrl+,', action: () => AA.dialogs.openSettings() }
      ]
    },
    {
      id: 'select', label: 'Select',
      items: [
        { label: 'All', icon: '⬚', key: 'Ctrl+A', action: () => AA.app.selectAll() },
        { label: 'Deselect', icon: '∅', key: 'Ctrl+D', action: () => AA.app.deselect() },
        { label: 'Invert', icon: '⇄', key: 'Ctrl+Shift+I', action: () => AA.app.invertSelection() },
        { sep: true },
        { label: 'Grow', icon: '⊕', key: 'Ctrl++', action: () => AA.app.growSelection(1), disabled: () => !AA.state.selection },
        { label: 'Shrink', icon: '⊖', key: 'Ctrl+-', action: () => AA.app.growSelection(-1), disabled: () => !AA.state.selection },
        { sep: true },
        { label: 'Select by color (wand global)', action: () => { AA.setTool('wand'); AA.state.toolOpts.contiguous = false; AA.ui.toast('Wand set to global — click a cell', 'info'); } },
        { label: 'Similar characters', action: () => AA.app.selectSimilarChars() }
      ]
    },
    {
      id: 'view', label: 'View',
      items: [
        { label: 'Zoom in', icon: '＋', key: '+', action: () => AA.app.zoomBy(1.25) },
        { label: 'Zoom out', icon: '−', key: '−', action: () => AA.app.zoomBy(1 / 1.25) },
        { label: 'Fit to window', icon: '⤢', key: '1', action: () => AA.renderer.fitView() },
        { label: 'Actual size (100%)', icon: '1:1', key: '0', action: () => AA.app.zoomTo(1) },
        { sep: true },
        { label: 'Grid lines', icon: '#', key: "G'", checked: () => AA.state.view.showGrid, action: () => AA.app.toggleGrid() },
        { label: 'Side panel', icon: '▤', key: 'Tab', checked: () => AA.state.ui.panelOpen, action: () => AA.app.togglePanel() },
        { label: 'Theme', icon: '◑', action: () => AA.app.toggleTheme() },
        { sep: true },
        { label: 'Fullscreen', icon: '⛶', key: 'F11', action: () => AA.app.toggleFullscreen() }
      ]
    },
    {
      id: 'layer', label: 'Layer',
      items: [
        { label: 'New layer', icon: '＋', key: 'Ctrl+Shift+N', action: () => AA.app.addLayer() },
        { label: 'Duplicate layer', icon: '⧉', action: () => AA.app.duplicateLayer() },
        { label: 'Delete layer', icon: '×', action: () => AA.app.deleteLayer(), disabled: () => (AA.state.doc?.layers.length || 0) <= 1 },
        { sep: true },
        { label: 'Move up', icon: '▲', action: () => AA.app.moveLayer(-1) },
        { label: 'Move down', icon: '▼', action: () => AA.app.moveLayer(1) },
        { label: 'Merge down', icon: '▼▣', action: () => AA.app.mergeDown() },
        { label: 'Flatten image', icon: '▤', action: () => AA.app.flatten() },
        { sep: true },
        { label: 'Toggle visibility', icon: '👁', action: () => AA.app.toggleLayerVisibility() },
        { label: 'Toggle lock', icon: '🔒', action: () => AA.app.toggleLayerLock() },
        { sep: true },
        { label: 'Add image layer…', action: () => AA.app.addImageLayer() },
        { label: 'Convert image layer → ASCII', action: () => AA.app.imageLayerToAscii() }
      ]
    },
    {
      id: 'filter', label: 'Filter',
      items: [
        { label: 'Invert colors', action: () => AA.app.filterAction('invertColors') },
        { label: 'Invert characters', action: () => AA.app.filterAction('invertChars') },
        { label: 'Grayscale', action: () => AA.app.filterAction('grayscale') },
        { label: 'Brightness +', action: () => AA.app.filterAction('brightUp') },
        { label: 'Brightness −', action: () => AA.app.filterAction('brightDown') },
        { label: 'Contrast +', action: () => AA.app.filterAction('contrastUp') },
        { sep: true },
        { label: 'Randomize characters', action: () => AA.app.filterAction('randomize') },
        { label: 'Densify (upgrade ramp)', action: () => AA.app.filterAction('densify') },
        { label: 'Sparse (downgrade ramp)', action: () => AA.app.filterAction('sparse') },
        { sep: true },
        { label: 'Flip horizontal', action: () => AA.app.filterAction('flipH') },
        { label: 'Flip vertical', action: () => AA.app.filterAction('flipV') },
        { label: 'Rotate 90° CW', action: () => AA.app.filterAction('rot90') },
        { label: 'Rotate 90° CCW', action: () => AA.app.filterAction('rot270') },
        { sep: true },
        { label: 'Quantize to palette…', action: () => AA.app.quantizeDialog() }
      ]
    },
    {
      id: 'help', label: 'Help',
      items: [
        { label: 'What’s new (changelog)', icon: '★', action: () => AA.dialogs.openChangelog() },
        { label: 'User guide', icon: '📖', action: () => window.open('pages/help.html', '_blank') },
        { label: 'Keyboard shortcuts', icon: '⌨', key: 'Ctrl+/', action: () => AA.dialogs.openShortcuts() },
        { sep: true },
        { label: 'About ASCII Art Studio', icon: 'ℹ', action: () => AA.dialogs.openAbout() }
      ]
    }
  ];

  let openMenu = null; // {btn, dropdown}

  function closeMenu() {
    if (openMenu) {
      openMenu.dropdown.remove();
      openMenu.btn.setAttribute('aria-expanded', 'false');
      openMenu = null;
    }
  }

  function buildDropdown(menu, btn) {
    closeMenu();
    const dd = document.createElement('div');
    dd.className = 'dropdown';
    dd.setAttribute('role', 'menu');

    const renderItems = (items, parent) => {
      for (const it of items) {
        if (it.sep) {
          const s = document.createElement('div');
          s.className = 'dropdown-sep';
          parent.appendChild(s);
          continue;
        }
        if (it.title) {
          const t = document.createElement('div');
          t.className = 'dropdown-title';
          t.textContent = it.title;
          parent.appendChild(t);
          continue;
        }
        const b = document.createElement('button');
        b.className = 'dropdown-item';
        b.setAttribute('role', 'menuitem');
        const disabled = typeof it.disabled === 'function' ? it.disabled() : !!it.disabled;
        b.disabled = disabled;
        const checked = typeof it.checked === 'function' ? it.checked() : !!it.checked;
        b.innerHTML = `<span class="dd-icon">${checked ? '✓' : (it.icon || '')}</span><span class="dd-label"></span>${it.key ? `<span class="dd-key"></span>` : ''}`;
        b.querySelector('.dd-label').textContent = it.label;
        if (it.key) b.querySelector('.dd-key').textContent = it.key;

        if (it.sub) {
          b.innerHTML = `<span class="dd-icon">${it.icon || ''}</span><span class="dd-label"></span><span class="dd-key">▸</span>`;
          b.querySelector('.dd-label').textContent = it.label;
          let sub = null;
          const openSub = () => {
            if (sub) { sub.remove(); sub = null; }
            sub = document.createElement('div');
            sub.className = 'dropdown';
            renderItems(it.sub, sub);
            parent.appendChild(sub);
            const r = b.getBoundingClientRect();
            sub.style.left = r.right + 'px';
            sub.style.top = r.top + 'px';
            sub.style.position = 'fixed';
            sub.style.zIndex = 1001;
          };
          b.addEventListener('mouseenter', openSub);
          b.addEventListener('click', (e) => { e.stopPropagation(); openSub(); });
        } else {
          b.addEventListener('click', (e) => {
            e.stopPropagation();
            if (disabled) return;
            closeMenu();
            try { it.action && it.action(); } catch (err) { console.error(err); AA.ui.toast('Action failed: ' + err.message, 'err'); }
          });
        }
        parent.appendChild(b);
      }
    };

    renderItems(menu.items, dd);
    document.body.appendChild(dd);

    // position under button
    const r = btn.getBoundingClientRect();
    dd.style.left = Math.min(r.left, window.innerWidth - dd.offsetWidth - 8) + 'px';
    dd.style.top = r.bottom + 2 + 'px';

    btn.setAttribute('aria-expanded', 'true');
    openMenu = { btn, dropdown: dd, menu };
  }

  function init() {
    const nav = document.getElementById('menus');
    if (!nav) return;
    for (const menu of MENUS) {
      const btn = document.createElement('button');
      btn.className = 'menu-item';
      btn.textContent = menu.label;
      btn.setAttribute('role', 'menuitem');
      btn.setAttribute('aria-haspopup', 'true');
      btn.setAttribute('aria-expanded', 'false');
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (openMenu && openMenu.menu === menu) closeMenu();
        else buildDropdown(menu, btn);
      });
      btn.addEventListener('mouseenter', () => {
        if (openMenu && openMenu.menu !== menu) buildDropdown(menu, btn);
      });
      nav.appendChild(btn);
    }

    document.addEventListener('click', closeMenu);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeMenu();
    });
    window.addEventListener('resize', closeMenu);
    window.addEventListener('scroll', closeMenu, true);
  }

  AA.menus = { init, close: closeMenu, MENUS };
})(window.AA);
