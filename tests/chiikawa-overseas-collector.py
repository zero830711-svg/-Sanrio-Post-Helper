import importlib.util
import pathlib
import unittest
from lxml import html
from unittest.mock import patch
spec=importlib.util.spec_from_file_location('collector',pathlib.Path(__file__).resolve().parents[1]/'scripts/chiikawa-overseas.py')
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
class CollectorTests(unittest.TestCase):
    def src(self,key):return next(x for x in m.SOURCES if x[0]==key)
    def test_verified_account_only_and_publication_is_not_release(self):
        day=m.today().isoformat()
        source=self.src('cn_official')
        doc=html.fromstring(f'''<a class="post-link" href="/news/detail/123.html"><div class="uname">{m.SINA_AUTHORS[source[0]]}</div><div class="time">{day} 12:00</div><div class="post-text">CHIIKAWA 新品上架</div></a><a class="post-link" href="/news/detail/124.html"><div class="uname">普通用户</div><div class="time">{day}</div><div class="post-text">CHIIKAWA 新品上架</div></a>''')
        rows=m.parse_sina(source,doc)
        self.assertEqual(len(rows),1);self.assertEqual(rows[0]['date'],day);self.assertEqual(rows[0]['dateFacts'],{})
    def test_huashan_exact_dates_and_image(self):
        a=m.today();b=a+m.dt.timedelta(days=8)
        doc=html.fromstring(f'<a href="/exhibition/chiikawa"><time>{a.strftime("%Y.%m.%d")} - {b.strftime("%Y.%m.%d")}</time><h3>Chiikawa Clinic 華山快閃店</h3><img src="/_ipx/test/https://files.huashan1914.com/photo.jpg"></a>')
        row=m.parse_huashan(self.src('huashan'),doc)[0]
        self.assertEqual(row['dateFacts'],{'event_start':a.isoformat(),'event_end':b.isoformat()});self.assertEqual(row['images'],['https://files.huashan1914.com/photo.jpg'])
    def test_korean_day_and_failed_feed_preserves_previous(self):
        self.assertEqual(m.as_day('2026년 12월 19일'),'2026-12-19')
        prev=[{'sourceId':'popcon','url':'https://www.popcondplay.com/ip/news/view/1'}]
        with patch.object(m,'fetch',side_effect=ValueError('blocked')):
            status,rows=m.collect(self.src('popcon'),prev)
        self.assertEqual(status['state'],'stale');self.assertEqual(rows,prev)
    def test_dedup_prefers_supported_photo_not_different_source(self):
        a={'identity':'same','date':'2026-12-25','url':'https://official.example/1','images':[]}
        b={'identity':'same','date':'2026-12-24','url':'https://official.example/2','images':['https://official.example/image.jpg']}
        self.assertEqual(m.merge([a,b]),[b])
    def test_distinct_clinic_announcements_have_distinct_labels(self):
        self.assertEqual(m.jp_title('吉伊卡哇诊所 上海站 第二弹预约'), 'ちいかわ診所 上海 第2弾予約案内')
        self.assertEqual(m.jp_title('吉伊卡哇诊所 深圳站 预约'), 'ちいかわ診所 深圳 入場予約案内')
    def test_non_official_photo_is_rejected(self):
        self.assertEqual(m.photos('https://www.sina.cn/', ['https://www.sina.cn/avatar.jpg','https://evil.example/x.jpg','https://wx1.sinaimg.cn/middle/official.jpg']),['https://wx1.sinaimg.cn/middle/official.jpg'])
if __name__=='__main__':unittest.main()
