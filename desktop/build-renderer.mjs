import { spawnSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const desktop = dirname(fileURLToPath(import.meta.url));
const root = resolve(desktop, '..');
const output = join(root, 'out');
const renderer = join(desktop, 'renderer');
const backup = await mkdtemp(join(root, '.desktop-build-'));
let moved = false;
function run(args, environment = process.env) {
  const result = spawnSync(process.execPath, args, { cwd: root, env: environment, stdio: 'inherit' });
  if (result.status !== 0) throw new Error(`Build failed: ${args[0]}`);
}
try {
  if (await stat(output).catch(() => null)) { await rename(output, join(backup, 'out')); moved = true; }
  run([join(root, 'node_modules/next/dist/bin/next'), 'build'], { ...process.env, NEXT_PUBLIC_ENCLAVE_DESKTOP: '1', NEXT_TELEMETRY_DISABLED: '1' });
  run([join(root, 'scripts/harden-web.mjs')]);
  const html = await readFile(join(output, 'index.html'), 'utf8');
  for (const text of ['100% Client-Side Processing', 'All File Extensions', 'Safari and browsers on iPhone', 'Save offline .html']) assert.ok(!html.includes(text), `Desktop unexpectedly contains ${text}`);
  assert.ok(html.includes('Secure File Encryption') && html.includes('Encryption') && html.includes('Decryption'));
  assert.ok(html.includes("connect-src 'none'"));
  assert.match(html, /<html\b[^>]*class="dark"/);
  assert.ok(html.includes("Switch to light mode"));
  await rm(renderer, { recursive: true, force: true });
  await mkdir(renderer, { recursive: true });
  for (const relative of ['index.html', '_next/static', 'favicon.svg', 'logo.png', 'THIRD_PARTY_LICENSES.txt']) {
    await mkdir(dirname(join(renderer, relative)), { recursive: true });
    await cp(join(output, relative), join(renderer, relative), { recursive: true });
  }
  await cp(join(root, 'LICENSE'), join(renderer, 'ENCLAVE_LICENSE.txt'));
  await writeFile(join(renderer, 'DESKTOP_BUILD.txt'), 'Enclave Desktop: generated locally from the Enclave shared UI.\n');
  console.log('Verified desktop-only interface, shared cryptography, and local renderer assets');
} finally {
  await rm(output, { recursive: true, force: true });
  if (moved) await rename(join(backup, 'out'), output);
  await rm(backup, { recursive: true, force: true });
}
