// npm run photos: a page for looking through the photo list and swapping photos.
// Runs on this computer only (port 3112) and saves straight to lib/photos.json.
const express = require('express');
const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, '..', 'lib', 'photos.json');
const read = () => JSON.parse(fs.readFileSync(FILE, 'utf8'));

// One photo per line, so changes are easy to see in git
function save(list) {
  const sets = Object.keys(list.photos).sort().map(k =>
    `    ${JSON.stringify(k)}: [${list.photos[k].map(p => '\n      ' + JSON.stringify(p)).join(',')}${list.photos[k].length ? '\n    ' : ''}]`);
  const words = Object.keys(list.words).sort().map(k => `    ${JSON.stringify(k)}: ${JSON.stringify(list.words[k])}`);
  fs.writeFileSync(FILE + '.tmp', `{\n  "words": {\n${words.join(',\n')}\n  },\n  "photos": {\n${sets.join(',\n')}\n  }\n}\n`);
  fs.renameSync(FILE + '.tmp', FILE);
}

const strip = html => String(html || '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

// "https://commons.wikimedia.org/wiki/File:Red_fox.jpg" -> an entry for the list
async function lookUp(link) {
  const m = decodeURIComponent(String(link)).match(/File:[^?#|]+/);
  if (!m) throw new Error('That isn’t a Wikimedia Commons photo link. It should have “File:” in it.');
  const response = await fetch('https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({
    action: 'query', format: 'json', formatversion: 2, titles: m[0].replace(/_/g, ' '), prop: 'imageinfo',
    iiprop: 'url|size|mime|extmetadata', iiurlwidth: 330, iiextmetadatafilter: 'Artist|LicenseShortName'
  }), { headers: { 'User-Agent': 'photo-list-editor/1.0' }, signal: AbortSignal.timeout(9000) });
  const page = (await response.json()).query.pages[0], info = page.imageinfo && page.imageinfo[0];
  if (!info || !/^image\/(jpeg|png|webp)$/.test(info.mime)) throw new Error('Couldn’t find a photo at that link.');
  const meta = info.extmetadata || {};
  return {
    file: page.title, thumb: info.thumburl.split('?')[0], width: info.width, height: info.height,
    by: strip(meta.Artist && meta.Artist.value).slice(0, 60) || 'Unknown', license: strip(meta.LicenseShortName && meta.LicenseShortName.value) || 'See page'
  };
}

module.exports = { save };
if (require.main === module) {
  const app = express();
  app.use(express.json());
  // Only this page may make changes, not some other site open in the same browser
  app.use((req, res, next) => req.method === 'GET' || req.is('application/json') ? next() : res.status(403).end());
  app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'photos.html')));
  app.get('/list', (req, res) => res.json(read()));
  app.post('/remove', (req, res) => {
    const list = read(), set = list.photos[req.body.set];
    if (!set) return res.status(404).json({ error: 'No such word.' });
    list.photos[req.body.set] = set.filter(p => p.file !== req.body.file);
    save(list);
    res.json({ ok: true });
  });
  app.post('/add', async (req, res) => {
    try {
      if (!read().photos[req.body.set]) throw new Error('No such word.');
      const photo = req.body.photo && /^https:\/\/(upload|thumb)\.wikimedia\.org\//.test(req.body.photo.thumb) ? req.body.photo : await lookUp(req.body.link);
      const list = read(), set = list.photos[req.body.set];
      if (set.some(p => p.file === photo.file)) throw new Error('That photo is already there.');
      set.splice(Number.isInteger(req.body.at) ? req.body.at : set.length, 0, photo);
      save(list);
      res.json(photo);
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });
  const port = process.env.PORT || 3112;
  app.listen(port, '127.0.0.1', () => console.log(`Photo list: http://localhost:${port}`));
}
