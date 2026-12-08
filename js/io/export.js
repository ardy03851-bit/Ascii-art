/* ASCII Art Studio — export: TXT, ANSI, HTML, SVG, PNG, JSON, clipboard */
'use strict';
window.AA = window.AA || {};

(function (AA) {
  const C = AA.color;

  function visibleAsciiLayers(doc) {
    return doc.layers.filter((l) => l.visible && l.type === 'ascii');
  }

  /** Flatten visible ascii layers into a single grid (bottom→top) */
  function flattenToGrid(doc) {
    const w = doc.width, h = doc.height;
    const chars = new Array(w * h).fill(' ');
    const fg = new Array(w * h).fill(null);
    const bg = new Array(w * h).fill(null);
    for (const layer of visibleAsciiLayers(doc)) {
      for (let i = 0; i < w * h; i++) {
        if (layer.chars[i] !== ' ' || layer.fg[i]) {
          chars[i] = layer.chars[i];
          fg[i] = layer.fg[i];
          bg[i] = layer.bg[i] != null ? layer.bg[i] : bg[i];
        }
      }
    }
    return { width: w, height: h, chars, fg, bg };
  }

  function gridToText(grid, opts) {
    opts = opts || {};
    const lines = [];
    const trimEnd = opts.trimEnd !== false;
    for (let y = 0; y < grid.height; y++) {
      let line = '';
      for (let x = 0; x < grid.width; x++) {
        line += grid.chars[y * grid.width + x] || ' ';
      }
      lines.push(trimEnd ? line.replace(/\s+$/, '') : line);
    }
    // trim leading/trailing empty lines optionally
    if (opts.trimLines) {
      while (lines.length && !lines[0].trim()) lines.shift();
      while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    }
    return lines.join('\n');
  }

  /** Truecolor ANSI art */
  function gridToANSI(grid) {
    const out = [];
    let curFg = null, curBg = null, bold = false;
    const reset = '\x1b[0m';
    for (let y = 0; y < grid.height; y++) {
      let line = '';
      for (let x = 0; x < grid.width; x++) {
        const i = y * grid.width + x;
        const ch = grid.chars[i] || ' ';
        const fg = grid.fg[i];
        const bg = grid.bg[i];
        if (fg !== curFg) {
          if (fg) {
            const p = C.parseColor(fg);
            line += `\x1b[38;2;${p.r};${p.g};${p.b}m`;
          } else {
            line += '\x1b[39m';
          }
          curFg = fg;
        }
        if (bg !== curBg) {
          if (bg) {
            const p = C.parseColor(bg);
            line += `\x1b[48;2;${p.r};${p.g};${p.b}m`;
          } else {
            line += '\x1b[49m';
          }
          curBg = bg;
        }
        line += ch;
      }
      out.push(line + reset);
      curFg = null;
      curBg = null;
    }
    return out.join('\n');
  }

  /** Standalone HTML page */
  function gridToHTML(grid, docName) {
    const w = grid.width, h = grid.height;
    let body = '';
    // group runs of same fg per line for compactness
    for (let y = 0; y < h; y++) {
      let run = '';
      let runFg = undefined;
      const flush = () => {
        if (!run) return;
        if (runFg) body += `<span style="color:${runFg}">${AA.utils.escapeHtml(run)}</span>`;
        else body += AA.utils.escapeHtml(run);
        run = '';
      };
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const fg = grid.fg[i];
        if (fg !== runFg) {
          flush();
          runFg = fg;
        }
        run += grid.chars[i] || ' ';
      }
      flush();
      body += '\n';
    }
    const title = AA.utils.escapeHtml(docName || 'ASCII art');
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} — ASCII Art Studio</title>
<style>
  body { margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center;
         background:#0d1117; color:#e6edf3; }
  pre { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size:14px; line-height:1.15; white-space:pre; margin:24px;
        text-shadow:0 0 6px rgba(255,255,255,0.04); }
</style>
</head>
<body>
<pre>${body}</pre>
</body>
</html>`;
  }

  /** SVG with text runs */
  function gridToSVG(grid, opts) {
    opts = opts || {};
    const cw = opts.cellW || 9;
    const ch = opts.cellH || 15;
    const fs = opts.fontSize || 14;
    const w = grid.width * cw;
    const h = grid.height * ch;
    const bg = opts.background || 'none';
    let out = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`;
    if (bg && bg !== 'none') out += `<rect width="${w}" height="${h}" fill="${bg}"/>`;
    out += `<style>text{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:${fs}px;white-space:pre}</style>`;
    for (let y = 0; y < grid.height; y++) {
      let run = '';
      let runFg = null;
      const flush = () => {
        if (!run.trim() && !runFg) { run = ''; return; }
        const color = runFg || '#999999';
        out += `<text x="0" y="${(y + 1) * ch - 3}" fill="${color}">${AA.utils.escapeHtml(run)}</text>`;
        run = '';
      };
      // need x offset per run — track column
      let col = 0;
      let runStart = 0;
      for (let x = 0; x < grid.width; x++) {
        const i = y * grid.width + x;
        const fg = grid.fg[i];
        const ch2 = grid.chars[i] || ' ';
        if (fg !== runFg || x === 0) {
          if (run) {
            out += `<text x="${runStart * cw}" y="${(y + 1) * ch - 3}" fill="${runFg || '#999999'}">${AA.utils.escapeHtml(run)}</text>`;
          }
          runFg = fg;
          run = ch2;
          runStart = x;
        } else {
          run += ch2;
        }
      }
      if (run) {
        out += `<text x="${runStart * cw}" y="${(y + 1) * ch - 3}" fill="${runFg || '#999999'}">${AA.utils.escapeHtml(run)}</text>`;
      }
    }
    out += '</svg>';
    return out;
  }

  /** Render grid to canvas at scale (bg optional) */
  function gridToCanvas(grid, opts) {
    opts = opts || {};
    const scale = opts.scale || 2;
    const cw = (opts.cellW || 9) * scale;
    const ch = (opts.cellH || 15) * scale;
    const fs = (opts.fontSize || 14) * scale;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(grid.width * cw));
    canvas.height = Math.max(1, Math.round(grid.height * ch));
    const ctx = canvas.getContext('2d');
    if (opts.background && opts.background !== 'transparent') {
      ctx.fillStyle = opts.background;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.font = `${fs}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
    ctx.textBaseline = 'top';
    for (let y = 0; y < grid.height; y++) {
      for (let x = 0; x < grid.width; x++) {
        const i = y * grid.width + x;
        const ch2 = grid.chars[i];
        if (!ch2 || ch2 === ' ') continue;
        ctx.fillStyle = grid.fg[i] || '#ffffff';
        ctx.fillText(ch2, x * cw, y * ch);
      }
    }
    return canvas;
  }

  function gridToJSON(doc) {
    return AA.io.projectToJSON(doc);
  }

  /** Copy as plain text */
  async function copyText(grid) {
    const text = gridToText(grid, { trimEnd: false });
    return AA.utils.copyText(text);
  }

  async function copyHTML(grid) {
    const html = gridToHTML(grid, 'ASCII art');
    try {
      if (navigator.clipboard && window.ClipboardItem) {
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/html': new Blob([html], { type: 'text/html' }),
            'text/plain': new Blob([gridToText(grid)], { type: 'text/plain' })
          })
        ]);
        return true;
      }
    } catch (e) { /* fall through */ }
    return AA.utils.copyText(gridToText(grid, { trimEnd: false }));
  }

  async function copyPNG(grid, opts) {
    const canvas = gridToCanvas(grid, opts || {});
    return new Promise((resolve) => {
      canvas.toBlob((blob) => {
        if (!blob) return resolve(false);
        try {
          navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
            .then(() => resolve(true))
            .catch(() => resolve(false));
        } catch (e) {
          resolve(false);
        }
      }, 'image/png');
    });
  }

  function downloadBlob(blob, name) {
    AA.utils.download(blob, name);
  }

  function exportFile(fmt, doc, opts) {
    opts = opts || {};
    const grid = opts.selectionOnly && AA.state.selection && !AA.selection.isEmpty(AA.state.selection)
      ? extractSelectionGrid(doc)
      : flattenToGrid(doc);
    const base = AA.utils.safeFilename(doc.name, 'ascii-art');
    const m = AA.renderer.metrics();

    switch (fmt) {
      case 'txt':
        downloadBlob(new Blob([gridToText(grid, { trimEnd: false })], { type: 'text/plain' }), base + '.txt');
        return 'txt';
      case 'ansi':
        downloadBlob(new Blob([gridToANSI(grid)], { type: 'application/x-ansi' }), base + '.ansi.txt');
        return 'ansi';
      case 'html':
        downloadBlob(new Blob([gridToHTML(grid, doc.name)], { type: 'text/html' }), base + '.html');
        return 'html';
      case 'svg':
        downloadBlob(new Blob([gridToSVG(grid, { cellW: m.cellW, cellH: m.cellH, fontSize: AA.state.settings.fontSize })], { type: 'image/svg+xml' }), base + '.svg');
        return 'svg';
      case 'png': {
        const canvas = gridToCanvas(grid, {
          scale: opts.scale || 2,
          cellW: m.cellW,
          cellH: m.cellH,
          fontSize: AA.state.settings.fontSize,
          background: opts.background || 'transparent'
        });
        canvas.toBlob((blob) => {
          if (blob) downloadBlob(blob, base + '.png');
        }, 'image/png');
        return 'png';
      }
      case 'json':
        downloadBlob(new Blob([gridToJSON(doc)], { type: 'application/json' }), base + '.aa.json');
        return 'json';
      default:
        return null;
    }
  }

  function extractSelectionGrid(doc) {
    const sel = AA.state.selection;
    const layer = AA.doc.activeLayer(doc);
    if (!sel || !layer || layer.type !== 'ascii') return flattenToGrid(doc);
    const indices = AA.selection.indices(sel, doc.width, doc.height);
    if (!indices.length) return flattenToGrid(doc);
    const b = sel.mask
      ? AA.selection.boundsFromMask(sel.mask, doc.width, doc.height)
      : { x: sel.x, y: sel.y, w: sel.w, h: sel.h };
    const grid = { width: b.w, height: b.h, chars: new Array(b.w * b.h).fill(' '), fg: new Array(b.w * b.h).fill(null), bg: new Array(b.w * b.h).fill(null) };
    for (let y = 0; y < b.h; y++) {
      for (let x = 0; x < b.w; x++) {
        const si = (b.y + y) * doc.width + (b.x + x);
        if (sel.mask && !sel.mask[si]) continue;
        const di = y * b.w + x;
        grid.chars[di] = layer.chars[si];
        grid.fg[di] = layer.fg[si];
        grid.bg[di] = layer.bg[si];
      }
    }
    return grid;
  }

  AA.io = Object.assign(AA.io || {}, {
    flattenToGrid,
    gridToText,
    gridToANSI,
    gridToHTML,
    gridToSVG,
    gridToCanvas,
    exportFile,
    copyText,
    copyHTML,
    copyPNG,
    extractSelectionGrid
  });
})(window.AA);
