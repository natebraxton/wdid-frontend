// npm test: Chicago title case and colour contrast checks
const assert = require('assert');
const { titleCaseChicago } = require('../lib/titleCase');
const colors = require('../lib/colors');

let failed = 0;
function check(name, fn) {
  try { fn(); console.log('PASS ', name); }
  catch (e) { failed++; console.log('FAIL ', name, '\n      ', e.message); }
}

const cases = [
  ['a masked banshee crawling out of a well', 'A Masked Banshee Crawling out of a Well'],
  ['A porcelain doll with glowing red eyes staring at a spirit board at a midnight séance', 'A Porcelain Doll with Glowing Red Eyes Staring at a Spirit Board at a Midnight Séance'],
  ['a glow-in-the-dark two-headed robot', 'A Glow-in-the-Dark Two-Headed Robot'],
  ["an unruffled will-o'-the-wisp overflowing with a treasure map", "An Unruffled Will-o'-the-Wisp Overflowing with a Treasure Map"],
  ['a ghost who is secretly a toaster', 'A Ghost Who Is Secretly a Toaster'],
  ['a fox and a hen sharing tea under the stairs', 'A Fox and a Hen Sharing Tea under the Stairs'],
  ['a solar-sailing mech launching a moon rover in a zero-gravity greenhouse', 'A Solar-Sailing Mech Launching a Moon Rover in a Zero-Gravity Greenhouse'],
  ['an alien who is secretly a UFO', 'An Alien Who Is Secretly a UFO'],
  ['a sleepy dragon to sit on', 'A Sleepy Dragon to Sit On'],
  ['A tilted pigeon losing an eraser', 'A Tilted Pigeon Losing an Eraser'],
  ['  extra   spaces  ', 'Extra Spaces'],
  ['', '']
];
for (const [input, expected] of cases) {
  check(`title case: ${input || '(empty)'}`, () => assert.strictEqual(titleCaseChicago(input), expected));
}

const daily = ['#2563EB', '#7C3AED', '#DB2777', '#DC2626', '#EA580C', '#D97706', '#059669', '#0891B2', '#4F46E5', '#9333EA'];
const random = [...daily, '#C026D3', '#E11D48', '#F59E0B', '#10B981', '#06B6D4'];
for (const c of random) {
  check(`shade of ${c} reaches 7:1 on paper`, () => assert.ok(colors.contrast(colors.shadeFor(c), colors.PAPER) >= 7, colors.shadeFor(c)));
  check(`wall ${c} holds white large text at 3:1`, () => assert.ok(colors.contrast(colors.wallColor(c), '#FFFFFF') >= 3, colors.wallColor(c)));
}
check('unknown colour gets a computed shade', () => assert.ok(colors.contrast(colors.shadeFor('#88CCEE'), colors.PAPER) >= 7));

const { setPoster, measure, LINE } = require('../lib/poster');
for (const text of ['A Retired Explorer Standing on a Pirate Ship', 'A Wobbly Penguin Tiptoeing', 'A Porcelain Doll with Glowing Red Eyes Staring at a Spirit Board at a Midnight Séance', 'Ox']) {
  for (const ratio of [0.34, 0.45, 0.98, 1.4]) {
    check(`poster ${ratio}: ${text}`, () => {
      const lines = setPoster(text, ratio);
      assert.strictEqual(lines.map(l => l.text).join(' '), text, 'words kept in order');
      for (const l of lines) assert.ok(l.k * measure(l.text) <= 1.005, `"${l.text}" fits the width`);
      assert.ok(lines.reduce((h, l) => h + l.k * LINE, 0) <= ratio + 0.015, 'fits the height');
    });
  }
}

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
