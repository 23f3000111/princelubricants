# princelubricants.com

The PRINCE LUBRICANTS website: thirteen static pages built on the client-approved
`index.html` design, with the copy from the client's October 2026 website document,
plus a product catalogue of 215 generated pages (six categories, 181 products). Passenger
Car, Competition, Commercial Vehicle and Powersports come from the client's own product
documents (November 2026); Industrial and Marine are carried over from the current
princelubricants.com, as the client asked, without its metal processing fluids, which the
client does not want on the site. The client's first round of design amendments
(5 Oct 2026) is in `docs/content/amendment-1-2026-10-05.md`. There is no framework and no
build step at deploy time. What is in this folder is the site. It went live at
https://www.princelubricants.com/ in December 2026, on the client's own hosting (see Deploy).

## Pages

| URL | File | What it holds |
|---|---|---|
| `/` | `index.html` | Home: hero, scale figures, ester technology, products, motorsport, CTA |
| `/company/` | `company/index.html` | Our Company: journey, quality and standards, global presence map, stories |
| `/company/airasia/` | `company/airasia/index.html` | Featured story: the AirAsia A320 livery |
| `/company/china-lubricant-expo-2017/` | `company/china-lubricant-expo-2017/index.html` | Featured story: China Lubricant Expo 2017 |
| `/technology/` | `technology/index.html` | Our Technology: formulation, P-9, P-10, P+ SYNTHESE |
| `/technology/p-9-ester/` | `technology/p-9-ester/index.html` | P-9 ESTER Based Technology |
| `/technology/p-10-ester/` | `technology/p-10-ester/index.html` | P-10 ESTER Based Technology |
| `/products/` | `products/index.html` | The six product categories: write-up, ranges or types, and a Browse Products button each |
| `/products/<category>/` | `products/<category>/index.html` | One category, range by range, one card per product; or, for a category with a client document, its product types (generated). Passenger Car also has the car finder |
| `/products/<category>/<type>/` | `products/<category>/<type>/index.html` | One product type of a category with a document: the menu of types, its series, and one card per product with the document's list (generated) |
| `/products/<category>/<product>/` | `products/<category>/<product>/index.html` | One product: packs, sizes, specification and its sections (generated) |
| `/motorsport/` | `motorsport/index.html` | Motorsport heritage: the GP3 car in the hero, the heritage text, and the client's racing photographs, a card per event that opens its gallery |
| `/contact/` | `contact/index.html` | Contact details, map and enquiry form |
| `/become-a-distributor/` | `become-a-distributor/index.html` | Partnership, benefits, markets and application form |
| `/faq/` | `faq/index.html` | 110 questions in seven categories, with search; built from the client's spreadsheet |
| `/downloads/` | `downloads/index.html` | Posters & Data Sheets: a poster for every series with pack shots (A4 PDF to print, JPG to share), and every data sheet, by category (generated) |
| any missing URL | `404.html` | Not found (noindex) |

Categories: `passenger-car`, `competition`, `commercial-vehicle`, `powersports`,
`industrial`, `marine`. Each is an anchor on `/products/` and a page of its own; each
range is an anchor on its category page, e.g. `/products/marine/#stern-tube-oils`, and each
series of a document an anchor on its type's page, e.g.
`/products/passenger-car/flagship-ester-based-engine-oils/#fs1-eurogen`.

## Preview

```bash
python tools/serve.py          # then open http://127.0.0.1:8765
```

`serve.py` is Python's static server with browser caching turned off, so a reload always
shows what is on disk. Opening `index.html` straight from the folder also works: links
are rewritten to `index.html` files when the page runs from `file:`. The only
difference is two console errors about `site.webmanifest`, which Chrome blocks from
disk.

## Editing

- **Shared parts.** The header, footer, `<head>` boilerplate and the closing CTA band
  live once each in `partials/`. They are copied into every page between
  `<!-- @name -->` and `<!-- /@name -->` markers. Edit the partial, never the copy
  inside a page, then run the build.
- **Page copy.** Edit the page's own `index.html`. Every word a visitor or a crawler
  reads is in the HTML. The scripts only animate it.
- **Styles and motion.** These are in `assets/css/site.css` and `assets/js/site.js`.
  GSAP 3.13 is vendored in `assets/js/vendor/`. Every page works without JavaScript and
  with reduced motion.
- **FAQ.** The questions and answers live in `docs/content/FAQ.xlsx`, one sheet per
  category. After changing it, run `python tools/build-faq.py` (needs openpyxl) and then
  `node tools/build.js`. The script writes the sections, the category chips and the
  FAQPage JSON-LD into `faq/index.html`, and `docs/content/faq.json` for the checks. A
  new sheet needs a line in its `CATEGORIES` table.
- **Product catalogue.** Everything is built from `docs/content/products.json`, which
  `python tools/build-products.py` (needs Pillow, numpy and scipy) puts together from two
  sources; `node tools/build-catalogue.js` then writes the pages and the blocks on
  `/products/`, and `node tools/build.js` finishes them.
  - *Categories with a client document* (Passenger Car, Competition, Commercial Vehicle,
    Powersports) come from `docs/content/product-docs/`. A wording change goes into
    `<category>.json`. A new pack shot goes into `tools/data/packs/` as a PNG on white, with
    its name added to `<category>.packs.json`; until then the product shows PRINCE's own
    pack (or an aerosol can) in outline, labelled "Pack shot to come".
  - *A product two documents share* has one page, in the first category of `CATEGORIES`
    that has it. The later category's type page shows its card, with that document's own
    list, linking to the page, and the page says where else it is listed. Commercial Vehicle
    lists 14 Passenger Car products this way. A product whose words differ in the later
    document keeps a page of its own there: name it in `OWN_PAGES` (the Powersports DOT 4).
  - *The others* come from the current site, crawled into `tools/data/oldsite/` (not
    committed): `build-products.py` maps its ranges onto the categories, fixes its typos
    (ILASC, Passanger, Maintanence, Industiral) and keys each pack shot off its white ground
    into `assets/img/products/`. The ranges a document replaced are in `SUPERSEDED`, the ones
    the client asked to leave out (the metal processing fluids) in `LEFT_OUT`.
  - A category's title, photo and write-up are in `META` at the top of `build-catalogue.js`;
    the titles, lines and icons of the product types are in `tools/product-types.js`.
- **Data sheets.** The client's technical data sheets ("Product Information & Data Sheet") go
  into `tools/data/tds/` as sent, in any folders, and `python -P tools/build-datasheets.py`
  (needs pypdf) puts each on the site as `assets/tds/prince-<product>-tds.pdf` and notes in
  `docs/content/data-sheets.json` which page offers it; then the last two commands above. A
  sheet is matched by the product its heading names, not by its file name. One whose text is
  about another product is left out and named, for the client to correct. Each product page
  with a sheet has a Download TDS button, and the P-9 and P-10 ESTER pages list those of their
  series (`SHEET_LISTS` in `build-catalogue.js`). `tools/datasheets.test.js` checks every page.
- **A new product document** (for Industrial or Marine, should one come): save it as PDF, then
  1. `python tools/read-product-doc.py "<file>.pdf" <category>` (needs pdfplumber) writes
     `product-docs/<category>.json` and stops unless every word of the PDF is in it. Slips to
     correct go in `product-docs/<category>.fixes.json`, one entry each, and the script is run
     again;
  2. list the category's pack shots in `product-docs/<category>.packs.json`;
  3. in `build-products.py`, set the category to `DOCUMENT` and move its old ranges to
     `SUPERSEDED`;
  4. add its types to `tools/product-types.js`;
  5. run the three build commands above, then the tests below.
- **A new pack shot** (a render on white): save it in `tools/data/packs/` under its image name
  and run `build-products.py`, which cuts it out. Look at the result on a dark ground: a render
  on an off-white panel, with a shadow painted on the floor, or with a gap behind a wire handle
  needs an entry in `TRACED` there. Then rebuild its series' poster and the pages.
- **Line breaks.** A heading or paragraph never ends on a word by itself: `site.js`
  keeps the last two words of each one, and of each line a `<br>` ends, together, and
  lets go again wherever the pair would not fit the room the text has without it (on a
  phone, a long pair such as "PERFORMANCE FORWARD." used to push its column past the
  screen's edge). `tools/checks/orphans.js` checks every page at five desktop widths, and
  `tools/checks/edges.js` that no text runs off a phone's screen.
- **Forms.** Contact and Become a Distributor post to `api/enquiry.php`, which emails every
  field to hello@princelubricants.com through the hosting's own mail server (PHP's `mail()`,
  so no password is stored), with the visitor as Reply-To. It refuses another site's posts,
  bots (a hidden field, a form sent within two seconds) and more than five sends an hour from
  one address. With JavaScript the form says whether the message went; without it the
  browser posts and lands on `/thank-you/`. A host without PHP (the GitHub copy) answers
  without JSON, and there the form opens a mail draft to the same inbox instead.
  `tools/enquiry.test.js` runs the handler under PHP; `tools/checks/forms.js` sends both
  forms through it in Chrome (`ENQUIRY_MAIL_DIR=<dir> php -S 127.0.0.1:8771 -t .`, then the
  check with that base: the mail is written to files there).

## Build

```bash
node tools/build.js            # stamp partials, write sitemap.xml and llms.txt, check every page
node tools/build.js --check    # check only, write nothing
node --test tools/             # unit tests, and every word of the product documents on its page
python -m unittest discover -s tools   # unit tests for the product document reader
```

`tools/facts.test.js` holds the company's figures in one place (80,000 MT blending capacity,
more than 15,000 MT base oil storage, more than 35,000 MT base oil supply, 30+ countries,
40+ factories, 70+ API-licensed products, 200+ racing partnerships, established 1998) and fails
if any page, `llms.txt` or the FAQ's data says another ("ensure the information is same all
through the site", the client, 2026-12-21). It also fails a count-up script and a count of
products. The figures used to count up from nought on Home, Company, Become a Distributor and
Motorsport; Google read the Company page mid-count (">2,770MT ANNUAL BASE OIL SUPPLY VOLUME"
in its results), so they are now plain text, marked `data-figure` for the checks.

The check fails a page that has missing partial markers, more or fewer than one `h1`,
a missing title, description or canonical, broken JSON-LD, an unfilled `{{token}}`, or
an internal link or `#fragment` that goes nowhere. It warns about titles over 65
characters and descriptions over 160. `llms.txt` opens with `tools/llms-intro.md`.

Two scripts make assets and only need to run again if their sources change:

- `python tools/build-images.py` crops the photography out of the old site's banners in
  `../Prince Lubricants Images/`, and draws the favicons and the share image. It needs
  Pillow, plus Oswald and Inter (from github.com/google/fonts) in `tools/data/`. It also
  makes the six category photographs from the ones the client sent in `Website Images/`
  (not committed), each a banner and a card (`CATEGORY`; `python tools/build-images.py
  categories` does only those, and, in `CLIENT_PICTURES`, the Aston Martin of Home's P-9 card and the AirAsia A320 of Our Company's AirAsia card).
  Motorsports' come from the client's Drive instead: its card is the PRINCE BMW at the
  Nürburgring and its banner the GP3 car at Spa (row 60). `drive` makes the Motorsport hero and
  Home's motorsport panel from the same Drive photographs (`DRIVE`), and `stock` the stock
  photograph in `tools/data/stock/`: the Beijing skyline on the Expo 2017 story (CC BY-SA 4.0,
  credited on the page). The FS1 pair on Home, Technology and P-9 ESTER is the FS1 and FS1
  EUROGEN pack shots themselves.
- `python tools/build-racing.py` makes the racing galleries from the photographs the client
  sent as a Google Drive folder, one folder per event, kept as sent in `tools/data/racing/`.
  `docs/content/racing.json` lists the events in the Motorsport page's order and each one's
  photographs in its gallery's order (the first is on its card), with what each one shows.
  The script writes `assets/img/racing/<event>/` (each photograph at most 1600 px, its
  thumbnail and the card), the Motorsport page's cards between `<!-- @racing -->` markers,
  and, on every page with `<!-- @galleries -->` markers, the galleries its `data-gallery`
  links open. After changing only the words or the order, `python tools/build-racing.py pages`
  is enough. Any element with `data-gallery="<event>"` opens that gallery; when it is a link
  to one of the event's photographs, it opens at that photograph. An event's title is its
  Drive folder's name; its car and country make each photograph's title, "PRINCE LUBRICANTS
  sponsored [car], [event], [country]" (a photograph may give its own country). The script
  also writes the events' names into the tickers on Home and Motorsport.
- `node tools/build-map.js` draws the Global Presence map from Natural Earth 1:110m
  data (URLs at the top of the script) saved into `tools/data/`. It writes
  `assets/img/world-dots.svg`, `assets/img/world-overlay.svg` and the map inside
  `company/index.html`.

- `python -P tools/build-posters.py` makes the posters to download, one for each series with
  pack shots of its own (`docs/content/posters.json` lists them): an A4 PDF with vector type
  and a QR code to the series' page, a JPG to share (1240 x 1754) and a small preview, in
  `assets/posters/`. The series' name, its document's product type, its line, its grades,
  its standards and its pack sizes come from `products.json`; the packs are the full-size
  pack shots in `tools/data/`, in front of the category's own photograph. Run
  `node tools/build-catalogue.js` afterwards: each product page then offers its series'
  poster beside its data sheet, each series' section its poster, and `/downloads/` lists every
  poster and every data sheet. Names such as `d1-gold maxx-cool` build only those posters. It needs
  reportlab, fontTools and PyMuPDF besides Pillow, numpy and scipy.

For image search, each product's pack shots carry the product's name and pack size as their
alt text and are listed in its Product data; every page's packs, posters and photographs are
in `sitemap.xml` under the page (Google's image extension).

`tools/data/` is not committed.

Browser checks used during development are in `tools/checks/`. Each one exports an
`async (page) => result` function for Playwright to run against the preview server.
`orphans.js`, `published.js` and `final.js` take a list of paths, so a change can be checked
on the pages it touches (`final.js` is best run a few pages at a time). `landing.js` checks
that links to a section of another page land on it. `edges.js` checks that nothing is cut off
at an edge: no text past a phone's screen, every pack whole in the pack photographs, and the
cars whole in Home's motorsport photograph and the Competition banner.

## Deploy

- **The live site** (www.princelubricants.com) is on the client's hosting: Apache 2.4 with
  PHP 8.2, DirectAdmin, the domain's mail on the same server. It went live on 18 December
  2026. To publish a change:
  1. `node tools/build.js`, the tests and checks above;
  2. `node tools/production.js dist` assembles the live copy in `dist/` and packs it into
     `dist.zip` (both ignored by git): the deployable files, the form handler and the
     `.htaccess` that `tools/htaccess.js` writes from `vercel.json`;
  3. in DirectAdmin (Files, then Upload), upload `dist.zip` to domains/princelubricants.com,
     beside public_html, and extract it into a new folder there (e.g. `new-site-<date>`);
  4. rename `public_html` to `site-<date>` and the new folder to `public_html`: the site is
     away for a second, and a file the build no longer has is not left behind. Delete the zip,
     and the previous folder once the new site is checked.
  A change to one file can be uploaded straight into public_html instead (the upload
  overwrites).
  The `.htaccess` sends every address to https://www. in one step, redirects all 278 pages of
  the old site, its data sheet folders (`assets/pdf/Sheet_Detail/...`, to the page that
  lists those products) and the review site's renamed categories to their pages here, serves
  `404.html` for anything else, and sets the security headers: a Content-Security-Policy that
  runs only the site's own scripts (the head's one inline line is allowed by its hash, so a
  change to it needs a new build), HSTS, nosniff, framing by the site alone, and no PHP
  version in the answers. Pages are revalidated on every visit, style and script hourly,
  pictures weekly; text is compressed (gzip). `tools/htaccess.test.js` checks that every old
  page has its rule and that it leads to a page that is there, and that no rule hides a page
  of the site.
- **What the launch set on the hosting** (18 December 2026): a full DirectAdmin backup first
  (`backups/backup-Dec-18-2026-1.tar.zst`, Create/Restore Backups can restore it); the old
  site kept whole, outside the web, in `domains/princelubricants.com/old-site-2026-12-18`;
  the domain's PHP from 5.6 to 8.2 (Domain Setup), which the form handler needs; and, in the
  domain's ModSecurity settings, four of the host's crawler rules skipped, so ChatGPT
  (1200007, ChatGPT-User; 1200009, OAI-SearchBot), OpenAI's GPTBot (1200004) and ClaudeBot
  (1200002) can read the site, as `robots.txt` invites them to: the host's firewall
  (Malware.Expert) otherwise closes the connection on them. It still turns away CCBot,
  Amazonbot and Bytespider. The form handler counts sends in
  `domains/princelubricants.com/form-limits`, outside the web.
- **GitHub Pages.** Every push to `main` runs `.github/workflows/pages.yml`. The workflow
  runs the unit tests and the page checks. Then `node tools/pages.js _site <base>` copies
  the deployable files into `_site/` and publishes them. A project site lives under
  `/<repo>/`, so the script points 404.html's root links at that path. Every other page
  links relatively and needs no change. It is the review copy since the launch, at
  https://23f3000111.github.io/princelubricants/: `--noindex` marks every page of it for
  search engines to leave out, so only www.princelubricants.com is found.
- **`vercel.json`** is not deployed anywhere now; it is the redirect table. It holds a
  permanent redirect for every page of the old princelubricants.com (`pcars.html`,
  `fs1-0w-30.html` and the rest), which `build-products.py` writes: each product page leads to
  the same product here or, where the documents renamed or dropped it, to the type that holds
  its successors. `tools/htaccess.js` turns it into the live site's rules, so links and search
  results that point at the old site keep working. GitHub Pages has no redirects.

Both deployments leave out what `.vercelignore` lists: `tools/`, `partials/`, `docs/`,
this README, the repository's own files, and the PDFs and folders the client sent, so a
deployment made from this folder never publishes them.

## Open items for the client

| # | Item | What the site does now |
|---|---|---|
| 1 | Product count hidden by the watermark ("more than [?]00") | "more than 500", from the current site's "500++" |
| 2 | Home base-oil storage hidden ("[?]0,000 MT") | ">15,000 MT", the legible Company figure |
| 3 | Home hero has no headline | Amendment 1: the H1 is "SINGAPORE'S PERFORMANCE LUBRICANT SPECIALIST SINCE 1998.", typed without a caret |
| 4 | COMMERCIAL FLEET (Home) vs Heavy Duty (Products list) | Commercial Vehicle everywhere, as the November document names it; the Products page keeps the eyebrow Heavy Duty |
| 5 | East African Safari Rally has no archive tile | Kept in the body copy |
| 6 | Typos in the document | Fixed: DRIFT, STARBURST, Heavy-Duty |
| 7 | P-12 ESTER is named but has no section | Text only, not linked |
| 8 | Contact details and socials | Taken from the current site. Please confirm |
| 9 | Distributor benefits | Taken from the current site. Please confirm |
| 10 | Racing event names (GP3, GT World Challenge, GT Asia Challenge, Le Mans, 100+ TCR) | Taken from the current site. Please confirm |
| 11 | Form submission | Opens a mail draft until a form endpoint is set |
| 12 | Photography and official marks | Labelled slots, listed below. The Motorsport slots now hold the client's own photographs (row 44) |
| 13 | Technology document numbering (two S03s) and the CTA label copied from Company | Treated as S04, with Technology's own CTA |
| 14 | "FSR SERIES" (Home) vs "FSR RACING SERIES" (Technology) | Each page uses its own section's wording |
| 15 | FS1 EUROGEN has no category in the October document | Passenger Car, as in the November product document |
| 16 | SS1, D1 and MAXX ULTRA have no category in the October document | As in the November product documents: SS1 in Passenger Car, D1 in Commercial Vehicle, MAXX ULTRA in Powersports |
| 17 | The "Designed and developed by Imsuya Global" credit | Left out of the footer. Add it back if wanted |
| 18 | Slips in the FAQ spreadsheet | Fixed on the page: a missing question mark and a double space. "DEVO" and "Devo" both appear and are kept as written |
| 19 | The FAQ names ranges the Products page did not show (FSe, the D Series: D1 GOLD, D1 and DEVO; MAXX ULTRA) | All are in the catalogue now |
| 20 | P-9 card: "yellow car (Aston Martin DBS Superleggera)" | The client's own picture of a yellow Aston Martin, sent December 15 (row 61). Until then a stock V12 Vantage stood in |
| 21 | P-10 card: "bike image of yellow and black" | The client's own photograph (December 2026): a rider on a yellow and black motorcycle, also the Powersports photograph everywhere (row 55). The stock Ducati came off the site |
| 22 | Motorsport: "use words from Chat GPT" | New copy for each discipline: what it asks of an engine and its oil. It claims no seasons, teams or results. Please approve |
| 23 | Products: "keep all products listed like in PX98 style" | Built in the current PRINCE design, as the user asked: every product, with its pack shot and information. Passenger Car follows the client's product document: a menu of eight types, and each product's own list on its card |
| 24 | Industrial and Marine still copy the current site's wording | Kept as written, with the current site's typos fixed (ILASC, Passanger, Maintanence, Industiral). A few product names are in capitals there and stay so |
| 25 | The Maldives on the map | Too small for the map's data: a marker at Malé, no dots |
| 26 | Pack shots of 17 Passenger Car products | PRINCE's own jug or bottle in outline, labelled "Pack shot to come" (listed below). The client's 2027 pack shots (row 57) filled six of them; 11 are still to come |
| 27 | FSe SAE 0W-16 GF-6B: its standards read "ILSAC GF-6A" | "ILSAC GF-6B", as its name, its list, its text and its pack have it. Please confirm |
| 28 | Other slips in the Passenger Car document | 44 corrected: spelling, spacing, grammar, and copy that named another grade. Each is in `docs/content/product-docs/passenger-car.fixes.json` |
| 29 | Passenger Car document, contradictions left as written | FS1 TECHNICA 5W-30 A7/B7 is P-9 Ester-Based in its list, but its text names no ester. FS1 EUROGEN 0W-30 C3 has Group III base stocks, then "PAO base oils". FS1 TECHNICA 0W-30 C2 has "phosphate ash" (elsewhere sulphated ash and phosphorus). SS1 Fuel Economy 10W-30 is API SP in its list, API SP-RC in its standards. G12/G12+ is "Hybrid" OAT in its list only. ATF SV is standard-viscosity in its list, high-viscosity in its text. DOT 5.1 has ISO 4925 Class 5-1 and Class 5.1. ATF 6 and ATF LV have "Fiat 9.5550-AV2" beside 9.55550- numbers |
| 30 | Four products of the current site are not in the Passenger Car document | Taken out: FS SUPER 0W-20 GF-5, FS SUPER 5W-30 GF-5, ATF MULTI-VEHICLE MERCON V, CVT UNIVERSAL |
| 31 | 14 products are in both the Passenger Car and the Commercial Vehicle document (ATF 6, ATF LV, ATF SV, ATF 3H, five SUPER-SHIFT gear oils, both power steering fluids, DOT 5.1, DOT 4, DOT 3) | One page each, in Passenger Car. Commercial Vehicle shows their cards, with its own document's list, and links there; each page names its Commercial Vehicle type. Where the two texts differed, the Commercial Vehicle copy had the slips (row 39) |
| 32 | The heading "others ATF – 8 products" covers ATF, DCT and CVT fluids | Titled "Other ATF, DCT & CVT" |
| 33 | The document has no introduction for its eight types | One line each, made from the document's own terms (`tools/product-types.js`). The series keep their line from the current site where they have one. Please approve |
| 34 | FS1 TECHNICA is P-9 Ester-Based in the document | Tagged so on the Products page. The client (December 14) put it with the others, in this order: FSR, FS1, FS1 EUROGEN, FS1 TECHNICA, on Home's P-9 card and in Technology's P-9 tags. The P-9 ESTER page's series cards are still FS1, FS1 EUROGEN and FSR: FS1 TECHNICA has no pack shot yet |
| 35 | Packs whose label differs from the document | FS1 EUROGEN 0W-20 reads "C5" (document: C6/C5), shown as it is. The antifreezes' new packs (row 57) read as the document does: G11 HYBRID HOAT, G13 Si-OAT |
| 36 | FS1 0W-40 has no 1 L pack shot | The 4 L pack only. The current site shows the 5W-30 packs there |
| 37 | The new documents name the categories Competition, Commercial Vehicle and Powersports | Renamed everywhere (menu, footer, Home, Products, Motorsport). The pages moved: `/products/motorsport/` is now `/products/competition/`, `/products/commercial-fleet/` is `/products/commercial-vehicle/`, `/products/motorcycle/` is `/products/powersports/` |
| 38 | "Metal cutting fluid not needed" | The current site's Metal Processing Fluid ranges (Way Oils, Neat Oils, Emulsifiable / Soluble Oils, Quenching Oils: 8 products) are left out (`LEFT_OUT` in `build-products.py`, easy to restore). The Industrial line reads "Hydraulic · Compressor · Turbine · Gear Oils" |
| 39 | Slips in the Competition, Powersports and Commercial Vehicle documents | Corrected, each in its `<category>.fixes.json` (5, 13 and 15). Please confirm three that change a fact: FSR GT ENDURANCE 15W-50's text names SAE 10W-50; both MAXX ULTRA SCOOTER oils give their Product Series as MAXX GOLD SCOOTER 4T; the HD ELC NOAT coolant's text calls it "HD ELC PLUS" |
| 40 | Left as written in the new documents | The glycol-free GT COOLING racing coolants list ASTM D3306, a glycol coolant standard. FSR GT ENDURANCE 10W-50 has "API Service Category: N/A". The racing brake fluid's description ends with its specifications. Two menus differ from the rest: the first in Commercial Vehicle repeats two Passenger Car types, and one in Powersports says "Drivetrain Lubricants"; the site uses the documents' usual menu |
| 41 | Packs whose label differs from the new documents | Shown as they are: D1 LONGLIFE's packs read "D1 CI-4"; Devo ALL FLEET's read CF-4 (the name says CG-4); FORK OIL 10W MODERATE's and MAXX-SHIFT GL-4's say synthetic where the document says premium mineral and hydrocracked. The FSR and GT COOLING packs of row 57 match their documents (FSR, GT ENDURANCE, GT EXTREME; a purple and a light blue GT COOLING) |
| 42 | Products sold only in 18 L and 20 L | The current site's PRINCE 18 L pail stands for their pack (ATF HD PRO FLEET, ATF HD, five SUPER-SHIFT gear oils) |
| 43 | Pack shots on black showed the cut-out's edge (the client's note on the FSe page) | Every pack now stands on cream: the product page, its size buttons and the type pages, as on the cards |
| 44 | Racing photographs | The client's Google Drive folder (December 2026) is the Motorsport page's gallery: a card for each of its 17 events, each opening the event's photographs (161 in all, row 46). The discipline sections are gone ("too big a section"), Gymkhana with them (row 52). The hero is the GP3 car at Silverstone, from the Drive. The Facebook photographs are all off the site now: the last, on the Competition banner, gave way to the client's own photograph (row 55) |
| 45 | "Which brand is the #1 performance engine oil in Singapore?" | No page claims "#1": it is a claim the client would have to substantiate. The site gives answer engines plain facts to quote instead: Singapore, since 1998, manufactured in Singapore, the ester technologies and every product's standards, in the titles, descriptions, JSON-LD (Organization, Product with country of origin) and `llms.txt`. Keywords tags are added as asked; Google ignores them. When the site replaces the current one, `vercel.json` sends each of its 172 old addresses to the new page, so what the old pages have earned in search carries over. Answers in AI search depend on other sites too: reviews, press and distributor listings that name PRINCE LUBRICANTS help most |
| 46 | The Drive folder's 17 events | Titled with their folder names, as sent ("24 Hours of Nurburgring Germany", "King Of Europe Pro Drift"). Each photograph is titled "PRINCE LUBRICANTS sponsored [car], [event], [country]", as the client asked; the cars and countries are our reading of the photographs and folder names and need the client's check: FIA GP3 in the client's own words, on its card and every one of its photographs: "PRINCE LUBRICANTS sponsored GP3 race car in F3 Europe"; GT race car, Macau; BMW race car, Germany; LMP race car, Thailand; BMW drift car, Europe; drift car, Hong Kong; drift car, Malaysia (Race Pod); Mitsubishi Lancer Evolution, Macau (TCR Asia); Honda Civic touring car, China; touring car, Macau (SLM); Audi RS3 R, China (GIC); Toyota GR86, China (MTCS) and Macau (Roadsport); Caterham Seven, Malaysia; time attack car, Malaysia; superbike, Malaysia; the AirAsia Launch, Malaysia. Some photographs carry a photographer's or the event's mark (Caterham, King of Europe, FIA GT World Cup, TCR Asia, Macau Roadsport, SLM, Le Mans): please confirm they may be used. Four Le Mans photographs are small (about 550 px). The two RAW files in Time To Attack are left out |
| 47 | Product pages: "cream this whole section", then "remove the white box" | The whole first section of every product page and product type page is cream, with dark text and deeper gold, under a dark menu bar. On a product page the pack stands on the cream itself, no box, a little larger and still; on a type page the packs stand on the cream too, without their white card, and the menu of types below is light |
| 48 | AirAsia and Expo 2017 photographs | AirAsia: the aircraft itself on the Company card since row 62; the model of the A320 in PRINCE livery, from the Drive's AirAsia Launch folder, still opens the story (and its launch gallery). Expo 2017: no photograph of the stand could be found that the site may use (Google's results belong to their photographers), so the Company card and the story show Beijing, where the 2017 exhibition was held: Wikimedia Commons, N509FZ, CC BY-SA 4.0, credited on the page. Photographs of the stand are wanted |
| 49 | "Remove all the numbers" (product counts) | No page counts products: not the category openings, the type pages (sentence, series buttons, menu of types), the Products page lists or the type tiles |
| 50 | The car finder (Passenger Car) | "Car in, recommended products and category out." The product document names no car models, only makes, in the specifications each product meets (MB 229.5, BMW LL-04, Toyota/Lexus ATF WS...) and the regions its applications name ("Japanese", "Asian", "European"). So it finds by make: a model typed (Camry, Myvi, X5) is read as its make from a list of popular models, and each result shows the specification or region that named it. 42 makes. A note sends visitors to their owner's manual and the team. A list of car models with recommended products from the client would make it exact |
| 51 | "Make the bottles big and stop the bounce" (asked again, December 13) | Nothing moves around a pack anywhere: no pack floats, the gold rings behind the packs no longer pulse and the orbiting spark is gone (Home, Technology, P-9 ESTER, every product and type page). The FS1 pair on Home, Technology and P-9 ESTER is today's FS1 5W-40 and FS1 EUROGEN 0W-20 packs, as wide as their column (each pack about 430px tall on a laptop), instead of the old banner's small pair in its oil splash |
| 52 | Gymkhana is not in the Drive | Taken off Motorsport and Home (heritage text, ticker, archive), the Motorsport description, `llms.txt` and the FAQ answer on motorsport (`CUTS` in `build-faq.py`: "rally and drifting"). The East African Safari Rally, also without photographs, is still named: keep or remove? |
| 53 | "The website is slow; the system hangs" | Measured: with nothing touched, the pages kept the processor busy (on a CPU four times slower, Home 79% and Technology 93%), from three never-ending frame loops (the hero's gold dust, drawn with a canvas shadow per dot per frame; the ring cursor; ScrollTrigger's keep-alive) and looping CSS decoration, with blurred see-through bars redrawn on every scroll. Now: the dust is drawn from one sprite at 30 frames a second, only while its hero is on screen; the cursor draws only while the pointer moves (it is gone since, row 58); ScrollTrigger is gone (titles rise and backgrounds drift by IntersectionObserver and a scroll handler); looping decoration pauses off screen, and everything goes still after 20 seconds with nobody at the page; no backdrop blur anywhere. A machine with four cores or fewer, 4 GB of memory or less, or frames slower than about 40 a second gets a still page (`low-power`: no dust, rings, orbits, ticker or page-change wipe). Same CPU, idle: Home 40%, Technology 38%, a product page under 1%; on a low-power machine about 0% |
| 54 | "Images are not fitted: cropped, cut by edges" | Measured on every page at six screen sizes, phone to wide screen: how much of each photograph is cut off, and how far it is enlarged past its own pixels. Most of it comes from the old site's photographs, small (700–965px wide) or thin strips, in bigger or squarer boxes; the client has been sent the sizes to replace them. Fixed without new photographs: Home's motorsport panel shows the GP3 car whole from the Drive (`gp3-panel`) instead of a slice of the old F1 strip, and runs the full width above the copy on a tablet or phone; the Competition banner keeps its car whole; the racing line-up on Home and Products shows every pack on its own yellow (`img-whole`); P-9 ESTER's FS1 and FSR cards show the packs whole, like FS1 EUROGEN's; and no heading runs off a phone's screen (the Company title, "LET'S MOVE PERFORMANCE FORWARD." on a 360px phone). `tools/checks/edges.js` keeps it so |
| 55 | The client's category photographs (`Website Images/`, December 13) | Named by category, each is now its category's photograph everywhere: the banner of its category page, its card on Home, its section and tile on the Products page. Passenger Car (yellow saloon; the client's BMW M5 since row 61), Competition (05-motorsports: the PRINCE single-seater; replaced by real PRINCE cars, row 60), Commercial Vehicle (PRINCE truck, also the Become a Distributor banner), Powersports (also the P-10 card on Home), Industrial (refinery on the water) and Marine (two boats, both replaced by the client's plain black one, row 61). The banners show them lightly shaded, as Motorsport's is. The truck, refinery and liveried boat came square at 1254px, so their banners are a close crop and a little soft on a wide screen; wide versions at 2560 x 1440 would make them sharp. On these spots they replace the old pour, truck and boat photographs, the stock Ducati, the racing line-up and the Facebook racing photograph; all but the pour (still on Technology, FAQ and Company) are off the site. The Company banner (refinery at night) still waits for a photograph |
| 56 | "COMPETITION" crossed out, "Motorsports" written in (Home, December 13) | The category is Motorsports everywhere it is named: the menu, the footer, Home, the Products page, its banner and page titles, the breadcrumbs of its product pages, the Motorsport page and `llms.txt` (`build-products.py` names it; the document still says Competition). Its address stays `/products/competition/`, so no link breaks; it can move to `/products/motorsports/` with a redirect if wanted. "Performance Proven in Competition" and the packs' "Competition-Grade" are not the category's name and stay |
| 57 | The client's 2027 pack shots (a Drive folder, December 14) | 28 pack shots, each on its product's page, card and type line-up: ATF EUROSPEC 7GT, 8HP, 9GT, 9HP and AW-2 (Passenger Car, their first); 50/50 ANTIFREEZE G11 HOAT, G12/G12+ OAT, G12++/G13 Si-OAT and G12 EVO (new packs, G12 EVO its first); FSR 5W-40, FSR 10W-40, FSR GT ENDURANCE 10W-50 and 15W-50, FSR GT EXTREME 10W-60, BRAKE FLUID GT RACING and GT COOLING purple (1 L) and light blue (4 L) (Motorsports: the new design replaces the old "GT Racing" jugs and bottles, also on P-9 ESTER's FSR card); D1 SPORT 10W-30 and 10W-40 (the 8 L pail), HD ELC (OAT), HD ELC NOAT and HD (SCA) coolants (Commercial Vehicle); MAXX GOLD 2T, MAXX ULTRA 2T, MAXX SCOOTER GEAR OIL, MAXX COOL SPORT and FACTORY, MAXX CHAIN LUBE (Powersports). They sit in `tools/data/packs/` (not committed) and are cut out by `build-products.py` as studio renders: only pure white is ground, so the white plastic jugs stay whole |
| 58 | "Change the cursor, I did not like this circle cursor" (December 14) | The gold ring that followed the pointer, and its dot, are gone from every page: the visitor's own pointer shows everywhere, the arrow and the hand on links. `tools/checks/shell.js` checks it |
| 59 | Three notes (December 14) | The annual blending (and production) capacity is 80,000 MT, not more than 100,000, as the client's director confirmed: Home's text and figure, Become a Distributor, Company, the FAQ answer (`CUTS` in `build-faq.py`) and `llms.txt`. The FS1 pair on Home, Technology and P-9 ESTER is FS1 5W-30 in front and FS1 EUROGEN 0W-30 behind it. The P-9 series run FSR, FS1, FS1 EUROGEN, FS1 TECHNICA (row 34) |
| 60 | Ten notes (December 14, later) | Cards: "this boat is too fake, just use speedboat or outboard without prince livery": Marine's card was the client's own wide speedboat for a day (now row 61). "Put real Prince racing car image, potentially the M2": Motorsports' card is the PRINCE BMW 2 Series at the Nürburgring (Drive); its photographs are 960px, too small for a banner, so the banner is the GP3 car at Spa (Drive). "The latest BMW M5 in Speed Yellow": a free-licence photograph of one stood in for a day (now row 61). The Products page now shows each category photograph whole at its own 5:4 shape, so a phone no longer crops it to a narrow band. Company: annual base oil supply volume >35,000 MT, not >40,000 (also `llms.txt`). The international footprint is the client's list: the United Kingdom, Australia, China, Mongolia, Saudi Arabia, Oman, India, Vietnam, Thailand, Cambodia, Myanmar, Malaysia, Indonesia, the Philippines, Maldives, Egypt, Ethiopia, Kenya, Papua New Guinea, Fiji (Company, Become a Distributor, Home's search data, `llms.txt`); the map gains Mongolia ("Add Mongolia"), Cambodia and Myanmar, and loses Bangladesh, which the list leaves out. Marine comes before Industrial everywhere (menu, footer, Home, the Products page). Marine runs MARINO GOLD 4T, MARINO SILVER 4T, then MARINO RACING 4T; the RACING range no longer lists ULTRA-PERFORMANCE 80W-90, which is MARINO GEAR OIL GL-5 80W-90 under another name ("since below gear oil shown"); its page leads there (`DUPLICATES`, `REMOVED` in `build-products.py`). "Where to download the technical data sheet": row 61 |
| 61 | Data sheets and three pictures (December 15) | "The technical sheets need to be put in all products to download in pdf." 116 sheets came in a Drive folder; 115 are on the site, on 116 product pages (the Powersports DOT 4 page offers Passenger Car's sheet), and the P-9 and P-10 ESTER pages list those of their series where their "Content to come" block waited for them. Each is published as sent, only its document title set (all were titled "PowerPoint Presentation"). **Left out:** SUPER-SHIFT GL-4/GL-4+ SAE 75W-80, whose sheet holds the PRO-SHIFT MTF GL-4 75W-85 text, approvals and figures under its own heading. Two slips to tell the client of, published as they are: the FSe 0W-16 sheet lists ILSAC GF-6A where its heading and text say GF-6B, and the FS1 EUROGEN 5W-30 C3 sheet says "requiring SAE 0W-30" in its Scope of Application. The products still without a sheet are under Placeholders. Pictures, from `Website Images/`: the yellow BMW M5 (Passenger Car), the plain black speedboat (Marine), each on its card, the Products page and its banner, and the yellow Aston Martin (Home's P-9 card). The photo banners no longer zoom 10% past their sides, which cut the boat's bow |
| 62 | The real AirAsia A320 (December 16) | "Use [this] image in place of the image used in the thumbnail of PRINCE LUBRICANTS × AirAsia": Our Company's AirAsia card shows the A320 9M-AHL itself in PRINCE livery (`Website Images/`), where the model from the launch stood in, whole from nose to tail on every screen (story photographs keep their 3:2 shape on a phone or tablet). It is a Planespotters.net photograph, "Photo Copyright © Azimi Iahra": its credit strip is cut off and the card credits him on the picture. The photograph is his, so the client needs his permission to use it on the live site. The story page itself still opens on the model, as the start of its launch gallery |
| 63 | Launch (December 17) | "Make the site production ready… the contact and become a distributor form should be working… hello@princelubricants.com". The forms email hello@princelubricants.com from the hosting (Forms above), and every address on the site is hello@ (Contact, footer, search data, `llms.txt`, which also gained a Contact section). Live-site work: the `.htaccess` (Deploy), every one of the old site's 278 pages redirected (`OLD_PAGES` in `build-products.py` adds the 97 front, information, series and article pages to the ranges' 172, and 9 its hosting still served unlinked), the review copy marked noindex, the placeholders taken off the pages (Placeholders), the car finder's inline handler moved into site.js for the Content-Security-Policy, old-site products' search descriptions led by their name. Live on December 18 (Deploy: what the launch set on the hosting): the old site backed up and kept, its data sheet links redirected too, PHP 8.2, ChatGPT's and Claude's crawlers let through the host's firewall; every page, link, file and old address checked on the live site, and a test enquiry sent from each form. Still open: the contact page's address is UOB Plaza 1, 80 Raffles Place, while the client's 2027 data sheets give 9 Raffles Place, #22-01 Republic Plaza: which is current? And the sitemap is to be submitted in Google Search Console, where the domain is already verified (its DNS has Google's TXT record) |
| 64 | One set of figures, and posters (December 21) | "Can you ensure the information is same all through the site, there are different figures on FAQs and heading and different pages": an answer engine set the FAQ's "nearly 20,000 MT" of base oil storage against ">15,000 MT" everywhere else, and Google showed the Company page's figures read mid-way through their count-up (">2,770MT ANNUAL BASE OIL SUPPLY VOLUME"). The figures no longer count up, the FAQ says more than 15,000 metric tonnes (`CUTS` in `build-faq.py`), the Products page no longer counts its products ("remove all the numbers", row 49) nor `llms.txt` its categories', and `tools/facts.test.js` fails any page that gives another figure. "On the website do a download for poster... our customers are mainly focus on offline... if you search on Google D1 GOLD, very few images": a poster for each of 38 series (Build: `build-posters.py`), offered on its products' pages, its series' section and the new Posters & Data Sheets page (`/downloads/`, in the Products menu and the footer), which also lists every data sheet; every pack shot's alt text names its product and pack, and `sitemap.xml` lists every page's pictures. Live on December 21. Still open: is the storage more than 15,000 MT, or nearly 20,000, as the client's spreadsheet said? |
| 65 | The 2027 pack shots again (December 24) | The client sent the Drive folder of row 57 once more, to update the images. All 28 files are the ones already on the site, byte for byte, each on its own product. Eight of them were badly cut out, though: white shreds and torn floor shadows round MAXX COOL SPORT and FACTORY, MAXX CHAIN LUBE, MAXX SCOOTER GEAR OIL, BRAKE FLUID GT RACING and MAXX GOLD 2T, and white behind the wire handles of the two D1 SPORT pails. They are cut again (`TRACED` in `build-products.py`), and the six posters that show them are redrawn |

## Placeholders

What the client still has to send. Until the launch each gap was a labelled slot on its page;
the live site shows none: a product without a pack shot shows the drawn shape of its pack,
and the blocks that waited for a story, test data or logos are gone until they come.

- **Pack shots:** Passenger Car: FS1 TECHNICA 0W-30 C2, 5W-30 C4 and 5W-30 A7/B7; FS SUPER
  0W-20 SP-RC and 0W-30 SP-RC; SS SUPER 10W-40; ATF EUROSPEC 7GT FE+; ATF LV and ATF SV
  MULTI-VEHICLE (also in Commercial Vehicle); DCT MAGNA LV; PRO-SHIFT MTF 75W-85. Commercial
  Vehicle: D1 PLUS 10W-30 and 10W-40. Motorsports and Powersports have them all. PNG on white,
  as the others.
- **Photography:** the Expo 2017 stand (the Company card and its story page show a stand-in,
  row 48), and photographs for a gallery on the Expo 2017 story page.
- **Official marks:** the ISO 9001:2015, API ENERGY, API STARBURST, ACEA and EELQMS logos
  (Company).
- **Content:** the full AirAsia and Expo 2017 stories, and the P-9 and P-10 test data.
- **Data sheets** (65 products; their pages have no button until one comes): Passenger Car:
  SUPER-SHIFT GL-4/GL-4+ 75W-80 (the right one) and POWER STEERING FLUID WITH STOP LEAK.
  Motorsports: GT COOLING light blue and purple. Commercial Vehicle: Devo ALL FLEET 15W-40 and
  20W-50, ATF HD, ATF HD PRO FLEET, SUPER-SHIFT GL-5 SAE 140 and the HD coolant. Powersports:
  FORK OIL 5W and 10W, MAXX COOL SPORT and FACTORY, MAXX CHAIN LUBE. Every Marine (33) and
  Industrial (17) product.
