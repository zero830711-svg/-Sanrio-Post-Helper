"""One controlled, reversible WordPress internal-link intervention.
Sources were observed in verified Dec24-30 Googlebot logs. Targets had zero
observed requests, were manually matched, and were absent even in source
public HTML. Controls are never written. No raw logs in this repository.
"""
import base64,datetime as dt,hashlib,html,json,os,re,runpy,subprocess,sys,time
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
from urllib import request
from urllib.parse import urlsplit,urljoin
from zoneinfo import ZoneInfo
SITE='https://sanrio-fan.site'
MARK='sf-crawl-link-pilot-20261231'
# source ID, exact slug, preflight modified GMT, target tuples: kind, ID, slug, label
SOURCES=[
 (8943,'hatakeyama-sanrio-corduroy-bags','2026-12-03T23:08:55',[
  ('pages',1829,'sanrio-nui-bags','ぬい活バッグ・ポーチを写真で探す特集')]),
 (9361,'marushin-sanrio-icing-cookie-towel-handkerchief','2026-12-26T07:04:27',[
  ('pages',1830,'sanrio-towels','サンリオのタオル・ハンカチを写真で探す特集')]),
 (9280,'sugarbunnies-mini-sticker-book-keychain','2026-12-25T21:44:58',[
  ('pages',1831,'sanrio-stationery','サンリオの文具・シールを写真で探す特集'),
  ('posts',9027,'ts-factory-sanrio-acrylic-mini-mirror-keychain','サンリオのアクリルミニミラーキーホルダー全10種')]),
 (9089,'sun-art-usahana-die-cut-mug-san5084','2026-12-16T01:31:32',[
  ('posts',9129,'dolly-mix-petit-usahana-marshmallow-nyanko','どーりーみっくすぷちのウサハナ＆ふわふわにゃんこ')]),
 (9405,'sf-daily-product-18c997d2be9a1542a8f7','2026-12-27T22:26:44',[
  ('posts',8903,'gourmandise-cinnamoroll-25th-goods','グルマンディーズのシナモロール25周年グッズ11商品')]),
 (9287,'cardcaptor-sakura-my-sweet-piano-bag-charm','2026-12-25T21:45:00',[
  ('posts',9060,'shobido-mymelody-lady-red','マイメロディ レディレッドのチャーム・ポーチ4商品')]),
]
CONTROLS=[('pages',7847,'sanrio-gacha-not-found-guide'),('posts',7634,'sanrio-gacha-character-lineup-guide-b04'),('posts',9077,'nakajima-dolly-mix-white-macaron-prince'),('posts',8931,'bandai-oshaberi-pochacco'),('posts',8918,'gourmandise-charmmy-kitty-my-sweet-piano-smartphone-goods'),('posts',8997,'sanrio-smaroid-ng-box'),('posts',9008,'sanrio-dream-tales-ts-factory')]
PARA={
 8943:['バッグやポーチを写真で見比べたいときは、{0}も参考にしてください。'],
 9361:['柄や使い道に合わせて選びたい方は、{0}も参考にしてください。'],
 9280:['ほかのシールや文具も見たい方は、{0}をどうぞ。','バッグに付けられる小物が好きな方は、{1}もチェックできます。'],
 9089:['ウサハナのマグ以外のグッズも探している方は、{0}も参考にしてください。'],
 9405:['シナモロール25周年のほかのスマホ・デスク周りのグッズは、{0}にまとめています。'],
 9287:['マイスウィートピアノのチャームと合わせてバッグ周りの小物を探す方は、{0}も参考にしてください。'],
}
PROTECTED=('id','slug','status','link','featured_media','title','excerpt','date_gmt','author','categories','tags','template','comment_status','ping_status','format','sticky')
class Check(Exception):pass
def need(v,msg):
 if not v:raise Check(msg)
def sha(s):return hashlib.sha256(s.encode()).hexdigest()
def page_url(slug):return SITE+'/'+slug+'/'
def path(u):
 x=urlsplit(urljoin(SITE+'/',u));return x.path if x.hostname=='sanrio-fan.site' else None
class Tags(HTMLParser):
 def __init__(self,s):super().__init__();self.hrefs=[];self.images=[];self.scripts=[];self.canonical=[];self.meta={};self.title=[];self.in_title=False;self.feed(s);self.close()
 def handle_starttag(self,t,attrs):
  a=dict(attrs)
  if t=='a' and a.get('href'):self.hrefs.append(a['href'])
  if t=='img' and a.get('src'):self.images.append(a['src'])
  if t=='script' and a.get('src'):self.scripts.append(a['src'])
  if t=='link' and 'canonical' in (a.get('rel') or '').split():self.canonical.append(a.get('href'))
  if t=='meta' and (a.get('name') or '').lower() in ('description','robots','googlebot','bingbot'):
   self.meta.setdefault(a['name'].lower(),[]).append(a.get('content',''))
  if t=='title':self.in_title=True
 def handle_endtag(self,t):
  if t=='title':self.in_title=False
 def handle_data(self,s):
  if self.in_title:self.title.append(s)
 def has(self,u):return path(u) in {path(x) for x in self.hrefs}
 def seo(self):return {'canonical':self.canonical,'meta':self.meta,'title':self.title}
class NoRedirect(request.HTTPRedirectHandler):
 def redirect_request(self,*args,**kwargs):raise Check('unexpected redirect')
def fetch(url,data=None,auth=False):
 h={'User-Agent':'SanrioEditorialAudit/1.0','Cache-Control':'no-cache'}
 if auth:
  need(url.startswith(SITE+'/wp-json/wp/v2/'),'auth scope')
  h['Authorization']='Basic '+base64.b64encode((os.environ['SANRIO_WP_USER']+':'+os.environ['SANRIO_WP_APP_PASSWORD']).encode()).decode()
 if data is not None:
  need(auth,'write auth required');h['Content-Type']='application/json';data=json.dumps(data,ensure_ascii=False).encode()
 with request.build_opener(NoRedirect()).open(request.Request(url,data=data,headers=h),timeout=40) as r:
  need(r.status==200,'HTTP status');return r.read().decode('utf8'),r.headers

def wp(kind,pid,raw=None):
 need(kind in ('posts','pages') and isinstance(pid,int),'wp route')
 route=SITE+f'/wp-json/wp/v2/{kind}/{pid}?context=edit'
 return json.loads(fetch(route,{'content':raw} if raw is not None else None,True)[0])
def identity(obj,pid,slug):need(obj['id']==pid and obj['slug']==slug and obj['status']=='publish' and obj['link']==page_url(slug),'unexpected post identity')
def guard(a,b):need(all(a.get(k)==b.get(k) for k in PROTECTED),'protected article fields changed')
def live(url):
 source,h=fetch(url);tags=Tags(source);canonical=url.split('?',1)[0]
 need(tags.canonical and set(tags.canonical)=={canonical},'canonical verification')
 need(not any('noindex' in s.lower() for k in ('robots','googlebot','bingbot') for s in tags.meta.get(k,[])) and 'noindex' not in h.get('X-Robots-Tag','').lower(),'noindex found')
 return tags

def append_block(raw,pid,targets):
 hrefs=[page_url(x[2]) for x in targets];labels=[x[3] for x in targets]
 need(MARK not in raw and not any(Tags(raw).has(u) for u in hrefs),'already linked')
 anchors=[f'<a href="{html.escape(u,quote=True)}">{html.escape(label)}</a>' for u,label in zip(hrefs,labels)]
 blocks=[]
 for text in PARA[pid]:
  p='<p>'+text.format(*anchors)+'</p>'
  blocks.append('<!-- wp:paragraph -->\n'+p+'\n<!-- /wp:paragraph -->' if '<!-- wp:' in raw else p)
 suffix='\n\n<!-- '+MARK+' -->\n'+'\n\n'.join(blocks)+'\n<!-- /'+MARK+' -->'
 updated=raw+suffix;need(updated[:-len(suffix)]==raw,'nonreversible append')
 need(Counter(Tags(updated).hrefs)==Counter(Tags(raw).hrefs)+Counter(hrefs),'unexpected link manipulation')
 need(Tags(updated).images==Tags(raw).images and Tags(updated).scripts==Tags(raw).scripts,'protected media/script')
 return updated

def prepare(root):
 need(str(dt.datetime.now(ZoneInfo('Asia/Tokyo')).date())=='2026-12-31','execution date guard')
 targetids=set();sourceids={x[0] for x in SOURCES};controlids={x[1] for x in CONTROLS};need(not sourceids&controlids,'control overlap')
 for sid,slug,stamp,targets in SOURCES:
  for kind,tid,tslug,label in targets:
   need(tid not in targetids and tid not in sourceids and tid not in controlids,'target overlap');targetids.add(tid)
 caps=json.loads(fetch(SITE+'/wp-json/wp/v2/users/me?context=edit&_fields=capabilities',auth=True)[0]);need(caps['capabilities'].get('unfiltered_html') is True,'HTML preservation not assured')
 entries=[];controls=[]
 for kind,pid,slug in CONTROLS:
  o=wp(kind,pid);identity(o,pid,slug);live(o['link']);controls.append(dict(kind=kind,id=pid,slug=slug,rawsha=sha(o['content']['raw']),modified=o['modified_gmt']))
 for sid,slug,stamp,targets in SOURCES:
  o=wp('posts',sid);identity(o,sid,slug);need(o['modified_gmt']==stamp,'concurrent edit since public review')
  pub=live(o['link']);raw=o['content']['raw'];hrefs=[]
  for kind,tid,tslug,label in targets:
   t=wp(kind,tid);identity(t,tid,tslug);live(t['link']);need(not pub.has(t['link']),'target already exposed in source');hrefs.append(t['link'])
  intended=append_block(raw,sid,targets)
  # Protect article links/images visible both in REST-rendered body and public HTML; dynamic sidebar links can legitimately change.
  rendered=Tags(o['content']['rendered'])
  entries.append(dict(id=sid,slug=slug,original=o,intended=intended,seo=pub.seo(),public_hrefs=list((Counter(pub.hrefs)&Counter(rendered.hrefs)).elements()),public_images=list((Counter(pub.images)&Counter(rendered.images)).elements()),hrefs=hrefs))
 tx=dict(entries=entries,controls=controls,created=dt.datetime.now(dt.timezone.utc).isoformat());p=root/'crawl-links-tx.json';p.write_text(json.dumps(tx,ensure_ascii=False),encoding='utf8');p.chmod(0o600)
 cert=root/'crawl-backup-cert.pem';cert.write_text(runpy.run_path('scripts/seo-geo-links-804.py')['CERT']);backup=root/'crawl-links-backup.cms';subprocess.run(['openssl','cms','-encrypt','-aes256','-binary','-outform','DER','-in',str(p),'-out',str(backup),str(cert)],check=True)
 need(backup.stat().st_size>p.stat().st_size,'encrypted restore point not created');print('Preflight verified',len(entries),'sources',len(targetids),'targets',len(controls),'untouched controls; encrypted restore point',flush=True)

def apply(root):
 need(str(dt.datetime.now(ZoneInfo('Asia/Tokyo')).date())=='2026-12-31','execution date guard')
 p=root/'crawl-links-tx.json';need((root/'crawl-links-backup.cms').is_file(),'backup absent');tx=json.loads(p.read_text());done=[]
 try:
  # Revalidate all original source bytes before any write.
  for e in tx['entries']:
   fresh=wp('posts',e['id']);guard(fresh,e['original']);need(fresh['modified_gmt']==e['original']['modified_gmt'] and fresh['content']['raw']==e['original']['content']['raw'],'source changed before apply')
  for e in tx['entries']:
   original=e['original'];fresh=wp('posts',e['id']);guard(fresh,original);need(fresh['modified_gmt']==original['modified_gmt'] and fresh['content']['raw']==original['content']['raw'],'concurrent source edit')
   # Track intent before write, since timeout may occur after WordPress persisted it.
   done.append(e);saved=wp('posts',e['id'],e['intended']);e['saved']=saved;guard(saved,original);need(saved['content']['raw']==e['intended'],'REST raw mismatch')
   reread=wp('posts',e['id']);guard(reread,original);need(reread['content']['raw']==e['intended'],'readback mismatch')
   rendered=Tags(reread['content']['rendered']);before_rendered=Tags(original['content']['rendered'])
   need(all(rendered.has(u) for u in e['hrefs']),'rendered links missing')
   need(not(Counter(before_rendered.hrefs)-Counter(rendered.hrefs)) and not(Counter(before_rendered.images)-Counter(rendered.images)),'existing article links or images lost')
   print('REST verified',e['id'],len(e['hrefs']),'links',flush=True)
  pending=[]
  for e in tx['entries']:
   original=e['original'];url=original['link'];pub=live(url)
   if not all(pub.has(u) for u in e['hrefs']):
    probe=live(url+'?crawl-link-verify=20261231');need(all(probe.has(u) for u in e['hrefs']),'live source links missing');pub=probe
    for seconds in (3,7,15):
     time.sleep(seconds);bare=live(url)
     if all(bare.has(u) for u in e['hrefs']):pub=bare;break
    else:pending.append(e['id'])
   need(pub.seo()==e['seo'],'public SEO changed');need(not(Counter(e['public_hrefs'])-Counter(pub.hrefs)),'public links lost');need(not(Counter(e['public_images'])-Counter(pub.images)),'public images lost')
   print('Public verified',e['id'],'cache pending' if e['id'] in pending else 'bare canonical',flush=True)
  for c in tx['controls']:
   x=wp(c['kind'],c['id']);need(sha(x['content']['raw'])==c['rawsha'] and x['modified_gmt']==c['modified'],'control unexpectedly modified')
  print('Experiment links',sum(len(e['hrefs']) for e in done),'sources',len(done),'controls unchanged',len(tx['controls']),'bare cache pending',len(pending),flush=True)
 except Exception:
  for e in reversed(done):
   try:
    cur=wp('posts',e['id']);guard(cur,e['original']);rawcur=cur['content']['raw'];raworig=e['original']['content']['raw']
    if rawcur==raworig:continue
    saved=e.get('saved');safe=rawcur==e['intended'] or (saved is not None and rawcur==saved['content']['raw'] and cur['modified_gmt']==saved['modified_gmt'])
    if safe:
     restored=wp('posts',e['id'],raworig);guard(restored,e['original']);need(restored['content']['raw']==raworig,'rollback mismatch');print('Restored',e['id'],flush=True)
    else:print('Manual conflict review',e['id'],flush=True)
   except Exception:print('Rollback requires review',e['id'],flush=True)
  raise
 finally:
  # Do not retain raw REST content in workflow artifacts; only encrypted restore point.
  if p.exists():p.unlink()

if __name__=='__main__':
 try:
  mode=sys.argv[1];root=Path(os.environ['RUNNER_TEMP']);(prepare if mode=='prepare' else apply if mode=='apply' else lambda _:need(False,'mode'))(root)
 except Exception as exc:print('Stopped:',type(exc).__name__,str(exc) if isinstance(exc,Check) else getattr(exc,'code',''),flush=True);sys.exit(1)
