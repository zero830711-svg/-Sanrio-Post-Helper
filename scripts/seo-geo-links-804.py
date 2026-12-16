"""Add three static photo guide links in the catalog without editing its search code."""
import base64, hashlib, json, os, re, subprocess, sys, time
from collections import Counter
from datetime import datetime, timedelta, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib import request, error

SITE = "https://sanrio-fan.site"
URL = SITE+'/goods/'
ROUTE = SITE+'/wp-json/wp/v2/pages/804'
CAPS = SITE+'/wp-json/wp/v2/users/me?context=edit&_fields=capabilities'
MARK = "sf-catalog-photo-guides"
TARGETS = [(1829, 'sanrio-nui-bags', 'ぬい活バッグ・ポーチ'),
           (1830, 'sanrio-towels', 'タオル・ハンカチ'),
           (1831, 'sanrio-stationery', '文具・シール')]
OLD = '本・カレンダー</a></div>'
ADD = ('<div id="sf-catalog-photo-guides"><p><strong>写真で見比べるグッズ特集</strong></p>'
       '<div class="sf-cats">' + ''.join(f'<a class="sf-pill" href="{SITE}/{slug}/">{label}特集</a>' for _,slug,label in TARGETS)
       + '</div></div>')
BACKUP = Path("catalog804.cms")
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

def insert(origin):
    check(origin.count(OLD)==1 and 'ジャンルから探す' in origin, "catalog structure")
    check(MARK not in origin and all('/'+slug+'/' not in origin for _,slug,_ in TARGETS),'duplicate link')
    check('sf-unified-search-data' in origin and 'sf-article-search' in origin,'search widget missing')
    result=origin.replace(OLD,OLD+ADD,1)
    check(result.replace(ADD,'',1)==origin,'not reversible')
    for tag, attr in [('img','src'),('input','id'),('script','data-src')]:
        check(Tags(result).get(tag,attr)==Tags(origin).get(tag,attr),'changed protected element')
    return result

def canonical(url, body):
    tags=Tags(body)
    canon=[d.get('href') for t,d in tags.start if t=='link' and d.get('rel')=='canonical']
    check(canon and set(canon)=={url},'canonical')
    check(not any('noindex' in d.get('content','').lower() for t,d in tags.start if t=='meta' and d.get('name','').lower() in ('bingbot','robots','googlebot')), 'robots')
    return len(canon)

def protected(body,prev):
    tags=Tags(body)
    check('sf-unified-search-data' in tags.get('script','id') and 'sf-article-search' in tags.get('input','id'),'widget selector')
    check(not (Counter(Tags(prev).get('a','href'))-Counter(tags.get('a','href'))),'link lost')
    check(not (Counter(Tags(prev).get('img','src'))-Counter(tags.get('img','src')+tags.get('img','data-src'))),'image lost')
    blocks = re.findall(r'<script\b[^>]*>.*?</script>',prev,re.S|re.I)
    check(len(blocks)>=3 and all(block in body for block in blocks),'catalog scripts differ')
    return canonical(URL, body)

def inspect(body,prev):
    n=protected(body,prev)
    check(Tags(body).get('div','id').count(MARK)==1,'missing or duplicated block')
    for _, slug, label in TARGETS:
        check(Tags(body).get('a','href').count(SITE+'/'+slug+'/')==1 and label+'特集' in body, 'incorrect link')
    return n

class NoRedirect(request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):
        raise Check("redirect refused")

def fetch(route, content=None):
    headers = {'User-Agent':'SanrioEditorialPublisher/1.0'}
    if route.startswith(ROUTE) or route==CAPS:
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
        if not route.startswith(ROUTE) and route!=CAPS:
            check('noindex' not in r.headers.get('x-robots-tag','').lower(), 'public robots header')
        return r.read().decode()

def current():
    p = json.loads(fetch(ROUTE+'?context=edit&_fields=id,slug,status,link,modified_gmt,content,title,featured_media'))
    check((p['id'],p['slug'],p['status'],p['link'])==(804,'goods','publish',URL),'unexpected page')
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
    check(json.loads(fetch(CAPS))['capabilities'].get('unfiltered_html') is True,'HTML preservation not assured')
    for pid,slug,label in TARGETS:
        url=SITE+'/'+slug+'/'
        html=fetch(url)
        canonical(url,html)
        check('page-id-'+str(pid) in html and label in html and '写真から探す' in html,'target changed')
    print('Confirmed 3 photo guides with expected titles, IDs, HTTP 200 and self-canonical URLs.',flush=True)
    page=fetch(URL)
    protected(page,origin)
    check(MARK not in page and all('/'+slug+'/' not in page for _,slug,_ in TARGETS),'duplicate live links')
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
            probe=fetch(URL+'?verify_cataloglinks='+str(int(time.time())))
            inspect(probe,prev)
            for wait in [4,10,20]:
                time.sleep(wait)
                bare=fetch(URL)
                if MARK in bare: break
            if MARK not in bare:
                print('WP verified; public bare URL is stale. Verify cache separately.',flush=True)
                return
        n=inspect(bare,prev)
        print('Published directory 804 verified: three guide links added; scripts, images and prior links intact. Self canonical count:',n,flush=True)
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
