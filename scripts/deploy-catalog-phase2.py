import ftplib,ssl,os,io,urllib.parse,urllib.request as u,time,re,subprocess,base64,gzip,json,sys
from pathlib import Path
from html import unescape
site='https://sanrio-fan.site'
name='sf-catalog-phase2.php'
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
def before_css(s):
 css=pat.search(s)[1];m=ana.search(css)
 assert m and sha(css[:m.start()])==prehash and sha(css[m.end():])==h
 assert not re.search(r'url\s*\(|@import',css[m.end():],re.I)
 return css[m.end():]
def css_check(s):
 css=pat.search(s)[1];m=ana.search(css)
 assert m and m.end()==len(css) and sha(css[:m.start()])==prehash
 assert linkid in s and asseturl in s
def verify(s,before,slug,browser=False,css=True):
 assert len(cards(s))==30,(slug,'initial',len(cards(s)))
 rows=unpack(s);original=unpack(before)
 assert facts(rows)==facts(original),(slug,'card difference')
 assert set(re.findall(r'https://sanrio-fan.site/product-[a-f0-9]{16}/',before))<=set(re.findall(r'https://sanrio-fan.site/product-[a-f0-9]{16}/',s)),(slug,'detail links')
 assert set(re.findall(r'https://sanrio-fan.site/product-[a-f0-9]{16}/',''.join(original)))<=set(re.findall(r'https://sanrio-fan.site/product-[a-f0-9]{16}/',s)),(slug,'card detail links')
 assert canonical(s)==canonical(before),(slug,'canonical')
 if css:css_check(s)
 assert len(s.encode())<len(before.encode()),(slug,'size')
 if browser:
  Path('/tmp/sfcatalogcheck').write_text(s)
  subprocess.run(['node','scripts/check-catalog-phase2.cjs',slug,str(len(rows)),attrs(rows[-1].split('>',1)[0])['id']],check=True,timeout=90)
 print(slug,len(rows),len(before.encode()),len(s.encode()),flush=True)
def get_before(t):
 pid,slug=t
 before=read(site+slug)
 assert len(unpack(before))>30
 before_css(before)
 Path('/tmp/sfphase2-'+str(pid)).write_text(before)
 print('baseline',slug,len(unpack(before)),len(before.encode()),flush=True)
def preview():
 with concurrent.futures.ThreadPoolExecutor(max_workers=2) as ex:list(ex.map(get_before,targets))
 src=Path('/tmp/sfphase2-801').read_text()
 Path('/tmp/sfphase2.css').write_text(before_css(src))
 for pid,slug in remaining:
  before=Path('/tmp/sfphase2-'+str(pid)).read_text()
  assert len(cards(before))>30 and len(cards(before))==len(unpack(before))
  Path('/tmp/sfcataloginput').write_text(before)
  php="""define('ABSPATH',1);function is_admin(){return false;}function is_page($n){return in_array(get_the_ID(),$n);}function get_the_ID(){return (int)getenv('TEST_PAGE');}function in_the_loop(){return true;}function is_main_query(){return true;}function is_feed(){return false;}function esc_html($x){return htmlspecialchars($x);}function wp_strip_all_tags($x){return strip_tags($x);}function esc_url($x){return $x;}function add_filter($k,$fn,$p){echo $fn(file_get_contents('/tmp/sfcataloginput'));}function add_action($a,$b,$c){}require 'scripts/sf-catalog-phase2.php';"""
  out=subprocess.check_output(['php','-r',php],env={**os.environ,'TEST_PAGE':str(pid)}).decode()
  verify(out,before,slug,True,False)
purge_name='sf-phase2-cache-maintenance.php'
purge_code="<?php\ndefined('ABSPATH') || exit;\nadd_action('rest_api_init',static function(){\n $ids=[1104,1114,1110,1102,1098,1096,1090,1112,1106,1088,1084,1082,1080,801,797,798,799,800,802,803,1094,1108,1100,1092,1086,796];\n register_rest_route('sf-maint/v1','/catalog-phase2-cache',[\n  'methods'=>'POST',\n  'permission_callback'=>static function()use($ids){foreach($ids as $id){if(!current_user_can('edit_post',$id))return false;}return true;},\n  'callback'=>static function()use($ids){\n   if(!has_action('litespeed_purge_url'))return new WP_Error('no_cache_hook','Cache API unavailable',['status'=>503]);\n   foreach($ids as $id){do_action('litespeed_purge_url',get_permalink($id));}\n   return ['purged'=>$ids];\n  }\n ]);\n});\n"
def deploy():
 ep=urllib.parse.urlsplit(os.environ['HOST'] if '://' in os.environ['HOST'] else 'ftp://'+os.environ['HOST'])
 with ftplib.FTP_TLS(context=ssl.create_default_context(),timeout=60) as ftp:
  ftp.connect(ep.hostname,ep.port or 21);ftp.login(os.environ['USER_FTP'],os.environ['PASS_FTP']);ftp.prot_p()
  ftp.cwd('sanrio-fan')
  def fetch(n):
   b=io.BytesIO();ftp.retrbinary('RETR '+n,b.write);return b.getvalue()
  assert 'wp-config.php' in ftp.nlst() and fetch('robots.txt').decode()==read(site+'/robots.txt')
  ftp.cwd('wp-content/uploads')
  if 'sf-catalog-assets' not in ftp.nlst():ftp.mkd('sf-catalog-assets')
  ftp.cwd('sf-catalog-assets')
  assetdata=Path('/tmp/sfphase2.css').read_bytes()
  def upload(n,data):
   tmp=n+'.'+os.environ['GITHUB_RUN_ID']+'.tmp'
   ftp.storbinary('STOR '+tmp,io.BytesIO(data));assert fetch(tmp)==data
   ftp.rename(tmp,n)
  if asset not in ftp.nlst():upload(asset,assetdata)
  assert fetch(asset)==assetdata and sha(read(asseturl))==h
  ftp.cwd('../../mu-plugins')
  assert 'sf-character-first-view.php' in ftp.nlst() and name not in ftp.nlst() and purge_name not in ftp.nlst()
  data=Path('scripts/'+name).read_bytes()
  upload(name,data)
  def purge():
   upload(purge_name,purge_code.encode())
   try:
    p=json.loads(read(site+'/wp-json/sf-maint/v1/catalog-phase2-cache',True,''))
    assert p['purged']==[pid for pid,slug in targets]
    print('Purged 26 URLs',flush=True)
   finally:
    if fetch(purge_name)==purge_code.encode():ftp.delete(purge_name)
  try:
   for pid,slug in targets:
    before=Path('/tmp/sfphase2-'+str(pid)).read_text()
    verify(read(site+slug+'?sf_check='+os.environ['GITHUB_RUN_ID']),before,slug,(pid in [x[0] for x in remaining]))
   purge()
   for pid,slug in targets:
    before=Path('/tmp/sfphase2-'+str(pid)).read_text()
    verify(read(site+slug),before,slug)
   print('ALL LIVE VERIFIED',flush=True)
  except Exception:
   if fetch(name)==data:ftp.delete(name);print('removed phase2 filter',flush=True)
   purge()
   raise
if sys.argv[1]=='preview':preview()
else:deploy()
