// The ball pit under the poster on the home and random idea pages. Throw a ball at the poster and it splats,
// paint in that ball's colour covers the whole screen, then runs down to show a new prompt.
//
//   drag and let go   throw it (real physics, Matter.js)
//   tap a ball        it throws itself; "Throw one for me" does the same from the keyboard
//   tap empty floor   the balls nearby jump
//   tilt or shake     on phones the balls roll and the paint in them stays level
//
// On the home page the first throw takes today's poster down and puts the random idea poster up.
// Loaded by wall.js only where there is a pit. With reduced motion there are no balls or paint: the
// button just swaps the prompt.
(function () {
  const API_URL = window.WDID_API;
  const C = window.WDIDColors;
  const PAPER = '#FBFBF7', DARK = '#2e2e2e';
  const PALETTE = ['#2563EB', '#7C3AED', '#DB2777', '#DC2626', '#EA580C', '#D97706', '#059669', '#0891B2', '#4F46E5', '#9333EA'];
  const STEP = 1000 / 60;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const track = (name, extra) => { if (window.gtag) gtag('event', name, extra || {}); };
  const say = (t, ms) => window.WDIDToast && window.WDIDToast(t, ms);

  // ============================================
  // BALL PICTURES
  // ============================================

  // A clear ball part-filled with paint, in three layers so nothing is redrawn per frame:
  // the paint (turned by the slosh), bubbles (turned by the roll) and the shine (never turns).
  const FILLS = [-.3, -.42, -.54];                  // where the paint's surface sits, in radii
  const sprites = new Map();
  function layer(key, R, paintIt) {
    key += '|' + R;
    if (sprites.has(key)) return sprites.get(key);
    const dpr = Math.min(devicePixelRatio || 1, 2), c = document.createElement('canvas');
    c.width = c.height = Math.ceil(R * 2 * dpr);
    const g = c.getContext('2d');
    g.scale(dpr * R, dpr * R); g.translate(1, 1);   // draw in radii, from the middle
    g.beginPath(); g.arc(0, 0, 1 - 1.5 / R, 0, 7); g.clip();
    paintIt(g);
    if (sprites.size > 200) sprites.clear();
    sprites.set(key, c);
    return c;
  }
  const paintLayer = (color, fill, R) => layer(color + fill, R, g => {
    g.fillStyle = PAPER; g.fillRect(-1, -1, 2, 2);
    g.globalAlpha = .22; g.fillStyle = color; g.fillRect(-1, -1, 2, 2); g.globalAlpha = 1;
    const half = Math.sqrt(1 - fill * fill);
    g.fillStyle = color; g.fillRect(-1, fill, 2, 2);
    g.beginPath(); g.ellipse(0, fill, half, .17, 0, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,.34)'; g.fill();   // the top of the paint, seen at an angle
  });
  const bubbleLayer = R => layer('bubbles', R, g => {
    g.fillStyle = 'rgba(255,255,255,.38)';
    for (const [x, y, q] of [[.42, .3, .085], [.24, .5, .05], [-.45, .38, .06], [-.2, -.05, .045], [.1, -.45, .05]]) { g.beginPath(); g.arc(x, y, q, 0, 7); g.fill(); }
  });
  const shineLayer = R => layer('shine', R, g => {
    const round = g.createRadialGradient(-.25, -.3, .3, 0, 0, 1);
    round.addColorStop(0, 'rgba(0,0,0,0)'); round.addColorStop(.62, 'rgba(0,0,0,.03)'); round.addColorStop(1, 'rgba(0,0,0,.36)');
    g.fillStyle = round; g.fillRect(-1, -1, 2, 2);
    g.fillStyle = 'rgba(255,255,255,.9)';
    g.save(); g.rotate(-.72); g.beginPath(); g.ellipse(0, -.66, .27, .1, 0, 0, 7); g.fill(); g.restore();
    g.beginPath(); g.arc(-.72, -.17, .055, 0, 7); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = .075; g.lineCap = 'round';
    g.beginPath(); g.arc(0, 0, .77, .35, 1.15); g.stroke();
    g.strokeStyle = DARK; g.lineWidth = 3 / R; g.beginPath(); g.arc(0, 0, 1 - 1.5 / R, 0, 7); g.stroke();
  });

  // ============================================
  // PAINT
  // ============================================

  // A splat: a lumpy blob, uneven fingers with a bead of paint at each tip, and loose droplets
  function makeSplat() {
    const edge = Array.from({ length: 14 }, () => rand(.68, .9)), n = 11, turn = rand(0, 7);
    const fingers = Array.from({ length: n }, (_, i) => ({ a: turn + (i + rand(-.38, .38)) / n * Math.PI * 2, d: Math.random() < .3 ? rand(1.4, 1.85) : rand(.95, 1.3), r: rand(.06, .14), w: rand(.16, .3) }));
    const drops = Array.from({ length: 16 }, () => ({ a: rand(0, 7), d: rand(1.45, 2.5), r: Math.random() < .25 ? rand(.1, .17) : rand(.025, .08) }));
    return { edge, fingers, drops };
  }
  function drawSplat(g, s, x, y, r) {
    const n = s.edge.length, at = i => { const a = i / n * Math.PI * 2, q = s.edge[(i + n) % n] * r; return [x + Math.cos(a) * q, y + Math.sin(a) * q]; };
    g.beginPath();
    for (let i = 0; i <= n; i++) {
      const [ax, ay] = at(i), [bx, by] = at(i + 1), mx = (ax + bx) / 2, my = (ay + by) / 2;
      if (i === 0) g.moveTo(mx, my); else g.quadraticCurveTo(ax, ay, mx, my);
    }
    g.fill();
    for (const f of s.fingers) {                    // wide at the blob, thin at the neck, round at the tip
      g.save(); g.translate(x, y); g.rotate(f.a); g.scale(r, r);
      g.beginPath(); g.moveTo(.5, -f.w * 1.5); g.quadraticCurveTo(.78, -f.r * .55, f.d, -f.r * .6);
      g.lineTo(f.d, f.r * .6); g.quadraticCurveTo(.78, f.r * .55, .5, f.w * 1.5); g.fill();
      g.beginPath(); g.arc(f.d, 0, f.r, 0, 7); g.fill();
      g.restore();
    }
    for (const d of s.drops) { g.beginPath(); g.arc(x + Math.cos(d.a) * d.d * r, y + Math.sin(d.a) * d.d * r, d.r * r, 0, 7); g.fill(); }
  }

  // ============================================
  // TIME'S UP CHIME: three bubbles pop, then a little wooden tune hops up. All made here, no sound files.
  // ============================================

  function chime(ctx, at = ctx.currentTime + .05) {
    const out = ctx.createGain(); out.gain.value = .5; out.connect(ctx.destination);
    const tone = (from, to, t, peak, len) => {
      const o = ctx.createOscillator(), v = ctx.createGain();
      o.frequency.setValueAtTime(from, t); if (to !== from) o.frequency.exponentialRampToValueAtTime(to, t + len * .7);
      v.gain.setValueAtTime(.0001, t); v.gain.exponentialRampToValueAtTime(peak, t + .008); v.gain.exponentialRampToValueAtTime(.0001, t + len);
      o.connect(v); v.connect(out); o.start(t); o.stop(t + len + .02);
    };
    [[0, 280], [.13, 360], [.24, 460]].forEach(([t, f]) => tone(f, f * 2.6, at + t, .5, .1));
    [[.46, 523], [.6, 659], [.74, 784], [.95, 659], [1.09, 1047]].forEach(([t, f], i) => {
      const last = i === 4;
      tone(f, f, at + t, .55, last ? .9 : .38); tone(f * 4, f * 4, at + t, .12, .07);     // a mallet's knock
      if (last) tone(784, 784, at + t, .25, .8);
    });
    tone(420, 1300, at + 1.42, .4, .11);
  }

  const frames = (ms, fn) => new Promise(done => {
    const t0 = performance.now();
    (function f(now) { const k = clamp((now - t0) / ms, 0, 1); fn(k); if (k < 1) requestAnimationFrame(f); else done(); })(t0);
  });

  // ============================================
  // THE PAGE
  // ============================================

  function init(wall) {
    const stage = wall.querySelector('.throw-stage');
    if (!stage || stage.dataset.ready) return;
    stage.dataset.ready = '1';
    const $ = s => stage.querySelector(s);
    const idea = $('.idea'), form = $('.filters'), h1 = idea.querySelector('h1');
    let daily = $('.poster[data-date]');            // today's poster, until the first throw
    let poster = daily || idea, sheet = poster.querySelector('.sheet'), card = daily ? sheet : $('.idea-card');
    const canvas = $('.balls'), pit = $('.pit'), stains = $('.stains'), hint = $('.throw-hint');
    const live = document.getElementById('live');
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches || !window.Matter;
    stage.classList.toggle('calm', calm);
    const alive = () => stage.isConnected;

    // ----- prompts: a few fetched ahead, so a splat never waits -----
    const filters = { vibe: 'Any', critters: 'Some', stuff: 'Some', place: 'No' };
    let ready = [], batch = 0;
    async function fetchPrompt() {
      const f = { animalRarity: filters.critters, objectRarity: filters.stuff };
      if (filters.vibe !== 'Any') f.vibe = filters.vibe;
      const response = await fetch(`${API_URL}/api/random`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ includeScene: filters.place === 'Yes', filters: f }), signal: AbortSignal.timeout ? AbortSignal.timeout(6000) : undefined
      });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const { prompt, subject, action, item, scene } = await response.json();
      return { text: window.titleCaseChicago(prompt), parts: JSON.stringify({ subject, action, item, scene }) };
    }
    function stock() {
      while (ready.length < 3) {
        const p = fetchPrompt();
        p.catch(() => { ready = ready.filter(q => q !== p); });
        ready.push(p);
      }
    }
    async function nextPrompt() {
      const mine = batch;
      for (let tries = 0; tries < 3; tries++) {
        stock();
        try {
          const idea = await ready.shift();
          if (mine === batch && idea.text !== poster.dataset.prompt) return idea;
          if (mine !== batch) return nextPrompt();
        } catch (e) { if (tries === 2) throw e; }
      }
      return fetchPrompt();
    }

    // ----- the prompt on the poster -----
    let now = { text: poster.dataset.prompt, parts: poster.dataset.parts, color: stage.dataset.color };
    const past = [];
    function takeDownDaily() {
      daily.remove(); daily = null;
      const under = wall.querySelector('.under');
      if (under) under.remove();                    // it's about the daily prompt
      idea.hidden = false;
      poster = idea; sheet = idea.querySelector('.sheet'); card = $('.idea-card');
      history.pushState({ wdid: true }, '', '/random');       // Back brings today's prompt back
      document.title = 'Random drawing idea | What Do I Draw?';
      const nav = wall.querySelector('.top a[href="/random"]');
      if (nav) nav.setAttribute('aria-current', 'page');
      h1.focus({ preventScroll: true });
    }
    function setPrompt(next, remember = true) {
      if (daily) { takeDownDaily(); remember = false; }
      if (remember) { past.push(now); if (past.length > 50) past.shift(); }
      now = next;
      if (window.WDIDRefs) window.WDIDRefs.close(false);
      poster.dataset.prompt = next.text;
      poster.dataset.parts = next.parts;
      wall.style.setProperty('--c', C.wallColor(next.color));
      wall.style.setProperty('--shade', C.shadeFor(next.color));
      document.body.style.backgroundColor = C.wallColor(next.color);
      window.WDIDArt.fitType(poster);
      idea.querySelector('.share').dataset.shareText = `Can you draw ${next.text}? ✏️ #WDID`;
      $('.last').hidden = !past.length;
      live.textContent = `New idea: ${next.text}`;
      nextSession();
    }
    // The paint covers everything on the wall down to the floor, header too. Only the balls are in front.
    let splatting = false;
    async function splat(color, x, y) {
      splatting = true; stage.classList.add('splatting');
      hint.classList.add('gone');
      const wanted = nextPrompt();
      wanted.catch(() => {});
      const st = stage.getBoundingClientRect(), sr = sheet.getBoundingClientRect(), up = st.top - wall.getBoundingClientRect().top;
      const w = stage.clientWidth, h = stage.clientHeight + up, dpr = Math.min(devicePixelRatio || 1, 2), wet = C.wallColor(color);
      const paint = document.createElement('canvas'), g = paint.getContext('2d');
      paint.className = 'paint'; paint.setAttribute('aria-hidden', 'true');
      paint.width = w * dpr; paint.height = h * dpr; paint.style.height = h + 'px';
      g.scale(dpr, dpr); g.fillStyle = wet;
      wall.append(paint);
      card.animate([{ transform: 'none' }, { transform: 'scale(.985) rotate(.5deg)', offset: .25 }, { transform: 'none' }], { duration: 320, easing: 'ease-out' });

      // The hit, then more splats land all over, each growing until there is no wall left
      const s = makeSplat(), pop = Math.min(sheet.clientWidth, sheet.clientHeight) * .3;
      const cols = w > h ? 5 : 3, rows = w > h ? 3 : 5, cw = w / cols, ch = h / rows, reach = Math.hypot(cw, ch) * 1.5;
      const more = [];
      for (let i = 0; i < cols * rows; i++) {
        const mx = (i % cols + rand(.2, .8)) * cw, my = (Math.floor(i / cols) + rand(.2, .8)) * ch;
        more.push({ s: makeSplat(), x: mx, y: my, at: .24 + .3 * Math.hypot(mx - x, my - y - up) / Math.hypot(w, h) + rand(0, .1) });
      }
      await frames(820, k => {
        g.clearRect(0, 0, w, h);
        const hit = clamp(k / .15, 0, 1), grow = clamp((k - .3) / .7, 0, 1);
        drawSplat(g, s, x, y + up, pop * (1 - Math.pow(1 - hit, 3)) + reach * grow * grow);
        for (const m of more) if (k > m.at) {
          const t = (k - m.at) / (1 - m.at);
          drawSplat(g, m.s, m.x, m.y, reach * (.3 * (1 - Math.pow(1 - clamp(t / .3, 0, 1), 3)) + .7 * t * t));
        }
      });
      g.fillRect(0, 0, w, h);

      let next = null;
      try { next = await wanted; } catch (e) { say('Couldn’t get a new idea. Check your connection and throw another.', 4000); }
      if (!alive()) return;
      if (next) {
        setPrompt({ ...next, color });
        stain(color, s, clamp((x + st.left - sr.left) / sr.width, 0, 1), clamp((y + st.top - sr.top) / sr.height, 0, 1));
        track('random_throw', { vibe: filters.vibe });
      }

      // Then it runs down the wall and away behind the balls. Slow streaks trail behind the rest.
      const n = Math.max(9, Math.round(w / 58)), gap = w / n;
      const drips = Array.from({ length: n + 1 }, () => Math.random() < .3 ? rand(.22, .36) : rand(0, .14));
      const edge = (k, dy) => {
        const top = i => (h + 60) * Math.pow(clamp((k - drips[i]) / (1 - drips[i]), 0, 1), 1.8) - 30 + dy;
        g.beginPath(); g.moveTo(-9, top(0));
        g.lineTo(0, top(0));
        for (let i = 0; i < n; i++) { const a = top(i), b = top(i + 1), m = gap / 2; g.bezierCurveTo(i * gap + m, a, i * gap + m, b, (i + 1) * gap, b); }
        g.lineTo(w + 9, top(n));
      };
      await frames(950, k => {
        g.clearRect(0, 0, w, h);
        edge(k, 0); g.lineTo(w + 9, h + 9); g.lineTo(-9, h + 9); g.fill();
        g.globalCompositeOperation = 'source-atop';   // a wet, shiny lip along the top
        g.lineWidth = 5; g.strokeStyle = 'rgba(255,255,255,.5)'; edge(k, 9); g.stroke();
        g.lineWidth = 16; g.strokeStyle = 'rgba(0,0,0,.1)'; edge(k, 24); g.stroke();
        g.globalCompositeOperation = 'source-over';
      });
      paint.remove();
      splatting = false; stage.classList.remove('splatting');
    }

    // Every throw leaves a faint stain under the type
    const marks = [];
    function stain(color, s, x, y) { marks.push({ color: C.wallColor(color), s, x, y }); if (marks.length > 6) marks.shift(); drawStains(); }
    function drawStains() {
      const w = sheet.clientWidth, h = sheet.clientHeight, dpr = Math.min(devicePixelRatio || 1, 2);
      stains.width = w * dpr; stains.height = h * dpr;
      const layer = document.createElement('canvas'); layer.width = stains.width; layer.height = stains.height;
      const g = layer.getContext('2d'); g.scale(dpr, dpr);
      for (const m of marks) { g.fillStyle = m.color; drawSplat(g, m.s, m.x * w, m.y * h, Math.min(w, h) * .2); }
      const out = stains.getContext('2d'); out.globalAlpha = .13; out.drawImage(layer, 0, 0);
    }

    // ============================================
    // PHYSICS
    // ============================================

    let W = 0, H = 0, UP = 0, R = 30, dpr = 1, engine = null, statics = [], balls = [], held = null, leftover = 0, last = 0;
    const g = canvas.getContext('2d');
    const M = window.Matter;
    const full = () => clamp(Math.round(W * pit.clientHeight * .5 / (Math.PI * R * R)), 10, 64);
    const target = () => { const s = stage.getBoundingClientRect(), p = poster.getBoundingClientRect(); return { l: p.left - s.left, r: p.right - s.left, t: p.top - s.top, b: p.bottom - s.top }; };

    function build() {
      W = stage.clientWidth; H = stage.clientHeight; R = W < 640 ? 25 : 33; dpr = Math.min(devicePixelRatio || 1, 2);
      UP = stage.getBoundingClientRect().top - wall.getBoundingClientRect().top;    // balls fly over the header too
      canvas.width = W * dpr; canvas.height = (H + UP) * dpr; canvas.style.top = -UP + 'px'; canvas.style.height = H + UP + 'px';
      statics.forEach(s => M.Composite.remove(engine.world, s));
      const slab = (x, y, w, h, o) => M.Bodies.rectangle(x, y, w, h, { isStatic: true, collisionFilter: { category: 2 }, ...o });
      statics = [slab(W / 2, H + 100, W * 3, 200, { friction: .6 }), slab(-100, H / 2 - 900, 200, H + 2400), slab(W + 100, H / 2 - 900, 200, H + 2400)];
      M.Composite.add(engine.world, statics);
    }
    function addBall(x, y) {
      const body = M.Bodies.circle(x, y, R, { restitution: .55, friction: .06, frictionStatic: .3, frictionAir: .006, density: .0022, slop: .01 });
      M.Body.setAngle(body, rand(0, 6)); M.Body.setAngularVelocity(body, rand(-.12, .12));
      const ball = { body, color: pick(PALETTE), fill: pick(FILLS), slosh: 0, swing: 0, vx: 0, thrown: false, depth: 0 };
      M.Composite.add(engine.world, body); balls.push(ball);
      return ball;
    }
    // ----- tilt: phones report how they're held. The balls roll that way and their paint stays level -----
    let letGo = false;                              // a ball was just let go (startTilt)
    const tilt = { x: 0, y: 1, level: 0, wokeAt: 0, on: false };
    function toScreen(right, down) {                // the phone's own right and down, as the page is turned now
      const a = (window.orientation ?? (screen.orientation && screen.orientation.angle) ?? 0) * Math.PI / 180;
      return { x: right * Math.cos(a) + down * Math.sin(a), y: down * Math.cos(a) - right * Math.sin(a) };
    }
    function onTilt(e) {
      if (e.beta === null || e.gamma === null) return;                // a laptop with no sensor
      if (!alive()) return removeEventListener('deviceorientation', onTilt);
      const b = e.beta * Math.PI / 180, c = e.gamma * Math.PI / 180;
      tilt.right = Math.cos(b) * Math.sin(c); tilt.down = Math.sin(b);
      const to = toScreen(tilt.right, tilt.down);
      tilt.on = true;
      tilt.x += (to.x - tilt.x) * .3; tilt.y += (to.y - tilt.y) * .3;
      tilt.level = -clamp(Math.atan2(tilt.x, Math.max(tilt.y, .3)), -1.2, 1.2);    // lying flat, it settles
      // Down stays down, so the pit never empties over the poster. Sideways is stronger than life: a stacked pile needs a push.
      engine.gravity.x = clamp(tilt.x * 4, -2.4, 2.4);
      if (Math.abs(engine.gravity.x - tilt.wokeAt) > .04) { tilt.wokeAt = engine.gravity.x; wake(); }
    }
    // Moving the phone leaves the balls behind for a moment, so a shake throws them about
    function onMove(e) {
      const a = e.acceleration, all = e.accelerationIncludingGravity;
      if (!tilt.on || !a || a.x === null || !all || !alive()) return;
      const sign = (all.y - a.y) * tilt.down - (all.x - a.x) * tilt.right < 0 ? -1 : 1;    // iPhones report it the other way round
      const p = toScreen(a.x * sign, -a.y * sign), size = Math.hypot(p.x, p.y);
      if (size < 2) return;                         // hands are never quite still
      const k = Math.min(1, 25 / size) * .055 * clamp((e.interval || 16) / STEP, .5, 4);
      wake();
      for (const b of balls) {
        if (b.thrown || (held && held.ball === b)) continue;
        const v = b.body.velocity;
        M.Body.setVelocity(b.body, { x: clamp(v.x - p.x * k, -14, 14), y: clamp(v.y - p.y * k, -14, 14) });
      }
    }
    function listen() { addEventListener('deviceorientation', onTilt); addEventListener('devicemotion', onMove); }
    function startTilt() {
      const kinds = [window.DeviceOrientationEvent, window.DeviceMotionEvent].filter(Boolean);
      if (!kinds.length || !matchMedia('(pointer: coarse)').matches) return;
      const asks = kinds.filter(k => typeof k.requestPermission === 'function');
      if (!asks.length) return listen();
      const ask = async () => (await Promise.all(asks.map(k => k.requestPermission()))).every(r => r === 'granted');
      // Already allowed on this visit: nothing to ask. Not asked yet: Safari refuses without a tap, so it
      // asks as the first throw leaves your finger. If Safari won't take that as a tap, a button does it.
      ask().then(ok => { if (ok) listen(); }, () => {
        let btn = null;
        const stop = () => { stage.removeEventListener('touchend', onThrow); stage.removeEventListener('click', onThrow); if (btn) btn.remove(); };
        async function request() {
          let ok;
          try { ok = await ask(); } catch (e) { return addButton(); }
          stop();
          if (ok) { listen(); say('Tilt your phone!'); track('tilt_on'); }
        }
        function onThrow(e) {
          if (e.type === 'click' ? !e.target.closest('.throw-btn') : !letGo) return;
          letGo = false;
          request();
        }
        function addButton() {
          if (btn) return;
          btn = document.createElement('button');
          btn.type = 'button'; btn.className = 'tilt-btn'; btn.textContent = 'Tilt to roll';
          btn.addEventListener('click', request);
          stage.append(btn);
        }
        stage.addEventListener('touchend', onThrow);
        stage.addEventListener('click', onThrow);
      });
    }

    const wake = () => balls.forEach(b => M.Sleeping.set(b.body, false));
    function removeBall(b) { M.Composite.remove(engine.world, b.body); balls = balls.filter(x => x !== b); wake(); }
    function pour(n, over = 1100) {
      for (let i = 0; i < n; i++) setTimeout(() => { if (alive() && balls.length < full()) addBall(rand(R, W - R), -UP - R - rand(0, 80)); }, i / n * over);
    }
    // Mark a ball as thrown: it bursts partway up the poster
    function arm(b) { const t = target(); b.thrown = true; b.depth = rand(.3, .62) * (t.b - t.t); }

    // A ghost slips past other balls but still meets the walls and floor. (A sensor would not do: contacts it already has stay solid.)
    function ghost(b, on) { b.body.collisionFilter.mask = on ? 2 : 0xFFFFFFFF; }
    function disarm(b) { b.thrown = false; ghost(b, false); }

    function throwItself(b) {
      if (!b || splatting) return;
      const t = target(), p = b.body.position, steps = 30, gravity = engine.gravity.y * engine.gravity.scale * STEP * STEP;
      arm(b); wake();
      ghost(b, true);                               // slips out past its neighbours
      const tx = clamp(p.x + rand(-W * .25, W * .25), t.l + (t.r - t.l) * .2, t.r - (t.r - t.l) * .2);
      M.Body.setVelocity(b.body, { x: (tx - p.x) / steps * 1.1, y: (t.b - b.depth - p.y) / steps - gravity * steps * .56 });
      M.Body.setAngularVelocity(b.body, rand(-.25, .25));
    }

    function burst(b) {
      const { x, y } = b.body.position;
      removeBall(b);
      splat(b.color, x, y);
      pour(1, 1); setTimeout(() => pour(full() - balls.length, 500), 900);
    }

    function step() {
      // A thrown ball flies as if the phone were upright, so tilting never spoils a throw
      if (engine.gravity.x) for (const b of balls) if (b.thrown) b.body.force.x -= b.body.mass * engine.gravity.x * engine.gravity.scale;
      M.Engine.update(engine, STEP);
      const t = target();
      for (const b of [...balls]) {
        const p = b.body.position, v = b.body.velocity;
        // the paint inside lags behind the ball, then rocks level again
        b.swing += clamp(v.x - b.vx, -5, 5) * .035 + clamp(b.body.angularVelocity, -.4, .4) * .06 - (b.slosh - tilt.level) * .035;
        b.swing *= .93; b.slosh = clamp(b.slosh + b.swing, tilt.level - 1.2, tilt.level + 1.2); b.vx = v.x;
        if (p.y > H + 300 || p.x < -300 || p.x > W + 300) { disarm(b); M.Body.setPosition(b.body, { x: rand(R, W - R), y: -UP - R }); M.Body.setVelocity(b.body, { x: 0, y: 0 }); }
        if (!b.thrown || (held && held.ball === b)) continue;
        // Pressure from the pile can steal speed as a ball leaves it: keep enough to reach the poster
        if (b.body.collisionFilter.mask === 2 && v.y < 0 && p.y > t.b - R) {
          const need = -Math.sqrt(2 * engine.gravity.y * engine.gravity.scale * STEP * STEP * (p.y - t.b + R * 3));
          if (v.y > need) M.Body.setVelocity(b.body, { x: v.x, y: need });
        }
        const inside = p.x > t.l && p.x < t.r && p.y < t.b - R * .5 && p.y > t.t;
        if (inside && !splatting && (p.y < t.b - b.depth || v.y > -2.5)) { burst(b); break; }
        if (v.y > 1 && !inside && p.y > t.t) disarm(b);
      }
    }

    function draw() {
      g.setTransform(dpr, 0, 0, dpr, 0, UP * dpr); g.clearRect(0, -UP, W, H + UP);
      for (const b of balls) {
        const p = b.body.position, up = clamp((H - R - p.y) / H, 0, 1);
        g.fillStyle = `rgba(0,0,0,${.22 - up * .1})`; g.beginPath(); g.arc(p.x + 3 + up * 14, p.y + 5 + up * 22, R, 0, 7); g.fill();
      }
      for (const b of balls) {
        const p = b.body.position;
        const put = (img, turn) => { g.save(); g.rotate(turn); g.drawImage(img, -R, -R, R * 2, R * 2); g.restore(); };
        g.save(); g.translate(p.x, p.y);
        put(paintLayer(b.color, b.fill, R), b.slosh); put(bubbleLayer(R), b.body.angle); put(shineLayer(R), 0);
        g.restore();
      }
    }
    function loop(t) {
      if (!alive()) { M.Engine.clear(engine); return; }
      requestAnimationFrame(loop);
      leftover = Math.min(leftover + t - (last || t), STEP * 4); last = t;
      const moving = held || balls.some(b => !b.body.isSleeping || Math.abs(b.slosh - tilt.level) + Math.abs(b.swing) > .02);
      while (leftover >= STEP) { if (moving) step(); leftover -= STEP; }
      if (moving) draw();
    }

    // ----- hands -----
    const point = e => { const r = stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    function ballAt(p, slack) {
      let best = null, d = R + slack;
      for (const b of balls) { const q = Math.hypot(b.body.position.x - p.x, b.body.position.y - p.y); if (q < d) { d = q; best = b; } }
      return best;
    }
    function hands() {
      stage.addEventListener('pointerdown', e => {
        const p = point(e), onHint = !!e.target.closest('a.throw-hint');    // a ball piled up over the hint can still be grabbed
        if (e.button !== 0 || held || peel.open || (onHint ? !ballAt(p, 0) : e.target.closest('button, a, input, label, .dog-ear, dialog'))) return;
        const b = ballAt(p, onHint ? 0 : e.pointerType === 'touch' ? 12 : 5);
        if (!b) {
          if (e.target !== pit) return;
          wake();                                   // a stomp on the floor
          for (const o of balls) { const q = o.body.position, d = Math.hypot(q.x - p.x, q.y - p.y); if (d < 260) M.Body.setVelocity(o.body, { x: (q.x - p.x) / 22, y: -(1 - d / 260) * 13 - 2 }); }
          return;
        }
        e.preventDefault();
        stage.setPointerCapture(e.pointerId);
        wake(); disarm(b);
        const rope = M.Constraint.create({ pointA: p, bodyB: b.body, pointB: { x: 0, y: 0 }, length: 0, stiffness: .3, damping: .15 });
        M.Composite.add(engine.world, rope);
        held = { id: e.pointerId, ball: b, rope, t0: e.timeStamp, from: p, trail: [[e.timeStamp, p.x, p.y]] };   // the event's own time, so a slow frame can't spoil a throw
        stage.classList.add('holding');
      });
      // Outside the pit a drag would scroll the page: not while it's holding a ball
      stage.addEventListener('touchmove', e => { if (held && e.cancelable) e.preventDefault(); }, { passive: false });
      stage.addEventListener('dragstart', e => { if (held) e.preventDefault(); });      // the hint is a link
      stage.addEventListener('pointermove', e => {
        if (!held) { if (e.pointerType === 'mouse') stage.classList.toggle('can-grab', !!ballAt(point(e), 5)); return; }
        if (e.pointerId !== held.id) return;
        const p = point(e);
        held.rope.pointA = { x: clamp(p.x, R, W - R), y: Math.min(p.y, H - R) };
        held.trail.push([e.timeStamp, p.x, p.y]); if (held.trail.length > 12) held.trail.shift();
      });
      const drop = e => {
        if (!held || e.pointerId !== held.id) return;
        const h = held, p = point(e), t = e.timeStamp; held = null;
        M.Composite.remove(engine.world, h.rope); stage.classList.remove('holding');
        letGo = e.type === 'pointerup';
        if (e.type === 'pointercancel') return;
        if (Math.hypot(p.x - h.from.x, p.y - h.from.y) < 10 && t - h.t0 < 350) return throwItself(h.ball);
        // It leaves with the speed of the last ~100ms of the hand. The short gap between the last
        // move and letting go doesn't count, but a real pause means a drop, not a throw.
        const z = h.trail[h.trail.length - 1], a = h.trail.find(q => z[0] - q[0] < 100), ms = Math.max(16, z[0] - a[0]), paused = t - z[0] > 90;
        let vx = paused ? 0 : (z[1] - a[1]) / ms * STEP, vy = paused ? 0 : (z[2] - a[2]) / ms * STEP;
        const k = Math.min(1, 38 / (Math.hypot(vx, vy) || 1)); vx *= k; vy *= k;
        const q = target(), at = h.ball.body.position;
        if (vy < -1.5 && at.y > q.b) {                // a real upward throw always has the legs to get there
          const gravity = engine.gravity.y * engine.gravity.scale * STEP * STEP;
          vy = Math.min(vy, -Math.sqrt(2 * gravity * (at.y - q.b + R * 3)) * 1.12);
        }
        M.Body.setVelocity(h.ball.body, { x: vx, y: vy });
        const over = at.x > q.l && at.x < q.r && at.y > q.t && at.y < q.b - R;
        if (vy < -1.5 || over) arm(h.ball);
        if (vy < -1.5) ghost(h.ball, true);           // so its neighbours can't knock it off course
        if (over && Math.hypot(vx, vy) < 3 && !splatting) burst(h.ball);    // or just press it on
      };
      stage.addEventListener('pointerup', drop);
      stage.addEventListener('pointercancel', drop);
    }

    // ============================================
    // BUTTONS
    // ============================================

    async function plainSwap() {
      try { setPrompt({ ...await nextPrompt(), color: pick(PALETTE.filter(c => c !== now.color)) }); hint.classList.add('gone'); }
      catch (e) { say('Couldn’t get a new idea. Try again.'); }
    }
    if (calm && hint.matches('a')) hint.textContent = 'Get a random idea';
    stage.querySelectorAll('.throw-btn').forEach(b => b.addEventListener('click', e => {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;       // the home page's is a link to /random
      e.preventDefault();
      throwOne();
    }));
    function throwOne() {
      if (calm) return plainSwap();
      if (splatting || peel.open || balls.some(b => b.thrown)) return;
      const t = target(), pile = balls.filter(b => b.body.position.y > t.b);
      const fresh = pile.filter(b => C.wallColor(b.color) !== C.wallColor(now.color));    // a colour change shows best
      throwItself(pick(fresh.length ? fresh : pile.length ? pile : balls));
    }
    $('.last').addEventListener('click', () => {
      if (splatting || !past.length) return;
      setPrompt(past.pop(), false);
      h1.focus({ preventScroll: true });
    });

    // ============================================
    // FILTERS: the poster peels up from the bottom and they're on the wall behind it
    // ============================================

    // A change applies at once: the count on the tab, the summary, and the next prompts fetched
    const tab = $('.peel-tab'), sum = $('.f-sum'), curl = $('.curl');
    const WORDS = {
      vibe: v => v === 'Any' ? 'any vibe' : v,
      critters: v => ({ Some: 'some critters', None: 'no critters', Only: 'only critters' })[v],
      stuff: v => ({ Some: 'some stuff', None: 'no stuff', Only: 'only stuff' })[v],
      place: v => v === 'Yes' ? 'with a place' : 'no place'
    };
    let changedSinceOpen = false;
    function applyFilters() {
      const fd = new FormData(form);
      let changed = false, count = 0;
      for (const k of Object.keys(filters)) {
        const v = fd.get(k) || filters[k];
        if (v !== filters[k]) changed = true;
        filters[k] = v;
        if (v !== form.querySelector(`input[name="${k}"]`).value) count++;
      }
      sum.textContent = Object.keys(filters).map(k => WORDS[k](filters[k])).join(' · ');
      tab.querySelector('.peel-label').textContent = count ? `Filters (${count})` : 'Filters';
      tab.setAttribute('aria-label', count ? `Filters, ${count} on: ${sum.textContent}` : 'Filters');
      if (changed) { batch++; ready = []; stock(); changedSinceOpen = true; track('random_filters', { ...filters }); }
    }
    form.addEventListener('change', applyFilters);
    form.addEventListener('reset', () => setTimeout(applyFilters));

    // --p runs from 0 (down) to 1 (peeled up). CSS draws the clip, the roll and the shadow from it.
    const peel = { open: false, p: 0 };
    const setP = p => { peel.p = clamp(p, 0, 1); idea.style.setProperty('--p', peel.p.toFixed(3)); };
    function peelTo(on, { focus = true } = {}) {
      if (on && (splatting || peel.open)) return;
      if (!on && !peel.open && !idea.classList.contains('dragging')) return;
      idea.classList.remove('dragging');
      idea.classList.toggle('dropping', !on);
      peel.open = on;
      idea.classList.toggle('peeled', on);
      stage.classList.toggle('filtering', on);
      sheet.inert = on; form.inert = !on;
      tab.setAttribute('aria-expanded', String(on));
      curl.tabIndex = on ? 0 : -1;
      if (on) {
        changedSinceOpen = false;
        if (window.WDIDRefs) window.WDIDRefs.close(false);
        setP(1);
        if (focus) form.querySelector('input:checked').focus({ preventScroll: true });
      } else {
        setP(0);
        setTimeout(() => idea.classList.remove('dropping'), 260);
        if (focus) tab.focus({ preventScroll: true });
        if (changedSinceOpen) { changedSinceOpen = false; plainSwap(); }   // the poster comes back down with an idea that fits
      }
    }
    // Tap the tab (or the corner) to peel; or grab it and drag up
    function grabCorner(e) {
      if (e.button !== 0 || peel.open || splatting) return;
      e.preventDefault(); e.stopPropagation();
      const el = e.currentTarget, y0 = e.clientY, span = Math.max(120, idea.clientHeight - 74);
      el.setPointerCapture(e.pointerId);
      el.classList.add('pressed');
      let moved = false;
      const move = ev => {
        if (Math.abs(ev.clientY - y0) > 6) moved = true;
        if (!moved) return;
        idea.classList.add('dragging'); idea.classList.remove('dropping');
        stage.classList.add('filtering');
        setP((y0 - ev.clientY) / span);
      };
      const up = ev => {
        el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up);
        el.classList.remove('pressed');
        if (!moved) { if (ev.type === 'pointerup') peelTo(true); return; }
        if (peel.p > .25 && ev.type === 'pointerup') peelTo(true); else peelTo(false, { focus: false });
      };
      el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    }
    tab.addEventListener('pointerdown', grabCorner);
    $('.dog-ear').addEventListener('pointerdown', grabCorner);
    tab.addEventListener('click', e => { if (e.detail === 0) peelTo(true); });   // keyboard (pointer clicks are handled above)
    curl.addEventListener('click', () => peelTo(false));
    form.addEventListener('submit', e => { e.preventDefault(); peelTo(false); });
    idea.addEventListener('keydown', e => { if (e.key === 'Escape' && peel.open) { e.preventDefault(); peelTo(false); } });
    applyFilters();

    // ============================================
    // TIMER: pick a length, then paint covers the screen and drains away as the time goes
    // ============================================

    const timer = $('.timer-btn'), LENGTHS = [[30, '30 sec'], [60, '1 min'], [120, '2 min'], [300, '5 min'], [600, '10 min'], [1200, '20 min']];
    const clock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    let secs = 0, again = false, readying = 0, tick = 0, awake = null, sound = null, picker = null, cover = null;

    function dialog(cls, html) {
      const box = document.createElement('dialog');
      box.className = cls; box.innerHTML = html;
      wall.append(box);                             // on the wall, so it has the prompt's colours
      return box;
    }
    function pickLength() {
      stopReadying();
      if (!picker) {
        picker = dialog('cal timer-pick', `<div class="cal-in"><div class="cal-head"><h2 id="tp-title">How long to draw?</h2></div>
          <div class="tp-grid">${LENGTHS.map(([s, label]) => `<button type="button" data-secs="${s}">${label}</button>`).join('')}</div>
          <button type="button" class="cal-close">Not now</button></div>`);
        picker.setAttribute('aria-labelledby', 'tp-title');
        picker.addEventListener('click', e => {
          const b = e.target.closest('[data-secs]');
          if (b) { secs = Number(b.dataset.secs); warmSound(); picker.close(); startTimer(); }
          else if (e.target === picker || e.target.closest('.cal-close')) picker.close();
        });
      }
      picker.querySelectorAll('[data-secs]').forEach(b => b.classList.toggle('was', Number(b.dataset.secs) === secs));
      picker.showModal();
    }
    // Browsers only allow sound that a tap set up, so this runs on the tap that starts a session
    function warmSound() {
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!sound && Ctx) sound = new Ctx();
        if (sound && sound.state !== 'running') sound.resume().catch(() => {});
      } catch (e) { sound = null; }
    }
    async function playChime() {
      if (!sound) return;
      try { if (sound.state !== 'running') await sound.resume(); chime(sound); } catch (e) { /* silent, then */ }
    }
    // Phones would go dark halfway through a drawing
    async function keepAwake() {
      try { const lock = await navigator.wakeLock.request('screen'); if (cover.open && tick) awake = lock; else lock.release(); } catch (e) { /* not offered */ }
    }
    const letSleep = () => { if (awake) awake.release().catch(() => {}); awake = null; };

    function startTimer() {
      if (!cover) {
        cover = dialog('cover', `<div class="cover-in">
          <p class="cover-clock" role="timer"></p>
          <p class="cover-prompt" id="cover-prompt" hidden></p>
          <div class="cover-btns">
            <button type="button" class="big-btn cover-again">Throw another ball</button>
            <button type="button" class="big-btn cover-see" aria-controls="cover-prompt"></button>
            <button type="button" class="link cover-stop">Stop the timer</button>
          </div></div>`);
        cover.setAttribute('aria-label', 'Drawing timer');
        const c = s => cover.querySelector(s);
        c('.cover-see').addEventListener('click', () => { if (tick) showPrompt(c('.cover-prompt').hidden); else cover.close(); });
        c('.cover-stop').addEventListener('click', () => cover.close());
        c('.cover-again').addEventListener('click', () => { warmSound(); again = true; cover.close(); throwOne(); });
        cover.addEventListener('close', () => { clearInterval(tick); tick = 0; letSleep(); });   // Escape too
        document.addEventListener('visibilitychange', () => { if (!document.hidden && tick) keepAwake(); });
      }
      if (window.WDIDRefs) window.WDIDRefs.close(false);
      const face = cover.querySelector('.cover-clock'), end = Date.now() + secs * 1000;
      cover.classList.remove('is-done');
      cover.querySelector('.cover-prompt').textContent = now.text;
      cover.querySelector('.cover-stop').hidden = false;
      showPrompt(false);
      const show = () => {
        if (!alive()) return clearInterval(tick);
        const ms = Math.max(0, end - Date.now());
        face.textContent = clock(Math.ceil(ms / 1000));
        cover.style.setProperty('--left', (ms / secs / 1000).toFixed(4));
        if (ms) return;
        clearInterval(tick); tick = 0; letSleep();
        cover.classList.add('is-done');
        face.textContent = 'Time’s up!';
        live.textContent = 'Time’s up!';
        showPrompt(false);
        cover.querySelector('.cover-see').textContent = 'See the prompt again';
        cover.querySelector('.cover-stop').hidden = true;
        playChime();
        track('timer_done', { seconds: secs });
        if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
      };
      tick = setInterval(show, 200); show();
      cover.showModal();
      cover.querySelector('.cover-see').focus();
      keepAwake();
      track('timer_start', { seconds: secs });
    }
    function showPrompt(on) {
      cover.querySelector('.cover-prompt').hidden = !on;
      const b = cover.querySelector('.cover-see');
      b.textContent = on ? 'Hide the prompt' : 'See the prompt';
      b.setAttribute('aria-expanded', String(on));
    }

    // After "Throw another ball" the new prompt gets a few seconds to be read, then the same time starts again
    function stopReadying() { clearInterval(readying); readying = 0; timer.textContent = 'Timer'; timer.classList.remove('on'); }
    function nextSession() {
      if (!again && !readying) return;
      again = false; stopReadying();
      let n = 6;
      live.textContent += `. The ${clock(secs)} timer starts in ${n} seconds.`;
      const count = () => {
        if (!alive()) return clearInterval(readying);
        if (n && (splatting || peel.open || document.querySelector('.refs.is-open, dialog[open]'))) return;   // busy: wait
        if (!n) { stopReadying(); return startTimer(); }
        timer.textContent = `Starts in ${n--}`; timer.classList.add('on');
      };
      readying = setInterval(count, 1000); count();
    }
    timer.addEventListener('click', () => { if (readying) { stopReadying(); say('Timer off.'); } else pickLength(); });

    // ----- go -----
    if (stage.dataset.empty) plainSwap(); else stock();
    if (!calm) {
      engine = M.Engine.create({ enableSleeping: true });
      engine.gravity.y = 1.2; engine.positionIterations = 10; engine.velocityIterations = 8;
      build(); hands(); startTilt(); pour(full()); requestAnimationFrame(loop);
    }
    const ro = new ResizeObserver(() => {
      if (!alive()) return ro.disconnect();
      window.WDIDArt.fitType(poster); drawStains();
      if (calm || (stage.clientWidth === W && stage.clientHeight === H)) return;
      const oldR = R; build();
      balls.forEach(b => { if (R !== oldR) M.Body.scale(b.body, R / oldR, R / oldR); M.Body.setPosition(b.body, { x: clamp(b.body.position.x, R, W - R), y: Math.min(b.body.position.y, H - R) }); });
      while (balls.length > full()) removeBall(balls[0]);
      pour(full() - balls.length, 400); wake();
    });
    ro.observe(stage);
    window.__throw = { get balls() { return balls; }, get splatting() { return splatting; }, target, get R() { return R; }, peel, filters, tilt };   // for tests
  }

  window.WDIDThrow = { init, chime };
})();
