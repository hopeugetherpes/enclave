'use strict';

// Only these public documentation links are allowed to leave the app through
// the operating system browser. Never append user data or accept arbitrary URLs.
const EXTERNAL_LINKS = new Set([
  'https://github.com/hopeugetherpes/enclave',
  'https://github.com/hopeugetherpes/enclave/blob/main/LICENSE',
  'https://github.com/hopeugetherpes/enclave/blob/main/PRIVACY.md',
  'https://github.com/hopeugetherpes/enclave/tree/main/upstream',
  'https://pgp-offline.anatole.co/',
  'https://www.anthropic.com/news/joint-statement-cryptography',
]);
const APP_URL = 'enclave://app/';
const MIME_TYPES = new Map([
  ['.html', 'text/html; charset=utf-8'], ['.js', 'text/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'], ['.txt', 'text/plain; charset=utf-8'],
  ['.json', 'application/json'], ['.svg', 'image/svg+xml'], ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'], ['.ico', 'image/x-icon'], ['.woff2', 'font/woff2'],
  ['.woff', 'font/woff'], ['.wasm', 'application/wasm'],
]);

function isAllowedExternal(url) {
  return EXTERNAL_LINKS.has(url);
}
function resourceKey(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'enclave:' || parsed.host !== 'app' || parsed.username || parsed.password || parsed.search || parsed.hash) return null;
    if (parsed.pathname === '/') return '/index.html';
    const key = decodeURIComponent(parsed.pathname);
    if (!key.startsWith('/') || key.includes('\\') || key.includes('\0') || /(?:^|\/)\.{1,2}(?:\/|$)/.test(key)) return null;
    return key;
  } catch { return null; }
}
function isLocalBlob(url) {
  // Chromium serializes blobs using the standard registered origin.
  return /^blob:enclave:\/\/app\/[0-9a-f-]+$/i.test(url);
}
function htmlPolicy(html) {
  const match = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/i);
  if (!match) throw new Error('Desktop renderer must have a hash-based, network-denying policy');
  // Decode the four entities emitted by harden-web.mjs in one pass, so a
  // literal entity such as &amp;quot; cannot be decoded a second time.
  const entities = { '&amp;': '&', '&quot;': '"', '&lt;': '<', '&gt;': '>' };
  const policy = match[1].replace(/&(?:amp|quot|lt|gt);/g, entity => entities[entity]);
  if (!policy.includes("connect-src 'none'") || /'unsafe-eval'|script-src[^;]*'unsafe-inline'/.test(policy)) {
    throw new Error('Desktop renderer must have a hash-based, network-denying policy');
  }
  return `${policy}; frame-ancestors 'none'`;
}
module.exports = { APP_URL, MIME_TYPES, isAllowedExternal, resourceKey, isLocalBlob, htmlPolicy };
