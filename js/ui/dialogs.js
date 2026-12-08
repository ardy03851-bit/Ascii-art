/* ASCII Art Studio — modal dialog system + built-in dialogs */
'use strict';
window.AA = window.AA || {};

(function (AA) {
  const root = () => document.getElementById('dialog-root');
  let openStack = [];

  /**
   * openDialog({title, body: HTMLElement|string, buttons:[{label, primary, danger, onClick(close)}], wide, narrow, onClose})
   * returns {close, el, body}
   */
  function openDialog(opts) {
    const backdrop = document.createElement('div');
    backdrop.className = 'dialog-backdrop';
    const dlg = document.createElement('div');
    dlg.className = 'dialog' + (opts.wide ? ' wide' : '') + (opts.narrow ? ' narrow' : '');
    dlg.setAttribute('role', 'dialog');
    dlg.setAttribute('aria-modal', 'true');

    const head = document.createElement('div');
    head.className = 'dialog-head';
    head.innerHTML = `<div class="dialog-title"></div><button class="dialog-x" aria-label="Close">×</button>`;
    head.querySelector('.dialog-title').textContent = opts.title || 'Dialog';

    const body = document.createElement('div');
    body.className = 'dialog-body';
    if (typeof opts.body === 'string') body.innerHTML = opts.body;
    else if (opts.body) body.appendChild(opts.body);

    const foot = document.createElement('div');
    foot.className = 'dialog-foot';

    const api = {
      el: dlg,
      body,
      close(result) {
        const i = openStack.indexOf(api);
        if (i >= 0) openStack.splice(i, 1);
        backdrop.remove();
        document.removeEventListener('keydown', onKey, true);
        if (opts.onClose) opts.onClose(result);
      }
    };

    function onKey(e) {
      if (openStack[openStack.length - 1] !== api) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        e.preventDefault();
        api.close(null);
      }
    }

    head.querySelector('.dialog-x').addEventListener('click', () => api.close(null));
    backdrop.addEventListener('mousedown', (e) => {
      if (e.target === backdrop && opts.dismissable !== false) api.close(null);
    });

    const buttons = opts.buttons || [{ label: 'Close', primary: true, onClick: (c) => c() }];
    let footContent = false;
    for (const b of buttons) {
      if (!b) continue;
      footContent = true;
      const btn = document.createElement('button');
      btn.className = 'wide-btn' + (b.primary ? ' primary' : '') + (b.danger ? ' danger' : '');
      btn.textContent = b.label;
      btn.addEventListener('click', () => {
        if (b.onClick) b.onClick(api.close, api);
        else api.close(null);
      });
      foot.appendChild(btn);
    }

    dlg.appendChild(head);
    dlg.appendChild(body);
    if (footContent) dlg.appendChild(foot);
    backdrop.appendChild(dlg);
    root().appendChild(backdrop);
    openStack.push(api);
    document.addEventListener('keydown', onKey, true);

    // focus first input
    setTimeout(() => {
      const f = body.querySelector('input,select,textarea,button');
      if (f) f.focus();
    }, 30);

    return api;
  }

  function confirmDialog(title, message, opts) {
    return new Promise((resolve) => {
      const body = document.createElement('div');
      body.innerHTML = `<p style="margin:0;line-height:1.6;color:var(--text-dim)"></p>`;
      body.querySelector('p').textContent = message;
      openDialog({
        title,
        body,
        narrow: true,
        buttons: [
          { label: 'Cancel', onClick: (c) => { resolve(false); c(); } },
          {
            label: (opts && opts.okLabel) || 'OK',
            primary: true,
            danger: opts && opts.danger,
            onClick: (c) => { resolve(true); c(); }
          }
        ],
        onClose: () => resolve(false)
      });
    });
  }

  function promptDialog(title, message, initial, okLabel) {
    return new Promise((resolve) => {
      const body = document.createElement('div');
      body.innerHTML = `
        <p style="margin:0 0 10px;color:var(--text-dim)"></p>
        <input type="text" style="width:100%" spellcheck="false">`;
      body.querySelector('p').textContent = message || '';
      const input = body.querySelector('input');
      input.value = initial || '';
      const api = openDialog({
        title,
        body,
        narrow: true,
        buttons: [
          { label: 'Cancel', onClick: (c) => { resolve(null); c(); } },
          { label: okLabel || 'OK', primary: true, onClick: (c) => { const v = input.value; resolve(v); c(); } }
        ],
        onClose: () => resolve(null)
      });
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          const v = input.value;
          resolve(v);
          api.close();
        }
      });
      input.select();
    });
  }

  /* ── Settings dialog ──────────────────────────────────── */
  function openSettings() {
    const s = AA.state.settings;
    const body = document.createElement('div');
    body.innerHTML = `
      <fieldset>
        <legend>Appearance</legend>
        <div class="form-grid">
          <label>Theme</label>
          <div class="seg" id="set-theme">
            <button data-v="dark" class="${s.theme === 'dark' ? 'on' : ''}">Dark</button>
            <button data-v="light" class="${s.theme === 'light' ? 'on' : ''}">Light</button>
          </div>
          <label>Show grid lines</label>
          <label class="check"><input type="checkbox" id="set-grid" ${s.showGrid ? 'checked' : ''}> cell grid (every 10 heavier)</label>
          <label>UI font size</label>
          <div class="form-row">
            <input type="range" id="set-font" min="11" max="22" value="${s.fontSize}">
            <span id="set-font-val" style="min-width:44px;text-align:right">${s.fontSize}px</span>
          </div>
        </div>
      </fieldset>
      <fieldset>
        <legend>Canvas &amp; ASCII</legend>
        <div class="form-grid">
          <label>Font stack</label>
          <select id="set-fontfam">
            <option value="mono" ${s.fontFamily === 'mono' ? 'selected' : ''}>System monospace</option>
            <option value="custom" ${s.fontFamily === 'custom' ? 'selected' : ''}>Custom…</option>
          </select>
          <label id="set-custom-lbl" style="${s.fontFamily === 'custom' ? '' : 'display:none'}">Custom font</label>
          <input type="text" id="set-customfont" placeholder="e.g. 'Courier New', monospace" value="${(s.customFont || '').replace(/"/g, '&quot;')}" style="${s.fontFamily === 'custom' ? '' : 'display:none'}">
          <label>Cell aspect (w/h)</label>
          <input type="number" id="set-aspect" min="0.3" max="1" step="0.05" value="${s.cellAspect}">
          <label>Smooth text</label>
          <label class="check"><input type="checkbox" id="set-smooth" ${s.smoothText ? 'checked' : ''}> antialiased glyphs (slower)</label>
        </div>
      </fieldset>
      <fieldset>
        <legend>Data</legend>
        <div class="form-grid">
          <label>Autosave</label>
          <label class="check"><input type="checkbox" id="set-autosave" ${s.autosave ? 'checked' : ''}> save to this browser every ${Math.round(s.autosaveInterval / 1000)}s</label>
          <label>Confirm before<br>deleting layers</label>
          <label class="check"><input type="checkbox" id="set-confirm" ${s.confirmDeleteLayer ? 'checked' : ''}> enabled</label>
          <label>Stored data</label>
          <div class="form-row">
            <button class="mini-btn" id="set-export-settings">Export settings</button>
            <button class="mini-btn danger" id="set-clear">Clear all local data</button>
          </div>
        </div>
      </fieldset>
      <fieldset>
        <legend>Shortcuts</legend>
        <table class="kbd-table">
          <tr><td><span class="kbd">B</span> <span class="kbd">P</span> <span class="kbd">A</span> <span class="kbd">E</span></td><td>Brush / Pencil / Airbrush / Eraser</td></tr>
          <tr><td><span class="kbd">F</span> <span class="kbd">G</span> <span class="kbd">L</span> <span class="kbd">R</span> <span class="kbd">O</span></td><td>Fill / Gradient / Line / Rect / Ellipse</td></tr>
          <tr><td><span class="kbd">W</span> <span class="kbd">S</span> <span class="kbd">M</span> <span class="kbd">V</span> <span class="kbd">I</span> <span class="kbd">T</span></td><td>Wand / Lasso / Marquee / Move / Picker / Text</td></tr>
          <tr><td><span class="kbd">[</span> <span class="kbd">]</span></td><td>Brush size down / up</td></tr>
          <tr><td><span class="kbd">${AA.utils.modLabel()}</span>+<span class="kbd">Z</span> / <span class="kbd">Y</span></td><td>Undo / Redo</td></tr>
          <tr><td><span class="kbd">${AA.utils.modLabel()}</span>+<span class="kbd">C</span> <span class="kbd">X</span> <span class="kbd">V</span></td><td>Copy / Cut / Paste selection</td></tr>
          <tr><td><span class="kbd">${AA.utils.modLabel()}</span>+<span class="kbd">A</span> / <span class="kbd">D</span></td><td>Select all / deselect</td></tr>
          <tr><td><span class="kbd">1</span> <span class="kbd">0</span> <span class="kbd">+</span> <span class="kbd">−</span></td><td>Fit view / 100% / zoom</td></tr>
          <tr><td><span class="kbd">Space</span>+drag</td><td>Pan (any tool)</td></tr>
          <tr><td><span class="kbd">Alt</span>+click</td><td>Second color / subtract selection</td></tr>
          <tr><td><span class="kbd">Shift</span>+drag</td><td>Constrain / add selection</td></tr>
        </table>
      </fieldset>
    `;

    const api = openDialog({
      title: 'Settings',
      body,
      wide: false,
      buttons: [{ label: 'Done', primary: true, onClick: (c) => c() }],
      onClose: () => applySettings()
    });

    // wiring
    body.querySelectorAll('#set-theme button').forEach((b) => {
      b.addEventListener('click', () => {
        body.querySelectorAll('#set-theme button').forEach((x) => x.classList.remove('on'));
        b.classList.add('on');
        s.theme = b.dataset.v;
        applySettings();
      });
    });
    body.querySelector('#set-grid').addEventListener('change', (e) => {
      s.showGrid = e.target.checked;
      AA.state.view.showGrid = s.showGrid;
      applySettings();
    });
    const font = body.querySelector('#set-font');
    font.addEventListener('input', () => {
      body.querySelector('#set-font-val').textContent = font.value + 'px';
      s.fontSize = Number(font.value);
      applySettings();
    });
    body.querySelector('#set-fontfam').addEventListener('change', (e) => {
      s.fontFamily = e.target.value;
      body.querySelector('#set-custom-lbl').style.display = s.fontFamily === 'custom' ? '' : 'none';
      body.querySelector('#set-customfont').style.display = s.fontFamily === 'custom' ? '' : 'none';
      applySettings();
    });
    body.querySelector('#set-customfont').addEventListener('change', (e) => {
      s.customFont = e.target.value;
      applySettings();
    });
    body.querySelector('#set-aspect').addEventListener('change', (e) => {
      s.cellAspect = AA.utils.clamp(parseFloat(e.target.value) || 0.6, 0.3, 1);
      applySettings();
    });
    body.querySelector('#set-smooth').addEventListener('change', (e) => {
      s.smoothText = e.target.checked;
      applySettings();
    });
    body.querySelector('#set-autosave').addEventListener('change', (e) => {
      s.autosave = e.target.checked;
      applySettings();
    });
    body.querySelector('#set-confirm').addEventListener('change', (e) => {
      s.confirmDeleteLayer = e.target.checked;
      applySettings();
    });
    body.querySelector('#set-export-settings').addEventListener('click', () => {
      AA.utils.download(JSON.stringify({ app: 'ascii-art-studio', settings: s }, null, 2), 'ascii-studio-settings.json', 'application/json');
      AA.ui.toast('Settings exported', 'ok');
    });
    body.querySelector('#set-clear').addEventListener('click', async () => {
      const ok = await confirmDialog('Clear local data', 'Remove settings, palette, recent colors and autosave from this browser? This cannot be undone.', { danger: true, okLabel: 'Clear' });
      if (ok) {
        try {
          const keys = AA.storage.keys();
          keys.forEach((k) => AA.storage.remove(k));
        } catch (e) {}
        AA.ui.toast('Local data cleared — reload to reset fully', 'ok');
      }
    });

    return api;
  }

  function applySettings() {
    const s = AA.state.settings;
    document.documentElement.setAttribute('data-theme', s.theme);
    AA.state.view.showGrid = s.showGrid;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', s.theme === 'light' ? '#f6f8fa' : '#0d1117');
    AA.persistStateDebounced();
    AA.renderer.markFull();
    AA.renderer.render();
    AA.events.emit('settings:change');
  }

  /* ── About ────────────────────────────────────────────── */
  function openAbout() {
    const logo = [
      ' █████╗ ██╗     ███████╗██████╗ ',
      '██╔══██╗██║     ██╔════╝██╔══██╗',
      '███████║██║     █████╗  ██████╔╝',
      '██╔══██║██║     ██╔══╝  ██╔══██╗',
      '██║  ██║███████╗███████╗██║  ██║',
      '╚═╝  ╚═╝╚══════╝╚══════╝╚═╝  ╚═╝'
    ].join('\n');
    const body = document.createElement('div');
    body.innerHTML = `
      <pre class="about-logo">${logo}</pre>
      <div class="about-meta">
        <b>ASCII Art Studio</b> — version <b>${AA.VERSION || '1.0.0'}</b><br>
        A professional browser-based studio for drawing, painting and<br>
        converting images to ASCII art. Runs entirely on your device.<br>
        <span style="color:var(--text-faint)">No servers. No accounts. Your art stays yours.</span>
        <div class="about-links">
          <a href="pages/changelog.html" target="_blank">Release notes</a>
          <a href="pages/help.html" target="_blank">User guide</a>
          <a href="https://github.com/ardy03851-bit/Ascii-art" target="_blank" rel="noopener">Repository</a>
        </div>
      </div>`;
    openDialog({
      title: 'About',
      body,
      narrow: true,
      buttons: [{ label: 'Close', primary: true, onClick: (c) => c() }]
    });
  }

  /* ── Keyboard shortcuts ───────────────────────────────── */
  function openShortcuts() {
    openSettings(); // settings includes shortcuts table
  }

  /* ── Changelog (in-app) ───────────────────────────────── */
  function openChangelog() {
    const entries = (AA.CHANGELOG || []).map((e) => `
      <div class="changelog-entry">
        <h4><span class="cl-ver">v${e.version}</span><span class="cl-date">${e.date}</span></h4>
        <ul>${e.items.map((it) => `<li><span class="cl-tag ${it.tag}">${it.tag}</span>${it.text}</li>`).join('')}</ul>
      </div>`).join('') || '<p class="empty-note">No changelog yet.</p>';
    const body = document.createElement('div');
    body.innerHTML = entries;
    openDialog({
      title: 'What’s new',
      body,
      buttons: [{ label: 'Close', primary: true, onClick: (c) => c() }]
    });
  }

  /* ── New document ─────────────────────────────────────── */
  function openNewDocument() {
    const body = document.createElement('div');
    body.innerHTML = `
      <div class="form-grid">
        <label>Name</label>
        <input type="text" id="nd-name" value="untitled" spellcheck="false">
        <label>Width (cols)</label>
        <input type="number" id="nd-w" min="4" max="600" value="120">
        <label>Height (rows)</label>
        <input type="number" id="nd-h" min="4" max="400" value="40">
        <label>Background</label>
        <div class="form-row">
          <label class="check"><input type="radio" name="nd-bg" value="transparent" checked> transparent</label>
          <label class="check"><input type="radio" name="nd-bg" value="#ffffff"> white</label>
          <label class="check"><input type="radio" name="nd-bg" value="#000000"> black</label>
        </div>
        <label class="full" style="color:var(--text-faint);font-size:11.5px">Presets:
          <span class="form-row" style="margin-top:6px">
            <button class="mini-btn" data-w="80" data-h="25">Terminal 80×25</button>
            <button class="mini-btn" data-w="100" data-h="30">100×30</button>
            <button class="mini-btn" data-w="160" data-h="60">160×60</button>
            <button class="mini-btn" data-w="64" data-h="64">Square 64</button>
          </span>
        </label>
      </div>`;
    body.querySelectorAll('[data-w]').forEach((b) => {
      b.addEventListener('click', () => {
        body.querySelector('#nd-w').value = b.dataset.w;
        body.querySelector('#nd-h').value = b.dataset.h;
      });
    });
    openDialog({
      title: 'New document',
      body,
      narrow: true,
      buttons: [
        { label: 'Cancel', onClick: (c) => c() },
        {
          label: 'Create',
          primary: true,
          onClick: (c, api) => {
            const name = body.querySelector('#nd-name').value || 'untitled';
            const w = Number(body.querySelector('#nd-w').value) || 120;
            const h = Number(body.querySelector('#nd-h').value) || 40;
            const bgVal = body.querySelector('input[name="nd-bg"]:checked').value;
            c();
            AA.app.newDocument({ name, width: w, height: h, bg: bgVal === 'transparent' ? null : bgVal });
          }
        }
      ]
    });
  }

  /* ── Resize document ──────────────────────────────────── */
  function openResize() {
    const doc = AA.state.doc;
    if (!doc) return;
    const body = document.createElement('div');
    body.innerHTML = `
      <div class="form-grid">
        <label>Width</label>
        <input type="number" id="rz-w" min="4" max="600" value="${doc.width}">
        <label>Height</label>
        <input type="number" id="rz-h" min="4" max="400" value="${doc.height}">
        <label>Anchor</label>
        <select id="rz-anchor">
          <option value="center">Center</option>
          <option value="top">Top-left</option>
          <option value="bottom">Bottom-right</option>
          <option value="left">Left</option>
          <option value="right">Right</option>
        </select>
      </div>
      <p class="hint">Resizes the canvas. Content is cropped or padded — never stretched.</p>`;
    openDialog({
      title: 'Resize canvas',
      body,
      narrow: true,
      buttons: [
        { label: 'Cancel', onClick: (c) => c() },
        {
          label: 'Resize',
          primary: true,
          onClick: (c) => {
            const w = Number(body.querySelector('#rz-w').value) || doc.width;
            const h = Number(body.querySelector('#rz-h').value) || doc.height;
            const anchor = body.querySelector('#rz-anchor').value;
            c();
            AA.app.resizeDocument(w, h, anchor);
          }
        }
      ]
    });
  }

  AA.dialogs = {
    open: openDialog,
    confirm: confirmDialog,
    prompt: promptDialog,
    openSettings,
    openAbout,
    openShortcuts,
    openChangelog,
    openNewDocument,
    openResize,
    applySettings
  };
})(window.AA);
