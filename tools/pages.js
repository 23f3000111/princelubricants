#!/usr/bin/env node
/*
 * Assembles the GitHub Pages copy of the site in a folder of its own. No dependencies.
 *
 *   node tools/pages.js _site /princelubricants --noindex
 *
 * GitHub serves a project site under /<repo>/, not at the domain root. Every page links
 * relatively, so the pages work there unchanged. 404.html is the exception: the host
 * serves it at whatever URL was missed, so its links are root-absolute (see build.js),
 * and in this copy they gain the project path. Whatever .vercelignore keeps out of a
 * deployment stays out of this one too.
 *
 * --noindex marks every page of the copy for search engines to leave out: since the launch of
 * www.princelubricants.com (December 2026) the GitHub copy is for review only, and only the
 * live site should be found. tools/production.js assembles the live copy with the same code.
 */
'use strict';
const fs = require('fs');
const path = require('path');

// Client documents wait in this folder while they are worked from, and production.js leaves its
// zip here: none of them is the site.
const CLIENT_DOCUMENT = /\.(pdf|zip)$/i;
const ALWAYS_SKIP = ['.git', '.github', '.superpowers', 'node_modules', '_site', 'dist', '.vercelignore', 'vercel.json'];

// .vercelignore lists top-level names, folders with a trailing slash.
function ignored(text) {
  const listed = text.split(/\r?\n/).map((line) => line.trim()).filter((line) => line && !line.startsWith('#'));
  return new Set([...ALWAYS_SKIP, ...listed.map((line) => line.replace(/\/+$/, ''))]);
}

// Root-absolute URLs ("/x", never protocol-relative "//host") gain the base path.
function rebase(html, base) {
  if (base && !base.startsWith('/')) throw new Error(`base path must be empty or start with "/", got "${base}"`);
  const prefix = base.replace(/\/+$/, '');
  if (!prefix) return html;
  return html
    .replace(/(\s(?:href|src|action)=")\/(?!\/)/g, `$1${prefix}/`)
    .replace(/(url\(['"]?)\/(?!\/)/g, `$1${prefix}/`);
}

// The review copy's pages: each one marked for search engines to leave out of their results.
function noindex(html) {
  if (/<meta name="robots"/.test(html)) return html.replace(/<meta name="robots" content="[^"]*">/, '<meta name="robots" content="noindex, nofollow">');
  return html.replace(/<meta name="viewport"[^>]*>/, (tag) => `${tag}\n<meta name="robots" content="noindex, nofollow">`);
}

function htmlFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? htmlFiles(p) : e.name.endsWith('.html') ? [p] : [];
  });
}

function assemble(root, out, base, options = {}) {
  const ignoreFile = path.join(root, '.vercelignore');
  const skip = ignored(fs.existsSync(ignoreFile) ? fs.readFileSync(ignoreFile, 'utf8') : '');
  const inside = path.relative(root, out);
  if (inside && !inside.startsWith('..') && !path.isAbsolute(inside)) skip.add(inside.split(path.sep)[0]);

  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  for (const entry of fs.readdirSync(root)) {
    if (!skip.has(entry) && !CLIENT_DOCUMENT.test(entry)) fs.cpSync(path.join(root, entry), path.join(out, entry), { recursive: true });
  }
  const notFound = path.join(out, '404.html');
  if (fs.existsSync(notFound)) fs.writeFileSync(notFound, rebase(fs.readFileSync(notFound, 'utf8'), base));
  if (options.noindex) for (const f of htmlFiles(out)) fs.writeFileSync(f, noindex(fs.readFileSync(f, 'utf8')));
}

function main(args) {
  const [out = '_site', base = ''] = args.filter((a) => !a.startsWith('--'));
  const root = path.resolve(__dirname, '..');
  const dest = path.resolve(root, out);
  assemble(root, dest, base, { noindex: args.includes('--noindex') });
  console.log(`assembled ${path.relative(root, dest) || dest} for base "${base || '/'}"${args.includes('--noindex') ? ', every page noindex' : ''}`);
}

module.exports = { ignored, rebase, assemble, noindex };

if (require.main === module) main(process.argv.slice(2));
