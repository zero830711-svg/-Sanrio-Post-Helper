import ftplib,ssl,os,io,urllib.parse,urllib.request as u,time,re,subprocess,base64,gzip,json,sys
from pathlib import Path
from html import unescape
site='https://sanrio-fan.site'
name='sf-character-first-view.php'
targets=[[801,"/character-hellokitty/"],[797,"/character-kuromi/"],[798,"/character-mymelody/"],[799,"/character-pompompurin/"],[800,"/character-pochacco/"],[802,"/character-hangyodon/"],[803,"/character-little-twin-stars/"],[1094,"/character-charmmy-kitty/"],[1108,"/character-marroncream/"],[1100,"/character-hanamaru-obake/"],[1092,"/character-sugar-bunnies/"],[1086,"/character-corocorokuririn/"]]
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
def verify(s,before,slug,browser=False):
 assert len(cards(s))==30, (slug,'initial',len(cards(s)))
 tail=gzip.decompress(base64.b64decode(re.search(r'id="sfcatalogpack">([^<]+)',s)[1])).decode()
 allrows=cards(s)+cards(tail)
 assert facts(allrows)==facts(cards(before)),(slug,'card difference')
 assert set(re.findall(r'https://sanrio-fan.site/product-[a-f0-9]{16}/',before))<=set(re.findall(r'https://sanrio-fan.site/product-[a-f0-9]{16}/',s)),(slug,'detail links')
 assert canonical(s)==canonical(before),(slug,'canonical')
 assert len(s.encode())<len(before.encode())*.9,(slug,'size')
 if browser:
  Path('/tmp/sfcatalogcheck').write_text(s)
  subprocess.run(['node','scripts/check-character-first-view.cjs',slug,str(len(allrows)),attrs(allrows[-1].split('>',1)[0])['id']],check=True,timeout=80)
 print(slug,len(allrows),len(before.encode()),len(s.encode()),flush=True)
def wp_raw(pid,slug,raw=None):
 p=json.loads(read(site+'/wp-json/wp/v2/pages/'+str(pid)+('?context=edit' if raw is None else ''),True,raw))
 assert p['id']==pid and p['link']==site+slug and p['status']=='publish'
 return p['content']['raw']
def preview():
 for pid,slug in targets:
  before=read(site+slug)
  assert len(cards(before))>=100 and 'id="sfcatalogpack"' not in before
  Path('/tmp/sfcataloginput').write_text(before)
  Path('/tmp/sfcatalog-'+str(pid)).write_text(before)
  php="""define('ABSPATH',1);function is_admin(){return false;}function is_page($n){return in_array(get_the_ID(),$n);}function get_the_ID(){return (int)getenv('TEST_PAGE');}function in_the_loop(){return true;}function is_main_query(){return true;}function is_feed(){return false;}function esc_html($x){return htmlspecialchars($x);}function wp_strip_all_tags($x){return strip_tags($x);}function esc_url($x){return $x;}function add_filter($k,$fn,$p){echo $fn(file_get_contents('/tmp/sfcataloginput'));}require 'scripts/sf-character-first-view.php';"""
  out=subprocess.check_output(['php','-r',php],env={**os.environ,'TEST_PAGE':str(pid)}).decode()
  verify(out,before,slug,True)
def deploy():
 ep=urllib.parse.urlsplit(os.environ['HOST'] if '://' in os.environ['HOST'] else 'ftp://'+os.environ['HOST'])
 with ftplib.FTP_TLS(context=ssl.create_default_context(),timeout=60) as ftp:
  ftp.connect(ep.hostname,ep.port or 21);ftp.login(os.environ['USER_FTP'],os.environ['PASS_FTP']);ftp.prot_p()
  ftp.cwd('sanrio-fan')
  def fetch(n):
   b=io.BytesIO();ftp.retrbinary('RETR '+n,b.write);return b.getvalue()
  assert 'wp-config.php' in ftp.nlst() and fetch('robots.txt').decode()==read(site+'/robots.txt')
  ftp.cwd('wp-content/mu-plugins')
  assert name not in ftp.nlst()
  data=Path('scripts/'+name).read_bytes()
  temp=name+'.'+os.environ['GITHUB_RUN_ID']+'.tmp'
  ftp.storbinary('STOR '+temp,io.BytesIO(data));assert fetch(temp)==data
  ftp.rename(temp,name)
  try:
   for pid,slug in targets:
    before=Path('/tmp/sfcatalog-'+str(pid)).read_text()
    verify(read(site+slug+'?sf_check='+os.environ['GITHUB_RUN_ID']),before,slug,True)
    assert facts(cards(read(site+slug+'?sf_all=1')))==facts(cards(before)),(slug,'full fallback')
    time.sleep(.5)
  except Exception:
   if fetch(name)==data:ftp.delete(name);print('removed new filter',flush=True)
   raise
 print('DEPLOY VERIFIED; refreshing cache',flush=True)
 for pid,slug in targets:
  before=Path('/tmp/sfcatalog-'+str(pid)).read_text()
  s=read(site+slug)
  if 'id="sfcatalogpack"' not in s:
   raw=wp_raw(pid,slug)
   assert len(cards(raw))==len(cards(before)),(slug,'raw count changed')
   assert wp_raw(pid,slug)==raw
   assert wp_raw(pid,slug,raw)==raw
   assert wp_raw(pid,slug)==raw
   time.sleep(2)
   s=read(site+slug)
  verify(s,before,slug)
 print('ALL LIVE VERIFIED',flush=True)

# A narrowly scoped, temporary authenticated cache purge endpoint.
purge_name='sf-catalog-cache-maintenance.php'
purge_code="<?php\ndefined('ABSPATH') || exit;\nadd_action('rest_api_init',static function(){\n $ids=[801,797,798,799,800,802,803,1094,1108,1100,1092,1086];\n register_rest_route('sf-maint/v1','/catalog-cache',[\n  'methods'=>'POST',\n  'permission_callback'=>static function()use($ids){foreach($ids as $id){if(!current_user_can('edit_post',$id))return false;}return true;},\n  'callback'=>static function()use($ids){\n   if(!has_action('litespeed_purge_url'))return new WP_Error('no_cache_hook','Cache API unavailable',['status'=>503]);\n   foreach($ids as $id){do_action('litespeed_purge_url',get_permalink($id));}\n   return ['purged'=>$ids];\n  }\n ]);\n});\n"
ep=urllib.parse.urlsplit(os.environ['HOST'] if '://' in os.environ['HOST'] else 'ftp://'+os.environ['HOST'])
with ftplib.FTP_TLS(context=ssl.create_default_context(),timeout=60) as ftp:
 ftp.connect(ep.hostname,ep.port or 21);ftp.login(os.environ['USER_FTP'],os.environ['PASS_FTP']);ftp.prot_p()
 ftp.cwd('sanrio-fan')
 def fetch(n):
  b=io.BytesIO();ftp.retrbinary('RETR '+n,b.write);return b.getvalue()
 assert 'wp-config.php' in ftp.nlst() and fetch('robots.txt').decode()==read(site+'/robots.txt')
 ftp.cwd('wp-content/mu-plugins')
 assert fetch(name)==Path('scripts/'+name).read_bytes()
 assert purge_name not in ftp.nlst()
 tmp=purge_name+'.'+os.environ['GITHUB_RUN_ID']+'.tmp'
 ftp.storbinary('STOR '+tmp,io.BytesIO(purge_code.encode()))
 assert fetch(tmp)==purge_code.encode()
 ftp.rename(tmp,purge_name)
 try:
  response=json.loads(read(site+'/wp-json/sf-maint/v1/catalog-cache',True,''))
  assert response['purged']==[pid for pid,slug in targets],response
  print('Purged targeted URLs',flush=True)
 finally:
  if fetch(purge_name)==purge_code.encode():ftp.delete(purge_name)
for pid,slug in targets:
 full=read(site+slug+'?sf_all=1')
 s=read(site+slug)
 if 'id="sfcatalogpack"' not in s:
  time.sleep(3);s=read(site+slug)
 verify(s,full,slug)
print('ALL LIVE VERIFIED',flush=True)
