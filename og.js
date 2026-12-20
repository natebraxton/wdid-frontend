// Share images (Open Graph) for prompts: 1200x630 PNG in the Color Wall look, drawn as SVG
// and rendered with resvg. Fonts (Allo, Permanent Marker) and the scribble overlay are in
// /og-assets so this works on any host.

const fs = require('fs');
const path = require('path');
const { Resvg } = require('@resvg/resvg-js');
const colors = require('./lib/colors');

const FONT_FILES = [
  path.join(__dirname, 'og-assets', 'Allo-ExtraBold.otf'),
  path.join(__dirname, 'og-assets', 'Allo-Bold.otf'),
  path.join(__dirname, 'og-assets', 'PermanentMarker-Regular.ttf')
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

// Greedy word wrap by an average character width for Allo ExtraBold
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

// Largest size that fits the prompt in 3 lines inside the flyer
function fitText(text) {
  const width = 800;
  for (const size of [84, 76, 68, 60, 54, 48, 42]) {
    const lines = wrap(text, Math.floor(width / (size * 0.56)));
    if (lines.length <= 3) return { size, lines };
  }
  return { size: 42, lines: wrap(text, Math.floor(width / (42 * 0.56))).slice(0, 4) };
}

function promptSvg({ prompt, kicker, hashtag, id, date, color }) {
  const wall = colors.wallColor(color);
  const shade = colors.shadeFor(color);
  const { size, lines } = fitText(prompt);
  const lineHeight = Math.round(size * 1.06);
  const top = 250;
  const text = lines.map((line, i) =>
    `<tspan x="130" y="${top + Math.round(size * 0.82) + i * lineHeight}">${escapeXml(line)}</tspan>`).join('');
  const stampDate = date ? `${date.slice(8, 10)}.${date.slice(5, 7)}.${date.slice(2, 4)}` : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs><path id="ring" d="M0,0 m-62,0 a62,62 0 1,1 124,0 a62,62 0 1,1 -124,0"/></defs>
  <rect width="1200" height="630" fill="${wall}"/>
  <image href="${SCRIBBLES}" x="0" y="-10" width="1200" height="675" preserveAspectRatio="xMidYMid slice" opacity="0.9"/>
  <g transform="rotate(-1.5 120 60)">
    <rect x="64" y="34" width="260" height="66" fill="#FBFBF7"/>
    <image href="${LOGO}" x="80" y="44" width="228" height="57"/>
  </g>
  <g transform="rotate(-1 600 370)">
    <rect x="98" y="148" width="1004" height="440" fill="#000" fill-opacity="0.16"/>
    <rect x="84" y="134" width="1004" height="440" fill="#FBFBF7"/>
    <g transform="rotate(-6 180 134)"><rect x="130" y="118" width="120" height="32" fill="#FFFCE8" fill-opacity="0.9"/></g>
    <g transform="rotate(5 960 134)"><rect x="900" y="118" width="120" height="32" fill="#FFFCE8" fill-opacity="0.9"/></g>
    <g transform="rotate(-2 140 200)">
      <rect x="124" y="176" width="${Math.round(kicker.length * 13.6) + 36}" height="46" fill="#F4D35E"/>
      <text x="142" y="211" font-family="Permanent Marker" font-size="27" fill="#2E2E2E">${escapeXml(kicker)}</text>
    </g>
    <text font-family="Allo" font-weight="800" font-size="${size}" letter-spacing="-1" fill="${shade}">${text}</text>
    <g transform="translate(130 ${top + Math.round(size * 0.82) + lines.length * lineHeight - 8})">
      <rect x="0" y="0" width="${hashtag.length * 15 + 200}" height="40" fill="#F4D35E"/>
      <text x="14" y="28" font-family="Allo" font-weight="700" font-size="21" letter-spacing="1.5" fill="#2E2E2E">POST IT WITH ${escapeXml(hashtag)}</text>
    </g>
    <g transform="translate(985 236) rotate(-12)" fill="${shade}" stroke="${shade}">
      <circle r="80" fill="none" stroke-width="5"/><circle r="48" fill="none" stroke-width="2.5"/>
      <text font-family="Allo" font-weight="700" font-size="12.5" letter-spacing="2.5" stroke="none"><textPath href="#ring">WHAT DO I DRAW · DAILY PROMPT · </textPath></text>
      <text y="2" text-anchor="middle" font-family="Allo" font-weight="800" font-size="27" stroke="none">№${escapeXml(id ?? '')}</text>
      <text y="24" text-anchor="middle" font-family="Allo" font-weight="700" font-size="13" letter-spacing="2" stroke="none">${stampDate}</text>
    </g>
  </g>
</svg>`;
}

function renderPromptImage(options) {
  const resvg = new Resvg(promptSvg(options), {
    fitTo: { mode: 'width', value: 1200 },
    font: { fontFiles: FONT_FILES, loadSystemFonts: false, defaultFontFamily: 'Allo' }
  });
  return resvg.render().asPng();
}

module.exports = { renderPromptImage };
