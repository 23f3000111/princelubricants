// Products and Motorsport checks: doc copy verbatim, the twelve anchors in the doc's order,
// series named only where the doc names them, the event names, deep links landing below
// the fixed header (and the sticky category bar), no console errors, nothing hidden without
// JavaScript. Amendment 1: each category has a write-up, lists its own ranges (linking to
// them in its catalogue), or its product types, and a gold Browse Products button; the catalogue placeholder is
// gone; every motorsport discipline has written copy instead of a placeholder.
async (page) => {
  const BASE = 'http://127.0.0.1:8765';
  const norm = (s) => s.replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();
  const out = { pass: true };
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewportSize({ width: 1440, height: 900 });

  const read = async (path) => {
    await page.goto(BASE + path, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    return page.evaluate(async () => {
      const doc = new DOMParser().parseFromString(await (await fetch(location.href, { cache: 'no-store' })).text(), 'text/html');
      return { main: doc.querySelector('main')?.textContent ?? '', h1: [...doc.querySelectorAll('h1')].map((h) => h.textContent) };
    });
  };
  // Where the heading of #id lands after a deep link, against the header (and sticky bar) above it.
  const landing = async (path, id) => {
    await page.goto(`${BASE}${path}#${id}`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1400);
    return page.evaluate((i) => {
      const target = document.getElementById(i);
      const heading = target.querySelector('h2') || target;
      const covers = [document.getElementById('nav'), document.querySelector('.cat-nav')].filter(Boolean)
        .map((el) => el.getBoundingClientRect().bottom);
      return { headingTop: Math.round(heading.getBoundingClientRect().top), coveredTo: Math.round(Math.max(...covers)) };
    }, id);
  };
  const noJs = async (path) => {
    const ctx = await page.context().browser().newContext({ javaScriptEnabled: false, viewport: { width: 1440, height: 900 } });
    const p = await ctx.newPage();
    await p.goto(BASE + path, { waitUntil: 'load' });
    const hidden = await p.evaluate(() => [...document.querySelectorAll('main h1, main h2, main h3, main p, main li, main a')]
      .filter((e) => !e.closest('[aria-hidden="true"]'))
      .filter((e) => { const s = getComputedStyle(e); return parseFloat(s.opacity) < 1 || s.visibility === 'hidden'; })
      .map((e) => e.tagName + ':' + e.textContent.trim().slice(0, 40)));
    await ctx.close();
    return hidden;
  };

  // ---------- Products ----------
  {
    errors.length = 0;
    const src = await read('/products/');
    const text = norm(src.main);
    const MUST = ['OUR PRODUCTS', 'FROM RACE TO ROAD. INDUSTRY TO SEA.',
      'Explore PRINCE LUBRICANTS high-performance solutions across automotive, motorsport, motorcycle, marine, heavy-duty and industrial applications — from state-of-the-art motor oils and transmission fluids to specialised lubricants engineered for demanding conditions.',
      'Discover the complete PRINCE LUBRICANTS product portfolio, combining advanced engine oils, transmission fluids, driveline lubricants and specialised fluids for a wide range of vehicles, vessels, equipment and machinery.',
      'PASSENGER CAR', 'Engine Oils', 'Transmission Fluids', 'Antifreeze Coolants',
      'COMPETITION', 'Racing Engine Oils · Gear Oils · Brake Fluids · Coolants',
      'COMMERCIAL VEHICLE', 'HEAVY DUTY', 'Diesel Engine Oils · Transmission & Gear Oils · Coolants',
      'POWERSPORTS', '4T & 2T Engine Oils · Gear Oils · Fork Oils & Coolants',
      'INDUSTRIAL', 'Hydraulic · Compressor · Turbine · Gear Oils',
      'MARINE', 'Outboard Engine Oils', 'Heavy-Duty Oils', 'System Lubricants',
      'FS1 SERIES', 'FS1 EUROGEN SERIES', 'FSR SERIES', 'D1 GOLD SERIES', 'MAXX GOLD 4T SERIES'];
    const r = { missing: MUST.map(norm).filter((s) => !text.includes(s)), h1: src.h1.map(norm) };
    r.order = await page.evaluate(() => [...document.querySelectorAll('main .cat-section')].map((s) => s.id));
    r.chips = await page.evaluate(() => [...document.querySelectorAll('.cat-nav a')].map((a) => a.getAttribute('href')));
    r.seriesWhere = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('main .cat-section')].map((s) => [s.id, [...s.querySelectorAll('.series-tags .tag')].map((t) => t.textContent.trim())])));
    r.placeholder = await page.evaluate(() => !!document.querySelector('main .ph .ph-tag'));
    const catalogue = await (await page.request.get(BASE + '/docs/content/products.json')).json();
    r.categories = await page.evaluate((cats) => cats.map((c) => {
      const s = document.getElementById(c.id);
      const want = c.types ? c.types.map((t) => `${c.id}/${t.id}/`) : c.ranges.map((r) => `${c.id}/#${r.id}`);
      const got = [...s.querySelectorAll('.range-list a.range-link')].map((a) => a.getAttribute('href'));
      const browse = s.querySelector(`a.btn-gold[href="${c.id}/"]`);
      return { id: c.id, intro: (s.querySelector('.cat-intro')?.textContent.trim().split(/\s+/).length || 0) >= 20,
        ranges: JSON.stringify(got) === JSON.stringify(want), browse: !!browse && /Browse Products/i.test(browse.textContent) };
    }), catalogue.categories);
    r.total = await page.evaluate(() => document.querySelector('.cat-total')?.textContent.replace(/\s+/g, ' ').trim());
    r.consoleErrors = [...errors];
    r.landing = await landing('/products/', 'marine');
    r.noJsHidden = await noJs('/products/');
    const wantOrder = ['passenger-car', 'competition', 'commercial-vehicle', 'powersports', 'industrial', 'marine'];
    const wantSeries = { 'passenger-car': ['FS1 SERIES', 'FS1 EUROGEN SERIES', 'FS1 TECHNICA SERIES'], competition: ['FSR SERIES'],
      'commercial-vehicle': ['D1 GOLD 4X4 SERIES', 'D1 GOLD SERIES'], powersports: ['MAXX GOLD 4T SERIES', 'MAXX GOLD 2T'], industrial: [], marine: [] };
    // A product listed in a second category is counted once, where its page is.
    const pages = catalogue.categories.flatMap((c) => (c.types ? c.types.flatMap((t) => t.ranges) : c.ranges)).flatMap((x) => x.products).filter((p) => !p.page).length;
    r.pass = r.missing.length === 0 && r.h1.length === 1 && r.h1[0] === 'FROM RACE TO ROAD. INDUSTRY TO SEA.' &&
      JSON.stringify(r.order) === JSON.stringify(wantOrder) && JSON.stringify(r.chips) === JSON.stringify(wantOrder.map((i) => `#${i}`)) &&
      JSON.stringify(r.seriesWhere) === JSON.stringify(wantSeries) && !r.placeholder &&
      r.categories.every((c) => c.intro && c.ranges && c.browse) && new RegExp(`^${pages} products`).test(r.total || '') &&
      r.landing.headingTop >= r.landing.coveredTo && r.consoleErrors.length === 0 && r.noJsHidden.length === 0;
    out.products = r;
    out.pass = out.pass && r.pass;
  }

  // ---------- Motorsport ----------
  {
    errors.length = 0;
    const src = await read('/motorsport/');
    const text = norm(src.main);
    const MUST = ['MOTORSPORT HERITAGE', 'PERFORMANCE FORGED THROUGH MOTORSPORT.', 'FROM FORMULA RACING TO GT. FROM ENDURANCE TO DRIFT.',
      'International motorsport has played a defining role in the performance journey of PRINCE LUBRICANTS. From FIA Formula and GT Challenges to Nürburgring endurance racing, the King of Europe Pro Drift Series, East African Safari Rally and countless Gymkhana, this extensive motorsport heritage reflects a performance philosophy shaped by competition, extreme operating conditions and the relentless pursuit of engine protection and reliability.',
      '200+', 'RACING PARTNERSHIPS', 'Performance Proven in Competition',
      'FIA FORMULA', 'GT', 'GYMKHANA', 'ENDURANCE', 'DRIFT', 'TOURING',
      'FIA Formula Series', 'GP3', 'GT World Challenge', 'GT Asia Challenge', 'Nürburgring', 'Le Mans Endurance', 'King of Europe Pro Drift Series', 'East African Safari Rally', '100+ TCR Events'];
    const r = { missing: MUST.map(norm).filter((s) => !text.includes(s)), h1: src.h1.map(norm) };
    r.order = await page.evaluate(() => [...document.querySelectorAll('main .discipline')].map((s) => s.id));
    r.names = await page.evaluate(() => [...document.querySelectorAll('main .discipline h2')].map((h) => h.textContent.trim()));
    r.placeholders = await page.evaluate(() => document.querySelectorAll('main .discipline .ph').length);
    r.copyWords = await page.evaluate(() => [...document.querySelectorAll('main .discipline')].map((d) => (d.querySelector('.disc-copy')?.textContent.trim().split(/\s+/).length || 0)));
    r.links = await page.evaluate(() => !!document.querySelector('main a[href="../technology/p-9-ester/"]') && !!document.querySelector('main a[href="../products/competition/"]'));
    // Every discipline has its photograph, and the archive a card for each event (galleries.js
    // checks the galleries themselves), all loaded once in view.
    for (const card of await page.locator('.ev-card').all()) await card.scrollIntoViewIfNeeded();
    await page.waitForFunction(() => [...document.querySelectorAll('main .ev-img')].every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 8000 }).catch(() => {});
    r.photos = await page.evaluate(() => ({ slots: document.querySelectorAll('main .photo-slot').length,
      cards: document.querySelectorAll('main .ev-card').length,
      archive: [...document.querySelectorAll('main .ev-img')].filter((i) => i.complete && i.naturalWidth > 0).length }));
    r.consoleErrors = [...errors];
    r.landing = await landing('/motorsport/', 'drift');
    r.noJsHidden = await noJs('/motorsport/');
    const wantOrder = ['fia-formula', 'gt', 'gymkhana', 'endurance', 'drift', 'touring'];
    r.pass = r.missing.length === 0 && r.h1.length === 1 && r.h1[0] === 'PERFORMANCE FORGED THROUGH MOTORSPORT.' &&
      JSON.stringify(r.order) === JSON.stringify(wantOrder) &&
      JSON.stringify(r.names) === JSON.stringify(['FIA FORMULA', 'GT', 'GYMKHANA', 'ENDURANCE', 'DRIFT', 'TOURING']) &&
      r.placeholders === 0 && r.copyWords.every((n) => n >= 40) && r.links && r.landing.headingTop >= r.landing.coveredTo &&
      r.photos.slots === 0 && r.photos.cards >= 17 && r.photos.archive === r.photos.cards &&
      r.consoleErrors.length === 0 && r.noJsHidden.length === 0;
    out.motorsport = r;
    out.pass = out.pass && r.pass;
  }
  return out;
}
