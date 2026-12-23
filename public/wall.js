// What Do I Draw? Color Wall behaviour.
//
// 1. Tear-off tabs: the tab rips off and falls, then the whole wall pushes sideways and the
//    next page's wall slides in. The next page is fetched and swapped in place (history keeps
//    working); if anything fails we just follow the link.
// 2. Random idea page: the filter strip flips over to show the filters on its back, and
//    "Pull a new idea" asks the API for a prompt.
// 3. Share buttons.
(function () {
  const API_URL = window.WDID_API || 'https://wdid-api-production.up.railway.app';
  const track = document.getElementById('track');
  const live = document.getElementById('live');
  const toastEl = document.getElementById('toast');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const titleCase = window.titleCaseChicago || (t => t);
  const C = window.WDIDColors;
  let busy = false;

  function current() { return track.querySelector('.wall:not(.incoming)'); }

  function toast(text, ms = 2600) {
    if (!toastEl) return;
    toastEl.textContent = text;
    toastEl.hidden = false;
    clearTimeout(toast.t);
    toast.t = setTimeout(() => { toastEl.hidden = true; }, ms);
  }

  window.WDIDToast = toast;

  // ============================================
  // TEAR + PUSH
  // ============================================

  async function fetchWall(url) {
    const response = await fetch(url, { headers: { Accept: 'text/html' }, credentials: 'same-origin' });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
    const wall = doc.querySelector('.wall');
    if (!wall) throw new Error('No wall in page');
    return { wall: document.importNode(wall, true), title: doc.title };
  }

  function tearPiece(tab, dir) {
    const rc = tab.getBoundingClientRect();
    const piece = document.createElement('div');
    piece.className = 'piece ' + (tab.dataset.kind || '');
    Object.assign(piece.style, { left: rc.left + 'px', top: rc.top + 'px', width: rc.width + 'px', height: rc.height + 'px' });
    piece.innerHTML = tab.innerHTML;
    document.body.appendChild(piece);
    tab.classList.add('gone');
    const s = dir > 0 ? -1 : 1;
    const fall = innerHeight - rc.top + 260;
    const anim = piece.animate([
      { transform: 'translate(0,0) rotate(0deg)', easing: 'cubic-bezier(.2,.8,.4,1)' },
      { transform: `translate(${s * 6}px, 14px) rotate(${s * -9}deg)`, offset: 0.2, easing: 'cubic-bezier(.55,0,1,.6)' },
      { transform: `translate(${s * 90}px, ${fall}px) rotate(${s * 75}deg)` }
    ], { duration: 1000, fill: 'both' });
    anim.finished.then(() => piece.remove(), () => piece.remove());
  }

  async function go(url, dir, tab) {
    if (busy) return;
    busy = true;
    const old = current();
    const tabIndex = tab ? [...old.querySelectorAll('.tab')].indexOf(tab) : -1;
    const loading = fetchWall(url);
    let pushDelay = 0;

    if (tab && !reduce.matches) {
      tearPiece(tab, dir);
      pushDelay = 560;
    }

    let next;
    try {
      const wait = new Promise(r => setTimeout(r, pushDelay));
      [next] = await Promise.all([loading, wait]);
    } catch (error) {
      location.href = url;
      return;
    }

    const nw = next.wall;
    nw.classList.add('incoming');
    const y = scrollY;
    track.style.minHeight = old.offsetHeight + 'px';
    track.appendChild(nw);
    if (window.WDIDArt) WDIDArt.init(nw);   // set the poster type before it slides in

    let anims;
    if (reduce.matches) {
      anims = [nw.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250, fill: 'both' })];
    } else {
      const push = { duration: 700, easing: 'cubic-bezier(.75,0,.2,1)', fill: 'both' };
      anims = [
        old.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${-dir * 100}%)` }], push),
        nw.animate([{ transform: `translateX(${dir * 100}%)` }, { transform: 'translateX(0)' }], push)
      ];
    }
    document.body.style.backgroundColor = getComputedStyle(nw).getPropertyValue('--c');
    await Promise.all(anims.map(a => a.finished));

    old.remove();
    nw.classList.remove('incoming');
    nw.getAnimations().forEach(a => a.cancel());
    track.style.minHeight = '';
    document.title = next.title;
    history.pushState({ wdid: true }, '', url);
    if (y > 0) scrollTo(0, 0);

    initWall(nw);
    const tabs = nw.querySelectorAll('.tab');
    const same = tabs[tabIndex];
    const h1 = nw.querySelector('h1');
    (same && same.offsetParent ? same : h1).focus({ preventScroll: true });
    const kicker = nw.querySelector('.kicker');
    live.textContent = `${kicker ? kicker.textContent + ' ' : ''}${h1 ? h1.textContent : ''}`;
    if (window.gtag) gtag('event', 'page_view', { page_location: location.href, page_title: document.title });
    busy = false;
  }

  track.addEventListener('click', e => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const link = e.target.closest('a.tab, a[data-dir]');
    if (!link || link.classList.contains('gone')) return;
    e.preventDefault();
    go(link.getAttribute('href'), Number(link.dataset.dir) || 1, link.classList.contains('tab') ? link : null);
  });

  // Space tears a tab too, like a button
  track.addEventListener('keydown', e => {
    if (e.key === ' ' && e.target.matches && e.target.matches('a.tab')) {
      e.preventDefault();
      e.target.click();
    }
  });

  // Back/forward after a swap: load the page for real
  addEventListener('popstate', () => location.reload());

  // ============================================
  // SHARE
  // ============================================

  document.addEventListener('click', async e => {
    const b = e.target.closest('.share');
    if (!b) return;
    const text = b.dataset.shareText || document.title;
    const url = b.dataset.shareUrl || location.href;
    if (navigator.share) {
      try { await navigator.share({ text, url }); } catch (err) { /* closed */ }
      return;
    }
    try {
      await navigator.clipboard.writeText(`${text}\n\n${url}`);
      toast('Copied to clipboard!');
    } catch (err) {
      toast('Couldn’t copy. Long-press the link to share it.');
    }
  });

  // ============================================
  // RANDOM IDEA PAGE
  // ============================================

  function sizeFor(text) {
    const n = text.length;
    const f = n <= 32 ? 1 : n <= 44 ? 0.88 : n <= 58 ? 0.76 : n <= 72 ? 0.66 : 0.58;
    return [Math.round(92 * f * 0.9), Math.round(46 * f)];
  }

  function initRandom(wall) {
    const strip = wall.querySelector('#strip');
    if (!strip || strip.dataset.ready) return;
    strip.dataset.ready = '1';
    const stage = wall.querySelector('#stage');
    const front = wall.querySelector('#front');
    const back = wall.querySelector('#back');
    const h1 = wall.querySelector('h1');
    const pullBtn = wall.querySelector('#pull');
    const share = wall.querySelector('.share');
    const state = { vibe: 'Any', critters: 'Some', stuff: 'Some', place: 'No' };
    const pause = ms => new Promise(r => setTimeout(r, reduce.matches ? 0 : ms));
    let opener = null, flipping = false;

    const fitStage = face => stage.style.setProperty('--h', face.offsetHeight + 'px');
    const renderFront = () => wall.querySelectorAll('[data-show]').forEach(el => { el.textContent = state[el.dataset.show]; });
    const setExpanded = v => front.querySelectorAll('.ftab').forEach(t => t.setAttribute('aria-expanded', String(v)));

    async function openBack(tab) {
      if (flipping || strip.classList.contains('flipped')) return;
      flipping = true;
      opener = tab;
      for (const k of Object.keys(state)) {
        const r = back.querySelector(`input[name="${k}"][value="${state[k]}"]`);
        if (r) r.checked = true;
      }
      strip.classList.add('lifted'); await pause(260);
      fitStage(back); strip.classList.add('flipped'); await pause(640);
      strip.classList.remove('lifted');
      front.inert = true; back.inert = false; setExpanded(true);
      const target = back.querySelector(`#g-${tab ? tab.dataset.focus : 'vibe'} input:checked`) || back.querySelector('input');
      target.focus({ preventScroll: true });
      live.textContent = 'Filter strip flipped over. Pick your filters, then choose Done.';
      flipping = false;
    }

    // Done and Escape both keep the picks
    async function closeBack() {
      if (flipping || !strip.classList.contains('flipped')) return;
      flipping = true;
      const fd = new FormData(back);
      for (const k of Object.keys(state)) state[k] = fd.get(k) || state[k];
      renderFront();
      strip.classList.add('lifted'); await pause(260);
      fitStage(front); strip.classList.remove('flipped'); await pause(640);
      strip.classList.remove('lifted');
      back.inert = true; front.inert = false; setExpanded(false);
      (opener || front.querySelector('.ftab')).focus({ preventScroll: true });
      live.textContent = `Filters set: vibe ${state.vibe}, critters ${state.critters}, stuff ${state.stuff}, place ${state.place}.`;
      flipping = false;
    }

    async function pull() {
      pullBtn.disabled = true;
      const filters = {
        animalRarity: { Some: 'Some', No: 'None', Only: 'Only' }[state.critters],
        objectRarity: { Some: 'Some', No: 'None', Only: 'Only' }[state.stuff]
      };
      if (state.vibe !== 'Any') filters.vibe = state.vibe;
      try {
        const response = await fetch(`${API_URL}/api/random`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ includeScene: state.place === 'Yes', filters })
        });
        if (!response.ok) throw new Error('HTTP ' + response.status);
        const data = await response.json();
        const text = titleCase(data.prompt);
        const [d, m] = sizeFor(text);
        h1.classList.add('swap');
        await pause(200);
        h1.textContent = text;
        h1.style.setProperty('--size', d + 'px');
        h1.style.setProperty('--size-m', m + 'px');
        if (C && data.background_color) {
          const wallC = C.wallColor(data.background_color);
          wall.style.setProperty('--c', wallC);
          wall.style.setProperty('--shade', C.shadeFor(data.background_color));
          document.body.style.backgroundColor = wallC;
        }
        if (share) share.dataset.shareText = `Can you draw ${text}? ✏️ #WDID`;
        h1.classList.remove('swap');
        live.textContent = `New idea: ${text}`;
      } catch (error) {
        live.textContent = 'Couldn’t get a new idea. Try different filters, or try again.';
        toast('Couldn’t get a new idea. Try again.');
      } finally {
        pullBtn.disabled = false;
      }
    }

    front.addEventListener('click', e => { const t = e.target.closest('.ftab'); if (t) openBack(t); });
    back.addEventListener('submit', e => { e.preventDefault(); closeBack(); });
    wall.addEventListener('keydown', e => { if (e.key === 'Escape') closeBack(); });
    pullBtn.addEventListener('click', pull);
    addEventListener('resize', () => fitStage(strip.classList.contains('flipped') ? back : front));
    renderFront();
    fitStage(front);
    // The server couldn't reach the API: get the first idea here
    if (h1.textContent.trim() === 'Pull a new idea') pull();
  }

  function initWall(wall) {
    if (wall.dataset.page === 'random') initRandom(wall);
  }

  if (window.WDIDArt) WDIDArt.init(current());
  initWall(current());
})();
