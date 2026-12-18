// Share images (Open Graph) for prompts: 1200x630 PNG, drawn as SVG and
// rendered with resvg. Fonts and the scribble overlay are in /og-assets so this works on any host.

const fs = require('fs');
const path = require('path');
const { Resvg } = require('@resvg/resvg-js');

const FONT_FILES = [
  path.join(__dirname, 'og-assets', 'Inter-Bold.ttf'),
  path.join(__dirname, 'og-assets', 'Inter-Black.ttf')
];
const LOGO = 'data:image/png;base64,' +
  fs.readFileSync(path.join(__dirname, 'public', 'wdid-logo.png')).toString('base64');
const SCRIBBLES = 'data:image/png;base64,' +
  fs.readFileSync(path.join(__dirname, 'og-assets', 'scribbles.png')).toString('base64');

function escapeXml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function titleCase(text) {
  return String(text || '').replace(/\b\w/g, c => c.toUpperCase());
}

// Greedy word wrap by an average character width for Inter Black
function wrap(text, maxChars) {
  const lines = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    if (line && (line + ' ' + word).length > maxChars) {
      lines.push(line);
      line = word;
    } else {
      line = line ? line + ' ' + word : word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

// Largest font size that fits the prompt in 3 lines inside the card
function fitText(text) {
  const innerWidth = 900;
  for (const size of [80, 72, 64, 56, 50, 44, 40]) {
    const lines = wrap(text, Math.floor(innerWidth / (size * 0.62)));
    if (lines.length <= 3) return { size, lines };
  }
  return { size: 40, lines: wrap(text, Math.floor(innerWidth / (40 * 0.62))).slice(0, 4) };
}

function promptSvg({ prompt, label, hashtag, color }) {
  const { size, lines } = fitText(titleCase(prompt));
  const lineHeight = Math.round(size * 1.15);
  const cardTop = 150, cardHeight = 400;
  const textTop = cardTop + 70 + (cardHeight - 120 - lines.length * lineHeight) / 2 + size * 0.8;

  const text = lines.map((line, i) =>
    `<tspan x="600" y="${Math.round(textTop + i * lineHeight)}">${escapeXml(line)}</tspan>`
  ).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="${escapeXml(color)}"/>
  <image href="${SCRIBBLES}" x="0" y="-10" width="1200" height="675" preserveAspectRatio="xMidYMid slice"/>
  <image href="${LOGO}" x="420" y="24" width="360" height="90"/>
  <g transform="rotate(-1.2 600 350)">
    <rect x="${80 + 12}" y="${cardTop + 12}" width="1040" height="${cardHeight}" rx="24" fill="#000000" fill-opacity="0.3"/>
    <rect x="80" y="${cardTop}" width="1040" height="${cardHeight}" rx="24" fill="#ffffff" stroke="#2e2e2e" stroke-width="6"/>
    <text x="600" y="${cardTop + 52}" text-anchor="middle" font-family="Inter" font-weight="700" font-size="22" letter-spacing="1.5" fill="#969696">${escapeXml(label)}</text>
    <text text-anchor="middle" font-family="Inter" font-weight="900" font-size="${size}" fill="#2e2e2e">${text}</text>
    <text x="600" y="${cardTop + cardHeight - 34}" text-anchor="middle" font-family="Inter" font-weight="700" font-size="26" fill="#2e2e2e">${escapeXml(hashtag)}</text>
  </g>
</svg>`;
}

function renderPromptImage(options) {
  const resvg = new Resvg(promptSvg(options), {
    fitTo: { mode: 'width', value: 1200 },
    font: { fontFiles: FONT_FILES, loadSystemFonts: false, defaultFontFamily: 'Inter' }
  });
  return resvg.render().asPng();
}

module.exports = { renderPromptImage };
