'use strict';
// The zip that goes to the hosting: every file whole, under its own name, with its time in UTC
// as well as the zip's own zone-less time, so the server dates it rightly.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { zip } = require('./production.js');

// The entries of a zip, read from its central directory and local headers.
function entries(buf) {
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = buf.readUInt16LE(end + 10);
  let at = buf.readUInt32LE(end + 16);
  const out = [];
  for (let i = 0; i < count; i++) {
    assert.equal(buf.readUInt32LE(at), 0x02014b50);
    const [method, size, nameLen, extraLen, commentLen, offset] = [10, 20, 28, 30, 32, 42]
      .map((o) => (o === 20 || o === 42 ? buf.readUInt32LE(at + o) : buf.readUInt16LE(at + o)));
    const name = buf.toString('utf8', at + 46, at + 46 + nameLen);
    const extra = buf.subarray(at + 46 + nameLen, at + 46 + nameLen + extraLen);
    const mode = buf.readUInt32LE(at + 38) >>> 16;
    at += 46 + nameLen + extraLen + commentLen;
    assert.equal(buf.readUInt32LE(offset), 0x04034b50, name);
    const localName = buf.readUInt16LE(offset + 26);
    const localExtra = buf.subarray(offset + 30 + localName, offset + 30 + localName + buf.readUInt16LE(offset + 28));
    const start = offset + 30 + localName + localExtra.length;
    const body = buf.subarray(start, start + size);
    out.push({ name, mode, extra, localExtra, data: method === 8 ? zlib.inflateRawSync(body) : body });
  }
  return out;
}

const utc = (extra) => {
  assert.equal(extra.readUInt16LE(0), 0x5455);
  assert.equal(extra.readUInt16LE(2), 5);
  assert.equal(extra.readUInt8(4) & 1, 1);
  return extra.readUInt32LE(5);
};

test('every file goes in whole, with its UTC time for the server', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zip-'));
  try {
    fs.mkdirSync(path.join(dir, 'api'));
    fs.writeFileSync(path.join(dir, '.htaccess'), 'Options -Indexes\n');
    fs.writeFileSync(path.join(dir, 'api', 'enquiry.php'), '<?php echo 1;'.repeat(50));
    fs.writeFileSync(path.join(dir, 'índice.html'), 'é');
    const when = new Date(Date.UTC(2026, 11, 18, 2, 0, 0));
    for (const f of ['.htaccess', 'api/enquiry.php', 'índice.html']) fs.utimesSync(path.join(dir, f), when, when);
    const out = path.join(dir, '..', `${path.basename(dir)}.zip`);
    assert.equal(zip(dir, out), 3);
    const got = entries(fs.readFileSync(out));
    fs.unlinkSync(out);
    assert.deepEqual(got.map((e) => e.name), ['.htaccess', 'api/enquiry.php', 'índice.html']);
    assert.equal(got[1].data.toString(), '<?php echo 1;'.repeat(50));
    assert.equal(got[2].data.toString(), 'é');
    for (const e of got) {
      assert.equal(e.mode, 0o100644, e.name);
      assert.equal(utc(e.extra), when.getTime() / 1000, `${e.name}: central`);
      assert.equal(utc(e.localExtra), when.getTime() / 1000, `${e.name}: local`);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
