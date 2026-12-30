import datetime as dt,importlib.util,unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]/'scripts'
spec=importlib.util.spec_from_file_location('metrics',ROOT/'sanrio-blog-metrics.py');m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
at=dt.datetime(2026,12,30,0,tzinfo=dt.timezone.utc)
def row(n,title,views=30,amazon=0,rakuten=0,**changes):
    return dict(url=f'https://sanrio-fan.site/sf-daily-product-{n:020x}/',title=title,views=views,amazon=amazon,rakuten=rakuten,days=3,saturated=False,partial=False)|changes
def raw(rows,state='available',**changes):
    return {'ok':True,'source':m.SOURCE,'site':m.SITE,'from':'2026-12-02','to':'2026-12-29','started':'2026-12-20','checkedAt':at.isoformat(),'rows':rows,'state':state}|changes
def categorize(s):return 'ポーチ' if 'ポーチ' in s else '文具'
class BlogMetricsTest(unittest.TestCase):
    def test_distinguish_missing_not_zero(self):
        self.assertEqual(m.validate({},at)['state'],'unavailable')
        self.assertEqual(m.validate(raw([],state='not_yet_measured',started=''),at)['state'],'not_yet_measured')
        self.assertEqual(m.validate(raw([],state='no_completed_signals',started='2026-12-30'),at)['rows'],[])
        good=m.validate(raw([row(1,'ポーチ',views=30)]),at)
        self.assertEqual(good['rows'][0]['amazon'],0)
        self.assertEqual(m.validate(raw([row(1,'ポーチ')],**{'to':'2026-12-30'}),at)['state'],'unavailable')
        stale=raw([row(1,'ポーチ')],checkedAt=(at-dt.timedelta(hours=4)).isoformat())
        self.assertEqual(m.validate(stale,at)['state'],'unavailable')
        wrong=row(1,'ポーチ')|{'url':'https://evil.test/'}
        self.assertEqual(m.validate(raw([wrong]),at)['state'],'unavailable')
        self.assertEqual(m.validate(raw([row(1,'ポーチ'),row(1,'ポーチ')]),at)['state'],'unavailable')
    def test_min_sample_shrinkage(self):
        rows=[row(1,'ポーチ',amazon=10,rakuten=5),row(2,'ポーチ',amazon=10,rakuten=5),row(3,'ポーチ',amazon=10,rakuten=5),row(4,'文具'),row(5,'文具')]
        snapshot=m.validate(raw(rows),at)
        evaluator=m.make_evaluator(snapshot,categorize)
        e=evaluator({'title':'ポーチ'})
        self.assertEqual(e['articles'],3);self.assertEqual(e['views'],90);self.assertGreater(e['bonus'],0);self.assertLessEqual(e['bonus'],5)
        self.assertIsNone(evaluator({'title':'文具'}))
        self.assertIsNone(m.make_evaluator(m.validate(raw(rows,started='2026-12-28'),at),categorize)({'title':'ポーチ'}))
        self.assertIsNone(m.make_evaluator(m.validate(raw(rows[:4]),at),categorize)({'title':'ポーチ'}))
        self.assertIsNone(m.make_evaluator(m.validate(raw([dict(r,partial=True) if i==0 else r for i,r in enumerate(rows)]),at),categorize)({'title':'ポーチ'}))
        self.assertIsNone(m.make_evaluator(m.validate(raw([dict(r,saturated=True) if i==0 else r for i,r in enumerate(rows)]),at),categorize)({'title':'ポーチ'}))
    def test_invalid_signal_excluded(self):
        x=m.validate(raw([row(1,'ポーチ',views=10,amazon=20)]),at)
        self.assertTrue(x['rows'][0]['partial'])
        self.assertEqual(m.eligible_rows(x),[])
    def test_daily_existing_slot_limit_and_overlap(self):
        from test_daily_sanrio_pipeline import m as daily,valid,raw as product
        a=valid(product('kitty','ハローキティ マスコット'));a['releaseInfo']='2026年12月26日発売'
        b=valid(product('cinn','シナモロール ポーチ'));b['rating']={'score':50}
        z=valid(product('purin','ポムポムプリン ヘアクリップ'));z['rating']={'score':51}
        d=valid(product('kuromi','クロミ 文具'));d['rating']={'score':30}
        evaluator=lambda x:{'bonus':4,'articles':3,'views':90,'amazon':10,'rakuten':5} if x['code']==b['code'] else None
        picks=daily.diverse_shortlist([a,b,z,d],lambda _:False,blog_evaluate=evaluator)
        self.assertEqual(picks[0]['code'],a['code'])
        self.assertEqual(picks[1]['code'],b['code'])
        self.assertEqual(picks[1]['role'],'ブログ反応を参考')
        self.assertEqual(picks[1]['blogEvidence']['bonus'],4)
        self.assertLessEqual(len(picks),3)
        picks=daily.diverse_shortlist([a,b,z,d],lambda x:x['code']==b['code'],blog_evaluate=evaluator)
        self.assertNotIn(b['code'],[p['code'] for p in picks])
if __name__=='__main__':unittest.main()
