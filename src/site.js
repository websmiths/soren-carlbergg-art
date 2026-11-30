// Small touches only. The site works without this file.
document.documentElement.classList.add('js');

// Sticky bar: tighten once the page has scrolled; on phones, step aside going down, return going up.
const bar = document.querySelector('.masthead');
if (bar) {
  let lastY = scrollY, ticking = false;
  const narrow = matchMedia('(max-width: 700px)');
  const update = () => {
    const y = scrollY;
    document.body.classList.toggle('scrolled', y > 40);
    const goingDown = y > lastY + 4, goingUp = y < lastY - 4;
    if (narrow.matches && y > 160 && goingDown) bar.classList.add('away');
    if (!narrow.matches || goingUp || y <= 160) bar.classList.remove('away');
    if (goingDown || goingUp) lastY = y;
    ticking = false;
  };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  bar.addEventListener('focusin', () => bar.classList.remove('away'));
  update();
}

// Home page: underline "statement" in the bar while the statement is on screen.
const statement = document.querySelector('#statement');
const statementLink = document.querySelector('.masthead a[href$="#statement"]');
if (statement && statementLink && 'IntersectionObserver' in window) {
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting) statementLink.setAttribute('aria-current', 'location');
    else statementLink.removeAttribute('aria-current');
  }, { rootMargin: '-40% 0px -50% 0px' }).observe(statement);
}

// Fade each plate in once, when it has loaded and is on screen.
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (!reduce && 'IntersectionObserver' in window) {
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const img = e.target;
      const show = () => img.classList.add('in');
      img.complete ? show() : img.addEventListener('load', show, { once: true });
      io.unobserve(img);
    }
  }, { rootMargin: '0px 0px -5% 0px' });
  document.querySelectorAll('.leaf img, .sheet img, .hung img, .cover img, .solo img').forEach((img) => {
    if (img.getAttribute('fetchpriority') === 'high') return; // first plate on the page: show at once
    img.classList.add('fade');
    io.observe(img);
  });
}

const typing = (e) => /input|textarea|select/i.test(e.target.tagName) || e.metaKey || e.ctrlKey || e.altKey;

// Galleries remember which view you used, so "close" on a work page goes back to it.
const galleryHead = document.querySelector('.gallery-head[data-gallery]');
if (galleryHead) sessionStorage.setItem(`gallery:${galleryHead.dataset.gallery}`, location.pathname);

// When the view switch scrolls above the screen, dock the same controls on the right edge.
if (galleryHead && document.querySelector('.view-rail') && 'IntersectionObserver' in window) {
  new IntersectionObserver(([e]) => {
    document.body.classList.toggle('rail-on', !e.isIntersecting && e.boundingClientRect.top < 0);
  }, { rootMargin: '-64px 0px 0px 0px' }).observe(galleryHead);
}

// Single work: ←/→ for previous/next, Esc or "close" back to the gallery, swipe on touch, detail switching.
const work = document.querySelector('.work');
if (work) {
  const lastView = sessionStorage.getItem(`gallery:${work.dataset.cat}`);
  if (lastView) {
    const up = `${lastView}#${work.dataset.id}`;
    work.dataset.up = up;
    work.querySelectorAll('a.up-link').forEach((a) => { a.href = up; });
  }

  // Swipe left/right on the picture (touch and pen only; mouse uses the side zones).
  const fig = work.querySelector('.solo');
  const pic = fig.querySelector('img.main');
  let start = null, swiped = false;
  fig.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || !e.isPrimary) return;
    start = { x: e.clientX, y: e.clientY, dx: 0, horizontal: null };
  });
  fig.addEventListener('pointermove', (e) => {
    if (!start || !e.isPrimary) return;
    const dx = e.clientX - start.x, dy = e.clientY - start.y;
    if (start.horizontal === null && Math.hypot(dx, dy) > 10) start.horizontal = Math.abs(dx) > Math.abs(dy);
    if (!start.horizontal) return;
    start.dx = dx;
    fig.classList.add('dragging');
    pic.style.transform = `translateX(${dx * 0.6}px)`;
    pic.style.opacity = String(Math.max(0.4, 1 - Math.abs(dx) / 600));
  });
  const end = () => {
    if (!start) return;
    const { dx, horizontal } = start;
    start = null;
    fig.classList.remove('dragging');
    const target = dx < 0 ? work.dataset.next : work.dataset.prev;
    if (horizontal && Math.abs(dx) > 60 && target) {
      swiped = true;
      location.href = target;
      return;
    }
    pic.style.transform = '';
    pic.style.opacity = '';
  };
  fig.addEventListener('pointerup', end);
  fig.addEventListener('pointercancel', end);
  // a swipe that started on a side zone must not also count as a tap on it
  fig.addEventListener('click', (e) => { if (swiped) { e.preventDefault(); swiped = false; } }, true);
  addEventListener('pageshow', () => { pic.style.transform = ''; pic.style.opacity = ''; });

  addEventListener('keydown', (e) => {
    if (typing(e)) return;
    const go = { ArrowLeft: work.dataset.prev, ArrowRight: work.dataset.next, Escape: work.dataset.up }[e.key];
    if (go) location.href = go;
  });
  const data = JSON.parse(work.querySelector('.views-data').textContent);
  const main = work.querySelector('img.main');
  work.querySelectorAll('.details button').forEach((btn) => btn.addEventListener('click', () => {
    const v = data[btn.dataset.src];
    main.srcset = v.srcset; main.width = v.w; main.height = v.h;
    main.style.setProperty('--ar', v.ar); main.style.background = v.color;
    main.sizes = `min(92vw, calc((100vh - 264px) * ${v.ar}))`;
    work.querySelectorAll('.details button').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
  }));
}

// Book: j/k or ↓/↑ step from plate to plate.
const leaves = [...document.querySelectorAll('.leaf')];
if (leaves.length) {
  addEventListener('keydown', (e) => {
    if (typing(e)) return;
    const dir = { j: 1, k: -1, ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!dir) return;
    const mid = innerHeight / 2;
    let i = leaves.findIndex((l) => l.getBoundingClientRect().bottom > mid);
    i = Math.max(0, Math.min(leaves.length - 1, i + dir));
    e.preventDefault();
    leaves[i].scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
  });
}

// Wall: let a normal mouse wheel scroll the row sideways.
const wall = document.querySelector('.wall');
if (wall) {
  wall.addEventListener('wheel', (e) => {
    if (getComputedStyle(wall).flexDirection === 'column') return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { wall.scrollLeft += e.deltaY; e.preventDefault(); }
  }, { passive: false });
  wall.addEventListener('keydown', (e) => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (d) { wall.scrollBy({ left: d * innerWidth * 0.5, behavior: reduce ? 'auto' : 'smooth' }); e.preventDefault(); }
  });
}

// Contact form: fill in the work from "enquire about this work", send without leaving the page.
const form = document.querySelector('form.enquiry');
if (form) {
  const work = new URLSearchParams(location.search).get('work');
  if (work) {
    form.subject.value = `Enquiry: ${work}`;
    form.message.focus();
  }
  const status = form.querySelector('.status');
  const button = form.querySelector('button');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (form.dataset.ready !== 'true') {
      status.textContent = 'The form is not connected yet. This is a preview.';
      return;
    }
    button.disabled = true;
    status.textContent = 'Sending…';
    try {
      const data = Object.fromEntries(new FormData(form));
      delete data.redirect;
      const res = await fetch(form.action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(data),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || out.success === false) throw new Error(out.message || res.statusText);
      location.href = form.querySelector('[name=redirect]').dataset.thanks;
    } catch (err) {
      button.disabled = false;
      status.textContent = 'Sorry, the message did not send. Please try again in a moment.';
    }
  });
}
