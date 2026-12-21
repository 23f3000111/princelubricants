"""
Unit tests for what a series' poster says (tools/build-posters.py): its title, and the grades
that tell its products apart.
"""
import importlib.util
import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("build_posters", Path(__file__).resolve().parent / "build-posters.py")
posters = importlib.util.module_from_spec(spec)
spec.loader.exec_module(posters)


class Grades(unittest.TestCase):
    def test_a_series_family_is_the_words_its_products_share(self):
        self.assertEqual(posters.common_prefix(["BRAKE & CLUTCH FLUID DOT 5.1", "BRAKE & CLUTCH FLUID DOT 4"]), "BRAKE & CLUTCH FLUID")
        self.assertEqual(posters.common_prefix(["FSR SAE 5W-40", "FSR GT ENDURANCE SAE 10W-50"]), "FSR")
        self.assertEqual(posters.common_prefix(["ATF 3H", "DCT PLUS"]), "")

    def test_a_grade_is_its_viscosity_when_that_tells_it_apart_and_its_api_category_is_on_the_standards_line(self):
        names = ["D1 GOLD SAE 5W-30 CK-4/SN", "D1 GOLD SAE 10W-40 CK-4/SN"]
        self.assertEqual(posters.grades_of(names, "D1 GOLD", ["API CK-4/SN", "ACEA E8/E11"]), ["5W-30", "10W-40"])

    def test_two_grades_of_one_viscosity_keep_their_other_words(self):
        names = ["FS SUPER SAE 0W-30 SP/RC", "FS SUPER SAE 0W-30 A5/B5"]
        self.assertEqual(posters.grades_of(names, "FS SUPER", []), ["0W-30 SP/RC", "0W-30 A5/B5"])

    def test_the_words_every_grade_ends_with_go_but_a_temperature_stays(self):
        self.assertEqual(posters.grades_of(["GT COOLING LIGHT BLUE RACING COOLANT", "GT COOLING PURPLE RACING COOLANT"], "GT COOLING", []),
                         ["LIGHT BLUE", "PURPLE"])
        self.assertEqual(posters.grades_of(["50/50 ANTIFREEZE/COOLANT G11 −37°C", "50/50 ANTIFREEZE/COOLANT G12 EVO −37°C"],
                                           "50/50 ANTIFREEZE/COOLANT", []), ["G11 −37°C", "G12 EVO −37°C"])

    def test_the_plain_one_of_a_family_is_called_by_its_last_word(self):
        names = ["50/50 ANTIFREEZE/COOLANT HD ELC −37°C", "50/50 ANTIFREEZE/COOLANT HD −37°C"]
        self.assertEqual(posters.grades_of(names, "50/50 ANTIFREEZE/COOLANT HD", []), ["ELC −37°C", "HD −37°C"])

    def test_sizes_read_as_on_a_pack(self):
        self.assertEqual([posters.size_label(s) for s in ["1 Liter", "4 Litres", "7.5L", "20 L"]], ["1L", "4L", "7.5L", "20L"])


class Plan(unittest.TestCase):
    """The posters of the real catalogue."""

    @classmethod
    def setUpClass(cls):
        cls.plan = posters.plan(json.loads((ROOT / "docs" / "content" / "products.json").read_text(encoding="utf-8")))
        cls.by_name = {p["name"]: p for p in cls.plan}

    def test_a_series_poster_carries_its_name_in_capitals_but_fse(self):
        self.assertEqual(self.by_name["prince-d1-gold-poster"]["title"], "D1 GOLD")
        self.assertEqual(self.by_name["prince-fsr-poster"]["title"], "FSR")
        self.assertEqual(self.by_name["prince-fse-poster"]["title"], "FSe")
        self.assertEqual(self.by_name["prince-devo-poster"]["title"], "DEVO")

    def test_a_brand_over_two_series_is_no_title_the_type_is(self):
        self.assertEqual(self.by_name["prince-powersports-two-stroke-lubricants-poster"]["title"], "TWO-STROKE LUBRICANTS")

    def test_a_product_alone_in_its_type_gives_the_poster_its_name(self):
        self.assertEqual(self.by_name["prince-maxx-chain-lube-poster"]["title"], "MAXX CHAIN LUBE")

    def test_a_drum_is_no_series_pack(self):
        for p in self.plan:
            self.assertFalse({"18l-drum", "200l-drum"} & set(p["packs"]), p["name"])

    def test_the_qr_code_leads_to_a_page_of_the_site(self):
        for p in self.plan:
            self.assertTrue(p["page"].startswith("/products/"), p["name"])

    @unittest.skipUnless((ROOT / "tools" / "data" / "oldsite" / "raw").is_dir(), "the pack shots are not on this machine")
    def test_every_pack_has_its_full_size_shot(self):
        found = posters.pack_images()
        self.assertEqual(sorted({i for p in self.plan for i in p["packs"]} - set(found)), [])


if __name__ == "__main__":
    unittest.main()
