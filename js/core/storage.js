/* ASCII Art Studio — localStorage persistence (settings, palette, autosave) */
'use strict';
window.AA = window.AA || {};

(function (AA) {
  const NS = 'aa-studio:';

  const storage = {
    get(key, fallback) {
      try {
        const raw = localStorage.getItem(NS + key);
        if (raw == null) return fallback;
        return JSON.parse(raw);
      } catch (e) {
        return fallback;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem(NS + key, JSON.stringify(value));
        return true;
      } catch (e) {
        // Quota exceeded — drop autosave and retry once for small keys
        if (key !== 'autosave') {
          try { localStorage.removeItem(NS + 'autosave'); } catch (e2) {}
          try {
            localStorage.setItem(NS + key, JSON.stringify(value));
            return true;
          } catch (e3) {}
        }
        return false;
      }
    },
    remove(key) {
      try { localStorage.removeItem(NS + key); } catch (e) {}
    },
    keys() {
      try {
        return Object.keys(localStorage)
          .filter((k) => k.startsWith(NS))
          .map((k) => k.slice(NS.length));
      } catch (e) {
        return [];
      }
    }
  };

  AA.storage = storage;
})(window.AA);
