"""Public first-party Sanrio overseas feed; no login, paid API, or auto-post."""
import concurrent.futures as cf
import datetime as dt
import hashlib
import json
import re
import sys
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit, urljoin, quote
from urllib.request import Request, urlopen, HTTPRedirectHandler, build_opener
from lxml import html

SOURCES=[
 ('tw_sanrio','台湾サンリオ公式Instagram','TW','https://www.instagram.com/sanrio_tw/','manual'),
 ('tw711','台湾7-ELEVEN','TW','https://www.7-11.com.tw/special/article_new.aspx?item=Event_E034','tw711'),
 ('family','台湾FamilyMart','TW','https://www.family.com.tw/Marketing/zh/FreshFood/Product','manual'),
 ('easycard','悠遊カード','TW','https://www.easycard.com.tw/museum?keywords=%E4%B8%89%E9%BA%97%E9%B7%97&page=1','easycard'),
 ('huashan','華山1914','TW','https://www.huashan1914.com/exhibition','huashan'),
 ('vision','VISION TOY','TW','https://vision-toy.com/licensed-products.htm','vision'),
 ('shiern','廣億實業','TW','https://www.shiern-chiu.com/news/all/1','shiern'),
 ('kr_sanrio','Sanrio Korea公式Instagram','KR','https://www.instagram.com/sanrio_kr/','manual'),
 ('cj','OLIVE YOUNG／CJニュース','KR','https://cjnews.cj.net/?s=%EC%82%B0%EB%A6%AC%EC%98%A4','cj'),
 ('tmoney','T-money','KR','https://www.tmoney.co.kr/aeb/cmnctn/news/readNewsList.dev','tmoney'),
 ('daiso','DAISO韓国','KR','https://www.daisomall.co.kr/','manual'),
 ('daewon','大元ショップ','KR','https://www.daewonshop.com/','manual'),
 ('niceghost','NICEGHOSTCLUB公式','KR','https://niceghostclub.com/product/search.html?keyword=sanrio','niceghost'),
 ('toytron','TOYTRON公式','KR','https://www.toytronmall.co.kr/goods/goods_list.?cateCd=018010','toytron'),
 ('gs25','GS25','KR','https://gs25.gsretail.com/','manual'),
 ('cu','CU','KR','https://cu.bgfretail.com/','manual'),
 ('cn_sanrio','サンリオ中国公式','CN','https://www.sanrio.com.cn/','manual'),
 ('cn_weibo','サンリオ中国公式Weibo','CN','https://www.sina.cn/media/1797901553','sina'),
 ('miniso','MINISO 名創優品','CN','https://www.sina.cn/media/2205447082','sina'),
 ('toptoy','TOP TOYグローバル公式','CN','https://gotoptoy.com/collections/sanrio?sort_by=created-descending','toptoy'),
 ('popmart','POP MART','CN','https://www.popmart.com/','manual'),
 ('hk_sanrio','Sanrio Hong Kong','HK','https://www.sanrio.com.hk/tc/','manual'),
 ('giftgate','Sanrio Gift Gate','HK','https://www.sanriogiftgate.com.hk/en/','giftgate'),
 ('hk711','香港7-ELEVEN','HK','https://www.7-eleven.com.hk/zh/Promotions/collectible-programme','hk711'),
 ('octopus','八達通（Octopus）','HK','https://www.octopus.com.hk/tc/corporate/media/press-releases/index.html','manual'),
 ('kmb','九龍バス（KMB）','HK','https://www.kmb.hk/news.html','manual'),
]
SRC={s[0]:s for s in SOURCES}
AUTHORS={'cn_weibo':'HelloKitty_Sanrio官方','miniso':'名创优品'}
PHOTO_HOSTS={'www.easycard.com.tw','files.huashan1914.com','www.huashan1914.com','www.7-11.com.tw','www.7-eleven.com.hk','shoplineimg.com','gotoptoy.com','cdn.shopify.com','img.cjnews.cj.net','www.tmoney.co.kr','tmoney.co.kr','niceghostclub.cafe24.com','niceghostclub.com','godomall.speedycdn.net','vision-toy.com','www.vision-toy.com','www.shiern-chiu.com'}
MATCH=re.compile(r'三麗鷗|三丽鸥|sanrio|hello\s*kitty|hellokitty|美樂蒂|美乐蒂|酷洛米|庫洛米|大耳狗|布丁狗|帕恰狗|彼安諾|人魚漢頓|산리오|헬로키티|마이멜로디|리틀트윈스타|쿠로미|시나모롤|폼폼푸린|포차코|한교동|pochacco|kuromi|cinnamoroll|pompompurin|my melody|usahana|hangyodon|tuxedosam|keroppi|little twin stars',re.I)
PRODUCT=re.compile(r'新品|周边|周邊|联名|聯名|发售|發售|预售|預售|販售|盲盒|上市|开售|快閃|快闪|콜라보|컬래버|출시|팝업|굿즈',re.I)
SKIP=re.compile(r'恭喜@|抽奖结果|中奖名单|头像|生日快乐|同萌会|#三丽鸥Family#|抽奖平台|粉丝投稿|声明|视频回顾|活动回顾|CHIIKAWA|吉伊卡哇|치이카와',re.I)
def norm(v):return ' '.join(str(v or '').replace('\u200b','').split())
def today():return dt.datetime.now(dt.timezone(dt.timedelta(hours=9))).date()
def day(s):
 m=re.search(r'(20\d{2})[.年년/-]\s*(\d{1,2})[.月월/-]\s*(\d{1,2})',str(s))
 if m:
  try:return dt.date(*map(int,m.groups())).isoformat()
  except ValueError:pass
 return ''
def safe_url(base,raw,hosts=None):
 try:
  p=urlsplit(urljoin(base,raw or ''))
  if p.scheme!='https' or not p.hostname or p.username or p.password or p.port or (hosts and p.hostname not in hosts):return ''
  if re.search(r'(?:\.\.|%2e|%2f|%5c|\\\\)',p.path,re.I):return ''
  return urlunsplit((p.scheme,p.netloc,quote(p.path,safe='/%:@+!$&\'()*,-._~'),p.query,''))
 except ValueError:return ''
def image_urls(base,values,limit=31):
 out=[]
 for raw in values:
  # Same explicitly published Sina image, HTTPS transport only (no guessed sizes).
  if re.match(r'^http://wx[1-4]\.sinaimg\.cn/',raw):raw='https://'+raw[7:]
  u=safe_url(base,raw)
  if not u:continue
  p=urlsplit(u)
  if not (p.hostname in PHOTO_HOSTS or re.fullmatch(r'wx[1-4]\.sinaimg\.cn',p.hostname or '')):continue
  if not re.search(r'\.(?:jpe?g|png|webp)$',p.path,re.I):continue
  # Restrict Shopify and shopline to exact verified official storefront folders.
  if p.hostname=='cdn.shopify.com' and not p.path.startswith('/s/files/1/0657/8064/6038/'):continue
  if p.hostname=='shoplineimg.com' and not p.path.startswith('/5cc813ba527c4b0001a31e32/'):continue
  if p.hostname=='niceghostclub.cafe24.com' and not p.path.startswith('/product/'):continue
  if p.hostname=='niceghostclub.com' and not p.path.startswith(('/web/product/big/','/web/product/extra/')):continue
  if p.hostname=='godomall.speedycdn.net' and not re.match(r'^/3389a8ce9a60e19be9e9c1359129582d/goods/\d+/image/',p.path):continue
  if p.hostname in ('vision-toy.com','www.vision-toy.com') and not p.path.startswith('/Upload/'):continue
  if p.hostname=='www.shiern-chiu.com' and not p.path.startswith('/upload/images/'):continue
  if u not in out:out.append(u)
 return out[:limit]
class SameHost(HTTPRedirectHandler):
 def redirect_request(self,req,fp,code,msg,headers,newurl):
  if urlsplit(req.full_url).hostname!=urlsplit(newurl).hostname or urlsplit(newurl).scheme!='https':raise ValueError('redirect outside publisher')
  return super().redirect_request(req,fp,code,msg,headers,newurl)
OPENER=build_opener(SameHost)
def fetch_raw(url):
 with OPENER.open(Request(url,headers={'User-Agent':'SanrioPostHelper/1.0 (official public catalogue monitor)'}),timeout=17) as r:
  if r.status!=200 or 'login' in urlsplit(r.url).path.lower():raise ValueError('official page unavailable')
  b=r.read(3500001)
  if len(b)>3500000:raise ValueError('page too large')
  return b.decode('utf-8','replace')
def fetch(url):return html.fromstring(fetch_raw(url))
def cl(s):return 'contains(concat(" ",normalize-space(@class)," ")," '+s+' ")'
def txt(root,q):return norm(' '.join(root.xpath(q)))
def row(src,url,original,title='',kind='goods',date='',facts=None,details=(),images=(),identity='',translation=False,listing=False,manual=False):
 key,name,region,home,mode=src
 u=safe_url(home,url)
 if not u or urlsplit(u).hostname!=urlsplit(home).hostname or not original or not MATCH.search(original):return None
 identity=identity or u
 return {'identity':key+':'+hashlib.sha256(identity.encode()).hexdigest()[:24],'sourceId':key,'source':name,'region':region,'url':u,'originalTitle':norm(original)[:240],'title':norm(title or original)[:170],'kind':kind,'date':day(date),'dateFacts':{k:day(v) for k,v in (facts or {}).items() if day(v)},'details':[norm(x)[:160] for x in details if x][:8],'images':image_urls(u,images),'verification':'official','needsTranslation':bool(translation),'listing':bool(listing),'manualVerified':bool(manual)}
def japanese(s):
 for a,b in [('三麗鷗','サンリオ'),('三丽鸥','サンリオ'),('Hello Kitty','ハローキティ'),('HELLO KITTY','ハローキティ'),('美樂蒂','マイメロディ'),('美乐蒂','マイメロディ'),('酷洛米','クロミ'),('大耳狗','シナモロール'),('布丁狗','ポムポムプリン'),('帕恰狗','ポチャッコ'),('彼安諾','マイスウィートピアノ'),('人魚漢頓','ハンギョドン'),('悠遊卡','悠遊カード'),('玩伴變裝','お友だち変装'),('花卉手機掛繩','花柄スマホストラップ'),('小童台北捷運路網圖','子ども用 台北MRT路線図'),('造型','デザイン'),('SuperCard','SuperCard'),('Supercard','SuperCard')]:s=s.replace(a,b)
 return s
def easycard(src,doc):
 out=[]
 for card in doc.xpath('//*['+cl('item')+'][.//h3['+cl('title')+'] and .//h3['+cl('head')+']]'):
  name=txt(card,'.//h3['+cl('title')+']/text()')
  if not MATCH.search(name):continue
  raw=norm(card.text_content());release=re.search(r'發行日期[：:]\s*(20\d\d-\d\d-\d\d)',raw)
  price=re.search(r'售價[：:]每張新臺幣([\d,]+)元',raw)
  if not release:continue
  if (today()-dt.date.fromisoformat(release[1])).days>60:continue
  out.append(row(src,src[3],name,japanese(name),'goods',facts={'release':release[1]},details=['台湾掲載価格：NT$'+price[1] if price else '','販売先：公式ページに記載'],images=card.xpath('.//div['+cl('img')+']//img/@src'),identity=name,translation=bool(re.search(r'[變緣發體]',japanese(name)))))
 if not doc.xpath('//h3['+cl('title')+']'):raise ValueError('catalog layout unavailable')
 return out[:18]
def tw711(src,doc):
 out=[];tables=doc.xpath('//tr')
 for tr in tables:
  t=norm(tr.text_content());m=re.search(r'20\d{6}',t)
  if not m or not MATCH.search(t):continue
  raw=t[m.end():].split('商品DM')[0].strip();date=dt.datetime.strptime(m[0],'%Y%m%d').date().isoformat()
  if (today()-dt.date.fromisoformat(date)).days>40:continue
  out.append(row(src,src[3],raw,japanese(raw),'goods',date=date,identity=raw+'|'+date,translation=True,listing=True))
 if not any(re.search(r'20\d{6}',norm(x.text_content())) for x in tables):raise ValueError('商品表は公式ページで手動確認')
 return out[:20]
HUA_SEED='https://www.huashan1914.com/exhibition/%E4%B8%89%E9%BA%97%E9%B7%97%E9%96%A8%E8%9C%9C%E5%A5%BD%E6%99%82%E5%85%89%E5%BF%AB%E9%96%83%E5%BA%97'
def huashan(src,doc):
 links=[]
 for a in doc.xpath('//a[contains(@href,"/exhibition/")]'):
  if MATCH.search(norm(a.text_content())):
   u=safe_url(src[3],a.get('href'),{'www.huashan1914.com'})
   if u and u not in links:links.append(u)
 if today()<=dt.date(2027,3,1) and HUA_SEED not in links:links.append(HUA_SEED)
 out=[]
 for u in links[:8]:
  try:
   d=fetch(u);name=txt(d,'//h1/text()')
   if not MATCH.search(name):continue
   text=norm(d.text_content());m=re.search(r'(20\d{2})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日.{0,30}?至\s*(20\d{2})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日',text)
   facts={}
   if m:
    a=dt.date(*map(int,m.groups()[:3]));b=dt.date(*map(int,m.groups()[3:]));facts={'event_start':a.isoformat(),'event_end':b.isoformat()}
    if b<today():continue
   elif u==HUA_SEED:continue
   detail=[];title=japanese(name);translation=True
   if '三麗鷗閨蜜好時光' in name and all(x in text for x in ('美樂蒂','酷洛米','彼安諾','彼安諾炸雞')):
    title='マイメロ・クロミ・ピアノ レトロポップアップ（台北）';translation=False
    detail=huashan_details(text,['会場：台北 華山1914','ピアノのフライドチキン風ぬいぐるみチャーム、マイメロのハンバーガーなど'])
   out.append(row(src,u,name,title,'event',facts=facts,details=detail,images=d.xpath('//meta[@property="og:image"]/@content'),translation=translation))
  except Exception:continue
 if not doc.xpath('//a[contains(@href,"/exhibition/")]'):raise ValueError('exhibition list unavailable')
 return out
# Source-specific facts are gated by the exact publisher text; product-series
# themes must not imply an unconfirmed product type, launch date, or stock.
FREEPLUS_PREVIEW='https://www.sina.cn/news/detail/5371769490769829.html'
def sina_details(r,t):
 t=norm(t);title=r['title'];details=list(r.get('details',[]))
 def add(value):
  if value not in details:details.append(value)
 # The secondary preview was checked on 2026-12-26 against the verified
 # freeplus brand account (12/2), which explicitly announced this collaboration.
 # Apply it only to this exact Sanrio China post with matching brand/subject.
 if r['sourceId']=='cn_weibo' and r.get('url')=='https://www.sina.cn/news/detail/5379261005565356.html' and all(x in t for x in ('芙丽芳丝','Hello Kitty','联名','净卸')):
  add('クレンジングをテーマにしたハローキティとのコラボ')
  add('ブランド公式の12/2予告：洗顔・メイク落とし関連、化粧水・乳液セット')
  r['detailSources']=[{'label':'freeplus中国公式（12/2の予告）','url':FREEPLUS_PREVIEW}]
 elif title=='サンリオ「咕咕布」バルーンパーティー フェルトバッジ' and all(x in t for x in ('咕咕布','不织布','徽章or挂件随意切换')):
  add('不織布のバッジ・チャームの2WAY仕様')
  if 'DIY体验' in t:add('不織布の質感を楽しむDIYシリーズ')
  if '即将上线' in t:add('公式は登場予定と案内（発売日・価格は未確認）')
 elif title=='サンリオ チェリーチョコレートシリーズ' and all(x in t for x in ('新品上市','樱桃巧克力系列')):
  add('チェリーとチョコレートをテーマにしたシリーズ')
 elif title=='サンリオ「ふんわり洋装」シリーズ' and all(x in t for x in ('新品上市','绵绵洋装系列','裙摆')):
  add('スイートな洋装をテーマにしたシリーズ')
 elif title=='サンリオ「小さなキューピッド」シリーズ' and all(x in t for x in ('新品上市','小爱神系列','初雪')):
  add('初雪をモチーフにしたシリーズ')
 elif title=='サンリオ くまクッキーシリーズ' and all(x in t for x in ('新品上市','小熊曲奇系列','烘焙')):
  add('くまクッキー・お菓子作りをテーマにしたシリーズ')
 elif title=='サンリオ スキーシリーズ第2弾' and all(x in t for x in ('新品上市','滑雪系列第二弹','滑雪板')):
  add('スキーをテーマにした第2弾')
 elif title=='上海 Sanrio characters Cafe 冬季限定メニュー' and all(x in t for x in ('Sanrio characters Cafe','冬日约会')):
  # More specific than the original abbreviated menu translation.
  if all(x in t for x in ('圣诞土豆泥配烤鸡腿','圣诞抹茶绵绵冰','圣诞花环草莓拿铁')):
   details=[x for x in details if x!='ローストチキン・抹茶かき氷・いちごラテ']
   add('ローストチキンレッグ＆マッシュポテト、抹茶かき氷、いちごラテ')
  if all(x in t for x in ('购买活动任意餐饮','限定明信片一张','数量有限','赠完即止')):
   add('対象メニュー購入で限定ポストカード1枚（なくなり次第終了、配布状況未確認）')
 r['details']=details[:8]

def toptoy_details(d):
 # Shopify .js returns exact product variants but currency and stock may vary.
 # Only state the published unit/variant label, never an inferred price/stock.
 titles={norm(v.get('title','')).upper() for v in d.get('variants',[]) if isinstance(v,dict)}
 result=[]
 if 'ONE BOX (RANDOM)' in titles:result.append('公式掲載販売単位：ランダム1箱')
 for v in sorted(titles):
  m=re.fullmatch(r'SET OF (\d{1,2}) BOXES\s*\(NON-REPEAT\)',v)
  if m and 2<=int(m[1])<=20:result.append(f'重複なしの{m[1]}箱セットも公式掲載')
 if 'ONE BOX (1 PAIR)' in titles:result.append('公式掲載販売単位：1箱・1ペア')
 if {'GOOD FORTUNE KNOCK-KNOCK','LUCKY KNOCK-KNOCK'} <= titles:result.append('2種類のデザイン（Good Fortune／Lucky）を公式掲載')
 return result

def hk711_details(t,details):
 # Different conditions apply to different items; retain the product name,
 # dates, required stamps and same-currency amount together.
 t=norm(t);out=list(details)
 if all(x in t for x in ('7款獨家Sanrio characters 復古掌上電子遊戲機','黑白螢幕','專用掛帶')):
  out.append('レトロ携帯ゲーム機全7種（モノクロ画面・専用ストラップ付き）')
 if all(x in t for x in ('心願留言錄音機','一鍵錄音功能','變聲功能','四大人氣角色')):
  out.append('録音機4種：ワンタッチ録音・ボイスチェンジ機能')
 if all(x in t for x in ('由2026年12月23日早上7時起至2027年1月1日止','6張電子/實體印花加 $150','隨機換購 2件')):
  out.append('ゲーム機：12/23〜1/1、電子または紙スタンプ6枚＋HK$150でランダム2点交換')
 if all(x in t for x in ('心願留言錄音機','由2026年12月3日早上7時起至2027年1月1日止','4張電子印花加 $68','隨機換購 1件')):
  out.append('録音機：12/3〜1/1、電子スタンプ4枚＋HK$68でランダム1点交換')
 if all(x in t for x in ('電子及實體印花派發日期：即日起至2026年12月29日止','單次購物滿$20','其後每 $10')):
  out.append('スタンプ配布は12/29まで、1会計HK$20で1枚・以降HK$10ごとに1枚（対象条件あり）')
 return out[:8]

def huashan_details(t,details):
 t=norm(t);out=list(details)
 if all(x in t for x in ('酷洛米與美樂蒂午睡抱枕','限定酷洛米、美樂蒂、彼安諾絨毛環保袋吊飾')):
  out.append('クロミ＆マイメロのお昼寝クッション、3キャラのエコバッグ付きチャーム')
 if all(x in t for x in ('公仔鍵帽盲盒','前 3 週','NT$ 590')):
  out.append('フィギュアキーキャップのブラインドボックス：初日から3週間の早期価格NT$590')
 if all(x in t for x in ('店內消費滿 NT$ 900','隨機獲贈','限定三麗鷗角色金屬吊飾','送完為止')):
  out.append('店内NT$900以上購入で限定メタルチャーム1点をランダムで進呈（なくなり次第終了、配布状況未確認）')
 if '西4館 包裝工場' in t:
  out.append('会場詳細：西4館 包裝工場')
 return out[:8]

def sina(src,doc):
 cards=doc.xpath('//a['+cl('post-link')+']')
 if not cards:raise ValueError('official feed layout unavailable')
 out=[]
 for a in cards:
  author=txt(a,'.//*['+cl('uname')+']/text()')
  t=txt(a,'.//*['+cl('post-text')+']//text()');date=day(txt(a,'.//*['+cl('time')+']/text()'))
  if author!=AUTHORS[src[0]] or not date or not MATCH.search(t) or not PRODUCT.search(t) or SKIP.search(t):continue
  if (today()-dt.date.fromisoformat(date)).days>45 or not re.fullmatch(r'/news/detail/\d+\.html',a.get('href','')):continue
  if src[0]=='miniso' and ('抽奖' in t or '淘宝闪购' in t):continue
  title='';details=[];facts={};kind='event' if re.search(r'快闪|快閃|活动时间|活動時間',t) else 'goods'
  if 'Hello Kitty运动系列可动人偶盲盒' in t and 'TOPTOY' in t:
   title='TOP TOY × ハローキティ スポーツシリーズ 可動フィギュア';details=['中国公式発表：スポーツテーマのブラインドボックス']
   if '12月18日起全渠道发售' in t and date.startswith('2026-12'):facts['release']='2026-12-18'
  elif '芙丽芳丝' in t and 'Hello Kitty' in t:title='ハローキティ × freeplus（フリープラス）コラボ'
  elif '樱桃巧克力系列' in t:title='サンリオ チェリーチョコレートシリーズ'
  elif '绵绵洋装系列' in t:title='サンリオ「ふんわり洋装」シリーズ'
  elif '小爱神系列' in t:title='サンリオ「小さなキューピッド」シリーズ'
  elif '咪咪沐沐系列' in t and '预售' in t:title='サンリオ 咪咪沐沐シリーズ 予約案内';details=['ぬいぐるみ小銭入れ・カードケース・アクリルヘアクリップ・痛バッグ']
  elif '咕咕布' in t and '徽章' in t:title='サンリオ「咕咕布」バルーンパーティー フェルトバッジ'
  elif '小熊曲奇系列' in t:title='サンリオ くまクッキーシリーズ'
  elif 'Sanrio characters Cafe' in t and '冬日约会' in t:
   title='上海 Sanrio characters Cafe 冬季限定メニュー';kind='event'
   if '2026年12月2日-2027年1月3日' in t:facts={'event_start':'2026-12-02','event_end':'2027-01-03'}
   details=['会場：上海 第一百貨商業中心 C館4階','ローストチキン・抹茶かき氷・いちごラテ']
  elif '滑雪系列第二弹' in t:title='サンリオ スキーシリーズ第2弾'
  elif 'Hello Kitty优雅日常主题快闪' in t:title='MINISO × ハローキティ ポップアップ（上海・深圳）'
  known=bool(title)
  if not title:
   m=re.search(r'【([^】]{3,70})】',t);title=japanese(m[1] if m else re.sub(r'#[^#]+#','',t)[:90])
  r=row(src,a.get('href'),t,title,kind,date,facts,details,translation=not known)
  if r:sina_details(r,t);out.append(r)
 # Same official article, never profile or related images.
 for r in out[:12]:
  try:
   d=fetch(r['url']);article=d.xpath('//article['+cl('article-content')+']')
   if article:
    r['images']=image_urls(r['url'],article[0].xpath('.//div['+cl('image-grid')+']//img/@src'))
    sina_details(r,norm(' '.join(article[0].xpath('./p//text()'))))
  except Exception:r['photoState']='failed'
 return out[:12]
def toptoy(src,doc):
 out=[];checked=set()
 for card in doc.xpath('//*['+cl('product-card__wrapper')+']'):
  a=card.xpath('.//a[@aria-label and starts-with(@href,"/products/")]')
  if not a:continue
  name=norm(a[0].get('aria-label'));u=safe_url(src[3],a[0].get('href'),{'gotoptoy.com'})
  if not MATCH.search(name) or not u or SKIP.search(name):continue
  u=u.split('?')[0]
  if u in checked:continue
  if len(checked)>=16:break
  checked.add(u)
  photo=a[0].xpath('.//img/@src')[:1];date='';details=['グローバル公式掲載。中国限定・日本発売・在庫は未確認']
  try:
   d=json.loads(fetch_raw(u+'.js'))
   if d.get('handle')==u.split('/')[-1] and norm(d.get('title'))==name and MATCH.search(d.get('vendor','')):
    photo=d.get('images',photo);date=day(d.get('published_at',''));details+=toptoy_details(d)
  except Exception:pass
  # Published date is listing date; no release/region restriction inferred.
  r=row(src,u,name,'TOP TOY｜'+name,'goods',date,details=details,images=photo,listing=True)
  if r and (not date or (today()-dt.date.fromisoformat(date)).days<=60):out.append(r)
  if len(out)>=12:break
 if not doc.xpath('//*['+cl('product-card__wrapper')+']'):raise ValueError('catalog layout unavailable')
 return out
def giftgate_identity_url(url):
 u=safe_url('https://www.sanriogiftgate.com.hk/en/',url,{'www.sanriogiftgate.com.hk'})
 if not u:return ''
 m=re.fullmatch(r'/(?:en/)?products/([^/]+)/?',urlsplit(u).path)
 return 'https://www.sanriogiftgate.com.hk/en/products/'+m[1] if m else ''
def preserve_giftgate_url(r,old):
 # Keep an already published exact product link for existing drafts/marks only.
 # Different slugs, variants, titles or hosts never share an alias.
 if r.get('sourceId')=='giftgate' and old.get('sourceId')=='giftgate' and r.get('originalTitle')==old.get('originalTitle'):
  key=giftgate_identity_url(r.get('url',''))
  if key and giftgate_identity_url(old.get('url',''))==key:r['url']=old['url']
def giftgate(src,doc):
 out=[]
 for a in doc.xpath('//a['+cl('Product-item')+' and contains(@href,"/products/")]'):
  name=txt(a,'.//*['+cl('title')+']/text()')
  if not MATCH.search(name):continue
  u=a.get('href');identity=giftgate_identity_url(u);price=txt(a,'.//*['+cl('price')+']/text()')
  if not identity:continue
  styles=a.xpath('.//*['+cl('boxify-image')+']/@style')
  images=[m[1] for s in styles if (m:=re.search(r'url\((https://[^)]+)\)',s))]
  title=japanese(name)
  for x,y in [('POCHACCO','ポチャッコ'),('USAHANA','ウサハナ'),('KUROMI','クロミ'),('SANRIO CHARACTERS','サンリオキャラクターズ'),('TILE STICKERS','タイルステッカー'),('(DISTRIBUTED RANDOMLY)','（ランダム）')]:title=title.replace(x,y)
  r=row(src,u,name,title,'goods',details=['香港公式ショップ掲載','掲載価格：'+price if re.fullmatch(r'HK\$[\d,.]+',price) else ''],images=images,listing=True,identity=identity)
  if r and not any(x['identity']==r['identity'] for x in out):out.append(r)
  if len(out)>=12:break
 if not doc.xpath('//a['+cl('Product-item')+']'):raise ValueError('catalog layout unavailable')
 return out
def hk711(src,doc):
 text=norm(doc.text_content())
 if 'Sanrio characters' not in text or 'Re-Play' not in text:return []
 # Campaign facts require exact publisher wording, not general promotion timing.
 if '2026年12月18日早上7時起至2027年1月1日止' not in text:return []
 photos=doc.xpath('//img[contains(@src,"2026-11-2/") and (contains(@src,"PRPhoto-") or contains(@src,"Website-Banner"))]/@src')
 r=row(src,src[3],'Sanrio characters 《Re-Play 經典回憶》 印花推廣活動','香港7-ELEVEN × サンリオ レトロコレクション','event',facts={'event_end':'2027-01-01'},details=hk711_details(text,['香港7-ELEVENのスタンプ交換企画','ゲーム機の電子スタンプ交換：12/18〜1/1（店舗・会員条件は公式案内）']),images=photos,identity='replay-2026')
 return [r] if r else []
def cj(src,doc):
 out=[]
 for a in doc.xpath('//a[@href]'):
  t=norm(a.text_content());u=safe_url(src[3],a.get('href'),{'cjnews.cj.net'})
  if not u or '/photoarchive/' in u or not MATCH.search(t) or not PRODUCT.search(t) or len(t)>120 or any(x['url']==u for x in out):continue
  try:
   d=fetch(u);date=day(txt(d,'//meta[@property="article:published_time"]/@content') or txt(d,'//time/@datetime'))
   if not date or (today()-dt.date.fromisoformat(date)).days>60:continue
   title='CJ・韓国サンリオ コラボ情報（原文要確認）';facts={};details=[];translation=True
   article=norm(d.text_content())
   if 'K리그×산리오캐릭터즈' in t and '2026년 11월 12일부터 18일까지' in article:
    title='Kリーグ × サンリオ 韓国オンラインポップアップ';facts={'event_start':'2026-11-12','event_end':'2026-11-18'};details=['CJ ONSTYLEアプリで開催','Kリーグ29クラブのコラボグッズ153種'];translation=False
   r=row(src,u,t,title,'event' if '팝업' in t else 'goods',date,facts,details,images=d.xpath('//meta[@property="og:image"]/@content'),translation=translation)
   if r:out.append(r)
  except Exception:continue
  if len(out)>=5:break
 if len(doc.xpath('//a[@href]'))<10:raise ValueError('official search unavailable')
 return out
def tmoney(src,doc):
 # T-money list is not guaranteed to be server-rendered. Only exact matching articles.
 out=[]
 for a in doc.xpath('//a[contains(@href,"readNewsView.dev")]'):
  t=norm(a.text_content());u=safe_url(src[3],a.get('href'),{'www.tmoney.co.kr'})
  if not MATCH.search(t) or not u:continue
  if any(r['url']==u for r in out):continue
  try:
   d=fetch(u);title=txt(d,'//h1/text()|//h2/text()')
   r=row(src,u,t,title or t,'goods',images=d.xpath('//meta[@property="og:image"]/@content'),translation=True)
   if r:out.append(r)
  except Exception:continue
  if len(out)>=8:break
 if not doc.xpath('//a[contains(@href,"readNewsView.dev")]'):raise ValueError('official list requires manual check')
 return out
def niceghost(src,doc):
 # First-party fashion collaboration shop. Listing date is not release date.
 # Use ONLY matching link/product ID and gallery on the exact product page.
 cards=doc.xpath('//*['+cl('name_wrap')+']//a['+cl('name')+' and contains(@href,"product_no=")]')
 if not cards and not doc.xpath('//*[contains(@class,"xans-search")]'):raise ValueError('official search layout unavailable')
 out=[];seen=set()
 for a in cards:
  label=txt(a,'./span[last()]/text()');m=re.search(r'(?:[?&])product_no=(\d+)',a.get('href',''))
  if not m or not MATCH.search(label) or SKIP.search(label) or m[1] in seen:continue
  seen.add(m[1])
  if len(seen)>5:break
  u=safe_url(src[3],'/product/detail.html?product_no='+m[1],{'niceghostclub.com'})
  try:
   d=fetch(u)
   identity=txt(d,'//meta[@property="product:productId"]/@content')
   title=txt(d,'//meta[@property="og:title"]/@content');kind=txt(d,'//meta[@property="og:type"]/@content')
   if identity!=m[1] or kind!='product' or norm(title)!=norm(label) or not MATCH.search(title):continue
   amount=txt(d,'//meta[@property="product:price:amount"]/@content')
   currency=txt(d,'//meta[@property="product:price:currency"]/@content')
   details=['韓国ブランド公式掲載（発売日・日本販売・在庫は未確認）']
   if currency=='KRW' and re.fullmatch(r'\d+',amount):details.append('韓国掲載定価：'+format(int(amount),',')+'ウォン')
   # Official full main photo plus exact product carousel; ignore lookbook,
   # review images, certificate/size/advertising panels outside the gallery.
   photos=d.xpath('//meta[@property="og:image"]/@content')+d.xpath('//*['+cl('detail_swiper')+']//img/@src')
   translated=title;known=False
   if title.startswith('js tomie sanrio characters '):
    n=title.removeprefix('js tomie sanrio characters ')
    names={'postcard set[mix]':'ポストカードセット','passport case[mix]':'パスポートケース','tote bag[purple]':'トートバッグ（パープル）','hoodie[black]':'フーディー（ブラック）','hoodie zip up[oatmeal]':'ジップフーディー（オートミール）'}
    if n in names:translated='伊藤潤二 × サンリオ × NICEGHOSTCLUB '+names[n];known=True
   r=row(src,u,title,translated,'goods',details=details,images=photos,identity='product:'+m[1],translation=not known,listing=True)
   if r and r['images']:out.append(r)
  except Exception:continue
 if not out and seen:raise ValueError('matching official product details unavailable')
 return out

def toytron(src,doc):
 # Korean manufacturer's official catalogue; first three current products,
 # registration/list order only, never assert new release or stock.
 cards=doc.xpath('//*['+cl('item_cont')+'][.//strong['+cl('item_name')+']]')
 if not cards:raise ValueError('official catalogue layout unavailable')
 known={'위드림 마이멜로디&쿠로미 봉제스퀴시 만들기':'マイメロディ＆クロミ ぬいぐるみスクイーズメーカー',
        '위드림 산리오캐릭터즈 보석뽑기 스티커 메이커':'サンリオ 宝石取りステッカーメーカー',
        '위드림 산리오캐릭터즈 크리스탈 키링메이커 DX':'サンリオ クリスタルキーホルダーメーカーDX'}
 out=[]
 for card in cards:
  name=txt(card,'.//strong['+cl('item_name')+']/text()')
  if not MATCH.search(name) or SKIP.search(name):continue
  links=card.xpath('.//a[contains(@href,"goods_view.php?goodsNo=")]/@href')
  if not links:continue
  u=safe_url(src[3],links[0],{'www.toytronmall.co.kr'})
  if not u:continue
  m=re.fullmatch(r'/goods/goods_view.php',urlsplit(u).path)
  number=re.fullmatch(r'goodsNo=(\d+)',urlsplit(u).query)
  if not m or not number:continue
  amount=txt(card,'.//strong['+cl('item_price')+']//text()')
  if not re.fullmatch(r'[\d,]+원',amount):continue # no sold-out entries
  prefix='/3389a8ce9a60e19be9e9c1359129582d/goods/'+number[1]+'/image/'
  photos=[p for p in card.xpath('.//*['+cl('item_photo_box')+']/@data-image-detail')+card.xpath('.//*['+cl('item_photo_box')+']//img/@src') if urlsplit(p).hostname=='godomall.speedycdn.net' and urlsplit(p).path.startswith(prefix)][:1]
  if not photos:continue
  r=row(src,u,name,'TOYTRON '+known.get(name,name),'goods',details=['韓国メーカー公式商品掲載（発売日・在庫は未確認）','韓国掲載価格：'+amount.replace('원','ウォン')],images=photos,translation=name not in known,listing=True)
  if r:out.append(r)
  if len(out)>=3:break
 return out

def vision(src,doc):
 # The manufacturer's projects include marketing materials for licensing partners.
 # Only recent, dated project pages, never infer the retail launch date.
 cards=doc.xpath('//a['+cl('pdtBox__item')+' and contains(@href,"products-detail")]')
 if not cards:raise ValueError('official projects layout unavailable')
 out=[]
 for a in cards:
  if not MATCH.search(norm(a.text_content())):continue
  u=safe_url(src[3],a.get('href'),{'vision-toy.com'})
  if not u or not re.fullmatch(r'/products-detail\d+\.htm',urlsplit(u).path):continue
  try:
   d=fetch(u);article=None
   for raw in d.xpath('//script[@type="application/ld+json"]/text()'):
    try:
     schema=json.loads(raw);nodes=schema.get('@graph',[schema])
     article=next((x for x in nodes if isinstance(x,dict) and x.get('@type')=='Article'),article)
    except (ValueError,AttributeError):continue
   if not article:continue
   name=norm(article.get('headline'));date=day(article.get('datePublished',''))
   if not MATCH.search(name) or not date or not 0<=(today()-dt.date.fromisoformat(date)).days<=60:continue
   imgs=d.xpath('//*['+cl('articleMj')+']//img/@src|//*['+cl('articleContent')+']//img/@src')
   detail=['台湾のライセンス商品開発会社 公式実績掲載（発売日・販売状況は未確認）']
   if '7-11' in txt(d,'//*['+cl('articleTop__tt')+']//*[contains(@class,"clrTag")]/text()'):detail.append('顧客として台湾7-ELEVENを公式掲載')
   r=row(src,u,name,japanese(name),'goods',date=date,details=detail,images=imgs,translation=True,listing=True)
   if r:out.append(r)
  except Exception:continue
  if len(out)>=4:break
 return out

def shiern(src,doc):
 # Genuine dated publisher announcements only. A pre-order announcement
 # doesn't establish that pre-order is still available.
 cards=doc.xpath('//a[contains(@href,"/news_detail/") and .//time/@datetime]')
 if not cards:raise ValueError('official news list unavailable')
 out=[]
 for a in cards:
  title=norm(a.get('title'));date=day(txt(a,'.//time/@datetime'))
  if not title or not MATCH.search(title) or not PRODUCT.search(title) or not date or not 0<=(today()-dt.date.fromisoformat(date)).days<=45:continue
  u=safe_url(src[3],a.get('href'),{'www.shiern-chiu.com'})
  if not u or not re.fullmatch(r'/news_detail/\d+',urlsplit(u).path):continue
  try:
   d=fetch(u);actual=txt(d,'//header['+cl('news-header')+']//h1/text()')
   if actual!=title or day(txt(d,'//header['+cl('news-header')+']//time/@datetime'))!=date:continue
   body=d.xpath('//article[@itemprop="articleBody"]')
   if not body:continue
   details=['台湾メーカー公式発表（受付・在庫は掲載元で確認）']
   if '7-11' in actual:details.append('台湾7-ELEVENの企画')
   r=row(src,u,title,japanese(title),'goods',date=date,details=details,images=body[0].xpath('.//img/@src'),translation=True)
   if r:out.append(r)
  except Exception:continue
  if len(out)>=5:break
 return out
PARSERS={'tw711':tw711,'easycard':easycard,'huashan':huashan,'sina':sina,'toptoy':toptoy,'giftgate':giftgate,'hk711':hk711,'cj':cj,'tmoney':tmoney,'niceghost':niceghost,'toytron':toytron,'vision':vision,'shiern':shiern}
def seed_rows():
 # Official publisher pages reviewed on 2026-12-26 JST; separately marked manual,
 # never called a successful automated fetch. No invented images or stock.
 return [
  row(SRC['tmoney'],'https://www.tmoney.co.kr/aeb/cmnctn/news/readNewsView.dev?bdSeqNo=4510','산리오캐릭터즈 쉐이커키링 티머니','ハローキティ・ハンギョドン シェイカーキーホルダーT-money','goods','2026-12-07',{'booking_deadline':'2026-12-16','pickup':'2026-12-31'},['韓国セブンイレブンの予約商品（予約期間12/7〜12/16）','予約商品の受取開始予定：12/31','希望小売価格：16,000ウォン・全2種'],manual=True),
  row(SRC['tmoney'],'https://www.tmoney.co.kr/aeb/cmnctn/news/readNewsView.dev?bdSeqNo=4451','산리오캐릭터즈 스테인드글라스 티머니카드','サンリオ ステンドグラスT-moneyカード','goods','2026-11-18',{'release':'2026-11-30'},['全5種・韓国GS25','希望小売価格：5,000ウォン'],manual=True),
  row(SRC['tw711'],SRC['tw711'][3],'雙子偶像系列玩偶吊飾-美樂蒂/酷洛米','マイメロ・クロミ ドールチャーム','goods',date='2026-12-23',details=['台湾7-ELEVEN公式商品一覧に掲載'],identity='雙子偶像系列玩偶吊飾-美樂蒂/酷洛米|2026-12-23',manual=True,listing=True),
  row(SRC['tw711'],SRC['tw711'][3],'盲盒造型吊飾三麗鷗家族XMAS26','サンリオ クリスマス2026 ブラインドチャーム','goods',date='2026-12-16',details=['台湾7-ELEVEN公式商品一覧に掲載'],identity='盲盒造型吊飾三麗鷗家族XMAS26|2026-12-16',manual=True,listing=True),
 ]
def collect(src,previous):
 key,name,region,url,mode=src;old=[r for r in previous if r.get('sourceId')==key]
 status={'id':key,'name':name,'region':region,'url':url,'mode':'manual' if mode=='manual' else 'auto'}
 if mode=='manual':return status|{'state':'manual','count':0},[]
 try:
  rows=[r for r in PARSERS[mode](src,fetch(url)) if r]
  return status|{'state':'ok','count':len(rows)},rows
 except Exception as e:return status|{'state':'stale' if old else 'failed','count':len(old),'note':str(e)[:100]},old
def main():
 path=Path(sys.argv[1]);prior=json.loads(path.read_text()) if path.exists() else {}
 before={x['identity']:x for x in prior.get('items',[])}
 with cf.ThreadPoolExecutor(max_workers=4) as pool: batches=list(pool.map(lambda s:collect(s,prior.get('items',[])),SOURCES))
 sources=[a for a,b in batches];now=today().isoformat();items={}
 for r in seed_rows()+[r for _,rows in batches for r in rows]:
  if not r:continue
  old=before.get(r['identity'],{})
  preserve_giftgate_url(r,old)
  # Preserve only prior photos from the identical item if its detail fetch failed.
  if r.get('photoState')=='failed' and old.get('images'):
   r['images']=image_urls(r['url'],old['images']);r['photoState']='stale'
  r['firstSeen']=old.get('firstSeen',now)
  r['photoState']=r.get('photoState') or ('listed' if r['images'] else 'none')
  items[r['identity']]=r
 # Keep recently seen listings for a limited window, and active confirmed events.
 for old in before.values():
  if old['identity'] in items:continue
  if old.get('sourceId')=='giftgate':
   key=giftgate_identity_url(old.get('url',''))
   if key and any(x.get('sourceId')=='giftgate' and giftgate_identity_url(x.get('url',''))==key and x.get('originalTitle')==old.get('originalTitle') for x in items.values()):continue
  fs=day(old.get('firstSeen'));end=day(old.get('dateFacts',{}).get('event_end'))
  if end and end>=now or fs and (today()-dt.date.fromisoformat(fs)).days<=30:
   items[old['identity']]=old|{'previous':True}
 # Known exact official pair: the same TOP TOY sports series is already announced by Sanrio China.
 # Keep the announcement and its own photos; retain both only when the title is not exact.
 if any(x['sourceId']=='cn_weibo' and x['title']=='TOP TOY × ハローキティ スポーツシリーズ 可動フィギュア' for x in items.values()):
  items={k:v for k,v in items.items() if not (v['sourceId']=='toptoy' and v['originalTitle']=='Hello Kitty Active Sports Series Action Figures Blind Box')}
 result={'schema':1,'fetchedAt':dt.datetime.now(dt.timezone.utc).isoformat(),'sources':sources,'items':sorted(items.values(),key=lambda r:(r.get('date') or r.get('dateFacts',{}).get('release') or r['firstSeen'],r['identity']),reverse=True)[:180]}
 if not any(s['state']=='ok' for s in sources):raise SystemExit('No automatic sources available; keeping snapshot')
 path.parent.mkdir(parents=True,exist_ok=True);temp=path.with_suffix('.tmp');temp.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');temp.replace(path)
 print('sources',[(s['id'],s['state'],s['count']) for s in sources], 'unique',len(result['items']))
if __name__=='__main__':main()
