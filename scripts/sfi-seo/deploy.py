"""Deploy only the managed MU plugin; immutable backup; restore on failed origin checks."""
import base64, contextlib, ftplib, hashlib, io, json, os, re, ssl, subprocess, time, uuid
from html.parser import HTMLParser
from pathlib import Path
from urllib import request, parse

BASE='https://sanrio-fan.site/'
def encoded(s):
    return re.sub('%[0-9A-F]{2}',lambda m:m.group().lower(),parse.quote(s))
PILOT={'page-16':encoded('お問い合わせ/')}
PILOT.update({'tag-'+str(i):encoded('tag/'+n+'/') for i,n in [(16,'ハローキティ'),(17,'マイメロディ'),(37,'クロミ'),(67,'ポムポムプリン'),(70,'シナモロール')]})
EDITORIAL=set()
import xml.etree.ElementTree as ET

RELEASE='guard-06'
EXPECTED='c79aa562e8154d9a92fe39ad483c79236dedac1b05c4df5fe3a8292e43c56ad5'
TARGET='sfi-seo-loader.php'
class NoRedirect(request.HTTPRedirectHandler):
    def redirect_request(self,*args):return None
opener=request.build_opener(NoRedirect())
def fetch(path,method='GET',auth=False):
    headers={'User-Agent':'SiteOwner-SEO-Health/1.0'}
    if auth:
        assert path.startswith('wp-json/sfi-seo/v1/')
        auth=base64.b64encode((os.environ['SANRIO_WP_USER']+':'+os.environ['SANRIO_WP_APP_PASSWORD']).encode()).decode()
        headers['Authorization']='Basic '+auth
    req=request.Request(BASE+path,headers=headers,method=method)
    with opener.open(req,timeout=35) as r:
        assert r.status==200 and r.geturl()==BASE+path
        assert auth or path.startswith('sitemaps.xml') or 'noindex' not in r.headers.get('X-Robots-Tag','').lower()
        return r.read()
def api(route,method='GET'):
    return json.loads(fetch('wp-json/sfi-seo/v1/'+route,method,True))
def digest(data):
    return hashlib.sha256(data).hexdigest() if data is not None else 'absent'
class Head(HTMLParser):
    def __init__(self,raw):
        super().__init__()
        self.entry=False;self.can=[];self.desc=[];self.media=[];self.links=[];self.robots=[]
        self.feed(raw.decode('utf-8'))
    def handle_starttag(self,t,attrs):
        a=dict(attrs)
        if t=='link' and a.get('rel')=='canonical':self.can.append(a.get('href',''))
        if t=='meta' and a.get('name')=='description':self.desc.append(a.get('content','').strip())
        if t=='meta' and a.get('name') in {'robots','bingbot','googlebot'}:self.robots.append(a.get('content','').lower())
        if t=='article' and re.fullmatch(r'post-\d+',a.get('id','')):self.entry=True
        if t=='img' and self.entry:self.media.append(tuple(a.get(k) for k in ('src','data-src','srcset','data-srcset','alt')) )
        if t=='a' and re.search(r'amzn\.|rakuten\.|r10\.|amazon',a.get('href','') or ''): self.links.append(a['href'])
    def handle_endtag(self,t):
        if t=='article':self.entry=False
def check(p,old=None,bare=False):
    h=Head(fetch(p if bare else p+'?sfi_health='+uuid.uuid4().hex[:10]))
    assert {parse.unquote(v) for v in h.can}=={parse.unquote(BASE+p)} and not any('noindex' in i for i in h.robots)
    if old:
        assert h.media==old.media and len(h.media)>0,'article images changed'
        assert h.links==old.links,'affiliate links changed'
        assert h.robots==old.robots,'robots changed'
    return h
def read(ftp,name):
    b=io.BytesIO()
    ftp.retrbinary('RETR '+name,b.write)
    return b.getvalue()
def put(ftp,name,data):
    # Upload in a subdirectory where WP cannot auto-load a partial file.
    tmp='sfi-seo-versions/'+uuid.uuid4().hex+'.php'
    ftp.storbinary('STOR '+tmp,io.BytesIO(data))
    assert read(ftp,tmp)==data
    ftp.rename(tmp,name)
def connect():
    host=os.environ['LOLIPOP_FTP_HOST']
    ep=parse.urlsplit(host if '://' in host else 'ftp://'+host)
    ftp=ftplib.FTP_TLS(timeout=40,context=ssl.create_default_context())
    ftp.connect(ep.hostname,ep.port or 21)
    ftp.login(os.environ['LOLIPOP_FTP_USER'],os.environ['LOLIPOP_FTP_PASSWORD'])
    ftp.prot_p()
    ftp.cwd('sanrio-fan')
    assert 'wp-config.php' in ftp.nlst() and read(ftp,'ads.txt')==fetch('ads.txt')
    ftp.cwd('wp-content/mu-plugins')
    return ftp
def compose():
    code=Path('loader.php').read_text()
    for name in ['cocoon-dedup.php','indexnow.php','sitemap-clean.php','description.php']:
        src=Path(name).read_text()
        assert src.startswith('<?php\n')
        code+='\n'+src[6:]
    assert "const SFI_SEO_RELEASE = '"+RELEASE+"';" in code
    data=code.encode()
    subprocess.run(['php','-l'],input=data,check=True)
    return data
def current(ftp):
    return read(ftp,TARGET) if TARGET in ftp.nlst() else None
def map_urls():
    tree=ET.fromstring(fetch('sitemaps.xml?sfi_health='+uuid.uuid4().hex[:10]))
    return [x.text for x in tree.findall('{*}sitemap/{*}loc')]
def run():
    data=compose()
    print('deployment digest',digest(data),flush=True)
    maps=map_urls()
    assert len(maps)>2
    before={i:check(p) for i,p in PILOT.items()}
    for i,p in PILOT.items():
        check(p,before[i])
    with contextlib.closing(connect()) as ftp:
        old=current(ftp)
        if old==data: print('Identical, no changes');return
        assert digest(old)==EXPECTED
        if 'sfi-seo-versions' not in ftp.nlst():ftp.mkd('sfi-seo-versions')
        backup='sfi-seo-versions/'+RELEASE+'-before.php'
        snapshot=old if old is not None else b'<?php exit; // The previous loader did not exist.\n'
        if backup not in ftp.nlst('sfi-seo-versions'):
            put(ftp,backup,snapshot)
        assert read(ftp,backup)==snapshot
        print('Backup verified',digest(old),flush=True)
        assert current(ftp)==old
        try:
            put(ftp,TARGET,data)
            assert current(ftp)==data
            time.sleep(5)
            state=api('health')
            assert state['release']==RELEASE
            assert state['metadata_hook'] and state['indexnow_hook']
            print('Active release',RELEASE,{k:v for k,v in state.items() if type(v) in [int,bool]},flush=True)
            for i,p in PILOT.items():
                h=check(p,before[i])
                check(p,before[i])
                print('Origin',i,'canonicals',len(h.can),'descriptions',list(map(len,h.desc)),
                      'images',len(h.media),'affiliate',len(h.links),flush=True)
                assert len(h.can)==1 and h.desc and all(t in before[i].desc for t in h.desc)
                if i not in EDITORIAL:assert len(h.desc)==1 and 80<=len(h.desc[0])<=120
            revised=map_urls()
            assert [x for x in maps if x!=BASE+'attachment-sitemap1.xml']==revised or maps==revised
            print('Origin alternate XML',len(maps),len(revised),flush=True)
            if state['targeted_cache']:
                requested=api('pilot-purge','POST')['requested']
                assert set(requested)==set(PILOT)
                print('Targeted purge requested',requested,flush=True)
                time.sleep(3)
            for i,p in PILOT.items():
                h=check(p,before[i],bare=True)
                print('Public',i,'canonicals',len(h.can),'description lengths',list(map(len,h.desc)),flush=True)
            print('Public alternate XML attachment present:',(BASE+'attachment-sitemap1.xml') in fetch('sitemaps.xml').decode('utf-8'),flush=True)
        except BaseException:
            # Never overwrite an unrelated concurrent deployment.
            with contextlib.closing(connect()) as restore:
                if current(restore)==data:
                    if old is None:restore.rename(TARGET,'sfi-seo-versions/'+uuid.uuid4().hex+'.php')
                    else: put(restore,TARGET,old)
                    assert current(restore)==old
                    print('Restored and verified',digest(old))
            raise
if __name__=='__main__':run()
