"""Bounded daily audit of the public WordPress origin. No credentials, no writes.

Run: python3 scripts/sanrio_seo_monitor.py [--smoke] [--dir seo-results]
The optional state.json holds only public paths, hashes and issue codes. Loss of
that cache starts a new baseline; the report never infers search engine indexing.
"""
import argparse
from collections import Counter, defaultdict
from datetime import datetime, timezone, timedelta
from hashlib import sha256
from html.parser import HTMLParser
from http.client import HTTPException
import json
from pathlib import Path
import re
import time
from urllib import error, parse, request, robotparser
import xml.etree.ElementTree as ET

SITE = 'https://sanrio-fan.site'
UA = 'SanrioFanSiteAudit'
CORE = ('/', '/characters/', '/articles/')
PRIORITY = ('/goods/', '/product-details/', '/character-cinnamoroll/')
MAP_LIMIT, PAGE_LIMIT, LINK_LIMIT = 4, 24, 3
MAX_BYTES = 6 * 1024 * 1024
JST = timezone(timedelta(hours=9))


def digest(text):
    return sha256(text.encode('utf-8')).hexdigest()[:24]


def public_path(raw, base=None):
    """Only plain public pages. Reject queries even if they would be harmless."""
    try:
        if not raw or len(raw) > 1800 or re.search(r'[?\\\x00-\x1f\x7f]', raw):
            return None
        u = parse.urlsplit(parse.urljoin(SITE + base, raw) if base else raw)
        if u.scheme != 'https' or u.netloc != 'sanrio-fan.site' or (u.fragment and not base):
            return None
        path = parse.unquote(u.path or '/', errors='strict')
        if (not path.startswith('/') or '//' in path or
                re.search(r'[?%#;\\\x00-\x1f\x7f]', path) or
                re.search(r'/(?:\.|wp-|xmlrpc\b|admin\b|feed\b|search\b|logout\b|login\b|checkout\b|cart\b|my-account\b|go\b|out\b|affiliate\b|trackback\b)', path, re.I) or
                re.search(r'\.(?:php\d*|cgi|exe|pdf|zip|jpg|png|webp|jpeg|gif|css|js|svg|json)(?:$|/)', path, re.I)):
            return None
        return parse.quote(path, safe='/-._~')
    except (TypeError, ValueError):
        return None


class NoRedirect(request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def fetch(path):
    if public_path(SITE + path) != path:
        raise ValueError('out of scope')
    req = request.Request(SITE + path, headers={'User-Agent': UA + '/1.0 (public SEO check)',
                                               'Accept-Encoding': 'identity'})
    start = time.monotonic()
    try:
        try:
            response = request.build_opener(NoRedirect).open(req, timeout=45)
        except error.HTTPError as exc:
            response = exc
        with response:
            ms = round((time.monotonic() - start) * 1000)
            data = response.read(MAX_BYTES + 1) if response.code == 200 else b''
            return response.code, ms, response.headers, data
    except (OSError, error.URLError, HTTPException, EOFError):
        return 0, None, {}, b''


class Head(HTMLParser):
    def __init__(self):
        super().__init__()
        self.lang = ''
        self.desc, self.canon, self.robots, self.links = [], [], [], []
        self.body = False

    def handle_starttag(self, tag, attrs):
        a = {k: v or '' for k, v in attrs}
        if tag == 'html':
            self.lang = a.get('lang', '').lower()
        elif tag == 'body':
            self.body = True
        elif tag == 'a' and a.get('href') and len(self.links) < 2500:
            self.links.append(a['href'])
        elif not self.body and tag == 'meta':
            name = a.get('name', '').lower().strip()
            value = ' '.join(a.get('content', '').split())
            if name == 'description':
                self.desc.append(value)
            elif name in ('robots', 'googlebot', 'bingbot'):
                self.robots.append(value)
        elif not self.body and tag == 'link' and 'canonical' in a.get('rel', '').lower().split():
            self.canon.append(a.get('href', ''))


def inspect_html(path, html, robots_header):
    doc = Head()
    doc.feed(html)
    doc.close()
    issues = []
    if not doc.body:
        issues.append('missing_body')
    if re.search(r'\b(?:noindex|none)\b', ' '.join(doc.robots + [robots_header]), re.I):
        issues.append('noindex')
    if not doc.canon:
        issues.append('canonical_missing')
    elif any(public_path(u) != path for u in doc.canon):
        issues.append('canonical_mismatch')
    if len(doc.canon) > 1:
        issues.append('canonical_multiple')
    if len(doc.desc) > 1:
        issues.append('description_multiple')
        if len(set(doc.desc)) > 1:
            issues.append('description_conflict')
    if not doc.desc or not all(doc.desc):
        issues.append('description_missing')
    threshold = 80 if doc.lang.startswith('ja') else 50
    if any(0 < len(v) < threshold for v in doc.desc):
        issues.append('description_short')
    links = {p for u in doc.links if (p := public_path(u, path)) and not p.endswith(('.xml', '.txt'))}
    return issues, [len(v) for v in doc.desc[:5]], sorted({digest(v) for v in doc.desc if v}), links


def parse_xml(data):
    # UTF-8 only; never expand declarations in an unexpected XML document.
    text = data.decode('utf-8-sig')
    if re.search(r'<!DOCTYPE|<!ENTITY|\x00', text, re.I):
        raise ValueError('unexpected declaration')
    root = ET.fromstring(text)
    kind = root.tag.split('}')[-1]
    tag = {'urlset': 'url', 'sitemapindex': 'sitemap'}.get(kind)
    if not tag:
        raise ValueError('unknown sitemap')
    locs = [n.findtext('{*}loc', '').strip() for n in root.findall('{*}' + tag)]
    if not locs or len(locs) > 50000:
        raise ValueError('sitemap size')
    return kind, locs


class Audit:
    def __init__(self, previous, day, smoke=False, get=fetch, pause=time.sleep, priority=False):
        self.previous, self.day, self.smoke = previous, day, smoke
        self.priority = PRIORITY if priority else ()
        self.get, self.pause = get, pause
        self.records, self.links, self.issues = {}, {}, defaultdict(set)
        self.maps, self.urls = set(), set()
        self.stopped = False
        self.complete = True
        self.bad = 0
        self.retried = False
        self.delay = 2
        self.rules = robotparser.RobotFileParser()
        self.pages = {}

    def read(self, path, role):
        if self.stopped:
            return None
        if path in self.records:
            return None
        if role != 'robots' and not self.rules.can_fetch(UA, SITE + path):
            self.issues[path].add('audit_disallowed')
            return None
        if self.records:
            self.pause(self.delay)
        status, ms, headers, data = self.get(path)
        # A timeout on the first request would lose the entire daily snapshot.
        # At most one retry per run, only for transport failure on robots.txt.
        if role == 'robots' and status == 0:
            self.retried = True
            self.pause(12)
            status, ms, headers, data = self.get(path)
        self.records[path] = row = {'role': role, 'status': status, 'ttfb_ms': ms}
        if role == 'robots' and self.retried:
            row['transport_retries'] = 1
            row['first_attempt_transport_error'] = True
            if status == 200:
                self.issues[path].add('transport_recovered')
        row['response_bytes'] = len(data)
        if role in ('key', 'priority', 'rotating') and len(data) > 1024 * 1024:
            self.issues[path].add('html_over_1mib')
        cache = headers.get('X-LiteSpeed-Cache', '').lower()
        if cache in ('hit', 'miss'):
            row['cache'] = cache
        if ms is not None and ms > 5000:
            self.issues[path].add('ttfb_over_5s')
        self.bad = self.bad + 1 if status == 0 or status >= 500 else 0
        if status in (403, 429) or self.bad >= 2 or (status >= 500 and headers.get('Retry-After')):
            self.stopped = True
            self.issues[path].add('stopped_for_server')
        if status != 200:
            self.issues[path].add(f'http_{status}' if status else 'transport_error')
            return None
        if len(data) > MAX_BYTES:
            self.issues[path].add('oversize')
            return None
        return data, headers

    def discover(self):
        res = self.read('/robots.txt', 'robots')
        if res is None:
            self.complete = False
            return
        lines = res[0].decode('utf-8-sig', 'replace').splitlines()
        if not any(re.match(r'^\s*user-agent\s*:', s, re.I) for s in lines):
            self.issues['/robots.txt'].add('robots_invalid')
            self.complete = False
            return
        self.rules.parse(lines)
        rate = self.rules.request_rate(UA)
        self.delay = max(self.delay, self.rules.crawl_delay(UA) or 0,
                         rate.seconds / max(1, rate.requests) if rate else 0)
        if self.delay > 10:
            self.issues['/robots.txt'].add('long_crawl_delay')
            self.complete = False
            return
        pending = self.rules.site_maps() or []
        if not pending:
            self.issues['/robots.txt'].add('sitemap_not_declared')
            pending = [SITE + '/sitemap.xml']
        while pending and not self.stopped and len(self.maps) < MAP_LIMIT:
            path = public_path(pending.pop(0))
            if not path or not path.endswith('.xml'):
                self.issues['/robots.txt'].add('sitemap_location_excluded')
                self.complete = False
                continue
            if path in self.maps:
                self.issues[path].add('sitemap_repeated')
                continue
            self.maps.add(path)
            res = self.read(path, 'sitemap')
            if res is None:
                self.complete = False
                continue
            try:
                kind, locs = parse_xml(res[0])
            except (ET.ParseError, ValueError):
                self.issues[path].add('sitemap_invalid')
                self.complete = False
                continue
            if kind == 'sitemapindex':
                pending.extend(locs)
                continue
            for loc in locs:
                child = public_path(loc)
                if not child or child.endswith(('.xml', '.txt')):
                    self.issues[path].add('sitemap_url_excluded')
                    continue
                if child in self.urls:
                    self.issues[child].add('sitemap_duplicate_url')
                self.urls.add(child)
        if pending:
            self.complete = False
            self.issues['/robots.txt'].add('sitemap_partial')
        if not self.urls:
            self.issues['/robots.txt'].add('no_sitemap_urls')
            self.complete = False
        if self.complete:
            if len(self.urls) < self.previous.get('total', 0) * .8:
                self.issues['/robots.txt'].add('sitemap_drop_20pct')
            for path in set(CORE) - self.urls:
                self.issues[path].add('core_missing_in_sitemap')

    def page(self, path, role):
        for agent in ('bingbot', 'googlebot'):
            if not self.rules.can_fetch(agent, SITE + path):
                self.issues[path].add(agent + '_robots_block')
        res = self.read(path, role)
        if res is None:
            return
        data, headers = res
        if 'html' not in headers.get('Content-Type', '').lower():
            self.issues[path].add('not_html')
            return
        html = data.decode('utf-8', 'replace')
        try:
            flags, lengths, hashes, links = inspect_html(path, html, headers.get('X-Robots-Tag', ''))
        except (ValueError, AssertionError):
            self.issues[path].add('html_parse_failed')
            return
        self.issues[path].update(flags)
        self.records[path]['description_chars'] = lengths
        self.pages[path] = [self.day, hashes]
        for link in sorted(links):
            self.links.setdefault(link, path)

    def run(self):
        self.discover()
        old_pages = self.previous.get('pages', {})
        if self.urls:
            pool = sorted(self.urls - set(CORE) - set(self.priority), key=digest)
            if pool:
                start = (self.day * PAGE_LIMIT) % len(pool)
                pool = (pool[start:] + pool[:start])[:PAGE_LIMIT]
            targets = (*CORE[:2], *self.priority) if self.smoke else (*CORE, *self.priority, *pool)
            for path in targets:
                if self.stopped:
                    break
                self.page(path, 'key' if path in CORE else ('priority' if path in self.priority else 'rotating'))
            extras = sorted(set(self.links) - self.records.keys(),
                            key=lambda p: (p in self.urls, digest(str(self.day) + p)))
            for path in extras[:0 if self.smoke else LINK_LIMIT]:
                if self.stopped:
                    break
                if self.read(path, 'link') is not None or path in self.records:
                    self.records[path]['linked_from'] = self.links[path]
        # Cross-day duplicates use only hashes, not content or metadata text.
        history = {p: v for p, v in old_pages.items()
                   if (p in self.urls or not self.complete) and 0 <= self.day - v[0] <= 60}
        history.update(self.pages)
        same = defaultdict(list)
        for p, (_, hashes) in history.items():
            for key in hashes:
                same[key].append(p)
        for group in same.values():
            if len(group) > 1:
                for p in group:
                    if p in self.pages:
                        self.issues[p].add('description_reused')
                        self.records[p]['also_seen'] = sorted(set(group) - {p})[:2]
        current = {digest(p) + ':' + f: [p, f] for p in self.issues for f in self.issues[p]}
        prior = self.previous.get('seen', {})
        # A resolved issue may regress tomorrow. Forget it only on a full recheck.
        verified = {digest(p) for p in self.pages}
        if self.complete:
            verified.update(digest(p) for p in self.maps | {'/robots.txt'})
        ok_links = {digest(p) for p, row in self.records.items()
                    if row['role'] == 'link' and row['status'] == 200}
        cache = {}
        for k, day in prior.items():
            key, _, reason = k.partition(':')
            if k not in current and (key in verified or
                                     (key in ok_links and reason.startswith('http_'))):
                continue
            if 0 <= self.day - day <= 45:
                cache[k] = day
        new = sorted(current[k] for k in current if k not in cache)
        alerts = [[p, f] for p, f in new if f.startswith(('http_4', 'http_5')) or
                  f in ('transport_error', 'noindex', 'canonical_mismatch', 'bingbot_robots_block',
                        'googlebot_robots_block', 'core_missing_in_sitemap', 'sitemap_drop_20pct',
                        'sitemap_invalid', 'robots_invalid', 'no_sitemap_urls',
                        'transport_recovered', 'ttfb_over_5s', 'html_over_1mib')]
        cache.update(dict.fromkeys(current, self.day))
        state = {'total': len(self.urls) if self.complete else self.previous.get('total', 0),
                 'seen': cache, 'pages': history}
        counts = Counter(f for _, f in current.values())
        report = {'origin': SITE, 'mode': 'smoke' if self.smoke else 'daily',
                  'sitemap_urls': len(self.urls), 'sitemap_complete': self.complete,
                  'paused': self.stopped, 'checked_html': len(self.pages),
                  'attempts': len(self.records) + int(self.retried),
                  'baseline': not self.previous, 'findings': dict(sorted(counts.items())),
                  'alerts': alerts[:50], 'new_count': len(new), 'new': new[:100], 'requests': self.records,
                  'issues': {p: sorted(v) for p, v in self.issues.items() if v},
                  'fingerprint': digest(','.join(sorted(current)))}
        return report, state


def main():
    args = argparse.ArgumentParser()
    args.add_argument('--dir', type=Path, default=Path('seo-results'))
    args.add_argument('--smoke', action='store_true')
    opts = args.parse_args()
    opts.dir.mkdir(exist_ok=True, parents=True)
    cache = opts.dir / 'state.json'
    old = json.loads(cache.read_text()) if cache.exists() and not opts.smoke else {}
    now = datetime.now(JST)
    report, state = Audit(old, now.date().toordinal(), opts.smoke, priority=True).run()
    report['at_jst'] = now.isoformat(timespec='seconds')
    for name, payload in [('report.json', report), ('state.json', state)]:
        if not (opts.smoke and name == 'state.json'):
            (opts.dir / name).write_text(json.dumps(payload, separators=(',', ':')), encoding='utf-8')
    summary = {k: v for k, v in report.items() if k not in ('requests', 'issues', 'new')}
    print(json.dumps(summary, separators=(',', ':')))
    if report['alerts']:
        print(f"::warning::{len(report['alerts'])} new priority findings. See report.json.")
    if report['paused'] or not report['sitemap_complete'] or not report['checked_html']:
        raise SystemExit(1)


if __name__ == '__main__':
    main()
