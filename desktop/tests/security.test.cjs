'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { resourceKey, isAllowedExternal, isLocalBlob, htmlPolicy } = require('../security.cjs');
test('only embedded Enclave origin can resolve a resource', () => {
  assert.equal(resourceKey('enclave://app/'), '/index.html');
  assert.equal(resourceKey('enclave://app/_next/static/chunks/main.js'), '/_next/static/chunks/main.js');
  for (const url of ['https://app/index.html','enclave://evil/index.html','enclave://app:43/index.html','enclave://username@app/index.html','enclave://app/a%2f..%2fsecret','enclave://app/a%5csecret','enclave://app/%00','enclave://app/index.html?secret=1']) assert.equal(resourceKey(url), null, url);
});
test('external URL allowlist cannot carry user data', () => {
  assert.ok(isAllowedExternal('https://github.com/hopeugetherpes/enclave'));
  for (const url of ['https://github.com/hopeugetherpes/enclave?secret=1','https://github.com/hopeugetherpes/enclave#secret','file:///etc/passwd','https://github.com.evil.example','https://example.com','javascript:alert(1)']) assert.ok(!isAllowedExternal(url), url);
});
test('only local app blobs allowed for user downloads', () => {
  assert.ok(isLocalBlob('blob:enclave://app/9c15fd8b-d070-4ff6-867c-a842a5ac353c'));
  for (const url of ['https://website.example/test','blob:https://example.com/abc','file:///etc/passwd','blob:enclave://evil/abc']) assert.ok(!isLocalBlob(url), url);
});
test('desktop contains a strict CSP and denies frames', () => {
  const good = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; connect-src 'none'; script-src 'self' 'wasm-unsafe-eval' 'sha256-abc'; style-src 'self' 'unsafe-inline'"/>`;
  assert.equal(htmlPolicy(good), "default-src 'none'; connect-src 'none'; script-src 'self' 'wasm-unsafe-eval' 'sha256-abc'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'");
  assert.throws(() => htmlPolicy('<html></html>'));
  assert.throws(() => htmlPolicy(good.replace("connect-src 'none'", 'connect-src *')));
  assert.throws(() => htmlPolicy(good.replace("'wasm-unsafe-eval'", "'unsafe-eval'")));
  assert.throws(() => htmlPolicy(good.replace("'wasm-unsafe-eval'", "'unsafe-inline'")));
});

// Synthetic directive used solely to exercise the attribute decoder.
test('CSP attribute entities are decoded exactly once', () => {
  const base = "default-src 'none'; connect-src 'none'; script-src 'self'";
  const cases = [
    ['&amp;quot;', '&quot;'],
    ['&amp;&quot;&lt;&gt;', '&"<>'],
    ['&amp;amp;', '&amp;'],
    ['&amp;lt;&amp;gt;', '&lt;&gt;'],
    ['&amp;amp;quot;', '&amp;quot;'],
    ['&unknown; &amp', '&unknown; &amp'],
  ];
  for (const [encoded, expected] of cases) {
    const html = `<meta http-equiv="Content-Security-Policy" content="${base}; x-test ${encoded}"/>`;
    assert.equal(htmlPolicy(html), `${base}; x-test ${expected}; frame-ancestors 'none'`, encoded);
  }
});

const { newerDesktopRelease } = require('../update.cjs');
test('update check recognizes only newer desktop release tags, not offline releases or drafts', () => {
  const entries = [
    { tag_name: 'v99.0.0', draft: false },
    { tag_name: 'desktop-v9.0.0', draft: true },
    { tag_name: 'desktop-v0.1.0-beta.10', draft: false, prerelease: true, html_url: 'https://evil.example' },
    { tag_name: 'desktop-v0.1.0-beta.2', draft: false, prerelease: true },
    { tag_name: 'desktop-v0.1.0-beta.100?secret=1', draft: false },
  ];
  assert.deepEqual(newerDesktopRelease('0.1.0-beta.1', entries), { version: '0.1.0-beta.10', url: 'https://github.com/hopeugetherpes/enclave/releases/tag/desktop-v0.1.0-beta.10' });
  assert.equal(newerDesktopRelease('0.1.0', entries), null);
  assert.deepEqual(newerDesktopRelease('0.1.0-beta.10', [...entries, {tag_name:'desktop-v0.1.0',draft:false,prerelease:false}]), {version:'0.1.0',url:'https://github.com/hopeugetherpes/enclave/releases/tag/desktop-v0.1.0'});
});

const { storeConfig } = require('../store-config.cjs');
test('Store package requires a real-shaped identity and monotonic numeric version, with revision zero', () => {
  const values = { identity: 'Example.Enclave', publisher: 'CN=Example', publisherDisplayName: 'Example', displayName: 'Enclave', version: '1.0.0' };
  const config = storeConfig(values);
  assert.equal(config.appx.identityName, values.identity);
  assert.equal(config.appx.publisher, values.publisher);
  assert.equal(config.appx.setBuildNumber, false);
  assert.deepEqual(config.appx.capabilities, ['runFullTrust']);
  assert.equal(config.extraMetadata.enclaveDistribution, 'microsoft-store');
  assert.equal(config.win.target, 'appx');
  for (const version of ['0.1.0', '1.0.0.1', '1.0.0-beta.1', '1.65536.0', '1.01.0']) assert.throws(() => storeConfig({...values, version}));
  assert.throws(() => storeConfig({...values, publisher: ''}));
  assert.throws(() => storeConfig({...values, identity: 'invalid identity'}));
});
