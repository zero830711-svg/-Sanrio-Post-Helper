import datetime as dt, importlib.util, unittest
from pathlib import Path
from urllib.parse import quote
from unittest.mock import patch
spec=importlib.util.spec_from_file_location('daily',Path(__file__).resolve().parents[1]/'scripts/daily-sanrio-pipeline.py');m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
at=dt.datetime(2026,12,30,0,tzinfo=dt.timezone.utc)
day=at.astimezone(m.JST).date().isoformat()
def raw(sku,title,price=500):
    url='https://item.rakuten.co.jp/sanrio/'+sku+'/'
    return {'code':'sanrio:'+sku,'title':title,'available':True,'checkedAt':at.isoformat(),'url':url,'price':price,'image':'https://image.rakuten.co.jp/sanrio/cabinet/'+sku+'.jpg','affiliate':'https://hb.afl.rakuten.co.jp/hgc/12345678.12345678.12345678.12345678/?pc='+quote(url,safe=''),'shop':'サンリオ','shopLabel':'サンリオ公式店','caption':'サイズ：約W10×H12cm'}
def valid(x):return m.valid(x,at,lambda _:True)
class TestThemes(unittest.TestCase):
    def setUp(self):
        self.raw=[raw('kitty','ハローキティ ポーチ'),raw('cinn','シナモロール ハンカチ'),raw('purin','ポムポムプリン ヘアクリップ'),raw('kuromi','クロミ ボールペン'),raw('duplicate','ポムポムプリン ヘアクリップ'),raw('sam','タキシードサム タオル',800),raw('over','ハンギョドン マグ',1500)]
        self.rows=[valid(x) for x in self.raw]
    def test_bounded_exact_distinct_theme(self):
        plan={'kind':'budget','codes':['sanrio:kitty','sanrio:cinn','sanrio:purin']}
        t=m.make_theme(None,self.rows,[],day,at,plan,resolve=lambda x:'https://sanrio-fan.site/kitty-pouch/' if x['code']=='sanrio:kitty' else None)
        self.assertEqual(len(t['items']),3);self.assertEqual(t['kind'],'budget')
        self.assertIn('https://sanrio-fan.site/kitty-pouch/',t['draft']);self.assertNotIn(self.rows[0]['affiliate'],t['draft'])
        self.assertIn(self.rows[1]['affiliate'],t['draft']);self.assertTrue(t['draft'].endswith('#pr'))
        self.assertTrue(all(x['photoUse']=='review-only' and x['price']<=1000 for x in t['items']))
        self.assertIsNone(m.theme_plan(self.rows,[self.rows[1]],day,plan))
        p=m.theme_plan(self.rows,[self.rows[0]],day)
        self.assertNotIn('sanrio:kitty',p['codes'])
        self.assertFalse({'sanrio:purin','sanrio:duplicate'}<=set(p['codes']))
    def test_themes_require_matching_items(self):
        self.assertTrue(m.theme_matches('budget',self.rows[0]))
        self.assertFalse(m.theme_matches('budget',self.rows[-1]))
        self.assertFalse(m.theme_matches('unexpected',self.rows[0]))
        self.assertFalse(m.theme_matches('adult',valid(raw('kids','ハローキティ 子供用 ポーチ'))))
        self.assertTrue(m.theme_matches('unexpected',valid(raw('charger','シナモロール 充電器',2000))))
        self.assertIsNone(m.theme_plan(self.rows[:2],[],day))
    def test_theme_only_preserves_publication_state_and_excludes_comparison(self):
        feed={'mode':'apply','day':day,'publishedCount':3,'catalogCount':123,'items':[self.rows[0]|{'comparison':[{'url':self.rows[1]['url'],'title':self.rows[1]['title']}]}]}
        class Wp:
            def call(self,route,data=None):
                self.assert_none=data
                if data is not None:raise AssertionError('Theme cannot write WordPress')
                return []
        with patch.object(m.c,'verify_image',return_value=True):
            output=m.make_current_theme(Wp(),self.raw,feed,at)
        self.assertEqual({k:v for k,v in output.items() if k!='theme'},feed)
        self.assertIsNotNone(output['theme'])
        self.assertTrue(all(x['url'] not in [self.rows[0]['url'],self.rows[1]['url']] for x in output['theme']['items']))
    def test_existing_article_requires_exact_source_and_public_page(self):
        x=self.rows[0];blog='https://sanrio-fan.site/kitty-pouch/'
        post={'id':1,'slug':'kitty-pouch','status':'publish','title':{'raw':x['title']},'link':blog,'content':{'raw':'<!-- source-code:'+x['code']+' -->'}}
        class Wp:
            def __init__(self,p):self.p=p
            def call(self,route,data=None):return [self.p]
        class Resp:
            status=200
            def __enter__(self):return self
            def __exit__(self,*a):pass
            def geturl(self):return blog
            def read(self,n):return ('<!-- source-code:'+x['code']+' -->').encode()
        with patch.object(m,'urlopen',return_value=Resp()):
            self.assertEqual(m.theme_blog(Wp(post),x),blog)
            self.assertIsNone(m.theme_blog(Wp(post|{'content':{'raw':'similar title only'}}),x))
            self.assertIsNone(m.theme_blog(Wp(post|{'status':'draft'}),x))
if __name__=='__main__':unittest.main()
