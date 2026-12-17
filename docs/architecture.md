# Architecture

Easel is a single-page React app. There is no server component: the build is a
folder of static files, and all work happens in the browser.

```
src/
├── main.tsx            start-up: service worker, storage, cleanup, router
├── router.tsx          routes
├── Shell.tsx, nav.ts   the frame and navigation around the overview pages
├── kit/                the Easel UI kit: tokens, buttons, fields, dialogs, app shell, logo
├── routes/             overview pages: designs, quick post, new, templates, brand, media, trash
├── ui/                 pieces shared by those pages (design card, dialogs, toasts)
├── data/               everything that reads or writes data, on top of the storage adapter
├── storage/            the StorageAdapter contract and the default IndexedDB adapter
├── pwa/                service worker registration and the update banner
└── editor/             the design editor (based on Canvix, see NOTICE.md)
    ├── components/     editor UI: top bar, side panels, properties bar, canvas, dialogs
    ├── store/          the editor state (Zustand): pages, selection, history
    └── lib/            rendering helpers and exporters (PDF, PPTX, SVG, GIF, video), templates, fonts
```

## Start-up

[`src/main.tsx`](../src/main.tsx) registers the service worker and loads the
storage adapter before the first render, then runs a small cleanup
(`src/data/cleanup.ts`) in the background. The overview pages load immediately;
the editor and the quick-post screen are split into their own chunks and load on
demand.

## Data flow

Pages and the editor never talk to storage directly. They call functions in
[`src/data/`](../src/data), which use the adapter from
[`src/storage/`](../src/storage). A design is stored as a small row (name, size,
dates) plus its pages, compressed, under a separate path, so the overview stays
fast however large designs get. See [storage.md](storage.md).

While a design is open, the editor autosaves through
[`src/data/designs.ts`](../src/data/designs.ts). Every save also writes a draft
to IndexedDB first; if the save does not go through, the draft is merged back
when the design is opened again. Versions are created automatically every so
often, and manually from the editor's menu.

## The editor

The canvas is drawn with [Konva](https://konvajs.org) through react-konva. The
document model lives in [`src/editor/lib/types.ts`](../src/editor/lib/types.ts):
a design is a list of pages, each with a background and a list of elements
(text, shapes, images, frames, groups, tables, charts, video, audio, ...).
Editor state, undo/redo and selection live in a Zustand store
([`src/editor/store/editor-store.ts`](../src/editor/store/editor-store.ts)).

Exports run in the browser:

- PNG, JPG, WebP and GIF render through an off-screen stage;
- PDF is written as vector output with embedded fonts (`lib/pdf/`);
- PPTX is generated as native PowerPoint shapes and text (`lib/pptx/`);
- MP4 and WebM are encoded with WebCodecs (`lib/video-export.ts`);
- SVG export maps elements to SVG markup.

Imports (PDF, PPTX, SVG and images) live in
[`src/data/import.ts`](../src/data/import.ts).

## Styling

The overview pages and dialogs use the UI kit in [`src/kit/`](../src/kit) with
plain CSS and design tokens in [`src/kit/tokens.css`](../src/kit/tokens.css).
The editor uses Tailwind CSS v4 utilities, with its theme mapped to the same
tokens in [`src/editor/globals.css`](../src/editor/globals.css). Change the
tokens and both follow.

## Offline and updates

[`public/sw.js`](../public/sw.js) serves stored files, caches the app shell and
fonts, and holds new versions back until the user clicks **Update now** in the
banner, so the app never swaps versions in the middle of an edit.
