"""
Unit tests for how the client's data sheets find their products.

    python -m unittest discover -s tools
"""
import importlib.util
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("build_datasheets", HERE / "build-datasheets.py")
build = importlib.util.module_from_spec(spec)
spec.loader.exec_module(build)

TOP = "PRODUCT INFORMATION \n& DATA SHEET (PIDS) \n"


def product(pid, name, **more):
    return {"id": pid, "name": name, **more}


def catalogue(**categories):
    return {"categories": [{"id": cid.replace("_", "-"), "ranges": [{"products": products}]} for cid, products in categories.items()]}


class Headings(unittest.TestCase):
    def test_the_heading_is_the_line_under_the_sheets_own_title(self):
        self.assertEqual(build.heading(TOP + "PRINCE® FS1 SAE 0W-30\nExperience superior low-temperature"), "PRINCE® FS1 SAE 0W-30")

    def test_a_sheet_without_that_title_has_no_heading(self):
        self.assertIsNone(build.heading("PRINCE® FS1 SAE 0W-30\nExperience"))

    def test_a_heading_leads_to_the_products_address(self):
        self.assertEqual(build.address("PRINCE® FS1 EUROGEN SAE 0W-20 C6/C5"), "fs1-eurogen-0w-20-c6-c5")

    def test_the_freezing_point_is_left_out_with_a_hyphen_or_a_minus_sign(self):
        for sign in "-−–":
            self.assertEqual(build.address(f"PRINCE® 50/50 ANTIFREEZE/COOLANT HD ELC {sign}37°C"), "50-50-antifreeze-coolant-hd-elc")

    def test_a_product_the_sheets_call_something_else_is_found_by_its_site_name(self):
        self.assertEqual(build.address("PRINCE® ATF EUROSPEC AW-2"), "atf-eurospec-8at-aw-2")


class MixUps(unittest.TestCase):
    """A sheet with another product's contents under its heading (2026-12-15: SUPER-SHIFT 75W-80
    came with the PRO-SHIFT MTF 75W-85 sheet inside)."""

    NAMES = ["PRINCE® SUPER-SHIFT GL-4/GL-4+ SAE 75W-80", "PRINCE® PRO-SHIFT MTF GL-4 SAE 75W-85",
             "PRINCE® ATF EUROSPEC 7GT", "PRINCE® ATF EUROSPEC 7GT FE+", "PRINCE® ATF LV MULTI-VEHICLE"]

    def about(self, own, body):
        return build.about_another(own, TOP + own + "\n" + body, self.NAMES)

    def test_a_sheet_that_only_speaks_of_another_product_is_a_mix_up(self):
        self.assertEqual(self.about(self.NAMES[0], "Expertly developed, \nPRINCE® PRO-SHIFT MTF GL-4 SAE \n75W-85 incorporates"), self.NAMES[1])

    def test_a_name_broken_at_its_hyphen_is_still_read(self):
        self.assertEqual(self.about(self.NAMES[0], "PRINCE® PRO- \nSHIFT MTF GL-4 SAE 75W-85 incorporates"), self.NAMES[1])

    def test_a_sheet_that_names_its_product_may_name_another_too(self):
        self.assertIsNone(self.about(self.NAMES[0], "PRINCE® SUPER-SHIFT GL-4/GL-4+ SAE 75W-80 is thinner than PRINCE® PRO-SHIFT MTF GL-4 SAE 75W-85"))

    def test_a_name_inside_the_sheets_own_is_not_another_product(self):
        self.assertIsNone(self.about(self.NAMES[3], "PRINCE® ATF EUROSPEC 7GT FE+ is"))

    def test_of_names_that_begin_alike_the_whole_one_is_meant(self):
        grades = [f"PRINCE® PRO-SHIFT MTF GL-4 SAE {g}" for g in ("75W", "75W-80", "75W-85")]
        body = TOP + self.NAMES[0] + "\nPRINCE® PRO-SHIFT MTF GL-4 SAE 75W-85 incorporates"
        self.assertEqual(build.about_another(self.NAMES[0], body, [*grades, self.NAMES[0]]), grades[2])
        # and the 75W sheet itself, with the 75W-85's contents, does not pass for naming its own
        body = TOP + grades[0] + "\nPRINCE® PRO-SHIFT MTF GL-4 SAE 75W-85 incorporates"
        self.assertEqual(build.about_another(grades[0], body, grades), grades[2])

    def test_a_shortened_name_is_not_another_product(self):
        self.assertIsNone(self.about(self.NAMES[4], "PRINCE® ATF LV fully synthetic automatic transmission fluid"))


class Pages(unittest.TestCase):
    def test_a_product_with_a_page_in_two_categories_has_its_sheet_on_both(self):
        data = catalogue(passenger_car=[product("dot-4", "PRINCE® DOT 4")], powersports=[product("dot-4", "PRINCE® DOT 4")])
        self.assertEqual(build.pages(data)["dot-4"], ["passenger-car/dot-4", "powersports/dot-4"])

    def test_a_category_that_only_links_to_a_product_adds_no_page(self):
        data = catalogue(passenger_car=[product("atf-3h", "PRINCE® ATF 3H")], commercial_vehicle=[product("atf-3h", "PRINCE® ATF 3H", page="passenger-car/atf-3h")])
        self.assertEqual(build.pages(data)["atf-3h"], ["passenger-car/atf-3h"])

    def test_the_published_file_is_named_after_the_product(self):
        self.assertEqual(build.file_name("fs1-0w-30"), "prince-fs1-0w-30-tds.pdf")


if __name__ == "__main__":
    unittest.main()
