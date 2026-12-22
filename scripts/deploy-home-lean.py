import ftplib,ssl,os,io,urllib.parse,urllib.request as u,time,re,subprocess,base64,gzip,json,sys
from pathlib import Path
from html import unescape
site='https://sanrio-fan.site'
name='sf-home-lean.php'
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



from html.parser import HTMLParser
drop={'swv-js','contact-form-7-js','contact-form-7-js-before','contact-form-7-js-translations','googlesitekit-events-provider-contact-form-7-js','comment-reply-js','eio-lazy-load-js','eio-lazy-load-js-before'}
class Tags(HTMLParser):
 def __init__(self,s):
  super().__init__();self.tags={};self.feed(s)
 def handle_starttag(self,t,a):self.tags.setdefault(t,[]).append(dict(a))
def normalized_imgs(s):
 s=re.sub(r'(<img\b[^>]*>)\s*<noscript>\s*(<img\b[^>]*>)\s*</noscript>',r'\2',s,flags=re.I)
 all=Tags(s).tags.get('img',[])
 for a in all:
  a.pop('data-eio',None)
  a.pop('data-skip-lazy',None)
  a.pop('decoding',None)
  if '/cocoon-master/screenshot.jpg' in a.get('src',''):a.pop('loading',None)
 return all
def verify(s,before,browser=False):
 a=Tags(before).tags;b=Tags(s).tags
 for t in ['a','form','button','input','article','h1','h2','h3']:
  assert a.get(t,[])==b.get(t,[]),('markup',t)
 assert normalized_imgs(s)==normalized_imgs(before),('images',len(normalized_imgs(s)),len(normalized_imgs(before)))
 assert canonical(s)==canonical(before)
 expected=[x for x in a['script'] if x.get('id') not in drop and x.get('type')!='speculationrules']
 assert expected==b['script'],('scripts',len(expected),len(b['script']))
 assert all('data-src' not in x and not x.get('src','').startswith('data:image/') for x in b['img'])
 assert linkid in s and asseturl in s
 assert 'id="sf-shopping-tools"' in s and 'data-home-next' in s
 assert len(s.encode())<len(before.encode())*.65
 if browser:
  Path('/tmp/sfhomecheck').write_text(s);Path('/tmp/sfhomebefore').write_text(before)
  subprocess.run(['node','scripts/check-home-lean.cjs'],check=True,timeout=120)
 print('verified home',len(before.encode()),len(s.encode()),len(a['img']),len(b['img']),sum('src' in x for x in a['script']),sum('src' in x for x in b['script']),len(b['a']),len(re.findall(r'class="sf-live-card"',s)),flush=True)
def preview():
 s=read(site+'/')
 Path('/tmp/sfhome-baseline').write_text(s)
 css=read(asseturl);assert sha(css)==h
 mock=Path('/tmp/sfhome-wp-content/uploads/sf-catalog-assets');mock.mkdir(parents=True,exist_ok=True);(mock/asset).write_text(css)
 assets={}
 for t,urlkey in [('script','src'),('link','href')]:
  for a in Tags(s).tags[t]:
   url=a.get(urlkey,'')
   if t=='link' and a.get('rel')!='stylesheet':continue
   if url.startswith(site+'/') and url not in assets:
    body=read(url);path='/tmp/sfhome-resource-'+str(len(assets));Path(path).write_text(body);assets[url]=[path,'application/javascript' if t=='script' else 'text/css']
    print('asset',a.get('id'),len(body.encode()),flush=True)
 assets[asseturl]=[str(mock/asset),'text/css']
 Path('/tmp/sfhome-assets.json').write_text(json.dumps(assets))
 # WordPress core hook disables the speculation script before output buffering.
 Path('/tmp/sfhomeinput').write_text(re.sub(r'<script type="speculationrules">.*?</script>','',s,flags=re.S))
 php="""define('ABSPATH',1);define('WP_CONTENT_DIR','/tmp/sfhome-wp-content');function is_admin(){return false;}function is_feed(){return false;}function is_preview(){return false;}function is_front_page(){return true;}function is_page($n){return $n===805;}function add_filter($a,$b,$c){if($b(['mode'=>'prefetch'])!==null)throw new Exception('speculation');}function add_action($a,$b,$c){$b();}function esc_url($x){return $x;}function content_url($x){return 'https://sanrio-fan.site/wp-content'.$x;}require 'scripts/sf-home-lean.php';echo file_get_contents('/tmp/sfhomeinput');"""
 out=subprocess.check_output(['php','-r',php]).decode()
 verify(out,s,True)
purge_name='sf-home-cache-maintenance.php'
purge_code="<?php\ndefined('ABSPATH') || exit;\nadd_action('rest_api_init',static function(){\n register_rest_route('sf-maint/v1','/home-cache',[\n  'methods'=>'POST','permission_callback'=>static function(){return current_user_can('edit_post',805);},\n  'callback'=>static function(){\n   if(!has_action('litespeed_purge_url'))return new WP_Error('no_cache_hook','Cache API unavailable',['status'=>503]);\n   do_action('litespeed_purge_url',home_url('/'));return ['purged'=>805];\n  }\n ]);\n});\n"
def deploy():
 ep=urllib.parse.urlsplit(os.environ['HOST'] if '://' in os.environ['HOST'] else 'ftp://'+os.environ['HOST'])
 with ftplib.FTP_TLS(context=ssl.create_default_context(),timeout=60) as ftp:
  ftp.connect(ep.hostname,ep.port or 21);ftp.login(os.environ['USER_FTP'],os.environ['PASS_FTP']);ftp.prot_p()
  ftp.cwd('sanrio-fan')
  def fetch(n):
   b=io.BytesIO();ftp.retrbinary('RETR '+n,b.write);return b.getvalue()
  assert 'wp-config.php' in ftp.nlst() and fetch('robots.txt').decode()==read(site+'/robots.txt')
  ftp.cwd('wp-content/mu-plugins')
  assert 'sf-catalog-js-lean.php' in ftp.nlst() and name not in ftp.nlst() and purge_name not in ftp.nlst()
  data=Path('scripts/'+name).read_bytes()
  def upload(n,data):
   tmp=n+'.'+os.environ['GITHUB_RUN_ID']+'.tmp'
   ftp.storbinary('STOR '+tmp,io.BytesIO(data));assert fetch(tmp)==data
   ftp.rename(tmp,n)
  def purge():
   upload(purge_name,purge_code.encode())
   try:
    p=json.loads(read(site+'/wp-json/sf-maint/v1/home-cache',True,''))
    assert p['purged']==805
    print('Purged homepage only',flush=True)
   finally:
    if fetch(purge_name)==purge_code.encode():ftp.delete(purge_name)
  upload(name,data)
  try:
   before=Path('/tmp/sfhome-baseline').read_text()
   verify(read(site+'/?sf_home_check='+os.environ['GITHUB_RUN_ID']),before,True)
   purge()
   verify(read(site+'/'),before,True)
   with u.urlopen(site+'/',timeout=60) as f:
    print('cache',f.headers.get('x-litespeed-cache'),flush=True)
   print('HOME LIVE VERIFIED',flush=True)
  except Exception:
   if fetch(name)==data:ftp.delete(name);print('removed home filter',flush=True)
   purge()
   raise
if sys.argv[1]=='preview':preview()
else:deploy()
