/* ASCII Art Studio — character sets & density ramps */
'use strict';
window.AA = window.AA || {};

(function (AA) {
  const SETS = [
    {
      id: 'standard',
      name: 'Standard ASCII',
      chars: Array.from(
        ' !"#$%&\'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~'
      )
    },
    {
      id: 'blocks',
      name: 'Blocks & shades',
      chars: Array.from(' ·-.:=+*xX#%@█▓▒░▀▄▌▐■□▪▫▬▲▼◆◇●○★☆')
    },
    {
      id: 'shades',
      name: 'Shade ramp',
      chars: Array.from(' ░▒▓█')
    },
    {
      id: 'dense',
      name: 'Dense ramp',
      chars: Array.from(' .:-=+*#%@')
    },
    {
      id: 'dots',
      name: 'Dots & circles',
      chars: Array.from(' ·‧∙•○●◉⬤')
    },
    {
      id: 'lines',
      name: 'Lines & angles',
      chars: Array.from(" /\\|_─│┌┐└┘├┤┬┴┼═║╔╗╚╝▲▼►◄")
    },
    {
      id: 'braille',
      name: 'Braille',
      chars: (() => {
        const out = [' '];
        for (let b = 0; b < 256; b++) {
          // skip blank & mostly-empty patterns for tidiness
          if (b === 0) continue;
          out.push(String.fromCodePoint(0x2800 + b));
        }
        return out;
      })()
    },
    {
      id: 'min',
      name: 'Minimal (-+. )',
      chars: Array.from(' -+.*#')
    },
    {
      id: 'matrix',
      name: 'Matrix',
      chars: Array.from(' 011110001110100111010001110101110')
    },
    {
      id: 'boxes',
      name: 'Box drawing',
      chars: Array.from(' ·░▒▓│║█▌▐■□▲▼◄►◆●○')
    },
    {
      id: 'emojiLite',
      name: 'Symbols',
      chars: Array.from(' +x*#oO0@♦♠♣♥★✝☮☯☢☠⚠')
    }
  ];

  // Index for quick lookup
  const byId = {};
  SETS.forEach((s) => { byId[s.id] = s; });

  /**
   * Ramps for image→ASCII (ordered dark→light or light→dark).
   * `dir: 'dark'` means first char = darkest (used when converting luminance→char)
   */
  const RAMPS = [
    { id: 'std', name: 'Standard  ( .:-=+*#%@)', ramp: ' .:-=+*#%@' },
    { id: 'stdR', name: 'Reversed  (@%#*+=-:. )', ramp: '@%#*+=-:. ' },
    { id: 'blocks', name: 'Blocks  ( .░▒▓█)', ramp: ' .░▒▓█' },
    { id: 'blocksR', name: 'Blocks reversed  (█▓▒░ .)', ramp: '█▓▒░. ' },
    { id: 'min', name: 'Minimal  ( -+*#)', ramp: ' -+*#' },
    { id: 'binary', name: 'Binary  (01)', ramp: '01' },
    { id: 'hex', name: 'Hex digits', ramp: '0123456789ABCDEF' },
    { id: 'dots', name: 'Dots  ( ·∙•●█)', ramp: ' ·∙•●█' },
    { id: 'braille', name: 'Braille density', ramp: ' ⠁⠂⠃⠄⠅⠆⠇⠈⠉⠊⠋⠌⠍⠎⠏⠐⠑⠒⠓⠔⠕⠖⠗⠘⠙⠚⠛⠜⠝⠞⠟⠠⠡⠢⠣⠤⠥⠦⠧⠨⠩⠪⠫⠬⠭⠮⠯⠰⠱⠲⠳⠴⠵⠶⠷⠸⠹⠺⠻⠼⠽⠾⠿' },
    { id: 'full', name: 'Full ASCII', ramp: '!"#$%&\'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~' },
    { id: 'punct', name: 'Punctuation', ramp: ' .,;:\'"`~^-=+_*#%&@' },
    { id: 'matrix', name: 'Matrix digits', ramp: ' 01' },
    { id: 'slash', name: 'Slashes  ( /\\|)', ramp: ' /\\|' }
  ];

  function getSet(id) {
    return byId[id] || byId.standard;
  }

  function getRamp(id) {
    return RAMPS.find((r) => r.id === id) || RAMPS[0];
  }

  AA.charsets = {
    list() {
      return SETS;
    },
    ramps() {
      return RAMPS;
    },
    get: getSet,
    getRamp,
    /** Find index of char in set (fallback 0) */
    indexOf(setId, ch) {
      const s = getSet(setId);
      const i = s.chars.indexOf(ch);
      return i < 0 ? 0 : i;
    },
    /** Next char in set (wrap) */
    next(setId, ch) {
      const s = getSet(setId);
      const i = s.chars.indexOf(ch);
      return s.chars[(i + 1) % s.chars.length] || ' ';
    },
    /** Validate/repair a user ramp string */
    sanitizeRamp(str) {
      const arr = Array.from(String(str || ''));
      return arr.length >= 2 ? arr.join('') : null;
    }
  };
})(window.AA);
