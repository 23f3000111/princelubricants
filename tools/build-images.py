"""
Cuts the site's imagery out of the client's existing banners, and draws the favicon set
and the share image.

    python tools/build-images.py              everything
    python tools/build-images.py categories   only the client's category photographs (CATEGORY)
    python tools/build-images.py drive        only the photographs from the client's Drive (DRIVE)
    python tools/build-images.py stock        only the stock photographs (STOCK)

Sources are in ../Prince Lubricants Images/, the old princelubricants.com banners. Most
of them carry headline type baked into the picture, so every crop box below was chosen
to sit clear of it. Where a sliver of type or a white ground could not be cropped away
on a flat background, it is painted out with that background's own colour. Nothing is
upscaled: these banners are about 1650px wide, so the site sets them under ink
overlays or inside framed panels rather than full-bleed at 2x.

Fonts for the share image (Oswald, Inter) are read from tools/data/, which is not
committed. Fetch them from github.com/google/fonts (ofl/oswald, ofl/inter).
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT.parent / "Prince Lubricants Images"
PHOTO = ROOT / "assets" / "img" / "photo"
BRAND = ROOT / "assets" / "img" / "brand"
DATA = ROOT / "tools" / "data"

GOLD = (255, 215, 0)
INK = (6, 6, 17)

# name: (source, crop box (left, top, right, bottom) or None for the whole frame)
CROPS = {
    "refinery": ("home_1.png", (940, 0, 1651, 680)),      # right of "YOUR ULTIMATE..." headline
    "rig": ("w1.png", (955, 0, 1920, 872)),               # right of "We offer sustainable..."
    "pour": ("p9.png", None),                             # no type in frame
    "lab": ("prince_4.jpg", None),
    "handshake": ("prince_1.jpg", None),
}

# Stock photography under free licences, standing in until the client supplies its own
# (amendment 1, page 3). The downloads live in tools/data/stock/, which is not committed.
#   aston  Eric Joseph on Pexels, photo 35662012 (Pexels licence): a yellow Aston Martin
#          V12 Vantage; no free photograph of a yellow DBS Superleggera could be found
#   beijing  N509FZ on Wikimedia Commons, "Skyline of Beijing CBD with B-5906 approaching
#          (20211016171955).jpg" (CC BY-SA 4.0): Beijing, where the 2017 exhibition was held,
#          standing in for the client's own photographs of its stand. Every page that shows it
#          credits it, as the licence asks.
#   bmw-m5-g90-myle-dsc9764.jpg  Alexander Migl on Wikimedia Commons, "BMW M5 (G90) MYLE
#          Festival 2025 DSC 9764.jpg" (CC BY-SA 4.0): the current BMW M5 in yellow, the
#          Passenger Car card (CATEGORY). The client asked for "the latest BMW M5 in Speed
#          Yellow" (2026-12-14); this is the only free photograph of a yellow one found. Its
#          dealer's number plate and a skip's lettering behind are blurred, and every page that
#          shows it credits it.
# name: (file, crop box or None, widest edge in px)
STOCK = {
    "aston": ("am-front.jpg", (0, 900, 2000, 2250), 1400),
    "beijing": ("beijing-cbd.jpg", None, 1200),
}


# The client's own photographs of its six markets (December 2026), named by category and kept
# as sent in Website Images/ at the top of this folder, which is not committed (2 to 6 MB each).
# Each makes its category's banner, at most 2400 px wide and never enlarged, and its card for
# Home and the Products page: a 5:4 cut around the subject, at most 1200 px wide.
# On 2026-12-14 the client asked for real pictures on three cards, so they come from elsewhere:
#   competition  "real Prince racing car image, potentially the M2": the PRINCE BMW 2 Series
#                at the Nurburgring, from the Drive. Its photographs are 960 px, too small for a
#                banner, so the banner is the real GP3 car at Spa, from the Drive too.
#   passenger-car  "the latest BMW M5 in Speed Yellow": the stock photograph above.
#   marine  "too fake, just use speedboat or outboard without prince livery": the client's own
#           wide speedboat, the banner's, instead of the PRINCE liveried one.
# name: (banner, card or None for the banner's, card box as fractions of it, boxes to blur)
# A plain name is a file in Website Images/; a path is used as it is.
CLIENT = ROOT / "Website Images"
RACING = DATA / "racing"
CATEGORY = {
    "passenger-car": ("01-passenger-car-clean.png", DATA / "stock" / "bmw-m5-g90-myle-dsc9764.jpg",
                      (0.22, 0, 0.986, 1), [(0.715, 0.717, 0.870, 0.811), (0.19, 0.06, 0.26, 0.105)]),
    "commercial-vehicle": ("02-COMMERCIAL VEHICLE.png", None, (0, 0.12, 1, 0.92), []),
    "industrial": ("03-Industrial.png", None, (0, 0.04, 1, 0.84), []),
    "powersports": ("04-powersports.jpg", None, (0, 0, 0.703, 1), []),
    "competition": (RACING / "FIA GP3" / "Mitchell Gilbert, Carlin, Spa 2015-70021.jpg",
                    RACING / "24 Hours of Nurburgring Germany" / "10404251_574119656027163_2806166268242582577_n.jpg",
                    (0.155, 0, 0.98833, 1), []),
    "marine": ("06-marine-clean.png", None, (0.078, 0, 0.781, 1), []),
}
# A banner's widest edge and quality when not 2400 px at 78: the Spa photograph is sharp from edge
# to edge (trees, crowd, kerbs) and weighs 600 KB so; at 2000 px, still wider than a 1920 px
# screen, and 74 it weighs 400 KB.
BANNER = {"competition": (2000, 74)}


def blur_out(img, box):
    """Blurs a box (fractions of the frame) past reading, its edge feathered into the photograph."""
    w, h = img.size
    x0, y0, x1, y1 = round(box[0] * w), round(box[1] * h), round(box[2] * w), round(box[3] * h)
    pad = max(8, (x1 - x0) // 10)
    area = (max(0, x0 - pad), max(0, y0 - pad), min(w, x1 + pad), min(h, y1 + pad))
    soft = img.crop(area).filter(ImageFilter.GaussianBlur(max(12, (x1 - x0) // 25)))
    mask = Image.new("L", soft.size, 0)
    ImageDraw.Draw(mask).rectangle((x0 - area[0], y0 - area[1], x1 - area[0], y1 - area[1]), fill=255)
    img.paste(soft, area[:2], mask.filter(ImageFilter.GaussianBlur(pad / 3)))
    return img


def categories():
    made = []
    opened = lambda f: ImageOps.exif_transpose(Image.open(f if isinstance(f, Path) else CLIENT / f)).convert("RGB")
    for name, (banner, card, box, blurs) in CATEGORY.items():
        img = opened(banner)
        wide = img.copy()
        edge, quality = BANNER.get(name, (2400, 78))
        wide.thumbnail((edge, edge), Image.LANCZOS)
        made.append(save_webp(wide, f"cat-{name}", quality=quality))
        src = opened(card) if card else img
        for b in blurs:
            src = blur_out(src, b)
        w, h = src.size
        cut = src.crop((round(box[0] * w), round(box[1] * h), round(box[2] * w), round(box[3] * h)))
        cut.thumbnail((1200, 1200), Image.LANCZOS)
        made.append(save_webp(cut, f"cat-{name}-card", quality=80))
    return made


# From the client's Drive folder of racing photographs (tools/data/racing/, see build-racing.py):
# the Motorsport hero, the GP3 single-seater at Silverstone, large enough to fill a wide screen;
# and Home's motorsport panel, the same car whole and side on in testing at Barcelona. The panel
# held the old site's F1 banner, a 1651x458 strip, until the client saw the car cut and soft.
# name: (event folder, file, widest edge in px)
DRIVE = {
    "gp3-hero": ("FIA GP3", "Mitch Gilbert, Carlin, GP2 Silverstone 2015-0483.jpg", 2400),
    "gp3-panel": ("FIA GP3", "Mitch Gilbert, Carlin, GP3 Test Barcelona-7317.jpg", 2000),
}


def drive():
    made = []
    for name, (folder, file, edge) in DRIVE.items():
        img = ImageOps.exif_transpose(Image.open(DATA / "racing" / folder / file)).convert("RGB")
        img.thumbnail((edge, edge), Image.LANCZOS)
        made.append(save_webp(img, name, quality=80))
    return made


def stock():
    made = []
    for name, (file, box, edge) in STOCK.items():
        img = Image.open(DATA / "stock" / file).convert("RGB")
        img = img.crop(box) if box else img
        img.thumbnail((edge, edge), Image.LANCZOS)
        made.append(save_webp(img, name))
    return made


def save_webp(img, name, quality=82):
    PHOTO.mkdir(parents=True, exist_ok=True)
    out = PHOTO / f"{name}.webp"
    img.save(out, "WEBP", quality=quality, method=6)
    return out


def p_glyph_mask(height):
    """The P from the client's logo, upsampled and thresholded so it stays crisp."""
    logo = Image.open(SRC / "logo.png").convert("RGBA")
    px = logo.load()
    xs, ys = [], []
    for y in range(22, 80):
        for x in range(15, 62):
            r, g, b, a = px[x, y]
            if a > 200 and r < 90 and g < 90 and b < 90:
                xs.append(x)
                ys.append(y)
    box = (min(xs), min(ys), max(xs) + 1, max(ys) + 1)
    glyph = logo.crop(box).convert("L").point(lambda v: 255 - v)  # dark P -> white mask
    scale = height / glyph.size[1]
    big = glyph.resize((round(glyph.size[0] * scale), height), Image.LANCZOS)
    return big.point(lambda v: 255 if v > 110 else 0)


def favicons():
    BRAND.mkdir(parents=True, exist_ok=True)
    size = 512
    tile = Image.new("RGB", (size, size), (0, 0, 0))
    ImageDraw.Draw(tile).rectangle((30, 30, size - 31, size - 31), fill=GOLD)
    mask = p_glyph_mask(330)
    tile.paste((0, 0, 0), ((size - mask.size[0]) // 2, (size - mask.size[1]) // 2), mask)
    outputs = {}
    for px in (16, 32, 48, 96, 180, 192, 512):
        name = "apple-touch-icon.png" if px == 180 else (f"icon-{px}.png" if px >= 192 else f"favicon-{px}.png")
        img = tile.resize((px, px), Image.LANCZOS)
        img.save(BRAND / name, optimize=True)
        outputs[px] = img
    outputs[48].save(ROOT / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
    Image.open(SRC / "logo.png").save(BRAND / "logo.png", optimize=True)


def variable_font(file, size, weight_name):
    font = ImageFont.truetype(str(DATA / file), size)
    try:
        font.set_variation_by_name(weight_name)
    except Exception:
        pass
    return font


def wrap(draw, text, font, width, tracking):
    words, lines, line = text.split(), [], ""
    for word in words:
        trial = f"{line} {word}".strip()
        if draw.textlength(trial, font=font) + tracking * len(trial) > width and line:
            lines.append(line)
            line = word
        else:
            line = trial
    return lines + [line]


def draw_tracked(draw, xy, text, font, fill, tracking):
    x, y = xy
    for ch in text:
        draw.text((x, y), ch, font=font, fill=fill)
        x += draw.textlength(ch, font=font) + tracking


def share_image():
    w, h = 1200, 630
    img = Image.new("RGB", (w, h), INK)
    glow = Image.new("RGB", (w, h), INK)
    ImageDraw.Draw(glow).ellipse((760, -160, 1380, 460), fill=(40, 33, 6))
    img = glow.filter(ImageFilter.GaussianBlur(140))
    draw = ImageDraw.Draw(img)
    for x in range(0, w, 60):
        draw.line((x, 0, x, h), fill=(14, 14, 24))
    for y in range(0, h, 60):
        draw.line((0, y, w, y), fill=(14, 14, 24))

    ghost = variable_font("Oswald.ttf", 300, "Bold")
    gw = draw.textlength("1998", font=ghost)
    draw.text((w - gw - 40, 170), "1998", font=ghost, fill=(24, 21, 12))

    logo = Image.open(SRC / "logo.png").convert("RGBA")
    logo = logo.resize((round(logo.size[0] * 1.45), round(logo.size[1] * 1.45)), Image.LANCZOS)
    img.paste(logo, (80, 92), logo)

    draw.rectangle((84, 330, 144, 334), fill=GOLD)
    eyebrow = variable_font("Oswald.ttf", 44, "SemiBold")
    y = 356
    for line in wrap(draw, "SINGAPORE'S PERFORMANCE LUBRICANT SPECIALIST SINCE 1998.", eyebrow, 900, 2):
        draw_tracked(draw, (82, y), line, eyebrow, (255, 255, 255), 2)
        y += 58
    small = variable_font("Inter.ttf", 22, "Medium")
    draw_tracked(draw, (84, 548), "WWW.PRINCELUBRICANTS.COM", small, GOLD, 3)
    BRAND.mkdir(parents=True, exist_ok=True)
    img.save(BRAND / "og-default.jpg", quality=88, optimize=True)


def main(only=None):
    modes = {"categories": categories, "drive": drive, "stock": stock}
    if only in modes:
        made = modes[only]()
        for path in made:
            with Image.open(path) as im:
                print(f"{path.relative_to(ROOT).as_posix():36s} {im.size[0]}x{im.size[1]}  {path.stat().st_size // 1024} KB")
        return
    made = []
    for name, (file, box) in CROPS.items():
        img = Image.open(SRC / file).convert("RGB")
        made.append(save_webp(img.crop(box) if box else img, name))
    made += stock()
    made += categories()
    made += drive()
    favicons()
    share_image()
    for path in made:
        with Image.open(path) as im:
            print(f"{path.relative_to(ROOT).as_posix():36s} {im.size[0]}x{im.size[1]}  {path.stat().st_size // 1024} KB")
    for path in sorted(BRAND.iterdir()):
        print(f"{path.relative_to(ROOT).as_posix():36s} {path.stat().st_size // 1024} KB")


if __name__ == "__main__":
    import sys
    main(*sys.argv[1:2])
