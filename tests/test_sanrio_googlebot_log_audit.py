import importlib.util
from pathlib import Path
from datetime import date
import ipaddress
import unittest
spec=importlib.util.spec_from_file_location('audit',Path(__file__).parents[1]/'scripts/sanrio_googlebot_log_audit.py')
a=importlib.util.module_from_spec(spec);spec.loader.exec_module(a)
UA='Mozilla/5.0 (Linux; Android 6.0) Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'

def line(ip='192.0.2.42',path='/new/',ua=UA,status=200,vhost='',stamp='30/Dec/2026:18:10:00 +0000',method='GET'):
    return f'{vhost+" " if vhost else ""}{ip} - - [{stamp}] "{method} {path} HTTP/1.1" {status} 123 "https://private.example/?secret=abc" "{ua}"'

class TestAudit(unittest.TestCase):
    def test_aggregate(self):
        import json
        nets=[ipaddress.ip_network('192.0.2.0/24'),ipaddress.ip_network('2001:db8::/32')]
        logs=[line(),line(path='/old/',status=304),line(path='/new/'),line(path='/old/?secret=token'),line(path='/a.js'),line(path='/robots.txt'),line(path='/wp-login.php'),line(path='/other/'),line(ip='198.51.100.1'),line(ua='Google-InspectionTool/1.0'),line(ua='Googlebot-Image/1.0'),line(ip='2001:db8::1',vhost='sanrio-fan.site:443'),line(vhost='other.example'),line(path='https://other.example/'),line(stamp='99/Dec/2026:18:10:00 +0000'),line(stamp='29/Dec/2026:18:10:00 +0000'),line(method='POST'),line(ua='evilGooglebot/2.1')]
        result=a.aggregate(logs,nets,{'/new/':date(2026,12,29),'/old/':date(2026,10,1)},date(2026,12,31),date(2026,12,31))
        self.assertEqual(result['verification']['verified_get_head'],11-1) # 10 valid requests after invalid day excluded
        self.assertEqual(result['verification']['unverified_search_ua'],1)
        self.assertEqual(result['verification']['excluded_special_or_test_ua'],2)
        self.assertEqual(result['known_post_request_age'],{'published_0_7d':3,'published_over_30d':1})
        self.assertEqual(result['unique_known_posts_total'],2)
        self.assertEqual(result['request_types']['query_url'],1)
        self.assertEqual(result['status_counts']['304'],1)
        self.assertEqual(result['request_types']['asset'],1)
        self.assertEqual(result['parse']['other_vhost'],1)
        self.assertEqual(result['parse']['unparsed'],1)
        s=json.dumps(result);self.assertNotIn('192.0.2',s);self.assertNotIn('secret=',s);self.assertNotIn('/new/',s);self.assertNotIn('private.example',s)
    def test_unavailable_empty(self):
        r=a.aggregate(['not a log'],[ipaddress.ip_network('192.0.2.0/24')],{},date(2026,12,31),date(2026,12,31))
        self.assertEqual(r['state'],'no_parseable_rows_in_window');self.assertNotIn('verified_search_bot',r['verification'])
    def test_valid_ranges(self):
        with self.assertRaises(ValueError):a.ranges_from_payload({'prefixes':[]})
        with self.assertRaises(ValueError):a.ranges_from_payload({'prefixes':[{'ipv4Prefix':'0.0.0.0/0'}]})
        ns=a.ranges_from_payload({'prefixes':[{'ipv4Prefix':'192.0.2.0/24'},{'ipv6Prefix':'2001:db8::/32'}]})
        self.assertTrue(a.verified_ip('::ffff:192.0.2.2',ns));self.assertFalse(a.verified_ip('googlebot.com',ns))
    def test_zero_distinguished(self):
        r=a.aggregate([line(ua='ordinary')],[ipaddress.ip_network('192.0.2.0/24')],{},date(2026,12,31),date(2026,12,31))
        self.assertEqual(r['state'],'observed');self.assertEqual(r['observed_log_days'],['2026-12-31']); self.assertEqual(r['verification'].get('verified_search_bot',0),0)
    def test_excludes_absolute_host(self):
        self.assertIsNone(a.path_for('https://sanrio-fan.site.evil.example/x'))
        self.assertEqual(a.path_for('https://sanrio-fan.site/path?a=b'),('/path',True))

if __name__=='__main__':unittest.main()
