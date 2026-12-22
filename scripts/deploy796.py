import ftplib,ssl,os,io,urllib.parse,urllib.request as u,time,re,subprocess,base64,gzip
from pathlib import Path
site='https://sanrio-fan.site/character-cinnamoroll/'
name='sf796-first-view.php'
def read(url):
 with u.urlopen(url,timeout=45) as f:
  assert f.url==url
  return f.read().decode()
def cards(s):return re.findall('<article class="sf-rakuten-product-card".*?</article>',s,re.S)
def facts(rows):return [re.findall(r'(?:href|id|data-code|data-category|src|alt|rel)="[^"]*"',x) for x in rows]
before=read(site)
assert len(cards(before))==400
Path('/tmp/lastid').write_text(re.search('id="(sf-product-[a-f0-9]+)"',cards(before)[-1])[1])
def test(s):
 assert len(cards(s))==30
 tail=gzip.decompress(base64.b64decode(re.search('id="sf796pack">([^<]+)',s)[1])).decode()
 assert facts(cards(s)+cards(tail))==facts(cards(before))
 assert set(re.findall('https://sanrio-fan.site/product-[a-f0-9]{16}/',before))<=set(re.findall('https://sanrio-fan.site/product-[a-f0-9]{16}/',s))
 assert len(s.encode())<1000000
 Path('/tmp/check796').write_text(s)
 subprocess.run(['node','scripts/check796.cjs'],check=True,timeout=45,env={k:os.environ[k] for k in ('PATH','NODE_PATH','HOME')})
 print('verified bytes',len(before.encode()),len(s.encode()),flush=True)
if os.environ.get('PREVIEW'):
 Path('/tmp/input796').write_text(before)
 test(subprocess.check_output(['php','-r',"""define('ABSPATH',1);function is_admin(){return false;}function is_page($n){return true;}function get_the_ID(){return 796;}function in_the_loop(){return true;}function is_main_query(){return true;}function is_feed(){return false;}function esc_html($x){return htmlspecialchars($x);}function wp_strip_all_tags($x){return strip_tags($x);}function esc_url($x){return $x;}function add_filter($k,$fn,$p){echo $fn(file_get_contents('/tmp/input796'));}require 'scripts/sf796-first-view.php';"""]).decode())
 raise SystemExit
host=os.environ['HOST']
ep=urllib.parse.urlsplit(host if '://' in host else 'ftp://'+host)
with ftplib.FTP_TLS(context=ssl.create_default_context(),timeout=45) as ftp:
 ftp.connect(ep.hostname,ep.port or 21);ftp.login(os.environ['USER_FTP'],os.environ['PASS_FTP']);ftp.prot_p()
 ftp.cwd('sanrio-fan')
 def fetch(n):
  b=io.BytesIO();ftp.retrbinary('RETR '+n,b.write);return b.getvalue()
 assert 'wp-config.php' in ftp.nlst() and fetch('robots.txt').decode()==read('https://sanrio-fan.site/robots.txt')
 ftp.cwd('wp-content')
 if 'mu-plugins' not in ftp.nlst():ftp.mkd('mu-plugins')
 ftp.cwd('mu-plugins')
 assert name not in ftp.nlst()
 data=Path('scripts/'+name).read_bytes()
 temp=name+'.'+os.environ['GITHUB_RUN_ID']+'.tmp'
 ftp.storbinary('STOR '+temp,io.BytesIO(data));assert fetch(temp)==data
 ftp.rename(temp,name)
 try:
  test(read(site+'?sf_check=796'))
  assert len(cards(read(site+'?sf_all=1')))==400
  print('default bytes',len(read(site).encode()))
 except Exception:
  if fetch(name)==data:ftp.delete(name);print('removed new filter')
  raise