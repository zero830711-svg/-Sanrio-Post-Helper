"""Daily, bounded editorial preparation from the owner's verified stock feeds.
No external SNS posting, no new public thin posts, no edits to existing editorial posts.
"""
import argparse, base64, datetime as dt, hashlib, html, importlib.util, json, re, subprocess, sys
from pathlib import Path
from urllib.parse import parse_qs, urlencode, urlsplit
from urllib.request import Request, urlopen
import time
from html.parser import HTMLParser
ROOT=Path(__file__).resolve().parent
def load(name,file):
    spec=importlib.util.spec_from_file_location(name,ROOT/file);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
c=load('daily_catalog','import-rakuten-character-catalog.py')
pub=load('daily_wp','publish-editorial-article.py')
blogmetrics=load('daily_blog_metrics','sanrio-blog-metrics.py')
MARK='<!-- sf-daily-sanrio-pipeline:v1 -->'
STATE_SLUG='sf-daily-sanrio-pipeline-state-v1'
CATALOG_LIMIT=12
DRAFT_LIMIT=3
JST=dt.timezone(dt.timedelta(hours=9))
def now():return dt.datetime.now(dt.timezone.utc)
def fresh(item, at):
    try:return dt.timedelta(0)<=at-dt.datetime.fromisoformat(item['checkedAt'])<=dt.timedelta(hours=4)
    except (TypeError,KeyError,ValueError):return False
def normalized(s):return c.canonical_text(c.identity_title(s))
def valid(raw,at,check_image):
    item=c.clean_candidate(raw)
    if not item or raw.get('available') is not True or not fresh(raw,at):return None
    if re.search(r'中古|リユース|開封済|非正規|非公式|模倣|互換|予約|取り寄せ|受注生産|完売|在庫切れ',item['title']):return None
    shop,sku=item['code'].split(':')
    # API itemCode and URL slug independently identify the same API record; the
    # seller's internal numeric ID is not necessarily the public URL segment.
    url=str(raw.get('url',''));parts=urlsplit(url)
    if shop not in {'sanrio','thank-you-mart','gourmandise'} or parts.scheme!='https' or parts.netloc!='item.rakuten.co.jp' or parts.query or parts.fragment or not re.fullmatch('/'+re.escape(shop)+r'/[a-zA-Z0-9_-]+/',parts.path):return None
    if not urlsplit(item['image']).path.startswith('/'+shop+'/'):return None
    target=parse_qs(urlsplit(item['affiliate']).query).get('pc',[])
    if target:
        if len(target)!=1:return None
        t=urlsplit(target[0])
        if t.scheme!='https' or t.netloc!='item.rakuten.co.jp' or t.path.rstrip('/')!=parts.path.rstrip('/'):return None
    if not target and raw.get('affiliateConfirmed') is not True:return None
    characters=[key for key in c.CHARACTERS if c.matches_character(item['title'],key)]
    if not characters or not check_image(item['image']):return None
    price=raw.get('price')
    if type(price)!=int or not 0<price<100000:price=None
    photos=[item['image']]
    for v in raw.get('photoCandidates',[])[:3]:
        v=c.safe_image_url(v)
        if v and urlsplit(v).path.startswith('/'+shop+'/') and v not in photos:photos.append(v)
    release=''
    match=re.search(r'(20\d{2})年(\d{1,2})月(\d{1,2})日\s*発売(?!予定|延期)',item['title'])
    if match:
        try:
            date=dt.date(*map(int,match.groups()))
            if 0<=(at.astimezone(JST).date()-date).days<=7:release=match.group(0)
        except ValueError:pass
    return {**item,'releaseInfo':release,'rating':raw.get('rating'),'topic':raw.get('topic',''),'archivePriority':raw.get('archivePriority',0),'url':url,'characters':characters,'checkedAt':raw['checkedAt'],'price':price,'specs':specs(str(raw.get('caption',''))),'shopLabel':str(raw.get('shopLabel',''))[:100],'photoCandidates':photos[:3]}
def specs(caption):
    # Extract short factual specification values only, not merchant's marketing prose.
    out={}
    caption=html.unescape(caption)
    for line in re.split(r'[\n\r■●◆]+',caption):
        for label,pat in [('サイズ',r'(?:本体サイズ|商品サイズ|サイズ)\s*[:：]?\s*([約0-9０-９WＷHＨDＤ幅高さ奥行縦横厚.．×xｘX＊*㎝ｍｃｍmMcCｃｈHＨ\s~〜～-]{2,60})'),('素材',r'(?:主な素材|材質|素材)\s*[:：]\s*([A-Za-zァ-ヶー一-龠・%、,0-9０-９\s]{2,40})')]:
            hit=re.search(pat,line)
            if hit:
                value=hit[1].strip()
                if label=='サイズ' and not (re.search(r'[0-9０-９]',value) and re.search(r'cm|mm|㎝|ｃｍ|ｍｍ',value,re.I)):continue
                if label=='素材' and not re.search(r'綿|ポリエステル|アクリル|樹脂|ナイロン|PVC|ABS|シリコーン|シリコン|合成皮革|ステンレス|紙',value,re.I):continue
                if label=='素材' and re.search(r'予約|発売|限定|商品|注意|在庫|説明',value):continue
                out.setdefault(label,value)
    return out
def slug(item):return 'sf-daily-product-'+hashlib.sha256(item['code'].encode()).hexdigest()[:20]
def draft_score(item):
    return min(8,max(0,int(item.get('archivePriority',0))))+4*len(item['specs'])+(3 if re.search(r'ぬいぐるみ|マスコット|キーホルダー|シール|チャーム|フィギュア',item['title']) else 0)+(1 if item['price'] else 0)
def choose(candidates,existing,limit=CATALOG_LIMIT):
    seen=set().union(*(c.identity_keys(x) for x in existing)) if existing else set()
    chosen=[]
    for x in sorted(candidates,key=draft_score,reverse=True):
        keys=c.identity_keys(x)
        if seen&keys:continue
        seen.update(keys);chosen.append(x)
        if len(chosen)>=limit:break
    return chosen
def query(wp,path,params):return wp.call('/wp/v2/'+path+'?'+urlencode(params))
def related(item):return c.SITE+'/'+c.CHARACTERS[item['characters'][0]][1]+'/'
def title(item):return c.display_title(item['title'])
PHOTO_START='<!-- sf-daily-product-photos:start -->'
PHOTO_END='<!-- sf-daily-product-photos:end -->'
def photo_urls(item):
    return item.get('images') or [item['image']]
def legacy_photo_block(item):
    e=html.escape;n=e(title(item));link=e(item['affiliate'],quote=True)
    figures=[]
    for i,url in enumerate(photo_urls(item)):
        pic=e(url,quote=True)
        figures.append(f'<!-- wp:image {{"linkDestination":"custom"}} --><figure class="wp-block-image sf-daily-product-photo"><a href="{link}" rel="sponsored nofollow noopener"><img class="sf-daily-remote-photo" src="{pic}" alt="{n} 商品写真{i+1}" loading="eager" decoding="async" data-skip-lazy="1" style="width:100%;max-width:520px;height:auto;object-fit:contain"></a><figcaption>画像：{e(item["shopLabel"])}（<a href="https://webservice.rakuten.co.jp/">楽天ウェブサービス</a>）</figcaption></figure><!-- /wp:image -->')
    return PHOTO_START+''.join(figures)+PHOTO_END
def legacy_draft_payload(item):
    e=html.escape;n=e(title(item));src=e(item['url'],quote=True);link=e(item['affiliate'],quote=True);pic=e(item['image'],quote=True)
    day=dt.datetime.fromisoformat(item['checkedAt']).astimezone(JST).strftime('%Y/%m/%d %H:%M')
    fact=''.join(f'<li>{e(k)}：{e(v)}</li>' for k,v in item['specs'].items())
    if item['price']:fact+=f'<li>販売ページ掲載価格：{item["price"]:,}円（{day}確認）</li>'
    who='・'.join(c.CHARACTERS[key][2] for key in item['characters'])
    kind=item['category']
    use={'ぬいぐるみ':'飾る場所や持ち歩き用のサイズを確認して選ぶと便利です。','キーホルダー':'手持ちのバッグやポーチに付ける場合は、サイズと取り付け部を購入前に確認しましょう。','バッグ・ポーチ':'収納したい物の大きさと商品寸法を比べて選びましょう。','文具・シール':'使用したい手帳やノートのサイズと照らし合わせるのがおすすめです。'}.get(kind,'用途に合うサイズ・素材か確かめてから選ぶのがおすすめです。')
    body=f'<!-- {MARK[5:-4]} --><p>※このページにはアフィリエイトリンクが含まれます。</p><p>{n}について、楽天の販売情報から確認できる商品仕様と購入先をまとめます。</p>{legacy_photo_block(item)}<h2>商品情報</h2><ul><li>キャラクター：{e(who)}</li><li>商品ジャンル：{e(kind)}</li>{fact}<li>掲載店：{e(item["shopLabel"])}</li></ul><p>発売日は確認できていません。掲載価格・購入条件は取得時点の情報であり、最新の情報は販売ページでご確認ください。</p><h2>選ぶときのポイント</h2><p>{e(use)} 柄・セット内容と送料は購入ページで確認してください。</p><h2>購入先</h2><p><a href="{link}" rel="sponsored nofollow noopener">楽天で商品を見る</a> ｜ <a href="{src}">販売元の商品情報</a></p><h2>関連グッズ</h2><p><a href="{e(related(item))}">{e(who)}のグッズ一覧</a> ／ <a href="https://sanrio-fan.site/goods/">商品カタログ</a></p><!-- source-code:{item["code"]} -->'
    return {'title':title(item)+'｜商品情報・購入先','slug':slug(item),'status':'draft','categories':[188],'content':body,'excerpt':title(item)+'の確認できた商品仕様、購入前のポイント、楽天の販売情報をまとめました。'}
LAYOUT='<!-- sf-daily-layout:v2 -->'
PILOT_SLUGS={'sf-daily-product-0bdb0ed643b3435532c5','sf-daily-product-f056fe85aabb2f30dfb0','sf-daily-product-2217ae288b8c985ca7b3'}
def short_title(item):
    t=title(item)
    return re.sub(r'\s+(?:サンキューマート公式|サンリオ公式|グルマンディーズ)(?:\s+楽天市場店)?$', '',t).strip() or t
def readable_specs(item):
    return {k:re.sub(r'備考.*$', '',v).strip().lstrip('.') if k=='素材' else v.strip().lstrip('.') for k,v in item['specs'].items()}
def hero_shop(item):
    e=html.escape
    day=dt.datetime.fromisoformat(item['checkedAt']).astimezone(JST).strftime('%Y/%m/%d %H:%M')
    price=f'{item["price"]:,}円' if item['price'] else '販売ページで確認'
    return f'<div class="sf-daily-shop"><strong class="sf-daily-price">{e(price)}</strong><span>{e(item["shopLabel"])}</span><small>{day}確認・価格や在庫は変動します</small><a class="sf-daily-buy" href="{e(item["affiliate"],quote=True)}" rel="sponsored nofollow noopener">楽天で商品を見る</a></div>'
def photo_block(item):
    e=html.escape;n=e(short_title(item));link=e(item['affiliate'],quote=True)
    figures=[]
    for i,url in enumerate(photo_urls(item)):
        # Each original API photo remains uncut, linked to the same product.
        size='hero' if i==0 else 'detail'
        loading='eager' if i==0 else 'lazy'
        figures.append(f'<figure class="sf-daily-product-photo sf-daily-{size}"><a href="{link}" rel="sponsored nofollow noopener"><img class="sf-daily-remote-photo" src="{e(url,quote=True)}" alt="{n} 商品写真{i+1}" loading="{loading}" decoding="async" data-skip-lazy="1"></a></figure>')
    gallery='<div class="sf-daily-gallery">'+''.join(figures[1:])+'</div>' if len(figures)>1 else ''
    return PHOTO_START+figures[0]+hero_shop(item)+gallery+f'<p class="sf-daily-credit">画像：{e(item["shopLabel"])}（<a href="https://webservice.rakuten.co.jp/">楽天ウェブサービス</a>）</p>'+PHOTO_END
def related_cards(item,rows):
    cards=[];seen=set(c.identity_keys(item))
    for r in sorted(rows,key=lambda x:(bool(set(item['characters'])&set(x['characters'])),x['category']==item['category'],draft_score(x)),reverse=True):
        keys=c.identity_keys(r)
        if seen&keys:continue
        seen.update(keys)
        cards.append(r)
        if len(cards)==3:break
    e=html.escape
    return '<div class="sf-daily-related">'+''.join(f'<a class="sf-daily-card" href="{e(r["blogUrl"] if r.get("blogUrl") else r["affiliate"],quote=True)}"'+('' if r.get('blogUrl') else ' rel="sponsored nofollow noopener"')+f'><img src="{e(r["image"],quote=True)}" alt="{e(short_title(r))}" loading="lazy" decoding="async" data-skip-lazy="1"><span>{e(short_title(r))}</span><small>{"記事を見る" if r.get("blogUrl") else "楽天で見る"}</small></a>' for r in cards)+'</div>' if cards else ''
def concrete_points(item):
    n=short_title(item);f=readable_specs(item)
    who='・'.join(c.CHARACTERS[k][2] for k in item['characters'])
    if 'ヘアクリップ' in n: intro=f'{who}のロングヘアクリップ。髪をまとめるときにも推しのデザインを楽しめるヘアアクセサリーです。'
    elif '学生証ケース' in n: intro=f'{who}の学生証ケース。カードのサイズとケースの寸法を比べて、持ち歩きに使いたいですね。'
    elif 'アクリルパーツ' in n: intro=f'{who}のアクリルパーツ。デザインや取り付け方は商品写真と販売ページでチェックできます。'
    else:
        use={'ぬいぐるみ':'飾る場所や持ち歩くバッグの大きさに合わせて選びたいアイテムです。','キーホルダー':'バッグやポーチのアクセントにも。取り付け部とサイズを確認して選びましょう。','バッグ・ポーチ':'収納したい物の大きさに合わせて選びましょう。','文具・シール':'手帳やノートに合わせて使い方を考えるのも楽しみです。','食器・キッチン':'普段の食卓やキッチンで推しのデザインを楽しめそうです。'}.get(item['category'],'推しのデザインを商品写真でじっくり確認できます。')
        intro=f'{n}。{use}'
    facts=[]
    if f.get('サイズ'):facts.append('掲載サイズは'+f['サイズ']+'。')
    if f.get('素材'):facts.append('素材は'+f['素材']+'。')
    return intro+' '+''.join(facts)
def draft_payload(item,related_rows=()):
    e=html.escape;n=e(short_title(item));src=e(item['url'],quote=True);link=e(item['affiliate'],quote=True)
    day=dt.datetime.fromisoformat(item['checkedAt']).astimezone(JST).strftime('%Y/%m/%d %H:%M')
    who='・'.join(c.CHARACTERS[key][2] for key in item['characters'])
    price=f'{item["price"]:,}円' if item['price'] else '販売ページで確認'
    rows={'キャラクター':who,'商品ジャンル':item['category'],**readable_specs(item),'掲載価格':price,'掲載店':item['shopLabel']}
    facts=''.join(f'<tr><th scope="row">{e(k)}</th><td>{e(v)}</td></tr>' for k,v in rows.items() if v)
    button=f'<a class="sf-daily-buy" href="{link}" rel="sponsored nofollow noopener">楽天で商品を見る</a>'
    body=f'{MARK}{LAYOUT}<div class="sf-daily-layout"><p class="sf-daily-disclosure">PR｜このページにはアフィリエイトリンクが含まれます。</p>{photo_block(item)}<h2>商品のポイント</h2><p>{e(concrete_points(item))}</p><h2>商品情報</h2><table class="sf-daily-spec"><tbody>{facts}</tbody></table><p class="sf-daily-note">発売日は確認できていません。価格・送料・購入条件は販売ページでご確認ください。</p><div class="sf-daily-shop">{button}<a class="sf-daily-source" href="{src}">販売元の商品情報を確認</a></div><h2>関連グッズ</h2>{related_cards(item,related_rows)}<p class="sf-daily-browse"><a href="{e(related(item))}">{e(who)}のグッズ一覧</a> ／ <a href="https://sanrio-fan.site/goods/">商品カタログ</a></p></div><!-- source-code:{item["code"]} -->'
    if item.get('releaseInfo'):body=body.replace('発売日は確認できていません。','販売店の表記は「'+e(item['releaseInfo'])+'」です。')
    if item.get('partners'):
        start=body.index('<h2>商品のポイント')
        end=body.index('<p class="sf-daily-browse">')
        body=body[:start]+comparison_html(item)+f'<p><a href="{src}">最初の写真の販売元情報</a></p>'+body[end:]
        return {'title':compare_title(item),'slug':slug(item),'status':'draft','categories':[188],'content':body,'excerpt':compare_title(item)+'。商品写真と掲載店を価格順に紹介します。'}
    return {'title':short_title(item),'slug':slug(item),'status':'draft','categories':[188],'content':body,'excerpt':short_title(item)+'の写真・商品仕様・販売店・購入先をまとめました。掲載価格は確認時点の情報です。'}
def comparison_partners(lead,rows,blocked):
    if not lead.get('topic') or not lead.get('price'):return []
    seen=set(blocked)|c.identity_keys(lead);partners=[]
    for x in sorted(rows,key=lambda v:(v['characters']!=lead['characters'],draft_score(v)),reverse=True):
        if not x.get('price') or not x['specs'] or x.get('topic')!=lead['topic'] or seen&c.identity_keys(x):continue
        if x['image']==lead['image'] or any(y['image']==x['image'] for y in partners):continue
        partners.append(x);seen.update(c.identity_keys(x))
        if len(partners)==3:break
    return partners
def diverse_shortlist(rows,exists,limit=DRAFT_LIMIT,old_keys=(),recent=(),blog_evaluate=lambda _:None):
    picked=[];seen=set();attempted=set()
    while len(picked)<limit and len(attempted)<24:
        slot=len(picked)
        def rank(x):
            used_chars={k for p in picked for k in p['characters']}
            different=not bool(used_chars&set(x['characters']))
            shop=not any(p['code'].split(':')[0]==x['code'].split(':')[0] for p in picked)
            category=not any((p.get('topic') or p['category'])==(x.get('topic') or x['category']) for p in picked)
            price=not any(p['price']==x['price'] for p in picked)
            score=(x.get('rating') or {}).get('score',-1)
            if slot==0:goal=(bool(x.get('releaseInfo')),not bool(set(old_keys)&c.identity_keys(x)),x['code'] not in recent)
            elif slot==1:
                blog=(x.get('rating') or {}).get('metrics',{}).get('blog',{}).get('score')
                value=score if blog is None else .7*blog+.3*score
                # First-party article response is a bounded theme-level signal
                # only in the existing past-performance slot, not a sales claim.
                evidence=blog_evaluate(x)
                if evidence:value=(value if value>=0 else 50)+evidence['bonus']
                goal=(value>=50,value)
            else:goal=(bool(comparison_partners(x,rows,seen)),category)
            return (goal[0],different,goal[1:],category,shop,price,draft_score(x))
        eligible=[x for x in rows if x['specs'] and x['code'] not in attempted and not seen&c.identity_keys(x) and not any(p['characters']==x['characters'] and p['code'].split(':')[0]==x['code'].split(':')[0] for p in picked)]
        if not eligible:break
        x=max(eligible,key=rank);attempted.add(x['code'])
        if exists(x):continue
        x['role']='商品紹介'
        if slot==0:x['role']='発売情報' if x.get('releaseInfo') else ('カタログ初掲載候補' if not set(old_keys)&c.identity_keys(x) else '注目商品')
        elif slot==1:
            evidence=blog_evaluate(x)
            if evidence:
                x['role']='ブログ反応を参考'
                x['blogEvidence']=evidence
            else:x['role']='過去実績で選定' if x.get('rating') else '別テーマ'
        elif slot==2:
            x['partners']=comparison_partners(x,rows,seen)
            if x['partners']:x['role']='比較記事'
        picked.append(x);seen.update(c.identity_keys(x))
    return picked
def compare_title(x):
    n=len(x.get('partners',[]))+1
    return f"{short_title(x)[:24]}ほか｜サンリオの{x['topic']}{n}点を比較｜価格・仕様・購入先" if n>1 else short_title(x)
def comparison_html(x):
    e=html.escape
    products=sorted([x,*x['partners']],key=lambda v:v['price'])
    prices=[p['price'] for p in products]
    price_note=f"掲載価格はすべて{prices[0]:,}円です。" if prices[0]==prices[-1] else f"掲載価格は{prices[0]:,}円から{prices[-1]:,}円まで。最も安い商品と高い商品の差は{prices[-1]-prices[0]:,}円です。"
    sections=[]
    for p in products:
        name=e(short_title(p));img=e(p['image'],quote=True);url=e(p['affiliate'],quote=True)
        facts=' ／ '.join(e(k)+' '+e(v) for k,v in readable_specs(p).items() if v)
        sections.append(f'<h3>{name}</h3><p><img src="{img}" alt="{name}" loading="lazy" width="320" style="max-width:100%;height:auto"></p><p><strong>{p["price"]:,}円</strong>（{e(p["shopLabel"])}）</p><p>{facts}</p><p><a href="{url}" class="sf-daily-buy" rel="sponsored nofollow noopener">楽天で{name}を見る</a></p>')
    return f'<h2>{e(x["topic"])}を価格順に比較</h2><p>{price_note}送料と最新の販売条件は各商品ページでご確認ください。</p>'+''.join(sections)
def upgrade_pilot(wp,d,item,related_rows):
    # Only these three newly created posts; never modify older editorial articles.
    if slug(item) not in PILOT_SLUGS:return
    path='/wp/v2/posts/'+str(d['id'])
    cur=wp.call(path+'?context=edit&_fields=id,slug,status,content,title,excerpt')
    raw=cur['content']['raw']
    if cur['slug']!=slug(item) or cur['status']!='publish':return
    if LAYOUT in raw:return
    stamp=re.search(r'販売ページ掲載価格：([\d,]+)円（(\d{4}/\d{2}/\d{2} \d{2}:\d{2})確認）',raw)
    if not stamp:raise RuntimeError('Pilot facts not recognized')
    old=dict(item,checkedAt=dt.datetime.strptime(stamp[2],'%Y/%m/%d %H:%M').replace(tzinfo=JST).isoformat(),price=int(stamp[1].replace(',','')))
    # Preserve original links, facts and photos: only replace byte-for-byte known generated template.
    old_payload=legacy_draft_payload(old)
    if raw!=old_payload['content'] or cur['title']['raw']!=old_payload['title'] or cur['excerpt']['raw']!=old_payload['excerpt']:
        raise RuntimeError('Pilot contains changes; refusing automatic overwrite')
    # Current exact matched API record supplies refreshed price and photos; existing URLs must remain identical.
    payload=draft_payload(item,related_rows)
    updated={k:payload[k] for k in ('content','title','excerpt')}
    latest=wp.call(path+'?context=edit&_fields=content,title,excerpt,status,slug')
    if latest!= {k:cur[k] for k in latest}:raise RuntimeError('Concurrent pilot edit')
    saved=wp.call(path,updated)
    if saved['status']!='publish' or saved['slug']!=slug(item) or LAYOUT not in saved['content']['raw']:
        raise RuntimeError('Pilot update unverified')
    print('Pilot layout upgraded:',slug(item),flush=True)
class PostImages(HTMLParser):
    def __init__(self,raw):
        super().__init__();self.images=set();self.feed(raw)
    def handle_starttag(self,tag,attrs):
        if tag=='img':
            a=dict(attrs)
            for key in ('src','data-src','data-lazy-src'):
                if a.get(key):self.images.add(a[key])
def add_photos(raw,item):
    if 'source-code:'+item['code'] not in raw or item['url'].rstrip('/') not in html.unescape(raw):
        raise RuntimeError('Managed article source mismatch')
    if PHOTO_START in raw:
        if raw.count(PHOTO_START)!=1 or raw.count(PHOTO_END)!=1:raise RuntimeError('Unrecognized photo section')
        return re.sub(re.escape(PHOTO_START)+r'.*?'+re.escape(PHOTO_END),lambda _:(photo_block(item) if LAYOUT in raw else legacy_photo_block(item)),raw,count=1,flags=re.S)
    # The earlier draft used precisely one unmarked retailer image. Only replace that image figure.
    figures=re.findall(r'<figure(?:\s[^>]*)?>.*?</figure>',raw,re.S)
    matches=[f for f in figures if item['image'] in PostImages(f).images]
    if len(matches)==1:return raw.replace(matches[0],legacy_photo_block(item),1)
    # Preserve manual body modifications and any distinct manually selected photos.
    return legacy_photo_block(item)+raw
def publish_verified(wp,d,item):
    route='/wp/v2/posts/'+str(d['id'])
    current=wp.call(route+'?context=edit&_fields=id,slug,status,content,link,categories,excerpt')
    if current['slug']!=slug(item) or current['status'] not in ('draft','publish') or 'source-code:'+item['code'] not in current['content']['raw']:
        raise RuntimeError('Article ownership/status mismatch')
    # Do not overwrite a previous manually published article or its content.
    if current['status']=='draft':
        raw=current['content']['raw'];updated=add_photos(raw,item)
        if updated!=raw:
            wp.call(route,{'content':updated,'categories':current.get('categories') if any(x!=1 for x in current.get('categories',[])) else [188]})
        check=wp.call(route+'?context=edit&_fields=id,slug,status,content,link')
        if check['status']!='draft' or not (set(photo_urls(item))|{v['image'] for v in item.get('partners',[])}).issubset(PostImages(check['content']['rendered']).images):
            raise RuntimeError('Draft image render missing, publication withheld')
        if item['url'].rstrip('/') not in html.unescape(check['content']['raw']):
            raise RuntimeError('Article source missing, publication withheld')
        wp.call(route,{'status':'publish'})
    saved=wp.call(route+'?context=edit&_fields=id,slug,status,content,link')
    if saved['status']!='publish' or saved['slug']!=slug(item):
        raise RuntimeError('Publication not verified')
    url=saved['link']
    if not url.startswith(c.SITE+'/') or not url.endswith('/'+slug(item)+'/'):raise RuntimeError('Unexpected public article URL')
    for attempt in range(3):
        try:
            with urlopen(Request(url,headers={'User-Agent':'SanrioDailyArticleVerifier/1.0'}),timeout=20) as resp:
                if resp.status==200 and resp.geturl()==url:
                    content=resp.read().decode('utf-8','replace')
                    if ({item['image']}|{v['image'] for v in item.get('partners',[])}).issubset(PostImages(content).images) and slug(item) in content and item['url'].rstrip('/') in html.unescape(content) and (LAYOUT not in saved['content']['raw'] or 'sf-daily-buy' in content):
                        print('Published verified product photo:',url,flush=True);return saved
        except Exception:
            pass
        if attempt<2:time.sleep(3)
    if current['status']=='draft':
        # Revert only the new publication if public photos cannot be shown.
        latest=wp.call(route+'?context=edit&_fields=id,slug,status,content')
        if latest['status']=='publish' and latest['slug']==slug(item) and latest['content']['raw']==saved['content']['raw']:
            wp.call(route,{'status':'draft'})
    raise RuntimeError('Public article image not verified')
def existing_article(wp,item):
    # Read only matching published/draft posts; exact source/normalized title match, not mere keyword similarity.
    fields='id,slug,status,title,content'
    for search in (item['code'].split(':',1)[1],title(item)[:60]):
        rows=query(wp,'posts',{'context':'edit','status':'publish,draft,pending,future,private','search':search,'per_page':30,'_fields':fields})
        for p in rows:
            content=html.unescape(p.get('content',{}).get('raw',''))
            t=p.get('title',{}).get('raw','')
            if item['url'].rstrip('/') in content or item['affiliate'] in content or ('source-code:'+item['code']) in content or normalized(t.split('｜')[0])==normalized(title(item)):
                return p
    return None
def get_state(wp):
    rows=query(wp,'pages',{'context':'edit','status':'draft,publish,private,pending,future','slug':STATE_SLUG,'_fields':'id,slug,status,content'})
    if not rows:return None,{}
    p=rows[0];raw=p['content']['raw']
    if p['status']!='draft' or p['slug']!=STATE_SLUG or not raw.startswith(MARK):raise RuntimeError('State identity mismatch.')
    return p,json.loads(html.unescape(re.search(r'<pre>(.*?)</pre>',raw,re.S)[1]))
def save_state(wp,p,state):
    payload={'slug':STATE_SLUG,'title':'Sanrio daily pipeline checkpoint (internal)','status':'draft','content':MARK+'<pre>'+html.escape(json.dumps(state,ensure_ascii=False))+'</pre>'}
    saved=wp.call('/wp/v2/pages'+('/'+str(p['id']) if p else ''),payload)
    if saved['slug']!=STATE_SLUG or saved['status']!='draft':raise RuntimeError('State save mismatch')
    return saved
class Grid(HTMLParser):
    def __init__(self,raw):
        super().__init__();self.raw=raw;self.lines=raw.splitlines(keepends=True);self.depth=0;self.end=None;self.matches=0
    def handle_starttag(self,tag,attrs):
        if tag!='div':return
        if self.depth:self.depth+=1
        elif 'sf-character-photo-grid' in dict(attrs).get('class','').split():self.depth=1;self.matches+=1
    def handle_endtag(self,tag):
        if tag!='div' or not self.depth:return
        self.depth-=1
        if not self.depth:
            row,col=self.getpos();self.end=sum(map(len,self.lines[:row-1]))+col
def append_section(raw,chosen):
    found=re.search(re.escape(c.START)+r'.*?'+re.escape(c.END),raw,re.S)
    if not found:raise RuntimeError('Managed catalog section missing')
    section=found.group();old=c.extract_existing_cards(section)
    grid=Grid(section);grid.feed(section)
    if grid.matches!=1 or grid.end is None or not old:raise RuntimeError('Unrecognized catalog layout')
    def card(x):
        anchor='sf-product-'+hashlib.sha256(x['code'].encode()).hexdigest()[:16]
        return c.photo_card(x).replace('<article ','<article id="'+anchor+'" ',1).replace('</article>','<a class="sf-product-position" href="#'+anchor+'">商品リンクを共有</a></article>',1)
    new=section[:grid.end]+''.join(card(x) for x in chosen)+section[grid.end:]
    # Refresh only the known managed counter/filter; leave existing cards and all outside text intact.
    controls=c.category_controls(old+chosen)
    pattern=r'<label class="sf-catalog-filter">.*?</label><p data-sf-catalog-count[^>]*>.*?</p>'
    new,n=re.subn(pattern,lambda _:controls,new,count=1,flags=re.S)
    if n!=1:raise RuntimeError('Catalog filters changed; do not overwrite')
    new=re.sub(r'写真を確認できた商品：[0-9]+件','写真を確認できた商品：'+str(len(old)+len(chosen))+'件',new,count=1)
    if [x['code'] for x in c.extract_existing_cards(new)]!=[x['code'] for x in old+chosen]:raise RuntimeError('Catalog integrity mismatch')
    return raw[:found.start()]+new+raw[found.end():]
def update_catalog(wp,pages,chosen,planned_codes):
    # One placement per unique item each day; keep unrelated public pages byte-for-byte.
    byid={p['id']:p for p in pages};plans={};new_items={}
    for x in chosen:
        pid=c.CHARACTERS[x['characters'][0]][0];plans.setdefault(pid,[]).append(x)
    prepared=[]
    for pid,items in plans.items():
        p=byid[pid];raw=p['content']['raw'];updated=append_section(raw,items)
        if updated!=raw:prepared.append((pid,raw,updated))
    u=load('daily_unified','unify-product-search.py')
    goods=wp.call('/wp/v2/pages/804?context=edit&_fields=id,slug,content')
    if goods['slug']!='goods':raise RuntimeError('Goods identity mismatch')
    raw=goods['content']['raw'];previous=u.read_index(raw)
    if not previous or previous.get('version')!=2:raise RuntimeError('Catalog index missing')
    index=json.loads(json.dumps(previous))
    # Include earlier successful appends if the previous run stopped before the index update.
    for key,(pid,slug_,_) in c.CHARACTERS.items():
        page=byid[pid];planned=next((r[2] for r in prepared if r[0]==pid),page['content']['raw'])
        for card in c.extract_existing_cards(planned):
            if card['code'] not in planned_codes:continue
            new_items.setdefault(card['code'],(card,key,slug_))
    old_ids={x['id'] for x in previous['items']}
    for code,(item,key,slug_) in new_items.items():
        identity='rakuten:'+code
        if identity in old_ids:continue
        char=u.SLUGS.get(key,key)
        if char not in {v['key'] for v in index['characters']}:raise RuntimeError('Unknown catalog character key')
        kind=item['category'] or c.infer_category(item['title'])
        added=index.setdefault('firstSeenHistory',{}).setdefault(identity,now().isoformat(timespec='seconds'))
        index['items'].append({'id':identity,'type':'product','title':item['title'],'displayTitle':c.display_title(item['title']),
            'image':item['image'],'rakuten':item['affiliate'],'url':c.SITE+'/'+slug_+'/#sf-product-'+hashlib.sha256(code.encode()).hexdigest()[:16],
            'amazonQuery':u.queries.amazon_query(item['title']),'characters':[char],'kind':kind,'shop':item['shop'],'addedAt':added})
        index['kinds'].setdefault(kind,kind)
        index['photoMemberships'][char]=index['photoMemberships'].get(char,0)+1
    if index['items'][:len(previous['items'])]!=previous['items']:raise RuntimeError('Existing search records changed')
    # All validation is done before any write. Recheck each page immediately before its save.
    for pid,old,updated in prepared:
        if wp.call(f'/wp/v2/pages/{pid}?context=edit&_fields=content')['content']['raw']!=old:raise RuntimeError('Concurrent catalog edit')
        saved=wp.call(f'/wp/v2/pages/{pid}',{'content':updated})
        if saved['content']['raw']!=updated:raise RuntimeError('Catalog write mismatch')
    if index!=previous:
        updated=u.externalize(raw,u.publish_asset(wp,index))
        if wp.call('/wp/v2/pages/804?context=edit&_fields=content')['content']['raw']!=raw:raise RuntimeError('Concurrent goods edit')
        if updated==raw:raise RuntimeError('Refusing unchanged catalog write for changed index')
        saved=wp.call('/wp/v2/pages/804',{'content':updated})
        if u.read_index(saved['content']['raw'])!=index:raise RuntimeError('Goods index verification failed')
    return len(prepared),len(new_items)
def prepare(wp,raw,out,apply,metrics=None):
    from concurrent.futures import ThreadPoolExecutor
    at=now();day=at.astimezone(JST).date().isoformat()
    metrics=metrics if metrics is not None else blogmetrics.unavailable(at)
    blog_evaluate=blogmetrics.make_evaluator(metrics,c.infer_category)
    # Only inspect bounded API results and verify photos via direct retailer CDN.
    buckets={}
    for x in raw:
        if isinstance(x,dict):buckets.setdefault(str(x.get('code','')).split(':')[0],[]).append(x)
    for bucket in buckets.values():bucket.sort(key=lambda x:x.get("archivePriority",0),reverse=True)
    sample=[]
    while len(sample)<60 and any(buckets.values()):
        for bucket in buckets.values():
            if bucket and len(sample)<60:sample.append(bucket.pop(0))
    with ThreadPoolExecutor(max_workers=2) as executor:
        rows=[v for v in executor.map(lambda x:valid(x,at,c.verify_image),sample) if v]
    if not rows:
        result={'day':day,'checkedAt':at.isoformat(),'verified':0,'catalogPlanned':0,'catalogStatus':'not_needed','catalogPages':0,'catalogCount':0,'items':[],'mode':'apply' if apply else 'check','articleMetrics':metrics}
        out.write_text(json.dumps(result));print('Daily verified: 0; existing catalog and drafts unchanged.');return result
    ids=','.join(str(v[0]) for v in c.CHARACTERS.values())
    pages=query(wp,'pages',{'context':'edit','per_page':100,'include':ids,'_fields':'id,slug,content'})
    if len(pages)!=len(c.CHARACTERS):raise RuntimeError('Catalog page inventory incomplete')
    old=[a for p in pages for a in c.extract_existing_cards(p['content']['raw'])]
    page,state=get_state(wp)
    if state.get('day')==day and 'plans' not in state:
        preview=diverse_shortlist([dict(x) for x in rows],lambda x:x['code'] in state['editorialCodes'],old_keys=set().union(*(c.identity_keys(o) for o in old)))
        print('Editorial preview:',[(x['role'],len(x.get('partners',[])),len(draft_payload(x,rows)['content'])) for x in preview])
    if state.get('day')!=day:
        plan=choose(rows,old)
        # Blog/SNS shortlist favors fresh, verified useful facts and actual same-item links.
        shortlist=diverse_shortlist(rows,lambda x:existing_article(wp,x),old_keys=set().union(*(c.identity_keys(o) for o in old)),recent=state.get('editorialCodes',[]),blog_evaluate=blog_evaluate)
        state={'day':day,'catalogCodes':[x['code'] for x in plan],'editorialCodes':[x['code'] for x in shortlist],'plans':{x['code']:[x['role'],[v['code'] for v in x.get('partners',[])]] for x in shortlist},'blogEvidence':{x['code']:x['blogEvidence'] for x in shortlist if x.get('blogEvidence')}}
        if apply:page=save_state(wp,page,state)
    catalog=choose([x for x in rows if x['code'] in state['catalogCodes']],old)
    by_code={x['code']:x for x in rows}
    shortlist=[]
    for code in state['editorialCodes']:
        if code not in by_code:continue
        x=by_code[code]
        role,partners=state.get('plans',{}).get(code,['本日公開分',[]])
        if any(k not in by_code for k in partners):continue
        if partners and any(not by_code[k]['price'] or not by_code[k]['specs'] for k in [code,*partners]):continue
        x['role']=role;x['partners']=[by_code[k] for k in partners]
        if code in state.get('blogEvidence',{}):x['blogEvidence']=state['blogEvidence'][code]
        shortlist.append(x)
    print('Editorial roles:',[(x['role'],len(x['partners']), (x.get('rating') or {}).get('score')) for x in shortlist])
    # The checkpoint fixes the day’s limits even on a rerun; never create substitute drafts.
    if len(catalog)>CATALOG_LIMIT or len(shortlist)>DRAFT_LIMIT:raise RuntimeError('Daily limits exceeded')
    catalog_status='not_needed';catalog_pages=0;catalog_count=0
    if apply and state['catalogCodes']:
        try:
            catalog_pages,catalog_count=update_catalog(wp,pages,catalog,state['catalogCodes'])
            catalog_status='verified'
        except Exception as error:
            # Don't suppress unrelated editorial prep or claim a catalog write succeeded.
            print('Catalog verify incomplete:',type(error).__name__,str(error)[:160])
            catalog_status='needs_review'
    feed=[];published=0;withheld=0
    if day=='2026-12-27':
        for r in shortlist:
            if slug(r) in PILOT_SLUGS:
                r['blogUrl']=c.SITE+'/'+slug(r)+'/'
    for x in shortlist:
        d=None;blog_url=None
        # Additional API images are checked only for the three detailed articles.
        x['images']=[x['image']]+[v for v in x.get('photoCandidates',[])[1:3] if c.verify_image(v)]
        if apply:
            try:
                matches=query(wp,'posts',{'context':'edit','status':'draft,publish,pending,future,private','slug':slug(x),'_fields':'id,slug,status,link,content'})
                d=matches[0] if matches else existing_article(wp,x)
                if d is None:
                    d=wp.call('/wp/v2/posts',draft_payload(x,rows))
                    if d['status']!='draft' or d['slug']!=slug(x):raise RuntimeError('Draft save mismatch')
                if d['slug']!=slug(x):continue
                if d['status']=='publish' and slug(x) in PILOT_SLUGS:
                    upgrade_pilot(wp,d,x,rows)
                d=publish_verified(wp,d,x);blog_url=d['link'];published+=1
            except Exception as error:
                print('Editorial withheld or needs verification:',type(error).__name__,str(error)[:140]);withheld+=1
        compare=[{'title':short_title(v),'image':v['image'],'url':v['url'],'price':v['price']} for v in sorted([x,*x['partners']],key=lambda v:v['price'])] if x['partners'] and blog_url else []
        feed.append({k:x[k] for k in ('code','title','image','images','affiliate','url','checkedAt','price','shopLabel','specs')}|{'comparison':compare,'topic':x.get('topic',''),'displayTitle':compare_title(x) if compare else title(x),'rating':x.get('rating'),'role':x['role'],'blogEvidence':x.get('blogEvidence'),'draftId':d['id'] if d and not blog_url else None,'blogUrl':blog_url})
    result={'day':day,'checkedAt':at.isoformat(),'verified':len(rows),'catalogPlanned':len(catalog),'catalogStatus':catalog_status,'catalogPages':catalog_pages,'catalogCount':catalog_count,'publishedCount':published,'withheldCount':withheld,'items':feed,'mode':'apply' if apply else 'check','articleMetrics':metrics}
    out.write_text(json.dumps(result,ensure_ascii=False));print('Daily verified:',len(rows),'catalog confirmed:',catalog_count,'catalog status:',catalog_status,'published articles:',published,'withheld:',withheld,'SNS candidates:',len(feed),'mode:',result['mode'])
    return result
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('input',type=Path);p.add_argument('output',type=Path);p.add_argument('--apply',action='store_true');p.add_argument('--article-metrics',type=Path);a=p.parse_args()
    prepare(pub.WordPress(),json.loads(a.input.read_text()),a.output,a.apply,blogmetrics.load_snapshot(a.article_metrics))
