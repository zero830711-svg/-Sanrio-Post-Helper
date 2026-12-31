import datetime as dt,runpy,unittest
from pathlib import Path
m=runpy.run_path(str(Path(__file__).parents[1]/'scripts/article-lifecycle-inventory.py'))
SITE='https://sanrio-fan.site'
NOW=dt.datetime(2026,12,31,2,tzinfo=dt.timezone.utc)
def post(i=1,url=None,pub='2026-12-25T00:00:00',mod='2026-12-26T00:00:00'):
    return {'id':i,'link':url or f'{SITE}/p-{i}/','date_gmt':pub,'modified_gmt':mod,'title':{'rendered':'<b>ポーチ</b> &#038; ケース'}}
class Inventory(unittest.TestCase):
    def test_exact_inventory_dedup_and_plain_title(self):
        def get(url):return [post(),post(2)] if 'orderby=date' in url else [post(2),post(3)]
        d=m['collect'](SITE,get,NOW)
        self.assertEqual(d['state'],'ok')
        self.assertEqual(len(d['rows']),3)
        self.assertEqual(d['rows'][0]['title'],'ポーチ & ケース')
        self.assertEqual(d['rows'][0]['published'],'2026-12-25T00:00:00+00:00')
    def test_foreign_host_and_future_are_not_accepted(self):
        for r in (post(url=SITE+'.evil.test/p/'),post(pub='2026-12-31T23:00:00')):
            self.assertEqual(m['collect'](SITE,lambda _: [r],NOW)['state'],'unavailable')
    def test_partial_is_not_success(self):
        def get(url):
            if 'orderby=modified' in url:raise RuntimeError()
            return [post()]
        d=m['collect'](SITE,get,NOW)
        self.assertEqual(d['state'],'partial')
        self.assertEqual(d['sources']['modified'],'unavailable')
    def test_duplicate_ids_and_changed_url(self):
        self.assertEqual(m['collect'](SITE,lambda _: [post(),post()],NOW)['state'],'unavailable')
        d=m['collect'](SITE,lambda u:[post()] if 'orderby=date' in u else [post(url=SITE+'/changed/')],NOW)
        self.assertEqual(d['state'],'partial')
if __name__=='__main__':unittest.main()
