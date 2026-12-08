// The racing galleries (tools/build-racing.py, site.js galleries()). On the Motorsport page:
// one card per event, titled with its Drive folder's name, its country and its sponsored car,
// with its cover in view and no count; a card opens its gallery as a dialog over the page at
// its first photograph, titled "PRINCE LUBRICANTS sponsored [car], [event], [country]"; the
// arrows, the arrow keys, a swipe and the strip move through it, wrapping at either end; the
// page behind is out of reach while it is open; Escape closes it and gives focus back to the
// card. Every photograph and thumbnail of every gallery is served. On the AirAsia page the
// livery's photograph and the three below open the launch gallery at themselves. Without
// JavaScript a card is a plain link to its first photograph. No console errors.
async (page, base = 'http://127.0.0.1:8765') => {
  const out = { pass: true };
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewportSize({ width: 1440, height: 900 });
  const state = () => page.evaluate(() => {
    const lb = document.querySelector('.lb');
    const img = lb && lb.querySelector('.lb-img');
    return {
      open: !!lb && !lb.hidden && lb.classList.contains('is-open'),
      hidden: !lb || lb.hidden,
      title: lb ? lb.querySelector('.lb-title').firstChild?.textContent : null,
      count: lb ? lb.querySelector('.lb-count').textContent.replace(/\s+/g, ' ').trim() : null,
      src: img && img.getAttribute('src') ? new URL(img.getAttribute('src'), location.href).pathname : null,
      alt: img ? img.alt : null,
      caption: lb ? lb.querySelector('.lb-cap').textContent : null,
      current: lb ? [...lb.querySelectorAll('.lb-thumb')].findIndex((b) => b.getAttribute('aria-current') === 'true') : -1,
      inert: document.querySelector('main').inert,
      locked: document.documentElement.classList.contains('lb-open'),
      focusIn: !!lb && lb.contains(document.activeElement),
      focus: document.activeElement ? document.activeElement.className : null,
    };
  });
  // A moment for the transitions, then, while a gallery is open, until its photograph is in:
  // over a slow connection (the published site) that can take a while.
  const settle = async (ms = 500) => {
    await page.waitForTimeout(ms);
    await page.waitForFunction(() => {
      const lb = document.querySelector('.lb');
      if (!lb || lb.hidden || !lb.classList.contains('is-open')) return true;
      const img = lb.querySelector('.lb-img');
      return !!img.getAttribute('src') && img.complete && !lb.querySelector('.lb-stage.is-loading');
    }, null, { timeout: 30000 }).catch(() => {});
  };

  await page.goto(`${base}/motorsport/`, { waitUntil: 'networkidle' });
  const data = await page.evaluate(() => JSON.parse(document.getElementById('galleries').textContent));
  const ids = Object.keys(data.galleries);
  // Paths from the site's root, which on GitHub Pages is the project's folder.
  const root = new URL(base).pathname.replace(/\/$/, '');
  const src = (id, n) => `${root}/assets/img/racing/${id}/${String(n).padStart(2, '0')}.webp`;

  // The cards: one per gallery, in view with their covers, counting nothing.
  await page.locator('.ev-grid').scrollIntoViewIfNeeded();
  for (const card of await page.locator('.ev-card').all()) { await card.scrollIntoViewIfNeeded(); await settle(120); }
  await settle(1200);
  await page.waitForFunction(() => [...document.querySelectorAll('.ev-img')].every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 45000 }).catch(() => {});
  const cards = await page.evaluate(() => [...document.querySelectorAll('.ev-card')].map((li) => ({
    id: li.querySelector('a').dataset.gallery,
    title: li.querySelector('.ev-title').textContent,
    country: li.querySelector('.ev-kind').textContent,
    sponsor: li.querySelector('.ev-sub').textContent,
    numbers: /\d+ (?:photographs|photos)/.test(li.textContent),
    cover: li.querySelector('.ev-img').complete && li.querySelector('.ev-img').naturalWidth > 0,
    visible: getComputedStyle(li).opacity === '1',
    alt: !!li.querySelector('.ev-img').alt,
  })));
  out.cards = {
    n: cards.length,
    wrong: cards.filter((c) => !data.galleries[c.id] || data.galleries[c.id].title !== c.title || data.galleries[c.id].country !== c.country
      || !/^PRINCE LUBRICANTS (?:sponsored|at the) /.test(c.sponsor) || c.numbers || !c.cover || !c.visible || !c.alt),
  };
  out.cards.pass = cards.length === ids.length && out.cards.wrong.length === 0 && cards.every((c, k) => c.id === ids[k]);

  // Every photograph and thumbnail is served.
  out.files = await page.evaluate(async (urls) => {
    const bad = [];
    for (const u of urls) { const r = await fetch(u, { method: 'HEAD' }); if (!r.ok || !/image\/webp/.test(r.headers.get('content-type') || '')) bad.push(u); }
    return { checked: urls.length, bad };
  }, ids.flatMap((id) => data.galleries[id].photos.flatMap(([n]) => [src(id, n), src(id, n).replace('.webp', '-t.webp')])));
  out.files.pass = out.files.bad.length === 0 && out.files.checked === 2 * ids.reduce((a, id) => a + data.galleries[id].photos.length, 0);

  // A card opens its gallery at the first photograph, over a page that is out of reach.
  const firstId = ids[0];
  const first = data.galleries[firstId];
  const n = first.photos.length;
  const pad = (k) => String(k).padStart(2, '0');
  await page.locator('.ev-card').first().locator('a').click();
  await settle(700);
  const opened = await state();
  // The arrows, the keys, the strip and a swipe, wrapping at both ends.
  await page.keyboard.press('ArrowRight'); await settle();
  const right = await state();
  await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft'); await settle();
  const wrapped = await state();
  await page.locator('.lb-next').click(); await settle();
  const button = await state();
  await page.locator('.lb-thumb').nth(4).click(); await settle();
  const strip = await state();
  await page.evaluate(() => {
    const stage = document.querySelector('.lb-stage');
    const at = (type, x) => stage.dispatchEvent(new PointerEvent(type, { pointerType: 'touch', clientX: x, clientY: 400, bubbles: true }));
    at('pointerdown', 900); at('pointerup', 600);
  });
  await settle();
  const swiped = await state();
  await page.keyboard.press('End'); await settle();
  const end = await state();
  await page.keyboard.press('Escape'); await settle(600);
  const closed = await state();
  out.open = {
    opened, right, wrapped, button, strip, swiped, end, closed,
    pass: opened.open && opened.title === first.title && opened.count === `01 / ${pad(n)}` && opened.src === src(firstId, first.photos[0][0])
      && opened.alt === first.photos[0][3] && opened.caption === first.photos[0][4] && /^PRINCE LUBRICANTS sponsored /.test(opened.caption)
      && opened.current === 0 && opened.inert && opened.locked && opened.focusIn
      && right.count === `02 / ${pad(n)}` && right.src === src(firstId, first.photos[1][0]) && right.caption === first.photos[1][4] && right.current === 1
      && wrapped.count === `${pad(n)} / ${pad(n)}` && wrapped.src === src(firstId, first.photos[n - 1][0])
      && button.count === `01 / ${pad(n)}`
      && strip.count === `05 / ${pad(n)}` && strip.src === src(firstId, first.photos[4][0])
      && swiped.count === `06 / ${pad(n)}`
      && end.count === `${pad(n)} / ${pad(n)}`
      && closed.hidden && !closed.inert && !closed.locked && closed.focus === 'ev-link',
  };

  // The AirAsia page: the livery's photograph and the three below open the launch gallery at themselves.
  await page.goto(`${base}/company/airasia/`, { waitUntil: 'networkidle' });
  const aa = await page.evaluate(() => JSON.parse(document.getElementById('galleries').textContent));
  const shots = await page.locator('main .gal-open').all();
  out.airasia = { opens: [] };
  for (const shot of shots) {
    await shot.scrollIntoViewIfNeeded();
    await settle(900);
    const href = await shot.getAttribute('href');
    const id = await shot.getAttribute('data-gallery');
    await shot.click();
    await settle(700);
    const s = await state();
    const at = aa.galleries[id].photos.findIndex(([k]) => href.endsWith(`/${pad(k)}.webp`));
    out.airasia.opens.push({ href, count: s.count, ok: s.open && at >= 0 && s.count === `${pad(at + 1)} / ${pad(aa.galleries[id].photos.length)}` });
    await page.keyboard.press('Escape');
    await settle(600);
  }
  out.airasia.pass = shots.length === 4 && out.airasia.opens.every((o) => o.ok);

  // Without JavaScript a card is a link to its first photograph.
  const ctx = await page.context().browser().newContext({ javaScriptEnabled: false, viewport: { width: 1440, height: 900 } });
  const nj = await ctx.newPage();
  // Without JavaScript nothing loads lazily, so the page's load waits for every photograph:
  // only its HTML is needed here.
  await nj.goto(`${base}/motorsport/`, { waitUntil: 'domcontentloaded' });
  const href = await nj.locator('.ev-card a').first().getAttribute('href');
  const res = await nj.goto(new URL(href, `${base}/motorsport/`).href);
  out.noJs = { href, status: res.status(), type: res.headers()['content-type'] };
  out.noJs.pass = res.status() === 200 && /image\/webp/.test(out.noJs.type);
  await ctx.close();

  out.consoleErrors = [...errors];
  out.pass = out.cards.pass && out.files.pass && out.open.pass && out.airasia.pass && out.noJs.pass && errors.length === 0;
  return out;
}
