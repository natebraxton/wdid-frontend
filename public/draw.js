// Draw on the flyer. Today's poster is also the paper: drag on it (or press "Draw it here"), the
// prompt tucks into the corner and the tear-off tabs swap for a tray of markers. "Pin it up" keeps
// the drawing on this device (localStorage, never uploaded), on that day's flyer all over the site.
//
// Drawings are stored as strokes, not pixels, so they resize, replay and export cleanly:
//   wdid:art:2026-12-21 -> { w, h, strokes: [{ c, s, e, p: [x, y, width, ...] }] }
(function () {
  const KEY = 'wdid:art:';
  const PAPER = '#FBFBF7';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const setPoster = window.WDIDPoster.setPoster;
  const track = (name, extra) => { if (window.gtag) gtag('event', name, extra || {}); };
  const say = text => window.WDIDToast && window.WDIDToast(text);

  // ============================================
  // SAVED DRAWINGS
  // ============================================

  function load(date) {
    try {
      const art = JSON.parse(localStorage.getItem(KEY + date));
      return art && art.strokes && art.strokes.length ? art : null;
    } catch (e) { return null; }
  }
  function save(date, art) {
    try {
      if (art && art.strokes.length) localStorage.setItem(KEY + date, JSON.stringify(art));
      else localStorage.removeItem(KEY + date);
      return true;
    } catch (e) { return false; }
  }
  // Prompts drawn in a row, counting back from a date
  function runFrom(date) {
    let n = 0;
    const d = new Date(date + 'T12:00:00Z');
    while (load(d.toISOString().slice(0, 10))) { n++; d.setUTCDate(d.getUTCDate() - 1); }
    return n;
  }

  // ============================================
  // INK
  // ============================================

  function segment(ctx, s, i) {
    const p = s.p, at = k => [p[k * 3], p[k * 3 + 1], p[k * 3 + 2]];
    const n = p.length / 3;
    ctx.globalCompositeOperation = s.e ? 'destination-out' : 'source-over';
    ctx.strokeStyle = ctx.fillStyle = s.c;
    ctx.lineCap = ctx.lineJoin = 'round';
    const b = at(i);
    if (i === 0) {
      ctx.beginPath(); ctx.arc(b[0], b[1], s.s * b[2] / 2, 0, 7); ctx.fill();
      return;
    }
    const a = at(i - 1), z = i > 1 ? at(i - 2) : a;
    ctx.lineWidth = s.s * (a[2] + b[2]) / 2;
    ctx.beginPath();
    ctx.moveTo((z[0] + a[0]) / 2, (z[1] + a[1]) / 2);
    ctx.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    if (i === n - 1) ctx.lineTo(b[0], b[1]);
    ctx.stroke();
  }

  function paint(ctx, strokes, limit = Infinity) {
    let left = limit;
    for (const s of strokes) {
      for (let i = 0; i < s.p.length / 3; i++) {
        if (left-- <= 0) return;
        segment(ctx, s, i);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function bounds(art) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const s of art.strokes) {
      if (s.e) continue;
      const r = s.s / 2;
      for (let i = 0; i < s.p.length; i += 3) {
        x0 = Math.min(x0, s.p[i] - r); x1 = Math.max(x1, s.p[i] + r);
        y0 = Math.min(y0, s.p[i + 1] - r); y1 = Math.max(y1, s.p[i + 1] + r);
      }
    }
    if (x0 === Infinity) return { x: 0, y: 0, w: art.w, h: art.h };
    return { x: x0, y: y0, w: Math.max(x1 - x0, 40), h: Math.max(y1 - y0, 40) };
  }

  // The drawing, cropped to its ink and fitted inside w x h
  function artCanvas(art, w, h) {
    const c = document.createElement('canvas');
    c.width = Math.round(w); c.height = Math.round(h);
    const ctx = c.getContext('2d');
    const b = bounds(art), k = Math.min(w / b.w, h / b.h) * 0.96;
    ctx.translate((w - b.w * k) / 2 - b.x * k, (h - b.h * k) / 2 - b.y * k);
    ctx.scale(k, k);
    paint(ctx, art.strokes);
    return c;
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
        s.textContent = l.text + ' ';
        return s;
      }));
    }
    // Size of the prompt once it's tucked into the corner
    const small = box.clientWidth < 500 ? 112 : 260;
    const width = Math.max(...lines.map(l => l.k * window.WDIDPoster.measure(l.text))) * box.clientWidth;
    const height = lines.reduce((h, l) => h + l.k * window.WDIDPoster.LINE, 0) * box.clientWidth;
    h1.style.setProperty('--tuck', Math.min(0.6, small / width, 118 / height).toFixed(3));
  }

  // ============================================
  // THE POSTER
  // ============================================

  function initPoster(poster) {
    if (poster.dataset.ready) return;
    poster.dataset.ready = '1';
    const date = poster.dataset.date;
    const sheet = poster.querySelector('.sheet');
    const canvas = poster.querySelector('.ink');
    const ctx = canvas.getContext('2d');
    const tray = poster.querySelector('.tray');
    const tabs = poster.querySelector('.tabs');
    const drawBtn = poster.querySelector('.draw-btn');
    const pinBtn = tray.querySelector('.pin-it');
    const timerBtn = tray.querySelector('.timer');

    let art = load(date) || { w: 0, h: 0, strokes: [] };
    let state = art.strokes.length ? 'drawn' : 'idle';
    let tool = { c: tray.querySelector('.marker[aria-pressed="true"]').dataset.color, s: 7, e: false };
    let stroke = null, pointer = null, replay = 0, cleared = null;
    let view = { k: 1, x: 0 };

    // ----- canvas -----
    function fitCanvas() {
      const w = sheet.clientWidth, h = sheet.clientHeight, dpr = Math.min(devicePixelRatio || 1, 2);
      if (!w || !h) return;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      if (!art.strokes.length && !stroke) { art.w = w; art.h = h; }
      view.k = Math.min(w / art.w, h / art.h);
      view.x = (w - art.w * view.k) / 2;
      ctx.setTransform(dpr * view.k, 0, 0, dpr * view.k, dpr * view.x, 0);
      redraw();
    }
    function wipe() {
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.restore();
    }
    function redraw(limit) { wipe(); paint(ctx, art.strokes, limit); }

    // The drawing draws itself again
    function playBack() {
      cancelAnimationFrame(replay);
      if (reduce.matches) return redraw();
      const total = art.strokes.reduce((n, s) => n + s.p.length / 3, 0);
      const ms = Math.min(1800, 500 + total * 2), t0 = performance.now();
      (function frame(now) {
        const f = Math.max(0, Math.min(1, (now - t0) / ms));
        redraw(f < 1 ? Math.floor(total * f) : Infinity);
        if (f < 1 && canvas.isConnected) replay = requestAnimationFrame(frame);
      })(t0);
    }

    // ----- states: idle (big type), drawing (tray), drawn (your art, tabs back) -----
    function setState(next) {
      state = next;
      poster.classList.toggle('is-drawing', next === 'drawing');
      poster.classList.toggle('is-drawn', next === 'drawn');
      tray.inert = next !== 'drawing';
      tabs.inert = next === 'drawing';
      drawBtn.querySelector('span').textContent = next === 'drawn' ? 'Keep drawing' : 'Draw it here';
      poster.querySelector('.save-img').hidden = next !== 'drawn';
      renderPin();
    }
    function renderPin() {
      pinBtn.textContent = art.strokes.length ? 'Pin it up' : 'Never mind';
      pinBtn.classList.toggle('quiet', !art.strokes.length);
      tray.querySelector('.undo').disabled = !art.strokes.length && !cleared;
      tray.querySelector('.clear').disabled = !art.strokes.length;
    }
    function start(viaButton) {
      if (state === 'drawing') return;
      cancelAnimationFrame(replay);
      redraw();
      setState('drawing');
      if (viaButton) {
        scrollTo({ top: 0, behavior: reduce.matches ? 'auto' : 'smooth' });
        tray.querySelector('.marker[aria-pressed="true"]').focus({ preventScroll: true });
      }
      track('draw_start', { prompt_date: date });
    }
    function finish() {
      if (state !== 'drawing') return;
      stopTimer();
      endStroke();
      const ok = save(date, art);
      cleared = null;
      if (!art.strokes.length) {
        setState('idle');
        fitCanvas();
      } else {
        setState('drawn');
        const run = runFrom(date);
        say(!ok ? 'This browser won’t let us keep it. Save the image instead.'
          : run > 1 ? `Pinned! That’s ${run} in a row.` : 'Pinned! It’s kept on this device.');
        track('draw_pin', { prompt_date: date, run });
        markMinis(document);
      }
      drawBtn.focus({ preventScroll: true });
    }

    // ----- strokes -----
    function toArt(e) {
      const r = canvas.getBoundingClientRect();
      return [(e.clientX - r.left - view.x) / view.k, (e.clientY - r.top) / view.k];
    }
    function addPoint(e) {
      const [x, y] = toArt(e), p = stroke.p, n = p.length;
      let w;
      if (e.pointerType === 'pen' && e.pressure) w = 0.35 + e.pressure * 1.1;
      else {
        const dist = n ? Math.hypot(x - p[n - 3], y - p[n - 2]) : 0;
        w = 1.12 - Math.min(dist / 60, 0.5);       // fast marks run thinner
      }
      if (n) {
        if (Math.hypot(x - p[n - 3], y - p[n - 2]) < 1.5) return;
        w = p[n - 1] * 0.7 + w * 0.3;
      }
      p.push(+x.toFixed(1), +y.toFixed(1), +w.toFixed(2));
      segment(ctx, stroke, p.length / 3 - 1);
    }
    function endStroke() {
      if (!stroke) return;
      const s = stroke;
      stroke = null; pointer = null;
      // A stray click on the poster isn't a drawing
      let length = 0;
      for (let i = 3; i < s.p.length; i += 3) length += Math.hypot(s.p[i] - s.p[i - 3], s.p[i + 1] - s.p[i - 2]);
      if (state !== 'drawing' && length < 14) return redraw();
      art.strokes.push(s);
      cleared = null;
      save(date, art);                               // nothing is lost if the tab closes
      if (state !== 'drawing') start(false);
      renderPin();
    }

    canvas.addEventListener('pointerdown', e => {
      if (e.button !== 0 || pointer !== null) return;
      if (state !== 'drawing' && e.pointerType === 'touch') return;   // let phones scroll
      if (state === 'drawn') return;
      e.preventDefault();
      pointer = e.pointerId;
      canvas.setPointerCapture(pointer);
      stroke = { c: tool.c, s: +(tool.s / view.k).toFixed(1), e: tool.e ? 1 : 0, p: [] };
      addPoint(e);
    });
    canvas.addEventListener('pointermove', e => {
      if (!stroke || e.pointerId !== pointer) return;
      const all = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
      (all.length ? all : [e]).forEach(addPoint);
    });
    canvas.addEventListener('pointerup', e => { if (e.pointerId === pointer) endStroke(); });
    canvas.addEventListener('pointercancel', e => { if (e.pointerId === pointer) endStroke(); });

    // ----- tray -----
    function press(group, el) {
      tray.querySelectorAll(group).forEach(b => b.setAttribute('aria-pressed', String(b === el)));
    }
    function undo() {
      if (cleared) { art.strokes = cleared; cleared = null; }
      else art.strokes.pop();
      save(date, art); redraw(); renderPin();
    }
    tray.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.matches('.marker')) { press('.marker', b); tool.e = b.dataset.color === 'erase'; if (!tool.e) tool.c = b.dataset.color; }
      else if (b.matches('.nib')) { press('.nib', b); tool.s = Number(b.dataset.size); }
      else if (b.matches('.undo')) undo();
      else if (b.matches('.clear')) { cleared = art.strokes; art.strokes = []; save(date, art); redraw(); renderPin(); say('Fresh sheet. Undo brings it back.'); }
      else if (b.matches('.timer')) nextTimer();
      else if (b.matches('.pin-it')) finish();
    });
    drawBtn.addEventListener('click', () => start(true));
    poster.querySelector('.save-img').addEventListener('click', () => saveImage(poster, art));
    poster.addEventListener('keydown', e => {
      if (state !== 'drawing') return;
      if (e.key === 'Escape') finish();
    });
    document.addEventListener('keydown', function onKey(e) {
      if (!poster.isConnected) return document.removeEventListener('keydown', onKey);
      if (state === 'drawing' && (e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); }
    });

    // ----- timer: off, 1, 5, 10 minutes -----
    const MINUTES = [0, 1, 5, 10];
    let minutes = 0, tick = 0;
    function stopTimer() { clearInterval(tick); minutes = 0; showTimer('Timer'); }
    function showTimer(text, name) {
      timerBtn.querySelector('span').textContent = text;
      timerBtn.classList.toggle('on', minutes > 0);
      timerBtn.setAttribute('aria-label', name || 'Timer off. Press to set one minute.');
    }
    function nextTimer() {
      clearInterval(tick);
      minutes = MINUTES[(MINUTES.indexOf(minutes) + 1) % MINUTES.length];
      if (!minutes) return stopTimer();
      const end = Date.now() + minutes * 60000;
      const show = () => {
        if (!poster.isConnected) return clearInterval(tick);
        const left = Math.max(0, Math.round((end - Date.now()) / 1000));
        showTimer(`${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`, `${minutes} minute timer running. Press to change it.`);
        if (!left) { stopTimer(); say('Time’s up! Pin it, or keep going.'); }
      };
      show();
      tick = setInterval(show, 250);
    }

    // ----- go -----
    fitType(poster);
    fitCanvas();
    setState(state);
    if (state === 'drawn') playBack();
    const ro = new ResizeObserver(() => {
      if (!poster.isConnected) return ro.disconnect();
      fitType(poster);
      if (!stroke) { cancelAnimationFrame(replay); fitCanvas(); }
    });
    ro.observe(sheet);
  }

  // ============================================
  // FLYERS YOU'VE DRAWN (home wall and archive)
  // ============================================

  function markMinis(scope) {
    scope.querySelectorAll('.mini[data-date]').forEach(mini => {
      const art = load(mini.dataset.date);
      const old = mini.querySelector('canvas');
      if (old) old.remove();
      mini.classList.toggle('mine', !!art);
      if (!art) return;
      const c = artCanvas(art, 528, 360);
      c.setAttribute('role', 'img');
      c.setAttribute('aria-label', 'Your drawing');
      mini.querySelector('.mini-prompt').after(c);
    });
    const tally = scope.querySelector('.tally');
    const minis = scope.querySelectorAll('.mini[data-date]');
    const mine = scope.querySelectorAll('.mini.mine').length;
    if (tally && mine) tally.textContent = mine === minis.length ? 'You drew every one of these!' : `You’ve drawn ${mine} of these ${minis.length}.`;
  }

  // ============================================
  // SAVE / SHARE THE DRAWING (1080 x 1350)
  // ============================================

  const image = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

  async function render(poster, art) {
    const style = getComputedStyle(poster);
    const wall = style.getPropertyValue('--c').trim(), shade = style.getPropertyValue('--shade').trim();
    const [texture, logo] = await Promise.all([image('/youtube-background.webp'), image('/wdid-logo.png'),
      document.fonts.load('800 80px Allo'), document.fonts.load('30px "Permanent Marker"')]);
    const c = document.createElement('canvas');
    c.width = 1080; c.height = 1350;
    const x = c.getContext('2d');
    x.fillStyle = wall; x.fillRect(0, 0, 1080, 1350);
    const k = Math.max(1080 / texture.width, 1350 / texture.height);
    x.drawImage(texture, 0, 0, texture.width * k, texture.height * k);
    x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(62, 74, 972, 1222);
    x.fillStyle = PAPER; x.fillRect(54, 62, 972, 1222);

    x.save(); x.translate(100, 112); x.rotate(-0.03);
    x.font = '32px "Permanent Marker"';
    const kick = 'I drew';
    x.fillStyle = '#F4D35E'; x.fillRect(0, 0, x.measureText(kick).width + 36, 50);
    x.fillStyle = '#2e2e2e'; x.fillText(kick, 18, 37); x.restore();

    const W = 880, lines = setPoster(poster.dataset.prompt, 0.27);
    let y = 190;
    x.fillStyle = shade; x.textBaseline = 'alphabetic';
    if ('letterSpacing' in x) x.letterSpacing = '0px';
    for (const l of lines) {
      const size = l.k * W;
      x.font = `800 ${size}px Allo`;
      if ('letterSpacing' in x) x.letterSpacing = `${-0.025 * size}px`;
      x.fillText(l.text, 100, y + size * 0.78, W);
      y += size * window.WDIDPoster.LINE;
    }
    if ('letterSpacing' in x) x.letterSpacing = '0px';
    const top = y + 24, area = 1170 - top;
    x.drawImage(artCanvas(art, W, area), 100, top);

    x.font = '700 28px Allo'; x.fillStyle = '#2e2e2e';
    x.fillText(poster.dataset.hashtag, 100, 1240);
    const lw = 250, lh = lw * logo.height / logo.width;
    x.drawImage(logo, 984 - lw, 1230 - lh / 2, lw, lh);
    return new Promise(ok => c.toBlob(ok, 'image/png'));
  }

  const fileName = poster => `${poster.dataset.hashtag.replace('#', '')}.png`;

  async function saveImage(poster, art) {
    try {
      const url = URL.createObjectURL(await render(poster, art));
      const a = document.createElement('a');
      a.href = url; a.download = fileName(poster);
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      track('draw_save', { prompt_date: poster.dataset.date });
    } catch (e) { say('Couldn’t make the image. Try again.'); }
  }

  // Share sends the picture when there is one and the device can. Otherwise wall.js shares the link.
  document.addEventListener('click', async e => {
    const b = e.target.closest('.poster .share');
    if (!b) return;
    const poster = b.closest('.poster'), art = load(poster.dataset.date);
    if (!art || !navigator.canShare || !navigator.canShare({ files: [new File([''], 'a.png', { type: 'image/png' })] })) return;
    e.stopImmediatePropagation();
    try {
      const file = new File([await render(poster, art)], fileName(poster), { type: 'image/png' });
      await navigator.share({ files: [file], text: `${poster.dataset.prompt} ${poster.dataset.hashtag}` });
    } catch (err) { if (err.name !== 'AbortError') say('Couldn’t share it. Use Save image instead.'); }
  }, true);

  window.WDIDDraw = {
    init(wall) {
      wall.querySelectorAll('.poster').forEach(initPoster);
      markMinis(wall);
    }
  };
})();
