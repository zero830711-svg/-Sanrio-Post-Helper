"""Deploy only the managed MU plugin; immutable backup; restore on failed origin checks."""
import base64, contextlib, ftplib, hashlib, io, json, os, re, ssl, subprocess, time, uuid
from html.parser import HTMLParser
from pathlib import Path
from urllib import request, parse

BASE='https://sanrio-fan.site/'
PILOT={7909:'sanrio-chimapote-plush-shop-3/',7907:'kurahashirei-sanrio-can-memo/',806:'articles/'}
RELEASE='pilot-04'
EXPECTED='e35889ef8aa345dae3d0391179327dc95ca045423a22724fc3263de227a876ce'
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
        assert auth or 'noindex' not in r.headers.get('X-Robots-Tag','').lower()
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
    assert set(h.can)=={BASE+p} and not any('noindex' in i for i in h.robots)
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
    for name in ['cocoon-dedup.php','indexnow.php']:
        src=Path(name).read_text()
        assert src.startswith('<?php\n')
        code+='\n'+src[6:]
    assert "const SFI_SEO_RELEASE = '"+RELEASE+"';" in code
    data=code.encode()
    subprocess.run(['php','-l'],input=data,check=True)
    return data
def current(ftp):
    return read(ftp,TARGET) if TARGET in ftp.nlst() else None
def run():
    data=compose()
    print('deployment digest',digest(data),flush=True)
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
            print('Active release',RELEASE,{k:v for k,v in state.items() if type(v) in [int,bool]},flush=True)
            for i,p in PILOT.items():
                h=check(p,before[i])
                check(p,before[i])
                print('Origin',i,'canonicals',len(h.can),'descriptions',list(map(len,h.desc)),
                      'images',len(h.media),'affiliate',len(h.links),flush=True)
                assert len(h.can)==len(h.desc)==1 and 80<=len(h.desc[0])<=120 and h.desc[0] in before[i].desc
            if False and state['targeted_cache']:
                assert api('pilot-purge','POST')['requested']==list(PILOT)
                print('Targeted purge requested',list(PILOT),flush=True)
                time.sleep(3)
            for i,p in PILOT.items():
                h=check(p,before[i],bare=True)
                print('Public',i,'canonicals',len(h.can),'description lengths',list(map(len,h.desc)),flush=True)
                assert len(h.can)==len(h.desc)==1 and 80<=len(h.desc[0])<=120
        except BaseException:
            # Never overwrite an unrelated concurrent deployment.
            with contextlib.closing(connect()) as restore:
                if current(restore)==data:
                    if old is None:restore.rename(TARGET,'sfi-seo-versions/'+uuid.uuid4().hex+'.php')
                    else: put(restore,TARGET,old)
                    assert current(restore)==old
                    print('Restored and verified',digest(old))
            raise
    # The single pilot request is independent from the HTML deployment. No retries.
    assert state['seo_enabled'] and state['seo_auto'] and state['seo_valid_key']
    assert not state['official_auto'] and not state.get('retry_queue')
    result=api('index-pilot','POST')
    outcome=result.get('state','')
    print('IndexNow 7909',outcome if re.fullmatch('[a-z_]{1,40}',outcome) else '?',int(result.get('http',0)),flush=True)
    assert result['state']=='accepted' and result['http'] in [200,202]
if __name__=='__main__':run()
