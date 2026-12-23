/**
 * Poster setting for prompts: breaks a prompt into lines and sizes every line to the full width,
 * like a gig poster, choosing the breaks that best fill the box.
 * Shared by the server (first paint, share-size thumbnails) and the browser (/lib/poster.js),
 * which re-sets the type for the real box.
 */
(function (root) {
  // Allo 800, opsz 32: advance widths per 1000 em (measured from Allo-WDID.woff2)
  const WIDTHS = {"0":645,"1":377,"2":588,"3":594,"4":646,"5":584,"6":584,"7":553,"8":607,"9":584,"A":744,"B":626,"C":658,"D":686,"E":604,"F":571,"G":725,"H":697,"I":247,"J":553,"K":661,"L":546,"M":879,"N":706,"O":737,"P":617,"Q":737,"R":636,"S":629,"T":615,"U":678,"V":731,"W":1035,"X":712,"Y":658,"Z":619,"a":545,"b":594,"c":521,"d":594,"e":556,"f":332,"g":592,"h":578,"i":239,"j":270,"k":543,"l":239,"m":869,"n":578,"o":581,"p":594,"q":594,"r":384,"s":513,"t":337,"u":578,"v":536,"w":820,"x":523,"y":533,"z":516," ":177,"'":255,"’":219,"-":427,".":232,",":232,"!":235,"?":559,"&":675,"é":556,"è":556,"ñ":578,"ç":521};
  const TRACKING = -25;      // matches letter-spacing: -.025em in wall.css
  const LINE = 0.94;         // matches line-height in wall.css
  const MAX_LINES = 7;
  const WEAK = /^(a|an|the|of|on|to|with|in|at|and|into|from|under|by)$/i;

  // Width in em, with a little safety so a line never touches the edge
  function measure(text) {
    let w = 0;
    for (const ch of text) w += (WIDTHS[ch] || 600) + TRACKING;
    return Math.max(w / 1000, 0.5) * 1.012;
  }

  const cache = new Map();

  // ratio = box height / box width. Returns [{ text, k }], k = font size / box width.
  function setPoster(text, ratio) {
    const words = String(text || '').trim().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    ratio = Math.round(Math.max(0.12, Math.min(4, ratio || 0.45)) * 50) / 50;
    const key = ratio + '|' + words.join(' ');
    if (cache.has(key)) return cache.get(key);

    const n = words.length;
    const size = [];         // size[i][j] = font size of words i..j at full width
    for (let i = 0; i < n; i++) {
      size[i] = [];
      for (let j = i; j < n; j++) size[i][j] = 1 / measure(words.slice(i, j + 1).join(' '));
    }

    let best = null;
    (function walk(start, breaks, total, min, max, weak) {
      if (start === n) {
        const height = total * LINE;
        const fill = Math.min(height / ratio, ratio / height);
        const spread = max / min;
        const score = fill - Math.max(0, spread - 1.8) * 0.25 - weak * 0.03;
        if (!best || score > best.score) best = { score, breaks, scale: Math.min(1, ratio / height) };
        return;
      }
      if (breaks.length === MAX_LINES) return;
      for (let j = start; j < n; j++) {
        if (words.slice(start, j + 1).join('').length < 3 && n > 1) continue; // no lone "A"
        const s = size[start][j];
        walk(j + 1, breaks.concat([[start, j]]), total + s, Math.min(min, s), Math.max(max, s),
          weak + (j < n - 1 && WEAK.test(words[j]) ? 1 : 0));
      }
    })(0, [], 0, Infinity, 0, 0);

    const lines = best
      ? best.breaks.map(([a, b]) => ({ text: words.slice(a, b + 1).join(' '), k: +(size[a][b] * best.scale).toFixed(4) }))
      : [{ text: words.join(' '), k: +size[0][n - 1].toFixed(4) }];
    if (cache.size > 1000) cache.clear();
    cache.set(key, lines);
    return lines;
  }

  const api = { setPoster, measure, LINE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.WDIDPoster = api;
})(typeof window !== 'undefined' ? window : this);
