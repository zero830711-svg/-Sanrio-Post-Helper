import json,os,sys,runpy,ssl,ftplib,io,requests
from pathlib import Path
from urllib.parse import urlsplit,unquote
wp=runpy.run_path('scripts/publish-editorial-article.py')['WordPress']()
sm=runpy.run_path('scripts/publish-unified-sitemap.py')
pairs={330:359,7619:7103,7622:7130}
dates={330:'2026-10-25T20:51:02',359:'2026-11-07T00:41:35',7619:'2026-10-25T23:16:25',7103:'2026-11-07T01:14:23',7622:'2026-11-07T01:01:33',7130:'2026-10-27T13:43:57'}
extra={7103:'4回分の予算は2,000円です。同じ柄が重なることもあるので、全4種をそろえたい場合は通販のセット価格に送料を足した金額と比べてみてください。',7130:'対象年齢は15才以上です。6回分の予算は1,800円ですが、同じキャラクターが出ることもあります。全6種をそろえたい場合は、通販のセット価格と送料も確認しておきましょう。'}
def get(i):return wp.call(f'/wp/v2/posts/{i}?context=edit')
def update(i,**kw):return wp.call(f'/wp/v2/posts/{i}',data=kw)
path=Path('merge-before.json')
name='sanrio-reviewed-merges.php'
plugin=Path('scripts',name).read_text(encoding='utf-8-sig').encode()
if sys.argv[1]=='backup':
 posts={i:get(i) for i in dates}
 for i,p in posts.items():
  print(i,p['modified'],p['status'],flush=True)
  assert p['status']=='publish' and p['modified']==dates[i]
  assert unquote(urlsplit(p['link']).path).rstrip('/') in plugin.decode()
 path.write_text(json.dumps({i:{k:p[k] for k in ('id','link','status','modified','title','content','slug','date','tags','categories','featured_media','excerpt')} for i,p in posts.items()},ensure_ascii=False))
 sys.exit()
posts={int(i):p for i,p in json.loads(path.read_text()).items()}
def check():
 for i,j in pairs.items():
  r=requests.get(posts[i]['link'],allow_redirects=False,timeout=25)
  print(i,r.status_code,r.headers.get('Location'),flush=True)
  assert r.status_code==301 and r.headers['Location']==posts[j]['link']
  r=requests.get(posts[j]['link'],allow_redirects=False,timeout=25)
  assert r.status_code==200 and (j not in extra or extra[j] in r.content.decode())
host=os.environ['LOLIPOP_FTP_HOST']
with ftplib.FTP_TLS(timeout=60,context=ssl.create_default_context()) as f:
 f.connect(urlsplit(host if '://' in host else 'ftp://'+host).hostname)
 f.login(os.environ['LOLIPOP_FTP_USER'],os.environ['LOLIPOP_FTP_PASSWORD']);f.prot_p();f.cwd('sanrio-fan')
 assert 'wp-config.php' in f.nlst() and sm['read'](f,'ads.txt')==sm['fetch'](sm['BASE']+'ads.txt')
 f.cwd('wp-content')
 if 'mu-plugins' not in f.nlst():f.mkd('mu-plugins')
 f.cwd('mu-plugins')
 try: names=f.nlst()
 except ftplib.error_perm as e:
  if not str(e).startswith('550'):raise
  names=[]
 assert name not in names
 changed=[];installed=False
 try:
  for i in extra:
   p=get(i);s=p['content']['raw'];assert s==posts[i]['content']['raw'] and p['modified']==dates[i]
   pos=s.index('<h2>通販で商品情報を確認する</h2>')
   new=s[:pos]+'<p>'+extra[i]+'</p>\n'+s[pos:]
   update(i,content=new);changed.append(i)
   assert extra[i] in get(i)['content']['raw']
  sm['write'](f,name,plugin);installed=True
  check()
  for i in pairs:
   assert get(i)['modified']==dates[i]
   update(i,status='draft');changed.append(i)
   assert get(i)['status']=='draft'
  check()
 except Exception:
  if installed and sm['read'](f,name)==plugin:f.delete(name)
  for i in reversed(changed):
   update(i,**({'status':'publish'} if i in pairs else {'content':posts[i]['content']['raw']}))
  raise
print('MERGED')
