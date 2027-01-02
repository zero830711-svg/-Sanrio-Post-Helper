import importlib.util
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location("pilot", Path(__file__).resolve().parents[1] / "scripts" / "instagram-alert-pilot.py")
pilot = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pilot)

class PilotTest(unittest.TestCase):
    def test_urls(self):
        self.assertEqual(pilot.candidate_code("https://www.instagram.com/p/DhnBBv0BFQr/?igsh=ignored"), "DhnBBv0BFQr")
        self.assertEqual(pilot.candidate_code("https://www.google.com/url?url=https%3A%2F%2Fwww.instagram.com%2Fp%2FDhmzS0Mxdal%2F"), "DhmzS0Mxdal")
        self.assertEqual(pilot.candidate_code("https://www.instagram.com/sanriogiftgatehk/reel/abcde/"), "abcde")
        for url in ["https://instagram.com.evil.example/p/abcde/", "http://instagram.com/p/abcde/", "https://instagram.com/sanriogiftgatehk/", "https://www.google.com/url?url=https://evil.example/p/abcde/"]:
            self.assertIsNone(pilot.candidate_code(url))
    def test_feed(self):
        raw = b"""<feed xmlns="http://www.w3.org/2005/Atom"><title>Google Alert - sanriogiftgatehk</title>
        <entry><link href="https://www.instagram.com/p/DhnBBv0BFQr/"/></entry>
        <entry><link href="https://www.instagram.com/p/DhnBBv0BFQr/?igsh=x"/></entry>
        <entry><link href="https://www.instagram.com/p/DhmzS0Mxdal/"/></entry>
        <entry><link href="https://evil.example/p/abcde/"/></entry></feed>"""
        entries, unique, baseline, digest = pilot.parse_feed(raw)
        self.assertEqual((entries, unique, baseline), (4, 2, 2))
        self.assertEqual(len(digest), 16)
    def test_comparable_tokens_and_alert_days(self):
        first = b"""<feed xmlns="http://www.w3.org/2005/Atom"><title>sanriogiftgatehk</title>
        <entry><link href="https://www.instagram.com/p/DhmNh34BMq0/"/><published>2026-12-31T17:00:00Z</published></entry>
        <entry><link href="https://www.instagram.com/p/DhnBBv0BFQr/"/></entry>
        </feed>"""
        second = b"""<feed xmlns="http://www.w3.org/2005/Atom"><title>sanriogiftgatehk</title>
        <entry><link href="https://www.instagram.com/p/DhnBBv0BFQr/?utm_source=x"/></entry>
        <entry><link href="https://www.instagram.com/p/Dhk0VDJBlw7/"/><updated>invalid</updated></entry></feed>"""
        a, b = pilot.inspect_feed(first), pilot.inspect_feed(second)
        self.assertEqual((a["reference"], a["reference_total"]), (2, 7))
        self.assertEqual(a["alert_days"], ["2027-01-01"])
        self.assertEqual(a["dated_candidates"], 1)
        self.assertEqual(b["dated_candidates"], 0)
        self.assertEqual(len(set(a["candidate_tokens"]) & set(b["candidate_tokens"])), 1)
        self.assertEqual(len(set(b["candidate_tokens"]) - set(a["candidate_tokens"])), 1)
        self.assertNotIn("DhnBBv0BFQr", str(a["candidate_tokens"]))
        self.assertIn({"url":"https://www.instagram.com/p/DhmNh34BMq0/","alertDay":"2027-01-01"},a["candidates"])
    def test_reel_and_persist_without_log_urls(self):
        from unittest.mock import patch
        import io
        from contextlib import redirect_stdout
        raw=b'<feed xmlns="http://www.w3.org/2005/Atom"><title>sanriogiftgatehk</title><entry><link href="https://www.instagram.com/reel/abcde/?x=1"/></entry></feed>'
        observation=pilot.inspect_feed(raw)
        self.assertEqual(observation["candidates"], [{"url":"https://www.instagram.com/reel/abcde/","alertDay":None}])
        records=[]
        output=io.StringIO()
        with patch.object(pilot,"fetch_observation",return_value=observation), patch.dict(pilot.os.environ,{"GITHUB_EVENT_NAME":"workflow_dispatch","GITHUB_STEP_SUMMARY":""}), redirect_stdout(output):
            self.assertEqual(pilot.main(lambda state,rows: records.append((state,rows))),0)
        self.assertEqual(records,[("ok",observation["candidates"])])
        self.assertNotIn("https://",output.getvalue())
        self.assertNotIn("abcde",output.getvalue())
    def test_indexed_excerpt_is_single_post_and_handle_bound(self):
        raw = b"""<feed xmlns="http://www.w3.org/2005/Atom"><title>sanriogiftgatehk</title>
        <entry><link href="https://www.instagram.com/p/abcde/"/><title>sanriogiftgatehk - new year</title><summary>&lt;b&gt;sanriogiftgatehk&lt;/b&gt; public search excerpt, not original text.&lt;script&gt;bad&lt;/script&gt;</summary></entry>
        <entry><link href="https://www.instagram.com/p/fghij/"/><title>another account</title><summary>long unrelated text with no monitored handle</summary></entry>
        <entry><link href="https://www.instagram.com/p/zzzzz/"/><link href="https://www.instagram.com/p/yyyyy/"/><title>sanriogiftgatehk</title><summary>sanriogiftgatehk ambiguous matching text.</summary></entry></feed>"""
        rows = pilot.inspect_feed(raw)["candidates"]
        bycode = {row["url"].split("/")[-2]:row for row in rows}
        self.assertEqual(bycode["abcde"]["searchTitle"],"sanriogiftgatehk - new year")
        self.assertNotIn("bad",bycode["abcde"]["searchExcerpt"])
        for code in ["fghij","zzzzz","yyyyy"]:
            self.assertNotIn("searchExcerpt",bycode[code])
    def test_empty_and_invalid(self):
        self.assertEqual(pilot.parse_feed(b'<feed xmlns="http://www.w3.org/2005/Atom"><title>sanriogiftgatehk</title></feed>')[:3], (0, 0, 0))
        for raw in [b"<html/>", b"<!DOCTYPE a><a/>", b"<broken"]:
            with self.assertRaises(Exception):
                pilot.parse_feed(raw)
    def test_secret_url(self):
        self.assertTrue(pilot.valid_feed("https://www.google.com/alerts/feeds/123/abc"))
        self.assertFalse(pilot.valid_feed("https://www.google.com.evil/alerts/feeds/123/abc"))
        self.assertFalse(pilot.valid_feed("https://www.google.com/alerts/feeds/123/abc?leak=1"))

if __name__ == "__main__":
    unittest.main()
