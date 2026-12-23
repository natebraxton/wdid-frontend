/**
 * titleCaseChicago(text): Chicago Manual of Style title case for WDID prompts.
 * Shared by the server (pages, share images) and the browser (served at /lib/titleCase.js).
 *
 * - Capitalises the first and last word and every major word.
 * - Lowercases articles, coordinating conjunctions and prepositions of any length
 *   (a, an, the, and, but, or, in, on, at, of, out, with, through, under...) unless first or last.
 * - Hyphenated compounds: the first part is always capitalised; later parts follow the same
 *   rule ("Glow-in-the-Dark", "Two-Headed", "Will-o'-the-Wisp").
 * - Letters after the first are left as they are, so "UFO" stays in capitals.
 *
 * Known limit: "up", "down", "off", "out" are treated as prepositions, so a verb particle
 * ("Blowing Up a Balloon") comes out lowercase ("Blowing up a Balloon").
 */
(function (root) {
  const SMALL_WORDS = new Set(`a an the and but or nor for so yet aboard about above across after against along amid among
around as at atop before behind below beneath beside besides between beyond by concerning despite down during except from
in inside into like near of off on onto opposite out outside over past per plus round since than through throughout till to
toward towards under underneath unlike until up upon via with within without o' o`.split(/\s+/));

  function capFirst(word) {
    return word.charAt(0).toUpperCase() + word.slice(1);
  }

  function caseWord(word, force) {
    if (word.includes('-')) {
      const [first, ...rest] = word.split('-');
      return [caseWord(first, true), ...rest.map(p => SMALL_WORDS.has(p.toLowerCase()) ? p.toLowerCase() : capFirst(p))].join('-');
    }
    const core = word.toLowerCase().replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, '');
    if (!force && SMALL_WORDS.has(core)) return word.toLowerCase();
    return capFirst(word);
  }

  function titleCaseChicago(text) {
    const words = String(text || '').trim().split(/\s+/).filter(Boolean);
    return words.map((w, i) => caseWord(w, i === 0 || i === words.length - 1)).join(' ');
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { titleCaseChicago };
  else root.titleCaseChicago = titleCaseChicago;
})(typeof window !== 'undefined' ? window : this);
