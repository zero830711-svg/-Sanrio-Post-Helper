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
from html import unescape
def images(s):
 out=[]
 for x in card.findall(s):
  img=re.search('<img [^>]+>',x)[0]
  a=dict(re.findall(r'([\w-]+)="([^"]*)"',img))
  src=a.get('data-src',a['src'])
  assert src.startswith('https://') and a['loading']=='lazy'
  out.append((unescape(src),unescape(a['alt'])))
 return out
def compact(s):
 style='display:grid;place-items:center;aspect-ratio:1/1;padding:5px;background:#fff'
 assert 'sf796-native' not in s and 'sf796-css' in s
 def change(m):
  x=m[0]
  assert x.count('<img ')==1 and 'loading="lazy"' in x and 'style="'+style+'"' in x
  return x.replace('<img ','<img class="skip-lazy" data-skip-lazy="1" ').replace('<span style="'+style+'">','<span>')
 n=card.sub(change,s)
 assert images(n)==images(s)
 return n+'<style id="sf796-native">.page-id-796 .sf-character-photo-grid .sf-rakuten-product-card>span:first-child{'+style+'}</style>'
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
  assert public(before)==public(after) and images(before)==images(after)
  assert all(x.count('<img ')==1 for x in card.findall(after))
  print('verified 400 native images')
  assert len(after.encode())<len(before.encode())*.94 and 'contain-intrinsic-block-size' in after
  assert re.findall('<link[^>]*rel="canonical"[^>]*>',after)==re.findall('<link[^>]*rel="canonical"[^>]*>',before)
  print('VERIFIED 400 cards, categories, IDs, retailer and detail links')
 except Exception:
  if get(True)==new:
   get(True,orig)
   assert get(True)==orig
   print('RESTORED')
  raise