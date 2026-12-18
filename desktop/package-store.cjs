'use strict';
const { storeConfig } = require('./store-config.cjs');
const { build, Platform, Arch } = require('electron-builder');
const config = storeConfig({
  identity: process.env.STORE_IDENTITY,
  publisher: process.env.STORE_PUBLISHER,
  publisherDisplayName: process.env.STORE_PUBLISHER_DISPLAY_NAME,
  displayName: process.env.STORE_DISPLAY_NAME,
  version: process.env.STORE_VERSION,
});
// Microsoft signs certified Store packages; never publish this unsigned build to GitHub Releases.
process.env.CSC_IDENTITY_AUTO_DISCOVERY = 'false';
build({ targets: Platform.WINDOWS.createTarget(['appx'], Arch.x64), config, publish: 'never' })
  .catch(error => { console.error(error.message); process.exitCode = 1; });
