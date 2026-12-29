# Image Markup

A simple Windows app for viewing and marking up images.

**[Download the latest installer](../../releases/latest)** (64-bit Windows 10 or 11)

![Arrows, lines and pen strokes with different tips](docs/screenshot.png)

## What it does

- **View:** open one image and move through the rest of its folder with the mouse wheel, arrow keys or thumbnails. It can be your default image viewer.
- **Mark up:** arrows, lines, circles, boxes, pen, text, numbered markers and highlights. Move, copy, restyle or delete them at any time.
- **Combine images:** snip part of one image, or copy all of it, and paste it onto another.
- **Hide details:** blur an area, or cover it with a solid black box. Use the box for passwords and serial numbers, because blurred text can sometimes be recovered.
- **Crop, shrink and fade** the image.
- **Save** a copy beside the original as PNG or JPG. **Save** never overwrites the original.

The app works offline and doesn't send your images anywhere. Press **F1** in the app for shortcuts and tips.

## Installing

Run `Image-Markup-Setup-<version>.exe`. It installs for your Windows account only and doesn't need an administrator. To update, run a newer installer over the old one. Add `/S` to install silently.

The installer isn't signed, so Windows may say "Windows protected your PC". Choose **More info > Run anyway** if you downloaded it from this page.

HEIC photos aren't supported, and GIFs show only their first frame.

## Building it yourself

You need [Node.js](https://nodejs.org) 22.12 or newer, and [NSIS](https://nsis.sourceforge.io) for the installer.

```
npm ci
npx install-electron
npm start        # run the app
npm test         # test it
npm run build    # build the installer into out/
```

## Releasing a new version

1. Change `version` in `src/package.json`.
2. Add a section for that version to `CHANGELOG.md`.
3. Push to `main`.

GitHub builds the installer on Windows, installs it, runs the tests on the installed app, and then publishes the release.

## License

Copyright (C) 2026 Hadi

This program is free software: you can redistribute it and/or modify it under the terms of the GNU General Public License, version 3, as published by the Free Software Foundation. It is distributed without any warranty. See [LICENSE](LICENSE).

It is built with [Electron](https://www.electronjs.org), which has its own licenses. They are included with the installed app.
