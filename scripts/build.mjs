// Build the static site into dist/. Reads content/*.json and public/.
// Does not need the original art (run `npm run images` first for that).
// BASE=/repo-name/ npm run build   for a GitHub Pages project site.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const BASE = (process.env.BASE || '/').replace(/\/?$/, '/');
// Full site address, for the form's no-JavaScript redirect. Defaults to the real domain.
const SITE_URL = (process.env.SITE_URL || '').replace(/\/$/, '');
const read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));

const { works: allWorks, photos } = read('content/works.json');
const IMGS = read('content/images.json');
const T = read('content/text.json');
// Origin only (scheme + host). Absolute links for sharing previews, canonical tags and the sitemap.
const ORIGIN = (SITE_URL || `https://${T.site.domain}`).replace(/^(https?:\/\/[^/]+).*$/, '$1');
const TRANSITIONS = fs.readFileSync(path.join(ROOT, 'src/transitions.js'), 'utf8');
// Version tag on CSS/JS links, so browsers fetch the new file after each change.
const ver = (f) => createHash('md5').update(fs.readFileSync(path.join(ROOT, 'src', f))).digest('hex').slice(0, 8);
const V = { css: ver('site.css'), js: ver('site.js') };

const CATS = [
  { id: 'paintings', title: 'Paintings', views: ['book', 'sheet', 'wall'], numerals: 'arabic' },
  { id: 'life-drawings', title: 'Life Drawings', views: ['sheet', 'book'], numerals: 'roman' },
  { id: 'portraits', title: 'Portraits', views: ['book', 'sheet'], numerals: 'arabic' },
];
const VIEW_NAMES = { book: 'book', sheet: 'contact sheet', wall: 'to scale' };

// ---------- helpers ----------
const esc = (s = '') => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const url = (p = '') => BASE + p.replace(/^\//, '');
const abs = (p = '') => ORIGIN + url(p);
const roman = (n) => [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']]
  .reduce((acc, [v, r]) => { while (n >= v) { acc += r; n -= v; } return acc; }, '').toUpperCase();
const sizeText = (s) => (s && s.h ? `${s.h} × ${s.w} cm` : '');
const lower = (s = '') => s.charAt(0).toLowerCase() + s.slice(1);

function img(rel, { sizes = '100vw', cls = '', alt = '', eager = false, thumbBg = false } = {}) {
  const m = IMGS[rel];
  if (!m) return `<!-- missing image ${esc(rel)} -->`;
  const srcset = m.sizes.map((w) => `${url(`img/${m.slug}-${w}.webp`)} ${w}w`).join(', ');
  const fallback = url(`img/${m.slug}-${m.sizes.find((w) => w >= 960) || m.sizes.at(-1)}.webp`);
  return `<img class="${cls}" src="${fallback}" srcset="${srcset}" sizes="${sizes}" width="${m.width}" height="${m.height}" alt="${esc(alt)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" style="--ar:${(m.width / m.height).toFixed(4)};background:${m.color}${thumbBg ? ` url(${url(`img/${m.slug}-${m.sizes[0]}.webp`)}) center / 100% 100% no-repeat` : ''}">`;
}
const ar = (rel) => (IMGS[rel] ? IMGS[rel].width / IMGS[rel].height : 1);

// ---------- data ----------
// Life drawings have no dates, so they are grouped by medium: pencil, then conté, then pastel (colour last).
const mediumGroup = (w) => {
  const m = `${w.medium} ${w.title}`.toLowerCase();
  if (/pastel/.test(m)) return 2;
  if (/cont[eé]/.test(m)) return 1;
  return 0; // pencil
};
const sorters = {
  paintings: (a, b) => (a.order ?? 0) - (b.order ?? 0) || (+b.year || 0) - (+a.year || 0) || a.title.localeCompare(b.title),
  'life-drawings': (a, b) => (a.order ?? 0) - (b.order ?? 0) || mediumGroup(a) - mediumGroup(b) || a.title.localeCompare(b.title),
  portraits: (a, b) => (a.order ?? 0) - (b.order ?? 0) || (+b.year || 0) - (+a.year || 0),
};
const byCat = Object.fromEntries(CATS.map((c) => {
  const list = allWorks.filter((w) => w.category === c.id && !w.hidden).sort(sorters[c.id]);
  list.forEach((w, i) => { w.n = i + 1; w.plate = c.numerals === 'roman' ? roman(i + 1) : String(i + 1); w.cat = c; });
  return [c.id, list];
}));
const workUrl = (w) => url(`${w.category}/${w.id}/`);
const titleHtml = (w) => `‘${esc(w.title)}’`;
const altText = (w) => [w.title, w.sitter && `portrait of ${w.sitter}`, w.year, w.medium && lower(w.medium), sizeText(w.size)].filter(Boolean).join(', ');
// Soren's own medium codes, shown in captions with a key (see mediaKey).
const CODES = [
  ['MMOC', 'Mixed media on canvas'], ['MMOB', 'Mixed media on board'],
  ['AOC', 'Acrylic on canvas'], ['AOB', 'Acrylic on board'],
  ['OC', 'Oil on canvas'], ['OOB', 'Oil on board'],
];
const CODE_OF = Object.fromEntries(CODES.map(([c, m]) => [m, c]));
const mediumHtml = (m) => (CODE_OF[m] ? `<abbr title="${esc(lower(m))}">${CODE_OF[m]}</abbr>` : esc(lower(m)));
const metaLine = (w) => [w.sitter && esc(w.sitter), w.caption && esc(w.caption), w.medium && mediumHtml(w.medium), esc(sizeText(w.size))].filter(Boolean).join(' · ');
const usesCodes = (list) => list.some((w) => CODE_OF[w.medium]);
// The key is a plain word, like the view switch; the docked rail keeps the small "i" icon.
const keyButton = `<button class="key-toggle" type="button" popovertarget="media-key" aria-label="Key to medium codes">key</button>`;
const mediaKey = () => `
<aside id="media-key" class="key-panel" popover aria-label="Key to medium codes">
  <h2>key</h2>
  <dl>${CODES.map(([c, m]) => `<div><dt>${c}</dt><dd>${lower(m)}</dd></div>`).join('')}</dl>
  <p class="m">Sizes are height × width.</p>
  <button type="button" class="key-close" popovertarget="media-key" popovertargetaction="hide">close</button>
</aside>`;

// ---------- layout ----------
const NAV = [
  ['paintings/', 'paintings'], ['life-drawings/', 'life drawings'], ['portraits/', 'portraits'],
  ['#statement', 'statement'], ['cv/', 'cv'], ['contact/', 'contact'],
];
function page({ title, desc = T.site.description, body, active = '', exact = false, cls = '', og = '', home = false, key = false, path: canon = null, noindex = false, type = 'website' }) {
  const full = title ? `${title} – ${T.site.name}` : `the art of ${T.site.name}`;
  const ogImage = og || url(`img/${IMGS[allWorks.find((w) => w.id === T.home.cover).image].slug}.jpg`);
  return `<!doctype html>
<html lang="en-AU">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(full)}</title>
<meta name="description" content="${esc(desc)}">
${noindex ? '<meta name="robots" content="noindex">' : ''}
${canon !== null ? `<link rel="canonical" href="${abs(canon)}">` : ''}
<meta property="og:site_name" content="${esc(T.site.name)}">
<meta property="og:type" content="${type}">
<meta property="og:title" content="${esc(full)}">
<meta property="og:description" content="${esc(desc)}">
${canon !== null ? `<meta property="og:url" content="${abs(canon)}">` : ''}
<meta property="og:image" content="${ORIGIN}${ogImage}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#161514">
<link rel="stylesheet" href="${url('site.css')}?v=${V.css}">
<link rel="icon" href="${url('favicon.svg')}" type="image/svg+xml">
<link rel="apple-touch-icon" href="${url('apple-touch-icon.png')}">
<script defer src="${url('site.js')}?v=${V.js}"></script>
<link rel="expect" href="#end" blocking="render">
<script>${TRANSITIONS}</script>
</head>
<body class="${cls}">
<a class="skip" href="#main">Skip to content</a>
<header class="masthead">
  <a class="wordmark" href="${url()}"${home ? ' tabindex="-1"' : ''}>${esc(T.site.name.toLowerCase())}</a>
  <nav aria-label="Main"><ul>${NAV.map(([href, label]) => `<li><a href="${url(href)}"${active === href ? ` aria-current="${exact ? 'page' : 'true'}"` : ''}>${label}</a></li>`).join('')}</ul></nav>
</header>
<main id="main">
${body}
</main>
${key ? mediaKey() : ''}
<button class="to-top" type="button" aria-label="Back to top"><svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true"><path d="M9 15V3.5M4 8.5l5-5 5 5" /></svg></button>
<footer class="colophon" id="end">
  <p>© ${new Date().getFullYear()} ${esc(T.site.name)} · ${esc(T.site.studio)}</p>
</footer>
</body>
</html>
`;
}

// ---------- gallery views ----------
function viewSwitch(cat, current) {
  if (cat.views.length < 2) return '';
  return `<nav class="views" aria-label="Gallery view">${cat.views.map((v, i) => {
    const href = url(`${cat.id}/${i === 0 ? '' : v + '/'}`);
    return v === current ? `<span aria-current="page">${VIEW_NAMES[v]}</span>` : `<a href="${href}">${VIEW_NAMES[v]}</a>`;
  }).join('<span class="sep" aria-hidden="true"> · </span>')}</nav>`;
}
// Docked controls: when the view switch scrolls away, the same choices sit as icons on the right edge.
const VIEW_ICONS = {
  book: '<rect x="3.5" y="3.5" width="11" height="11" />',
  sheet: '<rect x="2.5" y="2.5" width="5.5" height="5.5" /><rect x="10" y="2.5" width="5.5" height="5.5" /><rect x="2.5" y="10" width="5.5" height="5.5" /><rect x="10" y="10" width="5.5" height="5.5" />',
  wall: '<rect x="1.5" y="7.5" width="4" height="4" /><rect x="7" y="4.5" width="4.5" height="9" /><rect x="13" y="6.5" width="3.5" height="5" /><path d="M1 16h16" />',
  key: '<circle cx="9" cy="9" r="6.5" /><path d="M9 8.2v4.3" /><circle cx="9" cy="5.8" r="1" fill="currentColor" stroke="none" />',
};
const railIcon = (k) => `<svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true">${VIEW_ICONS[k]}</svg>`;
function viewRail(cat, current, withKey) {
  const views = cat.views.length > 1 ? cat.views.map((v, i) => {
    const href = url(`${cat.id}/${i === 0 ? '' : v + '/'}`);
    const inner = `${railIcon(v)}<span class="rail-label">${VIEW_NAMES[v]}</span>`;
    return v === current ? `<span class="rail-item" aria-current="page">${inner}</span>` : `<a class="rail-item" href="${href}">${inner}</a>`;
  }).join('') : '';
  const key = withKey ? `<button class="rail-item" type="button" popovertarget="media-key" aria-label="Key to medium codes">${railIcon('key')}<span class="rail-label">key</span></button>` : '';
  if (!views && !key) return '';
  return `<nav class="view-rail" aria-label="Gallery view, docked">${views}${key}</nav>`;
}

function galleryHead(cat, view, extra = '') {
  const withKey = usesCodes(byCat[cat.id]) && view !== 'sheet';
  const key = withKey ? keyButton : '';
  return `<header class="gallery-head" data-gallery="${cat.id}">
  <h1>${cat.title.toLowerCase()}</h1>
  <p class="count">${byCat[cat.id].length} plates${extra}</p>
  <div class="tools">${viewSwitch(cat, view)}${key ? `<span class="sep" aria-hidden="true">·</span>${key}` : ''}</div>
</header>
${viewRail(cat, view, withKey)}`;
}

function bookView(cat) {
  const list = byCat[cat.id];
  return galleryHead(cat, 'book') + `<div class="book">${list.map((w, i) => `
<section class="leaf" id="${w.id}">
  <figure class="plate">
    <a href="${workUrl(w)}">${img(w.image, { alt: altText(w), sizes: `min(86vw, calc(78vh * ${ar(w.image).toFixed(3)}))`, eager: i === 0 })}</a>
    <figcaption>
      <span class="plate-no">Plate ${w.plate}</span>
      <span class="cap"><span class="t"><i>${titleHtml(w)}</i>${w.year ? `&ensp;${w.year}` : ''}</span><span class="m">${metaLine(w)}</span></span>
    </figcaption>
  </figure>
</section>`).join('')}
</div>`;
}

function sheetView(cat) {
  const list = byCat[cat.id];
  return galleryHead(cat, 'sheet') + `<ol class="sheet">${list.map((w) => `
<li id="${w.id}" style="--ar:${ar(w.image).toFixed(4)}"><a href="${workUrl(w)}">${img(w.image, { alt: altText(w), sizes: `(max-width: 700px) calc(${ar(w.image).toFixed(3)} * 192px), calc(${ar(w.image).toFixed(3)} * 260px)`, eager: false })}<span class="no" aria-hidden="true">${w.plate}</span><span class="tt" aria-hidden="true"><i>${titleHtml(w)}</i>${w.year ? `&ensp;${w.year}` : ''}</span></a></li>`).join('')}
</ol>`;
}

function wallView(cat) {
  const list = byCat[cat.id].filter((w) => w.size && w.size.h);
  const missing = byCat[cat.id].length - list.length;
  return galleryHead(cat, 'wall', ` · shown to scale`) + `
<div class="wall-wrap">
<p class="wall-count" aria-hidden="true"><span class="n">1</span> / ${list.length}</p>
<div class="wall" tabindex="0" role="region" aria-label="Paintings hung to scale">
  <div class="scalebar" aria-hidden="true"><span>1 m</span></div>
  ${list.map((w) => `<figure class="hung" id="${w.id}" style="--h:${w.size.h};--w:${w.size.w}">
    <a href="${workUrl(w)}">${img(w.image, { alt: altText(w), sizes: `(max-width: 700px), (max-aspect-ratio: 3/4) calc(${w.size.w} * 0.438vw), calc(${w.size.w} * (100vh - 330px) / 180)` })}</a>
    <figcaption><i>${titleHtml(w)}</i>&ensp;${w.year}<br><span class="m">${sizeText(w.size)}</span></figcaption>
  </figure>`).join('')}
</div>
</div>
${missing ? `<p class="note">${missing} work${missing > 1 ? 's have' : ' has'} no recorded size and ${missing > 1 ? 'are' : 'is'} not shown here.</p>` : ''}`;
}

// ---------- single work ----------
function scaleGlyph(w) {
  if (!w.size || !w.size.h) return '';
  const k = 0.32; // px per cm
  const fig = 175 * k, ch = w.size.h * k, cw = w.size.w * k;
  const H = Math.max(fig, ch) + 2, W = cw + 26;
  // canvas hung with its centre at 145 cm (gallery eye level), figure on the floor
  const cy = H - 145 * k - ch / 2;
  const fx = +(cw + 14).toFixed(1), top = H - fig;
  const head = 11 * k;
  return `<svg class="scale" viewBox="0 0 ${W.toFixed(1)} ${H.toFixed(1)}" width="${W.toFixed(0)}" height="${H.toFixed(0)}" aria-hidden="true">
  <rect x="0.5" y="${Math.max(0.5, cy).toFixed(1)}" width="${(cw - 1).toFixed(1)}" height="${(ch - 1).toFixed(1)}" />
  <circle cx="${(fx + 4).toFixed(1)}" cy="${(top + head).toFixed(1)}" r="${head.toFixed(1)}" />
  <path d="M${(fx + 4).toFixed(1)} ${(top + head * 2).toFixed(1)} V${(H - fig * 0.48).toFixed(1)} M${fx} ${(top + fig * 0.22).toFixed(1)} L${(fx + 4).toFixed(1)} ${(top + fig * 0.18).toFixed(1)} L${(fx + 8).toFixed(1)} ${(top + fig * 0.22).toFixed(1)} M${(fx + 4).toFixed(1)} ${(H - fig * 0.48).toFixed(1)} L${(fx + 1.5).toFixed(1)} ${(H - 0.5).toFixed(1)} M${(fx + 4).toFixed(1)} ${(H - fig * 0.48).toFixed(1)} L${(fx + 6.5).toFixed(1)} ${(H - 0.5).toFixed(1)}" />
</svg>`;
}

function workPage(w) {
  const list = byCat[w.category];
  const prev = list[w.n - 2], next = list[w.n];
  const all = [w.image, ...w.details.map((d) => d.image)];
  const thumbs = all.length > 1 ? `<ul class="details" aria-label="Views">${all.map((rel, i) => `
    <li><button type="button" data-src="${esc(rel)}" aria-pressed="${i === 0}" aria-label="${i === 0 ? 'Full work' : `Detail ${roman(i).toLowerCase()}`}">${img(rel, { alt: '', sizes: `calc(${ar(rel).toFixed(3)} * 80px)` })}<span>${i === 0 ? 'full work' : `detail ${roman(i).toLowerCase()}`}</span></button></li>`).join('')}</ul>` : '';
  const data = Object.fromEntries(all.map((rel) => {
    const m = IMGS[rel];
    const i = all.indexOf(rel);
    const alt = i === 0 ? altText(w) : `Detail ${roman(i).toLowerCase()} of ‘${w.title}’`;
    return [rel, { srcset: m.sizes.map((x) => `${url(`img/${m.slug}-${x}.webp`)} ${x}w`).join(', '), ar: (m.width / m.height).toFixed(4), w: m.width, h: m.height, color: m.color, alt }];
  }));
  // Pages the plate may travel to and from (see transitions.js): this category's gallery views, and home for the cover.
  const partners = [...w.cat.views.map((v, i) => url(`${w.category}/${i === 0 ? '' : v + '/'}`)), ...(w.id === T.home.cover ? [url()] : [])];
  const sized = Boolean(w.size && w.size.h);
  const body = `
<article class="work${all.length > 1 ? ' has-details' : ''}" data-cat="${w.category}" data-id="${w.id}" data-sized="${sized}" data-partners="${partners.join(' ')}" data-prev="${prev ? workUrl(prev) : ''}" data-next="${next ? workUrl(next) : ''}" data-up="${url(`${w.category}/`)}#${w.id}">
  <div class="work-top">
    <a class="close up-link" href="${url(`${w.category}/`)}#${w.id}" aria-label="Close, back to ${w.cat.title.toLowerCase()}"><span>close</span><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M2.5 2.5l11 11M13.5 2.5l-11 11" /></svg></a>
  </div>
  <div class="piece">
  <figure class="plate solo">
    ${img(w.image, { alt: altText(w), sizes: `min(92vw, calc((100vh - ${all.length > 1 ? 380 : 300}px) * ${ar(w.image).toFixed(3)}))`, eager: true, cls: 'main', thumbBg: true })}
    <button class="expand" type="button" aria-label="View full screen"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M2.5 6.5v-4h4M9.5 2.5h4v4M13.5 9.5v4h-4M6.5 13.5h-4v-4" /></svg></button>
    ${prev ? `<a class="hot hot-prev" href="${workUrl(prev)}" tabindex="-1" aria-hidden="true"><span><svg viewBox="0 0 16 16" width="18" height="18"><path d="M10.5 2.5L5 8l5.5 5.5" /></svg></span></a>` : ''}
    ${next ? `<a class="hot hot-next" href="${workUrl(next)}" tabindex="-1" aria-hidden="true"><span><svg viewBox="0 0 16 16" width="18" height="18"><path d="M5.5 2.5L11 8l-5.5 5.5" /></svg></span></a>` : ''}
  </figure>
  <div class="label">
    ${scaleGlyph(w)}
    <div>
      <h1><i>${titleHtml(w)}</i>${w.year ? `<span class="yr">&ensp;${w.year}</span>` : ''}</h1>
      ${metaLine(w) ? `<p class="m">${metaLine(w)}${CODE_OF[w.medium] ? ` · ${keyButton}` : ''}</p>` : ''}
      <p class="plate-no">Plate ${w.plate} of ${list.length} · <a class="up-link back" href="${url(`${w.category}/`)}#${w.id}">${w.cat.title.toLowerCase()}</a></p>
      <p class="enquire"><a href="${url('contact/')}?work=${encodeURIComponent(`‘${w.title}’${w.year ? ` ${w.year}` : ''}`)}">enquire about this work</a></p>
    </div>
  </div>
  ${thumbs}
  </div>
  <nav class="pager" aria-label="Plates">
    ${prev ? `<a rel="prev" href="${workUrl(prev)}"><span aria-hidden="true">←</span> <i>${titleHtml(prev)}</i></a>` : '<span></span>'}
    ${next ? `<a rel="next" href="${workUrl(next)}"><i>${titleHtml(next)}</i> <span aria-hidden="true">→</span></a>` : '<span></span>'}
  </nav>
  <script type="application/json" class="views-data">${JSON.stringify(data)}</script>
</article>
${viewer(w, prev, next)}`;
  const ogImg = IMGS[w.image] ? url(`img/${IMGS[w.image].slug}.jpg`) : '';
  // Same title twice in a category (e.g. four "Seated nude" drawings): add the plate number so each page is unique.
  const twin = list.filter((x) => x.title === w.title).length > 1;
  const pageTitle = `${w.title}${w.year ? `, ${w.year}` : ''}${twin ? ` (plate ${w.plate})` : ''} – ${w.cat.title}`;
  const desc = `${w.cat.title === 'Portraits' ? 'Portrait' : w.cat.title === 'Life Drawings' ? 'Life drawing' : 'Painting'} by ${T.site.name}: ${altText(w)}.`;
  return page({ title: pageTitle, desc, body, active: `${w.category}/`, cls: 'is-work', og: ogImg, key: Boolean(CODE_OF[w.medium]), path: `${w.category}/${w.id}/`, type: 'article' });
}

// Full-screen view of a work: the picture as large as the screen allows, on black.
// Click or Esc closes it; ←/→, the side zones or a swipe step to the next work and stay full screen.
// The small script opens it straight away when you arrive that way, before the page is first drawn.
function viewer(w, prev, next) {
  const m = IMGS[w.image];
  if (!m) return '';
  const a = (m.width / m.height).toFixed(4);
  const side = (x, dir) => x ? `<button class="hot hot-${dir}" type="button" data-href="${workUrl(x)}" aria-label="${dir === 'prev' ? 'Previous' : 'Next'}: ${esc(x.title)}"><span><svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true"><path d="${dir === 'prev' ? 'M10.5 2.5L5 8l5.5 5.5' : 'M5.5 2.5L11 8l-5.5 5.5'}" /></svg></span></button>` : '';
  return `<dialog class="viewer" aria-label="${esc(w.title)}, full screen" autofocus>
  <img class="art" src="${url(`img/${m.slug}-${m.sizes.at(-1)}.webp`)}" srcset="${m.sizes.map((x) => `${url(`img/${m.slug}-${x}.webp`)} ${x}w`).join(', ')}" sizes="min(100vw, ${a} * 100vh)" width="${m.width}" height="${m.height}" alt="${esc(altText(w))}" loading="lazy" decoding="async" style="--ar:${a};background-image:url(${url(`img/${m.slug}-${m.sizes[0]}.webp`)})">
  ${side(prev, 'prev')}${side(next, 'next')}
  <button class="close v-close" type="button"><span>close</span><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M2.5 2.5l11 11M13.5 2.5l-11 11" /></svg></button>
  <p class="v-cap"><i>${titleHtml(w)}</i>${w.year ? `&ensp;${w.year}` : ''}</p>
</dialog>
<script>try{if(sessionStorage.getItem('viewer')){sessionStorage.removeItem('viewer');document.currentScript.previousElementSibling.showModal()}}catch(e){}</script>`;
}

// ---------- text pages ----------
function statementSection() {
  const s = T.statement;
  const ph = photos.filter((p) => !p.hidden).map((p) => `<figure class="plate small">${img(p.image, { alt: p.caption, sizes: '(max-width: 700px) 92vw, 36rem' })}<figcaption>${esc(p.caption)}</figcaption></figure>`).join('');
  return `<article class="prose statement" id="statement">
  <h2>${s.title.toLowerCase()} <span class="yr">${s.year}</span></h2>
  ${s.paragraphs.map((p) => `<p>${esc(p)}</p>`).join('\n  ')}
  <hr>
  <blockquote class="quote">${s.quote.map((p) => `<p>${esc(p)}</p>`).join('')}</blockquote>
  <p class="sign"><i>${esc(T.site.name)}</i></p>
  <div class="photos">${ph}</div>
</article>`;
}

function homePage() {
  const c = allWorks.find((w) => w.id === T.home.cover);
  const counts = CATS.map((cat) => `<li><a href="${url(cat.id + '/')}"><span>${cat.title.toLowerCase()}</span><span class="dots" aria-hidden="true"></span><span class="n">${byCat[cat.id].length}</span></a></li>`).join('')
    + ['cv', 'contact'].map((p) => `<li><a href="${url(p + '/')}"><span>${p}</span></a></li>`).join('');
  const body = `
<section class="cover" style="--car:${ar(c.image).toFixed(4)}">
  <h1>the art of ${esc(T.site.name)}</h1>
  <figure class="plate">
    <a href="${workUrl(c)}">${img(c.image, { alt: altText(c), sizes: `min(92vw, 1240px, calc((100vh - 250px) * ${ar(c.image).toFixed(3)}))`, eager: true })}</a>
    <figcaption><i>${titleHtml(c)}</i>&ensp;${c.year}</figcaption>
  </figure>
</section>
${statementSection()}
<section class="contents" aria-label="Contents">
  <h2>contents</h2>
  <ol>${counts}</ol>
</section>`;
  return page({ body, home: true, cls: 'is-home', og: url(`img/${IMGS[c.image].slug}.jpg`), path: '' });
}

function cvPage() {
  const c = T.cv;
  const rows = (r) => r.map(([y, items]) => `<div class="row"><dt>${esc(y)}</dt><dd>${[].concat(items).map((i) => `<p>${esc(i)}</p>`).join('')}</dd></div>`).join('');
  const body = `<article class="prose cv">
  <h1>${c.title.toLowerCase()}</h1>
  <h2 class="name">${esc(T.site.name)}</h2>
  <dl>${rows(c.facts)}</dl>
  ${c.sections.map((s) => `<h2>${s.heading.toLowerCase()}</h2><dl>${rows(s.rows)}</dl>`).join('\n  ')}
  <p class="sign">${esc(c.closing)}</p>
</article>`;
  return page({ title: 'CV', desc: `Curriculum vitae of ${T.site.name}: education, exhibitions, prizes and commissions since 1969.`, body, active: 'cv/', exact: true, path: 'cv/' });
}

// The form posts to a form service (Web3Forms), which emails Soren.
// His address lives only in that service, never in the site or the repo.
// The access key is meant to be public. Set it in content/text.json → contact.accessKey.
function contactPage() {
  const c = T.contact;
  const ready = Boolean(c.accessKey);
  const body = `<article class="prose contact">
  <h1>contact</h1>
  <p>${esc(c.intro)}</p>
  <form class="enquiry" method="post" action="${esc(c.endpoint)}" data-ready="${ready}">
    <input type="hidden" name="access_key" value="${esc(c.accessKey)}">
    <input type="hidden" name="from_name" value="${esc(T.site.name)} website">
    <input type="hidden" name="redirect" value="${esc(abs('contact/thanks/'))}" data-thanks="${url('contact/thanks/')}">
    <input type="checkbox" name="botcheck" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">
    <p class="field"><label for="f-name">name</label><input id="f-name" name="name" autocomplete="name" required></p>
    <p class="field"><label for="f-email">email</label><input id="f-email" name="email" type="email" autocomplete="email" required></p>
    <p class="field"><label for="f-subject">about <span class="opt">(optional)</span></label><input id="f-subject" name="subject" placeholder="a work, a commission, a studio visit"></p>
    <p class="field"><label for="f-message">message</label><textarea id="f-message" name="message" rows="7" required></textarea></p>
    <p class="send"><button type="submit">send</button><span class="status" role="status" aria-live="polite"></span></p>
  </form>
  ${c.phone ? `<p class="phone"><span class="m">or call</span> <a href="tel:${esc(c.phoneHref)}">${esc(c.phone)}</a></p>` : ''}
  <p class="m">${esc(T.site.studio)}</p>
</article>`;
  return page({ title: 'Contact', desc: `Contact ${T.site.name} about works, commissions and studio visits. Studio in ${T.site.studio}.`, body, active: 'contact/', exact: true, path: 'contact/' });
}

function thanksPage() {
  const body = `<article class="prose contact">
  <h1>thank you</h1>
  <p>Your message has been sent. Soren will reply by email.</p>
  <p><a href="${url('paintings/')}">Return to the paintings</a></p>
</article>`;
  return page({ title: 'Thank you', body, active: 'contact/', noindex: true });
}

// ---------- write ----------
function write(rel, html) {
  const f = path.join(DIST, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, html);
}
fs.rmSync(DIST, { recursive: true, force: true });
// Everything in public/ except images; then only the images of visible works and photos.
fs.cpSync(path.join(ROOT, 'public'), DIST, { recursive: true, filter: (src) => !src.startsWith(path.join(ROOT, 'public/img')) });
const shown = [
  ...Object.values(byCat).flat().flatMap((w) => [w.image, ...w.details.map((d) => d.image)]),
  ...photos.filter((p) => !p.hidden).map((p) => p.image),
];
for (const rel of shown) {
  const m = IMGS[rel];
  if (!m) continue;
  for (const f of [...m.sizes.map((w) => `${m.slug}-${w}.webp`), `${m.slug}.jpg`]) {
    const from = path.join(ROOT, 'public/img', f);
    if (!fs.existsSync(from)) continue;
    fs.mkdirSync(path.dirname(path.join(DIST, 'img', f)), { recursive: true });
    fs.copyFileSync(from, path.join(DIST, 'img', f));
  }
}
for (const f of ['site.css', 'site.js']) fs.copyFileSync(path.join(ROOT, 'src', f), path.join(DIST, f));

write('index.html', homePage());
for (const cat of CATS) {
  const render = { book: bookView, sheet: sheetView, wall: wallView };
  cat.views.forEach((v, i) => {
    write(i === 0 ? `${cat.id}/index.html` : `${cat.id}/${v}/index.html`,
      page({
        title: i === 0 ? cat.title : `${cat.title} (${VIEW_NAMES[v]})`,
        desc: `${cat.title} by ${T.site.name}: ${byCat[cat.id].length} works${cat.id === 'paintings' ? ', mostly mixed media on canvas, 1970 to today' : ''}.`,
        body: render[v](cat), active: `${cat.id}/`, exact: i === 0, cls: `is-${v}`,
        key: usesCodes(byCat[cat.id]) && v !== 'sheet', path: `${cat.id}/`,
        og: url(`img/${IMGS[byCat[cat.id][0].image].slug}.jpg`),
      }));
  });
  for (const w of byCat[cat.id]) write(`${cat.id}/${w.id}/index.html`, workPage(w));
}
write('statement/index.html', `<!doctype html><html lang="en-AU"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Artist Statement – ${esc(T.site.name)}</title><meta http-equiv="refresh" content="0; url=${url('#statement')}"><link rel="canonical" href="${abs()}"><a href="${url('#statement')}">Artist statement</a></html>`);
write('cv/index.html', cvPage());
write('contact/index.html', contactPage());
write('contact/thanks/index.html', thanksPage());
write('404.html', page({ title: 'Not found', noindex: true, body: `<article class="prose"><h1>page not found</h1><p><a href="${url()}">Return to the cover</a></p></article>` }));
fs.writeFileSync(path.join(DIST, '.nojekyll'), '');
const pages = ['', ...CATS.map((c) => `${c.id}/`), ...CATS.flatMap((c) => byCat[c.id].map((w) => `${c.id}/${w.id}/`)), 'cv/', 'contact/'];
fs.writeFileSync(path.join(DIST, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map((p) => `  <url><loc>${abs(p)}</loc></url>`).join('\n')}
</urlset>
`);
fs.writeFileSync(path.join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${abs('sitemap.xml')}\n`);

const n = CATS.reduce((a, c) => a + byCat[c.id].length, 0);
console.log(`Built ${n} works into dist/ (base ${BASE})`);
