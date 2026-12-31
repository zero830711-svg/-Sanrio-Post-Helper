import datetime as dt, importlib.util, pathlib, unittest
from urllib.error import HTTPError
from urllib.parse import parse_qs, urlsplit
import json
spec=importlib.util.spec_from_file_location('bing',pathlib.Path(__file__).parents[1]/'scripts/bing-url-comparison.py')
b=importlib.util.module_from_spec(spec);spec.loader.exec_module(b)
SITE='https://sanrio-fan.site/'
NOW=dt.datetime(2026,12,31,tzinfo=dt.timezone.utc)
class Compare(unittest.TestCase):
 def test_targets(self):
  rows=[[SITE+str(i),'PASS' if i<3 else 'FAIL','x'] for i in range(30)]
  rows+=[['https://other.test/a/','FAIL','x'],[SITE+'a/?x=1','FAIL','x']]
  result=b.targets([{'audit':rows}],SITE)
  self.assertEqual(len(result),10);self.assertEqual(result[:8],[SITE+str(i) for i in range(3,11)])
  self.assertEqual(result[-2:],[SITE+'0',SITE+'1'])
 def test_records_and_encoding(self):
  url=SITE+'a/'
  def fetch(raw):
   q=parse_qs(urlsplit(raw).query)
   self.assertEqual(json.loads(q['url'][0]),url)
   return {'d':{'Url':url,'LastCrawledDate':'/Date(1798588800000-0800)/','DiscoveryDate':'/Date(-62135596800000+0000)/','HttpStatus':200,'IsPage':True}}
  row=b.collect(SITE,[{'audit':[[url,'FAIL','x']]}],'key',fetch,now=NOW)['rows'][0]
  self.assertEqual(row['state'],'ok');self.assertIsNotNone(row['crawl']);self.assertIsNone(row['discovery']);self.assertNotIn('indexed',row)
 def test_errors_are_not_negative_index_evidence(self):
  def fetch(_):raise HTTPError('x',429,'',None,None)
  out=b.collect(SITE,[{'audit':[[SITE+'a/','FAIL','x'],[SITE+'b/','FAIL','x']]}],'key',fetch,now=NOW)
  self.assertEqual([r['state'] for r in out['rows']],['http429','not_attempted'])
 def test_mismatched_url(self):
  result=b.collect(SITE,[{'audit':[[SITE+'a/','PASS','x']]}],'key',lambda _:{'d':{'Url':SITE+'b/'}},now=NOW)
  self.assertEqual(result['rows'][0]['state'],'unverified_url')
if __name__=='__main__':unittest.main()
