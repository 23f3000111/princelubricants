'use strict';
// The live server's .htaccess: each of the current site's pages leads to a page here that is
// there, no rule hides a page of this site, and the Content-Security-Policy lets the pages' own
// script run. Apache is not run here: its rewrite patterns are read as JavaScript regexps,
// which they are written to be (no Apache-only syntax).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { htaccess, inlineScriptHashes, SITE } = require('./htaccess.js');
const { noindex } = require('./pages.js');

const ROOT = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const { redirects } = JSON.parse(read('vercel.json'));
const headScript = read('partials/head.html');
const conf = htaccess({ redirects, headScript });

// The redirect rules, as [regexp, destination], in their order.
const rules = [...conf.matchAll(/^ {2}RewriteRule (\^\S+\$) (https:\/\/\S+) \[R=301,L,NC,NE\]$/gm)]
  .filter(([, , to]) => !to.includes('%{'))
  .map(([, pattern, to]) => [new RegExp(pattern, 'i'), to]);
const first = (p) => (rules.find(([re]) => re.test(p)) || [])[1];

const pages = (() => {
  const out = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
      const rel = path.posix.join(dir, e.name);
      if (e.isDirectory()) { if (!['.git', 'tools', 'docs', 'partials', 'node_modules', '.github', 'dist', '_site'].includes(e.name) && !e.name.startsWith('.') && !/ /.test(e.name)) walk(rel); }
      else if (e.name === 'index.html') out.push(rel);
    }
  };
  walk('.');
  return out.map((f) => f.replace(/^\.\//, ''));
})();

test('every page of the current site has its rule, and it is the one that answers', () => {
  const old = redirects.filter((r) => r.source !== '/index.html' && !r.source.endsWith(':path*'));
  assert.equal(rules.length, redirects.length - 1);
  for (const r of old) {
    const p = r.source.slice(1);
    assert.equal(first(p), SITE + r.destination, r.source);
    if (p.endsWith('/')) assert.equal(first(p.slice(0, -1)), SITE + r.destination, `${r.source} without its slash`);
  }
  assert.equal(first('ABOUT.HTML'), `${SITE}/company/`, 'any case');
  assert.equal(first('products/motorsport/fsr-5w-40/'), `${SITE}/products/competition/`);
});

test("the current site's data sheets lead to the pages that list their products", () => {
  const sheet = (folder, file) => first(`assets/pdf/Sheet_Detail/${folder}/${file}`);
  assert.equal(sheet('BRAKE FLUID', 'PRINCE BRAKE FLUID DOT 3.pdf'), `${SITE}/products/passenger-car/brake-and-clutch-fluids/`);
  assert.equal(sheet('TRUCK ENGINE OIL', 'Devo 15W-40 CF-4.pdf'), `${SITE}/products/commercial-vehicle/heavy-duty-engine-oils/`);
  assert.equal(sheet('CAR ENGINE OIL', 'FULLY SYN/FS1 5W-40.pdf'), `${SITE}/products/passenger-car/passenger-car-engine-oils/`);
  assert.equal(sheet('coolant', 'G13.pdf'), `${SITE}/products/passenger-car/antifreeze-and-coolants/`, 'any case');
  assert.equal(sheet('MARINE GEAR OIL', 'PRINCE MARINO MARINE ATF.pdf'), `${SITE}/products/marine/#marine-transmission-specialties`);
  assert.equal(first('assets/pdf/brochure.pdf'), `${SITE}/products/`);
  assert.equal(first('assets/pdfs/x.pdf'), undefined, 'a folder only by its whole name');
  // Apache reads a space as the end of the pattern: every rule is three words and its flags.
  for (const line of conf.split('\n').filter((l) => l.startsWith('  RewriteRule '))) {
    assert.equal(line.trim().split(/\s+/).length, 4, line);
  }
});

test('no rule hides a page or a file of this site', () => {
  const urls = pages.map((f) => f.replace(/index\.html$/, ''));
  const files = ['assets/css/site.css', 'assets/js/site.js', 'api/enquiry.php', 'sitemap.xml', 'llms.txt', 'robots.txt', 'favicon.ico'];
  for (const p of [...urls, ...urls.map((u) => u.replace(/\/$/, '')), ...files]) assert.equal(first(p), undefined, p);
});

test('every redirect leads to a page that is there, and to an anchor on it', () => {
  for (const { source, destination } of redirects) {
    const [where, anchor] = destination.split('#');
    const file = path.posix.join(where.replace(/^\//, ''), 'index.html');
    assert.ok(fs.existsSync(path.join(ROOT, file)), `${source} -> ${destination}: no ${file}`);
    if (anchor) assert.match(read(file), new RegExp(`\\sid="${anchor}"`), `${source} -> ${destination}: no #${anchor}`);
  }
});

test('one step to the canonical address: https and www, for this domain only', () => {
  assert.match(conf, /RewriteCond %\{HTTP_HOST\} \^\(\?:www\\\.\)\?princelubricants\\\.com\$ \[NC\]\n {2}RewriteCond %\{HTTPS\} !=on \[OR\]\n {2}RewriteCond %\{HTTP_HOST\} !\^www\\\. \[NC\]\n {2}RewriteRule \^ https:\/\/www\.princelubricants\.com%\{REQUEST_URI\} \[R=301,L,NE\]/);
  // index.html by name only, so the server's own lookup of a folder's index.html is left alone.
  assert.match(conf, /RewriteCond %\{THE_REQUEST\} .*index\\\.html.*\n {2}RewriteRule \^\(\.\*\/\)\?index\\\.html\$ https:\/\/www\.princelubricants\.com\/\$1/);
  assert.doesNotMatch(conf, /RewriteRule \^index\\\.html\$/);
});

test("the Content-Security-Policy lets every page's own inline script run, and nothing else inline", () => {
  const csp = conf.match(/Content-Security-Policy "([^"]+)"/)[1];
  const allowed = csp.match(/script-src ([^;]+)/)[1].split(' ');
  assert.ok(!allowed.includes("'unsafe-inline'"));
  for (const f of pages) for (const h of inlineScriptHashes(read(f))) assert.ok(allowed.includes(h), `${f}: ${h}`);
  assert.match(csp, /frame-src https:\/\/www\.google\.com/);
  assert.match(csp, /form-action 'self'/);
});

test("the server's software versions are not announced", () => {
  assert.match(conf, /^ {2}Header always unset X-Powered-By$/m);
  assert.match(conf, /^ {2}Header unset X-Powered-By$/m);
});

test('every directive sits inside an IfModule or is core Apache', () => {
  const core = /^(?:#.*|Options .*|DirectoryIndex .*|ErrorDocument .*|AddDefaultCharset .*|AddCharset .*|AddType .*|<IfModule .*>|<\/IfModule>|)$/;
  for (const line of conf.split('\n').filter((l) => !l.startsWith(' '))) assert.match(line, core, line);
});

test('the review copy is marked for search engines to leave out', () => {
  assert.match(noindex('<meta name="viewport" content="x">\n<title>T</title>'), /<meta name="viewport" content="x">\n<meta name="robots" content="noindex, nofollow">/);
  assert.equal(noindex('<meta name="robots" content="noindex">'), '<meta name="robots" content="noindex, nofollow">');
});
