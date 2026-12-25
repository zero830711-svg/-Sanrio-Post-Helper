"""Read public, attributable Chiikawa sources. No logins, search-engine scraping or paid AI."""
import concurrent.futures as cf
import datetime as dt
import json
import re
import sys
from pathlib import Path
from urllib.parse import urljoin, urlsplit, quote, urlunsplit
from urllib.request import Request, urlopen
from lxml import html

# Publisher, region, public URL, parser; manual sources never manufacture candidates.
SOURCES = [
    ('tw0','0% TAIPEI','TW','https://linktr.ee/0percent.taipei','linktree'),
    ('huashan','華山1914','TW','https://www.huashan1914.com/exhibition','huashan'),
    ('skm','新光三越','TW','https://www.skm.com.tw/page/2026chiikawa','manual'),
    ('yz_tw','9090／YZ STORE','TW','https://yz-store.com/zh-hant/pages/9090-chiikawa-taiwan','yz'),
    ('popcon','Popcon D Play','KR','https://www.popcondplay.com/ip/news/7','popcon'),
    ('daewon','大元ショップ','KR','https://www.daewonshop.com/brand/34875535','manual'),
    ('olive','OLIVE YOUNG','KR','https://www.oliveyoung.co.kr/','manual'),
    ('everland','Everland','KR','https://web.everland.com/pick/2026/holiday-wish/index.html','everland'),
    ('cn_official','中国ちいかわ公式Weibo','CN','https://www.sina.cn/media/7963282024','sina'),
    ('miniso','MINISO 名創優品','CN','https://www.sina.cn/media/2205447082','sina'),
    ('alifish','阿里魚','CN','https://www.sina.cn/media/6068919995','sina'),
    ('calbee','Calbee中国','CN','https://www.sina.cn/media/5963412851','sina'),
    ('hk_shop','CHIIKAWA SHOP 香港','HK','https://www.instagram.com/chiikawa.shop.hk/','manual'),
    ('yz_hk','9090／YZ STORE 香港','HK','https://yz-store.com/zh-hant/pages/9090-chiikawa','yz_hk'),
    ('moko','MOKO 新世紀廣場','HK','https://www.moko.com.hk/happenings/','moko'),
    ('hk711','7-Eleven香港','HK','https://www.7-eleven.com.hk/zh-hant/search?keyword=CHIIKAWA&page=1','manual'),
    ('octopus','八達通（Octopus）','HK','https://www.octopus.com.hk/tc/corporate/media/press-releases/index.html','manual'),
]
REGION={'TW':'台湾','KR':'韓国','CN':'中国','HK':'香港'}
SINA_AUTHORS={'cn_official':'chiikawa吉伊卡哇官方微博','miniso':'名创优品','alifish':'阿里鱼','calbee':'卡乐比Calbee'}
MATCH=re.compile(r'chiikawa|吉伊卡哇|吉伊卡娃|ちいかわ|치이카와|먼작귀',re.I)
EVENT=re.compile(r'快[闪閃]|开业|開業|展览|展覽|診所|클리닉|팝업|入場|预约|預約|活動|活动|상영회|축제|프레임',re.I)
PRODUCT=re.compile(r'上新|新品|上架|开售|開賣|发售|發售|售卖|販售|再販|补货|補貨|周边|周邊|联名|聯名|挂件|吊飾|限定|礼盒|礼包|굿즈|출시|입고|증정|상품|콜라보',re.I)
# Exclude greetings, follower campaigns/results, and lookbacks unless a concrete new offer is announced.
SKIP=re.compile(r'京都锦店|京都錦店|开业实拍|開業實拍|开业视频|開業影片|开业首日|视频回顾|一键播放|抽奖结果|中奖名单|动态壁纸|圣诞树|聖誕樹|转发抽奖|抽取\d+位|恭喜@|불량 상품 교환',re.I)
PHOTO_HOSTS={'cdn.popcondplay.com','files.huashan1914.com','yz-store.com','web.everland.com','www.moko.com.hk','img.skmbuy.com.tw'}
def norm(s): return ' '.join(str(s or '').replace('\u200b','').split())
def today(): return dt.datetime.now(dt.timezone(dt.timedelta(hours=9))).date()
def as_day(s):
    m=re.search(r'(20\d\d)[.年년/-]\s*(\d{1,2})[.月월/-]\s*(\d{1,2})',s)
    if not m:return ''
    try:return dt.date(*map(int,m.groups())).isoformat()
    except ValueError:return ''
def resolve(base,href):
    u=urljoin(base,href or ''); p=urlsplit(u)
    if p.scheme!='https' or not p.hostname or p.username or p.password or p.port:return ''
    return urlunsplit((p.scheme,p.netloc,quote(p.path,safe='/%:@+!$&\'()*,-._~'),p.query,''))
def fetch(url):
    req=Request(url,headers={'User-Agent':'SanrioPostHelper/1.0 (public official news collector)'})
    with urlopen(req,timeout=18) as r:
        if r.status!=200 or 'login' in urlsplit(r.url).path.lower():raise ValueError('page unavailable')
        raw=r.read(3_000_001)
        if len(raw)>3_000_000:raise ValueError('page too large')
        if not ('html' in r.headers.get('Content-Type','').lower()):raise ValueError('not HTML')
        return html.fromstring(raw.decode('utf-8','replace'))
def photos(base,urls,limit=12):
    out=[]
    for raw in urls:
        if re.match(r'^http://wx[1-4]\.sinaimg\.cn/',raw):raw='https://'+raw[7:]
        u=resolve(base,raw)
        if not u:continue
        p=urlsplit(u)
        if not (p.hostname in PHOTO_HOSTS or re.fullmatch(r'wx[1-4]\.sinaimg\.cn',p.hostname or '')):continue
        if not re.search(r'\.(?:jpg|jpeg|png|webp)$',p.path,re.I):continue
        if u not in out:out.append(u)
    return out[:limit]

# Conservative exact-phrase Japanese headings; no inferred release date or stock.
def jp_title(text):
    if '吉伊卡哇面包店' in text or '吉伊卡哇麵包店' in text:return 'ちいかわベーカリーの開店案内'
    if '爱玛元宇宙Oi' in text and '淡奶黄油黄' in text:return '愛瑪 × ちいかわ 電動バイクの新色'
    if '第三弹' in text and '礼盒' in text:return 'Calbee × ちいかわ 第3弾 ギフトセット'
    if ('第三弹' in text or '卡乐比' in text) and ('周边' in text or '周邊' in text):return 'Calbee × ちいかわ 第3弾 グッズ'
    if '卡乐比' in text and '第三弹' in text:return 'Calbee × ちいかわ 第3弾'
    if '羊年限定' in text and '星梦咩咩' in text:return 'ちいかわ 羊年限定「星夢咩咩」シリーズ'
    if '松弛蓝调' in text:return 'MINISO × ちいかわ「松弛ブルー」シリーズ'
    if '礼物奇遇' in text and '蓝白物语' in text:return 'MINISO × ちいかわ 冬のギフト＆ブルーホワイトシリーズ'
    if '白鹅潭旗舰店' in text:return 'ちいかわ 広州白鵝潭公式ショップ'
    if '吉伊卡哇诊所' in text:
        areas=('上海・深圳' if '上海' in text and '深圳' in text else '上海' if '上海' in text else '深圳' if '深圳' in text else '')
        suffix=' 第2弾予約案内' if '第二弹' in text and '预约' in text else ' 入場予約案内' if '预约' in text else ' ポップアップ'
        return 'ちいかわ診所'+(' '+areas if areas else '')+suffix
    if '吉伊卡哇拉面店' in text:return 'ちいかわラーメン店'
    if '포토그레이' in text and '프레임' in text:return 'ちいかわ × PHOTO GRAY 限定フォトフレーム'
    if '팝콘통' in text and '상영회' in text:return '映画ちいかわ 上映会の特典案内'
    return ''
def item(src,url,original,kind,*,title='',date='',facts=None,schedule='',images=(),key=''):
    original=norm(original).split('#')[0][:75].strip()
    if not original or not url or not MATCH.search(original):return None
    return {'url':url,'title':title or jp_title(original) or original,'originalTitle':original,'kind':kind,
            'date':date,'dateFacts':facts or {},'schedule':schedule,'images':list(images),'photoState':'listed' if images else 'none','sourceId':src[0],
            'source':src[1],'region':src[2],'verification':'official','identity':key or url,
            'needsTranslation':not bool(title or jp_title(original))}
def short_original(t):
    # Use the publisher-provided first heading, not full promotional prose.
    t=t.split('#')[0].strip()
    if '｜' in t:return t.split('  ')[0].split('\n')[0][:75]
    return t.split('  ')[0].split('\n')[0][:75]
# Facts are short translations of explicit source statements, never guessed from photos.
DETAIL_KINDS={'contents','price','store','availability','entry','limit','hours','date','location','notice'}
def fact(row,kind,text):
    text=norm(text)
    if kind not in DETAIL_KINDS or not text or len(text)>100:return
    facts=row.setdefault('details',[])
    for prefix in ('新春ポテチBOX：','えんどう豆スナック：'):
        if text.startswith(prefix):
            old=next((v for v in facts if v['kind']==kind and v['text'].startswith(prefix)),None)
            if old:
                if len(old['text'])>=len(text):return
                old['text']=text;return
    v={'kind':kind,'text':text}
    if v not in facts and len(facts)<10:facts.append(v)

def clean_source_text(raw):
    # Hashtags may be interspersed with the actual release details.
    return norm(re.sub(r'https?://\S+',' ',re.sub(r'#[^#\n]{1,80}#',' ',raw or '')))

def source_time(row,text):
    match=re.search(r'(?:营业时间|營業時間)\s*[:：]?\s*((?:[01]?\d|2[0-3]):[0-5]\d)\s*[-–—～~至到]\s*((?:[01]?\d|2[0-3]):[0-5]\d)',text)
    if match:fact(row,'hours','営業時間：'+match[1]+'〜'+match[2]+'（現地時間）')

def enrich_sina(row,raw):
    t=clean_source_text(raw)
    if not MATCH.search(t):return
    key=row.get('identity','')
    # Match exact product phrases and associated quantities, not isolated numbers.
    if key=='CN:calbee-third-gift':
        chip='贺春薯片礼盒' in t and re.search(r'7\s*口味\s*10\s*件零食',t)
        chip_gift='贺春薯片礼盒' in t and re.search(r'赠\s*CHIIKAWA\s*零食收纳袋\s*[*×x]\s*1',t,re.I)
        if chip or chip_gift:
            fact(row,'contents','新春ポテチBOX：'+('7味・10点' if chip else '')+('＋収納バッグ1点付き' if chip_gift and chip else '収納バッグ1点付き' if chip_gift else ''))
        pea='混合口味豌豆脆礼包' in t and '2种口味' in t
        pea_gift='混合口味豌豆脆礼包' in t and re.search(r'赠\s*CHIIKAWA\s*贴纸\s*[*×x]\s*1',t,re.I)
        if pea or pea_gift:
            fact(row,'contents','えんどう豆スナック：'+('2種の味' if pea else '')+('＋ステッカー1点付き' if pea_gift and pea else 'ステッカー1点付き' if pea_gift else ''))
        if '天猫超市' in t and '首发上线' in t:fact(row,'store','販売先：天猫超市（Tmallスーパー）先行販売案内')
        # The official post has no price. Never infer from the gift contents.
    elif key=='CN:calbee-third-goods':
        names=[('薯片贴纸','ポテトチップスステッカー'),('零食餐盘','お菓子用プレート'),('亚克力摇摇乐挂件','シャカシャカアクリルチャーム'),('可折叠零食收纳袋','折りたたみ収納バッグ')]
        found=[jp for cn,jp in names if cn in t]
        if found:fact(row,'contents','ラインナップ：'+'・'.join(found))
        if '官方商城陆续上线' in t:fact(row,'store','Calbee公式ショップで順次掲載')
    elif key=='CN:sheep-series':
        if '毛绒挂件（吉伊卡哇、哈奇喵、乌萨奇）' in t:fact(row,'contents','ぬいぐるみマスコット：ちいかわ・ハチワレ・うさぎ')
        names=[('毛绒托特包','ぬいぐるみ風トートバッグ'),('星型靠枕','星形クッション'),('系列水杯','カップ')]
        found=[jp for cn,jp in names if cn in t]
        if found:fact(row,'contents','ほか：'+'・'.join(found))
    elif key=='CN:shanghai-bakery-opening':
        if '上海新天地' in t:fact(row,'location','上海・新天地')
        if '马当路159号' in t:fact(row,'location','所在地：上海新天地 馬当路159号')
        if re.search(r'面包产品[、，]\s*毛绒产品[，,]\s*每人每款限购2个',t):fact(row,'limit','パン・ぬいぐるみは1人各種2個まで')
        if '库存以店内实际为准' in t:fact(row,'notice','在庫は店頭の状況による')
        source_time(row,t)
    elif key=='CN:shanghai-ramen-open':
        x=re.search(r'正式营业时间\s*[:：]\s*(20\d{2}年\d{1,2}月\d{1,2}日)起',t)
        if x and as_day(x[1]):row['dateFacts']['event_start']=as_day(x[1]);fact(row,'date','正式営業開始：'+as_day(x[1]).replace('-','/'))
        x=re.search(r'正式营业预约开放时间\s*[:：]\s*(20\d{2}年\d{1,2}月\d{1,2}日)\s*((?:[01]\d|2[0-3]):[0-5]\d)',t)
        if x and as_day(x[1]):row['dateFacts']['reservation']=as_day(x[1]);fact(row,'entry','予約受付開始：'+as_day(x[1]).replace('-','/')+' '+x[2]+'（中国時間）')
        if '色拉酱的时光门' in t:fact(row,'entry','予約窓口：「色拉酱的时光门」')
        if '菜品&周边已上新' in t:fact(row,'contents','新メニュー・グッズの案内あり')
    elif key=='CN:guangzhou-baie-shop':
        if '广东限定' in t and '掂掂醒狮' in t and '毛绒' in t:fact(row,'contents','広東限定・獅子舞モチーフのぬいぐるみシリーズ')
        if '12月21日起无需预约' in t:fact(row,'entry','12/21から予約不要との公式案内')
        if '白鹅潭万象城鹅潭坊阅文斋' in t:fact(row,'location','広州 白鵝潭万象城・鵝潭坊 閲文斎')
        source_time(row,t)
    if '爱玛元宇宙Oi' in t and '淡奶黄油黄' in t:
        fact(row,'contents','新色：淡いバターイエロー')
        if all(x in t for x in ('吉伊卡哇','哈奇喵','乌萨奇')):fact(row,'contents','ちいかわ・ハチワレ・うさぎのデザイン')
    if row['sourceId']=='miniso':
        if '松弛蓝调' in t and '11月20日' in t and 'MINISO SPACE' in t and '发售' in t:fact(row,'date','11/20：MINISO SPACE・LAND等で発売の案内')
        if '11月23日' in t and '全渠道开售' in t:fact(row,'date','11/23：全チャネル販売開始の案内')
        if '礼物奇遇' in t and '11月13日' in t and '线下门店' in t:fact(row,'date','11/13：実店舗で順次展開の案内')
        if '11月20日' in t and '线上渠道开售' in t:fact(row,'date','11/20：オンライン販売開始の案内')
        if '到货情况以门店公示为准' in t:fact(row,'notice','入荷状況は各店舗の案内を確認')
    if '吉伊卡哇诊所' in t and ('阿里鱼IP俱乐部' in t and '预约' in t):fact(row,'entry','予約：阿里魚IPクラブの公式案内を確認')
    # Prices only when an explicit price label and single currency amount appear.
    # Never treat spending thresholds, gifts, store minimums, or unlabeled numbers as product prices.
    prices=re.findall(r'(?:售价|零售价|商品价格|售價|商品價格)\s*[:：]\s*(\d+(?:\.\d{1,2})?)\s*(?:元|人民币|人民幣)(?![起及以上])',t)
    if len(prices)==1 and not re.search(r'满\s*\d|消費滿|消费满|起售|起价|起價',t):fact(row,'price','公式記載価格：'+prices[0]+'元（CNY）')

def yz_gallery(row,root):
    if not row:return
    nodes=root.xpath('//img[contains(@src,"Chiikawa_Item_List2") and string-length(@alt)>0]|//img[contains(@alt,"第二彈")]')
    images=photos(row['url'],[i.get('src','') for i in nodes],limit=20)
    row['images']=images
    row['photoState']='listed' if images else 'none'
    roles={}
    for i in nodes:
        u=photos(row['url'],[i.get('src','')])
        if not u or u[0] not in images:continue
        alt=norm(i.get('alt',''))
        if 'Chiikawa_Item_List2' in i.get('src','') and alt:
            roles[u[0]]='character' if re.search(r'mascot|character|charm|stickers|badge|cushion',alt,re.I) else 'product'
        elif '第二彈' in alt:roles[u[0]]='hero'
    row['photoRoles']=roles

def yz_details(row,root,fields=None):
    if not row:return
    yz_gallery(row,root)
    if row['sourceId']=='yz_tw':
        doc=norm(root.text_content())
        fields=fields or {}
        if '全日程事前報名制' in fields.get('入場方式','') and 'LINE事前報名制' in doc:
            fact(row,'entry','入場：全日程LINE事前申込制（抽選・先着）')
        if '第2階段（先到先得）' in doc and '12/17' in doc and '額滿即止' in doc:
            fact(row,'entry','先着受付は12/17から、定員に達し次第終了との案内')
        opening=fields.get('開賣時間','')
        if as_day(opening):
            fact(row,'date','公式オンライン販売開始：'+as_day(opening).replace('-','/')+'（台湾時間）')
            row['dateFacts']['release']=as_day(opening)
        if '全品項接單預購' in fields.get('販售方式',''):fact(row,'availability','公式オンライン：グッズは受注予約')
        if 'YZ STORE' in fields.get('販售網站',''):fact(row,'store','公式オンライン：YZ STORE')
        if '每人合計限購4個' in doc and '同款限購1個' in doc:fact(row,'limit','マスコット2シリーズ計8種から1人合計4点・同種1点まで')
        # Price only from the exact Taiwan product card in TWD, never copy Japan pricing to HK.
        matched=[]
        for i in root.xpath('//img[contains(@src,"Chiikawa_Item_List2") and contains(@alt,"Mascot Keychain")]'):
            alt=norm(i.get('alt',''))
            card=norm(i.getparent().getparent().text_content())
            price=re.search(r'NT\$([\d,]+)（含稅）',card)
            if price and alt in ('Gal Roomwear NINETY Mascot Keychain','Gal NINETY Mascot Keychain'):matched.append((alt,price[1]))
        if len(set(matched))==2 and len({p for _,p in matched})==1:fact(row,'price','マスコットキーチェーン2シリーズ：各NT$'+matched[0][1]+'（税込・台湾掲載価格）')
    elif row['sourceId']=='yz_hk':
        fact(row,'notice','香港会場の価格・取扱品は現地公式案内を確認')
    product_alts=' '.join(root.xpath('//img[contains(@src,"Chiikawa_Item_List2")]/@alt'))
    if 'Mascot Keychain' in product_alts and 'Mascot Backpack' in product_alts:
        fact(row,'contents','公式コラボ商品：マスコットキーチェーン・バッグなど')
    if 'Zip Hoodie' in product_alts and 'Sweater' in product_alts:fact(row,'contents','公式コラボ商品：パーカー・セーターなど')
    if row['sourceId']=='yz_hk':fact(row,'entry','香港会場の取扱商品・入場方法は現地公式案内を確認')

def enrich_popcon(row,doc):
    cards=doc.xpath('//*[contains(@class,"ip-container__detail__contents")]')
    if not cards:return
    t=norm(cards[0].text_content())
    if not MATCH.search(t):return
    # Publication date in the article header, distinct from event timing.
    header=re.search(r'치이카와\(먼작귀\)\s*(20\d{2}\.\d{1,2}\.\d{1,2})',t)
    if header and as_day(header[1]):row['date']=as_day(header[1]);row['schedule']='公式発表：'+row['date'].replace('-','/')
    if '포토그레이' in t and '프레임' in t:
        if '에버랜드' in t and '캐리비안 베이' in t:fact(row,'contents','エバーランド＆カリビアンベイ限定フォトフレーム')
        m=re.search(r'운영일정\s*(\d{2})\.(\d{2})\.(\d{2})\s*[~〜～]\s*(\d{2})\.(\d{2})\.(\d{2})',t)
        if m:
            try:
                a=dt.date(2000+int(m[1]),int(m[2]),int(m[3])).isoformat();b=dt.date(2000+int(m[4]),int(m[5]),int(m[6])).isoformat()
                if a<=b:fact(row,'date','カリビアンベイ実施期間：'+a.replace('-','/')+'〜'+b.replace('-','/'))
            except ValueError:pass
        if '파크 운영시간 내 상시 운영' in t:fact(row,'hours','パーク営業時間内に実施')
    if '팝콘통' in t and '컵홀더' in t and '증정' in t:fact(row,'contents','上映会特典：ポップコーン容器・カップホルダー（条件は公式案内）')


def parse_sina(src,root):
    rows=[]; feed=root.xpath('//a[contains(concat(" ",normalize-space(@class)," ")," post-link ")]')
    if not feed:raise ValueError('official feed layout unavailable')
    if not any(norm(a.xpath('string(.//*[contains(@class,"uname")])'))==SINA_AUTHORS[src[0]] for a in feed):raise ValueError('publisher mismatch')
    for a in feed:
        if norm(a.xpath('string(.//*[contains(@class,"uname")])'))!=SINA_AUTHORS[src[0]]:continue
        raw=a.xpath('string(.//*[contains(@class,"post-text")])').strip(); t=norm(raw.split('#')[0]); date=as_day(a.xpath('string(.//*[contains(@class,"time")])'))
        if not date or dt.date.fromisoformat(date)<today()-dt.timedelta(days=45) or not MATCH.search(t) or SKIP.search(t) or not (PRODUCT.search(t) or EVENT.search(t)):continue
        href=a.get('href','')
        if not re.fullmatch(r'/news/detail/\d+\.html',href):continue
        url=resolve(src[3],href); original=short_original(raw)
        if not MATCH.search(original): original='CHIIKAWA '+original
        kind='event' if EVENT.search(t) else 'goods'
        title=jp_title(t); key=''
        # Merge the official operator's duplicate same-event notices, without conflating distinct goods.
        if '吉伊卡哇面包店' in t and ('开业' in t or '正式营业' in t):
            key='CN:shanghai-bakery-opening';title='上海ちいかわベーカリーの開店案内';kind='event'
        if '卡乐比' in t and '第三弹' in t and '礼盒' in t:key='CN:calbee-third-gift';title='Calbee × ちいかわ 第3弾 ギフトセット'
        if '卡乐比' in t and '周边' in t and not key:key='CN:calbee-third-goods';title='Calbee × ちいかわ 第3弾 グッズ'
        if '白鹅潭旗舰店' in t and ('开业' in t or '无需预约' in t or '店内抢先看' in t):key='CN:guangzhou-baie-shop';title='ちいかわ 広州白鵝潭公式ショップ'
        if '羊年限定' in t and '星梦咩咩' in t:key='CN:sheep-series'
        if '吉伊卡哇拉面店' in t and ('正式营业' in t or '菜品' in t):key='CN:shanghai-ramen-open'
        if re.search(r'12月19日[-–至~～]20日',t) and date.startswith('2026-12') and today().isoformat()>'2026-12-20':continue
        schedule='公式発表：'+date.replace('-','/')
        facts={}
        if '爱玛元宇宙Oi' in t and '淡奶黄油黄' in t and '12月25日全网上架' in t and date=='2026-12-25':
            schedule='新色のオンライン掲載：2026/12/25（中国）';facts={'release':'2026-12-25'}
        if key=='CN:shanghai-bakery-opening' and date=='2026-12-24':
            schedule='12/24 開店の公式告知（上海新天地）';facts={'event_start':date}
        row=item(src,url,original,kind,title=title,date=date,schedule=schedule,facts=facts,key=key)
        if row:
            enrich_sina(row,raw)
            rows.append(row)
        if len(rows)>=10:break
    return rows
def parse_popcon(src,root):
    links=root.xpath('//a[contains(@href,"/ip/news/view/")][.//p[contains(@class,"t1")]]')
    if not links:raise ValueError('news list layout unavailable')
    rows=[]
    for a in links:
        original=norm(a.xpath('string(.//p[contains(@class,"t1")])'))
        if not MATCH.search(original) or SKIP.search(original) or not (PRODUCT.search(original) or EVENT.search(original)):continue
        href=a.get('href','')
        if not re.fullmatch(r'/ip/news/view/\d+',href):continue
        month=norm(a.xpath('string(.//*[contains(@class,"month")])'));day=norm(a.xpath('string(.//*[contains(@class,"day")])'))
        # List only has month/day, so don't infer a year or launch date.
        row=item(src,resolve(src[3],href),original,'event' if EVENT.search(original) else 'goods',
                 schedule='公式掲載：'+month+day+'（年・開催日は元ページ確認）')
        if row:rows.append(row)
    return rows
def parse_huashan(src,root):
    cards=root.xpath('//a[.//h3 and .//time]')
    if not cards:raise ValueError('exhibition list layout unavailable')
    out=[]
    for a in cards:
        original=norm(a.xpath('string(.//h3)'))
        if not MATCH.search(original):continue
        dates=re.findall(r'20\d{2}\.\d{2}\.\d{2}',norm(a.xpath('string(.//time)')))
        if len(dates)!=2:continue
        start,end=map(as_day,dates)
        if not start or not end or end<today().isoformat():continue
        img=[u.split('/https://',1)[-1] for u in a.xpath('.//img/@src') if '/https://' in u]
        img=['https://'+u for u in img]
        url=resolve(src[3],a.get('href'));title='ちいかわ診所 台湾・華山ポップアップ' if 'clinic' in original.lower() else ''
        key='TW:clinic-huashan:'+start
        row=item(src,url,original,'event',title=title,schedule=start.replace('-','/')+'〜'+end.replace('-','/'),facts={'event_start':start,'event_end':end},images=photos(src[3],img),key=key)
        if row:
            if '華山' in original and '中2館' in norm(a.text_content()):fact(row,'location','会場：華山1914 中2館（台湾・台北）')
            out.append(row)
    return out
def parse_linktree(src,root):
    out=[]
    for a in root.xpath('//a[@href]'):
        original=norm(a.text_content())
        if not MATCH.search(original):continue
        u=resolve(src[3],a.get('href'))
        if u=='https://event.abigart.app/obanyaki':
            row=item(src,u,original,'event',title='ちいかわ大判焼き 台湾・台北店 予約案内',schedule='公式予約ページ（受付条件は掲載元確認）')
            if row:out.append(row)
        # Other social links are only discovery; no date/stock inferred.
    if not root.xpath('//meta[contains(@content,"0% TAIPEI")]'):raise ValueError('official publisher page unavailable')
    return out
def parse_yz(src,root):
    rows=root.xpath('//*[contains(@class,"cc9090-online__row")]')
    if not rows:raise ValueError('official campaign layout unavailable')
    fields={norm(x.xpath('string(.//dt)')):norm(x.xpath('string(.//dd)')) for x in rows}
    day=as_day(fields.get('期間','')); endm=re.search(r'～\s*(\d{1,2})月(\d{1,2})日',fields.get('期間',''))
    if not day or not endm:return []
    try:end=dt.date(int(day[:4]),*map(int,endm.groups())).isoformat()
    except ValueError:return []
    if end<today().isoformat():return []
    event=item(src,src[3],'9090 × 吉伊卡哇 第二彈聯名系列','event',title='9090 × ちいかわ 第2弾 台湾ポップアップ',schedule=day.replace('-','/')+'〜'+end.replace('-','/')+'（台北 LaLaport 南港）',facts={'event_start':day,'event_end':end},images=photos(src[3],root.xpath('//img[contains(@alt,"第二彈") or contains(@src,"Chiikawa_Item_List2")]/@src')))
    yz_details(event,root,fields)
    return [event] if event else []
def parse_everland(src,root):
    alt=norm(root.xpath('string(//img[contains(@alt,"먼작귀")]/@alt)'))
    dates=re.findall(r'20\d{2}년\s*\d{1,2}월\s*\d{1,2}일',alt)
    if len(dates)!=2:raise ValueError('event dates unavailable')
    start,end=map(as_day,dates)
    if not start or not end or end<today().isoformat():return []
    row=item(src,src[3],'에버랜드 X 먼작귀 홀리데이 위시','event',title='エバーランド × ちいかわ 冬のコラボイベント',schedule=start.replace('-','/')+'〜'+end.replace('-','/'),date=as_day(root.xpath('string(//meta[@property="article:published_time"]/@content)')),facts={'event_start':start,'event_end':end},images=photos(src[3],root.xpath('//meta[@property="og:image"]/@content')))
    if row and '에버랜드' in alt:fact(row,'location','韓国・エバーランド')
    return [row] if row else []
def parse_yz_hk(src,root):
    matches=root.xpath('//div[contains(@class,"cc9090-venue")][./p[contains(@class,"cc9090-venue__name") and contains(text(),"MOKO")]]')
    if len(matches)!=1:raise ValueError('Hong Kong venue not confirmed')
    card=matches[0];raw=norm(card.xpath('string(./p[contains(@class,"cc9090-venue__date")])'))
    year=re.search(r'(20\d{2})年1月8日',root.text_content())
    dates=re.findall(r'(\d{1,2})/(\d{1,2})',raw)
    if not year or len(dates)!=2:raise ValueError('campaign year or venue date unavailable')
    start,end=(dt.date(int(year[1]),*map(int,v)).isoformat() for v in dates)
    if end<today().isoformat():return []
    row=item(src,src[3],'9090 × ちいかわ POPUP TOUR 香港','event',title='9090 × ちいかわ 第2弾 香港ポップアップ',schedule=start.replace('-','/')+'〜'+end.replace('-','/')+'（MOKO 1F）',facts={'event_start':start,'event_end':end},images=photos(src[3],root.xpath('//img[contains(@src,"Chiikawa_Item_List2")]/@src')))
    yz_details(row,root)
    return [row] if row else []
def parse_moko(src,root):
    # A listing without a verified relevant detail link is not an event.
    cards=root.xpath('//a[@href][.//h2 or .//h3 or .//h4]')
    if not cards:raise ValueError('event list layout unavailable')
    rows=[]
    for a in cards:
        original=norm(' '.join(a.xpath('.//h2/text()|.//h3/text()|.//h4/text()')))
        if not MATCH.search(original):continue
        url=resolve(src[3],a.get('href'))
        if not url or url==src[3] or urlsplit(url).netloc!=urlsplit(src[3]).netloc:continue
        row=item(src,url,original,'event',schedule='開催日時・条件は会場公式ページで確認')
        if row:rows.append(row)
    return rows[:8]
PARSERS={'sina':parse_sina,'popcon':parse_popcon,'huashan':parse_huashan,'linktree':parse_linktree,'yz':parse_yz,'everland':parse_everland,'moko':parse_moko,'yz_hk':parse_yz_hk}

def detail_photo(row,previous=()):
    try:
        doc=fetch(row['url'])
        if row['sourceId'] in SINA_AUTHORS:
            # Only images explicitly embedded in this exact official article.
            # Never infer a CDN variant, profile photo or another campaign image.
            articles=doc.xpath('//article[contains(@class,"article-content")]')
            if not articles:raise ValueError('official article layout unavailable')
            urls=doc.xpath('//article[contains(@class,"article-content")]//div[contains(@class,"image-grid")]//img/@src')
            text=' '.join(doc.xpath('//article[contains(@class,"article-content")]/p//text()'))
            enrich_sina(row,text)
        else:
            urls=doc.xpath('//img[contains(@src,"cdn.popcondplay.com/ip_news/")]/@src')
            enrich_popcon(row,doc)
        row['images']=photos(row['url'],urls)
        row['photoState']='listed' if row['images'] else 'none'
    except Exception:
        old=next((x for x in previous if x.get('sourceId')==row.get('sourceId') and x.get('url')==row.get('url') and x.get('identity')==row.get('identity') and x.get('verification')=='official'),None)
        if old:
            row['images']=photos(row['url'],old.get('images',[]))
            row['photoRoles']={u:r for u,r in old.get('photoRoles',{}).items() if u in row['images']}
        row['photoState']='stale' if row.get('images') else 'failed'
    return row

def collect(src,previous):
    key,name,region,url,parser=src
    status={'id':key,'name':name,'region':region,'url':url,'mode':'manual' if parser=='manual' else 'auto'}
    if parser=='manual':return status|{'state':'manual','count':0},[]
    try:
        rows=PARSERS[parser](src,fetch(url))
        if parser in ('sina','popcon'):
            with cf.ThreadPoolExecutor(max_workers=3) as pool: rows=list(pool.map(lambda row:detail_photo(row,previous),rows))
        return status|{'state':'ok','count':len(rows)},rows
    except Exception as exc:
        old=[r for r in previous if r.get('sourceId')==key]
        return status|{'state':'stale' if old else 'failed','count':len(old),'note':str(exc)[:100]},old
def merge(rows):
    result={}
    for r in rows:
        if not r:continue
        key=r['identity'];old=result.get(key)
        if not old or (bool(r.get('images')),r.get('date',''))>(bool(old.get('images')),old.get('date','')):result[key]=r
    return sorted(result.values(),key=lambda r:(r.get('date') or r.get('dateFacts',{}).get('event_start',''),r['url']),reverse=True)
def main():
    target=Path(sys.argv[1]);prev=json.loads(target.read_text()) if target.exists() else {}
    with cf.ThreadPoolExecutor(max_workers=6) as pool: collected=list(pool.map(lambda s:collect(s,prev.get('items',[])),SOURCES))
    statuses,rows=zip(*collected)
    result={'schema':1,'fetchedAt':dt.datetime.now(dt.timezone.utc).isoformat(),'sources':statuses,'items':merge([r for group in rows for r in group])}
    if not any(x['state']=='ok' for x in statuses):raise SystemExit('All automatic sources unavailable; kept previous snapshot')
    target.parent.mkdir(parents=True,exist_ok=True)
    temp=target.with_suffix('.tmp');temp.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');temp.replace(target)
    print('sources',[(x['id'],x['state'],x['count']) for x in statuses], 'unique',len(result['items']))
if __name__=='__main__':main()
