'use strict';
// The data sheets on the built pages: every sheet is a PDF, named for the product whose page
// offers it, and no page offers another product's. Run after build-catalogue.js and build.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const SHEETS = JSON.parse(read('docs/content/data-sheets.json'));
const DATA = JSON.parse(read('docs/content/products.json'));
const pages = DATA.categories.flatMap((c) => (c.types || [c]).flatMap((o) => o.ranges).flatMap((r) => r.products)
  .filter((p) => !p.page).map((p) => ({ key: `${c.id}/${p.id}`, p })));
// A page's data sheet links (its series' poster is a PDF too, in assets/posters/).
const links = (html) => [...html.matchAll(/<a [^>]*href="([^"]*assets\/tds\/[^"]*\.pdf)"([^>]*)>/g)].map((m) => ({ href: m[1], rest: m[2] }));

test('every sheet is a PDF, and no PDF is there that no page offers', () => {
  const offered = new Set(Object.values(SHEETS).map((s) => s.file));
  const there = fs.readdirSync(path.join(ROOT, 'assets/tds'));
  assert.deepEqual([...offered].sort(), there.sort());
  for (const f of there) {
    const bytes = fs.readFileSync(path.join(ROOT, 'assets/tds', f));
    assert.equal(bytes.subarray(0, 5).toString('latin1'), '%PDF-', f);
  }
});

test('each product page offers its own sheet once, to download, and a page without one offers none', () => {
  const known = new Set(pages.map((x) => x.key));
  for (const key of Object.keys(SHEETS)) assert.ok(known.has(key), `${key} has a sheet but no page`);
  for (const { key, p } of pages) {
    const found = links(read(`products/${key}/index.html`));
    if (!SHEETS[key]) { assert.deepEqual(found, [], key); continue; }
    assert.equal(found.length, 1, key);
    assert.equal(found[0].href, `../../../assets/tds/prince-${p.id}-tds.pdf`, key);
    assert.match(found[0].rest, /\bdownload\b/, key);
  }
});

test('the sheet that came with another product inside is not on the site', () => {
  // SUPER-SHIFT GL-4/GL-4+ 75W-80, sent 2026-12-15 with the PRO-SHIFT MTF 75W-85 sheet's contents.
  // When the client sends the right one, build-datasheets.py takes it and this test goes.
  assert.equal(SHEETS['passenger-car/super-shift-gl-4-gl-4-plus-75w-80'], undefined);
});

test('the P-9 and P-10 pages list the sheets of every product in their series', () => {
  const of = (cat, type, ranges) => DATA.categories.find((c) => c.id === cat).types.find((t) => t.id === type).ranges
    .filter((r) => !ranges || ranges.includes(r.id)).flatMap((r) => r.products).map((p) => `../../assets/tds/prince-${p.id}-tds.pdf`);
  const listed = (page) => links(read(`technology/${page}/index.html`)).map((l) => l.href).sort();
  assert.deepEqual(listed('p-9-ester'), [...of('competition', 'racing-engine-oils'), ...of('passenger-car', 'flagship-ester-based-engine-oils')].sort());
  assert.deepEqual(listed('p-10-ester'), of('powersports', 'motorcycle-engine-oils', ['maxx-gold-4t']).sort());
});
