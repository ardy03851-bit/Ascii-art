/* ASCII Art Studio — tool rail + contextual options bar */
'use strict';
window.AA = window.AA || {};

(function (AA) {
  const TOOL_GROUPS = [
    ['move', 'marquee', 'lasso', 'wand'],
    ['brush', 'pencil', 'marker', 'airbrush', 'pattern', 'eraser'],
    ['fill', 'gradient', 'line', 'rect', 'ellipse', 'text'],
    ['eyedropper', 'reference', 'hand']
  ];

  function buildRail() {
    const rail = document.getElementById('tool-rail');
    if (!rail) return;
    rail.innerHTML = '';
    for (const group of TOOL_GROUPS) {
      for (const id of group) {
        const t = AA.tools.get(id);
        if (!t) continue;
        const btn = document.createElement('button');
        btn.className = 'tool-btn';
        btn.dataset.tool = id;
        btn.title = `${t.name} (${t.key})\n${t.hint || ''}`;
        btn.setAttribute('aria-label', t.name);
        btn.innerHTML = `<span>${t.icon}</span>${t.key && t.key.length === 1 ? `<span class="tool-key">${t.key}</span>` : ''}`;
        btn.addEventListener('click', () => AA.setTool(id));
        rail.appendChild(btn);
      }
      if (group !== TOOL_GROUPS[TOOL_GROUPS.length - 1]) {
        const sep = document.createElement('div');
        sep.className = 'tool-sep';
        rail.appendChild(sep);
      }
    }
    AA.events.on('tool:change', syncRail);
    syncRail();
  }

  function syncRail() {
    document.querySelectorAll('.tool-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.tool === AA.state.tool);
    });
    buildOptions();
  }

  /* ── Options bar ──────────────────────────────────────── */
  function optGroup(label, ...children) {
    const g = document.createElement('div');
    g.className = 'opt-group';
    if (label) {
      const l = document.createElement('span');
      l.className = 'opt-label';
      l.textContent = label;
      g.appendChild(l);
    }
    children.forEach((c) => c && g.appendChild(c));
    return g;
  }

  function slider(min, max, value, onInput, title) {
    const wrap = document.createElement('div');
    wrap.style.cssText = 'display:flex;align-items:center;gap:6px;width:130px';
    const input = document.createElement('input');
    input.type = 'range';
    input.min = min;
    input.max = max;
    input.value = value;
    input.title = title || '';
    const val = document.createElement('span');
    val.style.cssText = 'font-size:11px;color:var(--text-dim);min-width:30px;text-align:right;font-variant-numeric:tabular-nums';
    val.textContent = value;
    input.addEventListener('input', () => {
      val.textContent = input.value;
      onInput(Number(input.value));
    });
    wrap.appendChild(input);
    wrap.appendChild(val);
    return wrap;
  }

  function toggle(label, checked, onChange) {
    const l = document.createElement('label');
    l.className = 'check';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = checked;
    input.addEventListener('change', () => onChange(input.checked));
    l.appendChild(input);
    l.appendChild(document.createTextNode(label));
    return l;
  }

  function select(options, value, onChange) {
    const s = document.createElement('select');
    for (const o of options) {
      const opt = document.createElement('option');
      opt.value = o.value;
      opt.textContent = o.label;
      if (o.value === value) opt.selected = true;
      s.appendChild(opt);
    }
    s.addEventListener('change', () => onChange(s.value));
    return s;
  }

  function segButton(items, value, onChange) {
    const seg = document.createElement('div');
    seg.className = 'seg';
    for (const it of items) {
      const b = document.createElement('button');
      b.textContent = it.label;
      b.title = it.title || '';
      if (it.value === value) b.classList.add('on');
      b.addEventListener('click', () => {
        seg.querySelectorAll('button').forEach((x) => x.classList.remove('on'));
        b.classList.add('on');
        onChange(it.value);
      });
      seg.appendChild(b);
    }
    return seg;
  }

  function buildOptions() {
    const bar = document.getElementById('options-bar');
    if (!bar) return;
    bar.innerHTML = '';
    const tool = AA.tools.get(AA.state.tool);
    const o = AA.state.toolOpts;

    const title = document.createElement('span');
    title.className = 'opt-title';
    title.textContent = tool.name;
    bar.appendChild(title);

    const k = tool.kind;

    if (k === 'paint' || k === 'text') {
      // brush size
      bar.appendChild(optGroup('Size', slider(1, 40, o.size, (v) => {
        o.size = v;
        AA.persistStateDebounced();
        AA.events.emit('topt:change');
      }, 'Brush size')));

      if (k === 'paint' && tool.id !== 'eraser') {
        bar.appendChild(optGroup('Char',
          charPreview(),
          rampQuickPicks()
        ));
        bar.appendChild(optGroup('Opacity', slider(1, 100, o.opacity, (v) => {
          o.opacity = v;
          AA.persistStateDebounced();
        })));
        bar.appendChild(optGroup('Dynamics',
          toggle('Auto size', o.autoSize, (v) => { o.autoSize = v; AA.persistStateDebounced(); }),
          toggle('Auto opacity', o.autoOpacity, (v) => { o.autoOpacity = v; AA.persistStateDebounced(); })
        ));
        if (tool.id === 'brush') {
          bar.appendChild(optGroup('Edge', slider(0, 100, o.hardness, (v) => {
            o.hardness = v;
            AA.persistStateDebounced();
          }, 'Hardness')));
          bar.appendChild(optGroup('Shape', segButton([
            { value: 'round', label: '○' },
            { value: 'square', label: '□' }
          ], o.shape, (v) => { o.shape = v; AA.persistStateDebounced(); })));
        }
      }
      if (tool.id === 'eraser') {
        bar.appendChild(optGroup('Mode', segButton([
          { value: 'char', label: 'Blank' }
        ], 'char', () => {})));
      }
    }

    if (k === 'point' && (tool.id === 'fill')) {
      bar.appendChild(optGroup('Tolerance', slider(0, 255, o.tolerance, (v) => {
        o.tolerance = v;
        AA.persistStateDebounced();
      })));
      bar.appendChild(optGroup('Sample', segButton([
        { value: 'color', label: 'Color' },
        { value: 'char', label: 'Char' },
        { value: 'both', label: 'Both' }
      ], o.sampleMode, (v) => { o.sampleMode = v; AA.persistStateDebounced(); })));
      bar.appendChild(optGroup('Mode', segButton([
        { value: 'contiguous', label: 'Contig.' },
        { value: 'global', label: 'Global' }
      ], o.contiguous ? 'contiguous' : 'global', (v) => {
        o.contiguous = v === 'contiguous';
        AA.persistStateDebounced();
      })));
    }

    if (tool.id === 'wand') {
      bar.appendChild(optGroup('Tolerance', slider(0, 255, o.tolerance, (v) => {
        o.tolerance = v;
        AA.persistStateDebounced();
      })));
      bar.appendChild(optGroup('Sample', segButton([
        { value: 'color', label: 'Color' },
        { value: 'char', label: 'Char' },
        { value: 'both', label: 'Both' }
      ], o.sampleMode, (v) => { o.sampleMode = v; AA.persistStateDebounced(); })));
      bar.appendChild(optGroup('Area', toggle('Contiguous', o.contiguous, (v) => {
        o.contiguous = v;
        AA.persistStateDebounced();
      })));
    }

    if (k === 'shape') {
      bar.appendChild(optGroup('Char', charPreview()));
      bar.appendChild(optGroup('Fill', toggle('Filled', o.fillShape, (v) => {
        o.fillShape = v;
        AA.persistStateDebounced();
      })));
      bar.appendChild(optGroup('Shift', document.createElement('span')).appendChild(document.createTextNode('')) || null);
      const hint = document.createElement('span');
      hint.style.cssText = 'font-size:11px;color:var(--text-faint)';
      hint.textContent = '⇧ constrain · ⌥ filled';
      bar.appendChild(hint);
    }

    if (tool.id === 'gradient') {
      bar.appendChild(optGroup('Type', segButton([
        { value: 'linear', label: 'Linear' },
        { value: 'radial', label: 'Radial' }
      ], o.gradientType, (v) => { o.gradientType = v; AA.persistStateDebounced(); })));
      bar.appendChild(optGroup('Angle', slider(0, 360, o.gradientAngle, (v) => {
        o.gradientAngle = v;
        AA.persistStateDebounced();
      })));
      const hint = document.createElement('span');
      hint.style.cssText = 'font-size:11px;color:var(--text-faint)';
      hint.textContent = 'primary → secondary';
      bar.appendChild(hint);
    }

    if (tool.id === 'text') {
      bar.appendChild(optGroup('Font', select([
        { value: 'mono', label: 'Monospace' }
      ], 'mono', () => {})));
      const hint = document.createElement('span');
      hint.style.cssText = 'font-size:11px;color:var(--text-faint)';
      hint.textContent = 'Click canvas, type, Enter = newline, Esc = commit';
      bar.appendChild(hint);
    }

    if (tool.id === 'lasso') {
      const hint = document.createElement('span');
      hint.style.cssText = 'font-size:11px;color:var(--text-faint)';
      hint.textContent = 'Draw loop · ⇧ add · ⌥ subtract';
      bar.appendChild(hint);
    }

    if (tool.id === 'marquee') {
      const hint = document.createElement('span');
      hint.style.cssText = 'font-size:11px;color:var(--text-faint)';
      hint.textContent = 'Drag select · ⇧ add · ⌥ subtract · Esc clear';
      bar.appendChild(hint);
    }

    if (tool.id === 'move') {
      const hint = document.createElement('span');
      hint.style.cssText = 'font-size:11px;color:var(--text-faint)';
      hint.textContent = 'Drag inside selection to move pixels';
      bar.appendChild(hint);
    }

    // right-aligned: brush size quick controls always visible for paint tools
    if (k === 'paint') {
      const right = document.createElement('div');
      right.style.cssText = 'margin-left:auto;display:flex;gap:6px;align-items:center;flex-shrink:0';
      const dec = document.createElement('button');
      dec.className = 'mini-btn';
      dec.title = 'Smaller ([)';
      dec.textContent = '−';
      dec.addEventListener('click', () => setBrushSize(o.size - 1));
      const inc = document.createElement('button');
      inc.className = 'mini-btn';
      inc.title = 'Larger (])';
      inc.textContent = '+';
      inc.addEventListener('click', () => setBrushSize(o.size + 1));
      const lbl = document.createElement('span');
      lbl.className = 'opt-label';
      lbl.id = 'brush-size-label';
      lbl.textContent = `${o.size}px`;
      right.appendChild(dec);
      right.appendChild(lbl);
      right.appendChild(inc);
      bar.appendChild(right);
    }

    function charPreview() {
      const wrap = document.createElement('button');
      wrap.className = 'mini-btn';
      wrap.title = 'Active character (click to cycle ramp)';
      wrap.style.cssText = 'font-family:var(--font-mono);font-size:15px;min-width:32px';
      wrap.textContent = AA.state.char;
      wrap.id = 'opt-char-preview';
      wrap.addEventListener('click', () => {
        const set = AA.charsets.get(AA.state.charsetId);
        AA.setChar(AA.charsets.next(AA.state.charsetId, AA.state.char));
        wrap.textContent = AA.state.char;
      });
      AA.events.on('char:change', () => {
        if (wrap.isConnected) wrap.textContent = AA.state.char;
      });
      return wrap;
    }

    function rampQuickPicks() {
      const presets = ['@', '#', '*', '+', '-', '.', '█', '▓', '░', '▄', '▀', '●'];
      const wrap = document.createElement('div');
      wrap.style.cssText = 'display:flex;gap:2px';
      for (const p of presets) {
        const b = document.createElement('button');
        b.className = 'mini-btn';
        b.style.cssText = 'min-width:22px;padding:0 3px;font-family:var(--font-mono)';
        b.textContent = p;
        b.addEventListener('click', () => AA.setChar(p));
        wrap.appendChild(b);
      }
      return wrap;
    }
  }

  function setBrushSize(v) {
    AA.state.toolOpts.size = AA.utils.clamp(Math.round(v), 1, 40);
    AA.persistStateDebounced();
    buildOptions();
    AA.events.emit('topt:change');
  }

  function init() {
    buildRail();
    AA.events.on('tool:change', syncRail);
    AA.events.on('char:change', () => {
      const el = document.getElementById('opt-char-preview');
      if (el) el.textContent = AA.state.char;
    });
  }

  AA.toolbar = { init, buildRail, buildOptions, setBrushSize };
})(window.AA);
