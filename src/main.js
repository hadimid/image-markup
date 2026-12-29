// Image Markup. Copyright (C) 2026 Hadi. License: GPL-3.0-only, see LICENSE.
// Window, files and folders. The editor itself is in index.html.
const { app, BrowserWindow, Menu, dialog, ipcMain, clipboard, ClipboardItem, session, shell } = require('electron');
const fs = require('fs/promises'), fss = require('fs'), path = require('path');
const EXT = /\.(jpe?g|jfif|png|webp|bmp|gif|avif|svg|ico)$/i;
const isImg = p => EXT.test(p);
const byName = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }).compare;

// ---- what to show for a set of paths
async function folder(dir) {
  const list = await fs.readdir(dir, { withFileTypes: true });
  return list.filter(e => !e.isDirectory() && isImg(e.name) && !e.name.startsWith('._')).map(e => ({ name: e.name, path: path.join(dir, e.name) })).sort((a, b) => byName(a.name, b.name));
}
// One image opens its whole folder, at that image. Several images open just those.
async function resolve(paths) {
  const files = [], out = [];
  for (const p of paths) {
    const st = await fs.stat(p).catch(() => null);
    if (st?.isDirectory()) out.push(...await folder(p).catch(() => []));
    else if (st && isImg(p)) files.push(path.resolve(p));
  }
  if (files.length === 1 && !out.length) {
    const me = { name: path.basename(files[0]), path: files[0] };
    const list = await folder(path.dirname(files[0])).catch(() => []);
    const at = list.findIndex(f => f.path.toLowerCase() === files[0].toLowerCase());
    return at < 0 ? { list: [me], at: 0 } : { list, at };
  }
  out.push(...files.map(p => ({ name: path.basename(p), path: p })).sort((a, b) => byName(a.name, b.name)));
  return { list: out, at: 0 };
}

// ---- windows
const stateFile = () => path.join(app.getPath('userData'), 'window.json');
const start = new Map(), empty = new Set();
function createWindow(paths) {
  let s = {}; try { s = JSON.parse(fss.readFileSync(stateFile(), 'utf8')); } catch {}
  const n = BrowserWindow.getAllWindows().length;
  const w = new BrowserWindow({
    width: s.width || 1200, height: s.height || 800, minWidth: 420, minHeight: 420, show: false,
    title: 'Image Markup', backgroundColor: '#1b1c1f', icon: path.join(__dirname, 'icon.ico'),
    ...(n || s.x === undefined ? {} : { x: s.x, y: s.y }),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false }
  });
  const id = w.webContents.id;
  if (paths.length) start.set(id, paths); else empty.add(id);
  if (s.max) w.maximize();
  w.once('ready-to-show', () => w.show());
  w.on('close', () => { try { fss.writeFileSync(stateFile(), JSON.stringify({ ...w.getNormalBounds(), max: w.isMaximized() })); } catch {} });
  w.on('closed', () => { start.delete(id); empty.delete(id); });
  w.webContents.on('will-prevent-unload', e => {
    const r = dialog.showMessageBoxSync(w, { type: 'warning', title: 'Image Markup', message: 'Close without saving?', detail: 'Some images have edits you have not saved.', buttons: ['Keep editing', 'Close without saving'], defaultId: 0, cancelId: 0, noLink: true });
    if (r === 1) e.preventDefault();
  });
  w.webContents.on('will-navigate', e => e.preventDefault());
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  w.webContents.on('before-input-event', (e, i) => { if (i.type === 'keyDown' && i.key === 'F11') { w.setFullScreen(!w.isFullScreen()); e.preventDefault(); } });
  w.loadFile('index.html');
}
const front = w => { if (w.isMinimized()) w.restore(); w.show(); w.focus(); };
function launch(paths) {
  const blank = BrowserWindow.getAllWindows().find(w => empty.has(w.webContents.id));
  if (!blank) return createWindow(paths);
  front(blank);
  if (paths.length) resolve(paths).then(r => blank.webContents.send('open', r));
}

const args = process.argv.slice(app.isPackaged ? 1 : 2).filter(a => !a.startsWith('-')).map(a => path.resolve(a)).filter(p => fss.existsSync(p) && p !== app.getAppPath());
app.commandLine.appendSwitch('disable-component-update');
// The app never needs the network, so nothing in it can reach the network
app.commandLine.appendSwitch('host-resolver-rules', 'MAP * ~NOTFOUND');
app.commandLine.appendSwitch('no-proxy-server');
app.setAppUserModelId('ImageMarkup');
if (!app.requestSingleInstanceLock({ paths: args })) app.quit();
else {
  app.on('second-instance', (e, argv, cwd, data) => launch(data?.paths || []));
  Menu.setApplicationMenu(null);
  app.whenReady().then(() => { session.defaultSession.setSpellCheckerEnabled(false); createWindow(args); });
  app.on('window-all-closed', () => app.quit());
}

// ---- requests from the editor
const win = e => BrowserWindow.fromWebContents(e.sender);
const need = p => { if (typeof p !== 'string' || !isImg(p)) throw Error('Not an image'); return p; };
ipcMain.handle('initial', async e => { const p = start.get(e.sender.id); start.delete(e.sender.id); return p ? resolve(p) : null; });
ipcMain.on('used', e => empty.delete(e.sender.id));
ipcMain.on('title', (e, t) => win(e)?.setTitle(t ? `${t} - Image Markup` : 'Image Markup'));
ipcMain.handle('resolve', (e, paths) => resolve(paths.filter(p => typeof p === 'string' && p)));
ipcMain.handle('read', (e, p) => fs.readFile(need(p)));
ipcMain.handle('pick', async (e, what) => {
  const r = await dialog.showOpenDialog(win(e), what === 'folder' ? { properties: ['openDirectory'] }
    : { properties: ['openFile', 'multiSelections'], filters: [{ name: 'Images', extensions: ['jpg', 'jpeg', 'jfif', 'png', 'webp', 'bmp', 'gif', 'avif', 'svg', 'ico'] }] });
  return r.canceled ? null : resolve(r.filePaths);
});
// Saves beside the original and never replaces a file: photo-marked.jpg, photo-marked-2.jpg, ...
ipcMain.handle('save', async (e, { from, name, ext, data, ask }) => {
  if (!['png', 'jpg'].includes(ext)) throw Error('Unknown format');
  name = String(name).replace(/[\\/:*?"<>|\x00-\x1f]/g, '-').replace(/[. ]+$/, '') || 'image';
  const buf = Buffer.from(data), dir = from ? path.dirname(need(from)) : null;
  if (dir && !ask) {
    try {
      for (let i = 1; ; i++) {
        const p = path.join(dir, `${name}${i > 1 ? '-' + i : ''}.${ext}`);
        try { await fs.writeFile(p, buf, { flag: 'wx' }); return { path: p, name: path.basename(p), same: true }; }
        catch (x) { if (x.code !== 'EEXIST') throw x; }
      }
    } catch (x) { if (!['EACCES', 'EPERM', 'EROFS'].includes(x.code)) throw x; } // read-only folder: ask where instead
  }
  const r = await dialog.showSaveDialog(win(e), { defaultPath: path.join(ask && dir || app.getPath('pictures'), `${name}.${ext}`), filters: [{ name: ext.toUpperCase(), extensions: [ext] }] });
  if (r.canceled) return null;
  await fs.writeFile(r.filePath, buf);
  return { path: r.filePath, name: path.basename(r.filePath), same: dir === path.dirname(r.filePath) };
});
ipcMain.handle('copy', (e, data) => clipboard.write([new ClipboardItem({ 'image/png': new Blob([data], { type: 'image/png' }) })]));
ipcMain.on('defaults', () => shell.openExternal('ms-settings:defaultapps?registeredAppUser=Image%20Markup'));
// Copied items, shared by all windows. The text on the clipboard tells a paste that they are the latest thing copied.
let copied = null;
ipcMain.handle('setItems', (e, r, mark) => { copied = r; return clipboard.writeText(String(mark)); });
ipcMain.handle('getItems', () => copied);
ipcMain.handle('version', () => app.getVersion());
ipcMain.on('paste', e => e.sender.paste());
// Esc with nothing to cancel: leave full screen first, then close this window
ipcMain.on('close', e => { const w = win(e); if (w?.isFullScreen()) w.setFullScreen(false); else w?.close(); });
