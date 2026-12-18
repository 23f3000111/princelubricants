'use strict';
/*
 * The live server's configuration: .htaccess for Apache, which the client's hosting runs under
 * DirectAdmin. tools/production.js writes it into the deployable copy. It carries over what
 * vercel.json says for a Vercel host: the redirects of the current site's pages (built by
 * build-products.py) and the response headers, and adds what Apache needs to be told.
 *
 * Every rule sits in an <IfModule>, so a server without a module skips the rule instead of
 * failing the whole site.
 */
const crypto = require('crypto');

const HOST = 'www.princelubricants.com';
const SITE = `https://${HOST}`;

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// The SHA-256 of each inline script in a page's markup, for the Content-Security-Policy: the
// head's one line that marks the page as running JavaScript. Data blocks (JSON-LD, the galleries'
// and the car finder's application/json) are never run, so the policy does not cover them.
function inlineScriptHashes(html) {
  return [...html.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*\btype="application\/)[^>]*>([\s\S]*?)<\/script>/g)]
    .map(([, code]) => `'sha256-${crypto.createHash('sha256').update(code, 'utf8').digest('base64')}'`);
}

function contentSecurityPolicy(hashes) {
  return [
    "default-src 'self'",
    `script-src 'self' ${[...new Set(hashes)].join(' ')}`,
    // The pages set custom properties and positions in style attributes.
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data:",
    "connect-src 'self'",
    // The map on Contact.
    'frame-src https://www.google.com',
    "form-action 'self'",
    "frame-ancestors 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    'upgrade-insecure-requests',
  ].join('; ');
}

// A redirect as a mod_rewrite rule. The old address is matched whole and in any case; a folder
// with or without its closing slash. The new one is absolute, so an old address on http:// or
// without www arrives in one step, and NE keeps its #anchor from being escaped. A space (the old
// site's data sheet folders have them) is written \x20: Apache would end the pattern at a space,
// and the whole site would answer with an error.
function rule({ source, destination }) {
  let from = source.replace(/^\//, '');
  let pattern;
  if (from.endsWith('/:path*')) pattern = `^${escapeRe(from.slice(0, -'/:path*'.length))}(?:/.*)?$`;
  else if (from.endsWith('/')) pattern = `^${escapeRe(from.slice(0, -1))}/?$`;
  else pattern = `^${escapeRe(from)}$`;
  if (/\s/.test(destination)) throw new Error(`a space in the redirect destination ${destination}`);
  return `  RewriteRule ${pattern.replace(/ /g, '\\x20')} ${SITE}${destination} [R=301,L,NC,NE]`;
}

function htaccess({ redirects, headScript }) {
  const hashes = inlineScriptHashes(headScript);
  if (!hashes.length) throw new Error('no inline script found for the Content-Security-Policy');
  // The current site's index.html is this site's home page file too: its redirect is the rule
  // for any index.html asked for by name, below, which leaves the server's own lookups alone.
  const old = redirects.filter((r) => r.source !== '/index.html');
  return `# PRINCE LUBRICANTS (www.princelubricants.com), for Apache.
# Written by tools/production.js from tools/htaccess.js and vercel.json: edit those, not this.

Options -Indexes -MultiViews
DirectoryIndex index.html
ErrorDocument 404 /404.html
AddDefaultCharset utf-8
AddCharset utf-8 .css .js .json .txt .xml .svg .webmanifest
AddType image/webp .webp
AddType image/svg+xml .svg
AddType application/manifest+json .webmanifest

<IfModule mod_rewrite.c>
  RewriteEngine On

  # Nothing that starts with a dot is served, but the certificate's .well-known.
  RewriteRule (^|/)\\.(?!well-known/) - [F]

  # One address for every page: https, with www.
  RewriteCond %{HTTP_HOST} ^(?:www\\.)?princelubricants\\.com$ [NC]
  RewriteCond %{HTTPS} !=on [OR]
  RewriteCond %{HTTP_HOST} !^www\\. [NC]
  RewriteRule ^ ${SITE}%{REQUEST_URI} [R=301,L,NE]

  # A page's index.html asked for by name is the page itself.
  RewriteCond %{THE_REQUEST} \\s/+(?:[^\\s?]*/)?index\\.html[\\s?] [NC]
  RewriteRule ^(.*/)?index\\.html$ ${SITE}/$1 [R=301,L,NE]

  # The current site's pages and data sheet folders (${old.length}), each to the page here that
  # covers it now.
${old.map(rule).join('\n')}
</IfModule>

<IfModule mod_headers.c>
  Header always set X-Content-Type-Options "nosniff"
  Header always set X-Frame-Options "SAMEORIGIN"
  Header always set Referrer-Policy "strict-origin-when-cross-origin"
  Header always set Permissions-Policy "camera=(), microphone=(), geolocation=(), payment=(), usb=()"
  Header always set Cross-Origin-Opener-Policy "same-origin"
  Header always set Strict-Transport-Security "max-age=31536000"
  Header always set Content-Security-Policy "${contentSecurityPolicy(hashes)}"
  # The form's PHP names its version in every answer; a visitor has no use for it.
  Header always unset X-Powered-By
  Header unset X-Powered-By

  # Pages and data are checked on every visit, so a change shows at once; style, script and
  # pictures keep a while; nothing about a sent form is stored.
  <FilesMatch "\\.(html|xml|txt|json|webmanifest)$">
    Header set Cache-Control "public, max-age=0, must-revalidate"
  </FilesMatch>
  <FilesMatch "\\.(css|js)$">
    Header set Cache-Control "public, max-age=3600, must-revalidate"
  </FilesMatch>
  <FilesMatch "\\.(webp|png|jpe?g|gif|svg|ico)$">
    Header set Cache-Control "public, max-age=604800, stale-while-revalidate=2592000"
  </FilesMatch>
  <FilesMatch "\\.pdf$">
    Header set Cache-Control "public, max-age=86400"
  </FilesMatch>
</IfModule>

<IfModule mod_filter.c>
  <IfModule mod_brotli.c>
    AddOutputFilterByType BROTLI_COMPRESS text/html text/css text/plain text/xml application/javascript application/json application/xml application/manifest+json image/svg+xml
  </IfModule>
  <IfModule mod_deflate.c>
    AddOutputFilterByType DEFLATE text/html text/css text/plain text/xml application/javascript application/json application/xml application/manifest+json image/svg+xml
  </IfModule>
</IfModule>
`;
}

module.exports = { htaccess, rule, inlineScriptHashes, contentSecurityPolicy, SITE };
