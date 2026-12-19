import { test } from 'node:test';
import assert from 'node:assert/strict';
import { saveAndroidBlob } from '../lib/android-save.ts';

test('Android SAF adapter writes bounded chunks and preserves exact binary bytes', async () => {
  const input = new Uint8Array(600_003).map((_, i) => i % 251);
  const chunks = []; const methods = [];
  const bridge = { getPlatform: () => 'android', async nativePromise(plugin, method, params) {
    assert.equal(plugin, 'EnclaveFiles'); methods.push(method);
    if (method === 'begin') { assert.equal(params.size, String(input.length)); return { id: 'test' }; }
    assert.equal(params.id, 'test');
    if (method === 'write') { const part = Buffer.from(params.data, 'base64'); assert.ok(part.length <= 256 * 1024); chunks.push(part); }
  } };
  assert.equal(await saveAndroidBlob(bridge, new Blob([input]), 'x.encrypted'), true);
  assert.deepEqual(Buffer.concat(chunks), Buffer.from(input));
  assert.deepEqual(methods, ['begin', 'write', 'write', 'write', 'finish']);
});
test('cancellation never writes or claims a saved key; a failure aborts', async () => {
  const methods = [];
  const bridge = { getPlatform: () => 'android', async nativePromise(_, method) { methods.push(method); return { cancelled: true }; } };
  assert.equal(await saveAndroidBlob(bridge, new Blob(['key']), 'key.txt'), false);
  assert.deepEqual(methods, ['begin']);
  methods.length = 0;
  bridge.nativePromise = async (_, method) => { methods.push(method); if (method === 'begin') return { id: 'x' }; if (method === 'write') throw Error('disk full'); };
  await assert.rejects(saveAndroidBlob(bridge, new Blob(['key']), 'key.txt'), /incomplete copy/);
  assert.deepEqual(methods, ['begin', 'write', 'abort']);
});
test('empty files finish correctly without chunks', async () => {
  const methods = [];
  const bridge = { getPlatform: () => 'android', async nativePromise(_, method) { methods.push(method); return { id: 'x' }; } };
  assert.equal(await saveAndroidBlob(bridge, new Blob([]), 'empty'), true);
  assert.deepEqual(methods, ['begin', 'finish']);
});
