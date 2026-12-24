// The checked photo list for refs.js. lib/photos.json holds
//   words:  what someone taps -> the photo set it uses ("space whale" -> "humpback whale")
//   photos: each set's photos, all looked at before they were added
// Edit it with `npm run photos`.
const { words, photos } = require('./photos.json');

const SMALL_WORDS = /^(in|on|at|to|with|under|over|of|by|and|a|an|the|for|from)$/;

// "three-eyed sleepy penguin" isn't in the list, so drop words from the front until something is
function photosFor(query) {
  let left = String(query).toLowerCase().trim().split(/\s+/).slice(0, 12);
  while (left.length) {
    const phrase = left.join(' ');
    const set = Object.hasOwn(words, phrase) ? words[phrase] : null;
    if (set && photos[set] && photos[set].length) return photos[set].map(forBrowser);
    left = left.slice(1);
    while (left.length > 1 && SMALL_WORDS.test(left[0])) left.shift();
  }
  return [];
}

function forBrowser({ file, thumb, width, height, by, license }) {
  return {
    title: file.replace(/^File:|\.\w+$/g, ''),
    thumb,
    big: !thumb.includes('/thumb/') ? thumb : width > 960 ? thumb.replace(/330px-(?=[^/]*$)/, '960px-') : thumb.replace('//thumb.', '//upload.').replace('/thumb/', '/').replace(/\/[^/]*$/, ''),
    shape: width / height,
    page: 'https://commons.wikimedia.org/wiki/' + encodeURIComponent(file.replace(/ /g, '_')),
    by, license
  };
}

module.exports = { photosFor };
