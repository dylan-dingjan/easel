# Customizing Easel

Easel is meant to be forked and made your own. These are the usual places to
start.

## Colors, fonts and shape

All app colors, fonts, radii and spacing are CSS variables in
[`src/kit/tokens.css`](../src/kit/tokens.css). The editor's Tailwind theme maps
onto the same variables in [`src/editor/globals.css`](../src/editor/globals.css),
so one change restyles both. The interface fonts are installed from Fontsource
at the top of `tokens.css`; swap the imports and `--font-*` variables to use
others.

## Name and logo

- The logo is drawn in [`src/kit/Logo.tsx`](../src/kit/Logo.tsx) and
  [`public/favicon.svg`](../public/favicon.svg).
- App icons live in [`public/icons/`](../public/icons); the web app manifest is
  [`public/manifest.json`](../public/manifest.json).
- The page title and description are in [`index.html`](../index.html).

## A built-in brand kit

If you host Easel for one organization, give everyone its brand out of the box:

1. Put logo files in `public/brand/`.
2. List them in `BUILTIN_LOGOS` in [`src/data/brands.ts`](../src/data/brands.ts).
3. Set colors, palettes and fonts in `DEFAULT_BRAND` in
   [`src/editor/lib/types.ts`](../src/editor/lib/types.ts).

The built-in kit cannot be edited or deleted from the app; people can still
create their own kits next to it.

## Templates

Starter templates are code, in
[`src/editor/lib/templates/starters.ts`](../src/editor/lib/templates/starters.ts).
They are built from small helpers (`heading`, `text`, `photo`, `brand`, ...) and
appear first in the template library and on the quick-post screen. Photo slots
are frames: drop a photo on one and it is cropped to fit. Text elements are
named (`Heading`, `Text`, `Brand`), which is how the quick-post screen turns
them into form fields.

The larger library from the original editor lives next to it in the
`collection-*.ts` files; [`index.ts`](../src/editor/lib/templates/index.ts)
decides what is included.

You can also design a template in the editor and choose **Save as template**.
Those are stored with the rest of your data.

## Document sizes

The sizes offered under **New design** and on the quick-post screen are defined
in [`src/editor/lib/sizes.ts`](../src/editor/lib/sizes.ts).

## Fonts inside designs

The font picker lists the families in
[`src/editor/lib/fonts/catalog.ts`](../src/editor/lib/fonts/catalog.ts). They
load on demand from Fontsource. People can also upload their own fonts under
**Brand kits**.

## Storage and accounts

See [storage.md](storage.md) for keeping designs on a server instead of in the
browser, and for where to add authentication.
