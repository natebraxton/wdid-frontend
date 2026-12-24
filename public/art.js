// "I drew it": people draw in their own app or on paper, then put the picture up on that day's
// flyer (file picker, drag and drop, or paste). It shows on the flyer, on the older flyers wall and
// in the archive, and makes a share image.
//
// Pictures are resized in the browser and kept in IndexedDB on this device. Nothing is uploaded.
//   db "wdid", store "art", key "2026-12-21" -> { full, thumb, w, h }
// (JPEG bytes as ArrayBuffers: Safari private windows refuse to store Blobs)
(function () {
  const { setPoster, measure, LINE } = window.WDIDPoster;
  const PAPER = '#FBFBF7';
  const MAX = 1800;
  const track = (name, extra) => { if (window.gtag) gtag('event', name, extra || {}); };
  const say = (text, ms) => window.WDIDToast && window.WDIDToast(text, ms);
  const canShareFiles = (() => {
    try { return !!navigator.canShare && navigator.canShare({ files: [new File(['x'], 'a.png', { type: 'image/png' })] }); }
    catch (e) { return false; }
  })();

  // ============================================
  // STORAGE
  // ============================================

  let opening;
  function db() {
    return opening || (opening = new Promise((ok, no) => {
      const r = indexedDB.open('wdid', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('art');
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
    }));
  }
  async function store(mode, use) {
    const tx = (await db()).transaction('art', mode);
    const request = use(tx.objectStore('art'));
    return new Promise((ok, no) => {
      tx.oncomplete = () => ok(request.result);
      tx.onerror = tx.onabort = () => no(tx.error);
    });
  }
  const jpeg = bytes => new Blob([bytes], { type: 'image/jpeg' });
  const getArt = date => store('readonly', s => s.get(date))
    .then(a => a ? { ...a, full: jpeg(a.full), thumb: jpeg(a.thumb) } : null, () => null);
  async function putArt(date, art) {
    const [full, thumb] = await Promise.all([art.full.arrayBuffer(), art.thumb.arrayBuffer()]);
    return store('readwrite', s => s.put({ w: art.w, h: art.h, full, thumb }, date));
  }
  const dropArt = date => store('readwrite', s => s.delete(date));
  const drawnDates = () => store('readonly', s => s.getAllKeys()).then(k => new Set(k), () => new Set());

  // Length of the unbroken run of days this date belongs to
  async function runFrom(date) {
    const drawn = await drawnDates();
    const count = step => {
      const d = new Date(date + 'T12:00:00Z');
      let n = 0;
      for (d.setUTCDate(d.getUTCDate() + step); drawn.has(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() + step)) n++;
      return n;
    };
    return 1 + count(-1) + count(1);
  }

  // ============================================
  // PICTURES
  // ============================================

  const image = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('Not a readable image')); i.src = src; });
  async function blobImage(blob) {
    const url = URL.createObjectURL(blob);
    try { return await image(url); } finally { URL.revokeObjectURL(url); }
  }
  const toBlob = (canvas, type, q) => new Promise((ok, no) => canvas.toBlob(b => b ? ok(b) : no(new Error('No image')), type, q));

  function resized(img, max) {
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k));
    c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const x = c.getContext('2d');
    x.fillStyle = PAPER;                      // see-through PNGs sit on the paper
    x.fillRect(0, 0, c.width, c.height);
    x.imageSmoothingQuality = 'high';
    x.drawImage(img, 0, 0, c.width, c.height);
    return c;
  }

  async function prepare(file) {
    const img = await blobImage(file);
    if (!img.naturalWidth) throw new Error('Not a readable image');
    const full = resized(img, MAX), thumb = resized(img, 640);
    return { full: await toBlob(full, 'image/jpeg', 0.9), thumb: await toBlob(thumb, 'image/jpeg', 0.85), w: full.width, h: full.height };
  }

  // ============================================
  // POSTER TYPE
  // ============================================

  function fitType(poster) {
    const box = poster.querySelector('.type');
    const h1 = box.querySelector('h1');
    if (!box.clientWidth || !box.clientHeight) return;
    const lines = setPoster(poster.dataset.prompt, box.clientHeight / box.clientWidth);
    const sig = lines.map(l => l.text + l.k).join('|');
    if (h1.dataset.sig !== sig) {
      h1.dataset.sig = sig;
      h1.replaceChildren(...lines.map((l, i) => {
        const s = document.createElement('span');
        s.className = 'line';
        s.style.setProperty('--k', l.k);
        s.style.setProperty('--i', i);
        for (const word of l.text.split(' ')) {       // each word can be tapped (refs.js)
          const w = document.createElement('span');
          w.className = 'w'; w.textContent = word;
          s.append(w, ' ');
        }
        return s;
      }));
    }
    // Size of the prompt once it's tucked into the corner beside the drawing
    const small = box.clientWidth < 500 ? 112 : 260;
    const width = Math.max(...lines.map(l => l.k * measure(l.text))) * box.clientWidth;
    const height = lines.reduce((h, l) => h + l.k * LINE, 0) * box.clientWidth;
    h1.style.setProperty('--tuck', Math.min(0.6, small / width, 118 / height).toFixed(3));
  }

  // ============================================
  // THE POSTER
  // ============================================

  let active = null;     // the poster on screen, for drops and pastes

  function initPoster(poster) {
    if (poster.dataset.ready) return;
    poster.dataset.ready = '1';
    const date = poster.dataset.date;
    const picker = poster.querySelector('.art-file');
    const drew = poster.querySelector('.drew-btn');
    const frame = poster.querySelector('.art');
    const img = frame.querySelector('img');
    let art = null, url = null, busy = false;
    // No picture sharing here (most desktops): saving is the main button instead
    if (!canShareFiles) poster.querySelector('.save-art').className = 'big-btn save-art';

    function show(next) {
      art = next || null;
      if (url) URL.revokeObjectURL(url);
      url = art ? URL.createObjectURL(art.full) : null;
      if (art) {
        img.src = url; img.width = art.w; img.height = art.h;
        img.alt = `Your drawing of ${poster.dataset.prompt}`;
      } else img.removeAttribute('src');
      frame.hidden = !art;
      poster.classList.toggle('is-drawn', !!art);
      poster.querySelectorAll('[data-when]').forEach(el => {
        el.hidden = el.dataset.when !== (art ? 'drawn' : 'idle') || (el.matches('.share-art') && !canShareFiles);
      });
    }

    async function add(file) {
      if (!file || busy) return;
      busy = true;
      poster.classList.add('is-busy');
      try {
        const next = await prepare(file);
        let kept = true;
        try { await putArt(date, next); } catch (e) { kept = false; }
        if (!poster.isConnected) return;
        const swapped = !!art;
        show(next);
        frame.classList.remove('land'); void frame.offsetWidth; frame.classList.add('land');
        const run = kept ? await runFrom(date) : 0;
        say(!kept ? 'It’s up, but this browser won’t keep it. Save the image before you go.'
          : swapped ? 'Swapped!' : run > 1 ? `It’s up! That’s ${run} days in a row.` : 'It’s up! Come back tomorrow for the next one.', 4000);
        track('art_add', { prompt_date: date, run });
        if (kept && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
        markMinis(document);
        poster.querySelector(canShareFiles ? '.share-art' : '.save-art').focus({ preventScroll: true });
      } catch (e) {
        say('We couldn’t open that file. Try a JPG or PNG.', 5000);
      } finally {
        busy = false;
        poster.classList.remove('is-busy');
      }
    }

    poster.addEventListener('click', async e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.matches('.drew-btn, .swap-art')) picker.click();
      else if (b.matches('.save-art')) saveImage(poster, art);
      else if (b.matches('.share-art')) shareImage(poster, art);
      else if (b.matches('.remove-art')) {
        try { await dropArt(date); } catch (err) { return say('Couldn’t take it down. Try again.'); }
        const old = art;
        show(null);
        markMinis(document);
        drew.focus({ preventScroll: true });
        say('Taken down.');
        track('art_remove', { prompt_date: date, had: !!old });
      }
    });
    picker.addEventListener('change', () => { add(picker.files[0]); picker.value = ''; });

    fitType(poster);
    show(null);
    active = { poster, add };
    getArt(date).then(saved => { if (saved && !art && poster.isConnected) show(saved); });
    const ro = new ResizeObserver(() => poster.isConnected ? fitType(poster) : ro.disconnect());
    ro.observe(poster.querySelector('.type'));
  }

  // Drop a file anywhere on the page, or paste one
  const target = () => active && active.poster.isConnected ? active : null;
  const hasFile = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  let over = 0;
  const lift = on => { const t = target(); if (t) t.poster.classList.toggle('is-over', on); };
  addEventListener('dragenter', e => { if (hasFile(e) && target()) { over++; lift(true); } });
  addEventListener('dragleave', e => { if (hasFile(e) && target() && --over <= 0) { over = 0; lift(false); } });
  addEventListener('dragover', e => { if (hasFile(e) && target()) e.preventDefault(); });
  addEventListener('drop', e => {
    if (!hasFile(e) || !target()) return;
    e.preventDefault();
    over = 0; lift(false);
    scrollTo({ top: 0, behavior: 'smooth' });
    target().add(e.dataTransfer.files[0]);
  });
  addEventListener('paste', e => {
    if (!target() || e.target.closest && e.target.closest('input, textarea')) return;
    const file = [...(e.clipboardData ? e.clipboardData.files : [])].find(f => f.type.startsWith('image/'));
    if (file) { e.preventDefault(); target().add(file); }
  });

  // ============================================
  // FLYERS YOU'VE DRAWN (home wall and archive)
  // ============================================

  async function markMinis(scope) {
    const minis = [...scope.querySelectorAll('.mini[data-date]')];
    if (!minis.length) return;
    const drawn = await drawnDates();
    let mine = 0;
    await Promise.all(minis.map(async mini => {
      const art = drawn.has(mini.dataset.date) ? await getArt(mini.dataset.date) : null;
      const old = mini.querySelector('img');
      if (old) { URL.revokeObjectURL(old.src); old.remove(); }
      mini.classList.toggle('mine', !!art);
      if (!art) return;
      mine++;
      const i = new Image();
      i.src = URL.createObjectURL(art.thumb);
      i.alt = 'Your drawing';
      i.dataset.clarityMask = 'true';
      mini.prepend(i);
    }));
    const tally = scope.querySelector('.tally');
    if (!tally) return;
    tally.dataset.empty = tally.dataset.empty || tally.textContent;
    tally.textContent = !mine ? tally.dataset.empty
      : mine === minis.length ? 'You drew every one of these!' : `You’ve drawn ${mine} of these ${minis.length}.`;
  }

  // ============================================
  // SHARE IMAGE (1080 x 1350)
  // ============================================

  async function render(poster, art) {
    const style = getComputedStyle(poster);
    const [texture, logo, picture] = await Promise.all([image('/youtube-background.webp'), image('/wdid-logo.png'), blobImage(art.full),
      document.fonts.load('800 80px Allo'), document.fonts.load('30px "Permanent Marker"')]);
    const c = document.createElement('canvas');
    c.width = 1080; c.height = 1350;
    const x = c.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.fillStyle = style.getPropertyValue('--c').trim(); x.fillRect(0, 0, 1080, 1350);
    const k = Math.max(1080 / texture.width, 1350 / texture.height);
    x.drawImage(texture, 0, 0, texture.width * k, texture.height * k);
    x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(50, 58, 996, 1254);
    x.fillStyle = PAPER; x.fillRect(42, 46, 996, 1254);

    // The prompt, short and wide so the drawing gets the room
    const L = 84, W = 912;
    let y = 82;
    x.fillStyle = style.getPropertyValue('--shade').trim();
    for (const l of setPoster(poster.dataset.prompt, 0.18)) {
      const size = l.k * W;
      x.font = `800 ${size}px Allo`;
      if ('letterSpacing' in x) x.letterSpacing = `${-0.025 * size}px`;
      x.fillText(l.text, L, y + size * 0.78);
      y += size * LINE;
    }
    if ('letterSpacing' in x) x.letterSpacing = '0px';

    const top = y + 26, H = 1204 - top;
    const s = Math.min(W / picture.naturalWidth, H / picture.naturalHeight);
    const w = picture.naturalWidth * s, h = picture.naturalHeight * s;
    x.drawImage(picture, L + (W - w) / 2, top + (H - h) / 2, w, h);

    x.font = '700 28px Allo'; x.fillStyle = '#2e2e2e';
    x.fillText(poster.dataset.hashtag, L, 1262);
    const lw = 230, lh = lw * logo.height / logo.width;
    x.drawImage(logo, L + W - lw, 1252 - lh / 2, lw, lh);
    return toBlob(c, 'image/png');
  }

  const fileName = poster => `${poster.dataset.hashtag.replace('#', '')}.png`;

  async function saveImage(poster, art) {
    try {
      const url = URL.createObjectURL(await render(poster, art));
      const a = document.createElement('a');
      a.href = url; a.download = fileName(poster);
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      track('art_save', { prompt_date: poster.dataset.date });
    } catch (e) { say('Couldn’t make the image. Try again.'); }
  }

  async function shareImage(poster, art) {
    try {
      const file = new File([await render(poster, art)], fileName(poster), { type: 'image/png' });
      await navigator.share({ files: [file], text: `${poster.dataset.prompt} ${poster.dataset.hashtag}` });
      track('art_share', { prompt_date: poster.dataset.date });
    } catch (e) { if (e.name !== 'AbortError') say('Couldn’t share it. Use Save image instead.'); }
  }

  window.WDIDArt = {
    fitType,
    init(wall) {
      wall.querySelectorAll('.poster[data-date]').forEach(initPoster);
      wall.querySelectorAll('.poster.idea').forEach(fitType);
      markMinis(wall);
    }
  };
})();
