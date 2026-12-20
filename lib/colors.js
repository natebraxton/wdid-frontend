/**
 * Prompt colours. Each prompt's colour is the wall; text set in colour on the paper flyers
 * uses a darker shade of the same hue that reaches 7:1 contrast on the paper (#FBFBF7).
 * Shared by the server and the browser (served at /lib/colors.js).
 */
(function (root) {
  const PAPER = '#FBFBF7';

  // Daily colours and their dark text shades (from the round 4 design)
  const SHADES = {
    '#2563EB': '#124BC8', '#7C3AED': '#6517EA', '#DB2777': '#A41B58', '#DC2626': '#A91B1B',
    '#EA580C': '#953808', '#D97706': '#824704', '#059669': '#036245', '#0891B2': '#055D73',
    '#4F46E5': '#4036E3', '#9333EA': '#7816D2',
    // random-only colours (their walls are swapped below, but keep the shades)
    '#F59E0B': '#774C05', '#10B981': '#086244', '#06B6D4': '#035F6E',
    '#C026D3': '#8A1A98', '#E11D48': '#A3142F'
  };

  // Too light for white text on the wall: use the nearest daily colour instead
  const WALL_SWAP = { '#F59E0B': '#D97706', '#10B981': '#059669', '#06B6D4': '#0891B2' };

  function hexToRgb(hex) {
    const h = String(hex || '').replace('#', '');
    const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
    const n = parseInt(full, 16);
    if (full.length !== 6 || isNaN(n)) return null;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function rgbToHex(rgb) {
    return '#' + rgb.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();
  }

  function luminance(hex) {
    const rgb = hexToRgb(hex);
    if (!rgb) return 0;
    const [r, g, b] = rgb.map(v => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function contrast(a, b) {
    const la = luminance(a), lb = luminance(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  }

  // Darken a colour step by step until it reaches the target contrast on paper
  function darken(hex, target) {
    let rgb = hexToRgb(hex);
    if (!rgb) return '#2E2E2E';
    for (let i = 0; i < 60 && contrast(rgbToHex(rgb), PAPER) < target; i++) {
      rgb = rgb.map(v => v * 0.94);
    }
    return rgbToHex(rgb);
  }

  function normalize(hex) {
    const rgb = hexToRgb(hex);
    return rgb ? rgbToHex(rgb) : '#2563EB';
  }

  // The colour behind white text on the wall
  function wallColor(hex) {
    const c = normalize(hex);
    if (WALL_SWAP[c]) return WALL_SWAP[c];
    return contrast(c, '#FFFFFF') >= 3 ? c : darken(c, 3.5);
  }

  // Dark text shade for a colour, on paper
  function shadeFor(hex) {
    const c = normalize(hex);
    return SHADES[c] || darken(c, 7);
  }

  const api = { PAPER, SHADES, wallColor, shadeFor, contrast, darken };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.WDIDColors = api;
})(typeof window !== 'undefined' ? window : this);
