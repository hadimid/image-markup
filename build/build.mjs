// Builds the Windows app and its installer: out/Image-Markup-Setup-<version>.exe
// Needs NSIS (makensis). Works on Windows and Linux.
import { packager } from '@electron/packager';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

process.chdir(path.join(import.meta.dirname, '..'));
const { version } = JSON.parse(fs.readFileSync('src/package.json', 'utf8'));
const [dir] = await packager({
  dir: 'src', out: 'out', name: 'Image Markup', platform: 'win32', arch: 'x64', overwrite: true, asar: true,
  icon: 'src/icon.ico', appVersion: version, appCopyright: 'Copyright (C) 2026 Hadi',
  win32metadata: { CompanyName: 'Hadi', FileDescription: 'Image Markup', ProductName: 'Image Markup' }
});
// The app is in English, so the other browser languages only add size
for (const f of fs.readdirSync(path.join(dir, 'locales'))) if (f !== 'en-US.pak') fs.rmSync(path.join(dir, 'locales', f));

const nsis = process.platform === 'win32' && fs.existsSync('C:/Program Files (x86)/NSIS/makensis.exe') ? 'C:/Program Files (x86)/NSIS/makensis.exe' : 'makensis';
execFileSync(nsis, ['-V2', `-DVER=${version}`, 'build/setup.nsi'], { stdio: 'inherit' });
console.log(`Built out/Image-Markup-Setup-${version}.exe`);
