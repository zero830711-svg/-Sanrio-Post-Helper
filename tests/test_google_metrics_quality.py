import datetime as dt
import io
import json
import runpy
from types import SimpleNamespace
from zoneinfo import ZoneInfo
from unittest.mock import patch
import urllib.error as err
import importlib.util
import unittest
from pathlib import Path
from urllib.error import HTTPError

P=Path(__file__).resolve().parents[1]/'scripts'/'google-metrics-quality.py'
spec=importlib.util.spec_from_file_location('quality',P);q=importlib.util.module_from_spec(spec);spec.loader.exec_module(q)
NOW=dt.datetime(2026,12,30,22,35,tzinfo=dt.timezone.utc)

def ga_row(day='20261230',page='/sample/'):
    return {'dimensionValues':[{'value':x} for x in (day,page,'x / social')], 'metricValues':[{'value':'3'},{'value':'2'}]}

def gsc_row(day='2026-12-27',dims=('date',)):
    return {'keys':[day]+['keyword' if d=='query' else 'https://sanrio-fan.site/sample/' for d in dims[1:]],'clicks':1,'impressions':7,'position':9.5}

class QualityTest(unittest.TestCase):
    def test_jst_vs_pacific_and_final(self):
        self.assertEqual(q.range_dates('Asia/Tokyo',NOW),{'startDate':'2026-12-03','endDate':'2026-12-30'})
        self.assertEqual(q.range_dates('America/Los_Angeles',NOW),{'startDate':'2026-12-02','endDate':'2026-12-29'})
        saved=[]
        def post(url,b,h):
            if 'analyticsdata' in url:return {'rowCount':1,'rows':[ga_row()]}
            self.assertEqual(b['dataState'],'final')
            return {'rows':[gsc_row(dims=b['dimensions'])]}
        result,health,failed,count=q.collect(post,'fake','https://sanrio-fan.site/',1,saved.extend,strip_ga_date=True,now=NOW)
        self.assertEqual(count,5);self.assertFalse(failed)
        self.assertEqual(health['ga4']['latest'],'2026-12-30')
        self.assertEqual(health['gsc_total']['latest'],'2026-12-27')
        self.assertEqual(result['ga4']['2026-12-30'][0]['dimensionValues'][0]['value'],'/sample/')
        self.assertEqual(saved[0][2]['dimensions'],['pagePath','sessionSourceMedium'])
    def test_empty_detail_does_not_mean_zero_or_fail(self):
        def post(url,b,h):
            if 'analyticsdata' in url:return {'rowCount':1,'rows':[ga_row()]}
            return {'rows':[] if 'query' in b['dimensions'] else [gsc_row(dims=b['dimensions'])]}
        _,health,failed,count=q.collect(post,'fake','https://smart-worklab.com/',2,lambda _:None,now=NOW)
        self.assertFalse(failed);self.assertEqual(count,3)
        self.assertEqual(health['gsc_query']['status'],'empty');self.assertIsNone(health['gsc_query']['latest'])
    def test_source_errors_independent(self):
        saved=[]
        def post(url,b,h):
            if 'analyticsdata' in url:raise HTTPError(url,403,'denied',None,None)
            if b['dimensions']==['date','page']:raise TimeoutError
            return {'rows':[gsc_row(dims=b['dimensions'])]}
        _,health,failed,count=q.collect(post,'fake','https://smart-worklab.com/',2,saved.extend,now=NOW)
        self.assertEqual(failed,['ga4','gsc_page']);self.assertEqual(count,3)
        self.assertEqual(health['ga4']['error'],'http_403');self.assertIsNone(health['ga4']['rows']);self.assertIsNone(health['gsc_page']['days'])
    def test_missing_or_stale_totals(self):
        def post(url,b,h):
            if 'analyticsdata' in url:return {'rowCount':0}
            return {'rows':[gsc_row('2026-12-10',dims=b['dimensions'])]}
        _,health,failed,_=q.collect(post,'fake','https://sanrio-fan.site/',1,lambda _:None,now=NOW)
        self.assertEqual(failed,['ga4','gsc_total']);self.assertEqual(health['ga4']['status'],'empty');self.assertEqual(health['gsc_total']['status'],'stale')
    def test_ga_pagination_and_no_partial_save(self):
        original=q.GA_LIMIT;q.GA_LIMIT=2
        try:
            calls=[]
            def post(url,b,h):
                calls.append(b['offset']);return {'rowCount':3,'rows':[ga_row(page='/a/'),ga_row(page='/b/')] if b['offset']==0 else [ga_row(page='/c/')]}
            rows,_=q._fetch(post,'u',{}, {},True);self.assertEqual(len(rows),3);self.assertEqual(calls,[0,2])
            with self.assertRaises(ValueError):q._fetch(lambda *a:{'rowCount':3,'rows':[ga_row()]},'u',{}, {},True)
        finally:q.GA_LIMIT=original
    def test_gsc_pagination_bound(self):
        original=q.GSC_LIMIT;q.GSC_LIMIT=1
        try:
            with self.assertRaises(OverflowError):q._fetch(lambda *a:{'rows':[gsc_row()]},'u',{}, {},False)
        finally:q.GSC_LIMIT=original
    def test_duplicate_date_shape_rejected(self):
        with self.assertRaises(ValueError):q._groups([ga_row(),ga_row()],['date','pagePath','sessionSourceMedium'],q.range_dates('Asia/Tokyo',NOW),True,True)
    def test_db_failure_is_not_hidden(self):
        with self.assertRaises(RuntimeError):q.collect(lambda *a:{'rowCount':1,'rows':[ga_row()]},'fake','https://sanrio-fan.site/',1,lambda x:(_ for _ in ()).throw(RuntimeError('DB write')),now=NOW)

class InspectionTest(unittest.TestCase):
    def run_fixture(self,history,fail_one=False):
        urls=['https://sanrio-fan.site/post-'+str(i)+'/' for i in range(4)]
        catalog=[{'link':u,'date':'2026-11-20T10:00:00'} for u in urls]
        saved=[];calls=[]
        def save(records):
            import copy
            saved.extend(copy.deepcopy(records))
        def post(url,body,headers):
            if body.get('history'):return history
            target=body['inspectionUrl'];calls.append(target)
            # reservation must be persisted before any API call
            self.assertTrue(any(r[0]=='dashboard' and target in r[2].get('reserved',[]) for r in saved))
            if fail_one and target.endswith('post-2/'):raise TimeoutError
            return {'inspectionResult':{'indexStatusResult':{'verdict':'NEUTRAL','coverageState':'URL is unknown to Google'}}}
        today=dt.datetime.now(ZoneInfo('America/Los_Angeles')).date()
        dates={'startDate':str(today-dt.timedelta(days=28)),'endDate':str(today-dt.timedelta(days=1))}
        source_health={'ga4':{'status':'ok'},'gsc_total':{'status':'ok','latest':dates['endDate'],'requested':dates},'gsc_query':{'status':'ok'}}
        initial=dict(dt=dt,json=json,ZoneInfo=ZoneInfo,end=today,source_health=source_health,collected={},health={'sources':source_health},failed=set(),post=post,save=save,name='fixture.php',key='fixture',u=SimpleNamespace(urlopen=lambda *args,**kw:io.BytesIO(json.dumps(catalog).encode())),env={'TOKEN':'fixture'},err=err,f=SimpleNamespace(voidcmd=lambda *_:None))
        with patch('time.sleep',lambda *_:None):
            result=runpy.run_path(str(P.with_name('sanrio-insights.py')),init_globals=initial)
        return result,saved,calls
    def test_partial_inspection_is_degraded(self):
        result,saved,calls=self.run_fixture([],True)
        self.assertEqual(len(calls),5) # catalog and homepage
        self.assertIn('inspection',result['failed'])
        self.assertEqual(result['report']['inspectionHealth']['errors'],1)
        self.assertEqual(result['report']['inspectionHealth']['reserved'],5)
        self.assertEqual(result['report']['terms'],[])
    def test_interruption_reservations_are_not_reissued(self):
        today=str(dt.datetime.now(ZoneInfo('Asia/Tokyo')).date())
        reserved=['https://sanrio-fan.site/post-'+str(i)+'/' for i in range(4)]+['https://sanrio-fan.site/']
        old={'at':dt.datetime.now(dt.timezone.utc).isoformat(),'scanDate':today,'audit':[],'features':{},'attempted':[],'reserved':reserved}
        result,saved,calls=self.run_fixture([old]);self.assertEqual(calls,[])
        self.assertIn('inspection',result['failed']);self.assertEqual(result['report']['inspectionHealth']['reserved'],5)

class StudyTest(unittest.TestCase):
    def test_fixed_days_and_missing_distinct(self):
        manifest=json.loads(P.with_name('sanrio-crawl-study-cohort.json').read_text())
        self.assertEqual(q.study_groups('2026-12-31',manifest),{})
        groups=q.study_groups('2027-01-07',manifest)
        self.assertEqual(len(set(groups['target']+groups['control'])),14)
        rows=[[groups['target'][0],'PASS','Submitted and indexed','2027-01-04T12:00:00Z',''],[groups['control'][0],'NEUTRAL','URL is unknown to Google','','']]
        got=q.study_summary(groups,rows,'2026-12-30T23:00:00Z')
        self.assertEqual(got['target']['indexed'],1);self.assertEqual(got['target']['unavailable'],6);self.assertEqual(got['target']['crawled_since_intervention'],1)
        self.assertEqual(got['control']['unknown_to_google'],1);self.assertEqual(got['control']['unavailable'],6)
    def test_bad_url_or_overlap_rejected(self):
        manifest=json.loads(P.with_name('sanrio-crawl-study-cohort.json').read_text());manifest['groups']['target'][0]=manifest['groups']['control'][0]
        with self.assertRaises(ValueError):q.study_groups('2027-01-14',manifest)

class DashboardCollectionTest(unittest.TestCase):
    def test_extra_ga_site_totals_and_exact_event_names(self):
        calls=[];saved=[]
        def post(url,b,h):
            if 'analyticsdata' not in url:return {'rows':[gsc_row(dims=b['dimensions'])]}
            dims=[x['name'] for x in b['dimensions']];calls.append(dims)
            if dims==['date']:return {'rowCount':1,'rows':[{'dimensionValues':[{'value':'20261230'}],'metricValues':[{'value':'17'},{'value':'4'}]}]}
            if dims==['date','eventName','pagePath']:
                self.assertEqual(b['dimensionFilter']['filter']['inListFilter']['values'],['amazon_affiliate_click','rakuten_affiliate_click'])
                return {'rowCount':1,'rows':[{'dimensionValues':[{'value':'20261230'},{'value':'amazon_affiliate_click'},{'value':'/sample/'}],'metricValues':[{'value':'2'}]}]}
            return {'rowCount':1,'rows':[ga_row()]}
        _,h,failed,count=q.collect(post,'fake','https://sanrio-fan.site/',1,saved.extend,strip_ga_date=True,include_extras=True,now=NOW)
        self.assertEqual(count,7);self.assertFalse(failed);self.assertEqual(h['ga4_affclick']['status'],'ok')
        out=[r for r in saved if r[0]=='ga4_affclick'][0][2];self.assertEqual(out['metrics'],['eventCount']);self.assertEqual(out['dimensions'],['date','eventName','pagePath'])
    def test_optional_missing_not_core_failure(self):
        def post(url,b,h):
            if 'analyticsdata' not in url:return {'rows':[gsc_row(dims=b['dimensions'])]}
            dims=[x['name'] for x in b['dimensions']]
            if dims==['date']:raise HTTPError(url,403,'denied',None,None)
            if 'eventName' in dims:return {'rowCount':0}
            return {'rowCount':1,'rows':[ga_row()]}
        _,health,failed,count=q.collect(post,'fake','https://smart-worklab.com/',2,lambda _:None,include_extras=True,now=NOW)
        self.assertFalse(failed);self.assertEqual(health['ga4_total']['status'],'error');self.assertEqual(health['ga4_affclick']['status'],'empty')
    def test_swl_cap_and_reservation_before_request(self):
        module=runpy.run_path(str(P.with_name('swl-index-inspection.py')))
        saved=[];calls=[];urls=['https://smart-worklab.com/a'+str(i)+'/' for i in range(25)]
        def save(rows):
            import copy
            saved.extend(copy.deepcopy(rows))
        def post(url,body,h):
            self.assertIn(body['inspectionUrl'],saved[0][2]['reserved']);calls.append(body['inspectionUrl']);return {'inspectionResult':{'indexStatusResult':{'verdict':'PASS','coverageState':'Submitted and indexed'}}}
        with patch('time.sleep',lambda *_:None):
            out=module['run_inspections'](post,'fake',[],save,lambda u:[{'link':x,'date':'2026-12-30'} for x in urls],now=NOW)
            self.assertEqual(len(calls),20);self.assertEqual(len(out['audit']),20)
            module['run_inspections'](post,'fake',[out],save,lambda u:[{'link':x,'date':'2026-12-30'} for x in urls],now=NOW)
        self.assertEqual(len(calls),20)

if __name__=='__main__':unittest.main()
