'use strict';
const https = require('node:https');

const RELEASES = 'https://api.github.com/repos/hopeugetherpes/enclave/releases?per_page=100';
const DOWNLOADS = 'https://github.com/hopeugetherpes/enclave/releases/tag/';
const MAX_BYTES = 8 * 1024 * 1024;

function parseVersion(version) {
  const match = /^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})(?:-(alpha|beta|rc)\.(0|[1-9]\d{0,8}))?$/.exec(version);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3]), match[4] ? ['alpha', 'beta', 'rc'].indexOf(match[4]) : 3, Number(match[5] || 0)];
}
function compare(a, b) {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}
function newerDesktopRelease(current, releases) {
  const parsed = parseVersion(current);
  if (!parsed || !Array.isArray(releases)) throw new Error('Invalid desktop release metadata');
  let best = null;
  for (const release of releases) {
    if (!release || release.draft !== false || typeof release.tag_name !== 'string' || !release.tag_name.startsWith('desktop-v')) continue;
    const version = release.tag_name.slice('desktop-v'.length);
    const candidate = parseVersion(version);
    if (!candidate || (parsed[3] === 3 && (candidate[3] !== 3 || release.prerelease)) || compare(candidate, parsed) <= 0) continue;
    if (!best || compare(candidate, best.parsed) > 0) best = { version, parsed: candidate, url: DOWNLOADS + release.tag_name };
  }
  return best && { version: best.version, url: best.url };
}
function fetchDesktopReleases() {
  return new Promise((resolve, reject) => {
    const request = https.get(RELEASES, {
      headers: { 'User-Agent': 'Enclave Desktop', 'Accept': 'application/vnd.github+json' },
    }, response => {
      // Do not follow redirects or send credentials, cookies or the app version.
      if (response.statusCode !== 200) { response.resume(); reject(new Error('GitHub releases unavailable')); return; }
      let bytes = 0;
      const chunks = [];
      response.on('data', chunk => {
        bytes += chunk.length;
        if (bytes > MAX_BYTES) { response.destroy(new Error('Release response too large')); return; }
        chunks.push(chunk);
      });
      response.on('end', () => {
        try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(new Error('Invalid GitHub response')); }
      });
      response.on('error', reject);
    });
    request.setTimeout(8000, () => request.destroy(new Error('Update check timed out')));
    const deadline = setTimeout(() => request.destroy(new Error('Update check timed out')), 12000);
    request.on('close', () => clearTimeout(deadline));
    request.on('error', reject);
  });
}
module.exports = { newerDesktopRelease, fetchDesktopReleases };
