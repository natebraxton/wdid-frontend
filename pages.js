// Server-rendered pages for the Color Wall design: today's flyer, one page per daily prompt,
// the archive, the random idea page, the AI policy and the 404. Plain template strings.
//
// Every page is one ".wall" inside "#track" and works on its own (real links, no JavaScript
// needed to read it).

const { titleCaseChicago } = require('./lib/titleCase');
const colors = require('./lib/colors');
const { setPoster } = require('./lib/poster');

const SITE_URL = (process.env.SITE_URL || 'https://whatdoidraw.com').replace(/\/$/, '');
const DARK_WALL = '#2E2E2E';
// Email signup is hidden until the email side is ready. SIGNUP=on brings back the form.
const SIGNUP = process.env.SIGNUP === 'on';

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// "2026-12-18" -> "December 18, 2026" (dates are calendar days, so format in UTC)
function formatDate(date, opts = { month: 'long', day: 'numeric', year: 'numeric' }) {
  return new Date(date + 'T12:00:00Z').toLocaleDateString('en-US', { ...opts, timeZone: 'UTC' });
}
const longDay = date => formatDate(date, { month: 'long', day: 'numeric' });       // December 17
const shortDay = date => formatDate(date, { weekday: 'short', day: 'numeric', month: 'short' }); // Thu, Dec 17
const stampDate = date => `${date.slice(8, 10)}.${date.slice(5, 7)}.${date.slice(2, 4)}`;      // 17.12.26

function caraUrl(hashtag) {
  return `https://cara.app/search?q=${encodeURIComponent(String(hashtag || '#WDID').replace('#', ''))}`;
}

function colorVars(hex) {
  return `--c:${colors.wallColor(hex)};--shade:${colors.shadeFor(hex)}`;
}

// ============================================
// SHARED PIECES
// ============================================

const ANALYTICS = `
  <script async src="https://www.googletagmanager.com/gtag/js?id=G-42EYYQLT8K"></script>
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());
    gtag('config', 'G-42EYYQLT8K');
  </script>
  <script type="text/javascript">
    (function(c,l,a,r,i,t,y){
      c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
      t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
      y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
    })(window, document, "clarity", "script", "vimk6zgbdh");
  </script>`;

function head({ title, description, path, image, apiUrl, wall }) {
  const url = SITE_URL + path;
  const imageUrl = image ? SITE_URL + image : `${SITE_URL}/webclip-256.png`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <meta name="theme-color" content="${escapeHtml(wall)}">
  <link rel="canonical" href="${escapeHtml(url)}">
  <meta name="robots" content="noai, noimageai">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="What Do I Draw?">
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:url" content="${escapeHtml(url)}">
  <meta property="og:image" content="${escapeHtml(imageUrl)}">
  ${image ? '<meta property="og:image:width" content="1200">\n  <meta property="og:image:height" content="630">' : ''}
  <meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}">
  <meta name="twitter:title" content="${escapeHtml(title)}">
  <meta name="twitter:description" content="${escapeHtml(description)}">
  <meta name="twitter:image" content="${escapeHtml(imageUrl)}">
  <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png">
  <link rel="apple-touch-icon" sizes="256x256" href="/webclip-256.png">
  <link rel="preload" href="/fonts/Allo-WDID.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Permanent+Marker&display=swap">
  <link rel="stylesheet" href="/wall.css">
  <script>window.WDID_API = ${JSON.stringify(apiUrl)};</script>
  ${ANALYTICS}
</head>`;
}

function header(current) {
  const link = (href, label, key) =>
    `<a href="${href}"${current === key ? ' aria-current="page"' : ''}>${label}</a>`;
  return `
    <header class="top">
      <a class="label" href="/"><img src="/wdid-logo.png" alt="What Do I Draw? Today's prompt" width="176" height="44"></a>
      <nav aria-label="Main">
        ${link('/random', 'Random idea', 'random')}
        ${link('/archive', 'Past prompts', 'archive')}
        ${link('/ai-policy', 'How we use AI', 'ai')}
      </nav>
    </header>`;
}

const FOOTER = `
    <footer class="foot">
      <a class="foot-logo" href="/"><img src="/wdid-logo-white.png" alt="What Do I Draw?" width="140" height="35"></a>
      <nav aria-label="Footer">
        <a href="/">Today's prompt</a>
        <a href="/archive">Past prompts</a>
        <a href="/ai-policy">How we use AI</a>
        <a href="https://cara.app/search?q=WDID" target="_blank" rel="noopener noreferrer">#WDID art on Cara</a>
      </nav>
      <p class="wall-rule">Wall rule: human-made art only</p>
    </footer>`;

const TAPE = `<span class="tape" style="top:-14px;left:34px;--r:-6deg" aria-hidden="true"></span><span class="tape" style="top:-14px;right:40px;--r:5deg" aria-hidden="true"></span>`;

function stamp(prompt) {
  const id = `stamp-${escapeHtml(prompt.id)}`;
  return `<svg class="stamp" viewBox="0 0 200 200" aria-hidden="true"><defs><path id="${id}" d="M100,100 m-72,0 a72,72 0 1,1 144,0 a72,72 0 1,1 -144,0"/></defs>
        <g><circle cx="100" cy="100" r="93" fill="none" stroke-width="5"/><circle cx="100" cy="100" r="57" fill="none" stroke-width="2.5"/>
        <text font-weight="700" font-size="15" letter-spacing="3"><textPath href="#${id}">WHAT DO I DRAW · DAILY PROMPT · </textPath></text>
        <text x="100" y="99" text-anchor="middle" font-weight="900" font-size="30">№${escapeHtml(prompt.id)}</text>
        <text x="100" y="124" text-anchor="middle" font-weight="700" font-size="14" letter-spacing="2">${stampDate(prompt.date)}</text></g></svg>`;
}

// A prompt set like a poster: every line sized to the full width (see lib/poster.js)
// With `tap`, each word is its own span, for looking up photos (refs.js)
function posterLines(text, ratio, tap) {
  const words = t => tap ? t.split(' ').map(w => `<span class="w">${escapeHtml(w)}</span>`).join(' ') : escapeHtml(t);
  return setPoster(text, ratio).map((l, i) =>
    `<span class="line" style="--k:${l.k};--i:${i}">${words(l.text)} </span>`).join('');
}

// The prompt's pieces, so refs.js knows "bowling ball" is one thing
function partsAttr({ subject, action, item, scene }) {
  return `data-parts="${escapeHtml(JSON.stringify({ subject, action, item, scene }))}"`;
}
const REFS_BUTTON = '<button type="button" class="link refs-btn">Photos</button>';

function miniFlyer(p, i) {
  const text = titleCaseChicago(p.prompt);
  const looks = ['', ' solid', '', ' solid', ' solid', '', ' solid']; // paper and colour, never in stripes
  return `
        <a class="mini${looks[i % 7]}" data-date="${p.date}" href="/prompt/${p.date}" style="${colorVars(p.background_color)};--tilt:${[-1.1, 0.7, -0.5, 1.2, 0.4][i % 5]}deg">
          <span class="date-tape">${escapeHtml(shortDay(p.date))}</span>
          <span class="mini-prompt">${posterLines(text, 0.98)}</span>
          <span class="mini-tag">${escapeHtml(p.hashtag)}</span>
        </a>`;
}

// Email signup as one of the posters on the wall (handled by signup.js)
function signupPoster(source) {
  return `
        <aside class="signup-poster" aria-labelledby="signup-${source}">
          <h2 id="signup-${source}">${posterLines('Get Tomorrow’s Prompt by Email', 0.34)}</h2>
          <div>
            <form class="signup-form" data-source="${escapeHtml(source)}" novalidate>
              <label for="email-${source}" class="sr">Email address</label>
              <input type="email" id="email-${source}" name="email" placeholder="you@example.com" autocomplete="email" required>
              <input type="text" name="website" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">
              <button type="submit">Pin me up</button>
            </form>
            <p class="signup-message" role="status" aria-live="polite">One a day, no spam. Unsubscribe anytime.</p>
          </div>
        </aside>`;
}

// Past prompts pasted edge to edge, with the signup poster among them (when signup is on)
function olderFlyers(list, exclude, source) {
  const items = (list || []).filter(p => p.date !== exclude).slice(0, SIGNUP ? 8 : 10).map(miniFlyer);
  if (SIGNUP) items.splice(3, 0, signupPoster(source));
  return `
    <section class="older" aria-labelledby="older-h">
      <div class="older-head">
        <h2 id="older-h" class="wall-heading">Older flyers</h2>
        <p class="tally">Missed one? Draw it now.</p>
        <a class="paper-btn" href="/archive">All past prompts →</a>
      </div>
      <div class="paste-up${SIGNUP ? '' : ' no-signup'}">${items.join('')}
      </div>
    </section>`;
}

function page({ title, description, path, image, apiUrl, wallHex, pageType, current, body, flat }) {
  const wall = flat ? wallHex : colors.wallColor(wallHex);
  const vars = flat ? `--c:${wallHex};--shade:${DARK_WALL}` : colorVars(wallHex);
  return `${head({ title, description, path, image, apiUrl, wall })}
<body style="background-color:${wall}">
  <a class="skip" href="#content">Skip to the prompt</a>
  <div id="track">
    <div class="wall" data-page="${pageType}" data-title="${escapeHtml(title)}" style="${vars}">
      ${header(current)}
${body}
      ${FOOTER}
    </div>
  </div>
  <p class="sr" id="live" aria-live="polite"></p>
  <div class="toast" id="toast" role="status" hidden></div>
  <script src="/lib/titleCase.js"></script>
  <script src="/lib/colors.js"></script>
  <script src="/lib/poster.js"></script>
  <script src="/art.js"></script>
  <script src="/refs.js"></script>
  <script src="/wall.js"></script>
  <script src="/signup.js"></script>
</body>
</html>`;
}

// ============================================
// PAGES
// ============================================

// Today's prompt (home) or one day's page
function dayPage({ prompt, today, older, apiUrl }) {
  const isToday = prompt.date === today;
  const text = titleCaseChicago(prompt.prompt);
  const long = formatDate(prompt.date);
  const shareUrl = `${SITE_URL}/prompt/${prompt.date}`;

  const color = prompt.background_color || '#2563EB';

  const poster = `<div class="flyer poster" data-date="${prompt.date}" data-prompt="${escapeHtml(text)}" data-hashtag="${escapeHtml(prompt.hashtag)}" ${partsAttr(prompt)}>
          ${TAPE}
          <section class="sheet" aria-labelledby="prompt-title">
            <div class="poster-top">
              <span class="kicker${isToday ? '' : ' past'}">${isToday ? 'Today you should draw' : `The prompt for ${escapeHtml(longDay(prompt.date))}`}</span>
              ${stamp(prompt)}
            </div>
            <div class="type"><h1 id="prompt-title" tabindex="-1">${posterLines(text, 0.4, true)}</h1></div>
            <figure class="art" data-clarity-mask="true" hidden><img alt=""></figure>
            <p class="drop-hint" aria-hidden="true">Drop it on the flyer!</p>
            <div class="meta">
              <input type="file" class="art-file" accept="image/*" tabindex="-1" aria-hidden="true" hidden>
              <button type="button" class="big-btn drew-btn" data-when="idle" hidden><img src="/pencil.png" alt="" width="30" height="30"><span>I drew it!</span></button>
              <button type="button" class="big-btn share-art" data-when="drawn" hidden><img src="/pencil.png" alt="" width="30" height="30"><span>Share it</span></button>
              <button type="button" class="link save-art" data-when="drawn" hidden>Save image</button>
              <button type="button" class="link swap-art" data-when="drawn" hidden>Swap</button>
              <button type="button" class="link remove-art" data-when="drawn" hidden>Take down</button>
              ${REFS_BUTTON}
              <button type="button" class="link share" data-when="idle" data-share-text="${escapeHtml(`${isToday ? 'Today you should draw' : `The drawing prompt for ${longDay(prompt.date)}`}: ${text} ✏️ ${prompt.hashtag}`)}" data-share-url="${escapeHtml(shareUrl)}">Share</button>
              <a class="link cara" href="${escapeHtml(caraUrl(prompt.hashtag))}" target="_blank" rel="noopener noreferrer">See it on Cara</a>
              <span class="post">Post it with ${escapeHtml(prompt.hashtag)}</span>
            </div>
          </section>
        </div>`;

  const nextHref = prompt.next === today ? '/' : `/prompt/${prompt.next}`;
  const days = [
    prompt.previous && `<a href="/prompt/${prompt.previous}" rel="prev">← ${isToday ? 'Yesterday’s prompt' : escapeHtml(longDay(prompt.previous))}</a>`,
    !isToday && prompt.next && `<a href="${nextHref}" rel="next">${prompt.next === today ? 'Today’s prompt' : escapeHtml(longDay(prompt.next))} →</a>`
  ].filter(Boolean);

  // Today's poster has the ball pit under it: a throw swaps in the random idea poster
  const body = `
      <main id="content" class="day${isToday ? ' home' : ''}">
        ${isToday ? `<div class="throw-stage" data-color="${escapeHtml(color)}">
        ${poster}
          ${ideaPoster()}
          <a class="throw-hint throw-btn" href="/random">Throw a ball for a random idea!</a>
          <div class="pit"></div>
          <canvas class="balls" aria-hidden="true"></canvas>
        </div>` : poster}
        ${days.length ? `<nav class="days" aria-label="Other days">${days.join('')}</nav>` : ''}
        <p class="under">New prompt every midnight (US Eastern). Same one for everyone. Draw it your way, then put it up here. Your art stays on your device.</p>
      </main>
${olderFlyers(older, prompt.date, isToday ? 'home' : 'prompt-page')}`;

  return page({
    title: isToday
      ? 'What Do I Draw? - Daily Drawing Prompts'
      : `Draw ${text} | Drawing prompt for ${long} | What Do I Draw?`,
    description: isToday
      ? `Today's drawing prompt: ${prompt.prompt.toLowerCase()}. A new prompt every day, plus a random idea whenever you need one.`
      : `Drawing prompt for ${long}: ${prompt.prompt.toLowerCase()}. Draw it, post it with ${prompt.hashtag}, and see how other artists drew it.`,
    path: isToday ? '/' : `/prompt/${prompt.date}`,
    image: `/og/${prompt.date}.png`,
    apiUrl, body,
    wallHex: color,
    pageType: isToday ? 'today' : 'day',
    current: isToday ? 'today' : null
  });
}

function archivePage({ data, wallHex, apiUrl }) {
  const { prompts, page: n, totalPages, total } = data;
  const link = (p, label, rel) => `<a class="paper-btn" href="/archive${p > 1 ? `?page=${p}` : ''}" rel="${rel}">${label}</a>`;
  const body = `
      <main id="content" class="archive">
        <div class="archive-head">
          <h1 class="wall-heading big" tabindex="-1">Past prompts</h1>
          <p class="note small-note">All ${total} daily prompts, newest first. Missed one? Pull it off the wall and draw it now.</p>
        </div>
        <div class="paste-up">${prompts.map(miniFlyer).join('')}
        </div>
        ${totalPages > 1 ? `<nav class="pager" aria-label="Archive pages">
          ${n > 1 ? link(n - 1, '← Newer', 'prev') : '<span class="paper-btn off" aria-hidden="true">← Newer</span>'}
          <span class="paper-btn info">Page ${n} of ${totalPages}</span>
          ${n < totalPages ? link(n + 1, 'Older →', 'next') : '<span class="paper-btn off" aria-hidden="true">Older →</span>'}
        </nav>` : ''}
      </main>`;
  return page({
    title: n > 1 ? `Past drawing prompts, page ${n} | What Do I Draw?` : 'Past drawing prompts | What Do I Draw?',
    description: `Every daily drawing prompt from What Do I Draw?, ${total} so far. Pick one you missed and draw it.`,
    path: n > 1 ? `/archive?page=${n}` : '/archive',
    apiUrl, body, wallHex, pageType: 'archive', current: 'archive'
  });
}

// ----- filter choices: big icon chips, laid out on the wall behind the idea poster -----
// Icons are thick sketchy outlines in currentColor (white when picked). 32x32 boxes.
const svg = body => `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const PAW = '<ellipse cx="16" cy="21.6" rx="6.2" ry="5.2"/><ellipse cx="7.6" cy="14.2" rx="2.4" ry="3.1"/><ellipse cx="12.6" cy="8.9" rx="2.4" ry="3.2"/><ellipse cx="19.5" cy="8.9" rx="2.4" ry="3.2"/><ellipse cx="24.4" cy="14.3" rx="2.4" ry="3.1"/>';
const CUP = '<path d="M6.2 11.4 H22.4 C22.6 17.6 20.2 22.4 14.3 22.6 C8.6 22.4 6 17.7 6.2 11.4 Z"/><path d="M22.2 13.4 C26.4 12.8 27.4 17.8 21.2 18.6"/><path d="M4.2 26.4 C10 27.8 18.4 27.8 24.6 26.2"/><path d="M11.6 7.8 C10.6 6.4 12.4 5.2 11.4 3.6 M16.4 7.8 C15.4 6.4 17.2 5.2 16.2 3.6"/>';
const PIN = '<path d="M16 28.2 C11.4 21.8 7.6 17.4 7.8 12.4 C8 7.6 11.6 4.2 16 4.2 C20.6 4.2 24.2 7.6 24.2 12.4 C24.2 17.4 20.6 21.8 16 28.2 Z"/><circle cx="16" cy="12.3" r="3.3"/>';
const NOPE = '<path d="M4.6 27.4 L27.4 4.6" stroke-width="3"/>';
const ONLY = '<circle cx="25.2" cy="25.4" r="5.6" fill="currentColor" stroke="none"/><path d="M22.6 25.4 l1.9 2 l3.4-3.8" stroke="var(--chip-bg, #FBFBF7)" stroke-width="2.2"/>';
const ICONS = {
  vibe: {
    Any: svg('<path d="M4 9.4 H9.6 C14.8 9.4 16.6 22.6 22.2 22.6 H27.4"/><path d="M4 22.6 H9.6 C12.4 22.6 13.8 19.6 15 16.6 M17.4 12.6 C18.6 10.6 20 9.4 22.2 9.4 H27.4"/><path d="M24.4 6.2 L27.6 9.4 L24.4 12.6 M24.4 19.4 L27.6 22.6 L24.4 25.8"/>'),
    Happy: svg('<circle cx="16" cy="16" r="5.6"/><path d="M16 3.6 v3.6 M16 24.8 v3.6 M3.6 16 h3.6 M24.8 16 h3.6 M7.2 7.2 l2.5 2.5 M22.3 22.3 l2.5 2.5 M24.8 7.2 l-2.5 2.5 M9.7 22.3 l-2.5 2.5"/>'),
    Quirky: svg('<circle cx="12.4" cy="15.4" r="8.4"/><circle cx="14.8" cy="18.2" r="3.4" fill="currentColor"/><circle cx="25" cy="11.6" r="4.4"/><circle cx="24.4" cy="10.4" r="1.6" fill="currentColor"/>'),
    Chill: svg('<path d="M6.4 12.4 H21.6 V22.4 C21.6 25.4 19.6 27.4 16.6 27.4 H11.4 C8.4 27.4 6.4 25.4 6.4 22.4 Z"/><path d="M21.6 15 H23.8 C27 15 27 21.4 23.8 21.4 H21.6"/><path d="M11 8.6 C10 7 12 5.8 11 4.2 M16.6 8.6 C15.6 7 17.6 5.8 16.6 4.2"/>'),
    Spooky: svg('<path d="M6.6 27.6 V14.6 C6.6 8.6 10.6 4.4 16 4.4 C21.4 4.4 25.4 8.6 25.4 14.6 V27.6 L22.2 25 L19.2 27.8 L16 25 L12.8 27.8 L9.8 25 Z"/><circle cx="12.4" cy="14.6" r="1.7" fill="currentColor"/><circle cx="19.6" cy="14.6" r="1.7" fill="currentColor"/><path d="M14 20 C15.2 19 16.8 19 18 20"/>'),
    Adventure: svg('<circle cx="16" cy="16" r="11.8"/><path d="M20.8 11.2 L17.6 17.6 L11.2 20.8 L14.4 14.4 Z" fill="currentColor"/><path d="M16 4.2 v2.4 M16 25.4 v2.4 M4.2 16 h2.4 M25.4 16 h2.4"/>'),
    'Sci-Fi': svg('<path d="M16 3.6 C21 7.4 22.4 13.6 20.6 21.2 H11.4 C9.6 13.6 11 7.4 16 3.6 Z"/><circle cx="16" cy="12.4" r="2.4"/><path d="M11.4 16.6 L7 21.4 L7.6 25 L11.6 22.4 M20.6 16.6 L25 21.4 L24.4 25 L20.4 22.4"/><path d="M13.6 24.4 C13.4 26.4 14.6 27.6 16 28.6 C17.4 27.6 18.6 26.4 18.4 24.4"/>'),
    Fantasy: svg('<path d="M5 27 L18.8 13.2"/><path d="M22.4 3.8 L23.9 7.4 L27.8 7.6 L24.8 10.1 L25.9 13.9 L22.6 11.8 L19.3 14 L20.3 10.2 L17.3 7.7 L21.2 7.4 Z"/><path d="M10.6 8.2 v3 M9.1 9.7 h3 M26.2 19.4 v3 M24.7 20.9 h3"/>')
  },
  critters: { Some: svg(PAW), None: svg(PAW + NOPE), Only: svg(PAW + ONLY) },
  stuff: { Some: svg(CUP), None: svg(CUP + NOPE), Only: svg(CUP + ONLY) },
  place: { No: svg(PIN + NOPE), Yes: svg(PIN) }
};
const FILTER_GROUPS = [
  ['vibe', 'Vibe', ['Any', 'Happy', 'Quirky', 'Chill', 'Spooky', 'Adventure', 'Sci-Fi', 'Fantasy'].map(v => [v, v])],
  ['critters', 'Critters', [['Some', 'Some'], ['None', 'None'], ['Only', 'Only']]],
  ['stuff', 'Stuff', [['Some', 'Some'], ['None', 'None'], ['Only', 'Only']]],
  ['place', 'Place', [['No', 'No place'], ['Yes', 'Add a place']]]
];

// One row per group: a marker label, then single-choice icon chips (real radio buttons, so arrow keys work)
function chipRow([name, label, options]) {
  return `<div class="f-row f-${name}" role="radiogroup" aria-labelledby="fl-${name}">
                    <span class="f-label" id="fl-${name}">${label}</span>
                    ${options.map(([value, text], i) => `<label class="chip"><input type="radio" name="${name}" value="${value}"${i === 0 ? ' checked' : ''}><span class="chip-face">${ICONS[name][value]}<span class="chip-text">${text}</span></span></label>`).join('')}
                  </div>`;
}

// The random idea poster. The filters are printed on the wall behind it: the poster peels up from the
// bottom to show them (throw.js). Without a prompt it waits, hidden, on the home page until the first
// ball is thrown.
function ideaPoster(prompt) {
  const text = prompt ? titleCaseChicago(prompt.prompt) : '';
  return `<div class="poster idea" ${prompt ? `data-prompt="${escapeHtml(text)}" ${partsAttr(prompt)}` : 'hidden'}>
            <form class="filters" id="filters" inert aria-label="Filters">
              <div class="f-head">
                <p class="f-sum" aria-live="polite">Any vibe · some critters · some stuff · no place</p>
                <button type="reset" class="f-reset link">Reset</button>
                <button type="submit" class="done">Done</button>
              </div>
              <div class="f-groups">
                  ${FILTER_GROUPS.map(chipRow).join('')}
              </div>
            </form>
            <div class="idea-card">
              ${TAPE}
              <section class="sheet" aria-labelledby="idea-title">
                <canvas class="stains" aria-hidden="true"></canvas>
                <div class="poster-top"><span class="kicker">Maybe you could draw…</span></div>
                <div class="type"><h1 id="idea-title" tabindex="-1">${prompt ? posterLines(text, 0.36, true) : ''}</h1></div>
                <div class="meta">
                  <button type="button" class="big-btn throw-btn">Throw one for me</button>
                  ${REFS_BUTTON}
                  <button type="button" class="link timer-btn" aria-label="Timer off. Press to set 30 seconds.">Timer</button>
                  <button type="button" class="link share" data-share-text="${escapeHtml(`Can you draw ${text}? ✏️ #WDID`)}" data-share-url="${SITE_URL}/random">Share</button>
                  <button type="button" class="link last" hidden>↩ Last one</button>
                </div>
              </section>
              <span class="dog-ear" aria-hidden="true"></span>
            </div>
            <button type="button" class="peel-tab" aria-controls="filters" aria-expanded="false">${svg('<path d="M4 8.3 H28 M4 16.2 H28.3 M3.8 24 H28"/><circle cx="11" cy="8.3" r="3" fill="var(--paper)"/><circle cx="21.5" cy="16.2" r="3" fill="var(--paper)"/><circle cx="13.5" cy="24" r="3" fill="var(--paper)"/>')}<span class="peel-label">Filters</span></button>
            <button type="button" class="curl" aria-controls="filters" tabindex="-1" aria-label="Put the poster back down"><span aria-hidden="true">Put it back ↓</span></button>
          </div>`;
}

// Random idea page: throw a ball at the poster for a new prompt (throw.js)
function randomPage({ prompt, apiUrl, empty = false }) {
  const color = prompt.background_color || '#DB2777';
  const body = `
      <main id="content" class="random">
        <div class="throw-stage" data-color="${escapeHtml(color)}"${empty ? ' data-empty="1"' : ''}>
          ${ideaPoster(prompt)}
          <p class="throw-hint" aria-hidden="true">Throw a ball at the poster!</p>
          <div class="pit"></div>
          <canvas class="balls" aria-hidden="true"></canvas>
        </div>
        ${SIGNUP ? `<div class="signup-wrap">${signupPoster('random')}</div>` : ''}
      </main>`;
  return page({
    title: 'Random drawing idea | What Do I Draw?',
    description: 'Throw a ball, get a random drawing prompt. Pick a vibe, critters, stuff and a place to steer it.',
    path: '/random',
    apiUrl, body,
    wallHex: color,
    pageType: 'random', current: 'random'
  });
}

function paperPage({ title, description, path, apiUrl, heading, html, current = null }) {
  const body = `
      <main id="content" class="paper-page">
        <article class="flyer">
          ${TAPE}
          <div class="sheet prose">
            <h1 tabindex="-1">${heading}</h1>
${html}
          </div>
        </article>
      </main>`;
  return page({ title, description, path, apiUrl, body, wallHex: DARK_WALL, flat: true, pageType: 'paper', current });
}

function aiPolicyPage({ apiUrl }) {
  return paperPage({
    title: 'How we use AI | What Do I Draw?',
    description: 'What Do I Draw? is made by a human for human artists. We use AI to help write code and copy, never to make art, and we never train AI on your work.',
    path: '/ai-policy', apiUrl, current: 'ai',
    heading: 'How we use AI',
    html: `
            <p class="lead">What Do I Draw? is made by a human artist for human artists. Here’s exactly where AI fits in, and where it doesn’t.</p>
            <h2>Where we use AI</h2>
            <ul>
              <li><strong>Building the site.</strong> We use AI coding tools to help write and fix the code that runs What Do I Draw?</li>
              <li><strong>Help with words.</strong> AI helps us brainstorm and proofread site copy, emails and the word lists prompts are built from. A person reviews and edits everything before it goes live.</li>
            </ul>
            <h2>Where we never use AI</h2>
            <ul>
              <li><strong>No AI art.</strong> We don’t generate images or artwork, and we never will. Every prompt is just words. The drawing is yours.</li>
              <li><strong>No training on your work.</strong> Art shared on What Do I Draw? will never be used to train AI models, and we won’t sell or license it to anyone who would.</li>
              <li><strong>We block AI scrapers.</strong> We tell the known AI training crawlers not to collect anything from this site, and mark our pages as off-limits for AI training. We can’t promise every scraper obeys, but we keep the list up to date.</li>
            </ul>
            <h2>What we ask of you</h2>
            <ul>
              <li>Share only art you made yourself. AI-generated images don’t belong in #WDID, and we’ll remove them anywhere we host art.</li>
            </ul>
            <p class="sign">Wall rule: human-made art only</p>`
  });
}

function notFoundPage({ apiUrl, error = false }) {
  return paperPage({
    title: error ? 'Error | What Do I Draw?' : 'Not found | What Do I Draw?',
    description: 'Page not found.',
    path: '/404', apiUrl,
    heading: error ? 'Something went wrong' : 'No flyer here',
    html: `
            <p class="lead">${error ? 'We couldn’t load this page. Please try again in a minute.' : 'Somebody tore this one off the wall. If it’s a prompt, maybe its day hasn’t come yet.'}</p>
            <p><a class="paper-btn dark" href="/">See today’s prompt</a> <a class="paper-btn" href="/archive">Browse past prompts</a></p>`
  });
}

module.exports = {
  SITE_URL, escapeHtml, formatDate, caraUrl, titleCaseChicago,
  dayPage, archivePage, randomPage, aiPolicyPage, notFoundPage
};
