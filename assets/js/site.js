/*
 * PRINCE LUBRICANTS: site runtime.
 *
 * The behaviour of the client-approved index.html (loader, gold progress bar, ring
 * cursor, side dots, back-to-top, typewriter title, particles, reveals, counters,
 * parallax, card tilt), carried to every page and taken further with GSAP where it is
 * present. Every module is a no-op on a page without its elements. Nothing here writes
 * content: every word is already in the HTML, which is what crawlers read.
 */
(() => {
  'use strict';

  const d = document;
  const html = d.documentElement;
  const $ = (sel, ctx = d) => ctx.querySelector(sel);
  const $$ = (sel, ctx = d) => Array.from(ctx.querySelectorAll(sel));
  const mq = (q) => window.matchMedia(q).matches;
  const reduced = html.classList.contains('reduced') || mq('(prefers-reduced-motion: reduce)');
  const finePointer = mq('(hover: hover) and (pointer: fine)');
  // A machine with few cores or little memory (the head script marks it low-power) keeps the
  // one-off reveals but none of the motion that runs on and on.
  const lowPower = html.classList.contains('low-power');
  const G = window.gsap || null;
  const Split = G && window.SplitText ? window.SplitText : null;
  if (Split) G.registerPlugin(Split);

  // Resolves once the first-visit loader has gone (at once on later pages), so an intro
  // never plays underneath it. A timer guarantees it resolves whatever else happens.
  let markReady;
  const pageReady = new Promise((resolve) => { markReady = resolve; });
  setTimeout(() => markReady(), 4000);

  // Resolves once the web fonts are in, so anything that measures text measures it right.
  const fontsReady = d.fonts && d.fonts.ready ? d.fonts.ready : Promise.resolve();

  // Page scenes register here by name and run for each [data-scene="name"] element.
  const SCENES = {};

  // Where enquiries go. Set formEndpoint to a form service URL and the forms post there;
  // while it is empty they open a mail draft to the company inbox instead.
  const SITE = { email: 'info@princelubricants.com', formEndpoint: '' };

  /* Double-click preview from disk: under file: a folder link opens a folder listing,
     so point it at that folder's index.html. Served, nothing changes. */
  function fileLinks() {
    if (location.protocol !== 'file:') return;
    for (const a of $$('a[href]')) {
      const href = a.getAttribute('href');
      if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|\/|#)/i.test(href)) continue;
      const [path, hash] = href.split('#');
      if (!path.endsWith('/') && path !== '.' && path !== '..') continue;
      const dir = path.endsWith('/') ? path : `${path}/`;
      a.setAttribute('href', `${dir}index.html${hash === undefined ? '' : `#${hash}`}`);
    }
  }

  /* No orphans: the last two words of every heading and paragraph, and of every line a
     <br> ends, stay on one line, so a line never ends on a word by itself. A pair inside
     one text node goes into a no-wrap span, which also holds a hyphenated word together;
     a pair across an element boundary gets a no-break space. Runs before the titles are
     split and typed. Once the fonts are in, a pair wider than the room its text has without
     it is let go again, so a narrow screen wraps as before. Comparing with the box alone is
     not enough: a grid or flex item grows to hold its longest unbroken run, and on a phone
     a glued pair took its whole column past the edge of the screen. */
  const GLUED = 'main h1, main h2, main h3, main h4, main p, .site-footer p';
  function noOrphans() {
    const wide = mq('(min-width: 900px)');
    const glued = [];
    for (const el of $$(GLUED)) {
      const typed = el.matches('[data-scene="typewriter"]');
      if (typed && !wide) continue;
      if (getComputedStyle(el).display === 'flex') continue;   // a glued pair would become a flex item of its own
      const pairs = glueLines(el);
      if (pairs.length && !typed) glued.push({ el, pairs });
    }
    if (!glued.length) return;
    // Measured all together, so the page lays out three times, not three times a paragraph.
    fontsReady.then(() => {
      const over = glued.map(({ el }) => el.scrollWidth > el.clientWidth + 1);
      const inline = glued.map(({ el }) => el.getAttribute('style'));
      for (const { el } of glued) Object.assign(el.style, { width: 'min-content', minWidth: '0', maxWidth: 'none' });
      const need = glued.map(({ el }) => el.offsetWidth);   // the longest run that cannot break, glued
      glued.forEach(({ el, pairs }, i) => {
        if (inline[i] === null) el.removeAttribute('style');
        else el.setAttribute('style', inline[i]);
        pairs.forEach((pair) => pair.undo());
      });
      const room = glued.map(({ el }) => el.offsetWidth);   // its width with nothing glued anywhere
      glued.forEach(({ pairs }, i) => {
        if (!over[i] && need[i] <= room[i] + 1) pairs.forEach((pair) => pair.redo());
      });
    });
  }

  // Glues the last two words of each line; returns, for each pair glued, how to part and
  // rejoin it in place (the nodes stay the same, so nothing bound to them is lost).
  function glueLines(el) {
    const lines = [[]];
    (function walk(node) {
      for (const child of node.childNodes) {
        if (child.nodeType === Node.TEXT_NODE) lines[lines.length - 1].push(child);
        else if (child.nodeName === 'BR') lines.push([]);
        else if (child.nodeType === Node.ELEMENT_NODE && !child.matches('.glue, svg, script')) walk(child);
      }
    })(el);
    return lines.map(glueLastTwo).filter(Boolean);
  }

  function glueLastTwo(nodes) {
    const at = [];
    for (const n of nodes) for (let i = 0; i < n.data.length; i += 1) at.push([n, i]);
    const space = (j) => /[ \t\n\r\f]/.test(at[j][0].data[at[j][1]]);
    let j = at.length - 1;
    while (j >= 0 && space(j)) j -= 1;
    const end = j;
    while (j >= 0 && !space(j)) j -= 1;
    const gapEnd = j;
    while (j >= 0 && space(j)) j -= 1;
    if (end < 0 || gapEnd < 0 || j < 0) return null;
    const gapStart = j + 1;
    while (j >= 0 && !space(j)) j -= 1;
    const [first, from] = at[j + 1];
    const [last, to] = at[end];
    if (first === last) {
      const pair = first.splitText(from);
      pair.splitText(to - from + 1);
      const span = d.createElement('span');
      span.className = 'glue';
      pair.replaceWith(span);
      span.append(pair);
      return { undo: () => span.replaceWith(pair), redo: () => { pair.replaceWith(span); span.append(pair); } };
    }
    for (let g = gapEnd; g >= gapStart; g -= 1) at[g][0].deleteData(at[g][1], 1);
    const [node, offset] = at[gapStart];
    node.insertData(offset, '\u00a0');
    return { undo: () => node.replaceData(offset, 1, ' '), redo: () => node.replaceData(offset, 1, '\u00a0') };
  }

  function loaderOnce() {
    const el = $('#loader');
    if (!el || getComputedStyle(el).display === 'none') {
      if (el) el.remove();
      markReady();
      return;
    }
    const out = () => {
      el.classList.add('is-out');
      markReady();
      setTimeout(() => el.remove(), 750);
    };
    const go = () => setTimeout(out, Math.max(0, 1500 - performance.now()));
    if (d.readyState === 'complete') go();
    else window.addEventListener('load', go, { once: true });
  }

  function navbar() {
    const nav = $('#nav');
    if (!nav) return;

    const top = d.createElement('div');
    top.className = 'scroll-sentinel';
    top.setAttribute('aria-hidden', 'true');
    d.body.prepend(top);
    new IntersectionObserver(([e]) => nav.classList.toggle('scrolled', !e.isIntersecting)).observe(top);

    const items = $$('.nav-item[data-menu]');
    const burger = $('.burger');
    const menu = $('#mob-menu');

    const setOpen = (item, open, returnFocus) => {
      const toggle = $('.nav-toggle', item);
      item.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', String(open));
      nav.classList.toggle('has-open', items.some((i) => i.classList.contains('is-open')));
      if (!open && returnFocus) toggle.focus();
    };
    const openOnly = (item) => {
      for (const other of items) if (other !== item) setOpen(other, false);
      setOpen(item, true);
    };

    for (const item of items) {
      const toggle = $('.nav-toggle', item);
      let timer = 0;
      toggle.addEventListener('click', () => {
        if (item.classList.contains('is-open')) setOpen(item, false);
        else openOnly(item);
      });
      if (finePointer) {
        item.addEventListener('mouseenter', () => { clearTimeout(timer); timer = setTimeout(() => openOnly(item), 80); });
        item.addEventListener('mouseleave', () => { clearTimeout(timer); timer = setTimeout(() => setOpen(item, false), 160); });
      }
      item.addEventListener('focusout', (e) => { if (!item.contains(e.relatedTarget)) setOpen(item, false); });
    }

    const setMobile = (open, returnFocus) => {
      if (!burger || !menu) return;
      burger.setAttribute('aria-expanded', String(open));
      menu.classList.toggle('open', open);
      d.body.style.overflow = open ? 'hidden' : '';
      if (!open && returnFocus) burger.focus();
    };
    if (burger) burger.addEventListener('click', () => setMobile(burger.getAttribute('aria-expanded') !== 'true'));
    if (menu) menu.addEventListener('click', (e) => { if (e.target.closest('a')) setMobile(false); });

    d.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const open = items.find((i) => i.classList.contains('is-open'));
      if (open) setOpen(open, false, true);
      if (burger && burger.getAttribute('aria-expanded') === 'true') setMobile(false, true);
    });
    d.addEventListener('pointerdown', (e) => {
      for (const item of items) if (!item.contains(e.target)) setOpen(item, false);
    });
  }

  // Browsers with CSS scroll timelines draw the bar in CSS alone.
  function progress() {
    const bar = $('#progress');
    if (!bar || (window.CSS && CSS.supports('animation-timeline: scroll()'))) return;
    let queued = false;
    const update = () => {
      const max = html.scrollHeight - window.innerHeight;
      bar.style.setProperty('--progress', max > 0 ? (window.scrollY / max).toFixed(4) : '0');
      queued = false;
    };
    window.addEventListener('scroll', () => {
      if (!queued) { queued = true; requestAnimationFrame(update); }
    }, { passive: true });
    update();
  }

  function cursor() {
    const ring = $('#cur-ring');
    const dot = $('#cur-dot');
    if (!ring || !dot || !finePointer || reduced) return;
    html.classList.add('cursor-on');
    let mx = -100, my = -100, rx = -100, ry = -100;
    // The ring eases after the pointer only while it has somewhere to go: once it has caught
    // up, no frame is drawn until the pointer moves again, so an idle page costs nothing.
    let following = false;
    const follow = () => {
      rx += (mx - rx) * 0.12;
      ry += (my - ry) * 0.12;
      if (Math.abs(mx - rx) < 0.3 && Math.abs(my - ry) < 0.3) { rx = mx; ry = my; following = false; }
      ring.style.transform = `translate(${rx}px, ${ry}px)`;
      if (following) requestAnimationFrame(follow);
    };
    window.addEventListener('pointermove', (e) => {
      mx = e.clientX; my = e.clientY;
      dot.style.transform = `translate(${mx}px, ${my}px)`;
      if (!following) { following = true; requestAnimationFrame(follow); }
    }, { passive: true });
    window.addEventListener('pointerdown', () => ring.classList.add('click'));
    window.addEventListener('pointerup', () => ring.classList.remove('click'));
    d.addEventListener('pointerover', (e) => {
      ring.classList.toggle('big', !!e.target.closest('a, button, summary, .tilt, .pillar, .why-card, .tp, .tn, .tag, .cert'));
    });
    html.addEventListener('mouseleave', () => { ring.classList.add('gone'); dot.classList.add('gone'); });
    html.addEventListener('mouseenter', () => { ring.classList.remove('gone'); dot.classList.remove('gone'); });
  }

  function sideDots() {
    const sections = $$('[data-dot]');
    if (sections.length < 3) return;
    const nav = d.createElement('nav');
    nav.id = 'sidenav';
    nav.setAttribute('aria-label', 'Sections on this page');
    const dots = sections.map((section) => {
      const b = d.createElement('button');
      b.type = 'button';
      b.className = 'snd';
      b.dataset.label = section.dataset.dot;
      b.setAttribute('aria-label', section.dataset.dot);
      b.addEventListener('click', () => section.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' }));
      nav.append(b);
      return b;
    });
    d.body.append(nav);
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const i = sections.indexOf(e.target);
        dots.forEach((b, j) => b.classList.toggle('on', i === j));
        nav.classList.toggle('on-light', e.target.matches('[data-light], .stats'));
      }
    }, { rootMargin: '-48% 0px -48% 0px' });
    sections.forEach((s) => io.observe(s));
  }

  function backToTop() {
    const btn = $('#btt');
    if (!btn) return;
    const deep = d.createElement('div');
    deep.className = 'scroll-sentinel scroll-sentinel--deep';
    deep.setAttribute('aria-hidden', 'true');
    d.body.prepend(deep);
    new IntersectionObserver(([e]) => {
      btn.classList.toggle('show', !e.isIntersecting && e.boundingClientRect.top < 0);
    }).observe(deep);
    btn.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
      const main = $('#main');
      if (main) main.focus({ preventScroll: true });
    });
  }

  function reveals() {
    const els = $$('.rv, .rv-l, .rv-r, .rv-s, .rv-wipe, [data-reveal]');
    if (reduced || !('IntersectionObserver' in window)) {
      els.forEach((el) => el.classList.add('vis'));
      return;
    }
    const intro = els.filter((el) => el.closest('[data-intro]'));
    pageReady.then(() => intro.forEach((el) => el.classList.add('vis')));
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.classList.add('vis');
        io.unobserve(e.target);
      }
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    els.filter((el) => !intro.includes(el)).forEach((el) => io.observe(el));
  }

  // Section titles rise line by line from a mask. autoSplit re-measures the lines when
  // fonts load or the window resizes, so a title never keeps a stale break.
  function splitTitles() {
    const titles = $$('[data-split]');
    if (!titles.length) return;
    if (reduced || !Split) {
      titles.forEach((t) => t.classList.add('is-split'));
      return;
    }
    const run = () => titles.forEach((el) => {
      const isIntro = !!el.closest('[data-intro]');
      let played = false;
      Split.create(el, {
        type: 'lines',
        mask: 'lines',
        linesClass: 'st-line',   // namespaced: a generic class name here once collided with a component
        autoSplit: true,
        onSplit(self) {
          el.classList.add('is-split');
          if (played) return undefined;
          if (isIntro) {
            G.set(self.lines, { yPercent: 110 });
            pageReady.then(() => {
              played = true;
              G.to(self.lines, { yPercent: 0, duration: 1.2, ease: 'expo.out', stagger: 0.1, delay: 0.1 });
            });
            return undefined;
          }
          // Below the fold, the lines wait under their masks until the title comes into view.
          G.set(self.lines, { yPercent: 110 });
          const io = new IntersectionObserver((entries) => {
            if (!entries.some((e) => e.isIntersecting)) return;
            io.disconnect();
            played = true;
            G.to(self.lines, { yPercent: 0, duration: 1.05, ease: 'expo.out', stagger: 0.09 });
          }, { rootMargin: '0px 0px -12% 0px' });
          io.observe(el);
          return undefined;
        },
      });
    });
    fontsReady.then(run);
  }

  // A counter's final value is its HTML text, so a crawler and a visitor without
  // JavaScript both read the real figure. The count runs up to it and lands on it.
  function counters() {
    const els = $$('[data-count]');
    if (!els.length || reduced) return;
    const run = (el) => {
      const final = el.textContent;
      const m = final.match(/^(\D*?)(\d[\d,]*)(.*)$/s);
      if (!m) return;
      const [, pre, digits, post] = m;
      const target = parseInt(digits.replace(/,/g, ''), 10);
      const commas = digits.includes(',');
      const fmt = (v) => (commas ? Math.round(v).toLocaleString('en-US') : String(Math.round(v)));
      el.style.minWidth = `${el.getBoundingClientRect().width}px`;
      el.style.display = 'inline-block';
      const t0 = performance.now();
      const tick = (now) => {
        const p = Math.min(1, (now - t0) / 1900);
        el.textContent = pre + fmt(target * (1 - Math.pow(1 - p, 3))) + post;
        if (p < 1) requestAnimationFrame(tick);
        else el.textContent = final;
      };
      requestAnimationFrame(tick);
    };
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        run(e.target);
        io.unobserve(e.target);
      }
    }, { threshold: 0.5 });
    els.forEach((el) => io.observe(el));
  }

  /* Backgrounds that drift slower than the page. Only those in view move, only while the page
     scrolls, one frame per scroll at most; nothing runs between scrolls. Left still on a
     low-power machine. */
  function parallax() {
    if (reduced || lowPower) return;
    const items = $$('[data-parallax]').map((el) => ({
      el,
      amount: (parseFloat(el.dataset.parallax) || 0.12) * 100,
      atTop: !!el.closest('.hero, .page-hero'),
      box: el.parentElement,
      on: false,
    }));
    if (!items.length) return;
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        const it = items.find((x) => x.box === e.target);
        if (it) it.on = e.isIntersecting;
      }
      schedule();
    });
    items.forEach((it) => io.observe(it.box));
    let queued = false;
    const update = () => {
      queued = false;
      const vh = window.innerHeight;
      for (const it of items) {
        if (!it.on) continue;
        const r = it.box.getBoundingClientRect();
        // 0 where the effect starts, 1 where it ends: from the top of the page for a hero,
        // from entering the viewport for a band further down.
        const p = it.atTop ? Math.min(1, Math.max(0, -r.top / r.height)) : Math.min(1, Math.max(0, (vh - r.top) / (vh + r.height)));
        const y = it.atTop ? p * it.amount : -it.amount / 2 + p * it.amount;
        // `translate` adds to the background's own transform (its scale) instead of replacing it.
        it.el.style.translate = `0 ${y.toFixed(2)}%`;
      }
    };
    const schedule = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    schedule();
  }

  /* A machine that cannot keep up is treated as low-power from then on, whatever its cores
     said: if, a moment after the page is ready, frames come slower than about forty a second,
     the looping decoration stops (CSS .low-power, and the dust checks the class). */
  function frameWatch() {
    if (reduced || lowPower) return;
    const gaps = [];
    let last = 0;
    const tick = (now) => {
      if (d.hidden) return;
      if (last) gaps.push(now - last);
      last = now;
      if (gaps.length < 90) { requestAnimationFrame(tick); return; }
      const sorted = [...gaps].sort((a, b) => a - b);
      const slow = gaps.filter((g) => g > 40).length / gaps.length;
      if (sorted[gaps.length >> 1] > 24 || slow > 0.25) html.classList.add('low-power');
    };
    pageReady.then(() => setTimeout(() => requestAnimationFrame(tick), 1200));
  }

  /* Decoration that moves on and on (rings, orbits, the molecule, the ticker, the map's pings)
     stops while its section is off screen, and when the tab is hidden: the browser then has
     nothing to draw for it. */
  function pauseOffscreen() {
    const boxes = $$('main > section, main > .ticker, .ticker, .band');
    if (!boxes.length || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) e.target.classList.toggle('is-off', !e.isIntersecting);
    }, { rootMargin: '120px 0px' });
    boxes.forEach((b) => io.observe(b));
    // A page left open with nobody at it goes still after a while (html.is-idle pauses every
    // loop, the dust included) and wakes at the first move, scroll or key.
    let timer = 0;
    const wake = () => {
      clearTimeout(timer);
      if (html.classList.contains('is-idle')) {
        html.classList.remove('is-idle');
        d.dispatchEvent(new Event('prince:wake'));
      }
      timer = setTimeout(() => html.classList.add('is-idle'), 20000);
    };
    for (const type of ['pointermove', 'pointerdown', 'scroll', 'keydown', 'touchstart', 'wheel']) {
      window.addEventListener(type, wake, { passive: true });
    }
    wake();
  }

  // index.html's 3D card tilt, with a glare that follows the pointer.
  function tilt() {
    if (!finePointer || reduced || lowPower) return;
    for (const card of $$('.tilt')) {
      card.addEventListener('pointermove', (e) => {
        const r = card.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5;
        const y = (e.clientY - r.top) / r.height - 0.5;
        card.classList.add('is-tilting');
        card.style.transform = `perspective(800px) rotateY(${x * 10}deg) rotateX(${-y * 8}deg) translateY(-6px)`;
        card.style.setProperty('--mx', `${((x + 0.5) * 100).toFixed(1)}%`);
        card.style.setProperty('--my', `${((y + 0.5) * 100).toFixed(1)}%`);
      });
      card.addEventListener('pointerleave', () => {
        card.classList.remove('is-tilting');
        card.style.transform = '';
      });
    }
  }

  /* index.html's typewriter title. The words are in the HTML for crawlers and for
     visitors without JavaScript; here they are only revealed one letter at a time.
     No caret: the client asked for no blinking bar at the end of the title. */
  SCENES.typewriter = (el) => {
    const ready = () => el.classList.add('tw-ready');
    if (reduced) { ready(); return; }
    try {
      const label = el.textContent.replace(/\s+/g, ' ').trim();
      const chars = [];
      const split = (node) => {
        for (const child of Array.from(node.childNodes)) {
          if (child.nodeType === Node.TEXT_NODE) {
            const frag = d.createDocumentFragment();
            for (const ch of child.textContent) {
              const span = d.createElement('span');
              span.className = 'tw-char';
              span.setAttribute('aria-hidden', 'true');
              span.textContent = ch;
              frag.append(span);
              chars.push(span);
            }
            child.replaceWith(frag);
          } else if (child.nodeType === Node.ELEMENT_NODE) {
            split(child);
          }
        }
      };
      split(el);
      el.setAttribute('aria-label', label);
      el.classList.add('tw-on');
      pageReady.then(() => {
        let i = 0;
        const step = () => {
          if (i >= chars.length) return;
          chars[i].classList.add('on');
          i += 1;
          setTimeout(step, chars[i - 1].textContent === ' ' ? 30 : 62);
        };
        setTimeout(step, 350);
      });
    } finally {
      ready();
    }
  };

  // Global Presence: the arcs draw out from Singapore and the markets light up once the
  // map is a third of the way into view. The drawing itself is CSS (pathLength="1").
  SCENES.worldMap = (wrap) => {
    if (reduced || !('IntersectionObserver' in window)) { wrap.classList.add('map-on'); return; }
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      wrap.classList.add('map-on');
      io.disconnect();
    }, { threshold: 0.3 });
    io.observe(wrap);
  };

  // Ester technologies: the sticky stage follows whichever pillar holds the viewport
  // centre. Its state drives the molecule drawing; its caption names the pillar.
  SCENES.esterScene = (block) => {
    const stage = $('.ester-stage', block);
    const caption = $('.ester-caption', block);
    const pillars = $$('.ep', block);
    if (!stage || !caption || !pillars.length) return;
    const retrigger = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };
    const activate = (pillar) => {
      if (pillar.classList.contains('is-active')) return;
      pillars.forEach((p) => p.classList.toggle('is-active', p === pillar));
      stage.dataset.state = pillar.dataset.state;
      $('.ester-caption-num', caption).textContent = String(pillars.indexOf(pillar) + 1).padStart(2, '0');
      $('.ester-caption-text', caption).textContent = $('h3', pillar).textContent;
      if (!reduced) { retrigger(caption, 'swap'); retrigger(stage, 'pulse'); }
    };
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) activate(e.target);
    }, { rootMargin: '-45% 0px -45% 0px' });
    pillars.forEach((p) => io.observe(p));
    activate(pillars[0]);
  };

  // Products: the category chip of the section in view goes solid gold.
  SCENES.catNav = (nav) => {
    const links = $$('a[href^="#"]', nav);
    const sections = links.map((a) => d.getElementById(a.getAttribute('href').slice(1))).filter(Boolean);
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        links.forEach((a) => a.classList.toggle('is-active', a.getAttribute('href') === `#${e.target.id}`));
      }
    }, { rootMargin: '-40% 0px -55% 0px' });
    sections.forEach((s) => io.observe(s));
  };

  /* Passenger Car: what does your car need? A car typed in, by make or a model of it, lists the
     products whose specifications in the product document name that make, with the
     specification and the product's category. The data is in the page (build-catalogue.js). */
  SCENES.carFinder = (form) => {
    const sec = form.closest('section');
    const data = JSON.parse($('#car-finder', sec).textContent);
    const input = $('input', form);
    const table = $('.finder-table', sec);
    const body = $('tbody', table);
    const status = $('.finder-status', sec);
    const fold = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const has = (q, w) => ` ${q} `.includes(` ${fold(w)} `);
    const makes = Object.keys(data.makes);
    // The make a query names (by name or another name for it, the longest that fits), and the
    // model of it; a model alone names its make.
    const find = (q) => {
      let make = null;
      for (const m of makes) {
        for (const w of [m, ...data.makes[m].aliases]) if (has(q, w) && (!make || w.length > make.len)) make = { name: m, len: w.length };
      }
      let model = null;
      for (const m of make ? [make.name] : makes) {
        for (const x of data.makes[m].models) if (has(q, x) && (!model || x.length > model.name.length)) model = { make: m, name: x };
      }
      if (make) return { make: make.name, model: model ? model.name : '' };
      return model ? { make: model.make, model: model.name } : null;
    };
    const cell = (tag, ...kids) => { const c = d.createElement(tag); c.append(...kids); return c; };
    const link = (text, href) => { const a = d.createElement('a'); a.href = href; a.textContent = text; return a; };
    const show = () => {
      const q = fold(input.value);
      body.replaceChildren();
      if (!q) { table.hidden = true; status.hidden = true; return; }
      const hit = find(q);
      status.hidden = false;
      if (!hit) {
        table.hidden = true;
        status.textContent = 'That make is not named in our product documents yet. Try the make alone (Toyota, BMW, Honda), or ask our team.';
        return;
      }
      const car = hit.model ? `${hit.make} ${hit.model}` : hit.make;
      status.textContent = `Recommended for ${car}`;
      for (const [at, why] of data.makes[hit.make].hits) {
        const [name, href, ti] = data.products[at];
        const [type, typeHref] = data.types[ti];
        const first = cell('td', cell('strong', car), cell('small', why));
        body.append(cell('tr', first, cell('td', link(name, href)), cell('td', link(type, typeHref))));
      }
      table.hidden = false;
    };
    let timer = 0;
    input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(show, 120); });
    for (const b of $$('.finder-make', sec)) {
      b.addEventListener('click', () => { input.value = b.dataset.make; show(); input.focus({ preventScroll: true }); });
    }
  };

  // Gold dust rising through the hero, as in index.html, on one canvas.
  /* The dust is drawn from one glowing dot painted once, not a canvas shadow per dot per frame
     (the shadow blur was what kept slower machines busy). It moves at 30 frames a second, only
     while the hero is on screen and the tab is in front, at the screen's plain resolution, and
     not at all on a low-power machine. */
  SCENES.particles = (canvas) => {
    if (reduced || lowPower) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const sprite = d.createElement('canvas');
    sprite.width = sprite.height = 32;
    const s = sprite.getContext('2d');
    const glow = s.createRadialGradient(16, 16, 0, 16, 16, 16);
    glow.addColorStop(0, 'rgba(255, 236, 140, 1)');
    glow.addColorStop(0.25, 'rgba(255, 215, 0, .9)');
    glow.addColorStop(1, 'rgba(255, 200, 0, 0)');
    s.fillStyle = glow;
    s.fillRect(0, 0, 32, 32);
    let w = 0, h = 0;
    const resize = () => {
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = w; canvas.height = h;
    };
    resize();
    window.addEventListener('resize', resize);
    const spawn = (anywhere) => ({
      x: Math.random() * w,
      y: anywhere ? Math.random() * h : h + 10,
      r: Math.random() * 2.2 + 0.6,
      vy: -(Math.random() * 0.9 + 0.24),
      vx: (Math.random() - 0.5) * 0.36,
      a: Math.random() * 0.5 + 0.2,
      t: Math.random() * Math.PI * 2,
    });
    const dots = Array.from({ length: Math.round(Math.min(40, w / 32)) }, () => spawn(true));
    let inView = false;
    let running = false;
    let last = 0;
    const frame = (now) => {
      if (!inView || d.hidden || html.classList.contains('low-power') || html.classList.contains('is-idle')) { running = false; return; }
      requestAnimationFrame(frame);
      if (now - last < 33) return;
      last = now;
      ctx.clearRect(0, 0, w, h);
      for (const p of dots) {
        p.x += p.vx; p.y += p.vy; p.t += 0.04;
        if (p.y < -12) Object.assign(p, spawn(false));
        ctx.globalAlpha = Math.max(0, p.a * (0.55 + 0.45 * Math.sin(p.t)) * Math.min(1, p.y / (h * 0.25)));
        const size = p.r * 7;
        ctx.drawImage(sprite, p.x - size / 2, p.y - size / 2, size, size);
      }
      ctx.globalAlpha = 1;
    };
    const start = () => { if (!running && inView && !d.hidden && !html.classList.contains('is-idle')) { running = true; requestAnimationFrame(frame); } };
    d.addEventListener('prince:wake', start);
    new IntersectionObserver(([e]) => { inView = e.isIntersecting; start(); }).observe(canvas);
    d.addEventListener('visibilitychange', start);
  };

  /* Enquiry and application forms. The browser's own validation runs first: the submit
     event only fires once every required field is filled. With an endpoint the form posts
     there; without one it writes a link to a mail draft holding every filled field into
     the status line and follows it, so the link stays there if no mail app answers.
     Without JavaScript the form's own mailto: action does the same, more plainly. */
  function forms() {
    for (const form of $$('form[data-enquiry]')) {
      const status = $('.form-status', form);
      const button = $('[type="submit"]', form);
      const say = (...parts) => { if (status) status.replaceChildren(...parts); };
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (SITE.formEndpoint) {
          say('Sending…');
          if (button) button.disabled = true;
          try {
            const res = await fetch(SITE.formEndpoint, { method: 'POST', headers: { Accept: 'application/json' }, body: new FormData(form) });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            form.reset();
            say('Thank you. Your message has been sent.');
          } catch (err) {
            say(`Sorry, the message could not be sent. Please email ${SITE.email}.`);
          } finally {
            if (button) button.disabled = false;
          }
          return;
        }
        const body = Array.from(new FormData(form))
          .map(([name, value]) => [name, String(value).trim()])
          .filter(([, value]) => value)
          .map(([name, value]) => `${name}: ${value}`)
          .join('\r\n');
        const subject = form.dataset.subject || 'Website enquiry';
        const draft = d.createElement('a');
        draft.href = `mailto:${SITE.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
        draft.textContent = 'open the draft';
        say('Your email app is opening with the message ready to send. If nothing happens, ', draft, ` or write to ${SITE.email}.`);
        draft.click();
      });
    }
  }

  // A product page: each size button puts its pack in view.
  function packSizes() {
    const main = $('.pd-main');
    const thumbs = $$('.pd-thumb');
    if (!main || !thumbs.length) return;
    for (const thumb of thumbs) {
      thumb.addEventListener('click', () => {
        main.removeAttribute('width');
        main.removeAttribute('height');
        main.src = thumb.dataset.src;
        for (const t of thumbs) {
          t.classList.toggle('is-active', t === thumb);
          t.setAttribute('aria-pressed', String(t === thumb));
        }
      });
    }
  }

  /* Galleries. An event's card, or a photograph from the event, opens its photographs in a card
     over the page, one at a time: the arrows, the arrow keys and a swipe move through them, the
     strip below jumps to one, and Escape, the close button or the dark around the card closes
     it, giving focus back to what opened it. The list of photographs and what each one shows
     are in the page, as JSON written by tools/build-racing.py; without this script the same
     link simply opens the photograph. */
  function galleries() {
    const data = $('#galleries');
    if (!data || !$('[data-gallery]')) return;
    const { base, galleries: sets } = JSON.parse(data.textContent);
    const pad = (n) => String(n).padStart(2, '0');
    const srcOf = (id, num) => `${base}${id}/${pad(num)}.webp`;
    const abs = (url) => new URL(url, location.href).href;
    const PATHS = { prev: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', close: 'M6 6l12 12M18 6 6 18' };
    const icon = (name) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${PATHS[name]}"/></svg>`;

    const lb = d.createElement('div');
    lb.className = 'lb';
    lb.hidden = true;
    lb.setAttribute('role', 'dialog');
    lb.setAttribute('aria-modal', 'true');
    lb.setAttribute('aria-labelledby', 'lb-title');
    lb.innerHTML = `<div class="lb-backdrop"></div><div class="lb-card">`
      + `<div class="lb-head"><div class="lb-heading"><p class="lb-kind"></p><h2 class="lb-title" id="lb-title"></h2></div>`
      + `<p class="lb-count" aria-hidden="true"></p><button type="button" class="lb-close" aria-label="Close the gallery">${icon('close')}</button></div>`
      + `<div class="lb-stage"><img class="lb-img" alt=""><button type="button" class="lb-nav lb-prev" aria-label="Previous photograph">${icon('prev')}</button>`
      + `<button type="button" class="lb-nav lb-next" aria-label="Next photograph">${icon('next')}</button></div>`
      + `<p class="lb-cap"></p><ol class="lb-strip" aria-label="Photographs"></ol><p class="sr-only" aria-live="polite"></p></div>`;
    d.body.append(lb);
    const [kind, title, count, stage, img, cap, strip, live] = ['.lb-kind', '.lb-title', '.lb-count', '.lb-stage', '.lb-img', '.lb-cap', '.lb-strip', '[aria-live]'].map((s) => $(s, lb));

    let id = '';
    let set = null;
    let index = 0;
    let opener = null;
    let shut = [];
    let token = 0;

    const show = (i, dir) => {
      const n = set.photos.length;
      index = (i + n) % n;
      const [num, w, h, alt, words] = set.photos[index];
      const at = d.createElement('b');
      at.textContent = pad(index + 1);
      count.replaceChildren(at, ` / ${pad(n)}`);
      cap.textContent = words || '';
      live.textContent = `Photograph ${index + 1} of ${n}: ${alt}`;
      $$('.lb-thumb', strip).forEach((b, k) => {
        b.setAttribute('aria-current', String(k === index));
        if (k === index) strip.scrollTo({ left: b.parentNode.offsetLeft - (strip.clientWidth - b.offsetWidth) / 2, behavior: reduced ? 'auto' : 'smooth' });
      });
      // The photograph changes once the next one is ready, sliding in from the side it comes from.
      const mine = ++token;
      const next = new Image();
      next.src = srcOf(id, num);
      const slow = setTimeout(() => { if (mine === token) stage.classList.add('is-loading'); }, 180);
      const swap = () => {
        if (mine !== token) return;
        clearTimeout(slow);
        stage.classList.remove('is-loading');
        img.style.transition = 'none';
        img.style.opacity = '0';
        img.style.transform = dir && !reduced ? `translateX(${dir * 28}px)` : '';
        img.width = w;
        img.height = h;
        img.alt = alt;
        img.src = next.src;
        void img.offsetWidth;
        img.style.transition = '';
        img.style.opacity = '';
        img.style.transform = '';
      };
      (next.decode ? next.decode() : Promise.resolve()).then(swap, swap);
      for (const k of [index + 1, index - 1]) new Image().src = srcOf(id, set.photos[(k + n) % n][0]);
    };

    const open = (gallery, start, from) => {
      id = gallery;
      set = sets[gallery];
      opener = from;
      kind.textContent = set.country;
      title.textContent = set.title;
      strip.replaceChildren(...set.photos.map(([num], k) => {
        const li = d.createElement('li');
        const b = d.createElement('button');
        b.type = 'button';
        b.className = 'lb-thumb';
        b.setAttribute('aria-label', `Photograph ${k + 1}`);
        const thumb = new Image(180, 120);
        thumb.alt = '';
        thumb.decoding = 'async';
        thumb.src = `${base}${gallery}/${pad(num)}-t.webp`;
        b.append(thumb);
        b.addEventListener('click', () => { if (k !== index) show(k, k > index ? 1 : -1); });
        li.append(b);
        return li;
      }));
      // Everything behind the card is out of reach until it closes.
      shut = Array.from(d.body.children).filter((el) => el !== lb && !el.inert && el.tagName !== 'SCRIPT');
      for (const el of shut) el.inert = true;
      html.classList.add('lb-open');
      img.removeAttribute('src');
      lb.hidden = false;
      show(start, 0);
      requestAnimationFrame(() => requestAnimationFrame(() => lb.classList.add('is-open')));
      $('.lb-next', lb).focus({ preventScroll: true });
    };

    const close = () => {
      if (lb.hidden || !set) return;
      token += 1;
      set = null;
      lb.classList.remove('is-open');
      for (const el of shut) el.inert = false;
      shut = [];
      if (opener && opener.isConnected) opener.focus({ preventScroll: true });
      setTimeout(() => {
        if (set) return;
        lb.hidden = true;
        html.classList.remove('lb-open');
      }, reduced ? 0 : 360);
    };

    $('.lb-prev', lb).addEventListener('click', () => show(index - 1, -1));
    $('.lb-next', lb).addEventListener('click', () => show(index + 1, 1));
    $('.lb-close', lb).addEventListener('click', close);
    $('.lb-backdrop', lb).addEventListener('click', close);
    d.addEventListener('keydown', (e) => {
      if (!set) return;
      const moves = { ArrowRight: [index + 1, 1], ArrowLeft: [index - 1, -1], Home: [0, -1], End: [set.photos.length - 1, 1] };
      if (e.key === 'Escape') close();
      else if (moves[e.key]) show(...moves[e.key]);
      else return;
      e.preventDefault();
    });
    let sx = 0;
    let sy = 0;
    let swiping = false;
    stage.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') { swiping = true; sx = e.clientX; sy = e.clientY; } });
    stage.addEventListener('pointercancel', () => { swiping = false; });
    stage.addEventListener('pointerup', (e) => {
      if (!swiping) return;
      swiping = false;
      const dx = e.clientX - sx;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(e.clientY - sy) * 1.4) show(index + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
    });

    d.addEventListener('click', (e) => {
      const from = e.target.closest('[data-gallery]');
      if (!from || !sets[from.dataset.gallery] || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      const gallery = from.dataset.gallery;
      const href = from.getAttribute('href');
      const at = href ? sets[gallery].photos.findIndex(([num]) => abs(srcOf(gallery, num)) === abs(href)) : 0;
      open(gallery, Math.max(0, at), from);
    });
  }

  // An enquiry sent from a product page names the product in the form.
  function enquiryFromProduct() {
    const product = new URLSearchParams(location.search).get('product');
    const form = $('form[data-enquiry]');
    if (!product || !form) return;
    const type = $('select', form);
    const option = type && Array.from(type.options).find((o) => /product/i.test(o.text));
    if (option) type.value = option.value;
    const message = $('textarea', form);
    if (message && !message.value) message.value = `Enquiry about ${product}: `;
  }

  /* FAQ: a link to a question opens it. The search, shown only when this runs, keeps the
     questions whose question or answer holds every word typed, hides the categories left
     empty, and says how many match or that none do. */
  function faq() {
    const items = $$('details.faq-item');
    if (!items.length) return;
    const openFromHash = () => {
      const target = location.hash.length > 1 && d.getElementById(decodeURIComponent(location.hash.slice(1)));
      if (!target || !target.matches('details.faq-item')) return;
      // Reveal its list at once: a list still rising into place would carry the question
      // up under the header after the scroll.
      const list = target.closest('.rv');
      if (list && !list.classList.contains('vis')) {
        list.style.transition = 'none';
        list.classList.add('vis');
        void list.offsetWidth;
        list.style.transition = '';
      }
      target.hidden = false;
      target.open = true;
      target.scrollIntoView({ block: 'start' });
    };
    openFromHash();
    window.addEventListener('hashchange', openFromHash);

    const input = $('#faq-search');
    if (!input) return;
    const cats = $$('.faq-cat');
    const empty = $('.faq-empty');
    const status = $('#faq-results');
    const text = new Map(items.map((item) => [item, item.textContent.toLowerCase().replace(/\s+/g, ' ')]));
    const apply = () => {
      const words = input.value.toLowerCase().split(/\s+/).filter(Boolean);
      let shown = 0;
      for (const item of items) {
        const hit = words.every((w) => text.get(item).includes(w));
        item.hidden = !hit;
        if (hit) shown += 1;
      }
      for (const cat of cats) cat.hidden = !cat.querySelector('details.faq-item:not([hidden])');
      if (empty) empty.hidden = shown > 0;
      if (status) status.textContent = words.length ? `${shown} ${shown === 1 ? 'question matches' : 'questions match'}` : '';
    };
    let timer = 0;
    input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(apply, 120); });
    input.hidden = false;
  }

  /* A link to a section of another page (/products/#marine) lands on that section. Left alone,
     the browser glides there (scroll-behavior: smooth) while the page is still loading, and the
     glide can end half way. So the jump is made here, then made again when the page has loaded
     and when the fonts are in, as both can move the section. It stops for good once the visitor scrolls, and it leaves a page they come
     back to alone: the browser returns them to the place they had reached. */
  function landOnSection() {
    const target = location.hash.length > 1 && d.getElementById(decodeURIComponent(location.hash.slice(1)));
    const visit = performance.getEntriesByType('navigation')[0];
    if (!target || (visit && visit.type !== 'navigate')) return;
    let ours = true;
    const theirs = () => { ours = false; };
    for (const type of ['wheel', 'touchmove', 'keydown', 'pointerdown']) window.addEventListener(type, theirs, { once: true, passive: true });
    const land = () => { if (ours) target.scrollIntoView({ behavior: 'instant', block: 'start' }); };
    land();
    window.addEventListener('load', () => requestAnimationFrame(land), { once: true });
    fontsReady.then(() => requestAnimationFrame(land));
  }

  function scenes() {
    for (const el of $$('[data-scene]')) {
      const scene = SCENES[el.dataset.scene];
      if (!scene) continue;
      try { scene(el); } catch (err) { console.error(`[prince] scene ${el.dataset.scene}:`, err); }
    }
  }

  function safely(fn) {
    try { fn(); } catch (err) { console.error(`[prince] ${fn.name}:`, err); }
  }

  function init() {
    [fileLinks, noOrphans, loaderOnce, navbar, progress, cursor, sideDots, backToTop, reveals, splitTitles, counters, parallax, pauseOffscreen, frameWatch, tilt, forms, enquiryFromProduct, packSizes, galleries, faq, scenes]
      .forEach(safely);
    html.classList.add('motion-ready');
    safely(landOnSection);
  }

  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', init);
  else init();
})();
