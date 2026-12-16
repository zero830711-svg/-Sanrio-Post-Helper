"""One dated editorial amendment to the published character directory. No SEO or media writes."""
import base64, hashlib, json, os, re, subprocess, sys, time
from collections import Counter
from datetime import datetime, timedelta, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib import request, error

SITE = "https://sanrio-fan.site"
URL = SITE + "/characters/"
ROUTE = SITE + "/wp-json/wp/v2/pages/821"
MARK = "sf-release-202612"
PILL = '<a class="sf-pill" href="#sf-release-202612">発売日・予約カレンダー</a>'
NOTE = '<p class="sf-note">非公式ファンサイトの買い物ガイドです。'
END = 'バッドばつ丸の新作グッズ</a>'
F = Path('blog/seo/characters-calendar-202612.html.txt')
EXPECTED = "1a2d53cc148216f1ccb496ad1f94e2a13a371e50a09fb257e4ff51edf4f55e4f"
BACKUP = Path("page821.cms")
CERT = """-----BEGIN CERTIFICATE-----
MIIEKzCCApOgAwIBAgIUAW7cPdNOqGzZzykNKry71qdxxRswDQYJKoZIhvcNAQEL
BQAwJTEjMCEGA1UEAwwaU2FucmlvUHVibGljQ2FsZW5kYXJCYWNrdXAwHhcNMjYx
MjE2MDg0MjIxWhcNMjcwNDE1MDg0MjIxWjAlMSMwIQYDVQQDDBpTYW5yaW9QdWJs
aWNDYWxlbmRhckJhY2t1cDCCAaIwDQYJKoZIhvcNAQEBBQADggGPADCCAYoCggGB
ALBDymLb5po8mZ17HvGofAJYBiwr+RgmAfpNv/ZQ2hE0uo2ndu7gm2dDNc2egTrO
yTmeBjF0NRBiGY9WjH5EbqChmBXVrI2eD9QacwIdZtHB4JP3hZCfK4rhG6tn7MQx
ba82zOY7lWEDnVKXQKVbQW9ntQkvOeOuRQJut+m6jKm1fqMWGYWi/aMuLjY5cg0T
oc+9vSuQjeZeqcXcftE5VbpJkUdo00X9Bg9nPHvxQnyBdkTA+KvoA5kmR3O30Heb
XKgsJDBEEav24qhcHpniBO53eK8v3IQpRHAo54fLSI1x5Ta7fMSlx80Tzn/QnbYw
7aOnEhwMv09XZy17uv3YDtEjoV3tYFALB9bfG09scQJmXZiAwxLEHR4xNAHO8TPG
YHG+5R9uysjpHnQ4/otVUpRFaoopXe8WCqAQpQCC6gxH8PzrPHDBWJnH8ClctGfQ
S0H7aMbxG/PH4PgifgC8yHJ01ydP6FHeRRU4ThEwoFhAQzEjb0h3ws+p/dRLsmfA
jQIDAQABo1MwUTAdBgNVHQ4EFgQUPsrkfsTezoi4MmX2QcxBN+wgEikwHwYDVR0j
BBgwFoAUPsrkfsTezoi4MmX2QcxBN+wgEikwDwYDVR0TAQH/BAUwAwEB/zANBgkq
hkiG9w0BAQsFAAOCAYEAV5txXa5MaNJsf7V4hyY6f5urfUfbQ8lxjhrZcoeglU5L
gK+zPhKE6F7PyeiEsFhTsSW0kmgbAB8YhFqMEvRIT8GaWW3djttrUiwZOLWbeTfq
2VJsR7CzrqfartC3GKeRrg4bzL4Zgz0Ia9qYaOIJk9C8plY1BHh4uKID6QeQtAg3
/74DR9AncbOSwVi3myfU509X1YHMIXF8ZYIHEpMaHhLvwmOZB95CR7L7oYV9bTji
bya3TZR3RsaIJ6hsop3Gm1/aZKvnATBWa0YLJtT0vbsS/kQDZjMIfshPzxX9Uvbr
AdluXE1SY6FGOdLxULdwbQGhYTFSQy+gGDcLgRf2LmrWmaLjeVJcnJp4ZP0EjjNh
yUsWrtATE6CVFZsAngL8CyYYhxyINNmn+Uah7GyEWV9CeUi1pKG6+WtxeuhTgeez
xAeVo6Kmaz7HSMsyS3UIEU7eptta6qQQClV1YzZ2Ai9R6sWvSf3/GJleaeAzfAGG
rqXItONugyk5Yybv6pPu
-----END CERTIFICATE-----
"""
class Check(Exception): pass

def check(value, message):
    if not value:
        raise Check(message)

def digest(data):
    return hashlib.sha256(data.encode()).hexdigest()

class Tags(HTMLParser):
    def __init__(self, s):
        super().__init__()
        self.start = []
        self.feed(s)
        self.close()
    def handle_starttag(self, tag, attrs):
        self.start.append((tag, dict(attrs)))
    def get(self, tag, attr):
        return [d[attr] for t,d in self.start if t==tag and attr in d]

def insert(raw):
    c = F.read_text()
    check(digest(c) == EXPECTED, "unreviewed calendar")
    check(MARK not in raw and raw.count(END)==1 and raw.count(NOTE)==1, "unexpected page structure")
    check(raw.count('data-character=')==36 and raw.count('-new-goods/')==10, "unexpected navigation")
    # No inline scripts, extra headings above existing anchors or changes to existing markup.
    c = ''.join(s.strip() for s in c.splitlines())
    candidate = raw.replace(END, END + PILL,1).replace(NOTE,c+NOTE,1)
    check(candidate.replace(PILL,'',1).replace(c,'',1)==raw, "patch not reversible")
    check(Tags(candidate).get('img','src')==Tags(raw).get('img','src'), "changed image")
    return candidate

def inspect(body, prev):
    source = Tags(body)
    ids = source.get('section','id')
    check(ids.count(MARK)==1 and source.get('a','href').count('#'+MARK)==1, 'calendar marker')
    check(len(source.get('a','data-character'))==36, 'directory changed')
    check(source.get('input','id').count('sf-character-filter')==1, 'missing directory filter')
    check('sf-directory-grid' in source.get('div','id'), 'missing directory')
    check('https://schema.org/ItemList' in source.get('section','itemtype'), 'missing ItemList')
    check(source.get('li','itemprop').count('itemListElement')>=6, 'missing items')
    for tag, attr in [('a','href'),('time','datetime'),('li','id')]:
        required = Counter(Tags(F.read_text()).get(tag,attr))
        check(not (required - Counter(source.get(tag,attr))), "calendar fields")
    check(not (Counter(Tags(prev).get('a','href'))-Counter(source.get('a','href'))), 'existing content links missing')
    canon = [d.get('href') for t,d in source.start if t=='link' and d.get('rel')=='canonical']
    check(canon and set(canon)=={URL}, "canonical")
    check(not any('noindex' in d.get('content','').lower() for t,d in source.start if t=='meta' and d.get('name','').lower() in ('bingbot','robots','googlebot')), "robots")
    for text in ('沖縄県','各726円','3,850円','1,100円','978-4-05-206424-1','1,870円','事前予約','2026年12月16日'):
        check(text in body,'missing calendar fact')
    return len(canon)

class NoRedirect(request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):
        raise Check("redirect refused")

def fetch(route, content=None):
    headers = {'User-Agent':'SanrioEditorialPublisher/1.0'}
    if route.startswith(ROUTE):
        user, pw = os.environ['SANRIO_WP_USER'], os.environ['SANRIO_WP_APP_PASSWORD']
        check(user and pw,'credentials unavailable')
        headers['Authorization'] = 'Basic '+base64.b64encode((user+':'+pw).encode()).decode()
    data = None
    if content is not None:
        check(route==ROUTE, 'unexpected endpoint')
        headers['Content-Type']='application/json'
        data=json.dumps({'content':content},ensure_ascii=False).encode()
    with request.build_opener(NoRedirect).open(request.Request(route, headers=headers, data=data),timeout=45) as r:
        check(r.status==200, 'HTTP status')
        if not route.startswith(ROUTE):
            check('noindex' not in r.headers.get('x-robots-tag','').lower(), 'public robots header')
        return r.read().decode()

def current():
    p = json.loads(fetch(ROUTE+'?context=edit&_fields=id,slug,status,link,modified_gmt,content,title,featured_media'))
    check((p['id'],p['slug'],p['status'],p['link'])==(821,'characters','publish',URL),'unexpected page')
    return p

def raw(p):
    return p['content']['raw']

def guard(p, b):
    check((p['id'],p['slug'],p['link'],p['status'],p['featured_media'],p['title']['raw'])==
          (b['id'],b['slug'],b['link'],b['status'],b['featured_media'],b['title']['raw']),'page identity or media changed')

def prepare():
    before = current()
    origin = raw(before)
    new = insert(origin)
    print('Preflight SHA256:',digest(origin),'new:',digest(new),flush=True)
    check('sf-character-filter' in origin and 'sf-directory-grid' in origin, 'unexpected template')
    page = fetch(URL)
    before_tags=Tags(page)
    check(not (Counter(Tags(origin).get('a','href'))-Counter(before_tags.get('a','href'))), 'old live links differ')
    check(MARK not in page,'already present')
    cert = Path('backup-cert.pem')
    cert.write_text(CERT)
    subprocess.run(['openssl','cms','-encrypt','-aes256','-binary','-outform','DER','-out',str(BACKUP),str(cert)],
                   input=json.dumps({'wp':before,'html':page},ensure_ascii=False).encode(),check=True)
    check(BACKUP.stat().st_size>len(origin),'backup failure')
    print("Backed up public page and restricted WP source (encrypted). Original anchors:",len(Tags(origin).get('a','href')),flush=True)

def apply(approved):
    check(len(approved)==64 and BACKUP.stat().st_size>5000,'no approval hash or backup')
    check(datetime.now(timezone(timedelta(hours=9))).date().isoformat()=='2026-12-16','editorial window expired')
    before = current()
    prev = raw(before)
    check(digest(prev)==approved,'changed since review')
    after = insert(prev)
    posted = json.loads(fetch(ROUTE,after))
    try:
        guard(posted,before)
        check(raw(posted)==after, 'content changed on write')
        reread=current()
        guard(reread,before)
        check(raw(reread)==after, 'content read-back mismatch')
        bare=fetch(URL)
        if MARK not in bare:
            probe=fetch(URL+'?verify_calendar='+str(int(time.time())))
            inspect(probe,prev)
            for wait in [4,10,20]:
                time.sleep(wait)
                bare=fetch(URL)
                if MARK in bare: break
            if MARK not in bare:
                print('WP verified; public bare URL is stale. Verify cache separately.',flush=True)
                return
        n=inspect(bare,prev)
        print('Published page 821 verified: 36 entries, 10 hubs preserved, 6 dates/items, 6 sources, ItemList. Self canonical count:',n,flush=True)
    except Exception:
        now=current()
        if raw(now) == raw(posted) and now['modified_gmt'] == posted['modified_gmt']:
            guard(now,before)
            fetch(ROUTE,prev)
            check(raw(current())==prev, 'REST restore mismatch')
            print('Restored original content due to failed verification.',flush=True)
        else:
            print('Concurrent edit; manual review required.',flush=True)
        raise

if __name__ == '__main__':
    try:
        if sys.argv[1:] == ['prepare']: prepare()
        elif len(sys.argv)==3 and sys.argv[1]=='apply': apply(sys.argv[2])
        else: raise Check('invalid operation')
    except Exception as e:
        print("Stopped:",type(e).__name__,str(e) if isinstance(e,Check) else getattr(e,'code',''),flush=True)
        sys.exit(1)
