import re, json, os, time, base64, urllib.request as u, subprocess, sys
from pathlib import Path
site='https://sanrio-fan.site'
url=site+'/character-cinnamoroll/'
api=site+'/wp-json/wp/v2/pages/796'
class Stop(u.HTTPRedirectHandler):
 def redirect_request(self,*a): return None
def get(edit=False,body=None):
 h={'User-Agent':'SanrioCatalogCheck/1.0'}
 if edit:
  h['Authorization']='Basic '+base64.b64encode((os.environ['WP_USER']+':'+os.environ['WP_PASS']).encode()).decode()
  h['Content-Type']='application/json'
 req=u.Request(api+('?context=edit' if body is None else '') if edit else url,headers=h,data=json.dumps({'content':body}).encode() if body is not None else None)
 with u.build_opener(Stop).open(req,timeout=45) as f:
  if not edit:return f.read().decode()
  p=json.load(f)
  assert p['id']==796 and p['link']==url and p['status']=='publish'
  return p['content']['raw']
card=re.compile(r'<article class="sf-rakuten-product-card".*?</article>',re.S)
def facts(s):
 return [re.findall(r'(?:href|src|data-[\w-]+|id|rel|alt)="[^"]*"',x) for x in card.findall(s)]
def compact(s):
 assert 'sf796-css' not in s
 styles={}
 def change(m):
  def attr(a):
   v=a[1]
   if not re.fullmatch(r'[- a-zA-Z0-9:;#.,()%]+',v) or 'url(' in v:return a[0]
   return 'data-sf796="'+str(styles.setdefault(v,len(styles)))+'"'
  return re.sub(r' style="([^"]+)"',lambda a:' '+attr(a).lstrip(),m[0])
 new=card.sub(change,s)
 assert 1<=len(styles)<100 and len(card.findall(new))==400
 css=''.join('.page-id-796 .sf-character-photo-grid [data-sf796="'+str(i)+'"]{'+v+'}' for v,i in styles.items())
 css+='@supports(content-visibility:auto){.page-id-796 .sf-rakuten-product-card{content-visibility:auto;contain-intrinsic-block-size:auto 285px}}'
 return new+'<style id="sf796-css">'+css+'</style>'
def public(s):
 assert len(card.findall(s))==400 and 'data-sf-catalog-category' in s
 return [re.findall(r'(?:href|data-code|data-category|data-image|id|rel)="[^"]*"',x) for x in card.findall(s)]
if sys.argv[1]=='test':
 s=Path(sys.argv[2]).read_text()
 n=compact(s)
 assert public(s)==public(n)
 print(len(s.encode()),len(n.encode()))
elif sys.argv[1]=='prepare':
 orig=get(True)
 new=compact(orig)
 assert public(orig)==public(new)
 before=get()
 public(before)
 subprocess.run(['openssl','enc','-aes-256-cbc','-salt','-pbkdf2','-iter','200000','-pass','env:WP_PASS','-out','ci.enc'],input=orig.encode(),check=True)
 Path('local-before').write_text(before)
 print('prepared',len(orig.encode()),len(new.encode()))
else:
 orig=subprocess.check_output(['openssl','enc','-d','-aes-256-cbc','-pbkdf2','-iter','200000','-pass','env:WP_PASS','-in','ci.enc']).decode()
 new=compact(orig)
 before=Path('local-before').read_text()
 assert get(True)==orig
 try:
  get(True,new)
  assert get(True)==new
  time.sleep(4)
  after=get()
  print('bytes',len(before.encode()),len(after.encode()),flush=True)
  assert public(before)==public(after)
  assert len(after.encode())<len(before.encode())*.85 and 'contain-intrinsic-block-size' in after
  assert re.findall('<link[^>]*rel="canonical"[^>]*>',after)==re.findall('<link[^>]*rel="canonical"[^>]*>',before)
  print('VERIFIED 400 cards, categories, IDs, retailer and detail links')
 except Exception:
  if get(True)==new:
   get(True,orig)
   assert get(True)==orig
   print('RESTORED')
  raise