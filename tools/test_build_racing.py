"""
Unit tests for the racing galleries: the content, the blocks written into the pages, and the
pages and photographs as they are in the repository.

    python -m unittest discover -s tools
"""
import importlib.util
import json
import re
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("build_racing", HERE / "build-racing.py")
build = importlib.util.module_from_spec(spec)
spec.loader.exec_module(build)

EVENTS = build.load()


def page_json(html):
    found = re.search(r'<script type="application/json" id="galleries">(.*?)</script>', html, re.S)
    return json.loads(found.group(1)) if found else None


class Content(unittest.TestCase):
    def test_every_event_is_named_and_has_photographs(self):
        ids = [e["id"] for e in EVENTS]
        self.assertEqual(len(ids), len(set(ids)))
        for e in EVENTS:
            self.assertRegex(e["id"], r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
            # Its title is its Drive folder's name, as the client asked.
            self.assertEqual(e["title"], e["folder"].strip(), e["id"])
            self.assertTrue(e["country"].strip(), e["id"])
            self.assertIn("car", e)
            self.assertRegex(e["focus"], r"^\d{1,3}% \d{1,3}%$")
            self.assertTrue(e["photos"], e["id"])

    def test_every_photograph_is_listed_once_and_says_what_it_shows(self):
        for e in EVENTS:
            numbers = [p["n"] for p in e["photos"]]
            self.assertEqual(len(numbers), len(set(numbers)), e["id"])
            for p in e["photos"]:
                self.assertGreaterEqual(p["n"], 1)
                self.assertTrue(p["file"].lower().endswith(build.IMAGE), p["file"])
                self.assertTrue(10 <= len(p["alt"]) <= 160, p["alt"])
                self.assertNotIn("<", p["alt"])

    def test_the_check_refuses_an_event_twice(self):
        with self.assertRaises(SystemExit):
            build.check(EVENTS + EVENTS[:1])


class Titles(unittest.TestCase):
    """Each photograph's title: "PRINCE LUBRICANTS sponsored [car], [event], [country]"."""
    EVENT = {"id": "x", "title": "TCR Asia Challenge", "car": "Mitsubishi Lancer Evolution", "country": "Macau"}

    def test_a_title_names_the_car_the_event_and_the_country(self):
        self.assertEqual(build.caption(self.EVENT, {"n": 1}),
                         "PRINCE LUBRICANTS sponsored Mitsubishi Lancer Evolution, TCR Asia Challenge, Macau")

    def test_a_photograph_may_name_its_own_country(self):
        self.assertTrue(build.caption(self.EVENT, {"n": 1, "country": "Spain"}).endswith(", TCR Asia Challenge, Spain"))

    def test_the_country_is_not_said_twice(self):
        e = dict(self.EVENT, title="24 Hours of Nurburgring Germany", country="Germany", car="BMW race car")
        self.assertEqual(build.caption(e, {"n": 1}), "PRINCE LUBRICANTS sponsored BMW race car, 24 Hours of Nurburgring Germany")

    def test_an_event_that_is_not_a_race_is_titled_as_one_prince_was_at(self):
        e = dict(self.EVENT, title="AirAsia Launch", country="Malaysia", car=None)
        self.assertEqual(build.caption(e, {"n": 1}), "PRINCE LUBRICANTS at the AirAsia Launch, Malaysia")
        self.assertEqual(build.sponsor(e), "PRINCE LUBRICANTS at the AirAsia Launch")

    def test_an_event_the_client_worded_keeps_its_words_on_the_card_and_every_photograph(self):
        e = dict(self.EVENT, line="PRINCE LUBRICANTS sponsored GP3 race car in F3 Europe")
        self.assertEqual(build.caption(e, {"n": 1, "country": "Spain"}), "PRINCE LUBRICANTS sponsored GP3 race car in F3 Europe")
        self.assertEqual(build.sponsor(e), "PRINCE LUBRICANTS sponsored GP3 race car in F3 Europe")

    def test_the_gp3_photographs_say_what_the_client_wrote(self):
        gp3 = next(e for e in build.load() if e["id"] == "fia-gp3")
        for p in gp3["photos"]:
            self.assertEqual(build.caption(gp3, p), "PRINCE LUBRICANTS sponsored GP3 race car in F3 Europe")


class Blocks(unittest.TestCase):
    PAGE = "<main>\n    <!-- @racing -->\n    old\n    <!-- /@racing -->\n</main>\n"

    def test_a_block_goes_between_its_markers_at_their_indent(self):
        self.assertEqual(build.fill(self.PAGE, "racing", ["<p>a</p>", "<p>b</p>"]),
                         "<main>\n    <!-- @racing -->\n    <p>a</p>\n    <p>b</p>\n    <!-- /@racing -->\n</main>\n")

    def test_filling_twice_changes_nothing_more(self):
        once = build.fill(self.PAGE, "racing", ["<p>a</p>"])
        self.assertEqual(build.fill(once, "racing", ["<p>a</p>"]), once)

    def test_a_page_without_the_markers_stops_the_build(self):
        with self.assertRaises(SystemExit):
            build.fill("<main></main>", "racing", ["<p>a</p>"])

    def test_a_page_gets_only_the_galleries_it_opens(self):
        lines = build.galleries(EVENTS, ["ctcc"], "../../")
        data = json.loads("\n".join(lines[1:-1]))
        self.assertEqual(list(data["galleries"]), ["ctcc"])
        self.assertEqual(data["base"], "../../assets/img/racing/")
        ctcc = next(e for e in EVENTS if e["id"] == "ctcc")
        self.assertEqual([p[0] for p in data["galleries"]["ctcc"]["photos"]], [p["n"] for p in ctcc["photos"]])
        self.assertFalse(any("</" in line for line in lines[1:-1]))

    def test_a_gallery_that_does_not_exist_stops_the_build(self):
        with self.assertRaises(SystemExit):
            build.galleries(EVENTS, ["no-such-event"], "../")

    def test_the_first_card_is_the_large_one_and_opens_the_first_photograph(self):
        rows = build.cards(EVENTS)
        first = EVENTS[0]
        self.assertIn("ev-card--feature", rows[2])
        self.assertIn(f'href="../assets/img/racing/{first["id"]}/{build.name(first["photos"][0]["n"])}.webp"', rows[2])
        self.assertEqual(sum("ev-card--feature" in r for r in rows), 1)
        self.assertEqual(sum("<li " in r for r in rows), len(EVENTS))

    def test_each_card_is_its_events_anchor_and_counts_nothing(self):
        rows = [r for r in build.cards(EVENTS) if "<li " in r]
        for e, row in zip(EVENTS, rows):
            self.assertIn(f'id="{e["id"]}"', row)
            self.assertIn(f'<span class="ev-title">{build.escape(e["title"])}</span>', row)
        self.assertNotRegex(" ".join(build.cards(EVENTS)), r"\d+ (?:photographs|events)")

    def test_a_ticker_names_every_event_twice(self):
        lines = build.ticker(EVENTS)
        self.assertEqual(len(lines), 2)
        for line in lines:
            self.assertEqual(line.count("<li>"), len(EVENTS))
        self.assertIn('aria-hidden="true"', lines[1])


class Repository(unittest.TestCase):
    def pages(self):
        return list(build.pages_with_galleries())

    def test_the_pages_are_built_from_the_current_content(self):
        html = build.MOTORSPORT.read_text(encoding="utf-8")
        self.assertEqual(build.fill(html, "racing", build.cards(EVENTS)), html, "run python tools/build-racing.py pages")
        tickers = list(build.pages_with("ticker"))
        self.assertEqual({p.relative_to(build.ROOT).as_posix() for p in tickers}, {"index.html", "motorsport/index.html"})
        for page in tickers:
            html = page.read_text(encoding="utf-8")
            self.assertEqual(build.fill(html, "ticker", build.ticker(EVENTS)), html, f"{page}: run python tools/build-racing.py pages")
        for page in self.pages():
            html = page.read_text(encoding="utf-8")
            ids = list(dict.fromkeys(re.findall(r'data-gallery="([^"]+)"', html)))
            rebuilt = build.fill(html, "galleries", build.galleries(EVENTS, ids, "../" * build.depth(page)))
            self.assertEqual(rebuilt, html, f"{page.name}: run python tools/build-racing.py pages")

    def test_every_gallery_a_page_opens_is_in_the_page(self):
        found = {p.relative_to(build.ROOT).as_posix() for p in self.pages()}
        self.assertIn("motorsport/index.html", found)
        self.assertIn("company/airasia/index.html", found)
        for page in self.pages():
            html = page.read_text(encoding="utf-8")
            data = page_json(html)
            self.assertIsNotNone(data, page)
            self.assertEqual(set(re.findall(r'data-gallery="([^"]+)"', html)), set(data["galleries"]), page)

    def test_a_link_into_a_gallery_points_at_one_of_its_photographs(self):
        for page in self.pages():
            html = page.read_text(encoding="utf-8")
            data = page_json(html)
            for tag in re.findall(r"<a [^>]*data-gallery=[^>]*>", html):
                gallery = re.search(r'data-gallery="([^"]+)"', tag).group(1)
                href = re.search(r'href="([^"]+)"', tag).group(1)
                target = (page.parent / href).resolve()
                self.assertTrue(target.is_file(), href)
                numbers = {build.name(p[0]) for p in data["galleries"][gallery]["photos"]}
                self.assertEqual(target.parent.name, gallery, href)
                self.assertIn(target.stem, numbers, href)

    def test_every_photograph_its_thumbnail_and_each_cover_are_on_disk_and_nothing_else(self):
        self.assertEqual({d.name for d in build.OUT.iterdir()}, {e["id"] for e in EVENTS})
        for e in EVENTS:
            want = {"cover.webp"} | {f"{build.name(p['n'])}{end}" for p in e["photos"] for end in (".webp", "-t.webp")}
            self.assertEqual({f.name for f in (build.OUT / e["id"]).iterdir()}, want, e["id"])

    def test_no_photograph_is_larger_than_the_gallery_shows(self):
        for e in EVENTS:
            for p in e["photos"]:
                w, h = build.size_of(build.OUT / e["id"] / f"{build.name(p['n'])}.webp")
                self.assertLessEqual(max(w, h), build.LONG_EDGE, (e["id"], p["n"]))
                tw, th = build.size_of(build.OUT / e["id"] / f"{build.name(p['n'])}-t.webp")
                self.assertLessEqual(th, build.THUMB[1], (e["id"], p["n"]))


if __name__ == "__main__":
    unittest.main()
