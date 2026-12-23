// Server-rendered pages for the Color Wall design: today's flyer, one page per daily prompt,
// the archive, the random idea page, the AI policy and the 404. Plain template strings.
//
// Every page is one ".wall" inside "#track". wall.js swaps walls in place when a tab is torn,
// so a page must work on its own (real links, no JavaScript needed to read it).

const { titleCaseChicago } = require('./lib/titleCase');
const colors = require('./lib/colors');
const { setPoster } = require('./lib/poster');

const SITE_URL = (process.env.SITE_URL || 'https://whatdoidraw.com').replace(/\/$/, '');
const DARK_WALL = '#2E2E2E';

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

// Prompt type size by length: [desktop px, mobile px]
function sizeFor(text) {
  const n = text.length;
  const f = n <= 32 ? 1 : n <= 44 ? 0.88 : n <= 58 ? 0.76 : n <= 72 ? 0.66 : 0.58;
  return [Math.round(92 * f), Math.round(46 * f)];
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

const SQUIGGLE = `<svg class="squiggle" width="300" height="22" viewBox="0 0 240 22" aria-hidden="true"><path d="M3 12 C 30 4, 55 18, 82 10 S 135 4, 160 12 S 210 18, 237 8" fill="none" stroke-width="5" stroke-linecap="round"/></svg>`;

function stamp(prompt) {
  const id = `stamp-${escapeHtml(prompt.id)}`;
  return `<svg class="stamp" viewBox="0 0 200 200" aria-hidden="true"><defs><path id="${id}" d="M100,100 m-72,0 a72,72 0 1,1 144,0 a72,72 0 1,1 -144,0"/></defs>
        <g><circle cx="100" cy="100" r="93" fill="none" stroke-width="5"/><circle cx="100" cy="100" r="57" fill="none" stroke-width="2.5"/>
        <text font-weight="700" font-size="15" letter-spacing="3"><textPath href="#${id}">WHAT DO I DRAW · DAILY PROMPT · </textPath></text>
        <text x="100" y="99" text-anchor="middle" font-weight="900" font-size="30">№${escapeHtml(prompt.id)}</text>
        <text x="100" y="124" text-anchor="middle" font-weight="700" font-size="14" letter-spacing="2">${stampDate(prompt.date)}</text></g></svg>`;
}

// Email signup on a pinned note (handled by signup.js)
function signupNote(source) {
  return `
      <aside class="note pinned" aria-labelledby="signup-${source}">
        <span class="pin" aria-hidden="true"></span>
        <h2 id="signup-${source}">Get the daily prompt by email</h2>
        <p>One prompt every morning. Unsubscribe anytime.</p>
        <span class="aside">one a day, no spam!</span>
        <form class="signup-form" data-source="${escapeHtml(source)}" novalidate>
          <label for="email-${source}" class="sr">Email address</label>
          <input type="email" id="email-${source}" name="email" placeholder="you@example.com" autocomplete="email" required>
          <input type="text" name="website" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">
          <button type="submit">Pin me up</button>
        </form>
        <p class="signup-message" role="status" aria-live="polite"></p>
      </aside>`;
}

// Six tear-off tabs. First = previous day (when there is one), last = next day (when there is
// one), the rest = a random idea. On phones the 4th and 5th are hidden.
function tabs(prompt, today) {
  const prevHref = prompt.previous ? `/prompt/${prompt.previous}` : null;
  const nextHref = prompt.next ? (prompt.next === today ? '/' : `/prompt/${prompt.next}`) : null;
  const kinds = ['random', 'random', 'random', 'random', 'random', 'random'];
  if (prevHref) kinds[0] = 'prev';
  if (nextHref) kinds[5] = 'next';
  return kinds.map(kind => {
    if (kind === 'prev') {
      return `<a class="tab prev" data-kind="prev" data-dir="-1" href="${prevHref}" aria-label="Tear for previous day's idea, ${escapeHtml(longDay(prompt.previous))}"><span><b class="arrow">←</b> Tear for<br>previous day's idea</span></a>`;
    }
    if (kind === 'next') {
      return `<a class="tab next" data-kind="next" data-dir="1" href="${nextHref}" aria-label="Tear for next day's idea, ${escapeHtml(longDay(prompt.next))}"><span>Tear for<br>next day's idea <b class="arrow">→</b></span></a>`;
    }
    return `<a class="tab random" data-kind="random" data-dir="1" href="/random" aria-label="Tear for a random idea"><span>Tear for a<br>random idea</span></a>`;
  }).join('');
}

// A prompt set like a poster: every line sized to the full width (see lib/poster.js)
function posterLines(text, ratio) {
  return setPoster(text, ratio).map((l, i) =>
    `<span class="line" style="--k:${l.k};--i:${i}">${escapeHtml(l.text)} </span>`).join('');
}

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

// Past prompts pasted edge to edge, with the signup poster among them
function olderFlyers(list, exclude, source) {
  const items = (list || []).filter(p => p.date !== exclude).slice(0, 8).map(miniFlyer);
  items.splice(3, 0, signupPoster(source));
  return `
    <section class="older" aria-labelledby="older-h">
      <div class="older-head">
        <h2 id="older-h" class="wall-heading">Older flyers</h2>
        <p class="tally">Missed one? Draw it now.</p>
        <a class="paper-btn" href="/archive">All past prompts →</a>
      </div>
      <div class="paste-up">${items.join('')}
      </div>
    </section>`;
}

// The tray of markers that replaces the tabs while you draw
function tray(hex) {
  const day = colors.wallColor(hex);
  const inks = [['#2E2E2E', 'Black'], [day, 'Today’s colour'], ['#EE6C4D', 'Coral'], ['#F4D35E', 'Yellow'], ['#059669', 'Green'], ['#0891B2', 'Teal']]
    .filter(([c], i) => i < 2 || c !== day);
  const marker = ([c, name], i) => `<button type="button" class="marker" data-color="${c}" aria-label="${name} marker" aria-pressed="${i === 0}" style="--ink:${c}"><i></i></button>`;
  const icon = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  return `<div class="tray" role="group" aria-label="Drawing tools" inert>
            <div class="markers">${inks.map(marker).join('')}<button type="button" class="marker eraser" data-color="erase" aria-label="Eraser" aria-pressed="false"><i></i></button></div>
            <div class="tools">
              <div class="nibs">${[[3, 'Fine'], [7, 'Medium'], [26, 'Fat']].map(([s, n]) => `<button type="button" class="nib" data-size="${s}" aria-label="${n} tip" aria-pressed="${s === 7}"><i></i></button>`).join('')}</div>
              <button type="button" class="tool undo" aria-label="Undo">${icon('M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3')}</button>
              <button type="button" class="tool clear" aria-label="Start over">${icon('M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13')}</button>
              <button type="button" class="tool timer" aria-label="Timer off. Press to set one minute."><span>Timer</span></button>
              <button type="button" class="pin-it quiet">Never mind</button>
            </div>
          </div>`;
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
  <script src="/draw.js"></script>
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

  const body = `
      <main id="content" class="day">
        <div class="flyer poster" data-date="${prompt.date}" data-prompt="${escapeHtml(text)}" data-hashtag="${escapeHtml(prompt.hashtag)}">
          ${TAPE}
          <section class="sheet" aria-labelledby="prompt-title">
            <div class="poster-top">
              <span class="kicker${isToday ? '' : ' past'}">${isToday ? 'Today you should draw' : `The prompt for ${escapeHtml(longDay(prompt.date))}`}</span>
              ${stamp(prompt)}
            </div>
            <div class="type"><h1 id="prompt-title" tabindex="-1">${posterLines(text, 0.4)}</h1></div>
            <canvas class="ink" aria-hidden="true"></canvas>
            <div class="meta">
              <button type="button" class="draw-btn"><img src="/pencil.png" alt="" width="30" height="30"><span>Draw it here</span></button>
              <button type="button" class="link save-img" hidden>Save image</button>
              <button type="button" class="link share" data-share-text="${escapeHtml(`${isToday ? 'Today you should draw' : `The drawing prompt for ${longDay(prompt.date)}`}: ${text} ✏️ ${prompt.hashtag}`)}" data-share-url="${escapeHtml(shareUrl)}">Share</button>
              <a class="link" href="${escapeHtml(caraUrl(prompt.hashtag))}" target="_blank" rel="noopener noreferrer">See it on Cara</a>
              <span class="post">Post it with ${escapeHtml(prompt.hashtag)}</span>
            </div>
          </section>
          <div class="dock">
            <div class="tabs" role="group" aria-label="Tear-off tabs">${tabs(prompt, today)}</div>
            ${tray(prompt.background_color || '#2563EB')}
          </div>
        </div>
        <p class="under">New prompt every midnight (US Eastern). Same one for everyone. Draw it your way!</p>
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
    wallHex: prompt.background_color || '#2563EB',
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

const VIBES = ['Any', 'Happy', 'Quirky', 'Chill', 'Spooky', 'Adventure', 'Sci-Fi', 'Fantasy'];

function radioGroup(name, legend, options) {
  return `<fieldset id="g-${name}"><legend>${legend}</legend><div class="opts">${options.map(([value, label], i) =>
    `<label class="opt"><input type="radio" name="${name}" value="${value}"${i === 0 ? ' checked' : ''}><span>${label}</span></label>`).join('')}</div></fieldset>`;
}

// Random idea page (interim, until the ball pile). Filters live on the back of the strip.
function randomPage({ prompt, apiUrl }) {
  const text = titleCaseChicago(prompt.prompt);
  const [d, m] = sizeFor(text);
  const body = `
      <main id="content" class="random">
        <div class="flyer">
          ${TAPE}
          <section class="sheet" aria-labelledby="prompt-title">
            <span class="kicker">Maybe you could draw…</span>
            <h1 id="prompt-title" tabindex="-1" style="--size:${Math.round(d * 0.9)}px;--size-m:${m}px">${escapeHtml(text)}</h1>
            ${SQUIGGLE}
            <div class="row">
              <button type="button" class="pull" id="pull">↻ Pull a new idea</button>
              <button type="button" class="small share" data-share-text="${escapeHtml(`Can you draw ${text}? ✏️ #WDID`)}" data-share-url="${SITE_URL}/random">Share</button>
              <a class="small" href="/" data-dir="-1">← Today’s prompt</a>
            </div>
          </section>
          <div class="stage" id="stage">
            <div class="strip" id="strip">
              <div class="face front" id="front" role="group" aria-label="Filters. Choose a tab to change them.">
                <button type="button" class="ftab" data-focus="vibe" aria-controls="back" aria-expanded="false"><span class="k">Vibe</span><span class="v" data-show="vibe">Any</span></button>
                <button type="button" class="ftab" data-focus="critters" aria-controls="back" aria-expanded="false"><span class="k">Critters</span><span class="v" data-show="critters">Some</span></button>
                <button type="button" class="ftab" data-focus="stuff" aria-controls="back" aria-expanded="false"><span class="k">Stuff</span><span class="v" data-show="stuff">Some</span></button>
                <button type="button" class="ftab" data-focus="place" aria-controls="back" aria-expanded="false"><span class="k">Place</span><span class="v" data-show="place">No</span></button>
                <button type="button" class="ftab flipme" data-focus="vibe" aria-controls="back" aria-expanded="false"><span class="k">Filters</span><span class="v">Flip it ↻</span></button>
              </div>
              <form class="face back" id="back" inert aria-label="Pick your filters">
                <h2>Pick your filters</h2>
                <p class="back-note">This is the back of the strip. Pick, then flip it back.</p>
                <div class="groups">
                  ${radioGroup('vibe', 'Vibe', VIBES.map(v => [v, v]))}
                  ${radioGroup('critters', 'Critters', [['Some', 'Some'], ['No', 'None'], ['Only', 'Only critters']])}
                  ${radioGroup('stuff', 'Stuff &amp; things', [['Some', 'Some'], ['No', 'None'], ['Only', 'Only stuff']])}
                  <div class="place">
                    ${radioGroup('place', 'Add a place', [['No', 'No place'], ['Yes', 'Add a place']])}
                    <button type="submit" class="done">Done, flip it back ↻</button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        </div>
        <div class="side">
${signupNote('random')}
          <p class="sticky">Tap a tab on the strip to flip it over and pick a vibe, critters, stuff or a place.</p>
        </div>
      </main>`;
  return page({
    title: 'Random drawing idea | What Do I Draw?',
    description: 'Pull a random drawing prompt. Pick a vibe, critters, stuff and a place to steer it.',
    path: '/random',
    apiUrl, body,
    wallHex: prompt.background_color || '#DB2777',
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
