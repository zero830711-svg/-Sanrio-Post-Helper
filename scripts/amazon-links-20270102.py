"""Owner-approved Jan 2 repair: only three existing same-product Amazon search links."""
import datetime as dt, html, importlib.util, json, re, time, urllib.parse as P, urllib.request as U
from pathlib import Path
sp=importlib.util.spec_from_file_location('editorial',Path(__file__).with_name('publish-editorial-article.py'))
m=importlib.util.module_from_spec(sp);sp.loader.exec_module(m)
TAG='ononbrothers2-22'
# Exact JANs verified from manufacturer-operated pages:
# https://marushinbb.com/product.php?id=22652 (slippers)
# https://item.rakuten.co.jp/casmin/52196-6-aac45/ (chopsticks)
# https://store.shopping.yahoo.co.jp/skater-koshiki/711626.html (plate)
TARGETS={
9760:('sf-daily-product-b16c1951c211e1e3315e','marushin-onlineshop:10011602','https://item.rakuten.co.jp/marushin-onlineshop/mz3795010400/','4992272943054'),
9762:('sf-daily-product-3f982aee4174eb3de562','casmin:10052822','https://item.rakuten.co.jp/casmin/52196-6-aac45/','4973307521966'),
9764:('sf-daily-product-a7dfc591f09192f0f522','casmin:10118282','https://item.rakuten.co.jp/casmin/71162-6-m37b/','4973307711626')
}
ANCHOR=re.compile(r'<a\b[^>]*>[^<]*</a>')
def url_for(jan):
    assert re.fullmatch('[0-9]{13}',jan) and (sum(int(v)*(1 if i%2==0 else 3) for i,v in enumerate(jan[:12]))+int(jan[-1]))%10==0
    return 'https://www.amazon.co.jp/s?'+P.urlencode({'k':jan,'tag':TAG})
def markup(jan):
    return '<a class="sf-daily-buy sf-daily-amazon" href="'+html.escape(url_for(jan),quote=True)+'" rel="sponsored nofollow noopener" style="background:#ffb638;color:#202124!important;min-height:44px;display:flex;align-items:center;justify-content:center;text-align:center">Amazonで探す（販売状況は未確認）</a>'
def revised(raw,source,jan):
    button=markup(jan)
    if 'sf-daily-amazon' in raw:
        if raw.count(button)==2 and raw.count('sf-daily-amazon')==2:return raw
        raise RuntimeError('Unexpected existing Amazon links; refusing overwrite')
    n=0
    def add(match):
        nonlocal n
        a=match.group(0)
        if 'class="sf-daily-buy"' not in a:return a
        href=re.search(r'href="([^"]+)"',a)
        if not href:return a
        u=P.urlsplit(html.unescape(href[1]))
        if u.scheme!='https' or u.netloc!='hb.afl.rakuten.co.jp' or P.parse_qs(u.query).get('pc')!=[source]:return a
        n+=1
        return a+button
    out=ANCHOR.sub(add,raw)
    if n!=2 or out.replace(button,'')!=raw:raise RuntimeError('Unexpected article link layout; refusing edit')
    return out
def prepare(wp,pid,details):
    slug,code,source,jan=details
    path='/wp/v2/posts/'+str(pid)
    fields='?context=edit&_fields=id,slug,status,link,content,title,date,modified'
    before=wp.call(path+fields);raw=before['content']['raw']
    if before['id']!=pid or before['slug']!=slug or before['link']!='https://sanrio-fan.site/'+slug+'/' or before['status']!='publish' or before['date'][:10]!='2027-01-02' or 'source-code:'+code+' -->' not in raw or source not in html.unescape(raw) or '<!-- sf-daily-layout:v2 -->' not in raw:
        raise RuntimeError('Published post identity changed')
    return path,fields,before,revised(raw,source,jan)
def publish(wp,plan,jan):
    path,fields,before,after=plan
    if wp.call(path+fields)!=before:raise RuntimeError('Concurrent article edit; refusing overwrite')
    if before['content']['raw']!=after:wp.call(path,{'content':after})
    saved=wp.call(path+fields)
    assert saved['content']['raw']==after and saved['slug']==before['slug'] and saved['status']=='publish' and saved['title']==before['title']
    assert after.replace(markup(jan),'')==before['content']['raw'] or before['content']['raw']==after
    req=U.Request('https://sanrio-fan.site/wp-json'+path+'?_fields=id,slug,status,content,link&fresh='+str(int(time.time())),headers={'User-Agent':'SanrioEditorialPublisher/1.0'})
    with U.build_opener(m.NoRedirect()).open(req,timeout=40) as rsp:public=json.load(rsp)
    shown=html.unescape(public['content']['rendered'])
    assert public['link']==before['link'] and shown.count(url_for(jan))>=2
    print('VERIFIED POST',before['id'],'JAN search only; original title, photos, affiliate and source links preserved',flush=True)
def selftest():
    source=TARGETS[9764][2];jan=TARGETS[9764][3]
    url='https://hb.afl.rakuten.co.jp/hgc/example/?pc='+P.quote(source,safe='')
    a='<a class="sf-daily-buy" href="'+url+'" rel="sponsored nofollow noopener">楽天で商品を見る</a>'
    b='<a href="'+url+'" class="sf-daily-buy" rel="sponsored nofollow noopener">楽天で商品を見る</a>'
    other=a.replace(P.quote(source,safe=''),P.quote(source+'other/',safe=''))
    raw=a+b+other
    updated=revised(raw,source,jan)
    assert updated.count(markup(jan))==2 and updated.replace(markup(jan),'')==raw and revised(updated,source,jan)==updated
    try:revised(a+other,source,jan)
    except RuntimeError:pass
    else:raise AssertionError('single unexpected anchor accepted')
if __name__=='__main__':
    selftest()
    wp=m.WordPress()
    plans={pid:prepare(wp,pid,details) for pid,details in TARGETS.items()}
    for pid,plan in plans.items():publish(wp,plan,TARGETS[pid][3])
