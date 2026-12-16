// Nothing cut off at an edge (the client, December 2026: pictures "cropped, cut by edges").
//   - On a phone, 360 and 390px wide, no text runs past the side of the screen, except inside
//     a strip made to scroll sideways (the category and FAQ chips).
//   - Every pack shows whole, never cropped by its box or cut by an edge: the FS1 pair on Home,
//     Technology and P-9 ESTER, and the FS1 and FSR packs of P-9 ESTER's series cards.
//   - Home's motorsport photograph keeps the whole car in view on a laptop, a wide screen and a
//     phone; each category banner keeps its vehicle or plant in view on a laptop and a wide
//     screen, as does the truck on Become a Distributor (a phone shows only the middle of
//     every banner). The cards the client asked to change (2026-12-14), the M5, the PRINCE BMW
//     and the speedboat, show their subject whole on Home and the Products page, phone too, and
//     Home's P-9 card keeps the front of the Aston Martin clear of its edge, and Our Company's
//     AirAsia card the whole A320, nose to tail.
async (page, base = 'http://127.0.0.1:8765', paths = null) => {
  const PAGES = paths || ['/', '/company/', '/company/airasia/', '/company/china-lubricant-expo-2017/', '/technology/',
    '/technology/p-9-ester/', '/technology/p-10-ester/', '/motorsport/', '/become-a-distributor/', '/contact/', '/faq/',
    '/products/', '/products/passenger-car/', '/products/competition/', '/products/commercial-vehicle/',
    '/products/powersports/', '/products/industrial/', '/products/marine/',
    '/products/passenger-car/passenger-car-engine-oils/', '/products/competition/racing-engine-oils/',
    '/products/passenger-car/fs1-0w-30/', '/products/marine/marino-air-compressor-ac3/'];
  const PACKS = [['/', 'products/fs1-4l-5w-30.webp'], ['/', 'products/fs1-mid-sap-4l-0w-30.webp'],
    ['/technology/', 'products/fs1-4l-5w-30.webp'], ['/technology/', 'products/fs1-mid-sap-4l-0w-30.webp'],
    ['/technology/p-9-ester/', 'products/fs1-4l-5w-30.webp'], ['/technology/p-9-ester/', 'products/fs1-mid-sap-4l-0w-30.webp'],
    ['/technology/p-9-ester/', 'products/fs1-4l-5w-30.webp'], ['/technology/p-9-ester/', 'products/fsr-gt-extreme-1l-10w-60.webp']];
  // [page, photograph, the subject as fractions of the photograph (left, top, right, bottom), phone too].
  // A banner shows a band of its photograph: on a wide screen the band of a 16:9 photograph is under
  // 60% of its height, of a square one a third. So a subject is what must stay in view: the square
  // truck may lose its wheels and the bike its front tyre's foot. The GP3 car at Spa, the M5 and
  // the speedboat stay whole.
  const SUBJECTS = [['/', 'photo/gp3-panel.webp', [0.03, 0.31, 0.97, 0.69], true],
    ['/products/passenger-car/', 'photo/cat-passenger-car.webp', [0.118, 0.245, 0.845, 0.745], false],
    ['/products/competition/', 'photo/cat-competition.webp', [0.36, 0.49, 0.74, 0.74], false],
    ['/products/commercial-vehicle/', 'photo/cat-commercial-vehicle.webp', [0.08, 0.36, 0.95, 0.66], false],
    ['/products/powersports/', 'photo/cat-powersports.webp', [0.10, 0.14, 0.60, 0.72], false],
    ['/products/industrial/', 'photo/cat-industrial.webp', [0.05, 0.16, 0.95, 0.48], false],
    ['/products/marine/', 'photo/cat-marine.webp', [0.03, 0.368, 0.972, 0.70], false],
    ['/become-a-distributor/', 'photo/cat-commercial-vehicle.webp', [0.06, 0.33, 0.95, 0.72], false],
    // The cards: an <img> cover-fitted at its object-position. The Aston's rear fades into P-9's
    // dark side, so only its front counts, from the front wheel on.
    ['/', 'photo/aston.webp', [0.31, 0.295, 0.848, 0.755], false],
    ['/company/', 'photo/airasia-a320.webp', [0.02, 0.25, 0.985, 0.67], true],
    ['/', 'photo/cat-passenger-car-card.webp', [0.064, 0.245, 0.937, 0.745], true],
    ['/', 'photo/cat-competition-card.webp', [0.18, 0.2, 0.82, 0.71], true],
    ['/', 'photo/cat-marine-card.webp', [0.03, 0.322, 0.972, 0.694], true],
    ['/products/', 'photo/cat-passenger-car-card.webp', [0.064, 0.245, 0.937, 0.745], true],
    ['/products/', 'photo/cat-competition-card.webp', [0.17, 0.19, 0.83, 0.72], true],
    ['/products/', 'photo/cat-marine-card.webp', [0.03, 0.322, 0.972, 0.694], true]];
  const PHONES = [[360, 800], [390, 844]];
  const SCREENS = [[1366, 768], [1920, 1080], [390, 844]];
  const browser = page.context().browser();
  const out = { pass: true, text: {}, packs: {}, subjects: {} };

  const open = async (path, [w, h]) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: w < 900, hasTouch: w < 900, reducedMotion: 'reduce' });
    await ctx.addInitScript(() => sessionStorage.setItem('pl-seen', '1'));
    const p = await ctx.newPage();
    await p.goto(base + path, { waitUntil: 'load' });
    await p.evaluate(async () => {
      document.querySelectorAll('img[loading="lazy"]').forEach((i) => { i.loading = 'eager'; });
      await document.fonts.ready;
    });
    await p.waitForTimeout(300);
    return [ctx, p];
  };

  for (const size of PHONES) {
    for (const path of PAGES) {
      const [ctx, p] = await open(path, size);
      const bad = await p.evaluate(() => {
        const W = document.documentElement.clientWidth;
        const scrolls = (el) => {
          for (let a = el.parentElement; a; a = a.parentElement) if (/auto|scroll/.test(getComputedStyle(a).overflowX)) return true;
          return false;
        };
        const found = [];
        for (const el of document.querySelectorAll('h1, h2, h3, h4, p, li, a, span, div, summary, label')) {
          if (![...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim())) continue;
          if (el.closest('[aria-hidden="true"], .ticker, .sr-only, #mob-menu, .skip-link, [hidden]')) continue;
          if (!el.checkVisibility({ checkVisibilityCSS: true, checkOpacity: false }) || scrolls(el)) continue;
          // Its own words only: the words for screen readers inside a link (.sr-only) are cut to a
          // pixel on screen, but a range over the whole link would measure them at full length.
          const own = [...el.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim());
          const rects = own.flatMap((n) => { const range = document.createRange(); range.selectNode(n); return [...range.getClientRects()]; });
          for (const r of rects) {
            if (r.width && (r.right > W + 1 || r.left < -1)) {
              found.push(`${el.tagName.toLowerCase()} ${Math.round(r.left)}..${Math.round(r.right)}: ${el.textContent.trim().slice(0, 40)}`);
              break;
            }
          }
        }
        return found.slice(0, 5);
      });
      if (bad.length) { out.pass = false; out.text[`${size[0]} ${path}`] = bad; }
      await ctx.close();
    }
  }

  for (const size of SCREENS) {
    for (const [path, src] of PACKS) {
      const [ctx, p] = await open(path, size);
      const r = await p.evaluate((src) => {
        const img = [...document.images].find((i) => (i.currentSrc || i.src).endsWith(src));
        if (!img) return 'missing';
        const a = img.getBoundingClientRect();
        // contained in its box, or drawn at its own shape (so nothing of it is cropped)
        const fit = getComputedStyle(img).objectFit;
        const shape = (a.width / a.height) / (img.naturalWidth / img.naturalHeight);
        if (!/contain|scale-down/.test(fit) && Math.abs(shape - 1) > 0.02) return `cropped (${fit})`;
        for (let box = img.parentElement; box && box !== document.body; box = box.parentElement) {
          if (getComputedStyle(box).overflow === 'visible') continue;
          const b = box.getBoundingClientRect();
          if (a.left < b.left - 1 || a.right > b.right + 1 || a.top < b.top - 1 || a.bottom > b.bottom + 1) return 'cut by its box';
        }
        return 'ok';
      }, src);
      if (r !== 'ok') { out.pass = false; out.packs[`${size[0]} ${path} ${src}`] = r; }
      await ctx.close();
    }
    for (const [path, src, subject, phone] of SUBJECTS) {
      if (size[0] < 900 && !phone) continue;
      const [ctx, p] = await open(path, size);
      // The part of the photograph on screen, as fractions of it: cover-fitted at its background
      // position (or an <img> at its object-position), inside its own box cut by every ancestor
      // that clips.
      const seen = await p.evaluate(async (src) => {
        const img = [...document.querySelectorAll('img')].find((e) => (e.getAttribute('src') || '').endsWith(src));
        const el = img || [...document.querySelectorAll('body *')].find((e) => getComputedStyle(e).backgroundImage.includes(src));
        if (!el) return null;
        const st = getComputedStyle(el);
        const im = img || new Image();
        if (!img) im.src = st.backgroundImage.match(/url\("?(.*?)"?\)/)[1];
        await im.decode();
        const [px, py] = img ? st.objectPosition.split(' ').map(parseFloat) : [parseFloat(st.backgroundPositionX), parseFloat(st.backgroundPositionY)];
        const r = el.getBoundingClientRect();
        const s = Math.max(r.width / im.naturalWidth, r.height / im.naturalHeight);
        const dw = im.naturalWidth * s;
        const dh = im.naturalHeight * s;
        const dx = r.left + (r.width - dw) * px / 100;
        const dy = r.top + (r.height - dh) * py / 100;
        const c = { l: r.left, t: r.top, r: r.right, b: r.bottom };
        for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
          const as = getComputedStyle(a);
          const q = a.getBoundingClientRect();
          if (as.overflowX !== 'visible') { c.l = Math.max(c.l, q.left); c.r = Math.min(c.r, q.right); }
          if (as.overflowY !== 'visible') { c.t = Math.max(c.t, q.top); c.b = Math.min(c.b, q.bottom); }
        }
        return [(c.l - dx) / dw, (c.t - dy) / dh, (c.r - dx) / dw, (c.b - dy) / dh].map((v) => +v.toFixed(3));
      }, src);
      const whole = seen && seen[0] <= subject[0] + 0.005 && seen[1] <= subject[1] + 0.005 &&
        seen[2] >= subject[2] - 0.005 && seen[3] >= subject[3] - 0.005;
      if (!whole) { out.pass = false; out.subjects[`${size[0]} ${path} ${src}`] = { seen, subject }; }
      await ctx.close();
    }
  }
  return out;
}
