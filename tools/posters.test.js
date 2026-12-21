'use strict';
// The posters to download (tools/build-posters.py) and where the site offers them: every series
// with pack shots has one, its files are there, its products' pages and its series offer it, the
// Downloads page lists it with every data sheet, and its QR code leads to a page that is there.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const { posters } = JSON.parse(read('docs/content/posters.json'));
const catalogue = JSON.parse(read('docs/content/products.json'));
const sheets = JSON.parse(read('docs/content/data-sheets.json'));
const DIR = path.join(ROOT, 'assets/posters');

test('every poster is there as an A4 PDF, a JPG and a small preview, and nothing else is', () => {
  const want = new Set();
  for (const p of posters) {
    for (const f of [p.pdf, p.jpg, p.preview]) {
      assert.ok(fs.existsSync(path.join(DIR, f)), f);
      want.add(f);
    }
    const pdf = fs.readFileSync(path.join(DIR, p.pdf));
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-', p.pdf);
    assert.match(pdf.toString('latin1'), /\/MediaBox \[ ?0 0 595\.2\d* 841\.8\d* ?\]/, `${p.pdf} is A4`);
    assert.deepEqual([...fs.readFileSync(path.join(DIR, p.jpg)).subarray(0, 2)], [0xff, 0xd8], `${p.jpg} is a JPEG`);
    assert.deepEqual(p.size, [1240, 1754], `${p.jpg} is A4 at 150 dpi`);
  }
  assert.deepEqual(fs.readdirSync(DIR).filter((f) => !want.has(f)), []);
});

test('a poster is named for its series, once, and covers its own category only', () => {
  const names = posters.map((p) => p.name);
  assert.equal(new Set(names).size, names.length);
  for (const p of posters) {
    assert.match(p.name, /^prince-[a-z0-9-]+-poster$/);
    assert.ok(p.products.length && p.products.every((id) => id.startsWith(`${p.category}/`)), p.name);
  }
  for (const want of ['prince-d1-gold-poster', 'prince-fs1-eurogen-poster', 'prince-maxx-gold-4t-poster', 'prince-fsr-poster', 'prince-marino-gold-4t-poster']) {
    assert.ok(names.includes(want), want);
  }
});

test('every series with pack shots of its own has its poster', () => {
  const drums = new Set(['18l-drum', '200l-drum']);
  for (const cat of catalogue.categories) {
    const groups = cat.types ? cat.types.flatMap((t) => t.ranges.map((r) => [t.id, r])) : cat.ranges.map((r) => [null, r]);
    for (const [type, r] of groups) {
      const own = r.products.filter((p) => !p.page);
      if (!own.some((p) => p.images.some((i) => !drums.has(i)))) continue;
      assert.ok(posters.some((p) => p.category === cat.id && p.type === type && p.range === r.id), `${cat.id}/${type || ''}/${r.id}`);
    }
  }
});

test("each product's page offers its series' poster, beside its data sheet", () => {
  for (const p of posters) {
    for (const id of p.products) {
      const html = read(`products/${id}/index.html`);
      const button = html.match(/<a class="btn-dark" href="([^"]+)" download>(?:(?!<\/a>)[\s\S])*Download Poster/);
      assert.ok(button, `${id} offers no poster`);
      assert.equal(button[1], `../../../assets/posters/${p.pdf}`, id);
      assert.match(html, new RegExp(`"contentUrl": "https://www\\.princelubricants\\.com/assets/posters/${p.jpg}"`), `${id}: search engines are told of it`);
    }
  }
});

test("each series' section offers its poster, and the poster's code leads there", () => {
  for (const p of posters) {
    const [where, anchor] = p.page.split('#');
    const html = read(path.posix.join(where.replace(/^\//, ''), 'index.html'));
    if (anchor) assert.match(html, new RegExp(`\\sid="${anchor}"`), p.page);
    assert.ok(html.includes(`assets/posters/${p.pdf}" download>`), `${p.page} offers ${p.pdf}`);
  }
});

test('the Downloads page lists every poster, to print and to share, and every data sheet', () => {
  const html = read('downloads/index.html');
  for (const p of posters) {
    assert.ok(html.includes(`href="../assets/posters/${p.pdf}" download`), p.pdf);
    assert.ok(html.includes(`href="../assets/posters/${p.jpg}" download`), p.jpg);
    const img = html.match(new RegExp(`<img src="\\.\\./assets/posters/${p.preview}"[^>]*>`));
    assert.ok(img, p.preview);
    assert.match(img[0], new RegExp(`srcset="[^"]*${p.jpg} 1240w"`), `${p.name}: the full poster in its srcset, for image search`);
    assert.match(img[0], new RegExp(`alt="PRINCE LUBRICANTS ${p.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '&amp;')} poster`), p.name);
  }
  for (const { file } of Object.values(sheets)) assert.ok(html.includes(`href="../assets/tds/${file}" download`), file);
  for (const page of ['partials/header.html', 'partials/footer.html']) assert.ok(read(page).includes('{{root}}downloads/'), page);
});

test('every pack shot on a product page says which product and pack it is', () => {
  for (const p of posters.flatMap((x) => x.products)) {
    const html = read(`products/${p}/index.html`);
    for (const [, alt] of html.matchAll(/<img src="[^"]*assets\/img\/products\/[^"]+" alt="([^"]*)"/g)) assert.match(alt, /^PRINCE.* pack$/, `${p}: "${alt}"`);
  }
});
