"""Read and publish the reviewed Hello Kitty release hub through WordPress REST."""
import concurrent.futures
import html
import json
import re
import xml.etree.ElementTree as ET
from collections import Counter
from html.parser import HTMLParser
from urllib import parse, robotparser


class Markup(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.links = []
        self.images = []
        self.meta = {}
        self.canonicals = []
        self.headings = Counter()
        self.feed(source)

    def handle_starttag(self, tag, attributes):
        attrs = dict(attributes)
        if tag == 'a' and attrs.get('href'):
            self.links.append(attrs['href'])
        if tag == 'img' and attrs.get('src'):
            self.images.append((attrs['src'], attrs.get('alt', '')))
        if tag == 'meta' and attrs.get('name'):
            self.meta[attrs['name'].lower()] = attrs.get('content', '')
        if tag == 'link' and attrs.get('rel') == 'canonical':
            self.canonicals.append(attrs.get('href'))
        if tag in ('h1', 'h2', 'h3'):
            self.headings[tag] += 1


def query(route, **fields):
    return route + '?' + parse.urlencode(fields)


def collection(wp, kind):
    route = '/wp/v2/' + kind
    rows = []
    for offset in range(0, 6000, 100):
        batch = wp.call(query(route, status='publish', per_page=100, offset=offset,
                              _fields='id,slug,link,title,featured_media,categories'))
        rows.extend(batch)
        if len(batch) < 100:
            return rows
    raise RuntimeError('WordPress inventory exceeded the bounded page count.')


def public_html(send, url):
    with send(url) as response:
        return response.status, response.geturl(), response.headers, response.read().decode('utf-8')


def sitemap_urls(send, url):
    with send(url) as response:
        root = ET.fromstring(response.read())
    return root.tag.rsplit('}', 1)[-1], [node.text for node in root.findall('./*/{*}loc') if node.text]


def normalized(site, link):
    url = parse.urlsplit(parse.urljoin(site + '/', html.unescape(link)))
    if url.netloc != parse.urlsplit(site).netloc or url.query:
        return ''
    return parse.unquote(url.path).rstrip('/') or '/'


def emit(label, data):
    print(label, json.dumps(data, ensure_ascii=False, separators=(',', ':')), flush=True)


def audit(batch, wp, site, send):
    posts = collection(wp, 'posts')
    emit('POST_COUNT',len(posts))
    pages = collection(wp, 'pages')
    settings = wp.call('/wp/v2/settings?context=edit&_fields=show_on_front,page_on_front')
    home = wp.call(f"/wp/v2/pages/{settings['page_on_front']}?context=edit")
    categories = wp.call(query('/wp/v2/categories', slug='news', _fields='id,slug,name,link'))
    emit('INVENTORY', {'posts': len(posts), 'pages': len(pages),
         'character_pages': sum(x['slug'].startswith('character-') for x in pages),
         'front_id': home['id'], 'news': categories})
    names = {name: re.compile(pattern, re.I) for name, pattern in batch['names'].items()}
    title_counts = {name:sum(bool(pat.search(html.unescape(row['title']['rendered']))) for row in posts)
                    for name,pat in names.items()}
    emit('TITLE_COUNTS', title_counts)
    kitty = names['ハローキティ']
    guides = [[p['id'], p['slug'], html.unescape(p['title']['rendered'])]
              for p in posts + pages if kitty.search(html.unescape(p['title']['rendered']))
              and (re.search('新作|新商品|発売予定|まとめ|一覧', p['title']['rendered'])
                   or p['slug'].startswith('character-'))]
    emit('POTENTIAL_OVERLAP', guides[:32])
    emit('CATALOG_PAGES', [[p['id'], p['slug'],p['link']] for p in pages
                           if p['slug'] in ('character-hellokitty','characters','goods','product-details')])
    terms = ('ハローキティ新作グッズ', 'ハローキティの新作グッズ', 'ハローキティ 新作グッズ')
    for kind in ('posts','pages'):
        status = 'publish,draft,pending,private,future'
        for term in terms:
            rows = wp.call(query('/wp/v2/' + kind, context='edit', status=status, search=term,
                                 per_page=30, _fields='id,slug,status,title'))
            titles = [p for p in rows if kitty.search(html.unescape(p['title']['rendered']))
                      and re.search('新作|新商品|発売予定', p['title']['rendered'])]
            emit('OVERLAP_SEARCH', {'kind':kind,'term':term,'matches':len(titles),
                 'public_slugs':[p['slug'] for p in titles if p['status']=='publish']})
    try:
        status, _, _, source = public_html(send, site + '/robots.txt')
        emit('ROBOTS', {'status':status,'rules':source.splitlines()})
        _, unified = sitemap_urls(send,site+'/sitemap.xml')
        _, index = sitemap_urls(send,site+'/sitemaps.xml')
        emit('SITEMAP', {'unified':len(unified),'index':index,
                         'covered_posts':sum(p['link'] in unified for p in posts)})
    except (OSError, ET.ParseError) as exc:
        emit('SITEMAP_UNAVAILABLE', type(exc).__name__)
        unified = []
    registry = {normalized(site,p['link']):('posts',p) for p in posts}
    registry.update({normalized(site,p['link']):('pages',p) for p in pages})
    seeds = ['/','/characters/','/character-hellokitty/','/category/news/',
             '/category/gacha/','/product-details/','/posts/']
    source_paths = list(dict.fromkeys(seeds + batch['paths']))
    def read(path):
        try:
            code, end, headers, source = public_html(send,site+path)
            doc = Markup(source)
            return path,(code,end,headers,doc)
        except OSError as exc:
            return path,(getattr(exc,'code',0),)
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
        scanned = dict(pool.map(read,source_paths))
    links = {path:{normalized(site, link) for link in page[3].links}
             for path,page in scanned.items() if len(page) == 4}
    for path in source_paths:
        result = scanned[path]
        if len(result) != 4:
            emit('UNAVAILABLE', [path,result[0]])
            continue
        code, end, headers, doc = result
        key = normalized(site,path)
        row = registry.get(key)
        item = {'path':path,'status':code,'canonical':doc.canonicals,
                'robots':doc.meta.get('robots','')+' '+headers.get('X-Robots-Tag',''),
                'sitemap':end in unified,'incoming':[seed for seed in seeds if key in links.get(seed,()) and seed!=path],
                'internal_count':len(links[path]-{''}),
                'examples':[a for a in doc.links if re.search(r'product-[0-9a-f]{16}/',a)][:4]}
        if row:
            kind, summary = row
            edit = wp.call(f"/wp/v2/{kind}/{summary['id']}?context=edit")
            body = edit['content']['raw']
            item.update(id=edit['id'],slug=edit['slug'],modified=edit['modified_gmt'],
                        title=edit['title']['raw'],media=edit['featured_media'],
                        body_affiliate=[a for a in Markup(body).links if re.search(r'link\.amazon|hb\.afl\.rakuten|a\.r10\.to|amazon\.co\.jp',a)][:8],
                        markers=[m for m in re.findall(r'<!--[^>]{1,100}-->',body) if 'sf-' in m][:16])
            media_id = edit['featured_media']
            if media_id:
                media = wp.call(f'/wp/v2/media/{media_id}?_fields=id,source_url,alt_text')
                item['cover'] = [media['source_url'],media['alt_text']]
            item['images'] = [(url,alt) for url,alt in Markup(body).images if url.startswith(site+'/wp-content/uploads/')][:5]
            if key == '/':
                where = body.find('新商品・コラボ記事')
                item['home_anchor'] = body[max(0,where-130):where+100] if where >= 0 else ''
        emit('PAGE', item)
