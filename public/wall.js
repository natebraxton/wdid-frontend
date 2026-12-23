// What Do I Draw? Color Wall behaviour.
//
// 1. Tear-off tabs: the tab rips off and falls, then the whole wall pushes sideways and the
//    next page's wall slides in. The next page is fetched and swapped in place (history keeps
//    working); if anything fails we just follow the link.
// 2. Random idea page: loads throw.js.
// 3. Share buttons.
(function () {
  const track = document.getElementById('track');
  const live = document.getElementById('live');
  const toastEl = document.getElementById('toast');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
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

  // It rips across from one corner, hangs by the other for a moment, then flutters down
  function tearPiece(tab, dir) {
    const rc = tab.getBoundingClientRect(), w = tab.offsetWidth, h = tab.offsetHeight;
    const piece = document.createElement('div');
    piece.className = 'piece ' + (tab.dataset.kind || '');
    const s = dir > 0 ? -1 : 1;
    Object.assign(piece.style, { left: rc.left + (rc.width - w) / 2 + 'px', top: rc.top + 'px', width: w + 'px', height: h + 'px', transformOrigin: s < 0 ? '0 0' : '100% 0' });
    piece.innerHTML = tab.innerHTML;
    document.body.appendChild(piece);
    tab.classList.add('gone');
    const fall = innerHeight - rc.top + 260;
    const at = (x, y, r, rx = 0) => `perspective(900px) translate(${s * x}px, ${y}px) rotate(${-s * r}deg) rotateX(${rx}deg)`;
    const anim = piece.animate([
      { transform: at(0, 0, 0), easing: 'cubic-bezier(.2,.8,.4,1)' },
      { transform: at(0, 2, -13, -16), offset: 0.2, easing: 'cubic-bezier(.5,0,.9,.5)' },
      { transform: at(24, fall * .3, 8, 34), offset: 0.52, easing: 'linear' },
      { transform: at(4, fall * .62, -16, -28), offset: 0.76, easing: 'linear' },
      { transform: at(46, fall, 22, 30) }
    ], { duration: 1150, fill: 'both' });
    anim.finished.then(() => piece.remove(), () => piece.remove());
  }

  // "Come back tomorrow": goes to the email signup when that's on the page, otherwise says
  // how long until the next prompt (midnight US Eastern)
  function tearTomorrow(tab) {
    if (!reduce.matches) tearPiece(tab, 1);
    const email = current().querySelector('.signup-form input[type="email"]');
    if (window.gtag) gtag('event', 'tear_tomorrow');
    if (email) {
      setTimeout(() => {
        email.closest('.signup-poster').scrollIntoView({ behavior: reduce.matches ? 'auto' : 'smooth', block: 'center' });
        email.focus({ preventScroll: true });
      }, reduce.matches ? 0 : 500);
      return;
    }
    const [h, m] = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date()).filter(p => p.type === 'hour' || p.type === 'minute').map(p => Number(p.value));
    const left = 1440 - (h * 60 + m), hours = Math.round(left / 60);
    const when = left < 60 ? `${left} minute${left === 1 ? '' : 's'}` : `${hours} hour${hours === 1 ? '' : 's'}`;
    toast(`See you tomorrow! The next prompt goes up in ${when}.`, 4500);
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
    (same && same.offsetParent && same.tabIndex === 0 ? same : h1).focus({ preventScroll: true });
    const kicker = nw.querySelector('.kicker');
    live.textContent = `${kicker ? kicker.textContent + ' ' : ''}${h1 ? h1.textContent : ''}`;
    if (window.gtag) gtag('event', 'page_view', { page_location: location.href, page_title: document.title });
    busy = false;
  }

  track.addEventListener('click', e => {
    const tomorrow = e.target.closest('.tab.tomorrow');
    if (tomorrow) { if (!busy && !tomorrow.classList.contains('gone')) tearTomorrow(tomorrow); return; }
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
  // RANDOM IDEA PAGE (throw.js, loaded when it's needed)
  // ============================================

  const scripts = {};
  const loadScript = src => scripts[src] || (scripts[src] = new Promise((ok, no) => {
    const el = document.createElement('script');
    el.src = src; el.onload = ok; el.onerror = () => { delete scripts[src]; no(new Error(src)); };
    document.head.appendChild(el);
  }));
  async function initRandom(wall) {
    if (!reduce.matches) await loadScript('/vendor/matter-0.20.0.min.js').catch(() => {});   // works without it, minus the balls
    await loadScript('/throw.js');
    if (wall.isConnected) WDIDThrow.init(wall);
  }

  function initWall(wall) {
    if (wall.dataset.page === 'random') initRandom(wall).catch(() => toast('Something didn’t load. Refresh to try again.'));
  }

  if (window.WDIDArt) WDIDArt.init(current());
  initWall(current());
})();
