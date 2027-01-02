"""Read one Google Alerts Atom feed; never log URLs or assume post authorship."""
import datetime as dt
import hashlib
from html.parser import HTMLParser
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
# Seven links checked against the public profile in the first manual trial.
REFERENCE = BASELINE | {"DhmNh34BMq0", "Dhl_0DDlX6I", "DhkNT0kSeun", "DhkIL2YPJ5I"}
# Date labels observed on the profile, as calendar dates (not exact timestamps).
# Alerts days are JST; profile date/time-zone may differ by one day.
BASELINE_POST_DAYS = {"DhnBBv0BFQr": "2026-12-31", "DhmzS0Mxdal": "2026-12-31", "Dhk0VDJBlw7": "2026-12-30"}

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

def candidate_post(url):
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
    m = re.fullmatch(r"/(?:[A-Za-z0-9_.]+/)?(p|reel)/([A-Za-z0-9_-]{5,30})/?", a.path)
    return (m.group(2), 'https://www.instagram.com/'+m.group(1)+'/'+m.group(2)+'/') if m else None

def candidate_code(url):
    post = candidate_post(url)
    return post[0] if post else None

class PlainExcerpt(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts = []
        self.ignored = 0
    def handle_starttag(self, tag, attrs):
        if tag in {"script", "style"}:
            self.ignored += 1
    def handle_endtag(self, tag):
        if tag in {"script", "style"}:
            self.ignored = max(0, self.ignored - 1)
    def handle_data(self, text):
        if not self.ignored:
            self.parts.append(text)

def indexed_text(value, limit):
    parser = PlainExcerpt()
    parser.feed(value or "")
    return " ".join(" ".join(parser.parts).split())[:limit]

def inspect_feed(raw):
    if len(raw) > MAX_BYTES or re.search(rb"<!\s*(?:DOCTYPE|ENTITY)", raw, re.I):
        raise ValueError("unsafe feed")
    root = ET.fromstring(raw)
    if root.tag != ATOM + "feed" or ACCOUNT not in (root.findtext(ATOM + "title") or "").lower():
        raise ValueError("unexpected feed")
    codes = set()
    urls = {}
    alert_days = {}
    excerpts = {}
    candidate_entries = 0
    entries = root.findall(ATOM + "entry")
    for entry in entries:
        entry_codes = set()
        for link in entry.findall(ATOM + "link"):
            post = candidate_post(link.get("href", ""))
            if post:
                code, canonical = post
                entry_codes.add(code)
                urls.setdefault(code, canonical)
        if not entry_codes:
            continue
        # Only attach Google-indexed text to a single exact post in this entry.
        # It is NOT proof of authorship or full post content.
        if len(entry_codes) == 1:
            code = next(iter(entry_codes))
            title = indexed_text(entry.findtext(ATOM+"title"), 160)
            summary = indexed_text(entry.findtext(ATOM+"summary") or entry.findtext(ATOM+"content"), 800)
            # Require the monitored handle in the entry itself, not merely in the feed query.
            if ACCOUNT in (title+" "+summary).lower() and len(summary) >= 30:
                excerpts.setdefault(code, {"searchTitle": title, "searchExcerpt": summary})
        candidate_entries += 1
        codes.update(entry_codes)
        # Atom dates reflect Google Alerts, NOT publication dates on Instagram.
        date = parse_alert_day(entry.findtext(ATOM + "published")) or parse_alert_day(entry.findtext(ATOM + "updated"))
        for code in entry_codes:
            if date and (code not in alert_days or date < alert_days[code]):
                alert_days[code] = date
    digest = hashlib.sha256("\n".join(sorted(codes)).encode()).hexdigest()[:16]
    return {
        "candidates": [{"url": urls[code], "alertDay": alert_days.get(code), **excerpts.get(code,{})} for code in sorted(codes)[:100]],
        "entries": len(entries), "unique": len(codes), "baseline": len(codes & BASELINE),
        "reference": len(codes & REFERENCE), "reference_total": len(REFERENCE),
        "non_candidate_entries": len(entries) - candidate_entries,
        "fingerprint": digest,
        # Compare across daily logs without logging post URLs or raw identifiers.
        "candidate_tokens": sorted(hashlib.sha256(code.encode()).hexdigest()[:20] for code in codes),
        "alert_days": sorted(set(alert_days.values())),
        "dated_candidates": len(alert_days),
        "baseline_calendar_offsets": sorted((dt.date.fromisoformat(alert_days[code]) - dt.date.fromisoformat(BASELINE_POST_DAYS[code])).days
                                            for code in BASELINE & alert_days.keys()),
    }

def parse_alert_day(value):
    if not value:
        return None
    try:
        stamp = dt.datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
        if stamp.tzinfo is None:
            return None
        return stamp.astimezone(dt.timezone(dt.timedelta(hours=9))).date().isoformat()
    except ValueError:
        return None

def parse_feed(raw):
    result = inspect_feed(raw)
    return (result["entries"], result["unique"], result["baseline"], result["fingerprint"])

class NoRedirect(u.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

def fetch_observation():
    url = os.environ.get('SANRIO_HK_INSTAGRAM_ALERT_RSS_URL', '')
    if not valid_feed(url):
        raise ValueError('missing or invalid configuration')
    req = u.Request(url, headers={'Accept':'application/atom+xml, application/xml','User-Agent':'SanrioPostHelperAlertsPilot/1.0'})
    with u.build_opener(NoRedirect()).open(req, timeout=20) as response:
        raw = response.read(MAX_BYTES+1)
    return inspect_feed(raw)

def main(persist=None):
    # Pilot runs at most seven scheduled JST calendar days. Manual runs always work.
    today = dt.datetime.now(dt.timezone(dt.timedelta(hours=9))).date()
    if os.environ.get("GITHUB_EVENT_NAME") == "schedule" and not (
        dt.date(2027, 1, 1) <= today <= dt.date(2027, 1, 7)
    ):
        print("[instagram-alert-pilot] scheduled trial ended; no request")
        return 0
    try:
        observation = fetch_observation()
    except Exception:
        print("[instagram-alert-pilot] failed: feed unavailable or invalid response")
        if persist:
            persist("error", [])
        return 1
    if persist:
        persist("ok", observation["candidates"])
    result = (f"[instagram-alert-pilot] JST={today} entries={observation['entries']} "
              f"unique_candidates={observation['unique']} baseline_matches={observation['baseline']}/3 "
              f"reference_matches={observation['reference']}/{observation['reference_total']} "
              f"non_candidate_entries={observation['non_candidate_entries']} "
              f"fingerprint={observation['fingerprint']} owner=unverified")
    details = ("[instagram-alert-pilot] candidate_tokens=" + ",".join(observation["candidate_tokens"])
               + " alert_days_JST=" + ",".join(observation["alert_days"])
               + " dated_candidates=" + str(observation["dated_candidates"])
               + " baseline_calendar_offsets=" + ",".join(map(str, observation["baseline_calendar_offsets"])))
    print(result)
    print(details)
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as f:
            f.write("### Instagram URL discovery pilot\n\n" + result + "\n\n" + details + "\n\n"
                    "Successful read, not a verified Instagram post date or author. Zero candidates is distinct from a failed read. Candidate tokens allow set comparison across runs; alert days are Google Alerts timestamps, not publication dates. Baseline calendar offsets compare observed profile date labels with RSS alert days; not measured elapsed time.\n")
    return 0

if __name__ == "__main__":
    sys.exit(main())
