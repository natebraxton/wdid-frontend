// Server-rendered pages: one page per daily prompt, the full archive, the AI
// policy and the shared head/footer. Plain template strings, no framework.

const SITE_URL = (process.env.SITE_URL || 'https://whatdoidraw.com').replace(/\/$/, '');

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function titleCase(text) {
  return String(text || '').replace(/\b\w/g, c => c.toUpperCase());
}

// "2026-12-18" -> "December 18, 2026" (dates are plain calendar days, so use UTC)
function formatDate(date, month = 'long') {
  return new Date(date + 'T12:00:00Z').toLocaleDateString('en-US', {
    month, day: 'numeric', year: 'numeric', timeZone: 'UTC'
  });
}

function caraUrl(hashtag) {
  return `https://cara.app/search?q=${encodeURIComponent(String(hashtag || '#WDID').replace('#', ''))}`;
}

// Analytics, unchanged from index.html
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

// Meta tags for search engines and link previews. Also used on the home page.
function metaTags({ title, description, path, image, apiUrl }) {
  const url = SITE_URL + path;
  const imageUrl = image ? SITE_URL + image : `${SITE_URL}/webclip-256.png`;
  return `
    <link rel="canonical" href="${escapeHtml(url)}">
    <meta name="robots" content="noai, noimageai">
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="What Do I Draw?">
    <meta property="og:title" content="${escapeHtml(title)}">
    <meta property="og:description" content="${escapeHtml(description)}">
    <meta property="og:url" content="${escapeHtml(url)}">
    <meta property="og:image" content="${escapeHtml(imageUrl)}">
    ${image ? '<meta property="og:image:width" content="1200">\n    <meta property="og:image:height" content="630">' : ''}
    <meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}">
    <meta name="twitter:title" content="${escapeHtml(title)}">
    <meta name="twitter:description" content="${escapeHtml(description)}">
    <meta name="twitter:image" content="${escapeHtml(imageUrl)}">
    <script>window.WDID_API = ${JSON.stringify(apiUrl)};</script>`;
}

// Email signup, intro and links. Shared by every page, including the home page.
function siteFooter({ source }) {
  return `
    <section class="site-info" aria-labelledby="site-info-heading">
        <div class="site-info-card">
            <h2 id="site-info-heading">A new drawing prompt every day</h2>
            <p>Every day at midnight (US Eastern), everyone gets the same prompt. Draw it in any style or medium, post it with that day's hashtag, and see how other artists drew it. Want something else? Tap <strong>Random Idea</strong> and use the filters to steer it.</p>

            <h3>Get the daily prompt by email</h3>
            <p>One prompt every morning. Unsubscribe anytime.</p>
            <form class="signup-form" data-source="${escapeHtml(source)}" novalidate>
                <label for="signup-email" class="visually-hidden">Email address</label>
                <input type="email" id="signup-email" name="email" placeholder="you@example.com" autocomplete="email" required>
                <input type="text" name="website" class="signup-hp" tabindex="-1" autocomplete="off" aria-hidden="true">
                <button type="submit">Sign up</button>
            </form>
            <p class="signup-message" role="status" aria-live="polite"></p>
        </div>
        <nav class="site-links" aria-label="Site">
            <a href="/">Today's prompt</a>
            <a href="/archive">Past prompts</a>
            <a href="/ai-policy">How we use AI</a>
            <a href="https://cara.app/search?q=WDID" target="_blank" rel="noopener noreferrer">#WDID art on Cara</a>
        </nav>
    </section>
    <script src="/signup.js" defer></script>`;
}

// Layout for every page except the home page (which is index.html)
function layout({ title, description, path, image, background, apiUrl, body, source }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}">
    <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png">
    <link rel="apple-touch-icon" sizes="256x256" href="/webclip-256.png">
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200" />
    <link rel="stylesheet" href="/styles.css">
    ${metaTags({ title, description, path, image, apiUrl })}
    ${ANALYTICS}
</head>
<body class="static-page" style="background-color: ${escapeHtml(background)};">
    <header class="top-bar">
        <div class="logo-section">
            <a href="/" class="logo-link">
                <img src="/wdid-logo.png" alt="What Do I Draw? home" class="site-logo">
            </a>
        </div>
        <nav class="page-nav" aria-label="Main">
            <a href="/">Today</a>
            <a href="/#random">Random idea</a>
            <a href="/archive">Past prompts</a>
        </nav>
    </header>
    <main class="container">
${body}
    </main>
${siteFooter({ source })}
</body>
</html>`;
}

function promptPage({ prompt, today, apiUrl }) {
  const isToday = prompt.date === today;
  const longDate = formatDate(prompt.date);
  const text = titleCase(prompt.prompt);
  const title = `Draw ${text} | Drawing prompt for ${longDate} | What Do I Draw?`;
  const description = `Drawing prompt for ${longDate}: ${prompt.prompt.toLowerCase()}. Draw it, post it with ${prompt.hashtag}, and see how other artists drew it.`;

  const previous = prompt.previous
    ? `<a class="day-nav-link" href="/prompt/${prompt.previous}" rel="prev"><span class="material-symbols-outlined" aria-hidden="true">chevron_left</span>${escapeHtml(formatDate(prompt.previous, 'short'))}</a>`
    : '<span></span>';
  const next = prompt.next
    ? `<a class="day-nav-link" href="/prompt/${prompt.next}" rel="next">${escapeHtml(formatDate(prompt.next, 'short'))}<span class="material-symbols-outlined" aria-hidden="true">chevron_right</span></a>`
    : '<span></span>';

  const body = `
        <section class="prompt-page">
            <div class="prompt-card" style="transform: rotate(-1deg);">
                <p class="prompt-label">${isToday ? 'TODAY YOU SHOULD DRAW' : `THE PROMPT FOR ${escapeHtml(longDate.toUpperCase())}`}</p>
                <h1 class="prompt-content">${escapeHtml(text)}</h1>
                <a class="hashtag-link" href="${escapeHtml(caraUrl(prompt.hashtag))}" target="_blank" rel="noopener noreferrer">See ${escapeHtml(prompt.hashtag)} art on Cara</a>
            </div>
            <nav class="day-nav" aria-label="Other days">
                ${previous}
                ${isToday ? '<a class="day-nav-link day-nav-today" href="/archive">All past prompts</a>' : '<a class="day-nav-link day-nav-today" href="/">Today\'s prompt</a>'}
                ${next}
            </nav>
            <p class="prompt-page-tip">Post your drawing with <strong>${escapeHtml(prompt.hashtag)}</strong> so other artists can find it.</p>
        </section>`;

  return layout({
    title, description, apiUrl, body,
    path: `/prompt/${prompt.date}`,
    image: `/og/${prompt.date}.png`,
    background: prompt.background_color || '#2563EB',
    source: 'prompt-page'
  });
}

function archivePage({ data, apiUrl }) {
  const { prompts, page, totalPages, total } = data;
  const cards = prompts.map(p => `
            <a href="/prompt/${p.date}" class="archive-item" style="background-color: ${escapeHtml(p.background_color || '#2563EB')};">
                <div class="archive-date">${escapeHtml(formatDate(p.date, 'short'))}</div>
                <h2 class="archive-prompt">${escapeHtml(titleCase(p.prompt))}</h2>
                <div class="archive-hashtag">${escapeHtml(p.hashtag)}</div>
            </a>`).join('');

  const pageLink = (n, label, rel) => `<a class="archive-page-btn" href="/archive${n > 1 ? `?page=${n}` : ''}" rel="${rel}">${label}</a>`;
  const pagination = totalPages > 1 ? `
            <nav class="archive-pagination" aria-label="Archive pages">
                ${page > 1 ? pageLink(page - 1, '<span class="material-symbols-outlined" aria-hidden="true">chevron_left</span>Newer', 'prev') : '<span></span>'}
                <span class="archive-page-info">Page ${page} of ${totalPages}</span>
                ${page < totalPages ? pageLink(page + 1, 'Older<span class="material-symbols-outlined" aria-hidden="true">chevron_right</span>', 'next') : '<span></span>'}
            </nav>` : '';

  const body = `
        <section class="archive-page">
            <div class="archive-header">
                <h1>PAST PROMPTS</h1>
            </div>
            <p class="archive-intro">All ${total} daily prompts, newest first. Missed one? Draw it now.</p>
            <div class="archive-grid">${cards}
            </div>
            ${pagination}
        </section>`;

  return layout({
    title: page > 1 ? `Past drawing prompts, page ${page} | What Do I Draw?` : 'Past drawing prompts | What Do I Draw?',
    description: `Every daily drawing prompt from What Do I Draw?, ${total} so far. Pick one you missed and draw it.`,
    path: page > 1 ? `/archive?page=${page}` : '/archive',
    background: '#353535',
    apiUrl, body,
    source: 'archive'
  });
}

function aiPolicyPage({ apiUrl }) {
  const body = `
        <article class="content-page">
            <h1>How we use AI</h1>
            <p class="content-lead">What Do I Draw? is made by a human artist for human artists. Here's exactly where AI fits in, and where it doesn't.</p>

            <h2>Where we use AI</h2>
            <ul>
                <li><strong>Building the site.</strong> We use AI coding tools to help write and fix the code that runs What Do I Draw?</li>
                <li><strong>Help with words.</strong> AI helps us brainstorm and proofread site copy, emails and the word lists prompts are built from. A person reviews and edits everything before it goes live.</li>
            </ul>

            <h2>Where we never use AI</h2>
            <ul>
                <li><strong>No AI art.</strong> We don't generate images or artwork, and we never will. Every prompt is just words. The drawing is yours.</li>
                <li><strong>No training on your work.</strong> Art shared on What Do I Draw? will never be used to train AI models, and we won't sell or license it to anyone who would.</li>
                <li><strong>We block AI scrapers.</strong> We tell the known AI training crawlers not to collect anything from this site, and mark our pages as off-limits for AI training. We can't promise every scraper obeys, but we keep the list up to date.</li>
            </ul>

            <h2>What we ask of you</h2>
            <ul>
                <li>Share only art you made yourself. AI-generated images don't belong in #WDID, and we'll remove them anywhere we host art.</li>
            </ul>
        </article>`;

  return layout({
    title: 'How we use AI | What Do I Draw?',
    description: 'What Do I Draw? is made by a human for human artists. We use AI to help write code and copy, never to make art, and we never train AI on your work.',
    path: '/ai-policy',
    background: '#353535',
    apiUrl, body,
    source: 'ai-policy'
  });
}

function notFoundPage({ apiUrl, error = false }) {
  const body = `
        <article class="content-page">
            <h1>${error ? 'Something went wrong' : 'No prompt here'}</h1>
            <p class="content-lead">${error ? "We couldn't load this page. Please try again in a minute." : "There's nothing on this page. If it's a prompt, maybe its day hasn't come yet."}</p>
            <p><a href="/">See today's prompt</a> or <a href="/archive">browse past prompts</a>.</p>
        </article>`;
  return layout({
    title: error ? 'Error | What Do I Draw?' : 'Not found | What Do I Draw?',
    description: 'Page not found.',
    path: '/404',
    background: '#353535',
    apiUrl, body,
    source: 'not-found'
  });
}

module.exports = {
  SITE_URL, escapeHtml, titleCase, formatDate, caraUrl,
  metaTags, siteFooter, promptPage, archivePage, aiPolicyPage, notFoundPage
};
