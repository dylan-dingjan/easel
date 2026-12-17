<div align="center">

<img src=".github/assets/logo-mark.svg" width="88" height="88" alt="Easel logo" />

# Easel

**An open-source, local-first design editor for social posts, presentations, documents and short videos.**

Runs entirely in your browser. No account, no server, no tracking.

[![License: MIT](https://img.shields.io/badge/license-MIT-FF5A1F.svg)](LICENSE)
![Built with React and TypeScript](https://img.shields.io/badge/built%20with-React%20%2B%20TypeScript-1F1E26.svg)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-3DDC97.svg)](CONTRIBUTING.md)

<img src=".github/assets/screenshot-editor.png" alt="The Easel editor with a social post open" width="100%" />

</div>

## What it does

Easel is a full design tool you can host yourself, or simply run locally.

- **Design anything that fits on a page:** Instagram posts and stories,
  carousels, YouTube thumbnails, presentations, flyers, posters, business cards
  and A4 documents, or any custom size.
- **A real editor:** text with rich formatting, shapes, lines, photo frames,
  tables, charts, stickers, icons, QR codes, gradients, filters, masks, layers,
  alignment guides, grouping, multi-page documents and undo history.
- **Motion and sound:** element animations, page transitions, video clips,
  audio tracks, sound effects and voice-over recording.
- **Quick post:** drop in photos, fill in the text of a template, and share,
  without opening the editor. Made for your phone.
- **Templates and brand kits:** start from hundreds of templates, save your
  own, and keep logos, colors and fonts for every brand you work for.
- **Export everything:** PNG, JPG, WebP, GIF, SVG, vector PDF with embedded
  fonts, editable PowerPoint (PPTX), MP4 and WebM. Import PDF, PPTX, SVG and
  images.
- **Present:** full-screen presenter mode with speaker notes and a separate
  audience window.
- **Free stock media:** search CC0 and public-domain photos and sounds from
  Openverse, with credits kept on every element.
- **Local-first:** your work is saved in your browser (IndexedDB), with
  automatic versions, folders, favorites and a trash. It works offline and
  installs as an app.
- **Make it yours:** swap the storage backend, the brand, the templates and the
  document sizes in a few files.

<table>
  <tr>
    <td width="50%"><img src=".github/assets/screenshot-designs.png" alt="The designs overview" /></td>
    <td width="50%"><img src=".github/assets/screenshot-templates.png" alt="The template library" /></td>
  </tr>
  <tr>
    <td width="50%"><img src=".github/assets/screenshot-brand.png" alt="A brand kit with colors and fonts" /></td>
    <td width="50%"><img src=".github/assets/screenshot-quick.png" alt="Quick post on a phone" /></td>
  </tr>
</table>

## Quick start

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
git clone https://github.com/dylan-dingjan/easel.git
cd easel
npm install
npm run dev
```

Open http://localhost:5173 and start designing.

To build a production version:

```bash
npm run build     # static files in dist/
npm run preview   # try the build on http://localhost:4173
```

## Hosting

The build is a folder of static files. Put it on any static host (Netlify,
Vercel, Cloudflare Pages, nginx, S3) with a fallback to `index.html`, or use the
included Docker image:

```bash
docker build -t easel .
docker run -p 8080:80 easel
```

See [docs/self-hosting.md](docs/self-hosting.md) for platform notes, cache
headers and the third-party services Easel can contact.

## How your data is stored

By default every design, upload, font and brand kit stays in the browser you
used to make it. Nothing is uploaded anywhere. That also means clearing your
browser's site data deletes your work, so download what matters.

Want designs on a server, shared between devices or people? Everything goes
through one small interface, `StorageAdapter`. Implement it for your backend
(REST API, Firebase, Supabase, S3, ...) and switch to it in one line. See
[docs/storage.md](docs/storage.md).

## Customizing

| To change | Look at |
| --- | --- |
| Colors, fonts, radii | [`src/kit/tokens.css`](src/kit/tokens.css) |
| Name, logo and icons | [`src/kit/Logo.tsx`](src/kit/Logo.tsx), [`public/`](public) |
| A built-in brand kit for your organization | [`src/data/brands.ts`](src/data/brands.ts) |
| Starter templates | [`src/editor/lib/templates/starters.ts`](src/editor/lib/templates/starters.ts) |
| Storage backend | [`src/storage/`](src/storage) |

[docs/customizing.md](docs/customizing.md) covers each of these, and
[docs/architecture.md](docs/architecture.md) explains how the code fits
together.

## Tech stack

React 19, TypeScript, Vite, [Konva](https://konvajs.org) for the canvas,
Zustand, Radix UI, Tailwind CSS v4, pdf.js, and WebCodecs for video export.

## Browser support

Recent versions of Chrome, Edge, Firefox and Safari, on desktop and mobile.
Video export needs WebCodecs (Chrome, Edge and Safari 17+).

## Contributing

Issues and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md)
to get set up, and the [code of conduct](CODE_OF_CONDUCT.md). Security problems
go through [SECURITY.md](SECURITY.md).

## License and credits

Easel is released under the [MIT License](LICENSE).

The editor is based on [Canvix](https://github.com/mir-ashiq/canvix) by Ashiq
Hussain Mir (MIT). Background removal uses the optional, AGPL-3.0 licensed
`@imgly/background-removal` package; leave it out with
`npm install --omit=optional`. See [NOTICE.md](NOTICE.md) for all third-party
notices.
