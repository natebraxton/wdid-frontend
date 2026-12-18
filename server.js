const express = require('express');
const fs = require('fs');
const path = require('path');
const pages = require('./pages');
const { renderPromptImage } = require('./og');

const app = express();
const PORT = process.env.PORT || 3000;
const API_URL = (process.env.API_URL || 'https://wdid-api-production.up.railway.app').replace(/\/$/, '');
const { SITE_URL } = pages;

const INDEX_HTML = fs.readFileSync(path.join(__dirname, 'public', 'index.html'), 'utf8');

// Today's date in US Eastern, the same "today" the API uses
function todayET() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
}

function isValidDate(date) {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && !isNaN(Date.parse(date));
}

// ============================================
// API CALLS, CACHED IN MEMORY
// ============================================

const cache = new Map();

// GET from the API. Returns parsed JSON, or null for a 404.
async function apiGet(apiPath, ttlSeconds) {
  const hit = cache.get(apiPath);
  if (hit && hit.expires > Date.now()) return hit.value;

  const response = await fetch(API_URL + apiPath, { signal: AbortSignal.timeout(5000) });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`API ${apiPath} returned ${response.status}`);
  const value = await response.json();

  if (cache.size > 500) cache.clear();
  cache.set(apiPath, { value, expires: Date.now() + ttlSeconds * 1000 });
  return value;
}

// A past day's prompt never changes; today's gets its "next" link tomorrow
function promptTtl(date) {
  return date < todayET() ? 3600 : 60;
}

// ============================================
// HOME PAGE: index.html with today's prompt filled in
// ============================================

// Today's prompt goes into the HTML, so search engines and link previews see
// it. app.js then takes over as before.
function renderHome(prompt) {
  let html = INDEX_HTML.replace('<!--SERVER_FOOTER-->', pages.siteFooter({ source: 'home' }));

  if (!prompt) {
    return html.replace('<!--SERVER_META-->', pages.metaTags({
      title: 'What Do I Draw? - Daily Drawing Prompts',
      description: 'A new drawing prompt every day, plus a random prompt generator with mood filters.',
      path: '/',
      apiUrl: API_URL
    }));
  }

  const text = pages.titleCase(prompt.prompt);
  html = html
    .replace('<!--SERVER_META-->', pages.metaTags({
      title: 'What Do I Draw? - Daily Drawing Prompts',
      description: `Today's drawing prompt: ${prompt.prompt.toLowerCase()}. A new prompt every day, plus a random prompt generator for when you need more ideas.`,
      path: '/',
      image: `/og/${prompt.date}.png`,
      apiUrl: API_URL
    }))
    .replace('<body>', `<body style="background-color: ${pages.escapeHtml(prompt.background_color || '#2563EB')};">`)
    .replace(
      '<div class="loader">Loading today\'s prompt...</div>',
      pages.escapeHtml(text)
    )
    .replace(
      '<a id="daily-hashtag" href="#" target="_blank" rel="noopener noreferrer" class="hashtag-link" style="display: none;">\n                        View #WDID inspired art on Cara.app\n                    </a>',
      `<a id="daily-hashtag" href="${pages.escapeHtml(pages.caraUrl(prompt.hashtag))}" target="_blank" rel="noopener noreferrer" class="hashtag-link">See ${pages.escapeHtml(prompt.hashtag)} art on Cara</a>`
    );
  return html;
}

app.get(['/', '/index.html'], async (req, res) => {
  let prompt = null;
  try {
    prompt = await apiGet('/api/daily', 60);
  } catch (error) {
    // The page still works: app.js loads the prompt in the browser
    console.error('Home: could not load daily prompt:', error.message);
  }
  res.set('Cache-Control', 'public, max-age=60');
  res.send(renderHome(prompt));
});

// ============================================
// PROMPT PAGES, ARCHIVE, AI POLICY
// ============================================

app.get('/prompt/:date', async (req, res, next) => {
  try {
    const { date } = req.params;
    if (!isValidDate(date)) return next();
    const prompt = await apiGet(`/api/prompt/${date}`, promptTtl(date));
    if (!prompt) return next();
    res.set('Cache-Control', `public, max-age=${promptTtl(date)}`);
    res.send(pages.promptPage({ prompt, today: todayET(), apiUrl: API_URL }));
  } catch (error) {
    next(error);
  }
});

app.get('/archive', async (req, res, next) => {
  try {
    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const data = await apiGet(`/api/prompts?page=${page}&limit=48`, 300);
    if (!data || (page > 1 && data.prompts.length === 0)) return next();
    res.set('Cache-Control', 'public, max-age=300');
    res.send(pages.archivePage({ data, apiUrl: API_URL }));
  } catch (error) {
    next(error);
  }
});

app.get('/ai-policy', (req, res) => {
  res.set('Cache-Control', 'public, max-age=3600');
  res.send(pages.aiPolicyPage({ apiUrl: API_URL }));
});

// ============================================
// SHARE IMAGES
// ============================================

const imageCache = new Map();

app.get('/og/:date.png', async (req, res, next) => {
  try {
    const { date } = req.params;
    if (!isValidDate(date)) return next();

    let png = imageCache.get(date);
    if (!png) {
      const prompt = await apiGet(`/api/prompt/${date}`, promptTtl(date));
      if (!prompt) return next();
      png = renderPromptImage({
        prompt: prompt.prompt,
        label: `DAILY PROMPT · ${pages.formatDate(date, 'short').toUpperCase()}`,
        hashtag: prompt.hashtag,
        color: prompt.background_color || '#2563EB'
      });
      if (imageCache.size > 200) imageCache.clear();
      imageCache.set(date, png);
    }

    res.set('Content-Type', 'image/png');
    res.set('Cache-Control', 'public, max-age=86400');
    res.send(png);
  } catch (error) {
    next(error);
  }
});

// ============================================
// SEARCH ENGINES AND CRAWLERS
// ============================================

app.get('/sitemap.xml', async (req, res, next) => {
  try {
    const data = await apiGet('/api/prompts?page=1&limit=1000', 3600);
    const urls = [
      { loc: '/', changefreq: 'daily' },
      { loc: '/archive', changefreq: 'daily' },
      { loc: '/ai-policy', changefreq: 'monthly' },
      ...(data?.prompts || []).map(p => ({ loc: `/prompt/${p.date}`, lastmod: p.date }))
    ];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `  <url><loc>${SITE_URL}${u.loc}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}${u.changefreq ? `<changefreq>${u.changefreq}</changefreq>` : ''}</url>`).join('\n')}
</urlset>`;
    res.set('Content-Type', 'application/xml');
    res.set('Cache-Control', 'public, max-age=3600');
    res.send(xml);
  } catch (error) {
    next(error);
  }
});

// AI training crawlers are blocked (see /ai-policy). AI search crawlers and
// regular search engines are allowed, so people can still find the site.
const AI_TRAINING_CRAWLERS = [
  'GPTBot', 'ClaudeBot', 'anthropic-ai', 'CCBot', 'Google-Extended',
  'Applebot-Extended', 'Bytespider', 'meta-externalagent', 'cohere-training-data-crawler',
  'Diffbot', 'omgili', 'Timpibot'
];

app.get('/robots.txt', (req, res) => {
  res.type('text/plain').send(
    AI_TRAINING_CRAWLERS.map(bot => `User-agent: ${bot}\nDisallow: /`).join('\n\n') +
    `\n\nUser-agent: *\nDisallow: /admin.html\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`
  );
});

// ============================================
// STATIC FILES AND ERRORS
// ============================================

app.use(express.static(path.join(__dirname, 'public'), { index: false }));

app.use((req, res) => {
  res.status(404).send(pages.notFoundPage({ apiUrl: API_URL }));
});

app.use((error, req, res, next) => {
  console.error(`Error on ${req.path}:`, error);
  res.status(500).send(pages.notFoundPage({ apiUrl: API_URL, error: true }));
});

app.listen(PORT, () => {
  console.log(`WDID Frontend running on port ${PORT}`);
});
