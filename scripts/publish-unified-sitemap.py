"""Build the public sitemap from WordPress's current sitemap inventory."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import ftplib
from html.parser import HTMLParser
import io
import json
import os
from pathlib import Path
import re
import ssl
import uuid
from urllib.parse import quote, unquote, urlencode, urlsplit, urlunsplit
from urllib.request import Request, urlopen
import xml.etree.ElementTree as ET

BASE = "https://sanrio-fan.site/"
NS = "http://www.sitemaps.org/schemas/sitemap/0.9"
TAG = "{" + NS + "}"
IMAGE_NS = "http://www.google.com/schemas/sitemap-image/1.1"
IMAGE = "{" + IMAGE_NS + "}image"
ET.register_namespace("", NS)
ET.register_namespace("image", IMAGE_NS)


def fetch(url):
    if urlsplit(url).netloc != "sanrio-fan.site" or not url.startswith(BASE):
        raise ValueError("Unexpected sitemap host")
    with urlopen(Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=45) as response:
        if response.url != url:
            raise ValueError(f"Unexpected redirect from {url}")
        return response.read()


# (preferred tag, alternate spelling, shared post). Keep alternates eligible
# again if the reviewed terms or their published post membership change.
REVIEWED_TAG_ALIASES = (
    (150, 153, 215),  # 10x10 / テンバイ텐
    (152, 151, 215),  # アイディアス / idus
    (97, 98, 170),    # 85度C / 85cafe
    (102, 107, 180),  # アナスイ / ANNASUI
    (63, 60, 119),    # ビープル / Biople
    (64, 59, 119),    # chantacharm / チャントアチャーム
    (65, 62, 119),    # コスメキッチン / CosmeKitchen
    (54, 55, 116),    # チャーミーキティ / Charmmykitty
    (53, 57, 116),    # SPAO / スパオ
    (143, 144, 209),  # エヴァンゲリオン / EVANGELION
    (172, 166, 224),  # ジェンティ / GENTii
    (87, 83, 153),    # リトルツインスターズ / キキララ
)


def taxonomy_rows(kind, ids, fields):
    params = urlencode({"include": ",".join(map(str, sorted(ids))),
                        "per_page": len(ids), "_fields": fields})
    data = json.loads(fetch(BASE + f"wp-json/wp/v2/{kind}?{params}"))
    return {row["id"]: row for row in data}


def reviewed_tag_aliases():
    tag_ids = {tag for preferred, alias, _ in REVIEWED_TAG_ALIASES for tag in (preferred, alias)}
    post_ids = {post for _, _, post in REVIEWED_TAG_ALIASES}
    terms = taxonomy_rows("tags", tag_ids, "id,count,link")
    posts = taxonomy_rows("posts", post_ids, "id,tags")
    aliases = {}
    for preferred, alias, post_id in REVIEWED_TAG_ALIASES:
        primary = terms.get(preferred, {})
        alternate = terms.get(alias, {})
        post_tags = posts.get(post_id, {}).get("tags", ())
        if (primary.get("count") == alternate.get("count") == 1
                and preferred in post_tags and alias in post_tags
                and primary.get("link", "").startswith(BASE + "tag/")
                and alternate.get("link", "").startswith(BASE + "tag/")):
            aliases[alternate["link"]] = primary["link"]
    return aliases


# A reviewed published page omitted at the SEOPress page-sitemap boundary.
# Use its current REST data and public canonical when the source still omits it.
REVIEWED_PAGE_GAPS = {
    5564: BASE + "en/product-details/product-c36641abc457cb3e-en/",
}


class PageIndexing(HTMLParser):
    def __init__(self):
        super().__init__()
        self.canonicals = set()
        self.noindex = False
        self.links = set()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "a" and attrs.get("href"):
            self.links.add(attrs["href"])
        if tag == "link" and attrs.get("rel") == "canonical":
            self.canonicals.add(attrs.get("href"))
        if tag == "meta" and attrs.get("name", "").lower() in {"robots", "googlebot"}:
            self.noindex |= "noindex" in attrs.get("content", "").lower()


def recover_page_gaps(root, entries):
    missing = {page_id for page_id, url in REVIEWED_PAGE_GAPS.items() if url not in entries}
    if not missing:
        return 0
    pages = taxonomy_rows("pages", missing, "id,link,status,modified_gmt")
    restored = 0
    for page_id, page in pages.items():
        url = REVIEWED_PAGE_GAPS.get(page_id)
        if page["status"] != "publish" or page["link"] != url:
            continue
        with urlopen(Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=45) as response:
            if response.url != url or "noindex" in response.headers.get("X-Robots-Tag", "").lower():
                continue
            indexing = PageIndexing()
            indexing.feed(response.read().decode("utf-8"))
        if indexing.noindex or indexing.canonicals != {url}:
            continue
        item = ET.SubElement(root, TAG + "url")
        ET.SubElement(item, TAG + "loc").text = url
        if page.get("modified_gmt"):
            ET.SubElement(item, TAG + "lastmod").text = page["modified_gmt"] + "Z"
        entries[url] = item
        restored += 1
    return restored



def sitemap_location_for_wire(location):
    """Percent-escape Unicode in a page path while retaining existing escapes.

    Do not re-encode an existing ASCII URL, query, fragment, or any image URL.
    In the static sitemap the path identifies the same WordPress resource.
    """
    parts = urlsplit(location)
    if parts.path.isascii():
        return location
    if parts.query or parts.fragment or parts.netloc != "sanrio-fan.site" or parts.scheme != "https":
        raise ValueError("Unexpected Unicode page location in sitemap")
    return urlunsplit((parts.scheme, parts.netloc, quote(parts.path, safe="/%:@!$&'()*+,;=-._~"), "", ""))


def encode_page_locations(root):
    changed = 0
    seen = set()
    for item in root.findall(TAG + "url"):
        loc = item.find(TAG + "loc")
        wire = sitemap_location_for_wire(loc.text)
        normal = re.sub(r"%[0-9a-fA-F]{2}", lambda m: m.group(0).upper(), wire)
        if normal in seen:
            raise ValueError("Duplicate sitemap URL after UTF-8 URL encoding")
        seen.add(normal)
        if wire != loc.text:
            loc.text = wire
            changed += 1
    return changed

def remove_images(root):
    """Keep the unified sitemap page-only without changing source sitemaps."""
    removed = 0
    for item in root.findall(TAG + "url"):
        for image in item.findall(IMAGE):
            item.remove(image)
            removed += 1
    return removed


def refresh_latest_lists(entries):
    """Use a real publication date for lists that visibly include the latest post."""
    api = BASE + "wp-json/wp/v2/posts?per_page=3&orderby=date&order=desc&_fields=link,date_gmt"
    try:
        posts = json.loads(fetch(api))
        newest = posts[0]["link"]
        published = datetime.fromisoformat(posts[0]["date_gmt"] + "+00:00")
        if not newest.startswith(BASE) or published > datetime.now(timezone.utc):
            return
        missing = sum(p["link"] not in entries for p in posts)
        print(f"Latest posts present: {len(posts) - missing}/{len(posts)}")
        if missing:
            print("::warning::Review latest post coverage in source sitemap before including any missing URLs")
        if newest not in entries:
            return
    except (OSError, ValueError, KeyError, TypeError, IndexError):
        print("::warning::Latest publication unavailable, keeping original sitemap dates")
        return

    for url in (BASE, BASE + "articles/"):
        row = entries.get(url)
        if row is None:
            continue
        stamp = row.find(TAG + "lastmod")
        try:
            if stamp is not None and stamp.text:
                current = datetime.fromisoformat(stamp.text.replace("Z", "+00:00"))
                if current.tzinfo is None or current >= published:
                    continue
            page = PageIndexing()
            page.feed(fetch(url).decode("utf-8"))
            if page.noindex or page.canonicals != {url}:
                continue
            if not {newest, urlsplit(newest).path}.intersection(page.links):
                print("::warning::Latest post not linked yet on " + url)
                continue
        except (OSError, ValueError, TypeError):
            print("::warning::Could not validate latest links on " + url)
            continue
        if stamp is None:
            stamp = ET.Element(TAG + "lastmod")
            row.insert(1, stamp)
        stamp.text = published.isoformat().replace("+00:00", "Z")
        print("Updated list lastmod", url, stamp.text)


def build():
    excluded_tags = set(json.loads(
        Path(__file__).with_name("sitemap-excluded-tags.json").read_text(encoding="utf-8")
    ))
    index = ET.fromstring(fetch(BASE + "sitemaps.xml"))
    if index.tag != TAG + "sitemapindex":
        raise ValueError("Expected the SEOPress sitemap index")
    sitemap_urls = [item.findtext(TAG + "loc") for item in index.findall(TAG + "sitemap")]
    # WordPress attachment pages redirect to their media files. Image entries
    # embedded in the post and page sitemaps still flow through unchanged.
    sources = [url for url in sitemap_urls if not url.startswith(BASE + "attachment-sitemap")]
    required = ("post-sitemap", "page-sitemap")
    if not all(any(url.startswith(BASE + prefix) for url in sources) for prefix in required):
        raise ValueError("Missing post or page sitemap")
    root = ET.Element(TAG + "urlset")
    entries = {}
    tag_aliases = reviewed_tag_aliases()
    excluded = set()
    with ThreadPoolExecutor(max_workers=4) as pool:
        for url, data in zip(sources, pool.map(fetch, sources)):
            child = ET.fromstring(data)
            if child.tag != TAG + "urlset":
                raise ValueError(f"Expected URL list at {url}")
            items = child.findall(TAG + "url")
            if not items and not url.startswith(BASE + "post_format-sitemap"):
                raise ValueError(f"Unexpected empty sitemap at {url}")
            tag_locations = ({item.findtext(TAG + "loc") for item in items}
                             if url.startswith(BASE + "post_tag-sitemap") else set())
            for item in items:
                location = item.findtext(TAG + "loc")
                if not location or not location.startswith(BASE):
                    raise ValueError(f"Invalid page URL in {url}")
                if location in tag_locations and tag_aliases.get(location) in tag_locations:
                    excluded.add(location)
                    continue
                if unquote(urlsplit(location).path).rstrip("/") in excluded_tags:
                    continue
                if location in entries:
                    existing = entries[location]
                    known = {ET.tostring(node) for node in existing}
                    for node in item:
                        if node.tag not in {TAG + "loc", TAG + "lastmod"} and ET.tostring(node) not in known:
                            existing.append(node)
                else:
                    entries[location] = item
                    root.append(item)
    # Exclude the retired language guides even while source caches expire.
    for url in list(entries):
        if re.fullmatch(r"/(?:(?:ko|es|zh-hans|zh-hant)(?:/[a-z0-9-]+)?|en(?:/characters(?:/(?:hanamaru-obake|hellokitty|mymelody))?)?)/?", unquote(urlsplit(url).path)):
            root.remove(entries.pop(url))
    restored = recover_page_gaps(root, entries)
    print(f"Restored {restored} verified published URLs omitted by the source sitemap")
    english_product_urls = [
        url for url in entries
        if urlsplit(url).path.rstrip("/") == "/en/product-details"
        or urlsplit(url).path.startswith("/en/product-details/")
    ]
    for url in english_product_urls:
        root.remove(entries.pop(url))
    print(f"Excluded {len(english_product_urls)} English product section URLs")
    # Reviewed landing page and home-linked detail cohort, 2026-12-24.
    # Keep the remaining product exclusions, and never force missing URLs.
    reviewed_products = {
        BASE + "product-details/",
        BASE + "product-0fcfda439629e53e/",
        BASE + "product-249b0acc6e22806b/",
        BASE + "product-2956997fff8b8e65/",
        BASE + "product-42134403290ccdc1/",
        BASE + "product-52854fcf6e597d4d/",
        BASE + "product-728c220d69ca0093/",
        BASE + "product-72df7c79e35369f9/",
        BASE + "product-7c70d0b63e119069/",
        BASE + "product-9730b22fde09b213/",
        BASE + "product-9a6fc7cee941175a/",
        BASE + "product-a1242b575afd0168/",
        BASE + "product-a16ed4bfd8566a84/",
        BASE + "product-a1f9825c701f8bea/",
        BASE + "product-ab6f77b07b787c7b/",
        BASE + "product-b84231a34001146b/",
        BASE + "product-b89d43d05b2b2041/",
        BASE + "product-c19884772389db0a/",
        BASE + "product-c9b7d2568467e5c6/",
        BASE + "product-cb7a11c5c4de259a/",
        BASE + "product-d2e8ebab1773f9d4/",
        BASE + "product-dfb3ea3180cfe263/",
        BASE + "product-f4390fd4b1697226/",
        BASE + "product-f6e52a0d132c6777/",
        BASE + "product-f7a6a807007fb74d/",
    }
    print(f"Reviewed Japanese product URLs in source: {len(reviewed_products.intersection(entries))}")
    japanese_product_urls = [
        url for url in entries
        if re.fullmatch(r"/product-(?:details|[0-9a-f]{16})/?", urlsplit(url).path)
        and url not in reviewed_products
    ]
    for url in japanese_product_urls:
        root.remove(entries.pop(url))
    print(f"Excluded {len(japanese_product_urls)} Japanese product section URLs")
    # Taxonomy saves do not reliably correspond to changes in listed posts.
    for url, row in entries.items():
        stamp = row.find(TAG + "lastmod")
        if stamp is None:
            continue
        try:
            dt = datetime.fromisoformat((stamp.text or "").replace("Z", "+00:00"))
            valid = dt.tzinfo is not None and dt <= datetime.now(timezone.utc)
        except ValueError:
            valid = False
        if not valid or urlsplit(url).path.startswith(("/tag/", "/category/")):
            row.remove(stamp)
    refresh_latest_lists(entries)
    print(f"Removed {remove_images(root)} image references")
    encoded_locations = encode_page_locations(root)
    print(f"Percent-encoded {encoded_locations} Unicode page paths")
    data = ET.tostring(root, encoding="utf-8", xml_declaration=True)
    if not 0 < len(entries) <= 50000 or len(data) > 52428800:
        raise ValueError("Sitemap is outside protocol limits")
    print(f"Excluded {len(excluded - entries.keys())} reviewed duplicate tag URLs")
    print(f"Built {len(entries)} unique URLs from {len(sources)} files. Bytes: {len(data)}")
    return data


def read(ftp, name):
    buffer = io.BytesIO()
    ftp.retrbinary("RETR " + name, buffer.write)
    return buffer.getvalue()


def write(ftp, name, data):
    temp = f"{name}.{uuid.uuid4().hex}.tmp"
    ftp.storbinary("STOR " + temp, io.BytesIO(data))
    if read(ftp, temp) != data:
        raise ValueError(f"Upload verification failed for {name}")
    ftp.rename(temp, name)


def publish(data):
    host = os.environ["LOLIPOP_FTP_HOST"]
    endpoint = urlsplit(host if "://" in host else "ftp://" + host)
    with ftplib.FTP_TLS(timeout=45, context=ssl.create_default_context()) as ftp:
        ftp.connect(endpoint.hostname, endpoint.port or 21)
        ftp.login(os.environ["LOLIPOP_FTP_USER"], os.environ["LOLIPOP_FTP_PASSWORD"])
        ftp.prot_p()
        ftp.cwd("sanrio-fan")
        if "wp-config.php" not in ftp.nlst() or read(ftp, "ads.txt") != fetch(BASE + "ads.txt"):
            raise ValueError("Unable to verify the WordPress document root")
        robots = read(ftp, "robots.txt")
        if robots != fetch(BASE + "robots.txt"):
            raise ValueError("Public robots.txt differs from the copy on the server")
        rules = [line for line in robots.splitlines(keepends=True)
                 if not line.lstrip().lower().startswith(b"sitemap:")]
        new_robots = b"".join(rules).rstrip() + b"\n\nSitemap: " + (BASE + "sitemap.xml").encode() + b"\n"

        files = set(ftp.nlst())
        old = read(ftp, "sitemap.xml") if "sitemap.xml" in files else None
        changed = old != data
        robots_changed = robots != new_robots
        try:
            if changed:
                write(ftp, "sitemap.xml", data)
            if fetch(BASE + "sitemap.xml") != data:
                raise ValueError("Public /sitemap.xml differs from the built XML")
            if robots_changed:
                write(ftp, "robots.txt", new_robots)
                if fetch(BASE + "robots.txt") != new_robots:
                    raise ValueError("Public robots.txt differs from the uploaded file")
        except Exception:
            if robots_changed and read(ftp, "robots.txt") == new_robots:
                write(ftp, "robots.txt", robots)
            if changed and "sitemap.xml" in ftp.nlst() and read(ftp, "sitemap.xml") == data:
                if old is None:
                    ftp.delete("sitemap.xml")
                else:
                    write(ftp, "sitemap.xml", old)
            raise
    print("Verified direct /sitemap.xml response and robots.txt")


if __name__ == "__main__":
    import sys
    sitemap = build()
    if sys.argv[1:] == ["--publish"]:
        publish(sitemap)
