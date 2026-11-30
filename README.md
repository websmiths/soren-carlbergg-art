# the art of Soren Carlbergg

Portfolio site for Soren Carlbergg. Plain static HTML, no framework.
Style: every work is a plate on black, set in Optima, like the printed book.

## How it works

| Step | Command | Needs |
|---|---|---|
| 1. Find new art files and add them to `content/works.json` | `npm run scan` | the original art folders |
| 2. Make web-sized images in `public/img` | `npm run images` | the original art folders, `npm install` |
| 3. Build the site into `dist/` | `npm run build` | nothing (Node only) |
| Preview at http://localhost:4321 | `npm run dev` | |

The original art folders (`Paintings 2026/`, `Life Drawings/`, `Portraits/`) are **not** in Git, because they are large.
Works marked `hidden` in `content/works.json` get no web copies, and the build only publishes images that the site shows.
Only the web-sized copies in `public/img` are. Keep the originals next to the repo to run steps 1 and 2.

## Editing content

- `content/works.json` – one entry per work: title, year, medium, size (`h` × `w` in cm), detail images, `hidden`, optional `order`.
  The scan never overwrites an entry that is already there, so hand edits are safe. `notes` lists things to check with Soren.
- `content/text.json` – statement, CV, contact, home page cover and quote.
- `src/site.css`, `src/site.js` – look and behaviour. `scripts/build.mjs` – page templates.

## Gallery views

Each gallery can be shown three ways. The first in the list is the default (set in `CATS` in `scripts/build.mjs`):

- **book** – one plate per screen, captioned like the book cover.
- **contact sheet** – justified rows, no cropping, title on hover.
- **to scale** (paintings only) – hung on one line at true relative size, from the cm sizes.

## Hosting

Pushing to `main` deploys to GitHub Pages (`.github/workflows/pages.yml`) at https://sorencarlberggarts.com.

- The custom domain and HTTPS are set in the repo's Pages settings (no CNAME file is needed with Actions deploys).
- DNS is at Wix (where the domain is registered): four A records for `@` → `185.199.108.153`, `.109.153`, `.110.153`, `.111.153`, and a CNAME `www` → `websmiths.github.io`.
- The old `websmiths.github.io/soren-carlbergg-art/` address forwards to the domain.

## Fonts

Optima on Apple devices. Elsewhere, Commissioner (OFL, self-hosted in `public/fonts`) with its flare axis turned up, which is close to Optima.
