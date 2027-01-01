"""One-off: add Amazon links to the two Jan 1 editorial articles; no other writes."""
import html, importlib.util, json, re, subprocess, sys, time, urllib.parse as P, urllib.request as U, urllib.error as E
from pathlib import Path
sp=importlib.util.spec_from_file_location('editorial',Path(__file__).with_name('publish-editorial-article.py'))
m=importlib.util.module_from_spec(sp);sp.loader.exec_module(m)
TAG='ononbrothers2-22'
EP='https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/amazon-creators.php?action=verified-character'
TARGETS={
9740:('sf-daily-product-51ef4e7ac4437c3537f2','gourmandise:10011934','https://item.rakuten.co.jp/gourmandise/santa-03/', [('4550213129839','SANTA-03A','おそら'),('4550213129846','SANTA-03B','フェイス')]),
9742:('sf-daily-product-0df9d4e6e159dbde057f','gourmandise:10013579','https://item.rakuten.co.jp/gourmandise/sang-754mp/', [('4550213153476','SANG-754MP','')])
}
# Exact verified manufacturer JANs from the two product descriptions:
# https://gourmandise.jp/view/item/000000009428
# https://gourmandise.jp/view/item/000000011090
def lookup(key,jan):
    req=U.Request(EP,data=json.dumps({'keywords':jan,'jans':[jan],'page':1}).encode(),headers={'Authorization':'Bearer '+key,'Origin':'https://zero830711-svg.github.io','Content-Type':'application/json'})
    try:
        with U.build_opener(m.NoRedirect()).open(req,timeout=70) as r:d=json.load(r)
        if not d.get('ok') or d.get('partnerTag')!=TAG:return [],'unavailable'
        return d.get('items',[]),'ok'
    except E.HTTPError as e:
        print('Amazon verification HTTP',e.code,flush=True)
        return [],'unavailable'
    except Exception:
        print('Amazon verification unavailable',flush=True)
        return [],'unavailable'
def exact(items,jan):
    valid=set()
    for x in items:
        if x.get('jan')!=jan or x.get('needsSellerReview') is not False or x.get('seller')!='Amazon.co.jp':continue
        url=x.get('url','');p=P.urlsplit(url);asin=x.get('asin','')
        if not re.fullmatch('[A-Z0-9]{10}',asin) or p.scheme!='https' or p.netloc!='www.amazon.co.jp' or p.username or p.password or P.parse_qs(p.query).get('tag')!=[TAG] or not re.search(r'/dp/'+asin+r'(?:/|$)',p.path):continue
        valid.add(url)
    return next(iter(valid)) if len(valid)==1 else None
def search(model):
    return 'https://www.amazon.co.jp/s?'+P.urlencode({'k':'グルマンディーズ '+model,'tag':TAG})
def render(rows):
    out=[]
    for url,label in rows:
        out.append('<a class="sf-daily-buy sf-daily-amazon" href="'+html.escape(url,quote=True)+'" rel="sponsored nofollow noopener" style="background:#ffb638;color:#202124;min-height:44px;display:flex;align-items:center;justify-content:center;text-align:center">'+html.escape(label)+'</a>')
    return ''.join(out)
ANCHOR=re.compile(r'<a class="sf-daily-buy" href="https://hb\.afl\.rakuten\.co\.jp/[^"]+" rel="sponsored nofollow noopener">楽天で商品を見る</a>')
def revised(raw,rows):
    if 'sf-daily-amazon' in raw:
        if raw.count(render(rows))==2:return raw
        raise RuntimeError('Existing Amazon buttons; do not overwrite.')
    out,n=ANCHOR.subn(lambda match:match.group(0)+render(rows),raw)
    if n!=2 or out.replace(render(rows),'')!=raw:raise RuntimeError('Unexpected article template; no edit')
    return out
def prepare(wp,postid,rows):
    slug,code,source,_=TARGETS[postid];path='/wp/v2/posts/'+str(postid)
    fields='?context=edit&_fields=id,slug,status,link,content,title,date,modified'
    before=wp.call(path+fields);raw=before['content']['raw']
    if before['id']!=postid or before['slug']!=slug or before['link']!='https://sanrio-fan.site/'+slug+'/' or before['status']!='publish' or before['date'][:10]!='2027-01-01' or 'source-code:'+code not in raw or source not in html.unescape(raw) or '<!-- sf-daily-layout:v2 -->' not in raw:
        raise RuntimeError('Published post identity check failed')
    return path,fields,before,revised(raw,rows)
def publish(wp,plan,rows):
    path,fields,before,after=plan
    if wp.call(path+fields)!=before:raise RuntimeError('Concurrent article edit; refusing overwrite')
    if before['content']['raw']!=after:wp.call(path,{'content':after})
    saved=wp.call(path+fields)
    assert saved['content']['raw']==after and saved['slug']==before['slug'] and saved['status']=='publish' and saved['title']==before['title']
    assert after.replace(render(rows),'')==before['content']['raw'] or before['content']['raw']==after
    req=U.Request('https://sanrio-fan.site/wp-json'+path+'?_fields=id,slug,status,content,link&fresh='+str(int(time.time())),headers={'User-Agent':'SanrioEditorialPublisher/1.0'})
    with U.build_opener(m.NoRedirect()).open(req,timeout=40) as rsp:public=json.load(rsp)
    shown=html.unescape(public['content']['rendered'])
    assert public['link']==before['link'] and all(shown.count(url)>=2 for url,_ in rows)
    print('VERIFIED POST',before['id'], 'links',len(rows),'original title/links/photos preserved',flush=True)
def main():
    key=''
    try:
        key=subprocess.check_output(['php','-r','$c=require $argv[1];echo (string)($c["sync_key"]??"");',sys.argv[1]],stderr=subprocess.DEVNULL,text=True).strip()
    except Exception:pass
    results={};can_query=bool(key)
    for postid,(_,_,_,products) in TARGETS.items():
        rows=[]
        for jan,model,variant in products:
            matches,status=lookup(key,jan) if can_query else ([], 'unavailable')
            url=exact(matches,jan)
            rows.append((url or search(model),'Amazonで'+(variant+'の' if variant else '')+('商品を見る' if url else '商品を探す')))
            print('AMAZON',postid,model,'exact' if url else 'search',status,flush=True)
            if status!='ok':can_query=False
            if can_query:time.sleep(6)
        results[postid]=rows
    wp=m.WordPress()
    plans={pid:prepare(wp,pid,rows) for pid,rows in results.items()}
    for pid,plan in plans.items():publish(wp,plan,results[pid])
if __name__=='__main__':main()
