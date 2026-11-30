// Make web-sized copies of every image in content/works.json.
// Needs the original art folders. Output goes to public/img (committed),
// plus content/images.json with each image's size and colour.
// Run: npm run images   (skips files already done; add --force to redo)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public/img');
const META = path.join(ROOT, 'content/images.json');
export const WIDTHS = [480, 960, 1600, 2400];
const force = process.argv.includes('--force');
const colorsOnly = process.argv.includes('--colors');

const { works, photos } = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/works.json'), 'utf8'));
const meta = fs.existsSync(META) && !force ? JSON.parse(fs.readFileSync(META, 'utf8')) : {};

export const imageSlug = (rel) =>
  rel.replace(/\.[^.]+$/, '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/&/g, 'and').replace(/['’]/g, '').replace(/[^a-z0-9/]+/g, '-').replace(/-?\/-?/g, '/').replace(/^-|-$/g, '');

// Hidden works and photos are not published, so no web copies are made for them.
const all = [
  ...works.filter((w) => !w.hidden).flatMap((w) => [w.image, ...(w.details || []).map((d) => d.image)]),
  ...(photos || []).filter((p) => !p.hidden).map((p) => p.image),
];

if (colorsOnly) {
  for (const [rel, m] of Object.entries(meta)) {
    const { data } = await sharp(path.join(OUT, `${m.slug}-${m.sizes[0]}.webp`)).resize(1, 1).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    m.color = `rgb(${data[0]},${data[1]},${data[2]})`;
  }
  fs.writeFileSync(META, JSON.stringify(meta, null, 2) + '\n');
  console.log('Colours updated.');
  process.exit(0);
}

let done = 0;
for (const rel of all) {
  const src = path.join(ROOT, rel);
  const s = imageSlug(rel);
  if (meta[rel] && !force) continue;
  if (!fs.existsSync(src)) { console.warn('missing', rel); continue; }
  fs.mkdirSync(path.join(OUT, path.dirname(s)), { recursive: true });
  const base = sharp(src, { failOn: 'none' }).rotate();
  const m = await sharp(src).metadata();
  const [width, height] = (m.orientation || 1) >= 5 ? [m.height, m.width] : [m.width, m.height];
  const sizes = WIDTHS.filter((w) => w < width).concat(width < WIDTHS.at(-1) ? [width] : []).filter((v, i, a) => a.indexOf(v) === i);
  for (const w of sizes) {
    await base.clone().resize({ width: w }).webp({ quality: 82 }).toFile(path.join(OUT, `${s}-${w}.webp`));
  }
  // one jpeg for sharing previews (og:image) and old browsers
  await base.clone().resize({ width: 1200, withoutEnlargement: true }).jpeg({ quality: 82, mozjpeg: true })
    .toFile(path.join(OUT, `${s}.jpg`));
  // average colour, used as the placeholder while the image loads
  const { data } = await base.clone().resize(1, 1).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  meta[rel] = { slug: s, width, height, sizes, color: `rgb(${data[0]},${data[1]},${data[2]})` };
  done++;
  process.stdout.write(`\r${done} images…`);
}
fs.writeFileSync(META, JSON.stringify(meta, null, 2) + '\n');
console.log(`\nDone. ${done} new, ${Object.keys(meta).length} total.`);
