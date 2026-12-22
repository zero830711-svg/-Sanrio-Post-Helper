import ftplib,ssl,os,io,urllib.parse,urllib.request as u,time,re,subprocess,base64,gzip,json,sys
from pathlib import Path
from html import unescape
site='https://sanrio-fan.site'
name='sf-product-lean.php'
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

import xml.etree.ElementTree as ET
def discover():
 ns={'s':'http://www.sitemaps.org/schemas/sitemap/0.9'}
 idx=ET.fromstring(read(site+'/sitemaps.xml'))
 maps=[v.text for v in idx.findall('s:sitemap/s:loc',ns) if re.fullmatch(re.escape(site)+r'/page-sitemap[0-9]+\.xml',v.text or '')]
 assert maps
 urls=[]
 for m in maps:
  a=ET.fromstring(read(m))
  urls.extend(v.text for v in a.findall('s:url/s:loc',ns) if re.fullmatch(re.escape(site)+r'/product-[a-f0-9]{16}/',v.text or ''))
 urls=list(dict.fromkeys(urls))
 assert 500<=len(urls)<=1500,len(urls)
 return urls
def detail_text(s):
 m=re.search(r'<section class="sf-detail">.*?<!-- sf-bilingual-ja-pair-link:end -->',s,re.S)
 if not m:m=re.search(r'<section class="sf-detail">.*?</section>',s,re.S)
 assert m
 x=re.sub(r'<img\b[^>]*>\s*<noscript>\s*<img\b[^>]*>\s*</noscript>|<img\b[^>]*>','',m[0],flags=re.I)
 return re.sub(r'\s+',' ',x).strip()
def schema(s):
 return [json.loads(x) for x in re.findall(r'<script type="application/ld\+json">([\s\S]*?)</script>',s)]
def verify(s,before,url,browser=False):
 a=Tags(before).tags;b=Tags(s).tags
 for t in ['a','form','button','input','article','h1','h2','h3','table','th','td','meta']:
  assert a.get(t,[])==b.get(t,[]),('markup',t,url)
 assert normalized_imgs(s)==normalized_imgs(before),('images',url)
 assert canonical(s)==canonical(before) and schema(s)==schema(before) and detail_text(s)==detail_text(before),(url,'SEO or detail')
 assert [x for x in a['link'] if x.get('rel')=='alternate']==[x for x in b['link'] if x.get('rel')=='alternate']
 expected=[x for x in a['script'] if x.get('id') not in drop and x.get('type')!='speculationrules']
 assert expected==b['script'],('scripts',url)
 assert all('data-src' not in x and not x.get('src','').startswith('data:image/') for x in b['img'])
 assert linkid in s and asseturl in s
 assert 'id="sf-shopping-tools"' in s
 assert len(s.encode())<len(before.encode())*.55,(url,'size')
 if browser:
  Path('/tmp/sfproductcheck').write_text(s);Path('/tmp/sfproductbefore').write_text(before)
  subprocess.run(['node','scripts/check-product-lean.cjs',url],check=True,timeout=100)
 print('verified product',url,len(before.encode()),len(s.encode()),len(a['img']),len(b['img']),sum('src' in x for x in a['script']),sum('src' in x for x in b['script']),len(b['a']),flush=True)
def key(url):return url.split('/')[-2]
def sample(url):return Path('/tmp/sfproduct-'+key(url))
def get_before(url):
 s=read(url)
 assert '<section class="sf-detail">' in s and 'sf-detail-gallery' in s and 'sf-detail-buy' in s
 sample(url).write_text(s)
 print('baseline',url,len(s.encode()),flush=True)
def preview():
 urls=discover()
 Path('/tmp/sfproduct-urls.json').write_text(json.dumps(urls))
 print('DISCOVERED',len(urls),'Japanese root product detail pages',flush=True)
 samples=[urls[round(i*(len(urls)-1)/15)] for i in range(16)]
 Path('/tmp/sfproduct-samples.json').write_text(json.dumps(samples))
 with concurrent.futures.ThreadPoolExecutor(max_workers=2) as ex:list(ex.map(get_before,samples))
 css=read(asseturl);assert sha(css)==h
 mock=Path('/tmp/sfproduct-wp-content/uploads/sf-catalog-assets');mock.mkdir(parents=True,exist_ok=True);(mock/asset).write_text(css)
 assets={}
 for url in samples:
  s=sample(url).read_text()
  for t,urlkey in [('script','src'),('link','href')]:
   for a in Tags(s).tags[t]:
    u0=a.get(urlkey,'')
    if t=='link' and a.get('rel')!='stylesheet':continue
    if u0.startswith(site+'/') and u0 not in assets:
     body=read(u0);path='/tmp/sfproduct-resource-'+str(len(assets));Path(path).write_text(body);assets[u0]=[path,'application/javascript' if t=='script' else 'text/css']
 assets[asseturl]=[str(mock/asset),'text/css']
 Path('/tmp/sfproduct-assets.json').write_text(json.dumps(assets))
 for i,url in enumerate(samples):
  s=sample(url).read_text()
  Path('/tmp/sfproductinput').write_text(re.sub(r'<script type="speculationrules">.*?</script>','',s,flags=re.S))
  php="""define('ABSPATH',1);define('WP_CONTENT_DIR','/tmp/sfproduct-wp-content');class WP_Post{public $post_status='publish';public $post_name;}function get_queried_object(){$p=new WP_Post();$p->post_name=getenv('TEST_SLUG');return $p;}function get_permalink($p){return home_url('/'.$p->post_name.'/');}function home_url($x){return 'https://sanrio-fan.site'.$x;}function is_admin(){return false;}function is_feed(){return false;}function is_preview(){return false;}function is_page(){return true;}function add_filter($a,$b,$c){if($b(['mode'=>'prefetch'])!==null)throw new Exception('speculation');}function add_action($a,$b,$c){$b();}function esc_url($x){return $x;}function content_url($x){return 'https://sanrio-fan.site/wp-content'.$x;}require 'scripts/sf-product-lean.php';echo file_get_contents('/tmp/sfproductinput');"""
  out=subprocess.check_output(['php','-r',php],env={**os.environ,'TEST_SLUG':key(url)}).decode()
  verify(out,s,url,i%5==0)
purge_name='sf-product-cache-maintenance.php'
purge_code="<?php\ndefined('ABSPATH') || exit;\nadd_action('rest_api_init',static function(){\n register_rest_route('sf-maint/v1','/product-cache',[\n 'methods'=>'POST','permission_callback'=>static function(){return current_user_can('edit_pages');},\n 'callback'=>static function($req){\n  $items=$req->get_param('slugs');if(!is_array($items)||count($items)<1||count($items)>20||!has_action('litespeed_purge_url'))return new WP_Error('bad_batch','Invalid batch',['status'=>400]);\n  $urls=[];foreach($items as $slug){\n   if(!is_string($slug)||!preg_match('~^product-[a-f0-9]{16}$~D',$slug))return new WP_Error('bad_slug','Invalid slug',['status'=>400]);\n   $p=get_page_by_path($slug,OBJECT,'page');$url=home_url('/'.$slug.'/');\n   if(!$p||$p->post_status!=='publish'||get_permalink($p)!==$url||!current_user_can('edit_post',$p->ID))return new WP_Error('invalid_product','Product unavailable',['status'=>403]);\n   $urls[]=$url;\n  }\n  foreach($urls as $url)do_action('litespeed_purge_url',$url);\n  return ['purged'=>$items];\n }]);\n});\n"
def purge_request(slugs):
 auth=base64.b64encode((os.environ['WP_USER']+':'+os.environ['WP_PASS']).encode()).decode()
 req=u.Request(site+'/wp-json/sf-maint/v1/product-cache',headers={'Authorization':'Basic '+auth,'Content-Type':'application/json','User-Agent':'SanrioCatalogCheck/1.0'},data=json.dumps({'slugs':slugs}).encode())
 with u.build_opener(Stop).open(req,timeout=60) as f:
  assert f.status==200
  r=json.load(f)
  assert r['purged']==slugs,r
def deploy():
 urls=json.loads(Path('/tmp/sfproduct-urls.json').read_text())
 samples=json.loads(Path('/tmp/sfproduct-samples.json').read_text())
 ep=urllib.parse.urlsplit(os.environ['HOST'] if '://' in os.environ['HOST'] else 'ftp://'+os.environ['HOST'])
 with ftplib.FTP_TLS(context=ssl.create_default_context(),timeout=60) as ftp:
  ftp.connect(ep.hostname,ep.port or 21);ftp.login(os.environ['USER_FTP'],os.environ['PASS_FTP']);ftp.prot_p()
  ftp.cwd('sanrio-fan')
  def fetch(n):
   b=io.BytesIO();ftp.retrbinary('RETR '+n,b.write);return b.getvalue()
  assert 'wp-config.php' in ftp.nlst() and fetch('robots.txt').decode()==read(site+'/robots.txt')
  ftp.cwd('wp-content/mu-plugins')
  assert 'sf-home-lean.php' in ftp.nlst() and name not in ftp.nlst() and purge_name not in ftp.nlst()
  data=Path('scripts/'+name).read_bytes()
  def upload(n,data):
   tmp=n+'.'+os.environ['GITHUB_RUN_ID']+'.tmp'
   ftp.storbinary('STOR '+tmp,io.BytesIO(data));assert fetch(tmp)==data
   ftp.rename(tmp,n)
  upload(name,data)
  purged=[]
  try:
   for i,url in enumerate(samples):
    verify(read(url+'?sf_product_check='+os.environ['GITHUB_RUN_ID']),sample(url).read_text(),url,i%5==0)
    if i%5==0:ftp.voidcmd('NOOP')
   print('SAMPLED LIVE VERIFIED; purge target caches in small batches',flush=True)
   upload(purge_name,purge_code.encode())
   for i in range(0,len(urls),20):
    slugs=[key(x) for x in urls[i:i+20]]
    purge_request(slugs);purged+=slugs
    if i%100==0:ftp.voidcmd('NOOP')
    if len(purged)%100==0 or len(purged)==len(urls):print('purged',len(purged),flush=True)
    time.sleep(.25)
   for i,url in enumerate(samples):
    verify(read(url),sample(url).read_text(),url,i%5==0)
    if i%5==0:ftp.voidcmd('NOOP')
   print('PRODUCT LIVE VERIFIED',len(purged),len(samples),flush=True)
  except Exception:
   if fetch(name)==data:ftp.delete(name);print('removed product filter',flush=True)
   if purge_name in ftp.nlst() and purged:
    for i in range(0,len(purged),20):purge_request(purged[i:i+20])
   raise
  finally:
   if purge_name in ftp.nlst() and fetch(purge_name)==purge_code.encode():ftp.delete(purge_name)
if sys.argv[1]=='preview':preview()
else:deploy()
