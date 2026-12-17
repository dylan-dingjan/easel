# Third-party notices

Easel is released under the [MIT License](LICENSE). It includes or builds on the
following work by others.

## Canvix

The editor in [`src/editor/`](src/editor) started as a copy of
[Canvix](https://github.com/mir-ashiq/canvix) (version 0.36.0), by Ashiq Hussain
Mir, released under the MIT License. It has since been changed substantially:
the server, accounts, collaboration, plugins and server-side AI features were
removed, storage goes through Easel's pluggable adapter, and the interface was
restyled. The original license text is kept in
[`src/editor/LICENSE`](src/editor/LICENSE) and must stay with the code.

## Sound effects

The sound effects in [`public/sfx/`](public/sfx) were synthesized for the Canvix
project (oscillators and shaped noise, no recorded samples) and released under
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

## Fonts

- The app interface uses [Inter](https://rsms.me/inter/) and
  [Bricolage Grotesque](https://github.com/ateliertriay/bricolage), both under
  the [SIL Open Font License 1.1](https://openfontlicense.org), installed through
  [Fontsource](https://fontsource.org).
- Fonts used inside designs are loaded on demand from Fontsource's CDN
  (jsDelivr). Each family carries its own open license, mostly the SIL OFL.

## Stock media

Photos and sounds found through the built-in search come from
[Openverse](https://openverse.org). Easel only asks for works marked CC0 or
public domain, and stores the creator, source and license with every element
that uses them.

## Optional: background removal

Background removal uses [`@imgly/background-removal`](https://github.com/imgly/background-removal-js),
which is licensed under the **AGPL-3.0**. It is declared as an *optional*
dependency: `npm install` adds it by default, and `npm install --omit=optional`
leaves it out. Without it, Easel works normally and the background-removal tool
explains that the package is missing. If you distribute or host a build that
includes it, the AGPL's terms apply to that build; check whether that fits your
situation, or build without it.

## Libraries

Easel depends on open-source packages listed in [`package.json`](package.json),
including React, React Router, Konva, Radix UI, Tailwind CSS, Zustand, Lucide,
pdf.js, mp4-muxer and qrcode. Their licenses ship with the packages in
`node_modules`.
