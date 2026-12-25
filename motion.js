/* Scroll motion for HY Archworks. Smooth scrolling: Lenis (MIT), vendor/lenis.min.js.
   Every page is fully readable without this file: the "mo" class switches the pinned layouts on. */
(() => {
  'use strict';
  const root = document.documentElement;
  const all = (s, p = document) => [...p.querySelectorAll(s)];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const wide = matchMedia('(min-width: 900px)');
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

  // Statement: split into words so they can fill in while scrolling.
  const statements = all('[data-words]');
  function splitWords() {
    statements.forEach(el => {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), nodes = [];
      while (walker.nextNode()) if (!walker.currentNode.parentElement.closest('.w')) nodes.push(walker.currentNode);
      nodes.forEach(node => {
        const f = document.createDocumentFragment();
        node.textContent.split(/(\s+)/).forEach(t => {
          if (!t.trim()) { f.append(t); return; }
          const s = document.createElement('span'); s.className = 'w'; s.textContent = t; f.append(s);
        });
        node.replaceWith(f);
      });
    });
  }
  splitWords();
  new MutationObserver(() => { splitWords(); measure(); }).observe(root, { attributes: true, attributeFilter: ['lang'] });

  const nav = document.querySelector('.site-nav');
  const pins = all('[data-pin]'), depth = all('[data-depth]'), frames = all('[data-frame]');
  const tracks = all('[data-track]');
  let lenis = null, vh = innerHeight, mx = 0, my = 0, tx = 0, ty = 0, boxes = new Map();

  const paused = () => root.classList.contains('motion-paused');
  function top(el) { let y = 0; for (let e = el; e; e = e.offsetParent) y += e.offsetTop; return y; }
  function measure() {
    vh = innerHeight;
    tracks.forEach(t => {
      const pin = t.closest('[data-pin]'), run = Math.max(0, t.scrollWidth - t.parentElement.clientWidth);
      t.run = run;
      pin.style.height = root.classList.contains('mo') && wide.matches ? `${vh + run}px` : '';
    });
    boxes = new Map([...pins, ...depth, ...frames, ...statements].map(el => [el, { y: top(el), h: el.offsetHeight }]));
  }

  function frame(time) {
    lenis?.raf(time);
    const y = scrollY, still = paused();
    mx += (tx - mx) * .06; my += (ty - my) * .06;
    root.style.setProperty('--mx', still ? 0 : mx.toFixed(4));
    root.style.setProperty('--my', still ? 0 : my.toFixed(4));
    boxes.forEach((b, el) => {
      if (y + vh * 1.3 < b.y || y > b.y + b.h + vh * .3) return;
      if (el.hasAttribute('data-pin')) {
        const run = b.h - vh, p = run > 4 ? clamp((y - b.y) / run) : clamp((y - b.y) / b.h);
        el.style.setProperty('--p', p.toFixed(4));
        const t = el.querySelector('[data-track]');
        if (t) t.style.transform = wide.matches ? `translate3d(${-p * t.run}px,0,0)` : '';
      }
      const c = (y + vh / 2 - (b.y + b.h / 2)) / vh; // -: below centre, +: above centre
      if (el.hasAttribute('data-depth')) el.style.transform = still || !wide.matches ? '' : `translate3d(0,${(c * Number(el.dataset.depth) * 100).toFixed(1)}px,0)`;
      if (el.hasAttribute('data-frame')) el.style.setProperty('--shift', still ? 0 : clamp(c, -1, 1).toFixed(4));
      if (el.hasAttribute('data-words')) {
        const words = el.querySelectorAll('.w'), q = clamp((y + vh * .82 - b.y) / (b.h + vh * .28)) * words.length;
        words.forEach((w, i) => { w.style.opacity = clamp(q - i, .16, 1); });
      }
    });
    if (root.classList.contains('mo')) requestAnimationFrame(frame);
  }

  function start() {
    root.classList.add('mo');
    if (window.Lenis && matchMedia('(pointer: fine)').matches) {
      lenis = new Lenis({ lerp: .1, anchors: true, prevent: n => !!n.closest?.('dialog') });
      window.lenis = lenis;
    }
    measure(); requestAnimationFrame(frame);
  }
  function stop() {
    root.classList.remove('mo'); lenis?.destroy(); lenis = window.lenis = null;
    [...depth, ...tracks].forEach(e => { e.style.transform = ''; });
    all('.w').forEach(w => { w.style.opacity = ''; });
    measure();
  }
  const dialog = document.querySelector('#lightbox');
  if (dialog) new MutationObserver(() => dialog.open ? lenis?.stop() : lenis?.start()).observe(dialog, { attributes: true, attributeFilter: ['open'] });

  if (matchMedia('(hover: hover) and (pointer: fine)').matches) addEventListener('pointermove', e => { tx = e.clientX / innerWidth - .5; ty = e.clientY / innerHeight - .5; }, { passive: true });
  const solid = () => nav?.classList.toggle('scrolled', scrollY > 40);
  addEventListener('scroll', solid, { passive: true }); solid();
  let last = innerWidth;
  addEventListener('resize', () => { if (innerWidth !== last || wide.matches) { last = innerWidth; measure(); } });
  addEventListener('load', measure);
  document.fonts?.ready.then(measure);
  new ResizeObserver(() => measure()).observe(document.body);
  reduced.addEventListener('change', e => e.matches ? stop() : start());
  if (!reduced.matches) start();
})();
