"""Bounded, reversible WordPress product hub pagination (one existing page only)."""
import base64, json, os, re, subprocess, time, urllib.request, urllib.parse
from html.parser import HTMLParser
from pathlib import Path
SITE = "https://sanrio-fan.site"
HUB = SITE + "/product-details/"
ENDPOINT = SITE + "/wp-json/wp/v2/pages/3100"
MARK = "<!-- sf-product-detail-pilot:v1 -->"
PAGED = "<!-- sf-priority-s-pagination:v1 -->"
SIZE = 50
BACKUP = Path("priority-s-hub-backup.enc")

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

class Scan(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []
        self.canonical = []
        self.robots = []
    def handle_starttag(self, tag, attributes):
        a = dict(attributes)
        if tag == "a" and a.get("href"):
            self.links.append(urllib.parse.urljoin(HUB, a["href"]))
        if tag == "link" and "canonical" in a.get("rel","").split():
            self.canonical.append(a.get("href"))
        if tag == "meta" and a.get("name","").lower() in ("robots","googlebot","bingbot"):
            self.robots.append(a.get("content",""))

def detail_links(raw):
    s = Scan()
    s.feed(raw)
    return [x for x in s.links if re.fullmatch(re.escape(SITE)+r"/product-[0-9a-f]{16}/", x)]

def split(raw):
    assert raw.count(MARK) == 1 and PAGED not in raw and "<!--nextpage-->" not in raw
    marker = '<div class="sf-detail-hub">'
    assert raw.count(marker) == 1
    prefix, rest = raw.split(marker, 1)
    body, suffix = rest.split("</div>", 1)
    cards = re.findall(r"<a\b[^>]*>.*?</a>", body, re.S | re.I)
    assert not re.sub(r"<a\b[^>]*>.*?</a>", "", body, flags=re.S | re.I).strip()
    all_links = detail_links(body)
    assert 30 <= len(cards) <= 1500 and len(cards) == len(all_links) == len(set(all_links))
    assert all(len(detail_links(card)) == 1 for card in cards)
    chunks = [cards[i:i+SIZE] for i in range(0,len(cards),SIZE)]
    def url(n): return HUB if n == 1 else HUB+str(n)+"/"
    parts = []
    for i, chunk in enumerate(chunks, 1):
        nav = '<nav aria-label="商品一覧のページ送り" style="display:flex;flex-wrap:wrap;gap:8px;margin:16px 0">' + ''.join(
            '<span aria-current="page" style="padding:8px;font-weight:bold">'+str(n)+'</span>' if n==i else
            '<a style="padding:8px" href="'+url(n)+'">'+str(n)+'</a>' for n in range(1,len(chunks)+1))+'</nav>'
        label = '<p>商品 '+str((i-1)*SIZE+1)+'〜'+str(min(i*SIZE,len(cards)))+'件目（全'+str(len(cards))+'件）</p>'
        parts.append(prefix+PAGED+label+nav+marker+'\n'.join(chunk)+'</div>'+nav+suffix)
    updated = '<!--nextpage-->'.join(parts)
    assert detail_links(updated) == all_links
    return updated, [detail_links(''.join(chunk)) for chunk in chunks]

def request(url, payload=None, authenticated=False):
    headers = {"User-Agent":"SanrioFanSiteAudit/1.0 (bounded product pagination verification)"}
    if authenticated:
        assert url.startswith(ENDPOINT)
        token = base64.b64encode((os.environ["SANRIO_WP_USER"]+":"+os.environ["SANRIO_WP_APP_PASSWORD"]).encode()).decode()
        headers["Authorization"] = "Basic "+token
        headers["Content-Type"] = "application/json"
    start = time.monotonic()
    req = urllib.request.Request(url, headers=headers, data=json.dumps(payload,ensure_ascii=False).encode() if payload is not None else None)
    with urllib.request.build_opener(NoRedirect).open(req,timeout=45) as f:
        ms = round((time.monotonic()-start)*1000)
        data = f.read(8*1024*1024+1)
        assert len(data) <= 8*1024*1024
        return data, ms, f.headers

def read_page():
    data,_,_ = request(ENDPOINT+"?context=edit",authenticated=True)
    p = json.loads(data)
    assert p["id"]==3100 and p["link"]==HUB and p["slug"]=="product-details" and p["status"]=="publish"
    return p["content"]["raw"]

def write(raw):
    data,_,_ = request(ENDPOINT,{"content":raw},authenticated=True)
    p=json.loads(data)
    assert p["id"]==3100 and p["link"]==HUB and p["status"]=="publish"

def verify(n, expected, total, baseline_bytes):
    url = HUB if n==1 else HUB+str(n)+"/"
    data,ms,h = request(url)
    raw=data.decode("utf-8","replace")
    s=Scan();s.feed(raw)
    got=detail_links(raw)
    # Theme may add a small set of links outside the hub; all 50 exact chunk
    # links still must exist, and the other 950 must not appear.
    assert set(expected).issubset(got), "missing expected product links"
    assert len(set(got)) <= len(expected)+15, "full hub still rendered"
    assert len(data) < baseline_bytes * 0.8, "HTML did not shrink by at least 20%"
    assert s.canonical == [url], "missing or different canonical"
    assert not re.search(r"\b(noindex|none)\b"," ".join(s.robots+[h.get("X-Robots-Tag","")]),re.I)
    assert (HUB if n>1 else HUB+"2/") in s.links, "page navigation missing"
    return {"page":n,"html_bytes":len(data),"ttfb_ms":ms,"product_links":len(set(got)),"cache":h.get("X-LiteSpeed-Cache","")}

def local_test():
    cards=''.join(f'<a href="{SITE}/product-{i:016x}/"><img src="https://example.com/{i}.jpg" loading="lazy"><strong>{i}</strong></a>\n' for i in range(101))
    raw=MARK+'<style>.sf-detail-hub{display:grid}</style><section><p>説明</p><div class="sf-detail-hub">'+cards+'</div></section>'
    new,chunks=split(raw)
    assert list(map(len,chunks))==[50,50,1]
    assert new.count("<!--nextpage-->")==2
    assert detail_links(new)==detail_links(raw)
    print("PASS offline: preserves all links and card markup, 50/50/1 pagination")

def prepare():
    raw=read_page()
    updated,chunks=split(raw)
    before,ms,h=request(HUB)
    assert set(detail_links(raw)).issubset(detail_links(before.decode("utf-8","replace")))
    # Encrypt the exact original content with an existing secret. No raw
    # content or credentials in logs/artifacts.
    payload=json.dumps({"original":raw,"updated":updated,"chunks":chunks,"before_bytes":len(before),"before_ms":ms},ensure_ascii=False).encode()
    subprocess.run(["openssl","enc","-aes-256-cbc","-salt","-pbkdf2","-iter","200000","-pass","env:SANRIO_WP_APP_PASSWORD","-out",str(BACKUP)],input=payload,check=True)
    print(json.dumps({"before_html_bytes":len(before),"before_ttfb_ms":ms,"original_links":sum(map(len,chunks)),"pages":len(chunks),"page_size":SIZE}))

def apply():
    p=json.loads(subprocess.run(["openssl","enc","-d","-aes-256-cbc","-pbkdf2","-iter","200000","-pass","env:SANRIO_WP_APP_PASSWORD","-in",str(BACKUP)],stdout=subprocess.PIPE,check=True).stdout)
    original,updated,chunks=p["original"],p["updated"],p["chunks"]
    assert read_page()==original,"concurrent edit; nothing changed"
    attempted=False
    try:
        attempted=True
        write(updated)
        assert read_page()==updated,"REST content mismatch"
        rows=[]
        for n in sorted(set([1,2,len(chunks)])):
            time.sleep(3)
            rows.append(verify(n,chunks[n-1],len(chunks),p["before_bytes"]))
        print("PUBLISHED AND VERIFIED",json.dumps({"products_preserved":sum(map(len,chunks)),"pages":len(chunks),"before_bytes":p["before_bytes"],"verified":rows}))
    except Exception:
        if attempted:
            current=read_page()
            if current==updated:
                write(original)
                assert read_page()==original,"rollback verification failed"
                print("ROLLBACK VERIFIED: original content restored")
            elif current==original:
                print("Original content unchanged")
            else:
                print("Concurrent or normalized content; refusing to overwrite; encrypted backup retained")
        raise

if __name__=="__main__":
    import sys
    {"test":local_test,"prepare":prepare,"apply":apply}[sys.argv[1]]()
