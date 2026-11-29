// Scan the source art folders and build/merge content/works.json.
// Existing entries (matched by source file) are kept as-is, so hand edits survive.
// New files are parsed from their file names. Run: npm run scan
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MANIFEST = path.join(ROOT, 'content/works.json');

export const CATEGORIES = [
  { id: 'paintings', title: 'Paintings', folder: 'Paintings 2026' },
  { id: 'life-drawings', title: 'Life Drawings', folder: 'Life Drawings' },
  { id: 'portraits', title: 'Portraits', folder: 'Portraits' },
];

const IMG = /\.(jpe?g|png)$/i;

const MEDIUM = [
  [/^mmoc$/i, 'Mixed media on canvas'],
  [/^mmob$/i, 'Mixed media on board'],
  [/^aoc$/i, 'Acrylic on canvas'],
  [/^aob$/i, 'Acrylic on board'],
  [/^oob$/i, 'Oil on board'],
  [/^oc$/i, 'Oil on canvas'],
  [/^mixe[dc] (on )?canvas$/i, 'Mixed media on canvas'],
  [/^oils? (on )?canvas$/i, 'Oil on canvas'],
  [/^acrylic (on )?canvas$/i, 'Acrylic on canvas'],
  [/^conte'? on paper$/i, 'Conté on paper'],
  [/^pencil$/i, 'Pencil on paper'],
  [/^pastels?$/i, 'Pastel on paper'],
];

// Obvious spelling slips in file names. Applied, and listed for the client to confirm.
const FIXES = [
  [/\bRECLING\b/i, 'Reclining'],
  [/\bOREDER\b/i, 'Order'],
  [/\bSURPRESSED\b/i, 'Suppressed'],
  [/\bSUBMERCIBLES\b/i, 'Submersibles'],
  [/\bportarit\b/i, 'portrait'],
  [/\bfemal\b/i, 'female'],
  [/^INude\b/, 'Nude'],
  [/ - cont$/i, ' - conte'],
];

const SMALL = new Set('a an and as at but by for from in into nor of on or the to via with'.split(' '));
function titleCase(s) {
  return s
    .toLowerCase()
    .split(/(\s+|-|\()/)
    .map((w, i, arr) => {
      if (!w.trim() || w === '-' || w === '(') return w;
      const first = arr.slice(0, i).join('').trim() === '' || /[(\-:]\s*$/.test(arr.slice(0, i).join(''));
      if (!first && SMALL.has(w)) return w;
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join('');
}
const sentence = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const slug = (s) =>
  s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/&/g, ' and ').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function normMedium(m) {
  m = m.trim().replace(/\s+/g, ' ');
  if (!m) return '';
  for (const [re, out] of MEDIUM) if (re.test(m)) return out;
  // Life-drawing style: "black & ochre conte", "red, blue pastels"
  return sentence(m.replace(/\bconte\b/gi, 'conté').replace(/\band\b/g, '&'));
}

function applyFixes(s, notes) {
  let out = s;
  for (const [re, rep] of FIXES) {
    if (re.test(out)) {
      const before = out;
      out = out.replace(re, rep);
      notes.push(`Spelling fixed from file name: "${before}" → "${out}"`);
    }
  }
  return out;
}

function stem(file) {
  return path.basename(file).replace(IMG, '').replace(/jpe?g$/i, '').replace(/\s+/g, ' ').trim();
}

// Pull a "detail" marker out of a name. Returns { name, detail: bool }
function stripDetail(name) {
  const re = /\(?\s*detail\s*\d*\s*\)?/i;
  if (!re.test(name)) return { name, detail: false };
  return { name: name.replace(re, ' ').replace(/\s+/g, ' ').replace(/\s\d$/, '').trim(), detail: true };
}

function parsePainting(raw, notes) {
  let { name, detail } = stripDetail(raw);
  name = applyFixes(name, notes);
  let title = name, year = '', medium = '', size = '';
  const m = name.match(/^(.*?)\s*((?:19|20)\d{2})(?!\d)\s*(.*)$/);
  if (m) {
    [, title, year, medium] = m;
    const sz = medium.match(/(\d+)\s*x\s*(\d+)\s*(cm)?/i);
    if (sz) {
      size = { h: +sz[1], w: +sz[2] };
      medium = medium.replace(sz[0], ' ');
    }
  }
  return { title: titleCase(title.trim()), year, medium: normMedium(medium), size, detail };
}

function parseLifeDrawing(raw, notes) {
  const name = applyFixes(raw, notes);
  let [title, medium = ''] = name.split(/\s+-\s+/);
  if (!medium) {
    // "Nude on couch, back view, black & ochre conte" / "Black conte nude"
    const mm = title.match(/^(.*?),?\s+((?:black|red|blue|ochre|brown|purple|&|and|,|\s)+(?:conte|pastels?|pencil))$/i);
    if (mm) [, title, medium] = mm;
    else if (/^black conte nude$/i.test(title)) [title, medium] = ['Nude', 'black conte'];
    if (medium) notes.push(`Medium guessed from file name "${raw}"`);
  }
  return { title: sentence(title.trim()), year: '', medium: normMedium(medium), size: '', detail: false };
}

function parsePortrait(raw, notes) {
  const name = applyFixes(raw, notes);
  let title = name, sitter = '', year = '';
  const y = title.match(/\s((?:19|20)\d{2})$/);
  if (y) { year = y[1]; title = title.slice(0, y.index).trim(); }
  let mm = title.match(/^(.*?)\s+-\s+(.*)$/) || title.match(/^(.*?)\s*\((.*)\)$/);
  if (mm) [, title, sitter] = mm;
  if (title === title.toUpperCase()) title = titleCase(title);
  if (sitter === sitter.toUpperCase()) sitter = titleCase(sitter);
  return { title: title.trim(), sitter: sitter.trim(), year, medium: '', size: '', detail: false };
}

const key = (t) => slug(t).replace(/^the-/, '').replace(/-\d+$/, '');

export function scan() {
  const old = fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) : { works: [], photos: [] };
  const known = new Map();
  for (const w of old.works) {
    known.set(w.image, w);
    for (const d of w.details || []) known.set(d.image, w);
  }
  for (const p of old.photos || []) known.set(p.image, p);

  const works = [...old.works];
  const photos = [...(old.photos || [])];
  const pendingDetails = [];
  const ids = new Set(works.map((w) => w.id));
  const uid = (base) => { let id = base, n = 2; while (ids.has(id)) id = `${base}-${n++}`; ids.add(id); return id; };

  for (const cat of CATEGORIES) {
    const dir = path.join(ROOT, cat.folder);
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir).filter((f) => IMG.test(f)).sort()) {
      const rel = `${cat.folder}/${f}`;
      if (known.has(rel)) continue;
      const raw = stem(f);
      const notes = [];
      if (/^soren\b/i.test(raw)) {
        photos.push({ image: rel, caption: raw.replace(/'([^']+)'/, '‘$1’').replace(/GOLDIGGER/, 'Goldigger') });
        continue;
      }
      const p = cat.id === 'paintings' ? parsePainting(raw, notes)
        : cat.id === 'life-drawings' ? parseLifeDrawing(raw, notes) : parsePortrait(raw, notes);
      if (p.detail) { pendingDetails.push({ ...p, image: rel, cat: cat.id }); continue; }
      if (!p.year && cat.id === 'paintings') notes.push('No year, medium or size in file name');
      else if (cat.id === 'paintings' && !p.size) notes.push('No size in file name');
      works.push({
        id: uid(slug(p.title) || 'untitled'),
        category: cat.id,
        title: p.title,
        ...(p.sitter ? { sitter: p.sitter } : {}),
        year: p.year,
        medium: p.medium,
        size: p.size,
        image: rel,
        details: [],
        hidden: false,
        notes,
      });
    }
  }

  // Attach details to their parent work by title.
  for (const d of pendingDetails) {
    const k = key(d.title);
    const parent = works.find((w) => w.category === d.cat && key(w.title) === k)
      || works.find((w) => w.category === d.cat && (key(w.title).includes(k) || k.includes(key(w.title))));
    if (parent) parent.details.push({ image: d.image });
    else works.push({ id: uid(slug(d.title)), category: d.cat, title: d.title, year: d.year, medium: d.medium, size: d.size,
      image: d.image, details: [], hidden: false, notes: ['Detail image with no matching main work'] });
  }

  fs.mkdirSync(path.dirname(MANIFEST), { recursive: true });
  fs.writeFileSync(MANIFEST, JSON.stringify({ works, photos }, null, 2) + '\n');
  return { works, photos };
}

if (fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { works, photos } = scan();
  const by = Object.groupBy(works, (w) => w.category);
  for (const c of CATEGORIES) console.log(`${c.title}: ${(by[c.id] || []).length} works`);
  console.log(`Photos of the artist: ${photos.length}`);
}
