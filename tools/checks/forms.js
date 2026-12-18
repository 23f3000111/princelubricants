// The Contact and Become a Distributor forms sent through the mail handler, as a visitor sends
// them: run against the site under PHP's own server with its mail written to files, e.g.
//   ENQUIRY_MAIL_DIR=<dir> php -S 127.0.0.1:8771 -t .   then this check with that base.
// With JavaScript, a filled form says it was sent, names the address the reply goes to and is
// emptied; a product's enquiry carries the product. Without JavaScript the form posts itself and
// lands on the thank-you page. A form the handler refuses says why, in the status line. No
// console errors. The caller counts the mail files: one per form sent (five here).
async (page, base = 'http://127.0.0.1:8771') => {
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewportSize({ width: 1440, height: 900 });
  const out = { pass: true };
  const FILL = {
    contact: { name: 'Ana Lim', company: 'Lim Motors', email: 'ana@example.com', phone: '+65 6000 0000', country: 'Singapore', enquiry_type: 'Product enquiry', message: 'Please send prices.' },
    distributor: { company: 'Nile Oils', name: 'Omar Said', email: 'omar@example.com', country: 'Egypt', business_type: 'Importer', brands: 'None yet', message: 'We import lubricants.' },
  };
  const fill = (fields) => page.evaluate((f) => {
    const form = document.querySelector('form[data-enquiry]');
    for (const [name, value] of Object.entries(f)) {
      const c = form.elements[name];
      if (c.tagName === 'SELECT') c.value = value; else c.value = value;
    }
  }, fields);

  // With JavaScript: the form says it went. The page waits more than the handler's two seconds
  // a person needs, so it is not taken for a bot.
  for (const [path, kind] of [['/contact/', 'contact'], ['/become-a-distributor/', 'distributor']]) {
    errors.length = 0;
    await page.goto(base + path, { waitUntil: 'networkidle' });
    await page.waitForTimeout(2300);
    await fill(FILL[kind]);
    await page.click('form[data-enquiry] [type="submit"]');
    await page.waitForSelector('form[data-enquiry] .form-status[data-state="sent"], form[data-enquiry] .form-status[data-state="error"]', { timeout: 15000 });
    const r = await page.evaluate((email) => {
      const form = document.querySelector('form[data-enquiry]');
      const status = form.querySelector('.form-status');
      return { state: status.dataset.state, text: status.textContent, names: status.textContent.includes(email), emptied: form.elements.email.value === '' };
    }, FILL[kind].email);
    r.errors = [...errors];
    r.pass = r.state === 'sent' && r.names && r.emptied && !r.errors.length;
    out[`${kind} with JavaScript`] = r;
    out.pass = out.pass && r.pass;
  }

  // A product's Enquiry button fills the product in, and it travels with the message.
  {
    await page.goto(`${base}/contact/?product=${encodeURIComponent('PRINCE® FS1 SAE 0W-30')}`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(2300);
    const prefilled = await page.evaluate(() => {
      const form = document.querySelector('form[data-enquiry]');
      return { type: form.elements.enquiry_type.value, message: form.elements.message.value };
    });
    await page.evaluate(() => {
      const form = document.querySelector('form[data-enquiry]');
      Object.assign(form.elements.name, { value: 'Lee' });
      Object.assign(form.elements.email, { value: 'lee@example.com' });
      Object.assign(form.elements.country, { value: 'Malaysia' });
      form.elements.message.value += 'two drums.';
    });
    await page.click('form[data-enquiry] [type="submit"]');
    await page.waitForSelector('form[data-enquiry] .form-status[data-state]:not([data-state="busy"])', { timeout: 15000 });
    const state = await page.evaluate(() => document.querySelector('form[data-enquiry] .form-status').dataset.state);
    const r = { prefilled, state, pass: prefilled.type === 'Product enquiry' && /PRINCE® FS1 SAE 0W-30/.test(prefilled.message) && state === 'sent' };
    out['product enquiry'] = r;
    out.pass = out.pass && r.pass;
  }

  // The handler refuses an address it cannot read, and the form says why.
  {
    await page.goto(base + '/contact/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(2300);
    await fill({ ...FILL.contact, email: 'ana@example' });
    // The browser takes "ana@example" as an email address; the handler does not.
    await page.click('form[data-enquiry] [type="submit"]');
    await page.waitForSelector('form[data-enquiry] .form-status[data-state]:not([data-state="busy"])', { timeout: 15000 });
    const r = await page.evaluate(() => {
      const s = document.querySelector('form[data-enquiry] .form-status');
      return { state: s.dataset.state, text: s.textContent };
    });
    r.pass = r.state === 'error' && /email address does not look right/.test(r.text);
    out['refused with JavaScript'] = r;
    out.pass = out.pass && r.pass;
  }

  // Without JavaScript the browser posts the form, and the visitor lands on the thank-you page.
  const ctx = await page.context().browser().newContext({ javaScriptEnabled: false, viewport: { width: 1440, height: 900 } });
  const nj = await ctx.newPage();
  for (const [path, kind] of [['/contact/', 'contact'], ['/become-a-distributor/', 'distributor']]) {
    await nj.goto(base + path, { waitUntil: 'load' });
    for (const [name, value] of Object.entries(FILL[kind])) {
      const sel = `form[data-enquiry] [name="${name}"]`;
      if (await nj.$eval(sel, (c) => c.tagName) === 'SELECT') await nj.selectOption(sel, value); else await nj.fill(sel, value);
    }
    await Promise.all([nj.waitForNavigation({ waitUntil: 'load' }), nj.click('form[data-enquiry] [type="submit"]')]);
    const r = { url: nj.url(), h1: await nj.$eval('h1', (h) => h.textContent.replace(/\s+/g, ' ').trim()) };
    r.pass = r.url === `${base}/thank-you/` && r.h1 === 'THANK YOU.';
    out[`${kind} without JavaScript`] = r;
    out.pass = out.pass && r.pass;
  }
  await ctx.close();
  return out;
}
