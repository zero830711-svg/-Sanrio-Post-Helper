import datetime as d, importlib.util, unittest
from unittest.mock import patch
from pathlib import Path
from urllib.parse import quote
spec=importlib.util.spec_from_file_location('daily',Path(__file__).resolve().parents[1]/'scripts/daily-sanrio-pipeline.py');m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
at=d.datetime(2026,12,27,0,tzinfo=d.timezone.utc)
def raw(sku='kitty',name='ハローキティ マスコット'):
    url='https://item.rakuten.co.jp/sanrio/'+sku+'/'
    return dict(code='sanrio:'+sku,title=name,available=True,checkedAt=at.isoformat(),url=url,price=1200,caption='サイズ：約W10×H12cm\n素材：ポリエステル',image='https://image.rakuten.co.jp/sanrio/cabinet/'+sku+'.jpg',shop='サンリオ',shopLabel='サンリオ公式 楽天市場店',affiliate='https://hb.afl.rakuten.co.jp/hgc/12345678.12345678.12345678.12345678/?pc='+quote(url,safe=''))
def valid(x):return m.valid(x,at,lambda _: (500,500))
class TestDaily(unittest.TestCase):
    def test_exact_stock(self):
        x=valid(raw());self.assertEqual(x['characters'],['hellokitty']);self.assertIn('サイズ',x['specs']);self.assertIn('素材',x['specs'])
        for change in [dict(available=False),dict(checkedAt=(at-d.timedelta(hours=5)).isoformat()),dict(url='https://item.rakuten.co.jp/sanrio/no/'),dict(affiliate=raw('other')['affiliate']),dict(title='中古 ハローキティ マスコット'),dict(image='https://image.rakuten.co.jp/other/cabinet/kitty.jpg')]:
            self.assertIsNone(valid(raw()|change))
        self.assertIsNone(m.valid(raw(),at,lambda _:None))
        opaque=raw()|{'affiliate':raw()['affiliate'].split('?')[0]}
        self.assertIsNone(valid(opaque));self.assertIsNotNone(valid(opaque|{'affiliateConfirmed':True}))
        self.assertIsNotNone(valid(raw()|{'code':'sanrio:10012345'}));self.assertIsNone(valid(raw()|{'code':'other:10012345'}))
    def test_new_official_shops_and_scope(self):
        for shop in ('casmin','cocobeaumo','sun-star','marushin-onlineshop','unknown'):
            x={k:v.replace('sanrio',shop) if isinstance(v,str) else v for k,v in raw().items()}
            self.assertEqual(valid(x) is not None,shop!='unknown')
    def test_empty_checkpoint_recovery_once(self):
        day='2027-01-02'
        state={'day':day,'editorialCodes':[],'catalogCodes':[],'plans':{}}
        with patch.object(m,'query',return_value=[]) as q:
            self.assertTrue(m.can_retry_empty(None,state,day,True,True))
            self.assertFalse(m.can_retry_empty(None,state|{'emptyRetryDone':True},day,True,True))
            self.assertFalse(m.can_retry_empty(None,state|{'editorialCodes':['sanrio:kitty']},day,True,True))
            self.assertFalse(m.can_retry_empty(None,state,day,True,False))
            self.assertFalse(m.can_retry_empty(None,state,day,False,True))
            self.assertEqual(q.call_count,1)
        with patch.object(m,'query',return_value=[{'id':7,'status':'publish'}]):
            self.assertFalse(m.can_retry_empty(None,state,day,True,True))
    def test_duplicate_and_limit(self):
        a=valid(raw());b=valid(raw('kitty2'));z=valid(raw('cinn','シナモロール マスコット'))
        self.assertEqual(m.choose([a,b,z],[a]),[z]);self.assertEqual(len(m.choose([a,b,z],[],1)),1)
    def test_draft_no_publish_no_claims(self):
        x=valid(raw());p=m.draft_payload(x)
        self.assertEqual(p['status'],'draft');self.assertIn('発売日は確認できていません',p['content']);self.assertIn(m.html.escape(x['affiliate'],quote=True),p['content']);self.assertIn('商品情報',p['content']);self.assertIn(x['code'],p['content'])
        self.assertEqual(m.slug(x),m.slug(x|{'title':'変えたタイトル'}))
    def test_append_preserves_existing_html(self):
        a=valid(raw());z=valid(raw('cinn','シナモロール マスコット'))
        original='PRE'+m.c.section_html('',[a],[],'サンリオ')+'POST'
        oldcard=m.c.photo_card(a)
        updated=m.append_section(original,[z])
        self.assertTrue(updated.startswith('PRE') and updated.endswith('POST'));self.assertIn(oldcard,updated)
        self.assertEqual([x['code'] for x in m.c.extract_existing_cards(updated)],[a['code'],z['code']])
        self.assertIn('sf-product-'+m.hashlib.sha256(z['code'].encode()).hexdigest()[:16],updated)
        with self.assertRaises(RuntimeError):m.append_section('unmanaged',[z])
    def test_preserves_manual_draft_and_restores_api_photo(self):
        x=valid(raw())
        old='<p>既存本文とリンクを保持</p><a href="'+x['url']+'">公式</a><figure><img src="'+x['image']+'"></figure><!-- source-code:'+x['code']+' -->'
        updated=m.add_photos(old,x)
        self.assertIn('既存本文とリンクを保持',updated)
        self.assertIn(m.PHOTO_START,updated)
        self.assertEqual(m.PostImages(updated).images,{x['image']})
        self.assertEqual(m.add_photos(updated,x),updated)
    def test_publication_requires_rendered_photo(self):
        x=valid(raw())
        class Wp:
            def __init__(self):
                self.body=m.draft_payload(x)['content'];self.status='draft';self.writes=[]
            def call(self,path,data=None):
                if data:self.writes.append(data);self.body=data.get('content',self.body);self.status=data.get('status',self.status)
                return {'id':1,'slug':m.slug(x),'status':self.status,'link':m.c.SITE+'/'+m.slug(x)+'/',
                   'categories':[188],'content':{'raw':self.body,'rendered':self.body},'excerpt':{'raw':'商品情報'}}
        class Resp:
            status=200
            def __enter__(self):return self
            def __exit__(self,*a):pass
            def geturl(self):return m.c.SITE+'/'+m.slug(x)+'/'
            def read(self):return (m.slug(x)+m.draft_payload(x)['content']).encode()
        wp=Wp()
        with patch.object(m,'urlopen',return_value=Resp()):
            self.assertEqual(m.publish_verified(wp,{'id':1},x)['status'],'publish')
        self.assertIn({'status':'publish'},wp.writes)
        class NoImageWp(Wp):
            def call(self,path,data=None):
                obj=super().call(path,data);obj['content']['rendered']='<p>no image</p>';return obj
        wp=NoImageWp()
        with self.assertRaisesRegex(RuntimeError,'image render missing'):
            m.publish_verified(wp,{'id':1},x)
        self.assertNotIn({'status':'publish'},wp.writes)
    def test_mobile_layout_and_affiliate(self):
        x=valid(raw('kitty','ハローキティ ヘアクリップ サンリオ公式'))
        y=valid(raw('cinn','シナモロール マスコット'))
        p=m.draft_payload(x,[x,y]);body=p['content']
        self.assertEqual(p['title'],'ハローキティ ヘアクリップ')
        self.assertLess(body.index('sf-daily-hero'),body.index('sf-daily-price'))
        self.assertLess(body.index('sf-daily-price'),body.index('商品情報'))
        self.assertEqual(body.count('class="sf-daily-buy"'),2)
        self.assertIn(m.html.escape(x['affiliate'],quote=True),body)
        self.assertIn(m.html.escape(y['affiliate'],quote=True),body)
        self.assertIn('sf-daily-layout:v2',body)
        self.assertNotIn('Amazon',body)
    def test_amazon_exact_fresh_and_safe_fallback(self):
        jan='4550213153476'
        x=valid(raw()|{'caption':raw()['caption']+'\nJANコード：'+jan+'\n型番：SANG-754MP'})
        self.assertEqual(x['amazonIdentity']['jans'],[jan])
        row={'jan':jan,'model':'SANG-754MP','sellerId':'AN1VRQENFRJN5','seller':'Amazon.co.jp','inStock':True,
             'checkedAt':int(at.timestamp()),'asin':'B0EXAMPLE1','url':'https://www.amazon.co.jp/dp/B0EXAMPLE1?tag='+m.AMAZON_TAG,'title':'ハローキティ マスコット'}
        choice=m.amazon_choice(x,[row],at)
        self.assertEqual(choice['label'],'Amazonで商品を見る')
        for bad in [dict(inStock=False),dict(checkedAt=row['checkedAt']-1801),dict(jan='4550213129846'),dict(model='OTHER-1'),dict(sellerId='OTHER'),dict(title='クロミ マスコット'),dict(url=row['url'].replace(m.AMAZON_TAG,'wrong-22')),dict(title='ハローキティ 2個セット')]:
            choice=m.amazon_choice(x,[row|bad],at)
            self.assertIn('販売状況は未確認',choice['label'])
            self.assertIn('/s?',choice['url'])
        self.assertIsNone(m.amazon_choice(valid(raw()),[row],at))
        self.assertIn('/s?',m.amazon_choice(x,[],at)['url'])
        self.assertIn('/s?',m.amazon_choice(x|{'amazonIdentity':x['amazonIdentity']|{'ambiguous':True}},[row],at)['url'])
        self.assertIsNone(m.amazon_choice(x|{'amazonIdentity':{'jans':[jan,'4550213129846'],'model':'','ambiguous':True}},[row],at))
    def test_amazon_skater_unlabelled_pattern_jan(self):
        # Official item page 52196-6-AAC45 has this caption; the historic API
        # payload was not retained. Exercise its flattened text representation.
        jan='4973307521966';url='https://item.rakuten.co.jp/casmin/52196-6-aac45/'
        x=raw('52196-6-aac45','スケーター ポチャッコ 透明アクリル箸 AAC45')
        x={k:v.replace('sanrio','casmin') if isinstance(v,str) else v for k,v in x.items()}
        x['caption']='長さ：21cm\n柄名: アフタースクール '+jan
        item=valid(x);self.assertIsNotNone(item)
        self.assertEqual(item['amazonIdentity']['jans'],[jan])
        self.assertIn('k='+jan,m.amazon_choice(item,[],at)['url'])
        self.assertIn('販売状況は未確認',m.amazon_choice(item,[],at)['label'])
        # Unknown seller, wrong URL code, incorrect checksum, multiple JANs,
        # or omitted label provide no new reliable identity.
        for change in [{'url':url.replace('casmin','sanrio')},{'url':url.replace('52196-6','52197-3')},
                       {'caption':'柄名: アフタースクール 4973307521967'},
                       {'caption':x['caption']+'\n柄名: 別柄 4973307711626'},
                       {'caption':jan},{'caption':''}]:
            self.assertEqual(m.amazon_identity(x|change)['jans'],[])
        self.assertIsNone(m.amazon_choice(item|{'amazonIdentity':item['amazonIdentity']|{'ambiguous':True}},[],at))
    def test_amazon_links_hero_refresh_and_comparison(self):
        x=valid(raw());y=valid(raw('cinn','シナモロール ポーチ'))
        x['amazonChoice']={'url':'https://www.amazon.co.jp/s?k=ABC-01&tag='+m.AMAZON_TAG,'label':'Amazonで探す（販売状況は未確認）'}
        y['amazonChoice']={'url':'https://www.amazon.co.jp/s?k=DEF-02&tag='+m.AMAZON_TAG,'label':'Amazonで探す（販売状況は未確認）'}
        body=m.draft_payload(x)['content']
        self.assertEqual(m.AmazonLinks(body).links,[x['amazonChoice']['url']]*2)
        self.assertEqual(body.replace(m.amazon_button(x),''),m.draft_payload(x|{'amazonChoice':None})['content'])
        refreshed=m.add_photos(body,x|{'amazonChoice':None})
        self.assertEqual(refreshed,body)
        self.assertFalse(m.amazon_preserved(body,body.replace(m.amazon_button(x),'',1)))
        combo=m.draft_payload(x|{'partners':[y],'topic':'ポーチ'})['content']
        self.assertEqual(m.AmazonLinks(combo).links.count(x['amazonChoice']['url']),2)
        self.assertEqual(m.AmazonLinks(combo).links.count(y['amazonChoice']['url']),1)
        self.assertEqual(m.add_photos(combo,x|{'amazonChoice':None}),combo)
        self.assertTrue(m.amazon_preserved(combo,combo))
    def test_amazon_model_from_official_gourmandise_url(self):
        ident=m.amazon_identity({'url':'https://item.rakuten.co.jp/gourmandise/sang-754mp/','title':'マイスウィートピアノ USB充電器','caption':''})
        self.assertEqual(ident['model'],'SANG-754MP')
        self.assertEqual(ident['maker'],'グルマンディーズ')
        self.assertEqual(m.amazon_identity({'url':'https://item.rakuten.co.jp/sanrio/sang-754mp/'})['model'],'')
    def test_archive_roles(self):
        a=valid(raw());a['releaseInfo']='2026年12月26日発売'
        b=valid(raw('cinn','シナモロール マスコット'));b['rating']={'score':82}
        z=valid(raw('purin','ポムポムプリン ポーチ'));z['topic']='ポーチ'
        y=valid(raw('kuromi','クロミ ポーチ'));y['topic']='ポーチ'
        picks=m.diverse_shortlist([z,y,b,a],lambda _:False)
        self.assertEqual([x['role'] for x in picks],['発売情報','過去実績で選定','比較記事'])
        draft=m.draft_payload(picks[2])
        for item in [z,y]:self.assertIn(item['image'],draft['content'])
        self.assertIn('2点を比較',draft['title'])
    def test_diverse_selection(self):
        a=valid(raw('kitty','ハローキティ マスコット'))
        b=valid(raw('kitty2','ハローキティ ヘアクリップ'))
        z=valid(raw('cinn','シナモロール マスコット'))
        u=valid(raw('purin','ポムポムプリン ポーチ'))
        selected=m.diverse_shortlist([a,b,z,u],lambda _:False)
        self.assertEqual(len(selected),3)
        self.assertEqual(len({p['characters'][0] for p in selected}),3)
    def test_pilot_upgrade_preserves_manual_edits(self):
        x=valid(raw());old=m.legacy_draft_payload(x)
        class Wp:
            def __init__(self):
                self.p={'id':1,'slug':m.slug(x),'status':'publish','content':{'raw':old['content']},'title':{'raw':old['title']},'excerpt':{'raw':old['excerpt']}}
                self.writes=0
            def call(self,route,data=None):
                if data:
                    self.writes+=1
                    for k,v in data.items():self.p[k]={'raw':v}
                from copy import deepcopy
                return deepcopy(self.p)
        wp=Wp()
        with patch.object(m,'PILOT_SLUGS',{m.slug(x)}):
            m.upgrade_pilot(wp,{'id':1},x,[])
            self.assertIn(m.LAYOUT,wp.p['content']['raw'])
            self.assertEqual(wp.writes,1)
            wp=Wp();wp.p['content']['raw']+='<p>手動の追記</p>'
            with self.assertRaisesRegex(RuntimeError,'refusing automatic overwrite'):
                m.upgrade_pilot(wp,{'id':1},x,[])
            self.assertEqual(wp.writes,0)
    def test_api_specs_only(self):
        self.assertEqual(m.specs('大人気！来月発売、今だけ限定'),{})
        self.assertNotIn('素材',m.specs('素材：商品注意説明'))
if __name__=='__main__':unittest.main()
