import { spawnSync } from 'node:child_process';
import { cp, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const mobile = dirname(fileURLToPath(import.meta.url));
const root = resolve(mobile, '..');
// Reuse exactly the Desktop renderer pipeline and crypto bundles, enabling only the Android save adapter.
const build = spawnSync(process.execPath, [join(root, 'desktop/build-renderer.mjs')], { cwd: root, env: { ...process.env, NEXT_PUBLIC_ENCLAVE_ANDROID: '1' }, stdio: 'inherit' });
if (build.status !== 0) throw new Error('Android renderer build failed');
await rm(join(mobile, 'web'), { recursive: true, force: true });
await cp(join(root, 'desktop/renderer'), join(mobile, 'web'), { recursive: true });
await rm(join(mobile, 'web/DESKTOP_BUILD.txt'));
await cp(join(mobile, 'node_modules/@capacitor/android/LICENSE'), join(mobile, 'web/CAPACITOR_LICENSE.txt'));
await writeFile(join(mobile, 'web/ANDROID_BUILD.txt'), 'Enclave Android: same locally bundled cryptography and interface as Enclave Desktop.\n');
