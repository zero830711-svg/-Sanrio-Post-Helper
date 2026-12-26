import datetime as d, importlib.util, unittest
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
    def test_api_specs_only(self):
        self.assertEqual(m.specs('大人気！来月発売、今だけ限定'),{})
        self.assertNotIn('素材',m.specs('素材：商品注意説明'))
if __name__=='__main__':unittest.main()
