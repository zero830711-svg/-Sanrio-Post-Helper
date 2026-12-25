"""Offline checks for dates on dynamic WordPress listings."""
from pathlib import Path
import json
import runpy
import unittest
from unittest.mock import patch
import xml.etree.ElementTree as ET

module = runpy.run_path(str(Path(__file__).resolve().parents[1] / "scripts/publish-unified-sitemap.py"))
refresh = module["refresh_latest_lists"]
base, tag = module["BASE"], module["TAG"]
archive = base + "articles/"
latest = base + "latest/"


class ListDates(unittest.TestCase):
    def setUp(self):
        self.entries = {}
        for url in (base, archive, latest):
            row = ET.Element(tag + "url")
            ET.SubElement(row, tag + "loc").text = url
            self.entries[url] = row
        self.stamp = ET.SubElement(self.entries[base], tag + "lastmod")
        self.stamp.text = "2026-12-10T10:00:00+09:00"
        self.article = {"link": latest, "date_gmt": "2026-12-09T12:00:00"}
        self.markup = '<link rel="canonical" href="{url}"><a href="/latest/">Latest</a>'

    def read(self, url):
        if "wp-json/" in url:
            return json.dumps([self.article]).encode()
        return self.markup.format(url=url).encode()

    def update(self):
        with patch.dict(refresh.__globals__, {"fetch":self.read}):
            refresh(self.entries)

    def test_new_date_and_newer_home(self):
        self.update()
        self.update()
        self.assertEqual(self.stamp.text, "2026-12-10T10:00:00+09:00")
        stamps = self.entries[archive].findall(tag + "lastmod")
        self.assertEqual([s.text for s in stamps], ["2026-12-09T12:00:00Z"])
        self.assertIsNone(self.entries[latest].find(tag + "lastmod"))

    def test_update_home_when_older(self):
        self.stamp.text = "2026-12-09T20:59:00+09:00"
        self.update()
        self.assertEqual(self.stamp.text, "2026-12-09T12:00:00Z")

    def test_do_not_guess(self):
        for markup in ('<link rel="canonical" href="{url}">', '<a href="/latest/">old</a>',
                       '<meta name="robots" content="noindex">' + self.markup):
            self.markup = markup
            self.update()
            self.assertIsNone(self.entries[archive].find(tag+'lastmod'))

    def test_missing_post_date_or_url(self):
        self.article['date_gmt'] = '2099-12-09T12:00:00'
        self.update()
        self.article['date_gmt'] = '2026-12-09T12:00:00'
        del self.entries[latest]
        self.update()
        self.assertIsNone(self.entries[archive].find(tag+'lastmod'))
        self.assertNotIn(latest,self.entries)

    def test_fetch_problem(self):
        with patch.dict(refresh.__globals__, {"fetch":lambda url: b"not JSON"}):
            refresh(self.entries)
        self.assertIsNone(self.entries[archive].find(tag+'lastmod'))
