// Page transitions (View Transitions API). Inlined into <head> by the build so it runs before first paint.
// Gallery → work: the clicked plate grows into the large view. Work → gallery: it shrinks back.
// Work → next/previous work and every other page change: a soft dissolve (CSS only).
// Browsers without support simply change page as before.
(() => {
  const KEY = 'vt-from';
  let clicked = null;
  addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href]');
    if (a) clicked = new URL(a.href, location.href).pathname;
  }, true);

  const work = () => document.querySelector('article.work');
  const neighbours = (w) => [w.dataset.prev, w.dataset.next].filter(Boolean).map((u) => new URL(u, location.href).pathname);
  const plateLinkingTo = (path) => {
    for (const a of document.querySelectorAll('main a[href]')) {
      if (new URL(a.href, location.href).pathname === path) {
        const img = a.querySelector('img');
        if (img) return img;
      }
    }
    return null;
  };
  const name = (el, vt, side) => {
    if (!el) return;
    el.style.viewTransitionName = 'plate';
    vt.types?.add('plate'); // lets the CSS hold the rest of the page back while the plate moves
    const clear = () => { el.style.viewTransitionName = ''; };
    vt.finished.then(clear, clear);
    vt.ready.catch(() => {});
  };

  // Leaving a page.
  addEventListener('pageswap', (e) => {
    if (!e.viewTransition) return;
    const to = e.activation?.entry?.url ? new URL(e.activation.entry.url).pathname : clicked;
    sessionStorage.setItem(KEY, location.pathname);
    if (!to) return;
    const w = work();
    if (w) {
      if (!neighbours(w).includes(to) && to !== location.pathname) name(w.querySelector('img.main'), e.viewTransition, 'old');
    } else {
      name(plateLinkingTo(to), e.viewTransition, 'old');
    }
  });

  // Arriving on a page.
  addEventListener('pagereveal', (e) => {
    const from = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    if (!e.viewTransition || !from || from === location.pathname) return;
    const w = work();
    if (w) {
      if (!neighbours(w).includes(from)) name(w.querySelector('img.main'), e.viewTransition, 'new');
    } else {
      name(plateLinkingTo(from), e.viewTransition, 'new');
    }
  });
})();
