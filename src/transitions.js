// Page transitions (View Transitions API). Inlined into <head> by the build so it runs before first paint.
// Gallery → work: the clicked plate grows into the large view. Work → gallery (or the home cover): it shrinks back.
// Every other page change, including work → next/previous work: a soft dissolve (CSS only).
// Browsers without support simply change page as before.
(() => {
  const KEY = 'vt-from';
  // Storage can be blocked (privacy settings); never let that stop the page.
  const store = {
    get: (k) => { try { return sessionStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { sessionStorage.setItem(k, v); } catch { /* ignore */ } },
    del: (k) => { try { sessionStorage.removeItem(k); } catch { /* ignore */ } },
  };

  // Where are we going? Browsers with the Navigation API tell us; otherwise use the last link clicked,
  // or the address site.js sets before it navigates by key or swipe (window.__vtTo).
  let clicked = null;
  const path = (u) => new URL(u, location.href).pathname;
  addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href]');
    if (a) clicked = path(a.href);
  }, true);
  addEventListener('pageshow', () => { clicked = null; window.__vtTo = null; });

  const work = () => document.querySelector('article.work');
  // A work page lists the pages its plate may travel to and from: its gallery views, and the home page if it is the cover.
  const partners = (w) => (w.dataset.partners || '').split(' ').filter(Boolean);
  const plateLinkingTo = (p) => {
    for (const a of document.querySelectorAll('main a[href]')) {
      if (path(a.href) === p) {
        const img = a.querySelector('img');
        if (img) return img;
      }
    }
    return null;
  };
  const onScreen = (el) => {
    const r = el.getBoundingClientRect();
    return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
  };
  const name = (el, vt) => {
    el.style.viewTransitionName = 'plate';
    vt.types?.add('plate'); // lets the CSS hold the rest of the page back while the plate moves
    const clear = () => { el.style.viewTransitionName = ''; };
    vt.finished.then(clear, clear);
    vt.ready.catch(() => {});
  };

  // Leaving a page.
  addEventListener('pageswap', (e) => {
    if (!e.viewTransition) return;
    store.set(KEY, location.pathname);
    const url = e.activation?.entry?.url || window.__vtTo || clicked;
    if (!url) return;
    const to = path(url);
    const w = work();
    if (w) {
      if (partners(w).includes(to)) name(w.querySelector('img.main'), e.viewTransition);
    } else {
      const el = plateLinkingTo(to);
      if (el && onScreen(el)) name(el, e.viewTransition);
    }
  });

  // Arriving on a page.
  addEventListener('pagereveal', (e) => {
    const from = store.get(KEY);
    store.del(KEY);
    const vt = e.viewTransition;
    if (!vt || !from || from === location.pathname) return;
    const w = work();
    let el = null;
    if (w) {
      if (partners(w).includes(from)) el = w.querySelector('img.main');
    } else {
      el = plateLinkingTo(from);
      if (el && !onScreen(el)) el = null;
      if (el) { el.loading = 'eager'; el.classList.remove('fade'); el.classList.add('in'); }
    }
    if (el) name(el, vt);
    else vt.types?.delete('plate'); // nothing to land on: plain dissolve, no waiting
  });
})();
