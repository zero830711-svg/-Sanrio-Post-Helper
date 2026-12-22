import ftplib,ssl,os,io,urllib.parse,urllib.request as u,time,re,subprocess,base64,gzip,json,sys
from pathlib import Path
from html import unescape
site='https://sanrio-fan.site'
name='sf-catalog-native.php'
targets=[[1104,"/character-marshmallow-fuwafuwa-nyanko/"],[1114,"/character-ruroromannic/"],[1110,"/character-minna-no-taabou/"],[1102,"/character-bonbonribbon/"],[1098,"/character-dear-daniel/"],[1096,"/character-chococat/"],[1090,"/character-jewelpet/"],[1112,"/character-little-forest-fellow/"],[1106,"/character-marumofubiyori/"],[1088,"/character-goropikadon/"],[1084,"/character-gaopoweru/"],[1082,"/character-osaru-no-monkichi/"],[1080,"/character-kirimi-chan/"],[801,"/character-hellokitty/"],[797,"/character-kuromi/"],[798,"/character-mymelody/"],[799,"/character-pompompurin/"],[800,"/character-pochacco/"],[802,"/character-hangyodon/"],[803,"/character-little-twin-stars/"],[1094,"/character-charmmy-kitty/"],[1108,"/character-marroncream/"],[1100,"/character-hanamaru-obake/"],[1092,"/character-sugar-bunnies/"],[1086,"/character-corocorokuririn/"],[796,"/character-cinnamoroll/"]]
class Stop(u.HTTPRedirectHandler):
 def redirect_request(self,*a):return None
def read(url,auth=False,raw=None):
 h={'User-Agent':'SanrioCatalogCheck/1.0'}
 if auth:
  h['Authorization']='Basic '+base64.b64encode((os.environ['WP_USER']+':'+os.environ['WP_PASS']).encode()).decode()
  h['Content-Type']='application/json'
 with u.build_opener(Stop).open(u.Request(url,headers=h,data=json.dumps({'content':raw}).encode() if raw is not None else None),timeout=60) as f:
  assert f.status==200 and f.url==url
  return f.read().decode()
card=re.compile(r'<article class="sf-rakuten-product-card".*?</article>',re.S)
def cards(s):return card.findall(s)
def attrs(s):return {k:unescape(v) for k,v in re.findall(r'([\w-]+)="([^"]*)"',s)}
def facts(rows):
 ret=[]
 for x in rows:
  a=attrs(x.split('>',1)[0]);img=attrs(re.search(r'<img [^>]+>',x)[0])
  links=[attrs(t) for t in re.findall(r'<a [^>]+>',x)]
  ret.append((a,[(v.get('href'),v.get('rel'),v.get('class')) for v in links],img.get('data-src',img.get('src')),img.get('alt')))
 return ret
def canonical(s):return re.findall(r'<link[^>]+rel="canonical"[^>]+>',s)

import hashlib, concurrent.futures
remaining=[[1104,"/character-marshmallow-fuwafuwa-nyanko/"],[1114,"/character-ruroromannic/"],[1110,"/character-minna-no-taabou/"],[1102,"/character-bonbonribbon/"],[1098,"/character-dear-daniel/"],[1096,"/character-chococat/"],[1090,"/character-jewelpet/"],[1112,"/character-little-forest-fellow/"],[1106,"/character-marumofubiyori/"],[1088,"/character-goropikadon/"],[1084,"/character-gaopoweru/"],[1082,"/character-osaru-no-monkichi/"],[1080,"/character-kirimi-chan/"]]
h='a784ba69778ee35b721c201a51479dbe7cf25dbce912120ad3da28dc630063e0'
prehash='b3c8b9f6cb8adf0219b1d4d2c79aac0e42274f258ea0412b337b6187906a29d3'
asset='cocoon-'+h+'.css'
asseturl=site+'/wp-content/uploads/sf-catalog-assets/'+asset
pat=re.compile(r'<style id="cocoon-style-inline-css">(.*?)</style>',re.S)
ana=re.compile(r'body::after\{content:url\(https://sanrio-fan\.site/wp-content/themes/cocoon-master/lib/analytics/access\.php\?post_id=[0-9]+&post_type=page&t=[0-9]+\)!important;visibility:hidden;position:absolute;bottom:0;right:0;width:1px;height:1px;overflow:hidden;display:inline!important\}')
linkid='id="sf-cocoon-cache-css"'
def sha(s):return hashlib.sha256(s.encode()).hexdigest()
def unpack(s):
 m=re.search(r'id="(?:sfcatalogpack|sf796pack)">([^<]+)',s)
 return cards(s)+(cards(gzip.decompress(base64.b64decode(m[1])).decode()) if m else [])

def pics(s):
 return [(attrs(re.search(r'<img [^>]+>',x)[0]),x.count('<img ')) for x in cards(s)]
def verify(s,before,slug,browser=False):
 assert len(cards(s))==30
 assert facts(unpack(s))==facts(unpack(before)),(slug,'product facts')
 assert canonical(s)==canonical(before),(slug,'canonical')
 assert set(re.findall(r'https://sanrio-fan.site/product-[a-f0-9]{16}/',before))<=set(re.findall(r'https://sanrio-fan.site/product-[a-f0-9]{16}/',s)),(slug,'links')
 assert linkid in s
 assert 'type="speculationrules"' not in s,(slug,'speculation')
 for a,n in pics(s):
  assert n==1 and a.get('src','').startswith('https://') and a.get('loading')=='lazy' and 'data-src' not in a,(slug,'native',n)
 assert len(s.encode())<=len(before.encode())+500,(slug,'size')
 if browser:
  Path('/tmp/sfcatalogcheck').write_text(s)
  subprocess.run(['node','scripts/check-catalog-native.cjs',slug,str(len(unpack(s))),attrs(unpack(s)[-1].split('>',1)[0])['id']],check=True,timeout=90)
 print('verified',slug,len(unpack(s)),sum(n for a,n in pics(before)),sum(n for a,n in pics(s)),len(before.encode()),len(s.encode()),flush=True)
def timed(url):
 req=u.Request(url,headers={'User-Agent':'SanrioCatalogCheck/1.0','Accept-Encoding':'gzip'})
 t=time.monotonic()
 with u.build_opener(Stop).open(req,timeout=60) as f:
  ttfb=time.monotonic()-t
  assert f.status==200 and f.url==url
  buf=f.read()
  headers=dict((k.lower(),v) for k,v in f.headers.items())
  if headers.get('content-encoding')=='gzip':out=gzip.decompress(buf).decode()
  else:
   assert not headers.get('content-encoding');out=buf.decode()
  return out,headers.get('x-litespeed-cache','none'),round(ttfb*1000),len(buf)
def get_before(t):
 pid,slug=t
 s,cache,ms,wire=timed(site+slug)
 assert len(cards(s))==30 and linkid in s
 Path('/tmp/sfnative-'+str(pid)).write_text(s)
 print('baseline',slug,cache,ms,wire,sum(n for a,n in pics(s)),flush=True)
def preview():
 with concurrent.futures.ThreadPoolExecutor(max_workers=2) as ex:list(ex.map(get_before,targets))
 # Use full fallback HTML only to confirm the unprocessed tail and image URL format.
 # The exact WP filter is verified on live uncached query URLs after installing.
 css=read(asseturl);assert sha(css)==h
 Path('/tmp/sfphase2.css').write_text(css)
purge_name='sf-native-cache-maintenance.php'
purge_code="<?php\ndefined('ABSPATH') || exit;\nadd_action('rest_api_init',static function(){\n $ids=[1104,1114,1110,1102,1098,1096,1090,1112,1106,1088,1084,1082,1080,801,797,798,799,800,802,803,1094,1108,1100,1092,1086,796];\n register_rest_route('sf-maint/v1','/catalog-native-cache',[\n  'methods'=>'POST',\n  'permission_callback'=>static function()use($ids){foreach($ids as $id){if(!current_user_can('edit_post',$id))return false;}return true;},\n  'callback'=>static function()use($ids){\n   if(!has_action('litespeed_purge_url'))return new WP_Error('no_cache_hook','Cache API unavailable',['status'=>503]);\n   foreach($ids as $id){do_action('litespeed_purge_url',get_permalink($id));}\n   return ['purged'=>$ids];\n  }\n ]);\n});\n"
def deploy():
 ep=urllib.parse.urlsplit(os.environ['HOST'] if '://' in os.environ['HOST'] else 'ftp://'+os.environ['HOST'])
 with ftplib.FTP_TLS(context=ssl.create_default_context(),timeout=60) as ftp:
  ftp.connect(ep.hostname,ep.port or 21);ftp.login(os.environ['USER_FTP'],os.environ['PASS_FTP']);ftp.prot_p()
  ftp.cwd('sanrio-fan')
  def fetch(n):
   b=io.BytesIO();ftp.retrbinary('RETR '+n,b.write);return b.getvalue()
  assert 'wp-config.php' in ftp.nlst() and fetch('robots.txt').decode()==read(site+'/robots.txt')
  ftp.cwd('wp-content/mu-plugins')
  assert 'sf-catalog-phase2.php' in ftp.nlst() and name not in ftp.nlst() and purge_name not in ftp.nlst()
  data=Path('scripts/'+name).read_bytes()
  def upload(n,data):
   tmp=n+'.'+os.environ['GITHUB_RUN_ID']+'.tmp'
   ftp.storbinary('STOR '+tmp,io.BytesIO(data));assert fetch(tmp)==data
   ftp.rename(tmp,n)
  def purge():
   upload(purge_name,purge_code.encode())
   try:
    p=json.loads(read(site+'/wp-json/sf-maint/v1/catalog-native-cache',True,''))
    assert p['purged']==[pid for pid,slug in targets]
    print('Purged 26 URLs',flush=True)
   finally:
    if fetch(purge_name)==purge_code.encode():ftp.delete(purge_name)
  upload(name,data)
  try:
   for pid,slug in targets:
    before=Path('/tmp/sfnative-'+str(pid)).read_text()
    verify(read(site+slug+'?sf_native_check='+os.environ['GITHUB_RUN_ID']),before,slug,pid in [801,797,798,796,1104,1112])
   purge()
   for pid,slug in targets:
    before=Path('/tmp/sfnative-'+str(pid)).read_text()
    verify(read(site+slug),before,slug)
   def warm(t):
    pid,slug=t
    s,cache,ms,wire=timed(site+slug)
    assert 'type="speculationrules"' not in s and len(cards(s))==30
    print('cache-check',slug,cache,ms,wire,flush=True)
   with concurrent.futures.ThreadPoolExecutor(max_workers=2) as ex:list(ex.map(warm,targets))
   print('ALL LIVE VERIFIED',flush=True)
  except Exception:
   if fetch(name)==data:ftp.delete(name);print('removed native filter',flush=True)
   purge()
   raise
if sys.argv[1]=='preview':preview()
else:deploy()
