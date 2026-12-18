'use strict';
// The forms' mail handler, api/enquiry.php, run under PHP's own server with its mail written to
// files: what it sends, to whom, and what it keeps out. Skipped where PHP is not installed.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const hasPhp = spawnSync('php', ['-v']).status === 0;
const PORT = 8790 + Math.floor(Math.random() * 100);
const BASE = `http://127.0.0.1:${PORT}`;
const mail = fs.mkdtempSync(path.join(os.tmpdir(), 'pl-mail-'));
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'pl-limits-'));
let server;

const sent = () => fs.readdirSync(mail).sort().map((f) => fs.readFileSync(path.join(mail, f), 'utf8'));
const clear = () => { for (const d of [mail, data]) for (const f of fs.readdirSync(d)) fs.rmSync(path.join(d, f)); };
const CONTACT = { form: 'contact', name: 'Ana Lim', company: 'Lim Motors', email: 'ana@example.com', phone: '+65 6000 0000',
  country: 'Singapore', enquiry_type: 'Product enquiry', message: 'Price for FS1 0W-30?\nTwo lines.', website: '', elapsed: '9000' };
const post = (fields, { json = true, headers = {} } = {}) => fetch(`${BASE}/api/enquiry.php`, {
  method: 'POST', redirect: 'manual',
  headers: { ...(json ? { Accept: 'application/json' } : {}), ...headers },
  body: new URLSearchParams(fields),
});

test.before(async () => {
  if (!hasPhp) return;
  server = spawn('php', ['-S', `127.0.0.1:${PORT}`, '-t', ROOT], { env: { ...process.env, ENQUIRY_MAIL_DIR: mail, ENQUIRY_DATA_DIR: data }, stdio: 'ignore' });
  for (let i = 0; i < 50; i += 1) {
    try { await fetch(`${BASE}/api/enquiry.php`); return; } catch { await new Promise((r) => setTimeout(r, 100)); }
  }
  throw new Error('PHP server did not start');
});
test.after(() => { if (server) server.kill(); });
test.beforeEach(clear);

const php = { skip: !hasPhp && 'PHP is not installed' };

test('an enquiry goes to the inbox with every field, the visitor as Reply-To', php, async () => {
  const res = await post(CONTACT);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true });
  const [m] = sent();
  assert.match(m, /^To: hello@princelubricants\.com$/m);
  assert.match(m, /^Subject: Website enquiry: Product enquiry from Ana Lim, Lim Motors$/m);
  assert.match(m, /^From: PRINCE LUBRICANTS website <hello@princelubricants\.com>$/m);
  assert.match(m, /^Reply-To: "Ana Lim" <ana@example\.com>$/m);
  for (const line of ['Name:', 'Company:', 'Email:', 'Phone:', 'Country:', 'Enquiry type:']) assert.ok(m.includes(line), line);
  assert.match(m, /Message:\nPrice for FS1 0W-30\?\nTwo lines\./);
});

test('a distributor application names the company and country in its subject', php, async () => {
  const res = await post({ form: 'distributor', company: 'Nile Oils', name: 'Omar', email: 'omar@example.com', country: 'Egypt', business_type: 'Importer', elapsed: '9000' });
  assert.equal(res.status, 200);
  assert.match(sent()[0], /^Subject: Distributor application: Nile Oils, Egypt$/m);
});

test('without JavaScript the visitor is sent on to the thank-you page', php, async () => {
  const res = await post(CONTACT, { json: false });
  assert.equal(res.status, 303);
  assert.equal(res.headers.get('location'), '../thank-you/');
  assert.equal(sent().length, 1);
});

test('a name in another script arrives intact, encoded in the headers', php, async () => {
  await post({ ...CONTACT, name: '林安娜', company: '' });
  const [m] = sent();
  const subject = m.match(/^Subject: (.*)$/m)[1];
  const decoded = subject.replace(/=\?UTF-8\?B\?([^?]+)\?=\s?/g, (_, b) => Buffer.from(b, 'base64').toString('utf8'));
  assert.equal(decoded, 'Website enquiry: Product enquiry from 林安娜');
  assert.ok(subject.split(' ').every((w) => w.length <= 75));
  assert.match(m, /^Name: +林安娜$/m);
});

test('a header cannot be slipped in through a field', php, async () => {
  await post({ ...CONTACT, name: 'Eve\r\nBcc: victim@example.com', company: 'X\nCc: a@b.c' });
  const [m] = sent();
  const headers = m.split('\n\n')[0];
  assert.doesNotMatch(headers, /^(Bcc|Cc):/mi);
  const injected = await post({ ...CONTACT, email: 'ana@example.com\r\nBcc: victim@example.com' });
  assert.equal(injected.status, 422);
});

test('missing, malformed or made-up values are refused, and nothing is sent', php, async () => {
  for (const [fields, expect] of [
    [{ ...CONTACT, name: '' }, /Name is needed/],
    [{ ...CONTACT, email: 'not-an-address' }, /email address does not look right/],
    [{ ...CONTACT, enquiry_type: 'Free money' }, /from the list/],
    [{ ...CONTACT, message: 'x'.repeat(5001) }, /longer than 5000/],
  ]) {
    const res = await post(fields);
    assert.equal(res.status, 422);
    const body = await res.json();
    assert.equal(body.ok, false);
    assert.match(body.error, expect);
  }
  assert.equal(sent().length, 0);
});

test('without JavaScript a refused form says what to correct and links back to it', php, async () => {
  const res = await post({ ...CONTACT, email: 'nope' }, { json: false });
  assert.equal(res.status, 422);
  const html = await res.text();
  assert.match(html, /email address does not look right/);
  assert.match(html, /href="\.\.\/contact\/#get-in-touch"/);
  assert.doesNotMatch(html, /javascript:/);
});

test('a bot is told it succeeded, and nothing is sent', php, async () => {
  for (const fields of [{ ...CONTACT, website: 'http://spam.example' }, { ...CONTACT, elapsed: '300' }]) {
    const res = await post(fields);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true });
  }
  assert.equal(sent().length, 0);
});

test('another site cannot post here', php, async () => {
  const res = await post(CONTACT, { headers: { Origin: 'https://evil.example' } });
  assert.equal(res.status, 403);
  assert.equal((await post(CONTACT, { headers: { Origin: BASE } })).status, 200);
  assert.equal(sent().length, 1);
});

test('one address can send five an hour', php, async () => {
  for (let i = 0; i < 5; i += 1) assert.equal((await post(CONTACT)).status, 200);
  const sixth = await post(CONTACT);
  assert.equal(sixth.status, 429);
  assert.match((await sixth.json()).error, /hello@princelubricants\.com/);
  assert.equal(sent().length, 5);
});

test('only a post of a known form is taken', php, async () => {
  const get = await fetch(`${BASE}/api/enquiry.php`, { headers: { Accept: 'application/json' } });
  assert.equal(get.status, 405);
  assert.equal(get.headers.get('allow'), 'POST');
  assert.equal((await post({ ...CONTACT, form: 'newsletter' })).status, 400);
  assert.equal(sent().length, 0);
});
