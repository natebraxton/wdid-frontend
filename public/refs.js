// Photo references. Tap any word in the prompt and a sheet of photos slides up on the same page,
// with the prompt's other parts along the top. Tap a photo to see it big, pin the good ones.
//
// Only photos from the checked list (lib/photos.json) are ever shown; the server hands them out at
// /photos?q=<words>. The pictures themselves load from Wikimedia Commons. Edit the list with
// `npm run photos`.
(function () {
  // Doing words are only offered if they make a useful photo. "Losing" or "using" don't.
  const DOING = new Set([
    'baking', 'balancing', 'blowing bubbles', 'breakdancing', 'brushing their teeth', 'building a sandcastle', 'camping', 'carrying', 'carving', 'catching',
    'chasing', 'climbing', 'cooking', 'crossing a rope bridge', 'cuddling', 'dancing in the rain', 'decorating', 'digging up', 'doing a cannonball',
    'doing yoga', 'drawing', 'drinking hot cocoa', 'driving', 'dueling', 'eating spaghetti', 'exploring a cave', 'fishing', 'fixing',
    'floating in zero gravity', 'flying a kite', 'forging', 'getting a haircut', 'high-fiving', 'hugging', 'hula hooping', 'ice skating', 'inspecting',
    'jogging', 'juggling', 'jumping on a trampoline', 'knitting a scarf', 'laughing', 'laughing until they cry', 'launching', 'lifting weights',
    'listening to records', 'meditating', 'moonwalking', 'napping', 'opening a present', 'orbiting', 'painting', 'photographing', 'piloting',
    'playing the pipe organ at midnight', 'polishing', 'practicing karate', 'racing', 'repairing', 'riding', 'roasting', 'roller skating', 'running away',
    'sailing into a storm', 'sharpening', 'singing', 'singing opera', 'sitting', 'skateboarding', 'skipping through puddles', 'skydiving', 'sleeping',
    'sniffing', 'spacewalking', 'stargazing', 'sunbathing', 'surfing a tidal wave', 'swinging across a canyon', 'sword fighting', 'taking a bubble bath',
    'taking a selfie', 'tap dancing', 'tiptoeing', 'tossing', 'unwrapping', 'waiting for the bus', 'washing', 'watering', 'waving', 'whispering', 'wrapping'
  ]);

  const plain = w => w.toLowerCase().replace(/[’‘]/g, "'").replace(/^[^\w]+|[^\w]+$/g, '');
  const bare = s => s.trim().replace(/^(an?|the)\s+/i, '');
  const PREP = /^(in|on|at|to|with|under|behind|over|from|for|inside|near|through|beneath|down|a|an|the|of|by|and)$/i;

  // ============================================
  // WHAT CAN BE LOOKED UP
  // ============================================

  // [{ label, query, from, to }] in reading order; from/to are word positions in the prompt.
  // Describing words are left out: tapping one opens the thing it describes.
  function partsOf(text, parts) {
    const words = text.split(/\s+/).map(plain), out = [];
    const find = (phrase, start) => {
      const want = phrase.split(/\s+/).map(plain).filter(Boolean);
      for (let i = start; want.length && i + want.length <= words.length; i++) if (want.every((w, k) => words[i + k] === w)) return { from: i, to: i + want.length - 1 };
      return null;
    };
    const original = text.split(/\s+/);
    const label = (a, b) => original.slice(a, b + 1).join(' ').replace(/[.,!?]$/, '');
    const add = (a, b) => {
      while (a < b && /^(an?|the|their)$/.test(words[a])) a++;
      while (b > a && PREP.test(words[b])) b--;
      if (a <= b && words[a] && !PREP.test(words[a])) out.push({ label: label(a, b), query: words.slice(a, b + 1).join(' '), from: a, to: b });
    };
    const p = parts || {};
    const subject = p.subject && find(p.subject, 0);
    const next = subject ? subject.to + 1 : 0;
    const action = p.action && find(p.action.replace(/\{item\}.*/, ''), next);
    const item = p.item && find(p.item, action ? action.to + 1 : next);
    let scene = null;
    if (p.scene) for (let i = next, s; (s = find(p.scene, i)); i = s.from + 1) scene = s;       // the last match
    if (subject) add(subject.from, subject.to);
    // Between the subject and the action: "and a pizza slice", "who is secretly a mailbox", "in a raincoat"
    if (subject) {
      let a = next, b = (action ? action.from : scene ? scene.from : words.length) - 1;
      while (b >= a && PREP.test(words[b])) b--;
      const lead = /^(and|who|is|secretly|wearing|with|in|on|covered|wrapped|holding|carrying|riding|trailing|dripping|plugged|into|no|too|many|an?|the|bunch|of)$/;
      while (a <= b && lead.test(words[a])) a++;
      const stop = words.slice(a, b + 1).findIndex((w, i) => i > 0 && /^(on|over|tucked|that's|full|with|for|from|of|in)$/.test(w));
      if (stop > 0) b = a + stop - 1;
      if (a <= b) add(a, b);
    }
    if (action) {
      add(action.from, action.to);
      const last = out[out.length - 1];
      if (last && last.from === action.from && !DOING.has(last.query)) out.pop();
    }
    if (item) add(item.from, item.to);
    if (scene) add(scene.from, scene.to);
    if (!out.length) add(0, words.length - 1);
    return out;
  }

  // ============================================
  // GETTING PHOTOS
  // ============================================

  const found = new Map();

  function photosFor(query) {
    if (found.has(query)) return found.get(query);
    const job = fetch('/photos?' + new URLSearchParams({ q: query }), { signal: AbortSignal.timeout ? AbortSignal.timeout(9000) : undefined })
      .then(response => { if (!response.ok) throw new Error('HTTP ' + response.status); return response.json(); });
    found.set(query, job);
    job.catch(() => found.delete(query));
    return job;
  }

  // ============================================
  // THE SHEET
  // ============================================

  const el = (tag, cls, props) => Object.assign(document.createElement(tag), { className: cls || '' }, props);
  const pins = new Map();            // prompt -> photos pinned while this tab is open
  let sheet = null, now = null, back = null;

  function build() {
    sheet = el('section', 'refs');
    sheet.setAttribute('aria-label', 'Photo references');
    sheet.hidden = true;
    sheet.innerHTML = `
      <div class="refs-head">
        <div class="refs-chips" role="group" aria-label="Pick a word"></div>
        <button type="button" class="refs-close" aria-label="Close photos"><svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M3 3l14 14M17 3L3 17" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/></svg></button>
      </div>
      <p class="refs-note" role="status"></p>
      <ul class="refs-strip"></ul>
      <div class="refs-big" hidden></div>
      <p class="refs-from">Photos from <a href="https://commons.wikimedia.org" target="_blank" rel="noopener noreferrer">Wikimedia Commons</a><a class="refs-google" target="wdid-google">More on Google</a></p>`;
    document.body.append(sheet);
    sheet.querySelector('.refs-close').addEventListener('click', () => close(true));
  }
  const $ = s => sheet.querySelector(s);
  const pinned = () => pins.get(now.text) || pins.set(now.text, []).get(now.text);

  function chips() {
    const box = $('.refs-chips'), had = box.contains(document.activeElement);
    box.replaceChildren(...now.parts.map((p, i) => {
      const b = el('button', 'refs-chip', { type: 'button', textContent: p.label });
      b.setAttribute('aria-pressed', String(i === now.at));
      b.addEventListener('click', () => show(i));
      return b;
    }));
    const n = pinned().length;
    if (n) {
      const b = el('button', 'refs-chip pins', { type: 'button', textContent: `Pinned ${n}` });
      b.setAttribute('aria-pressed', String(now.at === 'pins'));
      b.addEventListener('click', () => show('pins'));
      box.append(b);
    }
    const on = box.querySelector('[aria-pressed="true"]');
    if (on) { if (had) on.focus({ preventScroll: true }); box.scrollTo({ left: on.offsetLeft - 40, behavior: 'smooth' }); }
  }

  function pinButton(photo, cls) {
    const b = el('button', cls, { type: 'button' });
    const paint = () => { const on = pinned().includes(photo); b.setAttribute('aria-pressed', String(on)); b.textContent = on ? 'Pinned' : 'Pin'; b.setAttribute('aria-label', `${on ? 'Unpin' : 'Pin'} ${photo.title}`); };
    b.addEventListener('click', () => {
      const list = pinned(), i = list.indexOf(photo);
      if (i < 0) list.push(photo); else list.splice(i, 1);
      paint();
      if (now.at === 'pins' && !now.big) show(list.length ? 'pins' : 0); else chips();
    });
    paint();
    return b;
  }

  function strip(list) {
    now.list = list;
    $('.refs-strip').replaceChildren(...list.map((photo, i) => {
      const li = el('li', 'print'), open = el('button', 'print-open', { type: 'button' });
      li.style.setProperty('--shape', photo.shape.toFixed(3));
      li.style.setProperty('--tilt', [-1.2, .8, -.5, 1.3, -.9, .4][i % 6] + 'deg');
      const img = el('img', '', { alt: photo.title, loading: i < 8 ? 'eager' : 'lazy', decoding: 'async', src: photo.thumb });
      img.addEventListener('error', () => li.remove());
      open.setAttribute('aria-label', `See it bigger: ${photo.title}`);
      open.append(img);
      open.addEventListener('click', () => enlarge(i));
      li.append(open, pinButton(photo, 'print-pin'));
      return li;
    }));
    $('.refs-strip').scrollLeft = 0;
  }

  async function show(at) {
    now.at = at; now.big = false;
    sheet.classList.remove('is-big');
    $('.refs-big').hidden = true;
    chips();
    const part = now.parts[at], note = $('.refs-note'), run = now.run = {};
    $('.refs-google').href = 'https://www.google.com/search?' + new URLSearchParams({ udm: 2, safe: 'active', q: part ? part.query : now.text });
    mark(part);
    note.textContent = '';
    if (at === 'pins') return strip(pinned().slice());
    $('.refs-strip').replaceChildren(...Array.from({ length: 8 }, (_, i) => { const li = el('li', 'print blank'); li.style.setProperty('--shape', [1.4, .8, 1.3, 1][i % 4]); return li; }));
    try {
      const list = await photosFor(part.query);
      if (!now || now.run !== run) return;   // closed, or another word was tapped
      strip(list);
      note.textContent = list.length ? '' : `No photos for “${part.label}” yet. Try More on Google.`;
      if (window.gtag) gtag('event', 'photo_reference', { word: part.query, count: list.length });
    } catch (error) {
      if (!now || now.run !== run) return;   // closed, or another word was tapped
      strip([]);
      note.textContent = 'Couldn’t load photos. Check your connection, or try More on Google.';
    }
  }

  function enlarge(i, focus = true) {
    const photo = now.list[i], box = $('.refs-big');
    now.big = true;
    const img = el('img', '', { alt: photo.title, src: photo.thumb });
    const full = new Image();
    full.onload = () => { img.src = full.src; };
    full.src = photo.big;
    const go = (label, to) => { const b = el('button', 'refs-step', { type: 'button', textContent: label, disabled: !now.list[to] }); b.addEventListener('click', () => { enlarge(to, false); const same = [...box.querySelectorAll('.refs-step')].find(x => x.textContent === label); (same.disabled ? box.querySelector('.refs-all') : same).focus({ preventScroll: true }); }); return b; };
    const all = el('button', 'refs-all', { type: 'button', textContent: 'All photos' });
    all.addEventListener('click', () => {
      now.big = false; box.hidden = true; sheet.classList.remove('is-big');
      if (now.at === 'pins') show(pinned().length ? 'pins' : 0); else strip(now.list);
      const same = $('.refs-strip').children[i];
      if (same) { same.scrollIntoView({ block: 'nearest', inline: 'center' }); same.firstChild.focus({ preventScroll: true }); }
    });
    const bar = el('div', 'refs-bar');
    bar.append(all, go('Previous', i - 1), go('Next', i + 1), pinButton(photo, 'refs-pin'));
    const credit = el('p', 'refs-credit'), link = el('a', '', { href: photo.page, target: '_blank', rel: 'noopener noreferrer', textContent: 'Source' });
    credit.append(`Photo: ${photo.by}, ${photo.license}. `, link);
    box.replaceChildren(img, credit, bar);
    box.hidden = false;
    sheet.classList.add('is-big');
    if (focus) all.focus({ preventScroll: true });
  }

  // Light up the words being looked at
  function mark(part, cls = 'looking') {
    document.querySelectorAll('.w.' + cls).forEach(w => w.classList.remove(cls));
    if (!part || !now && cls === 'looking') return;
    document.querySelectorAll('.wall h1 .w').forEach((w, i) => { if (i >= part.from && i <= part.to) w.classList.add(cls); });
  }

  const posterOf = node => node.closest('.poster[data-prompt]');
  function read(poster) {
    let parts = null;
    try { parts = JSON.parse(poster.dataset.parts || 'null'); } catch (e) { /* look it up as one phrase */ }
    return partsOf(poster.dataset.prompt, parts);
  }
  const hit = (list, i) => { const at = list.findIndex(p => i <= p.to); return at < 0 ? list.length - 1 : at; };

  function open(poster, at) {
    if (!sheet) build();
    const text = poster.dataset.prompt;
    if (!now || now.text !== text) now = { text, parts: read(poster) };
    if (sheet.hidden) back = document.activeElement;
    sheet.hidden = false;
    void sheet.offsetWidth;            // so it slides
    sheet.classList.add('is-open');
    show(Math.min(at, now.parts.length - 1));
  }
  function close(focus) {
    if (!sheet || sheet.hidden) return;
    sheet.classList.remove('is-open', 'is-big');
    if (now) now.run = null;
    now = null; mark(null);
    setTimeout(() => { if (!sheet.classList.contains('is-open')) sheet.hidden = true; }, 320);
    if (focus && back && back.isConnected) back.focus({ preventScroll: true });
  }

  // ============================================
  // TAPS
  // ============================================

  const wordAt = e => e.target.closest && e.target.closest('.poster h1 .w');
  const indexOf = w => [...w.closest('h1').querySelectorAll('.w')].indexOf(w);
  document.addEventListener('click', e => {
    const w = wordAt(e);
    if (w) { const poster = posterOf(w); return open(poster, hit(read(poster), indexOf(w))); }
    const button = e.target.closest('.refs-btn');
    if (button) { back = button; return sheet && sheet.classList.contains('is-open') ? close(true) : open(posterOf(button), 0); }
    if (e.target.closest('.throw-btn, .peel-tab')) close(false);
  });
  document.addEventListener('mouseover', e => {
    const w = wordAt(e);
    if (!w) return mark(null, 'hover');
    const list = read(posterOf(w));
    mark(list[hit(list, indexOf(w))], 'hover');
  });
  document.addEventListener('keydown', e => {
    if (!sheet || sheet.hidden || !sheet.classList.contains('is-open')) return;
    if (e.key === 'Escape') { if (now.big) $('.refs-all').click(); else close(true); }
    if (now && now.big && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      const b = sheet.querySelectorAll('.refs-step')[e.key === 'ArrowLeft' ? 0 : 1];
      if (!b.disabled) b.click();
    }
  });

  window.WDIDRefs = { close, partsOf, photosFor };
})();
