# Contributing to Easel

Thanks for helping out. Bug reports, ideas, templates, translations and code are
all welcome.

## Getting started

You need Node.js 20 or newer (22 is what CI uses).

```bash
git clone <your fork>
cd easel
npm install
npm run dev
```

Open http://localhost:5173. Everything you make is stored in that browser's
IndexedDB; use a private window for a clean slate.

## Before you open a pull request

```bash
npm run typecheck
npm run build
```

Both must pass; CI runs the same commands.

Please also:

- keep pull requests focused on one change, and describe what you changed and
  why;
- try your change in the browser, including on a narrow (phone-sized) window
  if it touches the interface;
- match the surrounding code style (TypeScript, functional React components,
  two-space indentation);
- not add analytics, trackers or calls to new third-party services. If a
  feature needs an external service, make it optional and mention it in the
  pull request.

## Where things live

[docs/architecture.md](docs/architecture.md) gives a tour of the code. The most
common starting points:

- the overview pages are in `src/routes/`;
- the editor is in `src/editor/`;
- data access goes through `src/data/` and the storage adapter in `src/storage/`;
- shared UI components and design tokens are in `src/kit/`.

## Reporting bugs

Open an issue with the steps to reproduce, what you expected, what happened,
and your browser and operating system. A screenshot or the design exported as
PDF often helps.

## Security issues

Please do not open a public issue for a security problem. See
[SECURITY.md](SECURITY.md).

## License

By contributing, you agree that your contributions are licensed under the
[MIT License](LICENSE).
