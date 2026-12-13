"""Collect Rakuten Fashion listing start timestamps for catalog products."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import json
from pathlib import Path
import re
from urllib.request import urlopen


ITEM_URL = re.compile(r"https://brandavenue\.rakuten\.co\.jp/item/[A-Z]{2}[0-9]{4}/")
INITIAL_STATE = re.compile(rb"window\.__INITIAL_STATE__\s*=\s*([^\r\n]+);")


def listing_date(url):
    try:
        with urlopen(url, timeout=15) as response:
            if response.geturl() != url:
                return None
            match = INITIAL_STATE.search(response.read())
        if not match:
            return None
        detail = json.loads(match[1])["itemDetail"]
        if detail["status"] != "SUCCESS":
            return None
        stamp = datetime.fromisoformat(detail["data"]["product"]["from_timestamp"])
        if stamp.year <= 1970 or stamp.tzinfo is None:
            return None
        return stamp.astimezone(timezone.utc).isoformat(timespec="seconds")
    except (OSError, KeyError, TypeError, ValueError):
        return None


def refresh(current, previous, output):
    urls = set()
    for directory in (current, previous):
        for path in directory.glob("*.json"):
            if path.name == output.name or path.name.endswith("-popular.json"):
                continue
            for item in json.loads(path.read_text())["items"]:
                if ITEM_URL.fullmatch(item["url"]):
                    urls.add(item["url"])
    cache = previous / output.name
    saved = json.loads(cache.read_text()) if cache.exists() else {}
    dates = {url: stamp for url, stamp in saved.items() if url in urls}
    missing = sorted(urls - dates.keys())
    with ThreadPoolExecutor(max_workers=12) as pool:
        for url, stamp in zip(missing, pool.map(listing_date, missing)):
            if stamp:
                dates[url] = stamp
    output.write_text(json.dumps(dates, sort_keys=True, separators=(",", ":")) + "\n")
    print(f"Listing timestamps: {len(dates)}/{len(urls)} products")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("current", type=Path)
    parser.add_argument("previous", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    refresh(args.current, args.previous, args.output)
