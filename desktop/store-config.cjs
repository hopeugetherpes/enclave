'use strict';

// Identity values come from Partner Center, not from credentials or guessed names.
// Store numeric package versions are intentionally independent of GitHub semver.
function storeConfig({ identity, publisher, publisherDisplayName, displayName, version }) {
  if (!/^[A-Za-z0-9.-]{3,50}$/.test(identity || '')) throw new Error('Invalid Store package identity');
  if (!/^CN=[^\x00-\x1f\x7f]+$/.test(publisher || '')) throw new Error('Invalid Store publisher identity');
  for (const [label, value] of [['publisher display name', publisherDisplayName], ['app display name', displayName]]) {
    if (typeof value !== 'string' || value.length < 1 || value.length > 256 || /[\x00-\x1f\x7f]/.test(value)) throw new Error(`Invalid Store ${label}`);
  }
  if (!/^[1-9]\d{0,4}\.(?:0|[1-9]\d{0,4})\.(?:0|[1-9]\d{0,4})$/.test(version || '') || version.split('.').some(part => Number(part) > 65535)) throw new Error('Store version must be three integers in range, with a nonzero major; revision is always 0');
  return {
    extends: './electron-builder.yml',
    directories: { output: 'dist-store', buildResources: 'assets' },
    extraMetadata: { version, enclaveDistribution: 'microsoft-store' },
    win: { target: 'appx' },
    appx: {
      identityName: identity, publisher, publisherDisplayName, displayName,
      applicationId: 'Enclave', languages: ['en-US'], backgroundColor: '#ffffff',
      setBuildNumber: false, addAutoLaunchExtension: false, capabilities: ['runFullTrust'],
      minVersion: '10.0.17763.0',
    },
  };
}
module.exports = { storeConfig };
