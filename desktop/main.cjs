'use strict';

const { app, BrowserWindow, protocol, session, shell, Menu, dialog } = require('electron');
const { readdir, readFile, mkdir, writeFile, rename } = require('node:fs/promises');
const path = require('node:path');
const { APP_URL, MIME_TYPES, isAllowedExternal, resourceKey, isLocalBlob, htmlPolicy } = require('./security.cjs');
const { newerDesktopRelease, fetchDesktopReleases } = require('./update.cjs');
const rendererRoot = path.join(__dirname, 'renderer');
// The Store owns updates for its distribution. The build marker also covers MSIX environments
// where process.windowsStore is unavailable. Neither value can be set by the renderer.
const storeManaged = process.windowsStore === true || require('./package.json').enclaveDistribution === 'microsoft-store';

// No dev server, remote renderer resources, automatic installer, crash reporter or persistent browser profile.
app.commandLine.appendSwitch('disable-background-networking');
app.commandLine.appendSwitch('disable-component-update');
app.commandLine.appendSwitch('disable-domain-reliability');
app.commandLine.appendSwitch('disable-sync');
app.commandLine.appendSwitch('disable-breakpad');
protocol.registerSchemesAsPrivileged([{ scheme: 'enclave', privileges: {
  standard: true, secure: true, supportFetchAPI: true, stream: true,
}}]);

async function collectAssets(dir, assets = new Map()) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const absolute = path.join(dir, entry.name);
    if (entry.isDirectory()) await collectAssets(absolute, assets);
    else if (entry.isFile()) {
      const extension = path.extname(entry.name);
      if (!MIME_TYPES.has(extension)) continue;
      const key = '/' + path.relative(rendererRoot, absolute).split(path.sep).join('/');
      assets.set(key, { absolute, type: MIME_TYPES.get(extension), policy: extension === '.html' ? htmlPolicy(await readFile(absolute, 'utf8')) : null });
    }
  }
  return assets;
}

let desktopSession;
async function initialise() {
  if (desktopSession) return desktopSession;
  const assets = await collectAssets(rendererRoot);
  if (!assets.has('/index.html')) throw new Error('Desktop renderer was not built');
  // A non-persist partition keeps application cookies and web storage in memory.
  desktopSession = session.fromPartition('enclave-desktop', { cache: false });
  desktopSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  desktopSession.setPermissionCheckHandler(() => false);
  desktopSession.setDevicePermissionHandler(() => false);
  desktopSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*', 'file://*/*'] }, (_details, callback) => callback({ cancel: true }));
  desktopSession.protocol.handle('enclave', async request => {
    const asset = assets.get(resourceKey(request.url));
    if (!asset || !['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 404 });
    const headers = {
      'Content-Type': asset.type,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'X-Frame-Options': 'DENY',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), usb=(), serial=(), payment=(), display-capture=()',
    };
    if (asset.policy) headers['Content-Security-Policy'] = asset.policy;
    return new Response(request.method === 'HEAD' ? null : await readFile(asset.absolute), { headers });
  });
  // Only authenticated local blob outputs should reach the OS save dialog.
  desktopSession.on('will-download', (event, item) => {
    if (!isLocalBlob(item.getURL())) event.preventDefault();
  });
  return desktopSession;
}

async function createWindow({ show = true } = {}) {
  const ses = await initialise();
  const win = new BrowserWindow({
    title: 'Enclave', width: 1000, height: 800, minWidth: 400, minHeight: 500,
    show, autoHideMenuBar: false, backgroundColor: "#0a0a0a",
    icon: path.join(__dirname, 'renderer', 'logo.png'),
    webPreferences: {
      session: ses, sandbox: true, contextIsolation: true, nodeIntegration: false,
      nodeIntegrationInWorker: false, nodeIntegrationInSubFrames: false,
      webSecurity: true, allowRunningInsecureContent: false, webviewTag: false,
      devTools: false, spellcheck: false, safeDialogs: true,
      navigateOnDragDrop: false, websql: false,
    },
  });
  const contents = win.webContents;
  contents.on('will-navigate', event => event.preventDefault());
  contents.on('will-frame-navigate', event => event.preventDefault());
  contents.on('will-redirect', event => event.preventDefault());
  contents.on('will-attach-webview', event => event.preventDefault());
  contents.setWindowOpenHandler(({ url }) => {
    if (isAllowedExternal(url)) void shell.openExternal(url).catch(() => {});
    return { action: 'deny' };
  });
  await win.loadURL(APP_URL);
  return win;
}

let updateCheckEnabled = true;
let updateCheckRunning = false;
async function readUpdatePreference() {
  try { const settings = JSON.parse(await readFile(path.join(app.getPath('userData'), 'updates.json'), 'utf8')); updateCheckEnabled = settings.checkAtLaunch !== false; }
  catch { updateCheckEnabled = true; }
}
async function saveUpdatePreference(enabled) {
  updateCheckEnabled = enabled;
  const directory = app.getPath('userData');
  await mkdir(directory, { recursive: true });
  const file = path.join(directory, 'updates.json');
  await writeFile(file + '.tmp', JSON.stringify({ checkAtLaunch: enabled }), { mode: 0o600 });
  await rename(file + '.tmp', file);
}
async function checkForUpdates(manual = false) {
  if (storeManaged || updateCheckRunning || (!manual && !updateCheckEnabled)) return;
  updateCheckRunning = true;
  try {
    const release = newerDesktopRelease(app.getVersion(), await fetchDesktopReleases());
    if (release) {
      const { response } = await dialog.showMessageBox({ type: 'info', title: 'Enclave update available', message: `Enclave Desktop ${release.version} is available.`, detail: 'Download the latest version from GitHub Releases. Enclave will not install it automatically.', buttons: ['Open GitHub release', 'Later'], defaultId: 0, cancelId: 1 });
      if (response === 0) await shell.openExternal(release.url);
    } else if (manual) await dialog.showMessageBox({ type: 'info', title: 'Enclave updates', message: 'You are using the latest available Desktop release.' });
  } catch {
    if (manual) await dialog.showMessageBox({ type: 'warning', title: 'Enclave updates', message: 'Unable to check for updates. You can try again later.' });
  } finally { updateCheckRunning = false; }
}
function updateMenu() {
  return { label: 'Updates', submenu: [
    { label: 'Check for updates…', click: () => void checkForUpdates(true) },
    { label: 'Check for updates at launch', type: 'checkbox', checked: updateCheckEnabled, click: item => {
      void saveUpdatePreference(item.checked).catch(() => { void dialog.showMessageBox({ type: 'warning', message: 'Could not save your update preference.' }); });
    }},
  ] };
}

function start() {
  app.whenReady().then(async () => {
    if (!storeManaged) await readUpdatePreference();
    const updates = storeManaged ? [] : [updateMenu()];
    Menu.setApplicationMenu(Menu.buildFromTemplate(process.platform === 'darwin' ? [
      { role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }, ...updates,
    ] : [{ role: 'editMenu' }, { role: 'windowMenu' }, ...updates]));
    await createWindow();
    if (!storeManaged) void checkForUpdates();
    app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) void createWindow().catch(() => app.quit()); });
  }).catch(error => { console.error('Enclave failed to start:', error.message); app.exit(1); });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
}
module.exports = { createWindow, start };
