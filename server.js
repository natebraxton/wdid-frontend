const express = require('express');
const path = require('path');
const pages = require('./pages');
const { renderPromptImage } = require('./og');
const { photosFor } = require('./lib/photos');

const app = express();
const PORT = process.env.PORT || 3000;
const API_URL = (process.env.API_URL || 'https://wdid-api-production.up.railway.app').replace(/\/$/, '');
const { SITE_URL } = pages;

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

// A random prompt for the first paint of /random (not cached)
async function apiRandom() {
  const response = await fetch(API_URL + '/api/random', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ includeScene: false, filters: { animalRarity: 'Some', objectRarity: 'Some' } }),
    signal: AbortSignal.timeout(5000)
  });
  if (!response.ok) throw new Error(`API /api/random returned ${response.status}`);
  return response.json();
}

// A past day's prompt never changes; today's gets its "next" link tomorrow
function promptTtl(date) {
  return date < todayET() ? 3600 : 60;
}

// Today's prompt with its previous/next dates
async function todaysPrompt() {
  const daily = await apiGet('/api/daily', 60);
  if (!daily) return null;
  const full = await apiGet(`/api/prompt/${daily.date}`, 60);
  return full || daily;
}

// The newest prompts, for the "Older flyers" wall
async function recentPrompts() {
  try {
    const data = await apiGet('/api/prompts?page=1&limit=11', 300);
    return data ? data.prompts : [];
  } catch (error) {
    console.error('Recent prompts failed:', error.message);
    return [];
  }
}

// ============================================
// PAGES
// ============================================

app.get(['/', '/index.html'], async (req, res, next) => {
  try {
    const [prompt, older] = await Promise.all([todaysPrompt(), recentPrompts()]);
    if (!prompt) return next(new Error('No daily prompt'));
    res.set('Cache-Control', 'public, max-age=60');
    res.send(pages.dayPage({ prompt, today: todayET(), older, apiUrl: API_URL }));
  } catch (error) {
    next(error);
  }
});

app.get('/prompt/:date', async (req, res, next) => {
  try {
    const { date } = req.params;
    if (!isValidDate(date)) return next();
    const [prompt, older] = await Promise.all([apiGet(`/api/prompt/${date}`, promptTtl(date)), recentPrompts()]);
    if (!prompt) return next();
    res.set('Cache-Control', `public, max-age=${promptTtl(date)}`);
    res.send(pages.dayPage({ prompt, today: todayET(), older, apiUrl: API_URL }));
  } catch (error) {
    next(error);
  }
});

app.get('/archive', async (req, res, next) => {
  try {
    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const [data, daily] = await Promise.all([
      apiGet(`/api/prompts?page=${page}&limit=24`, 300),
      apiGet('/api/daily', 60).catch(() => null)
    ]);
    if (!data || (page > 1 && data.prompts.length === 0)) return next();
    res.set('Cache-Control', 'public, max-age=300');
    res.send(pages.archivePage({ data, wallHex: daily?.background_color || '#7C3AED', apiUrl: API_URL }));
  } catch (error) {
    next(error);
  }
});

// Every day so far, for the "Pick a date" calendar
app.get('/archive/days', async (req, res, next) => {
  try {
    const data = await apiGet('/api/prompts?page=1&limit=1000', 300);
    res.set('Cache-Control', 'public, max-age=300');
    res.json((data?.prompts || []).map(p => [p.date, p.background_color, pages.titleCaseChicago(p.prompt)]));
  } catch (error) {
    next(error);
  }
});

app.get('/random', async (req, res, next) => {
  try {
    let prompt, empty = false;
    try {
      prompt = await apiRandom();
    } catch (error) {
      // The page still works: throw.js gets a prompt in the browser
      console.error('Random: first prompt failed:', error.message);
      prompt = { prompt: 'Throw a ball', background_color: '#DB2777' };
      empty = true;
    }
    res.set('Cache-Control', 'no-store');
    res.send(pages.randomPage({ prompt, empty, apiUrl: API_URL }));
  } catch (error) {
    next(error);
  }
});

app.get('/ai-policy', (req, res) => {
  res.set('Cache-Control', 'public, max-age=3600');
  res.send(pages.aiPolicyPage({ apiUrl: API_URL }));
});

// Photo references for refs.js, from the checked list only
app.get('/photos', (req, res) => {
  res.set('Cache-Control', 'public, max-age=3600');
  res.json(photosFor(typeof req.query.q === 'string' ? req.query.q.slice(0, 120) : ''));
});

// Shared modules for the browser
app.get(['/lib/titleCase.js', '/lib/colors.js', '/lib/poster.js'], (req, res) => {
  res.set('Cache-Control', 'public, max-age=3600');
  res.type('application/javascript').sendFile(path.join(__dirname, req.path));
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
        prompt: pages.titleCaseChicago(prompt.prompt),
        kicker: `Daily prompt · ${pages.formatDate(date, { month: 'short', day: 'numeric', year: 'numeric' })}`,
        hashtag: prompt.hashtag,
        id: prompt.id,
        date,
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
      { loc: '/random', changefreq: 'always' },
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
