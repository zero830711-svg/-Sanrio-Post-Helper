"""Read one Google Alerts Atom feed; never log URLs or assume post authorship."""
import datetime as dt
import hashlib
import os
import re
import sys
import urllib.parse as p
import urllib.request as u
import xml.etree.ElementTree as ET

ATOM = "{http://www.w3.org/2005/Atom}"
MAX_BYTES = 512 * 1024
ACCOUNT = "sanriogiftgatehk"
BASELINE = {"DhnBBv0BFQr", "DhmzS0Mxdal", "Dhk0VDJBlw7"}

def clean_https(url):
    try:
        a = p.urlsplit(url)
        if a.scheme != "https" or a.username or a.password or a.port is not None:
            return None
        return a
    except ValueError:
        return None

def valid_feed(url):
    a = clean_https(url)
    return bool(a and a.hostname == "www.google.com" and not a.query and not a.fragment
                and re.fullmatch(r"/alerts/feeds/[A-Za-z0-9_-]{1,200}/[A-Za-z0-9_-]{1,200}/?", a.path))

def candidate_code(url):
    a = clean_https(url)
    if not a:
        return None
    if a.hostname in {"google.com", "www.google.com"} and a.path == "/url":
        args = p.parse_qs(a.query)
        targets = args.get("url", args.get("q", []))
        if len(targets) != 1:
            return None
        a = clean_https(targets[0])
    if not a or a.hostname not in {"instagram.com", "www.instagram.com"}:
        return None
    m = re.fullmatch(r"/(?:[A-Za-z0-9_.]+/)?(?:p|reel)/([A-Za-z0-9_-]{5,30})/?", a.path)
    return m.group(1) if m else None

def parse_feed(raw):
    if len(raw) > MAX_BYTES or re.search(rb"<!\s*(?:DOCTYPE|ENTITY)", raw, re.I):
        raise ValueError("unsafe feed")
    root = ET.fromstring(raw)
    if root.tag != ATOM + "feed" or ACCOUNT not in (root.findtext(ATOM + "title") or "").lower():
        raise ValueError("unexpected feed")
    codes = set()
    entries = root.findall(ATOM + "entry")
    for entry in entries:
        for link in entry.findall(ATOM + "link"):
            code = candidate_code(link.get("href", ""))
            if code:
                codes.add(code)
    digest = hashlib.sha256("\n".join(sorted(codes)).encode()).hexdigest()[:16]
    return (len(entries), len(codes), len(codes & BASELINE), digest)

class NoRedirect(u.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

def main():
    # Pilot runs at most seven scheduled JST calendar days. Manual runs always work.
    today = dt.datetime.now(dt.timezone(dt.timedelta(hours=9))).date()
    if os.environ.get("GITHUB_EVENT_NAME") == "schedule" and not (
        dt.date(2027, 1, 1) <= today <= dt.date(2027, 1, 7)
    ):
        print("[instagram-alert-pilot] scheduled trial ended; no request")
        return 0
    url = os.environ.get("SANRIO_HK_INSTAGRAM_ALERT_RSS_URL", "")
    if not valid_feed(url):
        print("[instagram-alert-pilot] failed: missing or invalid feed configuration")
        return 1
    try:
        req = u.Request(url, headers={"Accept": "application/atom+xml, application/xml", "User-Agent": "SanrioPostHelperAlertsPilot/1.0"})
        with u.build_opener(NoRedirect()).open(req, timeout=20) as response:
            raw = response.read(MAX_BYTES + 1)
        entries, unique, baseline, fingerprint = parse_feed(raw)
    except Exception:
        # Do not print exception details: URL contains private feed identifiers.
        print("[instagram-alert-pilot] failed: feed unavailable or invalid response")
        return 1
    result = (f"[instagram-alert-pilot] JST={today} entries={entries} "
              f"unique_candidates={unique} baseline_matches={baseline}/3 "
              f"fingerprint={fingerprint} owner=unverified")
    print(result)
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as f:
            f.write("### Instagram URL discovery pilot\n\n" + result + "\n\n"
                    "Successful read, not a verified Instagram post date or author. Zero candidates is distinct from a failed read.\n")
    return 0

if __name__ == "__main__":
    sys.exit(main())
