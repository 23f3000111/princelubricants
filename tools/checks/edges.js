// Nothing cut off at an edge (the client, December 2026: pictures "cropped, cut by edges").
//   - On a phone, 360 and 390px wide, no text runs past the side of the screen, except inside
//     a strip made to scroll sideways (the category and FAQ chips).
//   - The pack photographs show every pack whole: the racing line-up on Home and Products,
//     the FS1 and FSR packs on P-9 ESTER (contained in their box, the box not cut).
//   - Home's motorsport photograph keeps the whole car in view on a laptop, a wide screen and a
//     phone; the Competition banner keeps its car whole on a laptop and a wide screen (a phone
//     shows only the middle of every banner).
async (page, base = 'http://127.0.0.1:8765', paths = null) => {
  const PAGES = paths || ['/', '/company/', '/company/airasia/', '/company/china-lubricant-expo-2017/', '/technology/',
    '/technology/p-9-ester/', '/technology/p-10-ester/', '/motorsport/', '/become-a-distributor/', '/contact/', '/faq/',
    '/products/', '/products/passenger-car/', '/products/competition/', '/products/commercial-vehicle/',
    '/products/powersports/', '/products/industrial/', '/products/marine/',
    '/products/passenger-car/passenger-car-engine-oils/', '/products/competition/racing-engine-oils/',
    '/products/passenger-car/fs1-0w-30/', '/products/marine/marino-air-compressor-ac3/'];
  const PACKS = [['/', 'photo/racing-range.webp'], ['/products/', 'photo/racing-range.webp'],
    ['/technology/p-9-ester/', 'products/fs1-4l-5w-30.webp'], ['/technology/p-9-ester/', 'products/fsr-4l-10w-60.webp']];
  // [page, photograph, the subject as fractions of the photograph (left, top, right, bottom), phone too]
  const SUBJECTS = [['/', 'photo/gp3-panel.webp', [0.03, 0.31, 0.97, 0.69], true],
    ['/products/competition/', 'photo/formula-pass.webp', [0.14, 0.53, 0.89, 0.80], false]];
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
          const range = document.createRange();
          range.selectNodeContents(el);
          for (const r of range.getClientRects()) {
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
        if (getComputedStyle(img).objectFit !== 'contain') return `object-fit ${getComputedStyle(img).objectFit}`;
        const a = img.getBoundingClientRect();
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
      // position, inside its own box cut by every ancestor that clips.
      const seen = await p.evaluate(async (src) => {
        const el = [...document.querySelectorAll('body *')].find((e) => getComputedStyle(e).backgroundImage.includes(src));
        if (!el) return null;
        const st = getComputedStyle(el);
        const im = new Image();
        im.src = st.backgroundImage.match(/url\("?(.*?)"?\)/)[1];
        await im.decode();
        const r = el.getBoundingClientRect();
        const s = Math.max(r.width / im.naturalWidth, r.height / im.naturalHeight);
        const dw = im.naturalWidth * s;
        const dh = im.naturalHeight * s;
        const dx = r.left + (r.width - dw) * parseFloat(st.backgroundPositionX) / 100;
        const dy = r.top + (r.height - dh) * parseFloat(st.backgroundPositionY) / 100;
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
      if (!whole) { out.pass = false; out.subjects[`${size[0]} ${path}`] = { seen, subject }; }
      await ctx.close();
    }
  }
  return out;
}
