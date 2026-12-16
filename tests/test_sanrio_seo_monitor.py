"""Local-only fixtures. No network, credentials or WordPress installation needed."""
import json
from unittest import TestCase

from scripts.sanrio_seo_monitor import Audit, CORE, SITE, inspect_html, parse_xml, public_path

ROBOTS = b'User-agent: *\nDisallow: /wp-admin/\nSitemap: https://sanrio-fan.site/sitemap.xml\n'


def sitemap(paths):
    return ('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" '
            'xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">' +
            ''.join(f'<url><loc>{SITE}{p}</loc><image:image><image:loc>https://invalid.example</image:loc>'
                    '</image:image></url>' for p in paths) + '</urlset>').encode()


def doc(p, desc=None):
    return (f'<html lang="ja"><head><meta name="description" content="{desc or p * 90}">'
            f'<link rel="canonical" href="{SITE}{p}"></head><body>'
            '<a href="/broken/#fragment">Go</a><a href="?secret=SECRET">hidden</a>'
            '<a href="https://other.example/x">out</a></body></html>').encode()


class MonitorTests(TestCase):
    def run_audit(self, overrides=None, day=100, previous=None, smoke=False):
        self.calls, self.delays = [], []
        pages = {p: doc(p) for p in (*CORE, *[f'/p{i}/' for i in range(80)])}
        pages.update({'/sitemap.xml': sitemap(pages), '/robots.txt': ROBOTS,
                      '/broken/': 404, **(overrides or {})})

        def get(p):
            self.calls.append(p)
            value = pages[p]
            if type(value) is int:
                return value, 6100, {'Location': 'https://other.example/SECRET'}, b''
            return 200, 360, {'Content-Type': 'text/html'}, value

        return Audit(previous or {}, day, smoke, get, self.delays.append).run()

    def test_guard_and_normalization(self):
        for raw in ('https://thirdparty.example/', 'https://sanrio-fan.site@other.example/',
                    'http://sanrio-fan.site/', '/api/?key=SECRET', '/x/%3fhidden',
                    '/%2ewell-known/', '/wp-admin/', '/WP-JSON/wp/v2/', '/feed/',
                    '/%252f/%252e', '/logout/', '/wp-login.php', '//other.example',
                    '/posts/%2e%2e/admin/', '/cart', '/foo#frag?invalid'):
            self.assertIsNone(public_path(raw, '/'), raw)
        self.assertEqual(public_path('/tag/猫/#x', '/'), '/tag/%E7%8C%AB/')
        self.assertEqual(public_path(SITE + '/tag/%e7%8c%ab/'), '/tag/%E7%8C%AB/')
        self.assertIsNone(public_path('/relative/'))

    def test_tags_and_robots(self):
        html = ('<html lang="ja"><head><meta name="description" content="短い">'
                '<meta name="description" content="別"><link rel="canonical" href="https://other.example/">'
                '<link rel="canonical" href="https://sanrio-fan.site/">'
                '<meta name="BINGBOT" content="noindex,nofollow"></head><body></body></html>')
        issues, sizes, hashes, _ = inspect_html('/', html, '')
        self.assertEqual(set(issues), {'canonical_mismatch', 'canonical_multiple', 'description_short',
                                      'description_conflict', 'description_multiple', 'noindex'})
        self.assertEqual(sizes, [2, 1])
        self.assertEqual(len(hashes), 2)
        self.assertEqual(set(inspect_html('/', '<body>', 'googlebot: noindex')[0]),
                         {'canonical_missing', 'description_missing', 'noindex'})

    def test_rotation_low_load_and_dedup(self):
        r, state = self.run_audit()
        a = {p for p in self.calls if p.startswith('/p')}
        self.assertEqual(len(a), 24)
        self.assertEqual(len(self.calls), len(set(self.calls)))
        self.assertLessEqual(len(self.calls), 35)
        self.assertEqual(self.delays, [2] * (len(self.calls)-1))
        self.assertEqual(r['checked_html'], 27)
        self.assertIn(['/broken/', 'http_404'], r['alerts'])
        self.assertEqual(r['requests']['/broken/']['linked_from'], '/')
        self.assertNotIn('SECRET', json.dumps([r, state]))
        same, _ = self.run_audit(previous=state)
        self.assertEqual(r['fingerprint'], same['fingerprint'])
        self.assertEqual(same['new_count'], 0)
        r2, _ = self.run_audit(day=101, previous=state)
        self.assertEqual(r2['alerts'], [])
        self.assertFalse(a & set(self.calls))

    def test_cross_day_duplicates_and_regression(self):
        r, st = self.run_audit({'/characters/': doc('/characters/', 'short')}, smoke=True)
        self.assertEqual(len(self.calls), 4)
        before = self.run_audit({'/': doc('/', 'short')}, day=101, previous=st, smoke=True)[0]
        self.assertNotIn('description_reused', before['findings'])  # characters changed
        prior = {'pages': {'/p1/': st['pages']['/characters/']}}
        after, _ = self.run_audit({'/': doc('/', 'short')}, day=101, previous=prior, smoke=True)
        self.assertEqual(after['requests']['/']['also_seen'], ['/p1/'])
        _, clean = self.run_audit(day=102, previous=st, smoke=True)
        again, _ = self.run_audit({'/characters/': doc('/characters/', 'short')},
                                  day=103, previous=clean, smoke=True)
        self.assertIn(['/characters/', 'description_short'], again['new'])

    def test_retry_only_robots_transport_not_http(self):
        r, _ = self.run_audit({'/robots.txt': 0}, smoke=True)
        self.assertEqual(self.calls, ['/robots.txt'] * 2)
        self.assertEqual(self.delays, [12])
        self.assertEqual(r['attempts'], 2)
        self.assertIn(['/robots.txt', 'transport_error'], r['alerts'])
        for status in (403, 429, 503):
            self.run_audit({'/robots.txt': status}, smoke=True)
            self.assertEqual(self.calls, ['/robots.txt'])

    def test_halt_and_redirect(self):
        for status in (403, 429):
            r, _ = self.run_audit({'/': status})
            self.assertTrue(r['paused'])
            self.assertEqual(len(self.calls), 3)
        r, _ = self.run_audit({'/': 500, '/characters/': 503})
        self.assertTrue(r['paused'])
        self.assertEqual(len(self.calls), 4)
        r, _ = self.run_audit({'/': 302}, smoke=True)
        self.assertEqual(r['findings']['http_302'], 1)
        self.assertNotIn('SECRET', json.dumps(r))

    def test_nested_xml_disallowed_paths_and_shrink(self):
        index = b'<sitemapindex><sitemap><loc>https://sanrio-fan.site/sub.xml</loc></sitemap></sitemapindex>'
        overrides = {'/sitemap.xml': index, '/sub.xml': sitemap((*CORE, '/', '/wp-admin/', '/?token=SECRET')),
                     '/robots.txt': ROBOTS + b'User-agent: bingbot\nDisallow: /characters/\n'}
        r, _ = self.run_audit(overrides, previous={'total': 100}, smoke=True)
        self.assertEqual(r['sitemap_urls'], 3)
        for flag in ('bingbot_robots_block', 'sitemap_drop_20pct', 'sitemap_duplicate_url', 'sitemap_url_excluded'):
            self.assertIn(flag, r['findings'])
        self.assertNotIn('SECRET', json.dumps(r))
        self.assertNotIn('/wp-admin/', self.calls)
        with self.assertRaises(ValueError):
            parse_xml(b'<!DOCTYPE data><data/>')
        r, _ = self.run_audit({'/sitemap.xml': b'<html>oops'})
        self.assertFalse(r['sitemap_complete'])
        self.assertEqual(len(self.calls), 2)
