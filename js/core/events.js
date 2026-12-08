/* ASCII Art Studio — tiny event bus */
'use strict';
window.AA = window.AA || {};

(function (AA) {
  const map = new Map();

  AA.events = {
    on(type, fn) {
      if (!map.has(type)) map.set(type, new Set());
      map.get(type).add(fn);
      return () => AA.events.off(type, fn);
    },
    off(type, fn) {
      const s = map.get(type);
      if (s) s.delete(fn);
    },
    emit(type, payload) {
      const s = map.get(type);
      if (!s) return;
      for (const fn of Array.from(s)) {
        try {
          fn(payload);
        } catch (e) {
          console.error('[events] handler error for', type, e);
        }
      }
    }
  };
})(window.AA);
