"""
Puts the client's product data sheets ("Product Information & Data Sheet", PIDS) on the site.

    python -P tools/build-datasheets.py

In:
  tools/data/tds/             the sheets as the client sent them, in any folders (not committed)
  docs/content/products.json  the catalogue, from build-products.py
Out:
  assets/tds/                 each sheet, named after its product: prince-fs1-0w-30-tds.pdf
  docs/content/data-sheets.json
                              the sheet each product page offers. build-catalogue.js puts it on the
                              page as a button, and lists the P-9 and P-10 series on their pages

A sheet belongs to the product its heading names, never to what its file is called. One whose text
is about another product is left out and named, to go back to the client: it would give a customer
the wrong oil's figures. The pages are published as sent; only the document's title and author are
set, as every sheet arrived titled "PowerPoint Presentation".

Needs pypdf. Afterwards: node tools/build-catalogue.js, then node tools/build.js.
"""
import importlib.util
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SHEETS = ROOT / "tools" / "data" / "tds"
CATALOGUE = ROOT / "docs" / "content" / "products.json"
OUT = ROOT / "assets" / "tds"
OUT_JSON = ROOT / "docs" / "content" / "data-sheets.json"

spec = importlib.util.spec_from_file_location("build_products", Path(__file__).resolve().parent / "build-products.py")
products = importlib.util.module_from_spec(spec)
spec.loader.exec_module(products)

# Products the sheets call something else than the site's product document does.
OTHER_NAMES = {"atf-eurospec-aw-2": "atf-eurospec-8at-aw-2"}


def heading(text):
    """The product a sheet names: the line under its "(PIDS)" title, or None without one."""
    lines = [line.strip() for line in text.split("\n") if line.strip()]
    at = next((i for i, line in enumerate(lines) if line.endswith("(PIDS)")), None)
    return lines[at + 1] if at is not None and at + 1 < len(lines) else None


def address(name):
    """The site's address for a product as a sheet names it. The sheets write the freezing point
    with a hyphen or a minus sign; the site's documents, with a minus."""
    pid = products.product_id(re.sub(r"[-−–](?=\d+°C)", "−", name))
    return OTHER_NAMES.get(pid, pid)


def squash(text):
    """Letters and digits only, so a name reads the same across a line break or a split hyphen."""
    return re.sub(r"[^a-z0-9]+", "", text.lower())


def about_another(own, text, names):
    """The other product a sheet is really about, or None: its text gives that product's full
    name, brand and all, and never its own."""
    body = squash(text.split(own, 1)[-1])
    # "SAE 75W" is not named by "SAE 75W-85": no digit may follow a name.
    named = lambda name: re.search(re.escape(squash(name)) + r"(?!\d)", body)
    if named(own):
        return None
    return max((n for n in names if squash(n) not in squash(own) and named(n)), key=len, default=None)


def pages(data):
    """{product id: the pages that hold it}. A category that only links to a product has none."""
    found = {}
    for c in data["categories"]:
        for owner in c.get("types", [c]):
            for r in owner["ranges"]:
                for p in r["products"]:
                    if "page" not in p:
                        found.setdefault(p["id"], []).append(f"{c['id']}/{p['id']}")
    return found


def file_name(pid):
    return f"prince-{pid}-tds.pdf"


def publish(reader, name, out):
    """Writes the sheet under its product's name, unless the same bytes are there already."""
    import io

    from pypdf import PdfWriter
    from pypdf.generic import BooleanObject, DictionaryObject, NameObject

    writer = PdfWriter(clone_from=reader)
    writer.add_metadata({"/Title": f"{name}: Product Information & Data Sheet", "/Author": "PRINCE LUBRICANTS"})
    # A browser shows the document's title, not its file name, on the tab.
    writer.root_object[NameObject("/ViewerPreferences")] = DictionaryObject({NameObject("/DisplayDocTitle"): BooleanObject(True)})
    buffer = io.BytesIO()
    writer.write(buffer)
    data = buffer.getvalue()
    if not out.exists() or out.read_bytes() != data:
        out.write_bytes(data)
    return len(data)


def main():
    from pypdf import PdfReader

    sys.stdout.reconfigure(encoding="utf-8")
    data = json.loads(CATALOGUE.read_text(encoding="utf-8"))
    where = pages(data)
    names = sorted({p["name"] for c in data["categories"] for o in c.get("types", [c]) for r in o["ranges"] for p in r["products"]})
    of_id = {products.product_id(n): n for n in names}
    OUT.mkdir(parents=True, exist_ok=True)
    offered, left_out, seen = {}, [], {}
    for path in sorted(SHEETS.rglob("*.pdf")):
        reader = PdfReader(str(path))
        text = "\n".join(page.extract_text() or "" for page in reader.pages)
        own = heading(text)
        pid = own and address(own)
        if pid not in where:
            raise SystemExit(f"{path.name}: its heading, {own!r}, is none of the site's products")
        if pid in seen:
            raise SystemExit(f"{path.name} and {seen[pid]} are both headed {own}")
        seen[pid] = path.name
        other = about_another(own, text, names)
        if other:
            left_out.append(f"{own} ({path.name}): its text is about {other}")
            continue
        size = publish(reader, of_id.get(pid, own), OUT / file_name(pid))
        for page in where[pid]:
            offered[page] = {"file": file_name(pid), "kb": round(size / 1024)}
    kept = {s["file"] for s in offered.values()}
    for old in OUT.glob("*.pdf"):
        if old.name not in kept:
            old.unlink()
    OUT_JSON.write_text(json.dumps(dict(sorted(offered.items())), indent=1) + "\n", encoding="utf-8", newline="\n")

    print(f"{len(kept)} data sheets on {len(offered)} product pages, {sum(f.stat().st_size for f in OUT.glob('*.pdf')) / 1e6:.1f} MB")
    for line in left_out:
        print(f"LEFT OUT  {line}")
    for c in data["categories"]:
        own_pages = [p for ps in where.values() for p in ps if p.startswith(c["id"] + "/")]
        without = [p.split("/")[1] for p in own_pages if p not in offered]
        print(f"{c['id']}: {len(own_pages) - len(without)} of {len(own_pages)}"
              + (f", without: {', '.join(without)}" if 0 < len(without) < len(own_pages) else ""))


if __name__ == "__main__":
    main()
