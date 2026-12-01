"""Read and publish the reviewed character release hubs through WordPress REST."""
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
    character = batch.get('character', 'ハローキティ')
    character_slug = batch.get('catalog_slug', 'character-hellokitty')
    character_name = names[character]
    guides = [[p['id'], p['slug'], html.unescape(p['title']['rendered'])]
              for p in posts + pages if character_name.search(html.unescape(p['title']['rendered']))
              and (re.search('新作|新商品|発売予定|まとめ|一覧', p['title']['rendered'])
                   or p['slug'].startswith('character-'))]
    emit('POTENTIAL_OVERLAP', guides[:32])
    emit('CATALOG_PAGES', [[p['id'], p['slug'],p['link']] for p in pages
                           if p['slug'] in (character_slug,'characters','goods','product-details')])
    terms = (character+'新作グッズ', character+'の新作グッズ', character+' 新作グッズ')
    for kind in ('posts','pages'):
        status = 'publish,draft,pending,private,future'
        for term in terms:
            rows = wp.call(query('/wp/v2/' + kind, context='edit', status=status, search=term,
                                 per_page=30, _fields='id,slug,status,title'))
            titles = [p for p in rows if character_name.search(html.unescape(p['title']['rendered']))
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
    seeds = ['/','/characters/',f'/{character_slug}/','/category/news/',
             '/category/gacha/','/product-details/','/articles/']
    candidates = [p for p in posts if batch.get('include_slug_regex') and re.search(batch['include_slug_regex'], p['slug'])]
    candidates = candidates[:6]
    emit('RELATED_CANDIDATES', [[p['id'], p['link'], html.unescape(p['title']['rendered'])]
                                for p in candidates])
    source_paths = list(dict.fromkeys(seeds + batch['paths'] + [parse.urlsplit(p['link']).path for p in candidates]))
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


def get_item(wp, target):
    route = f"/wp/v2/{target['kind']}/{target['id']}"
    current = wp.call(route + '?context=edit')
    if current['status'] != 'publish' or current['link'] != target['url']:
        raise RuntimeError(f"Published page identity changed: {target['id']}")
    return route, current


def internal_links(site, source):
    return Counter(key for link in Markup(source).links if not link.startswith('#') and (key := normalized(site, link)))


def public_checks(send, url):
    code, final, headers, source = public_html(send, url)
    doc = Markup(source)
    robots = ' '.join((doc.meta.get('robots',''),doc.meta.get('googlebot',''),headers.get('X-Robots-Tag','')))
    if code != 200 or url != final or set(doc.canonicals) != {url} or 'noindex' in robots.lower():
        raise RuntimeError(f'Indexability check failed for {url}')
    return source, doc


def link_changes(wp, site, send, targets):
    changes = []
    for target in targets:
        route, original = get_item(wp, target)
        raw = original['content']['raw']
        present = internal_links(site, raw)
        missing = [(url,label) for url,label in target['links'] if not present[normalized(site,url)]]
        rename = target.get('rename_heading')
        rename_needed = rename and rename[1] not in raw
        if not missing and not rename_needed:
            _, page = public_checks(send,target['url'])
            public_keys = {normalized(site, link) for link in page.links}
            if any(normalized(site,url) not in public_keys for url,_ in target['links']):
                raise RuntimeError(f"Saved link is missing from the public page: {target['id']}")
            emit('LINK_ALREADY_PRESENT', {'id':target['id'],'url':target['url'],'verified':len(target['links'])})
            continue
        if original['modified_gmt'] != target['modified']:
            raise RuntimeError(f"A link target was edited after review: {target['id']}")
        items = [f'<a href="{html.escape(url,quote=True)}">{html.escape(label)}</a>' for url,label in missing]
        paragraph = '<p>' + ' · '.join(items) + '</p>'
        anchor = target.get('insert_before')
        after = target.get('insert_after')
        if rename_needed and not missing:
            if raw.count(rename[0]) != 1:
                raise RuntimeError(f"Expected heading was not found: {target['id']}")
            updated = raw.replace(*rename, 1)
        elif after:
            if raw.count(after) != 1 or len(missing) != 1:
                raise RuntimeError(f"Expected home navigation placement was not found: {target['id']}")
            updated = raw.replace(after, after + items[0].replace('<a ', '<a class="sf-pill" ', 1), 1)
        elif target.get('section_heading'):
            heading = html.escape(target['section_heading'])
            layout = target.get('section_class')
            if layout != 'sf-cats':
                raise RuntimeError('Unexpected editorial navigation layout.')
            section = '<section class="sf-box"><h2>' + heading + '</h2><div class="' + layout + '" style="display:flex;flex-wrap:wrap;gap:.45rem">' + ''.join(
                item.replace('<a ', '<a class="sf-pill" ', 1) for item in items) + '</div></section>'
            if not anchor or raw.count(anchor) != 1:
                raise RuntimeError(f"Expected navigation placement was not found: {target['id']}")
            updated = raw.replace(anchor, section + '\n' + anchor, 1)
        elif anchor:
            if raw.count(anchor) != 1:
                raise RuntimeError(f"Expected placement was not found: {target['id']}")
            updated = raw.replace(anchor, paragraph + '\n' + anchor, 1)
        else:
            if '<!-- wp:' in raw:
                paragraph = '<!-- wp:paragraph -->\n' + paragraph + '\n<!-- /wp:paragraph -->'
            updated = raw + '\n\n' + paragraph
        changes.append((target, route, original, updated, missing))
    return changes


def save_links(wp, site, send, change):
    target, route, original, updated, missing = change
    _, current = get_item(wp, target)
    if (current['modified_gmt'],current['content']['raw']) != (original['modified_gmt'],original['content']['raw']):
        raise RuntimeError(f"Concurrent content edit detected: {target['id']}")
    try:
        wp.call(route, data={'content':updated})
    except RuntimeError as exc:
        if 'HTTP 500' not in str(exc):
            raise
        # WordPress can persist content before a response-side hook fails.
        _, saved = get_item(wp, target)
        if saved['content']['raw'] != updated:
            raise
        print(f"WordPress saved the content despite HTTP 500: {target['id']}", flush=True)
    else:
        _, saved = get_item(wp, target)
    if (saved['content']['raw'] != updated or saved['meta'] != current['meta']
            or saved['featured_media'] != current['featured_media'] or saved['title'] != current['title']):
        raise RuntimeError(f"Link-only update did not preserve original fields: {target['id']}")
    source, public = public_checks(send,target['url'])
    if target.get('rename_heading'):
        expected = re.sub(r'<[^>]+>','',target['rename_heading'][1])
        if expected not in html.unescape(source):
            raise RuntimeError(f"New heading is missing from the public HTML: {target['id']}")
    live = {normalized(site, link) for link in public.links}
    if any(normalized(site,url) not in live for url,_ in missing):
        raise RuntimeError(f"New link is missing from the public HTML: {target['id']}")
    original_markup = Markup(original['content']['raw'])
    saved_markup = Markup(saved['content']['raw'])
    original_affiliates = Counter(a for a in original_markup.links if re.search(r'link\.amazon|hb\.afl\.rakuten|a\.r10\.to|amazon\.co\.jp',a))
    if original_affiliates - Counter(saved_markup.links) or original_markup.images != saved_markup.images:
        raise RuntimeError(f"An existing image or affiliate link changed: {target['id']}")
    emit('LINK_UPDATE', {'id':target['id'],'url':target['url'],'added':len(missing),'retained_affiliates':sum(original_affiliates.values())})


def verify_hub(site, send, article, item):
    url = site + '/' + article['slug'] + '/'
    source, doc = public_checks(send,url)
    rendered = Markup(item['content']['rendered'])
    required = internal_links(site, article['content'])
    actual = internal_links(site,item['content']['rendered'])
    if (doc.meta.get('description') != article['excerpt'] or required - actual
            or doc.headings['h1'] != 1 or rendered.headings['h2'] < 6 or rendered.headings['h3'] < 6):
        raise RuntimeError('The public text, headings, description or links failed verification.')
    title = re.search(r'<title[^>]*>(.*?)</title>',source,re.I|re.S)
    if not title or html.unescape(title[1]).strip() != article['seo_title']:
        raise RuntimeError('The public SEO title differs from the reviewed title.')
    for path in required:
        with send(site + parse.quote(path,safe='/') + ('/' if path != '/' else '')) as response:
            if response.status != 200 or normalized(site,response.geturl()) != path:
                raise RuntimeError(f'Internal link did not resolve to the expected resource: {path}')
    image_urls = {image for image,_ in Markup(article['content']).images}
    alt_by_url = {src:alt for src,alt in rendered.images}
    for image in image_urls:
        if not alt_by_url.get(image) or not any(image == src for src,_ in doc.images):
            raise RuntimeError('The reviewed image or its alt text is absent from the public article.')
        with send(image) as response:
            if response.status != 200 or not response.headers.get_content_type().startswith('image/') or not response.read(24):
                raise RuntimeError('A reviewed article image did not load.')
    with send(site+'/robots.txt') as response:
        rules = response.read().decode('utf-8').splitlines()
    robots = robotparser.RobotFileParser()
    robots.parse(rules)
    if not robots.can_fetch('Googlebot',url):
        raise RuntimeError('robots.txt blocks the hub.')
    schemas = re.findall(r'<script[^>]+type=["\x27]application/ld\+json["\x27][^>]*>(.*?)</script>',source,re.I|re.S)
    for schema in schemas:
        json.loads(schema)
    _, indices = sitemap_urls(send,site+'/sitemaps.xml')
    included = [index for index in indices if '/post-sitemap' in index and url in sitemap_urls(send,index)[1]]
    if not included:
        raise RuntimeError('The hub is absent from SEOPress post sitemaps.')
    _, unified = sitemap_urls(send,site+'/sitemap.xml')
    emit('HUB_VERIFIED', {'id':item['id'],'url':url,'http':200,'canonical':doc.canonicals[0],'canonical_tags':len(doc.canonicals),
         'noindex':False,'h1':doc.headings['h1'],'h2':rendered.headings['h2'],'h3':rendered.headings['h3'],
         'internal_links':sum(required.values()),'internal_destinations':len(required),'article_images':len(image_urls),
         'schema_blocks':len(schemas),'breadcrumb':'BreadcrumbList' in source,
         'seopress_sitemaps':included,'unified_sitemap':url in unified})


def publish_hub(batch, wp, site, send, seo_metadata, require_seo, upload_media):
    article = batch['article']
    url = site + '/' + article['slug'] + '/'
    if article['slug'] not in ('hello-kitty-new-goods', 'kuromi-new-goods', 'cinnamoroll-new-goods', 'pompompurin-new-goods', 'mymelody-new-goods', 'pochacco-new-goods', 'hangyodon-new-goods', 'little-twin-stars-new-goods', 'keroppi-new-goods', 'bad-badtz-maru-new-goods') or Markup(article['content']).headings['h1']:
        raise RuntimeError('Unexpected hub article identity or heading structure.')
    links = internal_links(site,article['content'])
    for target in batch['targets']:
        if not links[normalized(site,target['url'])] and target['kind'] == 'posts':
            raise RuntimeError('A related post is missing a link from the hub.')
        if not any(destination == url for destination,_ in target['links']):
            raise RuntimeError('A link edit is outside the hub scope.')
    changes = link_changes(wp,site,send,batch['targets'])
    terms = wp.call(query('/wp/v2/categories',slug='news',_fields='id'))
    if len(terms) != 1:
        raise RuntimeError('The existing news category could not be identified.')
    statuses = 'draft,publish,pending,private,future'
    lookup = query('/wp/v2/posts',context='edit',status=statuses,slug=article['slug'],_fields='id,status')
    rows = wp.call(lookup)
    if len(rows) > 1:
        raise RuntimeError('More than one post matches the hub slug.')
    lookup_page = query('/wp/v2/pages',context='edit',status=statuses,slug=article['slug'],_fields='id')
    if not rows and wp.call(lookup_page):
        raise RuntimeError('A fixed page already uses the requested hub slug.')
    artwork = article.get('cover')
    if artwork:
        uploaded = upload_media(wp,article['slug']+'-cover',artwork['filename'],artwork['alt'],artwork['jpeg_base64'])
        cover_id = uploaded['id']
    else:
        cover_id = article['featured_media']
    cover = wp.call(f'/wp/v2/media/{cover_id}?_fields=id,source_url,alt_text')
    if not cover['source_url'].startswith(site+'/wp-content/uploads/') or not cover['alt_text']:
        raise RuntimeError('The featured image did not pass media verification.')
    if artwork and artwork['alt'] != cover['alt_text']:
        raise RuntimeError('The featured image alt text differs from the approved text.')
    with send(cover['source_url']) as response:
        if response.status != 200 or not response.headers.get_content_type().startswith('image/'):
            raise RuntimeError('The featured image is unavailable to readers.')
    data = {'title':article['title'],'content':article['content'],'excerpt':article['excerpt'],
            'slug':article['slug'],'categories':[terms[0]['id']],'featured_media':cover['id'],
            'meta':seo_metadata(article)}
    if not rows:
        for kind in ('posts','pages'):
            if wp.call(query('/wp/v2/'+kind,context='edit',status=statuses,slug=article['slug'],_fields='id')):
                raise RuntimeError('The hub slug is already in use.')
        row = wp.call('/wp/v2/posts',data={**data,'status':'draft'})
    else:
        row = rows[0]
    route = '/wp/v2/posts/' + str(row['id'])
    item = wp.call(route+'?context=edit')
    if (item['slug'] != article['slug'] or item['status'] not in ('draft','publish')
            or item['title']['raw'] != article['title'] or item['content']['raw'].strip() != article['content'].strip()
            or item['featured_media'] != cover['id']):
        raise RuntimeError('The saved hub differs from the reviewed article.')
    require_seo(item,article)
    if item['status'] == 'draft':
        wp.call(route,data={'status':'publish'})
    item = wp.call(route+'?context=edit')
    if item['status'] != 'publish' or item['link'] != url:
        raise RuntimeError('WordPress did not update the public hub status or URL.')
    require_seo(item,article)
    emit('HUB_PUBLISHED',{'id':item['id'],'url':url,'status':item['status']})
    verify_hub(site,send,article,item)
    for change in changes:
        save_links(wp,site,send,change)


def audit_hub_links(batch, wp, site, send):
    posts = {normalized(site, p['link']): p for p in collection(wp, 'posts')}
    front_id = wp.call('/wp/v2/settings?context=edit&_fields=page_on_front')['page_on_front']
    chars = wp.call(query('/wp/v2/pages', slug='characters', _fields='id,link'))
    pages = {p['link']: p['id'] for p in chars}
    def read(spec):
        path, kind, post_id = spec
        url = site + path
        _, item = get_item(wp, {'kind':kind,'id':post_id,'url':url})
        body = item['content']['raw']
        rendered = item['content']['rendered']
        doc = Markup(body)
        return {'path':path,'id':post_id,'kind':kind,'modified':item['modified_gmt'],
                'title':item['title']['raw'],
                'links':[p for p in internal_links(site,body) if p in posts or p.endswith('-new-goods') or p in ('/','/characters')],
                'lead':html.unescape(re.sub(r'<[^>]+>', ' ', re.sub(r'<(?:style|script)\b.*?</(?:style|script)>','',rendered,flags=re.S|re.I)))[:430],
                'headings':re.findall(r'<h[23]\b[^>]*>[^<]{1,100}</h[23]>',body)[:10],
                'markers':re.findall(r'<!-- sf-[^>]{1,80} -->',body)[:12]}
    specs = [(p,'posts',posts[normalized(site,p)]['id']) for p in batch['hubs']]
    specs.extend([('/','pages',front_id),('/characters/','pages',pages[site+'/characters/'])])
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
        hubs = list(pool.map(read,specs))
        for h in hubs:
            emit('HUB_LINK_AUDIT',h)
        keys = {normalized(site,p) for p in batch['hubs']}
        linked = set(p for h in hubs[:len(keys)] for p in h['links'] if p in posts and p not in keys)
        for pattern in batch['names']:
            recent = [key for key,p in posts.items() if key not in keys and re.search(pattern,html.unescape(p['title']['rendered']),re.I)]
            linked.update(recent[:3])
        for h in pool.map(read,((parse.urlsplit(posts[key]['link']).path,'posts',posts[key]['id']) for key in sorted(linked))):
            emit('RELATED_LINK_AUDIT',h)


def apply_hub_links(batch, wp, site, send):
    targets = batch['targets']
    if len({target['id'] for target in targets}) != len(targets):
        raise RuntimeError('Duplicate reviewed link target.')
    destinations = {url for target in targets for url,_ in target['links']}
    for url in sorted(destinations | {target['url'] for target in targets}):
        if not normalized(site,url):
            raise RuntimeError('An editorial link is outside the site.')
        public_checks(send,url)
    changes = link_changes(wp,site,send,targets)
    for change in changes:
        save_links(wp,site,send,change)
