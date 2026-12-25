"""Narrow WordPress REST migration for the December 2026 X entry pages."""
import base64
from collections import Counter
from html.parser import HTMLParser
import json
import os
import re
import sys
import time
from urllib import request, parse

SITE = 'https://sanrio-fan.site/'
SLUGS = {
    9280: 'sugarbunnies-mini-sticker-book-keychain',
    9287: 'cardcaptor-sakura-my-sweet-piano-bag-charm',
    9296: 'toptoy-hello-kitty-little-family',
    374: 'sanrio-gift-selection-guide',
    805: '',
}
URLS = {i: SITE + (s + '/' if s else '') for i, s in SLUGS.items()}
CTA = {
    9280: ['https://www.amazon.co.jp/dp/B0HQPGSL37?tag=ononbrothers2-22', 'https://a.r10.to/hYkbUW'],
    9287: ['https://www.amazon.co.jp/dp/B0HTY1713V?tag=ononbrothers2-22', 'https://a.r10.to/hPsio3'],
    9296: ['https://link.amazon/B03vMgFgy'],
}
MARK = {9280:'sf-buy', 9287:'sf-buy', 9296:'sf-buy', 374:'sf-gift-examples', 805:'sf-quick-links'}
SUMMARY = {
    9280: ('ミニシール帳はどのくらい入る？', '全24ポケット。台紙を含めて約4.6×3.6cm以内が目安です。', '公式価格 1,298円（税込）', '手持ちのシールと比べる'),
    9287: ('さくらとピアノ、ふたりで1点', 'さくらは高さ約4.5cm、ピアノは約2.5cm。どちらも金具を除いた大きさです。', '公式価格 1,793円（税込）', 'ミラーチャームとの違いを見る'),
    9296: ('「2ピース」は1箱に2体', '通常8種とシークレット1種。箱を開けるまで、どのペアが出るかは分かりません。', 'Amazonのリンクは1箱タイプです', '1箱と8箱セットを比べる'),
}
DETAIL = {
    9280: ('何枚入る？ シール帳の中身と収納サイズ', '台紙のまま入る？ 定規で確かめる方法',
           'シールを台紙からはがさずに持ち歩くなら、絵柄の大きさよりも<strong>台紙の端から端</strong>を測るのがコツです。短い辺を36mm、長い辺を46mmと比べてみてください。',
           '例えば、30×40mmの台紙は両辺とも目安の範囲内。40×40mmの正方形は一辺が36mmを超えるので、向きを変えても収まりません。厚みや角の丸みもあるので、ぎりぎりのときは薄い紙を同じ大きさに切って先に試すと安心です。'),
    9287: ('ほかのキャラクターも展開', 'バッグチャームとミラーチャームの見分け方',
           'さくらとピアノを一緒にバッグに付けたいなら、商品名の<strong>「バッグチャーム」</strong>とピアノの品番<strong>270288</strong>を確認しましょう。全5種のうち、ピアノを指定して探せる商品です。',
           '同じコラボの「シークレットミラーチャーム」は全8種で、単品は税込990円。こちらは絵柄を選べません。検索結果に両方が並んだら、値段だけで決めず、写真にふたりのマスコットと長いリボンが写っているかも見てください。'),
    9296: ('キティちゃんの家族やお友だちが勢ぞろい', '1箱と8箱セット、全9種はそろう？',
           '「2ピース」はフィギュアの数で、場面の数は<strong>1箱につき1種類</strong>です。メーカー公式の8箱セットは重複なしの8種類で、フィギュアは合計16体。シークレットを含む全9種には、少なくとも1種類足りません。',
           'ミミィとキティのペアを探しているなら、写真の「楽しい遊び時間」「スクールへ行こう」「童心のシーソー」に注目。黄色いシーソーだけはシークレットです。個別に8箱買う場合と、メーカーの重複なしセットは区別して選びましょう。'),
}
GIFT = f'''<div id="sf-gift-examples" style="scroll-margin-top:76px">
<h2>シール派、バッグ派、飾る派。どれを贈る？</h2>
<p>予算が2,000円なら、同じ小物でも送料やラッピングに回せる金額は変わります。商品代を引いた残りも比べてみました。</p>
<ul>
<li><strong>シール交換が好きな人へ</strong><br><a href="{URLS[9280]}">シュガーバニーズのミニシール帳</a>は税込1,298円で、残りは702円。24ポケットに入るのは約4.6×3.6cm以内です。よく集めているシールの台紙が大きければ、収納サイズを先に確認しましょう。</li>
<li><strong>いつものバッグに推しを付けたい人へ</strong><br><a href="{URLS[9287]}">さくらとマイスウィートピアノのバッグチャーム</a>は税込1,793円で、残りは207円。ふたりがセットなので、ピアノを指定して贈りたいときにも選べます。</li>
<li><strong>開封する楽しみも贈りたい人へ</strong><br><a href="{URLS[9296]}">ハローキティ「ちいさなファミリー」の全9種</a>は、ひと箱から1組が出るフィギュア。ペアを選べないので、欲しい組み合わせが決まっていない人向きです。販売価格は購入先で確認してください。</li>
</ul>
<p style="font-size:.9em">金額は2026年12月の公式価格を使った試算です。送料や包装料を含む注文総額は販売先によって変わります。</p>
</div>'''
HOME = f'''<div id="sf-quick-links" role="navigation" aria-label="グッズの探し方" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin:10px 0 0">
<a href="/articles/">記事一覧</a><a href="#sf-release">発売予定</a><a href="{URLS[374]}#sf-gift-examples">ギフト比較</a>
</div>'''
STYLE = '''<style id="sf-quick-style">
#main #sf-home-recent #sf-quick-links a{display:flex;align-items:center;justify-content:center;box-sizing:border-box;width:100%;margin:0;padding:6px 1px;min-height:44px;text-decoration:none;border:1px solid #e6ccdb;border-radius:12px;background:#f8e8f1;color:#5f3452;font-weight:bold;font-size:clamp(12px,3.4vw,15px);line-height:1.35}
#main #sf-home-recent #sf-quick-links a:first-child{background:#6c526f;color:white;border-color:#6c526f}
#main #sf-home-recent #sf-quick-links a:nth-child(2){background:#e9f5f3;color:#22524f;border-color:#d0e8e4}
#main #sf-release,#main #sf-home-recent{scroll-margin-top:70px}
</style>'''

def once(s, old, new):
    if s.count(old) != 1:
        raise ValueError('Unexpected number of matches for ' + old[:38])
    return s.replace(old, new, 1)

def x_entry(pid, s):
    """Keep the disclosure in the viewport for deep links from social posts."""
    if 'id="sf-x-entry"' in s:
        return s
    name = {
        9280: 'シュガーバニーズ ミニシール帳キーホルダー',
        9287: 'カードキャプターさくら×マイスウィートピアノ バッグチャーム',
        9296: 'TOP TOY ハローキティ「ちいさなファミリー」',
    }[pid]
    assert s.startswith('<p><strong>広告</strong>') and 'id="sf-buy"' in s
    s = once(s, '<p><strong>広告</strong>',
             '<p id="sf-x-entry" style="scroll-margin-top:72px;font-size:.88em;line-height:1.6"><strong>広告</strong>')
    return once(s, '<strong style="color:#643851;font-size:1.08em">',
                f'<strong style="display:block;color:#643851;font-size:1.08em">{name}</strong><strong>')


def patch(pid, s):
    if f'id="{MARK[pid]}"' in s:
        return x_entry(pid, s) if pid in CTA else s
    if pid == 805:
        sec, = re.findall(r'<section id="sf-home-recent".*?</section>', s, re.S)
        assert 'id="sf-release"' in s and 'wp:latest-posts' in sec
        link, = re.findall(r'<a\b[^>]*href="(?:https://sanrio-fan.site)?/articles/"[^>]*>.*?</a>', sec, re.S)
        assert 'すべての記事' in link
        revised = once(s, sec, once(sec, link, HOME))
        return once(revised, '<div class="sf-guide">', STYLE+'<div class="sf-guide">')
    if pid == 374:
        m = re.search(r'<h2[^>]*>重複を避けるための聞き方</h2>', s)
        assert m
        insert = m.start()
        block = GIFT
        if '<!-- wp:' in s:
            context = re.search(r'<!-- wp:heading(?: [^>]*)?-->\s*$',s[:insert])
            if not context:
                # A single custom HTML block can contain all the guide headings.
                assert s.rfind('<!-- wp:html -->',0,insert)>s.rfind('<!-- /wp:html -->',0,insert)
            else:
                insert = context.start()
                block = '<!-- wp:html -->\n'+block+'\n<!-- /wp:html -->'
        return s[:insert]+block+'\n\n'+s[insert:]
    assert 'アフィリエイト広告' in s[:260] and '<!-- wp:' not in s
    groups = re.findall(r'<div class="sf-marketplace-buttons"[^>]*>.*?</div>',s,re.S)
    assert len(groups)==(2 if pid==9296 else 1)
    buy = groups[0]
    assert re.findall(r'href="([^"]+)"',buy)==CTA[pid] and buy.count('sponsored')==len(CTA[pid])
    assert buy.count('affiliate_click')==len(CTA[pid])
    s = s.replace(buy,'',1)
    title, lead, price, jump = SUMMARY[pid]
    first = buy.replace('link_url:this.href', "link_url:this.href,placement:'intro'")
    first = first.replace('Amazonで商品を見る','Amazonで価格・在庫を見る').replace('楽天市場で商品を見る','楽天市場で価格・在庫を見る')
    box = f'''<div id="sf-buy" style="margin:12px 0 16px;padding:14px;background:#fff7fa;border:1px solid #ecd7e3;border-radius:14px;scroll-margin-top:72px">
<strong style="color:#643851;font-size:1.08em">{title}</strong>
<p style="line-height:1.6;margin:5px 0 8px">{lead}<br><strong>{price}</strong></p>
<a href="#sf-compare" style="display:inline-block;color:#6e375b;text-decoration:underline;padding:5px 0">{jump}</a>
{first}
</div>'''
    # Show the terms and purchase routes before the long photo gallery and TOC.
    idx = s.index('</p>')+4
    s = s[:idx]+'\n'+box+s[idx:]
    before, caption, p, q = DETAIL[pid]
    heading = f'<h2>{before}</h2>'
    note = f'<div id="sf-compare" style="scroll-margin-top:72px"><h2>{caption}</h2><p>{p}</p><p>{q}</p></div>'
    s = once(s, heading, note+'\n'+heading)
    related = re.search(r'<h2>関連記事</h2>\s*<ul>',s)[0]
    if len(groups)==1:
        s = once(s, related, buy+'\n'+related)
    s = once(s, related, related+f'<li><a href="{URLS[374]}#sf-gift-examples">プレゼント選びに迷ったら。シール帳・バッグチャーム・フィギュアを比較</a></li>')
    return x_entry(pid,s)

class Page(HTMLParser):
    def __init__(self,s):
        super().__init__()
        self.links, self.src, self.canonical, self.robots, self.cards, self.og, self.descriptions = [], [], [], [], [], [], []
        self.feed(s)
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if tag=='img': self.src.append(a.get('src'))
        if tag=='a': self.links.append(parse.urljoin(SITE,a.get('href','')))
        if tag=='link' and a.get('rel')=='canonical': self.canonical.append(a.get('href'))
        if tag=='meta':
            k=(a.get('name') or a.get('property') or '').lower()
            v=a.get('content','')
            if k in ('robots','googlebot'): self.robots.append(v.lower())
            if k=='twitter:card': self.cards.append(v)
            if k=='og:image': self.og.append(v)
            if k=='description': self.descriptions.append(v)

def validate(pid, old, new):
    original, updated = Page(old), Page(new)
    assert original.src == updated.src and not (Counter(original.links) - Counter(updated.links))
    assert patch(pid,new)==new and new.count(f'id="{MARK[pid]}"')==1
    if pid in CTA:
        assert new.index('アフィリエイト広告')<new.index('id="sf-buy"')<new.index('sf-marketplace-button')<new.index('<figure')
        assert new.count('id="sf-compare"')==1
        for href in CTA[pid]: assert updated.links.count(href)==2
    if pid==374: assert all(URLS[i] in updated.links for i in CTA)
    if pid==805: assert new.count('wp:latest-posts')==old.count('wp:latest-posts')

class NoRedirect(request.HTTPRedirectHandler):
    def redirect_request(self,*args):
        return None

def wp(pid, body=None):
    api = SITE+'wp-json/wp/v2/'+('pages' if pid==805 else 'posts')+'/'+str(pid)+'?context=edit&_fields=id,slug,link,status,title,content,featured_media,modified_gmt,excerpt'
    auth = base64.b64encode((os.environ['WP_USER']+':'+os.environ['WP_PASS']).encode()).decode()
    data = json.dumps({'content':body}).encode() if body is not None else None
    req=request.Request(api,data=data,headers={'Authorization':'Basic '+auth,'Content-Type':'application/json'})
    with request.build_opener(NoRedirect()).open(req,timeout=40) as r:
        obj=json.load(r)
    assert obj['id']==pid and obj['link']==URLS[pid] and obj['status']=='publish'
    return obj

def public(pid, suffix=''):
    url=URLS[pid]+suffix
    req=request.Request(url,headers={'User-Agent':'Mozilla/5.0'})
    with request.urlopen(req,timeout=32) as r:
        assert r.status==200 and r.geturl()==url
        assert 'noindex' not in r.headers.get('X-Robots-Tag','').lower()
        s=r.read().decode()
    page=Page(s)
    assert page.canonical==[URLS[pid]] and 'noindex' not in str(page.robots), (pid, page.canonical, page.robots)
    return s,page

def check_live(pid, before, suffix):
    s,page=public(pid,suffix)
    assert f'id="{MARK[pid]}"' in s, ('missing update',pid)
    assert len(page.descriptions)==1, ('descriptions',pid)
    if pid in CTA:
        assert s.count('id="sf-x-entry"') == 1
        assert page.og==before.og and 'summary_large_image' in page.cards
        assert s.index('id="sf-buy"') < s.index('id="toc"')
        assert s.count('affiliate_click')>=len(CTA[pid])*2
        assert all(page.links.count(link)>=2 for link in CTA[pid])
        assert URLS[374]+'#sf-gift-examples' in page.links
    if pid==374: assert all(URLS[i] in page.links for i in CTA)
    if pid==805:
        assert 'id="sf-release"' in s and 'id="sf-home-recent"' in s
        assert URLS[374]+'#sf-gift-examples' in page.links
        assert len(page.src)==len(before.src)
    print('PUBLIC',pid,'UTM' if suffix else 'clean',re.search('<title[^>]*>(.*?)</title>',s,re.S)[1], 'descriptions',len(page.descriptions), 'photos',len(page.src), 'click events',s.count('affiliate_click'))

def run(apply):
    queue=[]
    for pid in URLS:
        obj=wp(pid)
        old=obj['content']['raw']
        before=public(pid)[1]
        try:
            new=patch(pid,old)
            validate(pid,old,new)
        except Exception:
            print('Preflight failed',pid, 'buttons',old.count('sf-marketplace-buttons'),'blocks',old.count('<!-- wp:'),'examples',old.count('重複を避けるための聞き方'))
            if pid==805: print('Home link markup',re.findall(r'<a [^>]*href="[^"]*/articles/"[^>]*>[^<]{1,60}</a>',old))
            raise
        print('PREFLIGHT',pid,'lengths',len(old),len(new),'original images',len(Page(old).src),'changed',old!=new)
        queue.append((pid,obj,old,new,before))
    if not apply: return
    written=[]
    try:
        for pid,obj,old,new,before in queue:
            if new==old: continue
            current=wp(pid)
            assert current['modified_gmt']==obj['modified_gmt'] and current['content']['raw']==old
            written.append((pid,old,new))
            result=wp(pid,new)
            assert result['content']['raw']==new, ('editor normalized source',pid)
            for key in ('slug','featured_media','title','status','link'):
                assert result[key]==obj[key],(pid,key)
            print('SAVED',pid,result['modified_gmt'])
        for pid,obj,old,new,before in queue:
            check_live(pid,before,'?utm_source=x&utm_medium=social&utm_campaign='+('profile' if pid==805 else 'goods'))
    except Exception:
        for pid,old,new in reversed(written):
            try:
                now=wp(pid)['content']['raw']
                if now==new:
                    assert wp(pid,old)['content']['raw']==old
                    print('RESTORED',pid)
                elif now!=old:
                    print('REVIEW changed source',pid)
            except Exception:
                print('REVIEW restore error',pid)
        raise
    for pid,obj,old,new,before in queue:
        for n in range(3):
            try:
                check_live(pid,before,'')
                break
            except Exception:
                if n==2: raise
                time.sleep(4)

if __name__=='__main__':
    run(sys.argv[1:]==['--apply'])
