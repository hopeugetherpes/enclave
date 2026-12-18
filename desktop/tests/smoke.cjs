'use strict';
const assert = require('node:assert/strict');
const { app } = require('electron');
const { mkdtemp, readFile, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { createWindow } = require('../main.cjs');

// No update check or real user files. Use the actual hardened window and
// exercise browser-side cryptography and OS download plumbing.
const password = 'Synthetic-Smoke-Test#2026!';
const plain = Buffer.from('Enclave Desktop synthetic test — not user data.\n');
async function run() {
  const temp = await mkdtemp(join(tmpdir(), 'enclave-desktop-test-'));
  let win;
  try {
    win = await createWindow({ show: false });
    const wc = win.webContents;
    const js = code => wc.executeJavaScript(code, true);
    async function until(code) {
      for (let i = 0; i < 240; i++) {
        if (await js(code)) return;
        await new Promise(resolve => setTimeout(resolve, 500));
      }
      throw new Error('Timed out waiting for: ' + code);
    }
    function button(label) {
      return `Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim() === ${JSON.stringify(label)} && !b.disabled)`;
    }
    async function click(label) {
      await until(`!!(${button(label)})`);
      await js(`(${button(label)}).click()`);
    }
    async function loadFile(name, bytes) {
      await until("!!document.querySelector('input[type=file]')");
      await js(`(() => {
        const input = document.querySelector('input[type=file]');
        const files = new DataTransfer();
        files.items.add(new File([Uint8Array.from(${JSON.stringify([...bytes])})], ${JSON.stringify(name)}));
        input.files = files.files;
        input.dispatchEvent(new Event('change', { bubbles: true }));
      })()`);
      await until("!!document.querySelector('input[type=password]')");
      await js(`(() => {
        const input = document.querySelector('input[type=password]');
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ${JSON.stringify(password)});
        input.dispatchEvent(new Event('input', { bubbles: true }));
      })()`);
    }
    async function download(label, filename) {
      const file = join(temp, filename);
      let handle;
      const done = new Promise((resolve, reject) => {
        handle = (_event, item) => {
          item.setSavePath(file);
          item.once('done', (_e, state) => state === 'completed' ? resolve() : reject(new Error('Download ' + state)));
        };
        wc.session.once('will-download', handle);
      });
      // Attach rejection handler before clicking to avoid a lost rejection.
      done.catch(() => {});
      let timer;
      try {
        await click(label);
        await Promise.race([done, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Download timed out')), 30000); })]);
        return await readFile(file);
      } finally {
        clearTimeout(timer);
        wc.session.removeListener('will-download', handle);
      }
    }
    assert.equal(await js("typeof require === 'undefined' && typeof process === 'undefined' && window.isSecureContext"), true);
    assert.equal(await js("fetch('https://example.invalid/').then(() => false, () => true)"), true);
    const checkPanels = async () => {
      for (const label of ['100% Client-Side Processing', 'All File Extensions', 'Safari and browsers on iPhone', 'Save offline .html']) {
        assert.equal(await js(`document.body.innerText.includes(${JSON.stringify(label)})`), false, label);
      }
    };
    await checkPanels();
    // Wait for React hydration by switching tabs before interacting with fields.
    await until("Array.from(document.querySelectorAll('button')).some(b => b.textContent.trim() === 'Decryption')");
    await click('Decryption');
    await until("document.body.innerText.includes('Choose a file to decrypt')");
    await checkPanels();
    assert.equal(await js("document.documentElement.classList.contains('dark')"), true);
    await js("document.querySelector('button[aria-label=\"Switch to light mode\"]').click()");
    await until("!document.documentElement.classList.contains('dark')");
    await js("document.querySelector('button[aria-label=\"Switch to dark mode\"]').click()");
    await until("document.documentElement.classList.contains('dark')");
    await click('Encryption');
    await until("document.body.innerText.includes('Choose a file to encrypt')");
    await loadFile('smoke.txt', plain);
    await click('Encrypt File');
    const encrypted = await download('Download Encrypted File', 'smoke.txt.encrypted');
    assert.ok(encrypted.length > plain.length && !encrypted.includes(plain));
    await click('Decryption');
    await until("document.body.innerText.includes('Choose a file to decrypt')");
    await loadFile('smoke.txt.encrypted', encrypted);
    await click('Decrypt File');
    assert.deepEqual(await download('Download Decrypted File', 'smoke-recovered.txt'), plain);
    console.log('Desktop smoke: hardened local window, no Node or remote fetch, desktop-only UI, password encrypt/decrypt and native file downloads verified.');
  } finally {
    if (win && !win.isDestroyed()) win.destroy();
    await rm(temp, { recursive: true, force: true });
  }
}
app.whenReady().then(run).then(() => app.exit(0), error => {
  console.error(error);
  app.exit(1);
});
