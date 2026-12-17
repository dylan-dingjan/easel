# Self-hosting

Easel builds to a folder of static files. Any static host works, as long as it
does two things:

1. **Falls back to `index.html`** for unknown paths, because the app uses
   client-side routing (`/designs`, `/design/abc`, ...).
2. **Serves `sw.js` and `build-id.js` without long-term caching**, so returning
   visitors notice new versions. Everything under `/assets/` has a content hash
   and can be cached forever.

```bash
npm ci
npm run build      # outputs dist/
npm run preview    # serves dist/ on http://localhost:4173 to try it
```

Use HTTPS (or `localhost`). Service workers, and with them offline support and
file storage, only work in a secure context.

## Docker

The repository includes a [`Dockerfile`](../Dockerfile) that builds the app and
serves it with nginx:

```bash
docker build -t easel .
docker run -p 8080:80 easel
```

Then open http://localhost:8080. The nginx config is in
[`deploy/nginx.conf`](../deploy/nginx.conf).

## Netlify and Cloudflare Pages

Build command `npm run build`, publish directory `dist`. The
[`public/_redirects`](../public/_redirects) file adds the `index.html` fallback
on both platforms.

## Vercel

Import the repository; the framework preset "Vite" is detected automatically.
[`vercel.json`](../vercel.json) adds the fallback and cache headers.

## GitHub Pages

GitHub Pages has no fallback rewrites. Copy `dist/index.html` to
`dist/404.html` after building so deep links still load the app, and serve it
from a custom domain or the root of a `username.github.io` repository: Easel
expects to live at the root path `/`.

## Any other web server

For nginx, Caddy, Apache or similar: serve `dist/`, rewrite unknown paths to
`/index.html`, and send `Cache-Control: no-cache` for `/sw.js`,
`/build-id.js`, `/index.html` and `/manifest.json`.

## Data and privacy

With the default storage adapter, a hosted copy of Easel never receives any
designs: everything stays in each visitor's browser. Visitors should keep that
in mind, because clearing site data removes their work. Use **Download** in the
editor (PDF, PNG, PPTX and more) or switch to a server-side storage adapter
(see [storage.md](storage.md)) when designs need to outlive a browser.

The app itself contains no analytics or tracking. It contacts these third-party
services when a feature needs them:

| Service | When |
| --- | --- |
| `cdn.jsdelivr.net` (Fontsource) | loading a font used in a design |
| `api.openverse.org` | searching free photos or sounds |
| `api.iconify.design` | searching icons in the Icons app |
| `staticimgly.com` | downloading the model for background removal (optional package) |
| `i.ytimg.com`, `youtube.com` | embedding a YouTube video |
