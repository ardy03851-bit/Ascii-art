/* ASCII Art Studio — import: JSON project, TXT, ANSI, images */
'use strict';
window.AA = window.AA || {};

(function (AA) {
  const uid = AA.utils.uid;

  function projectToJSON(doc) {
    const data = {
      app: 'ascii-art-studio',
      version: 1,
      name: doc.name,
      width: doc.width,
      height: doc.height,
      bg: doc.bg || null,
      layers: doc.layers.map((l) => {
        if (l.type === 'image') {
          let src = null;
          try {
            if (l.img && l.img.src) src = l.img.src;
          } catch (e) {}
          return {
            id: l.id, name: l.name, type: 'image',
            visible: l.visible, opacity: l.opacity, locked: l.locked,
            x: l.x, y: l.y, scale: l.scale, flipH: !!l.flipH,
            src
          };
        }
        return {
          id: l.id, name: l.name, type: 'ascii',
          visible: l.visible, opacity: l.opacity, locked: l.locked,
          chars: l.chars.join('\u0001'),
          fg: l.fg.map((c) => c || '').join('\u0002'),
          bg: l.bg.map((c) => c || '').join('\u0002')
        };
      }),
      activeLayerId: doc.activeLayerId,
      exported: Date.now()
    };
    return JSON.stringify(data);
  }

  function parseProject(json) {
    const data = typeof json === 'string' ? JSON.parse(json) : json;
    if (!data || data.app !== 'ascii-art-studio') {
      throw new Error('Not an ASCII Art Studio project');
    }
    const doc = {
      id: uid('doc'),
      name: data.name || 'untitled',
      width: data.width | 0,
      height: data.height | 0,
      bg: data.bg || null,
      layers: [],
      activeLayerId: data.activeLayerId || null
    };
    if (doc.width < 1 || doc.height < 1) throw new Error('Invalid document size');

    for (const l of data.layers || []) {
      if (l.type === 'image') {
        const layer = AA.doc.createImageLayer(l.name, null);
        layer.id = l.id || layer.id;
        layer.visible = l.visible !== false;
        layer.opacity = l.opacity == null ? 1 : l.opacity;
        layer.locked = !!l.locked;
        layer.x = l.x || 0;
        layer.y = l.y || 0;
        layer.scale = l.scale || 1;
        layer.flipH = !!l.flipH;
        layer._src = l.src;
        doc.layers.push(layer);
      } else {
        const chars = String(l.chars || '').split('\u0001');
        const fg = String(l.fg || '').split('\u0002').map((c) => c || null);
        const bg = String(l.bg || '').split('\u0002').map((c) => c || null);
        const n = doc.width * doc.height;
        const layer = {
          id: l.id || uid('layer'),
          name: l.name || 'Layer',
          type: 'ascii',
          visible: l.visible !== false,
          opacity: l.opacity == null ? 1 : l.opacity,
          locked: !!l.locked,
          width: doc.width,
          height: doc.height,
          chars: [],
          fg: [],
          bg: []
        };
        for (let i = 0; i < n; i++) {
          layer.chars.push(chars[i] != null ? chars[i] : ' ');
          layer.fg.push(fg[i] || null);
          layer.bg.push(bg[i] || null);
        }
        doc.layers.push(layer);
      }
    }
    if (!doc.layers.length) {
      const l = AA.doc.createAsciiLayer('Background', doc.width, doc.height);
      doc.layers.push(l);
    }
    if (!doc.layers.find((l) => l.id === doc.activeLayerId)) {
      doc.activeLayerId = doc.layers[0].id;
    }
    return doc;
  }

  /** Async: load doc (resolves image layers) */
  async function loadProject(json) {
    const doc = parseProject(json);
    for (const l of doc.layers) {
      if (l.type === 'image' && l._src) {
        try {
          l.img = await AA.utils.loadImage(l._src);
        } catch (e) {
          // drop broken image layer below
        }
        delete l._src;
      }
    }
    doc.layers = doc.layers.filter((l) => l.type !== 'image' || l.img);
    if (!doc.layers.length) {
      const l = AA.doc.createAsciiLayer('Background', doc.width, doc.height);
      doc.layers.push(l);
      doc.activeLayerId = l.id;
    }
    return doc;
  }

  /** Import plain text into a new doc (each line = row) */
  function fromText(text, opts) {
    opts = opts || {};
    let lines = String(text).replace(/\r\n?/g, '\n').split('\n');
    lines = lines.map((l) => l.replace(/\x1b\[[0-9;]*m/g, ''));
    while (lines.length && lines[0] === '') lines.shift();
    while (lines.length && lines[lines.length - 1] === '') lines.pop();
    if (!lines.length) throw new Error('Empty text');
    const width = Math.max(...lines.map((l) => Array.from(l).length));
    const height = lines.length;
    const doc = {
      id: uid('doc'),
      name: opts.name || 'imported',
      width: Math.min(600, Math.max(1, width)),
      height: Math.min(400, Math.max(1, height)),
      bg: null,
      layers: [],
      activeLayerId: null
    };
    const layer = AA.doc.createAsciiLayer('Imported', doc.width, doc.height);
    lines.forEach((line, y) => {
      const arr = Array.from(line);
      arr.forEach((ch, x) => {
        if (x >= doc.width) return;
        const i = y * doc.width + x;
        layer.chars[i] = ch;
        layer.fg[i] = opts.fg || null;
      });
    });
    doc.layers.push(layer);
    doc.activeLayerId = layer.id;
    return doc;
  }

  function basicAnsi(n) {
    const table = [
      '#000000', '#cd3131', '#0dbc79', '#e5e510', '#2472c8', '#bc3fbc', '#11a8cd', '#e5e5e5',
      '#666666', '#f14c4c', '#23d18b', '#f5f543', '#3b8eea', '#d670d6', '#29b8db', '#ffffff'
    ];
    return table[n] || null;
  }

  function ansi256ToHex(n) {
    if (n < 16) return basicAnsi(n);
    if (n < 232) {
      const i = n - 16;
      const lv = [0, 95, 135, 175, 215, 255];
      const r = Math.floor(i / 36), g = Math.floor((i % 36) / 6), b = i % 6;
      return AA.color.rgbToHex(lv[r], lv[g], lv[b]);
    }
    const v = 8 + (n - 232) * 10;
    return AA.color.rgbToHex(v, v, v);
  }

  /** Parse ANSI truecolor text into doc (fg per char) */
  function fromANSI(text, opts) {
    opts = opts || {};
    const rawLines = String(text).replace(/\r\n?/g, '\n').split('\n');
    const parsed = rawLines.map((line) => {
      const chars = [];
      const fgs = [];
      let fg = null;
      let i = 0;
      while (i < line.length) {
        if (line[i] === '\x1b' && line[i + 1] === '[') {
          const m = line.slice(i).match(/^\x1b\[([0-9;]*)m/);
          if (m) {
            const codes = m[1].split(';').map(Number);
            let k = 0;
            while (k < codes.length) {
              const c = codes[k];
              if (c === 0 || c === 39) fg = null;
              else if (c === 38 && codes[k + 1] === 2) {
                fg = AA.color.rgbToHex(codes[k + 2], codes[k + 3], codes[k + 4]);
                k += 4;
              } else if (c === 38 && codes[k + 1] === 5) {
                fg = ansi256ToHex(codes[k + 2]);
                k += 2;
              } else if (c >= 30 && c <= 37) fg = basicAnsi(c - 30);
              else if (c >= 90 && c <= 97) fg = basicAnsi(c - 90 + 8);
              k++;
            }
            i += m[0].length;
            continue;
          }
        }
        chars.push(line[i]);
        fgs.push(fg);
        i++;
      }
      return { chars, fgs };
    });

    while (parsed.length && !parsed[parsed.length - 1].chars.length) parsed.pop();
    const width = Math.max(1, ...parsed.map((p) => p.chars.length));
    const height = Math.max(1, parsed.length);
    const doc = {
      id: uid('doc'),
      name: opts.name || 'ansi-import',
      width: Math.min(600, width),
      height: Math.min(400, height),
      bg: null,
      layers: [],
      activeLayerId: null
    };
    const layer = AA.doc.createAsciiLayer('ANSI', doc.width, doc.height);
    parsed.forEach((row, y) => {
      row.chars.forEach((ch, x) => {
        if (x >= doc.width || y >= doc.height) return;
        const i = y * doc.width + x;
        layer.chars[i] = ch;
        layer.fg[i] = row.fgs[x];
      });
    });
    doc.layers.push(layer);
    doc.activeLayerId = layer.id;
    return doc;
  }

  /**
   * Open a file chosen by user and import as doc or image layer.
   */
  async function importFile(file) {
    const name = file.name || 'import';
    const lower = name.toLowerCase();
    if (lower.endsWith('.json') || lower.endsWith('.aa.json')) {
      const text = await AA.utils.readFileAsText(file);
      const doc = await loadProject(text);
      return { kind: 'project', doc };
    }
    if (lower.endsWith('.png') || lower.endsWith('.jpg') || lower.endsWith('.jpeg') ||
        lower.endsWith('.gif') || lower.endsWith('.webp') || lower.endsWith('.bmp') || lower.endsWith('.svg')) {
      const dataUrl = await AA.utils.readFileAsDataURL(file);
      const img = await AA.utils.loadImage(dataUrl);
      return { kind: 'image', img, name };
    }
    const text = await AA.utils.readFileAsText(file);
    if (/\x1b\[/.test(text)) {
      return { kind: 'ansi', doc: fromANSI(text, { name: name.replace(/\.[^.]+$/, '') }) };
    }
    return { kind: 'text', doc: fromText(text, { name: name.replace(/\.[^.]+$/, '') }) };
  }

  AA.io = Object.assign(AA.io || {}, {
    projectToJSON,
    parseProject,
    loadProject,
    fromText,
    fromANSI,
    importFile
  });
})(window.AA);
