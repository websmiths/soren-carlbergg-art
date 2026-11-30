// Small touches only. The site works without this file.
document.documentElement.classList.add('js');

// Storage can be blocked (privacy settings); never let that stop the rest of this file.
const store = {
  get: (k) => { try { return sessionStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { sessionStorage.setItem(k, v); } catch { /* ignore */ } },
};
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const narrow = matchMedia('(max-width: 700px)');
const go = (href) => { window.__vtTo = href; location.href = href; }; // tells transitions.js where we are heading
const popoverOpen = () => { try { return Boolean(document.querySelector(':popover-open')); } catch { return false; } };
const typing = (e) => /input|textarea|select/i.test(e.target.tagName) || e.metaKey || e.ctrlKey || e.altKey;

// Smooth scrolling for in-page links, switched on only after load so the jump to a #plate on arrival is instant.
addEventListener('load', () => setTimeout(() => document.documentElement.classList.add('smooth'), 0));

// Top bar. It is fixed, with a spacer the height of the full bar, so tightening it never moves the page
// (that movement is what made it flicker at the switch point). It tightens after 64px and only relaxes again
// near the top (16px), so it can't flutter in between. On phones it steps aside going down, returns going up.
const bar = document.querySelector('.masthead');
if (bar) {
  const root = document.documentElement;
  // Exact (fractional) heights: rounding down left a hairline gap under the bar on some phones.
  const height = () => bar.getBoundingClientRect().height;
  const barNow = () => root.style.setProperty('--bar-now', `${document.body.classList.contains('bar-away') ? 0 : height()}px`);
  const measure = () => {
    if (!document.body.classList.contains('scrolled')) root.style.setProperty('--mh', `${height()}px`);
    barNow();
  };
  if ('ResizeObserver' in window) new ResizeObserver(measure).observe(bar);
  measure();
  let lastY = scrollY, ticking = false;
  const update = () => {
    const y = scrollY;
    const body = document.body;
    if (y > 64) body.classList.add('scrolled');
    else if (y < 16) body.classList.remove('scrolled');
    const goingDown = y > lastY + 4, goingUp = y < lastY - 4;
    if (narrow.matches && y > 160 && goingDown) body.classList.add('bar-away');
    if (!narrow.matches || goingUp || y <= 160) body.classList.remove('bar-away');
    if (goingDown || goingUp) lastY = y;
    // how much of the screen top the bar covers right now (0 while it is tucked away) – used by sticky things below it
    barNow();
    body.classList.toggle('far', y > innerHeight * 1.5); // shows the back-to-top button
    ticking = false;
  };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  bar.addEventListener('focusin', () => document.body.classList.remove('bar-away'));
  update();
}

// Back to top: glide up, bring the bar back, and put keyboard focus at the start of the page.
const toTop = document.querySelector('.to-top');
if (toTop) {
  toTop.addEventListener('click', () => {
    document.body.classList.remove('bar-away');
    scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    document.querySelector('.masthead nav a')?.focus({ preventScroll: true });
  });
}

// Home page: underline "statement" in the bar while the statement is on screen.
const statement = document.querySelector('#statement');
const statementLink = document.querySelector('.masthead a[href$="#statement"]');
if (statement && statementLink && 'IntersectionObserver' in window) {
  new IntersectionObserver((entries) => {
    if (entries.at(-1).isIntersecting) statementLink.setAttribute('aria-current', 'location');
    else statementLink.removeAttribute('aria-current');
  }, { rootMargin: '-40% 0px -50% 0px' }).observe(statement);
}

// Fade each plate in once, when it has loaded and is on screen.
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
    if (img.getAttribute('fetchpriority') === 'high' || img.classList.contains('in')) return; // first plate / already shown
    img.classList.add('fade');
    io.observe(img);
  });
}

// Key panel: move focus into it when it opens, and close it if focus leaves it.
const keyPanel = document.querySelector('#media-key');
if (keyPanel && 'showPopover' in keyPanel) {
  keyPanel.addEventListener('toggle', (e) => {
    if (e.newState === 'open') keyPanel.querySelector('.key-close')?.focus();
  });
  keyPanel.addEventListener('focusout', (e) => {
    if (e.relatedTarget && !keyPanel.contains(e.relatedTarget)) keyPanel.hidePopover();
  });
}

// Galleries remember which view you used, so "close" on a work page goes back to it.
const galleryHead = document.querySelector('.gallery-head[data-gallery]');
if (galleryHead) store.set(`gallery:${galleryHead.dataset.gallery}`, location.pathname);

// When the view switch scrolls above the screen, dock the same controls on the edge of the window.
if (galleryHead && document.querySelector('.view-rail') && 'IntersectionObserver' in window) {
  new IntersectionObserver((entries) => {
    const e = entries.at(-1);
    document.body.classList.toggle('rail-on', !e.isIntersecting && e.boundingClientRect.top < 0);
  }, { rootMargin: '-64px 0px 0px 0px' }).observe(galleryHead);
}

// Single work: ←/→ for previous/next, Esc or "close" back to the gallery, swipe on touch, detail switching.
const work = document.querySelector('.work');
if (work) {
  let lastView = store.get(`gallery:${work.dataset.cat}`);
  // The "to scale" wall only hangs works with a recorded size.
  if (lastView && /\/wall\/$/.test(lastView) && work.dataset.sized !== 'true') lastView = null;
  if (lastView) {
    const up = `${lastView}#${work.dataset.id}`;
    work.dataset.up = up;
    work.querySelectorAll('a.up-link').forEach((a) => { a.href = up; });
  }

  const fig = work.querySelector('.solo');
  const pic = fig.querySelector('img.main');
  const viewer = document.querySelector('dialog.viewer');
  const art = viewer?.querySelector('.art');
  const viewerOpen = () => Boolean(viewer?.open);
  // Stepping to another work from the full-screen view: the next page opens it again before it is drawn.
  const goFull = (href) => { store.set('viewer', '1'); go(href); };

  // Swipe left/right (touch and pen only; mouse uses the side zones).
  // Not while the page is pinch-zoomed: then a sideways drag means "look across the painting".
  const zoomed = () => (window.visualViewport ? visualViewport.scale > 1.01 : false);
  const syncZoom = () => fig.classList.toggle('zoomed', zoomed());
  window.visualViewport?.addEventListener('resize', syncZoom);
  const swipe = (area, img, step) => {
    let start = null, swiped = false;
    const reset = () => { img.style.transform = ''; img.style.opacity = ''; area.classList.remove('dragging'); };
    area.addEventListener('pointerdown', (e) => {
      swiped = false;
      if (e.pointerType === 'mouse' || !e.isPrimary || zoomed()) return;
      start = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, horizontal: null };
    });
    area.addEventListener('pointermove', (e) => {
      if (!start || e.pointerId !== start.id) return;
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (start.horizontal === null && Math.hypot(dx, dy) > 10) start.horizontal = Math.abs(dx) > Math.abs(dy);
      if (!start.horizontal) return;
      start.dx = dx;
      area.classList.add('dragging');
      img.style.transform = `translateX(${dx * 0.6}px)`;
      img.style.opacity = String(Math.max(0.4, 1 - Math.abs(dx) / 600));
    });
    area.addEventListener('pointerup', (e) => {
      if (!start || e.pointerId !== start.id) return;
      const { dx, horizontal } = start;
      start = null;
      const target = dx < 0 ? work.dataset.next : work.dataset.prev;
      if (horizontal && Math.abs(dx) > 60 && target) {
        swiped = true;
        area.classList.remove('dragging');
        step(target);
        return;
      }
      reset();
    });
    // A cancelled gesture (pinch taking over, system back-swipe) never navigates.
    area.addEventListener('pointercancel', () => { start = null; reset(); });
    // a swipe must not also count as a tap (on a side zone, or on the picture)
    area.addEventListener('click', (e) => { if (swiped) { e.preventDefault(); e.stopPropagation(); swiped = false; } }, true);
    addEventListener('pageshow', () => { start = null; swiped = false; reset(); });
  };
  swipe(fig, pic, go);
  addEventListener('pageshow', syncZoom);

  addEventListener('keydown', (e) => {
    if (typing(e) || e.defaultPrevented || popoverOpen()) return;
    const href = { ArrowLeft: work.dataset.prev, ArrowRight: work.dataset.next, Escape: work.dataset.up }[e.key];
    if (viewerOpen()) { if (href && e.key !== 'Escape') goFull(href); return; } // Esc there closes the view
    if (href) go(href);
  });

  const data = JSON.parse(work.querySelector('.views-data').textContent);
  let view = data[Object.keys(data)[0]];

  // Full-screen view. The picture grows out of its place on the page (a view transition) and shrinks back.
  if (viewer && art && 'showModal' in viewer) {
    const root = document.documentElement;
    const morph = (change, from, to) => {
      if (reduce || !document.startViewTransition) { change(); return; }
      root.classList.add('vt-viewer');
      from.style.viewTransitionName = 'art';
      const vt = document.startViewTransition(() => { from.style.viewTransitionName = ''; change(); to.style.viewTransitionName = 'art'; });
      const done = () => { root.classList.remove('vt-viewer'); to.style.viewTransitionName = ''; from.style.viewTransitionName = ''; };
      vt.finished.then(done, done);
      vt.ready.catch(() => {});
    };
    const fill = () => {
      const v = view;
      if (art.dataset.src !== v.srcset) {
        art.dataset.src = v.srcset;
        art.srcset = v.srcset; art.width = v.w; art.height = v.h; art.alt = v.alt;
        art.sizes = `min(100vw, ${v.ar} * 100vh)`;
        art.style.setProperty('--ar', v.ar);
      }
      // until the large file arrives, show the one already on screen
      if (!art.complete || !art.naturalWidth || art.dataset.src !== art.dataset.shown) art.style.backgroundImage = `url(${pic.currentSrc || pic.src})`;
      art.dataset.shown = art.dataset.src;
      art.loading = 'eager';
    };
    const open = async () => {
      if (viewer.open) return;
      fill();
      // give the large file a moment, so the picture grows sharp; never wait long
      await Promise.race([art.decode().catch(() => {}), new Promise((r) => setTimeout(r, 300))]);
      morph(() => viewer.showModal(), pic, art);
    };
    const close = () => {
      if (!viewer.open) return;
      morph(() => viewer.close(), art, pic);
    };
    pic.addEventListener('click', open);
    fig.querySelector('.expand')?.addEventListener('click', open);
    viewer.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
    viewer.querySelector('.v-close').addEventListener('click', close);
    viewer.querySelectorAll('.hot').forEach((b) => b.addEventListener('click', () => goFull(b.dataset.href)));
    viewer.addEventListener('click', (e) => { if (!e.target.closest('button')) close(); });
    swipe(viewer, art, goFull);
    art.dataset.src = view.srcset; // the markup already holds the main picture
  }

  work.querySelectorAll('.details button').forEach((btn) => btn.addEventListener('click', () => {
    const v = data[btn.dataset.src];
    view = v;
    pic.srcset = v.srcset; pic.width = v.w; pic.height = v.h; pic.alt = v.alt;
    pic.style.setProperty('--ar', v.ar); pic.style.background = v.color;
    pic.sizes = `min(92vw, calc((100vh - 300px) * ${v.ar}))`;
    work.querySelectorAll('.details button').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    // On a phone the picture may be above the screen: bring it into view so the change is seen.
    if (pic.getBoundingClientRect().bottom < 80) pic.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
  }));
}

// Wall: a normal mouse wheel scrolls the row sideways, until the row reaches an end; then the page scrolls on.
// Pinch (ctrl + wheel) is left to the browser.
const wall = document.querySelector('.wall');
if (wall) {
  wall.addEventListener('wheel', (e) => {
    if (e.ctrlKey || getComputedStyle(wall).flexDirection === 'column') return;
    if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    const max = wall.scrollWidth - wall.clientWidth;
    const atStart = wall.scrollLeft <= 0 && e.deltaY < 0;
    const atEnd = wall.scrollLeft >= max - 1 && e.deltaY > 0;
    if (atStart || atEnd) return;
    wall.scrollLeft += e.deltaY;
    e.preventDefault();
  }, { passive: false });
  // "12 / 72": which painting is nearest the middle of the row.
  const count = document.querySelector('.wall-count .n');
  const hung = [...wall.querySelectorAll('.hung')];
  if (count && hung.length) {
    let tick = false;
    const upd = () => {
      tick = false;
      const mid = wall.getBoundingClientRect().left + wall.clientWidth / 2;
      let best = 0, d = Infinity;
      hung.forEach((h, i) => { const r = h.getBoundingClientRect(); const dd = Math.abs(r.left + r.width / 2 - mid); if (dd < d) { d = dd; best = i; } });
      count.textContent = String(best + 1);
    };
    wall.addEventListener('scroll', () => { if (!tick) { tick = true; requestAnimationFrame(upd); } }, { passive: true });
    addEventListener('load', upd);
    upd();
  }
  wall.addEventListener('keydown', (e) => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (d) { wall.scrollBy({ left: d * innerWidth * 0.5, behavior: reduce ? 'auto' : 'smooth' }); e.preventDefault(); }
  });
}

// Contact form: fill in the work from "enquire about this work", send without leaving the page.
const form = document.querySelector('form.enquiry');
if (form) {
  const enquiry = new URLSearchParams(location.search).get('work');
  if (enquiry) form.subject.value = `Enquiry: ${enquiry}`;
  const status = form.querySelector('.status');
  const button = form.querySelector('button');
  let sending = false;
  const ready = () => { sending = false; button.removeAttribute('aria-disabled'); };
  // Coming back with the Back button after sending: start fresh.
  addEventListener('pageshow', (e) => { if (e.persisted) { ready(); status.textContent = ''; form.reset(); } });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (sending) return;
    if (form.dataset.ready !== 'true') {
      status.textContent = 'The form is not connected yet. This is a preview.';
      return;
    }
    sending = true;
    button.setAttribute('aria-disabled', 'true'); // keeps focus on the button, unlike "disabled"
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
      go(form.querySelector('[name=redirect]').dataset.thanks);
    } catch (err) {
      ready();
      status.textContent = 'Sorry, the message did not send. Please try again in a moment.';
      button.focus();
    }
  });
}
