#!/usr/bin/env node
/*
 * Assembles the copy of the site that goes live on the client's hosting, in a folder of its own,
 * and packs it into a zip to upload. No dependencies.
 *
 *   node tools/build.js && node tools/production.js dist
 *
 * dist/        the site at the domain root, as tools/pages.js assembles it, with the form
 *              handler (api/) and .htaccess (tools/htaccess.js) for the hosting's Apache
 * dist.zip     the same, to upload to the hosting and extract there
 *
 * Deploying (DirectAdmin, File Manager): upload dist.zip beside public_html, extract it into a
 * new folder, and swap the two folders' names. See the README.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { assemble } = require('./pages.js');
const { htaccess } = require('./htaccess.js');

const ROOT = path.resolve(__dirname, '..');

const files = (dir, rel = '') => fs.readdirSync(path.join(dir, rel), { withFileTypes: true })
  .sort((a, b) => a.name.localeCompare(b.name))
  .flatMap((e) => (e.isDirectory() ? files(dir, path.posix.join(rel, e.name)) : [path.posix.join(rel, e.name)]));

// A zip of a folder (PKZIP 2.0: deflate, UTF-8 names, no folder entries), as every unzip reads it.
// A zip's own time has no time zone, and the hosting's clock is not this machine's: each file
// also carries its time in UTC (the extended timestamp, 0x5455), which unzip sets instead, so a
// file is not dated hours ahead on the server.
function zip(dir, out) {
  const parts = [];
  const central = [];
  let offset = 0;
  let count = 0;
  for (const rel of files(dir)) {
    const data = fs.readFileSync(path.join(dir, rel));
    const packed = zlib.deflateRawSync(data, { level: 9 });
    const [method, body] = packed.length < data.length ? [8, packed] : [0, data];
    const name = Buffer.from(rel, 'utf8');
    const t = fs.statSync(path.join(dir, rel)).mtime;
    const time = (t.getHours() << 11) | (t.getMinutes() << 5) | (t.getSeconds() >> 1);
    const date = ((t.getFullYear() - 1980) << 9) | ((t.getMonth() + 1) << 5) | t.getDate();
    const extra = Buffer.alloc(9);
    [[0x5455, 0, 2], [5, 2, 2], [1, 4, 1], [Math.floor(t.getTime() / 1000), 5, 4]]
      .forEach(([v, at, n]) => extra[{ 1: 'writeUInt8', 2: 'writeUInt16LE', 4: 'writeUInt32LE' }[n]](v, at));
    const crc = zlib.crc32(data);
    const local = Buffer.alloc(30);
    [[0x04034b50, 0, 4], [20, 4, 2], [0x0800, 6, 2], [method, 8, 2], [time, 10, 2], [date, 12, 2], [crc, 14, 4],
      [body.length, 18, 4], [data.length, 22, 4], [name.length, 26, 2], [extra.length, 28, 2]]
      .forEach(([v, at, n]) => local[n === 4 ? 'writeUInt32LE' : 'writeUInt16LE'](v, at));
    const head = Buffer.alloc(46);
    [[0x02014b50, 0, 4], [0x0314, 4, 2], [20, 6, 2], [0x0800, 8, 2], [method, 10, 2], [time, 12, 2], [date, 14, 2], [crc, 16, 4],
      [body.length, 20, 4], [data.length, 24, 4], [name.length, 28, 2], [extra.length, 30, 2], [(0o100644 << 16) >>> 0, 38, 4],
      [offset, 42, 4]].forEach(([v, at, n]) => head[n === 4 ? 'writeUInt32LE' : 'writeUInt16LE'](v, at));
    parts.push(local, name, extra, body);
    central.push(head, name, extra);
    offset += local.length + name.length + extra.length + body.length;
    count += 1;
  }
  const size = central.reduce((n, b) => n + b.length, 0);
  const end = Buffer.alloc(22);
  [[0x06054b50, 0, 4], [count, 8, 2], [count, 10, 2], [size, 12, 4], [offset, 16, 4]].forEach(([v, at, n]) => end[n === 4 ? 'writeUInt32LE' : 'writeUInt16LE'](v, at));
  fs.writeFileSync(out, Buffer.concat([...parts, ...central, end]));
  return count;
}

function main([out = 'dist']) {
  const dest = path.resolve(ROOT, out);
  assemble(ROOT, dest, '');
  const { redirects } = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
  const headScript = fs.readFileSync(path.join(ROOT, 'partials/head.html'), 'utf8');
  fs.writeFileSync(path.join(dest, '.htaccess'), htaccess({ redirects, headScript }));
  for (const must of ['index.html', '404.html', 'api/enquiry.php', 'thank-you/index.html', 'sitemap.xml', 'robots.txt', 'llms.txt', '.htaccess']) {
    if (!fs.existsSync(path.join(dest, must))) throw new Error(`${must} is missing from ${out}`);
  }
  const archive = `${dest}.zip`;
  const count = zip(dest, archive);
  const bytes = files(dest).reduce((n, f) => n + fs.statSync(path.join(dest, f)).size, 0);
  console.log(`${out}/: ${count} files, ${(bytes / 1e6).toFixed(1)} MB; ${path.basename(archive)}: ${(fs.statSync(archive).size / 1e6).toFixed(1)} MB`);
}

module.exports = { zip, files };

if (require.main === module) main(process.argv.slice(2));
