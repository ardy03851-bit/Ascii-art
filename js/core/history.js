/* ASCII Art Studio — undo/redo history (cell diffs + structural ops) */
'use strict';
window.AA = window.AA || {};

(function (AA) {
  const LIMIT = 80;

  /** Entry: { label, cellDiff?: {layerId, indices, before, after}, structural?: {undo(), redo()} } */
  const stack = [];
  let pointer = -1; // index of last applied entry

  function reset() {
    stack.length = 0;
    pointer = -1;
    AA.events.emit('history:change');
  }

  function canUndo() { return pointer >= 0; }
  function canRedo() { return pointer < stack.length - 1; }

  function applyCellDiff(entry, dir) {
    const doc = AA.state.doc;
    if (!doc) return;
    const layer = doc.layers.find((l) => l.id === entry.cellDiff.layerId);
    if (!layer) return;
    const d = entry.cellDiff;
    const src = dir === 'undo' ? d.before : d.after;
    for (let k = 0; k < d.indices.length; k++) {
      const i = d.indices[k];
      layer.chars[i] = src.chars[k];
      layer.fg[i] = src.fg[k];
      layer.bg[i] = src.bg[k];
    }
    AA.events.emit('doc:changed', { reason: 'history' });
  }

  function push(entry) {
    // drop redo tail
    if (pointer < stack.length - 1) {
      stack.length = pointer + 1;
    }
    stack.push(entry);
    if (stack.length > LIMIT) {
      stack.shift();
    }
    pointer = stack.length - 1;
    AA.events.emit('history:change');
  }

  /** Push a cell diff produced by gridops journal */
  function pushCellDiff(label, diff) {
    if (!diff || !diff.indices || !diff.indices.length) return;
    push({ label, cellDiff: diff });
  }

  function pushStructural(label, undoFn, redoFn) {
    push({ label, structural: { undo: undoFn, redo: redoFn } });
  }

  function undo() {
    if (!canUndo()) return false;
    const entry = stack[pointer];
    if (entry.cellDiff) applyCellDiff(entry, 'undo');
    if (entry.structural) entry.structural.undo();
    pointer--;
    AA.events.emit('history:change');
    AA.events.emit('doc:changed', { reason: 'undo' });
    AA.markDirty();
    return true;
  }

  function redo() {
    if (!canRedo()) return false;
    pointer++;
    const entry = stack[pointer];
    if (entry.cellDiff) applyCellDiff(entry, 'redo');
    if (entry.structural) entry.structural.redo();
    AA.events.emit('history:change');
    AA.events.emit('doc:changed', { reason: 'redo' });
    AA.markDirty();
    return true;
  }

  /** Jump to index (-1 = before first) */
  function jumpTo(idx) {
    idx = AA.utils.clamp(idx, -1, stack.length - 1);
    while (pointer > idx) undo();
    while (pointer < idx) redo();
  }

  function entries() {
    return stack.map((e, i) => ({
      label: e.label,
      index: i,
      current: i === pointer,
      future: i > pointer
    }));
  }

  AA.history = {
    reset,
    push,
    pushCellDiff,
    pushStructural,
    undo,
    redo,
    jumpTo,
    entries,
    canUndo,
    canRedo,
    get size() { return stack.length; },
    get pointer() { return pointer; }
  };
})(window.AA);
