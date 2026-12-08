/* ASCII Art Studio — toast notifications */
'use strict';
window.AA = window.AA || {};

(function (AA) {
  const ICONS = { info: '·', ok: '✓', warn: '!', err: '×' };

  function toast(message, type, ms) {
    type = type || 'info';
    ms = ms == null ? (type === 'err' ? 4200 : 2600) : ms;
    const root = document.getElementById('toast-root');
    if (!root) return;
    const el = document.createElement('div');
    el.className = 'toast ' + type;
    el.innerHTML = `<span class="t-icon">${ICONS[type] || '·'}</span><span class="t-msg"></span>`;
    el.querySelector('.t-msg').textContent = String(message);
    root.appendChild(el);
    // cap stack
    while (root.children.length > 4) root.removeChild(root.firstChild);
    setTimeout(() => {
      el.classList.add('out');
      setTimeout(() => el.remove(), 220);
    }, ms);
    return el;
  }

  AA.ui = AA.ui || {};
  AA.ui.toast = toast;
})(window.AA);
