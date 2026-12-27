// What Do I Draw? Color Wall behaviour.
//
// 1. Ball pit (home and random idea pages): loads throw.js.
// 2. Share buttons.
// 3. "Pick a date" (past prompts): loads calendar.js.
(function () {
  const track = document.getElementById('track');
  const toastEl = document.getElementById('toast');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const wall = track.querySelector('.wall');

  function toast(text, ms = 2600) {
    if (!toastEl) return;
    toastEl.textContent = text;
    toastEl.hidden = false;
    clearTimeout(toast.t);
    toast.t = setTimeout(() => { toastEl.hidden = true; }, ms);
  }

  window.WDIDToast = toast;

  // A throw on the home page moves on to /random (throw.js). Back loads today's prompt again.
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
  // BALL PIT (throw.js, loaded when it's needed)
  // ============================================

  const scripts = {};
  const loadScript = src => scripts[src] || (scripts[src] = new Promise((ok, no) => {
    const el = document.createElement('script');
    el.src = src; el.onload = ok; el.onerror = () => { delete scripts[src]; no(new Error(src)); };
    document.head.appendChild(el);
  }));
  async function initPit() {
    if (!reduce.matches) await loadScript('/vendor/matter-0.20.0.min.js').catch(() => {});   // works without it, minus the balls
    await loadScript('/throw.js');
    if (wall.isConnected) WDIDThrow.init(wall);
  }

  const pick = wall.querySelector('.pick-date');
  if (pick && window.HTMLDialogElement) {
    pick.hidden = false;
    pick.addEventListener('click', async () => {
      try { await loadScript('/calendar.js'); await WDIDCalendar.open(); }
      catch (e) { toast('Couldn’t open the calendar. Try again.'); }
    });
  }

  if (window.WDIDArt) WDIDArt.init(wall);
  if (wall.querySelector('.throw-stage')) initPit().catch(() => toast('Something didn’t load. Refresh to try again.'));
})();
