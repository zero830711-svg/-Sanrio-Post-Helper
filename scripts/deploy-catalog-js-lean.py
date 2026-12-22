import ftplib,ssl,os,io,urllib.parse,urllib.request as u,time,re,subprocess,base64,gzip,json,sys
from pathlib import Path
from html import unescape
site='https://sanrio-fan.site'
name='sf-catalog-js-lean.php'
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
class Scripts(HTMLParser):
 def __init__(self,s):
  super().__init__();self.scripts=[];self.feed(s)
 def handle_starttag(self,t,a):
  if t=='script':self.scripts.append(dict(a))
drop={'swv-js','contact-form-7-js','contact-form-7-js-before','contact-form-7-js-translations','googlesitekit-events-provider-contact-form-7-js','comment-reply-js'}
def verify(s,before,slug,browser=False):
 assert len(cards(s))==30 and facts(unpack(s))==facts(unpack(before)),(slug,'product facts')
 assert canonical(s)==canonical(before),(slug,'canonical')
 assert set(re.findall(r'https://sanrio-fan.site/product-[a-f0-9]{16}/',before))<=set(re.findall(r'https://sanrio-fan.site/product-[a-f0-9]{16}/',s)),(slug,'links')
 assert linkid in s and 'type="speculationrules"' not in s
 assert 'function ensure(){' in s and 'let cards=Array.from' in s and 'job=null,seq=0' in s,(slug,'lazy decode')
 beforetags=Scripts(before).scripts;aftertags=Scripts(s).scripts
 expected=[a for a in beforetags if a.get('id') not in drop]
 # Every other script tag including both analytics and advertising remains.
 assert expected==aftertags,(slug,'script tag change')
 assert 'id="sf-shopping-tools"' in s
 if browser:
  Path('/tmp/sfcatalogcheck').write_text(s)
  Path('/tmp/sfcatalogbefore').write_text(before)
  subprocess.run(['node','scripts/check-catalog-js-lean.cjs',slug,str(len(unpack(s))),attrs(unpack(s)[-1].split('>',1)[0])['id']],check=True,timeout=100)
 print('verified',slug,len(unpack(s)),sum('src' in a for a in beforetags),sum('src' in a for a in aftertags),len(before.encode()),len(s.encode()),flush=True)
def get_before(t):
 pid,slug=t
 s=read(site+slug)
 assert len(cards(s))==30 and linkid in s
 # There must be no actual form or comment on targeted pages.
 markup=re.sub(r'<(script|style)\b[^>]*>.*?</\1>','',s,flags=re.S|re.I)
 assert not re.search(r'wpcf7|data-wpcf7|contact-form-7-form|comment-reply-link|comment-form|id=["\x27]respond["\x27]',markup,re.I),slug
 Path('/tmp/sflean-'+str(pid)).write_text(s)
 print('baseline',slug,len(s.encode()),flush=True)
def preview():
 with concurrent.futures.ThreadPoolExecutor(max_workers=2) as ex:list(ex.map(get_before,targets))
 css=read(asseturl);assert sha(css)==h
 Path('/tmp/sfphase2.css').write_text(css)
 assetmap={}
 for pid,slug in targets:
  s=Path('/tmp/sflean-'+str(pid)).read_text()
  for a in Scripts(s).scripts:
   url=a.get('src','')
   if url.startswith(site+'/') and url not in assetmap:
    body=read(url)
    path='/tmp/sflean-resource-'+str(len(assetmap))
    Path(path).write_text(body);assetmap[url]=path
    print('resource',a.get('id'),len(body.encode()),flush=True)
 Path('/tmp/sflean-assets.json').write_text(json.dumps(assetmap))
 # Apply the exact output buffer filter to the baseline before touching production.
 for pid,slug in targets:
  s=Path('/tmp/sflean-'+str(pid)).read_text()
  Path('/tmp/sfleaninput').write_text(s)
  php="""define('ABSPATH',1);function is_admin(){return false;}function is_feed(){return false;}function is_page($n){return in_array((int)getenv('TEST_PAGE'),$n);}function add_action($a,$b,$c){$b();}require 'scripts/sf-catalog-js-lean.php';echo file_get_contents('/tmp/sfleaninput');"""
  out=subprocess.check_output(['php','-r',php],env={**os.environ,'TEST_PAGE':str(pid)}).decode()
  verify(out,s,slug,pid in [801,797,798,796,1104,1112])
purge_name='sf-js-lean-cache-maintenance.php'
purge_code="<?php\ndefined('ABSPATH') || exit;\nadd_action('rest_api_init',static function(){\n $ids=[1104,1114,1110,1102,1098,1096,1090,1112,1106,1088,1084,1082,1080,801,797,798,799,800,802,803,1094,1108,1100,1092,1086,796];\n register_rest_route('sf-maint/v1','/catalog-js-lean-cache',[\n  'methods'=>'POST',\n  'permission_callback'=>static function()use($ids){foreach($ids as $id){if(!current_user_can('edit_post',$id))return false;}return true;},\n  'callback'=>static function()use($ids){\n   if(!has_action('litespeed_purge_url'))return new WP_Error('no_cache_hook','Cache API unavailable',['status'=>503]);\n   foreach($ids as $id){do_action('litespeed_purge_url',get_permalink($id));}\n   return ['purged'=>$ids];\n  }\n ]);\n});\n"
def deploy():
 ep=urllib.parse.urlsplit(os.environ['HOST'] if '://' in os.environ['HOST'] else 'ftp://'+os.environ['HOST'])
 with ftplib.FTP_TLS(context=ssl.create_default_context(),timeout=60) as ftp:
  ftp.connect(ep.hostname,ep.port or 21);ftp.login(os.environ['USER_FTP'],os.environ['PASS_FTP']);ftp.prot_p()
  ftp.cwd('sanrio-fan')
  def fetch(n):
   b=io.BytesIO();ftp.retrbinary('RETR '+n,b.write);return b.getvalue()
  assert 'wp-config.php' in ftp.nlst() and fetch('robots.txt').decode()==read(site+'/robots.txt')
  ftp.cwd('wp-content/mu-plugins')
  assert 'sf-catalog-native.php' in ftp.nlst() and name not in ftp.nlst() and purge_name not in ftp.nlst()
  data=Path('scripts/'+name).read_bytes()
  def upload(n,data):
   tmp=n+'.'+os.environ['GITHUB_RUN_ID']+'.tmp'
   ftp.storbinary('STOR '+tmp,io.BytesIO(data));assert fetch(tmp)==data
   ftp.rename(tmp,n)
  def purge():
   upload(purge_name,purge_code.encode())
   try:
    p=json.loads(read(site+'/wp-json/sf-maint/v1/catalog-js-lean-cache',True,''))
    assert p['purged']==[pid for pid,slug in targets]
    print('Purged 26 URLs',flush=True)
   finally:
    if fetch(purge_name)==purge_code.encode():ftp.delete(purge_name)
  upload(name,data)
  try:
   for pid,slug in targets:
    before=Path('/tmp/sflean-'+str(pid)).read_text()
    verify(read(site+slug+'?sf_js_lean_check='+os.environ['GITHUB_RUN_ID']),before,slug,pid in [801,797,798,796,1104,1112])
   purge()
   for pid,slug in targets:
    before=Path('/tmp/sflean-'+str(pid)).read_text()
    verify(read(site+slug),before,slug)
   print('ALL LIVE VERIFIED',flush=True)
  except Exception:
   if fetch(name)==data:ftp.delete(name);print('removed JS lean filter',flush=True)
   purge()
   raise
if sys.argv[1]=='preview':preview()
else:deploy()
