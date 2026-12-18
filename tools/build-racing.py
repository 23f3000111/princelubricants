"""
The client's racing photographs, as galleries: one per event, opened from its card on the
Motorsport page, or from any element of a page that carries data-gallery="<event id>".

    python tools/build-racing.py          the photographs, then the pages
    python tools/build-racing.py pages    only the pages

The photographs are the client's own, sent as a Google Drive folder with one folder per event
(December 2026). They are kept as sent in tools/data/racing/<folder>/, which is not committed.
docs/content/racing.json lists the events in the order the Motorsport page shows them, and
each event's photographs in the order its gallery shows them, the first being the one on its
card. An event's title is its Drive folder's name; it names the PRINCE LUBRICANTS sponsored car
and the country, and a photograph may name its own country. A photograph is its number in its
folder (the files sorted by name), its file, and what it shows, which is its alt text. Each
photograph's title, shown under it in the gallery, is "PRINCE LUBRICANTS sponsored [car],
[event], [country]", as the client asked.

For every event it writes, in assets/img/racing/<event id>/:
    <nn>.webp      each photograph, at most 1600 px on its long edge and never enlarged
    <nn>-t.webp    its thumbnail, for the strip under the open gallery
    cover.webp     the event's card: its first photograph, wider for the large first card
A photograph keeps its folder number <nn>, so a page that shows one keeps working when the
gallery's order changes.

Then it fills the pages: the Motorsport page's cards between <!-- @racing --> and
<!-- /@racing -->, the events' names in every ticker between <!-- @ticker --> markers (Home and
Motorsport), and on every page with <!-- @galleries --> markers the galleries that its
data-gallery elements open, as JSON for assets/js/site.js.
"""
import json
import re
import sys
from html import escape
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONTENT = ROOT / "docs" / "content" / "racing.json"
SOURCE = ROOT / "tools" / "data" / "racing"
OUT = ROOT / "assets" / "img" / "racing"
MOTORSPORT = ROOT / "motorsport" / "index.html"

IMAGE = (".jpg", ".jpeg", ".png")
LONG_EDGE = 1600      # a photograph in the open gallery
THUMB = (360, 120)    # a thumbnail in its strip: 120 px tall
COVER = 800           # a card's width
FEATURE = 1440        # the first card's: it takes four places in the grid
SKIP = {".git", ".github", "node_modules", "_site", "dist", "tools", "docs", "partials"}

# The expand icon of the cards, after the site's line icons.
ICON_OPEN = ('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" '
             'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
             '<path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/></svg>')
BRAND = "PRINCE LUBRICANTS"


def sponsor(e):
    """The card's line: the sponsored car, or what the event was for one that is not a race.
    An event the client worded itself (its `line`) says that instead."""
    if e.get("line"):
        return e["line"]
    return f"{BRAND} sponsored {e['car']}" if e["car"] else f"{BRAND} at the {e['title']}"


def caption(e, p):
    """A photograph's title: "PRINCE LUBRICANTS sponsored [car], [event], [country]", the
    country left out where the event's name already ends with it. Where the client wrote an
    event's line itself ("PRINCE LUBRICANTS sponsored GP3 race car in F3 Europe"), every one of
    its photographs carries those words."""
    if e.get("line"):
        return e["line"]
    country = p.get("country", e["country"])
    where = e["title"] if e["title"].endswith(country) else f"{e['title']}, {country}"
    return f"{BRAND} sponsored {e['car']}, {where}" if e["car"] else f"{BRAND} at the {where}"


def load():
    return json.loads(CONTENT.read_text(encoding="utf-8"))["events"]


def folder_files(folder):
    """The folder's photographs as numbered: sorted by name, from 1."""
    return sorted(p.name for p in (SOURCE / folder).iterdir() if p.suffix.lower() in IMAGE)


def name(n):
    return f"{n:02d}"


def check(events):
    """The content is whole: ids, numbers and files agree with each other and the folders."""
    ids = [e["id"] for e in events]
    if len(set(ids)) != len(ids):
        raise SystemExit("racing.json: an event id is used twice")
    for e in events:
        if not e["title"].strip() or not e["country"].strip() or "car" not in e:
            raise SystemExit(f"racing.json: {e['id']} needs its title, car and country")
        numbers = [p["n"] for p in e["photos"]]
        if not numbers or len(set(numbers)) != len(numbers):
            raise SystemExit(f"racing.json: {e['id']} has no photographs, or one twice")
        for p in e["photos"]:
            if not p["alt"].strip():
                raise SystemExit(f"racing.json: {e['id']} photo {p['n']} says nothing about itself")


def images(events):
    from PIL import Image, ImageOps

    for k, e in enumerate(events):
        files = folder_files(e["folder"])
        target = OUT / e["id"]
        target.mkdir(parents=True, exist_ok=True)
        wanted = {"cover.webp"}
        for i, p in enumerate(e["photos"]):
            if files[p["n"] - 1] != p["file"]:
                raise SystemExit(f"{e['folder']}: photo {p['n']} is {files[p['n'] - 1]}, not {p['file']}")
            with Image.open(SOURCE / e["folder"] / p["file"]) as im:
                im = ImageOps.exif_transpose(im).convert("RGB")
                big = im.copy()
                big.thumbnail((LONG_EDGE, LONG_EDGE), Image.LANCZOS)
                big.save(target / f"{name(p['n'])}.webp", "WEBP", quality=80, method=6)
                small = im.copy()
                small.thumbnail(THUMB, Image.LANCZOS)
                small.save(target / f"{name(p['n'])}-t.webp", "WEBP", quality=72, method=6)
                if i == 0:
                    width = FEATURE if k == 0 else COVER
                    cover = im.copy()
                    cover.thumbnail((width, width), Image.LANCZOS)
                    cover.save(target / "cover.webp", "WEBP", quality=80, method=6)
            wanted |= {f"{name(p['n'])}.webp", f"{name(p['n'])}-t.webp"}
        for stale in target.iterdir():
            if stale.name not in wanted:
                stale.unlink()
        size = sum(f.stat().st_size for f in target.iterdir())
        print(f"assets/img/racing/{e['id']}/  {len(e['photos'])} photos  {size // 1024} KB")


def size_of(path):
    from PIL import Image

    with Image.open(path) as im:
        return im.size


def depth(page):
    return len(page.relative_to(ROOT).parts) - 1


def cards(events, root="../"):
    """The Motorsport page's cards, the first one large. Each is its event's anchor, so Home's
    archive can link to it, and counts nothing (the client asked for the numbers to go)."""
    rows = ['<p class="sec-text ev-lead rv">On the grid, in the paddock and on the podium: choose an event to open '
            'its gallery.</p>',
            '<ul class="ev-grid">']
    for k, e in enumerate(events):
        first = e["photos"][0]
        w, h = size_of(OUT / e["id"] / "cover.webp")
        rows.append(
            f'  <li class="ev-card{" ev-card--feature" if k == 0 else ""} rv" id="{e["id"]}" style="--d:{k % 4}">'
            f'<a class="ev-link" href="{root}assets/img/racing/{e["id"]}/{name(first["n"])}.webp" data-gallery="{e["id"]}" '
            f'aria-label="Open the {escape(e["title"])} gallery">'
            f'<img class="ev-img" src="{root}assets/img/racing/{e["id"]}/cover.webp" alt="{escape(first["alt"])}" '
            f'width="{w}" height="{h}" loading="lazy" style="object-position: {e["focus"]}">'
            f'<span class="ev-body"><span class="ev-kind">{escape(e["country"])}</span>'
            f'<span class="ev-title">{escape(e["title"])}</span>'
            f'<span class="ev-sub">{escape(sponsor(e))}</span></span>'
            f'<span class="ev-open" aria-hidden="true">{ICON_OPEN}</span></a></li>')
    rows.append("</ul>")
    return rows


def ticker(events):
    """The events' names, twice, for a ticker's endless scroll."""
    items = "".join(f"<li>{escape(e['title'])}</li>" for e in events)
    return [f'<ul class="ticker-list">{items}</ul>', f'<ul class="ticker-list" aria-hidden="true">{items}</ul>']


def galleries(events, ids, root):
    """The galleries a page opens, as the JSON site.js reads: each photograph is its number,
    its width and height in the gallery, its alt text and its title."""
    by_id = {e["id"]: e for e in events}
    unknown = [i for i in ids if i not in by_id]
    if unknown:
        raise SystemExit(f"no gallery called {', '.join(unknown)} in racing.json")
    entries = []
    for e in events:
        if e["id"] not in ids:
            continue
        photos = []
        for p in e["photos"]:
            w, h = size_of(OUT / e["id"] / f"{name(p['n'])}.webp")
            photos.append([p["n"], w, h, p["alt"], caption(e, p)])
        body = {"title": e["title"], "country": e["country"], "photos": photos}
        entries.append(f"  {json.dumps(e['id'])}: {json.dumps(body, ensure_ascii=False)}")
    lines = ['{"base": ' + json.dumps(f"{root}assets/img/racing/") + ', "galleries": {',
             *[entry + ("," if k < len(entries) - 1 else "") for k, entry in enumerate(entries)],
             "}}"]
    # Nothing in a description can close the script element early.
    return ['<script type="application/json" id="galleries">', *(line.replace("</", "<\\/") for line in lines), "</script>"]


def fill(html, marker, lines):
    """Puts the lines between <!-- @marker --> and <!-- /@marker -->, at the opening marker's indent."""
    block = re.compile(rf"([ \t]*)<!-- @{marker} -->.*?<!-- /@{marker} -->", re.S)
    found = block.search(html)
    if not found:
        raise SystemExit(f"no <!-- @{marker} --> markers")
    pad = found.group(1)
    body = "\n".join(f"{pad}{line}" for line in lines)
    return html[:found.start()] + f"{pad}<!-- @{marker} -->\n{body}\n{pad}<!-- /@{marker} -->" + html[found.end():]


def pages_with(marker):
    for page in sorted(ROOT.rglob("*.html")):
        if SKIP & set(page.relative_to(ROOT).parts):
            continue
        if f"<!-- @{marker} -->" in page.read_text(encoding="utf-8"):
            yield page


def pages_with_galleries():
    return pages_with("galleries")


def pages(events):
    html = MOTORSPORT.read_text(encoding="utf-8")
    html = fill(html, "racing", cards(events))
    MOTORSPORT.write_text(html, encoding="utf-8", newline="\n")
    for page in pages_with("ticker"):
        html = fill(page.read_text(encoding="utf-8"), "ticker", ticker(events))
        page.write_text(html, encoding="utf-8", newline="\n")
    for page in pages_with_galleries():
        html = page.read_text(encoding="utf-8")
        ids = list(dict.fromkeys(re.findall(r'data-gallery="([^"]+)"', html)))
        html = fill(html, "galleries", galleries(events, ids, "../" * depth(page)))
        page.write_text(html, encoding="utf-8", newline="\n")
        print(f"{page.relative_to(ROOT).as_posix()}: {len(ids)} galleries")


def main(only=None):
    events = load()
    check(events)
    if only != "pages":
        images(events)
    pages(events)


if __name__ == "__main__":
    main(*sys.argv[1:2])
