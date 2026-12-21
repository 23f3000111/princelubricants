'use strict';
// The company's figures read the same on every page, in llms.txt and in the FAQ's data: "Can
// you ensure the information is same all through the site, there are different figures on FAQs
// and heading and different pages" (the client, 2026-12-21, after an answer engine set the FAQ's
// "nearly 20,000 MT" of storage against the Company page's ">15,000", and Google had read the
// Company page's figures mid-way through their count-up).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SKIP = new Set(['.git', 'node_modules', 'tools', 'docs', 'partials', 'assets', 'dist', '_site', '.playwright-mcp', '.agents',
  'New Prince Website Doc', 'Prince Lubricants Images', 'Website Images']);

// The figures, as the client gave them (Company page and FAQ, December 2026).
const FACTS = [
  { name: 'annual blending (production) capacity', want: 80000,
    patterns: [/(\d[\d,]*)\s*(?:MT|metric tonnes)\s+(?:of\s+)?(?:annual\s+)?(?:lubricant\s+)?(?:blending|production)\s+capacity/gi,
      /(?:blending|production)\s+capacity\s+(?:of|exceeding|above|over)\s+(?:more than\s+)?(\d[\d,]*)\s*(?:MT|metric tonnes)/gi] },
  { name: 'base oil storage capacity', want: 15000,
    patterns: [/(\d[\d,]*)\s*(?:MT|metric tonnes)\s+(?:of\s+)?base oil storage/gi,
      /base oil storage(?: capacity)?\s+(?:of\s+)?(?:more than|over|nearly|about|around)?\s*(\d[\d,]*)\s*(?:MT|metric tonnes)/gi] },
  { name: 'annual base oil supply volume', want: 35000,
    patterns: [/(\d[\d,]*)\s*(?:MT|metric tonnes)\s+(?:of\s+)?annual base oil supply/gi] },
  { name: 'countries', want: 30,
    patterns: [/\b(\d+)\+?\s+(?:global\s+|international\s+)?(?:countries|destinations|markets)\b/gi,
      /(?:more than|over)\s+(\d+)\s+(?:countries|international destinations|markets)\b/gi] },
  { name: 'factories served', want: 40, patterns: [/\b(\d+)\+?\s+factories/gi, /more than (\d+) factories/gi] },
  { name: 'API-licensed products', want: 70, patterns: [/\b(\d+)\+?\s+API[- ]licen[sc]ed products/gi] },
  { name: 'racing partnerships', want: 200, patterns: [/\b(\d+)\+?\s+racing partnerships/gi] },
  { name: 'year established', want: 1998,
    patterns: [/(?:established|founded|since|began)\s+(?:in\s+)?((?:19|20)\d\d)\b/gi] },
];

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', middot: '·', times: '×' };
const text = (html) => html
  .replace(/<script\b(?![^>]*application\/ld\+json)[\s\S]*?<\/script>/g, ' ')
  .replace(/<style\b[\s\S]*?<\/style>/g, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&([a-z]+);/g, (m, e) => ENTITIES[e] ?? m)
  .replace(/\s+/g, ' ');

function pages(dir = ROOT, base = '') {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${e.name}` : e.name;
    if (e.isDirectory()) { if (!SKIP.has(e.name)) out.push(...pages(path.join(dir, e.name), rel)); }
    else if (e.name === 'index.html' || (e.name === '404.html' && !base)) out.push(rel);
  }
  return out;
}

const SOURCES = [
  ...pages().map((rel) => [rel, text(fs.readFileSync(path.join(ROOT, rel), 'utf8'))]),
  ['llms.txt', fs.readFileSync(path.join(ROOT, 'llms.txt'), 'utf8').replace(/\s+/g, ' ')],
  ['docs/content/faq.json', JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/content/faq.json'), 'utf8'))
    .flatMap((c) => (c.items || c.questions || [])).map((q) => `${q.q} ${q.a}`).join(' ')],
];

for (const fact of FACTS) {
  test(`every statement of the ${fact.name} gives ${fact.want.toLocaleString('en-US')}`, () => {
    const found = [];
    for (const [where, words] of SOURCES) {
      for (const re of fact.patterns) {
        for (const m of words.matchAll(re)) found.push([where, +m[1].replace(/,/g, ''), m[0]]);
      }
    }
    assert.ok(found.length >= 2, `the ${fact.name} is stated in at least two places (found ${found.length})`);
    const wrong = found.filter(([, n]) => n !== fact.want);
    assert.deepEqual(wrong, [], wrong.map(([where, , said]) => `${where}: "${said}"`).join('\n'));
  });
}

test('the storage figure is the same words everywhere: more than 15,000, never "nearly 20,000"', () => {
  for (const [where, words] of SOURCES) assert.doesNotMatch(words, /nearly 20,000|20,000\s*(?:MT|metric tonnes)/i, where);
});

test('no page counts its products ("remove all the numbers", the client, December 2026)', () => {
  for (const [where, words] of SOURCES.filter(([w]) => w.endsWith('.html'))) {
    assert.doesNotMatch(words, /\b\d+\s+(?:products|ranges)\b(?! API)/i, where);
  }
  assert.doesNotMatch(SOURCES.find(([w]) => w === 'llms.txt')[1], /\b\d+\s+products in\b/, 'llms.txt');
});

test("no figure counts up: the script never rewrites a figure's digits", () => {
  const js = fs.readFileSync(path.join(ROOT, 'assets/js/site.js'), 'utf8');
  assert.doesNotMatch(js, /\[data-count\]|function counters/);
  for (const rel of pages()) assert.doesNotMatch(fs.readFileSync(path.join(ROOT, rel), 'utf8'), /data-count\b/, rel);
});
