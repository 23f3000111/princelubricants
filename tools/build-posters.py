"""
Product posters to download: one A4 poster for each series that has pack shots, to print for a
shop or workshop wall, or to share on WhatsApp and social media. "On the website do a download
for poster... our customers are mainly focus on offline" (the client, 2026-12-21).

    python -P tools/build-posters.py            every poster
    python -P tools/build-posters.py d1-gold    only those whose file name has "d1-gold"

In:
  docs/content/products.json      the catalogue (build-products.py)
  tools/data/oldsite/raw/,        the pack shots at full size, as build-products.py finds them
  tools/data/packs/               (not committed)
  assets/img/photo/cat-*.webp     the client's photograph of each market (the category banners)
  tools/data/Oswald.ttf, Inter.ttf  the site's typefaces
Out:
  assets/posters/<name>.pdf        A4 to print: vector type and QR code, the picture at 200 dpi
  assets/posters/<name>.jpg        the same at 150 dpi (1240 x 1754), to share
  assets/posters/<name>-sm.webp    the same, small, for the Downloads page
  docs/content/posters.json        each poster: its series, products, files and sizes

A poster says what the series is (its document's product type), its own line, its grades, its
standards and its packs, and leads to its page on the site by a QR code. No address is printed:
the client has still to say which office is current.

Needs Pillow, numpy and scipy (as build-products.py), reportlab, fontTools and PyMuPDF.
Afterwards: node tools/build-catalogue.js, then node tools/build.js.
"""
import importlib.util
import json
import re
import sys
import tempfile
from collections import Counter
from pathlib import Path

import fitz
import numpy as np
from fontTools.ttLib import TTFont as FontFile
from fontTools.varLib.instancer import instantiateVariableFont
from PIL import Image, ImageDraw, ImageFilter
from reportlab.graphics import renderPDF
from reportlab.graphics.barcode.qr import QrCodeWidget
from reportlab.graphics.shapes import Drawing
from reportlab.lib.colors import Color, HexColor
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

ROOT = Path(__file__).resolve().parent.parent
CATALOGUE = ROOT / "docs" / "content" / "products.json"
OUT = ROOT / "assets" / "posters"
OUT_JSON = ROOT / "docs" / "content" / "posters.json"
FONTS = ROOT / "tools" / "data"
PHOTOS = ROOT / "assets" / "img" / "photo"
LOGO = ROOT / "assets" / "img" / "brand" / "logo.png"
ORIGIN = "https://www.princelubricants.com"

spec = importlib.util.spec_from_file_location("build_products", Path(__file__).resolve().parent / "build-products.py")
products = importlib.util.module_from_spec(spec)
spec.loader.exec_module(products)
products.PACK_HEIGHT = 10 ** 6          # a poster is printed: the packs at full size, not the site's 600 px

W, H = A4                               # 595.3 x 841.9 pt
ART_DPI, JPG_DPI, PREVIEW_W = 200, 150, 480
JPG_SIZE = (1240, 1754)
GOLD, GOLD2, INK = HexColor("#ffd700"), HexColor("#ffc200"), HexColor("#111111")
WHITE = HexColor("#ffffff")
GENERIC = {"18l-drum", "200l-drum"}     # the drums every bulk oil is shown in: not this series' own pack
UMBRELLAS = {"MAXX"}                    # a brand over several series, not a series itself
FOOTER_H = 104
MAX_PACKS = 4
# The tallest a pack stands, by how many stand side by side.
PACK_H = {1: 380, 2: 350, 3: 330, 4: 310}
# Packs side by side: the middle ones in front, the outer ones a little smaller behind them.
FAN = {1: ([1], 0), 2: ([1, 1], 0.05), 3: ([0.86, 1, 0.86], 0.18), 4: ([0.86, 1, 1, 0.86], 0.16)}
# The client's own photograph of each market, and where to centre it in the band.
PHOTO = {"passenger-car": ("cat-passenger-car.webp", 0.70, 0.55), "competition": ("cat-competition.webp", 0.5, 0.6),
         "commercial-vehicle": ("cat-commercial-vehicle.webp", 0.55, 0.58), "powersports": ("cat-powersports.webp", 0.32, 0.4),
         "industrial": ("cat-industrial.webp", 0.5, 0.35), "marine": ("cat-marine.webp", 0.62, 0.56)}


def px(pt):
    return round(pt * ART_DPI / 72)


# ---------------------------------------------------------------------------------------------
# What each poster shows


def own(range_):
    return [p for p in range_["products"] if "page" not in p]


def common_prefix(names):
    """The words every name starts with: "BRAKE & CLUTCH FLUID" for DOT 3, DOT 4 and DOT 5.1."""
    words = [n.split() for n in names]
    out = []
    for column in zip(*words):
        if len(set(column)) != 1:
            break
        out.append(column[0])
    # A family name never ends on a grade or a joining word.
    while out and (re.match(r"^(SAE|DOT|\d)", out[-1]) or out[-1] in {"&", "AND", "-"}):
        out.pop()
    return " ".join(out)


def bare(name):
    return re.sub(r"^PRINCE®?\s+", "", name).strip()


def grades_of(names, family, standards):
    """What tells each product apart on its series' poster: "5W-30" for D1 GOLD SAE 5W-30 CK-4/SN
    (its API category is on the standards line already), "LIGHT BLUE" for GT COOLING LIGHT BLUE
    RACING COOLANT. A grade that the short form would make two of keeps its other words."""
    words = family.split()
    rests = []
    for name in names:
        rest = name.split()
        if [w.upper() for w in rest[:len(words)]] == [w.upper() for w in words]:
            rest = rest[len(words):]
        if not rest:                     # the plain one of its family: called by its last word
            rest = words[-1:]
        rest = [w for w in rest if w != "SAE" and f"API {w}" not in standards]
        if not rest or all("°" in w for w in rest):
            rest = words[-1:] + rest         # "HD −37°C", not "−37°C", for the plain HD coolant
        rests.append(rest)
    # Words every grade ends with and that say nothing apart ("RACING COOLANT"), not a temperature.
    while all(len(r) > 1 for r in rests) and len({r[-1] for r in rests}) == 1 and not re.search(r"\d", rests[0][-1]):
        rests = [r[:-1] for r in rests]
    full = [" ".join(r).upper() for r in rests]
    short = []
    for r, f in zip(rests, full):
        m = re.match(r"^(\d+W-\d+|\d+)$", r[0]) if r else None
        short.append(m.group(1) if m and not re.match(r"^\d+/\d+", r[0]) else f)
    return short if len(set(short)) == len(short) else full


def first_sentence(text, longest=220):
    m = re.match(r"(.+?[.!?])(\s|$)", text.strip())
    s = m.group(1) if m else text.strip()
    return s if len(s) <= longest else ""


def size_label(s):
    return re.sub(r"\s*(Litres?|Liters?|L)\b\.?", "L", s.strip(), flags=re.I).replace(" ", "")


def pack_litres(image):
    m = re.search(r"(?:^|-)(\d+(?:\.\d+)?)l(?:-|$)", image)
    return float(m.group(1)) if m else None


def choose_packs(items):
    """Up to four packs: the first of each product, then its other sizes while there is room."""
    chosen = []
    for p in items:
        first = next((i for i in p.get("images", []) if i not in GENERIC), None)
        if first and first not in chosen:
            chosen.append(first)
    for p in items:
        for i in p.get("images", [])[1:]:
            if len(chosen) >= 3:
                break
            if i not in GENERIC and i not in chosen:
                chosen.append(i)
    return chosen[:MAX_PACKS]


def plan(catalogue):
    """Every poster: a series with its own pack shots."""
    out = []
    for cat in catalogue["categories"]:
        groups = [(t, r) for t in cat["types"] for r in t["ranges"]] if cat.get("types") else [(None, r) for r in cat["ranges"]]
        for type_, r in groups:
            items = own(r)
            packs = choose_packs(items)
            if not items or not packs:
                continue
            names = [bare(p["name"]) for p in items]
            titled = bool(r.get("title"))
            family = r["title"] if titled else (common_prefix(names) if len(names) > 1 else "")
            if family in UMBRELLAS:
                family = ""                  # MAXX GOLD 2T and MAXX ULTRA 2T: the type names them
            generic = not family and len(items) > 1
            title = family or (names[0] if len(items) == 1 else type_["title"] if type_ else r["title"])
            # Set in capitals, as the site sets its headings, but for a name whose small letter is
            # part of it: FSe.
            title = title if re.search(r"\b[A-Z]{2,}[a-z]\b", title) else title.upper()
            facts = [dict(p.get("facts", [])) for p in items]
            kinds = Counter(f["Product Type"] for f in facts if f.get("Product Type"))
            standards = []
            for p in items:
                for s in (p.get("spec") or "").split(" · "):
                    s = s.strip()
                    if not s or s.endswith(":"):
                        continue             # the old site's "...meets the following specifications:"
                    for part in (s.split(", ") if not p.get("facts") else [s]):
                        if part.strip() and part.strip() not in standards:
                            standards.append(part.strip())
            line = (r.get("desc") or "").strip()
            kind = kinds.most_common(1)[0][0] if kinds else ""
            if not kind and line and len(line) <= 60:
                kind, line = line, ""        # the old site's short range lines say what it is
            if not line:
                line = first_sentence((items[0].get("intro") or [""])[0])
            sizes = []
            for p in items:
                for s in p.get("sizes", []):
                    label = size_label(s)
                    if label and label not in sizes:
                        sizes.append(label)
            if type_:
                page = f"/products/{cat['id']}/{type_['id']}/" + (f"#{r['id']}" if titled else "")
            else:
                page = f"/products/{cat['id']}/#{r['id']}"
            out.append({
                "category": cat["id"], "categoryName": cat["name"],
                "type": type_["id"] if type_ else None, "typeTitle": type_["title"] if type_ else None,
                "range": r["id"], "title": title, "generic": generic, "kind": kind, "line": line,
                "grades": grades_of(names, family, standards) if len(items) > 1 else [],
                "standards": standards[:6], "sizes": sizes, "packs": packs,
                "products": [f"{cat['id']}/{p['id']}" for p in items], "page": page,
            })
    # A file name says the series; a type's name, which two categories share, says its category too.
    seen = Counter(products.slug(p["title"]) for p in out)
    for p in out:
        name = products.slug(p["title"])
        if p["generic"] or seen[name] > 1:
            name = f"{p['category']}-{name}"
        p["name"] = f"prince-{name}-poster"
    names = [p["name"] for p in out]
    if len(names) != len(set(names)):
        raise SystemExit(f"two posters named alike: {sorted(n for n in names if names.count(n) > 1)}")
    return out


# ---------------------------------------------------------------------------------------------
# The picture: the ground, the photograph, the light behind the packs, the packs and their
# reflections


def pack_images():
    found = {}
    for folder, strict in ((products.CRAWL / "raw", False), (products.NEW_PACKS, True)):
        for f in folder.glob("*.png"):
            found[products.image_name(f.name)] = (f, strict)
    return found


def radial(size, centre, radius, rgb, peak):
    w, h = size
    y, x = np.ogrid[:h, :w]
    d = np.sqrt((x - centre[0]) ** 2 + ((y - centre[1]) * 1.15) ** 2) / radius
    a = np.clip(1 - d, 0, 1) ** 1.8 * peak
    layer = np.zeros((h, w, 4), np.uint8)
    layer[..., :3] = rgb
    layer[..., 3] = (a * 255).astype(np.uint8)
    return Image.fromarray(layer, "RGBA")


def photo_band(width, category, band_h):
    """The category's photograph across the page, darkened, fading into the navy above and below,
    so the packs stand in front of it and the type around it reads."""
    name, fx, fy = PHOTO[category]
    with Image.open(PHOTOS / name) as src:
        src = src.convert("RGB")
        scale = max(width / src.width, band_h / src.height)
        im = src.resize((round(src.width * scale), round(src.height * scale)), Image.LANCZOS)
    left = min(max(0, round(im.width * fx - width / 2)), im.width - width)
    upper = min(max(0, round(im.height * fy - band_h / 2)), im.height - band_h)
    im = im.crop((left, upper, left + width, upper + band_h))
    rgb = np.asarray(im, np.float32) * 0.5
    y = np.linspace(0, 1, band_h)[:, None]
    fade = np.clip(np.minimum(y / 0.32, (1 - y) / 0.24), 0, 1) ** 1.4
    x = np.linspace(-1, 1, width)[None, :]
    alpha = (fade * (1 - 0.35 * x ** 2) * 255).astype(np.uint8)
    return Image.fromarray(np.dstack([rgb.astype(np.uint8), alpha]), "RGBA")


def art(poster, sources, floor_pt, top_pt):
    """The poster's picture at 200 dpi: navy, the category's photograph behind the packs, a warm
    light, and the packs standing on a dark floor with their reflection."""
    size = (px(W), px(H))
    w, h = size
    top = np.array([10, 10, 24], np.float32)
    bottom = np.array([4, 4, 12], np.float32)
    t = np.linspace(0, 1, h)[:, None, None]
    ground = (top * (1 - t) + bottom * t).repeat(w, axis=1).astype(np.uint8)
    im = Image.fromarray(ground, "RGB").convert("RGBA")
    floor = h - px(floor_pt)
    ceiling = h - px(top_pt)
    band_top = ceiling - px(30)
    im.alpha_composite(photo_band(w, poster["category"], floor + px(40) - band_top), (0, band_top))

    n = len(poster["packs"])
    scales, overlap = FAN[n]
    litres = [pack_litres(i) or 4 for i in poster["packs"]]
    mixed = len({round(v) for v in litres}) > 1
    raw = []
    for name, l in zip(poster["packs"], litres):
        path, strict = sources[name]
        raw.append((products.key_white(path, strict=strict), 0.80 if mixed and l <= 1 else 1))
    # The tallest height that fits: the room above the floor, the page's width, the pack's own limit.
    unit = [p.width / p.height * s * f for (p, f), s in zip(raw, scales)]
    span = sum(unit) - overlap * sum(min(a, b) for a, b in zip(unit, unit[1:]))
    tall = max(s * f for (_, f), s in zip(raw, scales))
    base = min((floor - ceiling) / tall, px(W - 60) / span, px(PACK_H[n]) / tall)
    cuts = []
    for (p, f), s in zip(raw, scales):
        height = base * s * f
        cuts.append(p.resize((max(1, round(p.width * height / p.height)), round(height)), Image.LANCZOS))
    xs, x = [], (w - base * span) / 2
    for i, c in enumerate(cuts):
        if i:
            x -= overlap * min(cuts[i - 1].width, c.width)
        xs.append(round(x))
        x += c.width
    glow_h = base * tall
    im.alpha_composite(radial(size, (w / 2, floor - glow_h * 0.45), glow_h * 1.0, (255, 194, 0), 0.30))
    im.alpha_composite(radial(size, (w / 2, floor - glow_h * 0.1), glow_h * 0.65, (255, 215, 0), 0.16))
    shadow = Image.new("RGBA", size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(shadow)
    for c, x in zip(cuts, xs):
        draw.ellipse((x - c.width * 0.04, floor - px(8), x + c.width * 1.04, floor + px(8)), fill=(0, 0, 0, 210))
    im.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(px(6))))
    # The outer packs first, so the middle ones stand in front.
    order = sorted(range(n), key=lambda i: (scales[i], -abs(i - (n - 1) / 2)))
    for i in order:
        c, x = cuts[i], xs[i]
        r = c.transpose(Image.FLIP_TOP_BOTTOM).crop((0, 0, c.width, c.height // 4))
        fade = np.linspace(0.20, 0, r.height)[:, None]
        alpha = (np.asarray(r.getchannel("A"), np.float32) * fade).astype(np.uint8)
        r.putalpha(Image.fromarray(alpha, "L"))
        im.alpha_composite(r, (x, floor + px(2)))
    for i in order:
        im.alpha_composite(cuts[i], (xs[i], floor - cuts[i].height))
    return im.convert("RGB")


# ---------------------------------------------------------------------------------------------
# The type: vector, over the picture


def fonts(tmp):
    """The site's two variable typefaces, as the fixed weights a PDF embeds."""
    wanted = {"Oswald-Bold": ("Oswald.ttf", {"wght": 700}), "Oswald-SemiBold": ("Oswald.ttf", {"wght": 600}),
              "Oswald-Medium": ("Oswald.ttf", {"wght": 500}), "Inter": ("Inter.ttf", {"wght": 400, "opsz": 14}),
              "Inter-Medium": ("Inter.ttf", {"wght": 500, "opsz": 14}), "Inter-SemiBold": ("Inter.ttf", {"wght": 600, "opsz": 14}),
              "Inter-Bold": ("Inter.ttf", {"wght": 700, "opsz": 14})}
    for name, (file, axes) in wanted.items():
        font = instantiateVariableFont(FontFile(FONTS / file), axes)
        out = Path(tmp) / f"{name}.ttf"
        font.save(out)
        pdfmetrics.registerFont(TTFont(name, str(out)))


def width(text, font, size, track=0):
    return pdfmetrics.stringWidth(text, font, size) + track * max(0, len(text) - 1)


def wrap(text, font, size, room, track=0):
    lines, line = [], ""
    for word in text.split():
        trial = f"{line} {word}".strip()
        if line and width(trial, font, size, track) > room:
            lines.append(line)
            line = word
        else:
            line = trial
    if line:
        lines.append(line)
    return lines


def put(c, text, x, y, font, size, colour, track=0, align="left"):
    w = width(text, font, size, track)
    if align == "center":
        x -= w / 2
    elif align == "right":
        x -= w
    t = c.beginText(x, y)
    t.setFont(font, size)
    t.setCharSpace(track)
    t.setFillColor(colour)
    t.textOut(text)
    c.drawText(t)
    return w


HEAD_ROOM = W - 2 * 44
PILL = {"size": 12.5, "pad": 11, "gap": 7, "height": 24, "row": 31}
DOT = "  \u00b7  "


def measure(poster):
    """Where everything goes, from the top and from the foot up; the packs get the room between."""
    L = {"head": [], "kind": [], "line": [], "rows": [], "std": [], "sizes": None}
    y = H - 118
    for size in range(84, 39, -2):
        if width(poster["title"], "Oswald-Bold", size) <= HEAD_ROOM:
            L["head"] = [(poster["title"], size, y - size * 0.86)]
            y -= size * 1.02
            break
    else:
        for line in wrap(poster["title"], "Oswald-Bold", 46, HEAD_ROOM)[:2]:
            L["head"].append((line, 46, y - 46 * 0.86))
            y -= 46 * 1.04
    if poster["kind"]:
        for line in wrap(poster["kind"].upper(), "Inter-SemiBold", 10.5, W - 110, 1.2)[:2]:
            L["kind"].append((line, y - 12))
            y -= 15
        y -= 4
    if poster["line"]:
        for line in wrap(poster["line"], "Inter", 9.6, W - 150)[:3]:
            L["line"].append((line, y - 12))
            y -= 13.4
    L["top"] = y - 22

    y = FOOTER_H + 22
    if poster["sizes"]:
        L["sizes"] = ("AVAILABLE IN  " + DOT.join(poster["sizes"]), y)
        y += 17
    if poster["standards"]:
        lines = wrap(DOT.join(poster["standards"]).upper(), "Inter-Bold", 8.6, W - 100, 0.8)
        if len(lines) > 2:
            lines = lines[:2]
            lines[1] = lines[1].rstrip(" \u00b7") + " \u2026"
        for i, line in enumerate(reversed(lines)):
            L["std"].insert(0, (line, y + 13 * i))
        y += 13 * (len(lines) - 1) + 14
    labels = poster["grades"]
    if len(labels) > 9:
        labels = labels[:8] + [f"+{len(labels) - 8} MORE"]
    rows, row, used = [], [], 0
    for label in labels:
        w = width(label, "Oswald-Medium", PILL["size"], 0.6) + 2 * PILL["pad"]
        if row and used + PILL["gap"] + w > HEAD_ROOM:
            rows.append(row)
            row, used = [], 0
        row.append((label, w))
        used += (PILL["gap"] if used else 0) + w
    if row:
        rows.append(row)
    rows = rows[:3]
    for i, r in enumerate(reversed(rows)):
        L["rows"].insert(0, (r, y + PILL["row"] * i))
    if rows:
        y += PILL["row"] * len(rows) - PILL["gap"]
    L["floor"] = y + 30
    return L


def qr(c, url, x, y, side):
    widget = QrCodeWidget(url, barLevel="M")
    x0, y0, x1, y1 = widget.getBounds()
    d = Drawing(side, side, transform=[side / (x1 - x0), 0, 0, side / (y1 - y0), 0, 0])
    d.add(widget)
    renderPDF.draw(d, c, x, y)


def page(poster, L, art_jpeg, out):
    c = canvas.Canvas(str(out), pagesize=A4)
    c.setTitle(f"PRINCE LUBRICANTS {poster['title']} poster")
    c.setAuthor("PRINCE LUBRICANTS")
    c.setSubject(f"{poster['title']}: {poster['kind'] or poster['categoryName']}")
    c.setCreator("www.princelubricants.com")
    c.drawImage(str(art_jpeg), 0, 0, W, H)

    # The top: the logo, and where the series sits in the range.
    logo_h = 40
    with Image.open(LOGO) as logo:
        lw = logo_h * logo.width / logo.height
    c.drawImage(str(LOGO), 40, H - 40 - logo_h, lw, logo_h, mask="auto")
    put(c, poster["categoryName"].upper(), W - 40, H - 56, "Oswald-SemiBold", 12, GOLD, 2.2, "right")
    if poster["typeTitle"] and not poster["generic"] and poster["typeTitle"] != poster["title"]:
        put(c, poster["typeTitle"].upper(), W - 40, H - 72, "Inter-SemiBold", 6.8, Color(1, 1, 1, alpha=0.62), 1.1, "right")
    c.setStrokeColor(Color(1, 0.84, 0, alpha=0.45))
    c.setLineWidth(0.8)
    c.line(40, H - 98, W - 40, H - 98)

    # The series: its name, what it is, its own line.
    for text, size, y in L["head"]:
        put(c, text, W / 2, y, "Oswald-Bold", size, GOLD, align="center")
    for text, y in L["kind"]:
        put(c, text, W / 2, y, "Inter-SemiBold", 10.5, WHITE, 1.2, "center")
    for text, y in L["line"]:
        put(c, text, W / 2, y, "Inter", 9.6, Color(1, 1, 1, alpha=0.78), 0, "center")

    # Under the packs: the grades, the standards, the packs it comes in.
    p = PILL
    for row, bottom in L["rows"]:
        total = sum(w for _, w in row) + p["gap"] * (len(row) - 1)
        x = (W - total) / 2
        for label, w in row:
            c.setStrokeColor(GOLD)
            c.setLineWidth(1.1)
            c.setFillColor(Color(0.02, 0.02, 0.07, alpha=0.78))
            c.roundRect(x, bottom, w, p["height"], p["height"] / 2, stroke=1, fill=1)
            put(c, label, x + w / 2, bottom + 7.6, "Oswald-Medium", p["size"], WHITE, 0.6, "center")
            x += w + p["gap"]
    for text, y in L["std"]:
        put(c, text, W / 2, y, "Inter-Bold", 8.6, GOLD2, 0.8, "center")
    if L["sizes"]:
        text, y = L["sizes"]
        put(c, text, W / 2, y, "Inter-Medium", 8.2, Color(1, 1, 1, alpha=0.72), 1, "center")

    # The foot: gold, the address on the web, and a code that leads there.
    c.setFillColor(GOLD)
    c.rect(0, 0, W, FOOTER_H, stroke=0, fill=1)
    put(c, "WWW.PRINCELUBRICANTS.COM", 40, FOOTER_H - 40, "Oswald-Bold", 21, INK, 0.6)
    put(c, f"hello@princelubricants.com{DOT}+65 9114 8735", 40, FOOTER_H - 58, "Inter-SemiBold", 9.4, INK)
    put(c, "Manufactured in Singapore by PRINCE GLOBAL PTE. LTD.", 40, FOOTER_H - 78, "Inter", 7.4, HexColor("#3a3000"))
    put(c, "Licensed by PRINCE OIL INC. U.S.A.", 40, FOOTER_H - 89, "Inter", 7.4, HexColor("#3a3000"))
    side, pad = 66, 5
    qx, qy = W - 40 - side, (FOOTER_H - side) / 2 + 6
    c.setFillColor(WHITE)
    c.roundRect(qx - pad, qy - pad, side + 2 * pad, side + 2 * pad, 6, stroke=0, fill=1)
    qr(c, ORIGIN + poster["page"], qx, qy, side)
    put(c, "SCAN FOR SPECIFICATIONS", qx - 14, qy + side - 10, "Inter-Bold", 7, INK, 0.6, "right")
    put(c, "& DATA SHEETS", qx - 14, qy + side - 20, "Inter-Bold", 7, INK, 0.6, "right")
    c.showPage()
    c.save()


def raster(pdf, jpg, preview):
    with fitz.open(pdf) as doc:
        pix = doc[0].get_pixmap(dpi=JPG_DPI)
        im = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
    if im.size != JPG_SIZE:              # A4 at 150 dpi is 1240.2 x 1753.9: the renderer rounds up
        im = im.resize(JPG_SIZE, Image.LANCZOS)
    im.save(jpg, "JPEG", quality=82, optimize=True, progressive=True)
    small = im.resize((PREVIEW_W, round(im.height * PREVIEW_W / im.width)), Image.LANCZOS)
    small.save(preview, "WEBP", quality=80, method=6)


def main(argv):
    only = argv or [""]        # parts of the names of the posters to draw; none draws them all
    catalogue = json.loads(CATALOGUE.read_text(encoding="utf-8"))
    posters = plan(catalogue)
    sources = pack_images()
    missing = sorted({i for p in posters for i in p["packs"] if i not in sources})
    if missing:
        raise SystemExit(f"no full-size pack shot for {missing}")
    OUT.mkdir(parents=True, exist_ok=True)
    made = 0
    with tempfile.TemporaryDirectory() as tmp:
        fonts(tmp)
        for p in posters:
            pdf, jpg, preview = (OUT / f"{p['name']}{ext}" for ext in (".pdf", ".jpg", "-sm.webp"))
            if any(part in p["name"] for part in only):
                art_jpeg = Path(tmp) / f"{p['name']}.jpg"
                L = measure(p)
                art(p, sources, L["floor"], L["top"]).save(art_jpeg, "JPEG", quality=80)
                page(p, L, art_jpeg, pdf)
                raster(pdf, jpg, preview)
                made += 1
            if pdf.exists() and jpg.exists() and preview.exists():
                with Image.open(jpg) as j, Image.open(preview) as s:
                    p.update(pdf=pdf.name, jpg=jpg.name, preview=preview.name, size=list(j.size), previewSize=list(s.size),
                             pdfKb=round(pdf.stat().st_size / 1024), jpgKb=round(jpg.stat().st_size / 1024))
    kept = [p for p in posters if "pdf" in p]
    for p in kept:
        p.pop("packs")
    names = {p["name"] for p in kept}
    for f in OUT.iterdir():
        if f.name.split(".")[0].removesuffix("-sm") not in names:
            f.unlink()
    OUT_JSON.write_text(json.dumps({"posters": kept}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
    size = sum(f.stat().st_size for f in OUT.iterdir()) / 1e6
    print(f"{made} posters written, {len(kept)} in all ({size:.1f} MB in assets/posters/)")


if __name__ == "__main__":
    main(sys.argv[1:])
