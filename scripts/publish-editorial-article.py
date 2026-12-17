"""Publish one prepared editorial article through the standard WordPress REST API."""
import argparse
import base64
import json
import os
import re
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib import error, parse, request

SITE = 'https://sanrio-fan.site'


class NoRedirect(request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise RuntimeError('Redirect refused; check the configured URL.')


class WordPress:
    def __init__(self):
        user = os.environ.get('SANRIO_WP_USER', '')
        password = os.environ.get('SANRIO_WP_APP_PASSWORD', '')
        if not user or not password:
            raise RuntimeError('Set SANRIO_WP_USER and SANRIO_WP_APP_PASSWORD in GitHub Actions secrets.')
        self.auth = 'Basic ' + base64.b64encode((user + ':' + password).encode()).decode()
        self.opener = request.build_opener(NoRedirect)

    def call(self, path, data=None, binary=None, headers=None):
        if not path.startswith('/wp/v2/'):
            raise ValueError('Only standard WordPress REST routes are allowed.')
        body = binary if binary is not None else (json.dumps(data).encode() if data is not None else None)
        req = request.Request(SITE + '/wp-json' + path, data=body, headers={
            'Authorization': self.auth,
            'User-Agent': 'SanrioEditorialPublisher/1.0',
            **({'Content-Type': 'application/json'} if data is not None else {}),
            **(headers or {}),
        })
        try:
            with self.opener.open(req, timeout=45) as response:
                return json.load(response)
        except error.HTTPError as exc:
            raise RuntimeError(f'WordPress returned HTTP {exc.code}. Check account permissions and application password.') from None



def photo_content_type(filename, data):
    extension = Path(filename).suffix.lower()
    if extension in ('.jpeg', '.jpg') and data.startswith(b'\xff\xd8\xff'):
        return 'image/jpeg'
    if extension == '.png' and data.startswith(b'\x89PNG\r\n\x1a\n'):
        return 'image/png'
    if extension == '.webp' and data.startswith(b'RIFF') and data[8:12] == b'WEBP':
        return 'image/webp'
    raise RuntimeError('The image format does not match its file extension.')


def upload_media(wp, slug, filename, alt_text, encoded_image):
    rows = wp.call('/wp/v2/media?' + parse.urlencode({'slug': slug, '_fields': 'id,source_url'}))
    if rows:
        media = rows[0]
        wp.call('/wp/v2/media/' + str(media['id']), data={'alt_text': alt_text})
        return media
    try:
        image_bytes = base64.b64decode(encoded_image, validate=True)
    except (ValueError, TypeError):
        raise RuntimeError('An uploaded image is invalid.') from None
    content_type = photo_content_type(filename, image_bytes)
    if len(image_bytes) > 4 * 1024 * 1024:
        raise RuntimeError('An uploaded image exceeds 4 MB.')
    media = wp.call('/wp/v2/media', binary=image_bytes, headers={
        'Content-Type': content_type,
        'Content-Disposition': f'attachment; filename="{filename}"',
    })
    wp.call('/wp/v2/media/' + str(media['id']), data={'slug': slug, 'alt_text': alt_text})
    return media


def replace_existing_media(article, wp, existing):
    if article['slug'] != 'toptoy-sanrio-spinning-hot-spring' or existing[0]['status'] != 'publish':
        raise RuntimeError('Refusing to replace media outside the published TOPTOY article.')
    post_path = '/wp/v2/posts/' + str(existing[0]['id'])
    media_specs = [article] + article.get('gallery_images', [])
    if len(media_specs) < 2 or len(media_specs) > 20:
        raise RuntimeError('Expected between one and nineteen article photos plus a cover photo.')
    media_rows = []
    for index, spec in enumerate(media_specs):
        suffix = 'toptoy-photo-cover' if index == 0 else f'toptoy-photo-{index}'
        media_rows.append(upload_media(
            wp, article['slug'] + '-' + suffix, spec['image_filename'],
            spec['alt_text'], spec['image_base64']))
    content = article['content']
    for index, media in enumerate(media_rows):
        token = '{{image_url}}' if index == 0 else f'{{{{image_{index}_url}}}}'
        if token not in content:
            raise RuntimeError('Article content is missing a product-photo placeholder.')
        content = content.replace(token, media['source_url'])
    if '{{image_' in content:
        raise RuntimeError('A product-photo placeholder was not replaced.')
    affiliate_url = 'https://link.amazon/B06ogR7Zt'
    if content.count(affiliate_url) != 2:
        raise RuntimeError('The expected Amazon affiliate links are missing from the article.')
    wp.call(post_path, data={
        'content': content,
        'excerpt': article['excerpt'],
        'featured_media': media_rows[0]['id'],
    })
    verified = wp.call(post_path + '?context=edit')
    saved_content = verified['content']['raw']
    if (verified['status'] != 'publish' or verified['featured_media'] != media_rows[0]['id']
            or any(media['source_url'] not in saved_content for media in media_rows)
            or saved_content.count(affiliate_url) != 2):
        raise RuntimeError('The product-photo update did not pass verification.')
    print('UPDATED product photos:', verified['link'])


def update_existing_draft(article, wp, existing):
    if (existing[0]['slug'] != article['slug'] or existing[0]['status'] != 'draft'
            or article.get('status') != 'draft'):
        raise RuntimeError('Refusing to update a different or non-draft article.')
    post_path = '/wp/v2/posts/' + str(existing[0]['id'])
    current = wp.call(post_path + '?context=edit')
    if (current['slug'] != article['slug'] or current['status'] != 'draft'
            or not current.get('featured_media')):
        raise RuntimeError('The existing draft identity or featured image could not be verified.')

    media_specs = [article] + article.get('gallery_images', [])
    if len(media_specs) < 1 or len(media_specs) > 20:
        raise RuntimeError('Expected one cover photo plus at most nineteen gallery photos.')
    media_rows = []
    for index, spec in enumerate(media_specs):
        suffix = 'cover' if index == 0 else f'gallery-{index}'
        media_rows.append(upload_media(
            wp, article['slug'] + '-' + suffix, spec['image_filename'],
            spec['alt_text'], spec.get('image_base64', '')))

    content = article['content']
    for index, media in enumerate(media_rows):
        token = '{{image_url}}' if index == 0 else f'{{{{image_{index}_url}}}}'
        if token not in content:
            raise RuntimeError('Article content is missing a product-photo placeholder.')
        content = content.replace(token, media['source_url'])
    if '{{image_' in content:
        raise RuntimeError('A product-photo placeholder was not replaced.')

    wp.call(post_path, data={
        'title': article['title'],
        'content': content,
        'excerpt': article['excerpt'],
        'featured_media': media_rows[0]['id'],
    })
    verified = wp.call(post_path + '?context=edit')
    saved_content = verified['content']['raw']
    if (verified['id'] != current['id'] or verified['slug'] != article['slug']
            or verified['status'] != 'draft'
            or verified['link'] != current['link']
            or verified['featured_media'] != media_rows[0]['id']
            or any(media['source_url'] not in saved_content for media in media_rows)
            or '{{image_' in saved_content):
        raise RuntimeError('The draft update did not pass verification.')
    print('UPDATED DRAFT:', verified['link'])


def publish(article, wp):
    required = ('title', 'slug', 'excerpt', 'content', 'image_filename', 'alt_text', 'category_slug')
    if any(not article.get(key) for key in required):
        raise RuntimeError('Article data is incomplete.')
    if (not article.get('replace_existing_media')
            and not article.get('update_existing_draft')
            and not article.get('image_base64')):
        raise RuntimeError('A featured image is required for a new article.')
    if not re.fullmatch(r'[a-z0-9-]{3,80}', article['slug']):
        raise RuntimeError('Article slug has an invalid format.')
    if article.get('status') not in ('draft', 'publish'):
        raise RuntimeError('Article status must be draft or publish.')

    wp.call('/wp/v2/users/me?context=edit&_fields=id')
    slug_query = parse.urlencode({'slug': article['slug'], 'context': 'edit', '_fields': 'id,slug,status,link'})
    existing = wp.call('/wp/v2/posts?' + slug_query)
    if existing:
        if article.get('update_existing_draft'):
            update_existing_draft(article, wp, existing)
            return
        if article.get('content_update_only'):
            if existing[0]['slug'] != article['slug'] or existing[0]['status'] != 'publish':
                raise RuntimeError('Refusing to update content on a different or unpublished article.')
            post_path = '/wp/v2/posts/' + str(existing[0]['id'])
            current_post = wp.call(post_path + '?context=edit')
            if (current_post['slug'] != article['slug'] or current_post['status'] != 'publish'
                    or not current_post.get('featured_media')):
                raise RuntimeError('The published article identity or featured image could not be verified.')
            media = wp.call('/wp/v2/media/' + str(current_post['featured_media']) + '?_fields=id,source_url')
            media_url = media.get('source_url', '')
            media_parts = parse.urlsplit(media_url)
            if (media_parts.scheme != 'https'
                    or media_parts.hostname not in ('sanrio-fan.site', 'www.sanrio-fan.site')
                    or not media_parts.path.startswith('/wp-content/uploads/')
                    or media_parts.username or media_parts.password or media_parts.port or media_parts.fragment):
                raise RuntimeError('The existing featured image URL did not pass validation.')
            content = article['content']
            if content.count('{{image_url}}') != 1 or content.count('{{post_id}}') > 1:
                raise RuntimeError('The article image or share-style placeholder is invalid.')
            content = content.replace('{{image_url}}', media_url)
            content = content.replace('{{post_id}}', str(current_post['id']))
            if '{{image_url}}' in content or '{{post_id}}' in content:
                raise RuntimeError('An article placeholder was not replaced.')
            wp.call(post_path, data={'content': content})
            verified = wp.call(post_path + '?context=edit')
            saved_content = verified['content']['raw']
            if (verified['id'] != current_post['id'] or verified['slug'] != article['slug']
                    or verified['status'] != 'publish'
                    or verified['link'] != current_post['link']
                    or verified['featured_media'] != current_post['featured_media']
                    or media_url not in saved_content
                    or '店頭在庫を保証するものではありません' not in saved_content):
                raise RuntimeError('The article content update did not pass verification.')
            print('UPDATED article content:', verified['link'])
            return
        if article.get('replace_existing_media'):
            replace_existing_media(article, wp, existing)
            return
        if article.get('category_update_only'):
            if existing[0]['slug'] != article['slug'] or existing[0]['status'] != 'publish':
                raise RuntimeError('Refusing to change the category of a different or unpublished article.')
            categories = wp.call('/wp/v2/categories?' + parse.urlencode({
                'slug': article['category_slug'], '_fields': 'id'
            }))
            if not categories:
                raise RuntimeError('The requested WordPress category was not found.')
            post_path = '/wp/v2/posts/' + str(existing[0]['id'])
            wp.call(post_path, data={'categories': [categories[0]['id']]})
            verified = wp.call(post_path + '?context=edit&_fields=id,slug,status,categories,link')
            if (verified['slug'] != article['slug'] or verified['status'] != 'publish'
                    or verified['categories'] != [categories[0]['id']]):
                raise RuntimeError('The article category update did not pass verification.')
            print('UPDATED article category:', verified['link'], article['category_slug'])
            return
        replacement = article.get('replace_existing_link')
        if replacement:
            if existing[0]['slug'] != article['slug'] or existing[0]['status'] != 'publish':
                raise RuntimeError('Refusing to update an article with a different identity or status.')
            old_url = replacement.get('old')
            new_url = replacement.get('new')
            old_parts = parse.urlsplit(old_url or '')
            new_parts = parse.urlsplit(new_url or '')
            if (old_parts.scheme != 'https' or old_parts.hostname != 'www.amazon.co.jp'
                    or new_parts.scheme != 'https' or new_parts.hostname != 'link.amazon'
                    or new_url not in article['content']):
                raise RuntimeError('Affiliate link replacement is not valid for this article.')
            post_path = '/wp/v2/posts/' + str(existing[0]['id'])
            current = wp.call(post_path + '?context=edit')['content']['raw']
            old_count = current.count(old_url)
            if old_count == 0 and current.count(new_url) == 2:
                print('ALREADY updated article links:', existing[0]['link'])
                return
            if old_count != 2:
                raise RuntimeError('Expected exactly two original product links before replacement.')
            updated = current.replace(old_url, new_url)
            wp.call(post_path, data={'content': updated})
            verified = wp.call(post_path + '?context=edit')
            saved_content = verified['content']['raw']
            if (verified['status'] != 'publish' or verified['link'] != existing[0]['link']
                    or old_url in saved_content or saved_content.count(new_url) != 2):
                raise RuntimeError('Updated affiliate links did not pass verification.')
            print('UPDATED article links:', verified['link'])
            return
        print('SKIP existing article:', existing[0]['link'])
        return

    categories = wp.call('/wp/v2/categories?' + parse.urlencode({'slug': article['category_slug'], '_fields': 'id'}))
    if not categories:
        raise RuntimeError('The requested WordPress category was not found.')

    media_slug = article['slug'] + '-cover'
    media_rows = wp.call('/wp/v2/media?' + parse.urlencode({'slug': media_slug, '_fields': 'id,source_url'}))
    if media_rows:
        media = media_rows[0]
    else:
        try:
            image_bytes = base64.b64decode(article['image_base64'], validate=True)
        except (ValueError, TypeError):
            raise RuntimeError('The featured image data is invalid.') from None
        content_type = photo_content_type(article['image_filename'], image_bytes)
        if len(image_bytes) > 4 * 1024 * 1024:
            raise RuntimeError('The featured image exceeds 4 MB.')
        media = wp.call('/wp/v2/media', binary=image_bytes, headers={
            'Content-Type': content_type,
            'Content-Disposition': f'attachment; filename="{article["image_filename"]}"',
        })
        wp.call('/wp/v2/media/' + str(media['id']), data={
            'slug': media_slug,
            'alt_text': article['alt_text'],
        })

    if '{{image_url}}' not in article['content']:
        raise RuntimeError('Article content is missing the image placeholder.')
    content = article['content'].replace('{{image_url}}', media['source_url'])
    if '{{image_url}}' in content:
        raise RuntimeError('Article image URL replacement failed.')
    saved = wp.call('/wp/v2/posts', data={
        'title': article['title'],
        'slug': article['slug'],
        'status': article['status'],
        'content': content,
        'excerpt': article['excerpt'],
        'categories': [categories[0]['id']],
        'featured_media': media['id'],
    })
    if '{{post_id}}' in content:
        if content.count('{{post_id}}') != 1:
            raise RuntimeError('The post-ID placeholder must appear exactly once.')
        content = content.replace('{{post_id}}', str(saved['id']))
        wp.call('/wp/v2/posts/' + str(saved['id']), data={'content': content})
    verified = wp.call('/wp/v2/posts/' + str(saved['id']) + '?context=edit')
    saved_content = verified['content']['raw']
    if (verified['status'] != article['status'] or verified['featured_media'] != media['id']
            or media['source_url'] not in saved_content or '{{post_id}}' in saved_content
            or ('sanrio-gacha-share-buttons' in saved_content
                and ('postid-' + str(saved['id'])) not in saved_content)):
        raise RuntimeError('Saved article did not pass verification.')
    print('PUBLISHED:' if verified['status'] == 'publish' else 'DRAFT:', verified['link'])



REVIEW_BATCH = re.compile(r'publish-reviewed-sanrio-(\d{8}(?:-\d{2})?)\.json')
REVIEW_MARKER = re.compile(r'\[sanrio-reviewed-(\d{8}(?:-\d{2})?)\]$')


def reviewed_batch_target(path):
    event_path = os.environ.get('GITHUB_EVENT_PATH')
    if not event_path:
        return path.name if REVIEW_BATCH.fullmatch(path.name) else None
    event = json.loads(Path(event_path).read_text(encoding='utf-8'))
    head = event.get('head_commit') or {}
    marker = REVIEW_MARKER.search(head.get('message', '').strip())
    return f'publish-reviewed-sanrio-{marker[1]}.json' if marker else None


def article_post(wp, article):
    query = parse.urlencode({
        'slug': article['slug'], 'context': 'edit',
        'status': 'draft,publish,pending,private,future',
        '_fields': 'id,slug,status,link',
    })
    matches = wp.call('/wp/v2/posts?' + query)
    if len(matches) > 1:
        raise RuntimeError('More than one post has the requested slug.')
    return matches[0] if matches else None


def verify_reviewed_draft(wp, article, row):
    item = wp.call(f"/wp/v2/posts/{row['id']}?context=edit")
    media_id = item['featured_media']
    if not media_id or item['slug'] != article['slug'] or item['title']['raw'] != article['title']:
        raise RuntimeError('The article title, slug or featured image differs from the reviewed draft.')
    media = wp.call(f'/wp/v2/media/{media_id}?context=edit')
    url = media['source_url']
    site_media = SITE + '/wp-content/uploads/'
    expected_content = article['content'].replace('{{image_url}}', url)
    if (not url.startswith(site_media) or media['alt_text'] != article['alt_text']
            or item['content']['raw'].strip() != expected_content.strip()
            or any(source not in item['content']['rendered'] for source in article['sources'])):
        raise RuntimeError('The saved content, links or media alt text differs from the reviewed draft.')
    return item, media


def seo_metadata(article):
    return {'_seopress_titles_title': article['seo_title'], '_seopress_titles_desc': article['excerpt']}


def require_seo(item, article):
    if any(item['meta'].get(key) != value for key, value in seo_metadata(article).items()):
        raise RuntimeError('SEOPress title or description differs from the reviewed draft.')


def stage_reviewed(wp, article):
    row = article_post(wp, article)
    if row is None:
        for term in article['match_terms']:
            query = parse.urlencode({
                'search': term, 'context': 'edit', '_fields': 'id',
                'status': 'draft,publish,pending,private,future', 'per_page': 1,
            })
            if wp.call('/wp/v2/posts?' + query):
                raise RuntimeError(f'Related post requires review for: {term}')
        publish(article, wp)
        row = article_post(wp, article)
    if not row or row['status'] != 'draft':
        raise RuntimeError('Expected a new or previously staged draft.')
    item, media = verify_reviewed_draft(wp, article, row)
    wp.call(f"/wp/v2/media/{media['id']}", data={
        'caption': '図解作成：Sanrio fan info JP。データ出典は本文の図解下に記載。',
    })
    item = wp.call(f"/wp/v2/posts/{item['id']}", data={'meta': seo_metadata(article)})
    require_seo(item, article)
    print('REVIEWED DRAFT', item['id'], article['slug'], 'MEDIA', media['id'], flush=True)


class PublishedPage(HTMLParser):
    def __init__(self):
        super().__init__()
        self.in_title = False
        self.titles = []
        self.descriptions = []
        self.canonicals = []
        self.links = set()
        self.alts = set()
        self.images = set()

    def handle_starttag(self, tag, attributes):
        attrs = dict(attributes)
        if tag == 'title':
            self.in_title = True
        if tag == 'meta' and attrs.get('name', '').lower() == 'description':
            self.descriptions.append(attrs.get('content'))
        if tag == 'link' and attrs.get('rel') == 'canonical':
            self.canonicals.append(attrs.get('href'))
        if tag == 'a':
            self.links.add(attrs.get('href'))
        if tag == 'img':
            self.alts.add(attrs.get('alt'))
            self.images.update(value for key, value in attributes if key in ('src', 'data-src'))

    def handle_endtag(self, tag):
        if tag == 'title':
            self.in_title = False

    def handle_data(self, data):
        if self.in_title:
            self.titles.append(data)


def public_request(url):
    return request.urlopen(request.Request(url, headers={'User-Agent': 'SanrioEditorialPublisher/1.0'}), timeout=35)


def verify_anonymous(article, item, media):
    expected_url = f"{SITE}/{article['slug']}/"
    if item['link'] != expected_url:
        raise RuntimeError('WordPress returned an unexpected public URL.')
    with public_request(f"{SITE}/wp-json/wp/v2/posts/{item['id']}") as response:
        public_post = json.load(response)
    if (public_post['status'] != 'publish' or public_post['link'] != expected_url
            or public_post['featured_media'] != media['id']
            or media['source_url'] not in public_post['content']['rendered']):
        raise RuntimeError('The anonymous WordPress REST response failed verification.')
    with public_request(expected_url) as response:
        if response.geturl() != expected_url:
            raise RuntimeError('The public article URL unexpectedly redirects.')
        public_html = response.read().decode('utf-8')
    page = PublishedPage()
    page.feed(public_html)
    if (''.join(page.titles).strip() != article['seo_title']
            or set(page.descriptions) != {article['excerpt']}
            or set(page.canonicals) != {expected_url}):
        raise RuntimeError('The public title, meta description or canonical URL failed verification.')
    if (article['alt_text'] not in page.alts
            or not set(article['sources']).issubset(page.links)):
        raise RuntimeError('The public article is missing its image alt text or sources.')
    if not any(media['source_url'] in url for url in page.images if url):
        raise RuntimeError('The public article HTML is missing the reviewed image URL.')
    with public_request(media['source_url']) as response:
        if not response.headers.get_content_type().startswith('image/') or not response.read(32):
            raise RuntimeError('The anonymous image URL did not return an image.')
    print('PUBLISHED AND VERIFIED', item['id'], expected_url, 'MEDIA', media['id'], flush=True)


def revise_published_article(batch, wp):
    article = batch['article']
    post_id = int(article['id'])
    route = f'/wp/v2/posts/{post_id}'
    url = f"{SITE}/{article['slug']}/"
    current = wp.call(route + '?context=edit')
    if (current['id'] != post_id or current['status'] != 'publish' or current['link'] != url
            or current['modified_gmt'] != article['expected_modified_gmt']):
        raise RuntimeError('The reviewed post changed before publication.')
    old_content = current['content']['raw']
    old_meta = {key: current['meta'].get(key, '') for key in seo_metadata(article)}
    if old_meta != article['expected_seo']:
        raise RuntimeError('SEO settings changed since review.')
    from publish_character_hub import link_changes, save_links

    gallery = prepare_feature_gallery(article, wp)
    featured_media_id = current['featured_media']
    if gallery:
        featured_photo = article['original_gallery'][0]
        stem = Path(featured_photo['file']).stem
        candidates = wp.call('/wp/v2/media?' + parse.urlencode({'slug': stem, '_fields': 'id,source_url,alt_text'}))
        if len(candidates) != 1 or (candidates[0]['source_url'], candidates[0]['alt_text']) != gallery[0]:
            raise RuntimeError('The revised featured photo does not match the reviewed upload.')
        featured_media_id = candidates[0]['id']
    original = PublishedPage()
    original.feed(old_content)
    replacement = PublishedPage()
    replacement.feed(article['content'])
    retained_links = original.links.copy()
    for old, new in article.get('official_link_replacements', {}).items():
        if (old not in retained_links or new not in replacement.links or
                any(parse.urlsplit(link).scheme != 'https' or parse.urlsplit(link).netloc != 'www.sanrio.co.jp'
                    for link in (old, new))):
            raise RuntimeError('Invalid official source replacement.')
        retained_links.remove(old)
    # Post 264's former book CTA resolves to the unrelated TOP TOY hot spring figure.
    if post_id == 264 and current['slug'] == 'pompompurin-team-purin-sealbook':
        retained_links.discard('https://link.amazon/B0e0UBUS5')
    affiliate_removals = set(article.get('affiliate_link_removals', []))
    marketplace_hosts = {
        'www.amazon.co.jp', 'hb.afl.rakuten.co.jp', 'brandavenue.rakuten.co.jp', 'item.rakuten.co.jp',
    }
    if any(link not in original.links or link in replacement.links
           or parse.urlsplit(link).scheme != 'https'
           or parse.urlsplit(link).netloc not in marketplace_hosts
           for link in affiliate_removals):
        raise RuntimeError('Invalid affiliate link removal.')
    retained_links.difference_update(affiliate_removals)
    expected_images = original.images | {src for src, _ in gallery}
    if expected_images != replacement.images or not retained_links.issubset(replacement.links):
        raise RuntimeError('The revision would remove an existing image or link.')
    with public_request(url) as response:
        html = response.read().decode()
        before = PublishedPage()
        before.feed(html)
        if (response.status != 200 or response.geturl() != url or set(before.canonicals) != {url}
                or 'noindex' in str(response.headers.get('X-Robots-Tag', '')).lower()
                or re.search(r'<meta[^>]*(?:robots|googlebot)[^>]*noindex', html, re.I)):
            raise RuntimeError('The original page has an indexing or canonical issue.')
    targets = batch.get('targets', [])
    if any(target['url'] not in replacement.links or any(dest != url for dest, _ in target['links'])
           for target in targets):
        raise RuntimeError('A related link edit is outside the article scope.')
    changes = link_changes(wp, SITE, public_request, targets)
    with open(os.environ['GITHUB_STEP_SUMMARY'], 'a', encoding='utf-8') as summary:
        from html import escape
        summary.write(f"Original published post {post_id}, {current['modified_gmt']} UTC\n\n")
        summary.write('<details><summary>Previous public content and SEO settings</summary><pre>')
        summary.write(escape(old_content) + '\n' + escape(json.dumps(old_meta, ensure_ascii=False)))
        summary.write('</pre></details>\n')
    latest = wp.call(route + '?context=edit')
    if any(latest[key] != current[key] for key in ('modified_gmt','content','meta','featured_media','status','link')):
        raise RuntimeError('A concurrent edit was detected.')
    fields = {'content': article['content'], 'excerpt': article['excerpt'], 'meta': seo_metadata(article)}
    if article.get('post_title'):
        fields['title'] = article['post_title']
    if gallery:
        fields['featured_media'] = featured_media_id
    if 'tags' in article:
        fields['tags'] = sorted(set(current['tags']) | set(article['tags']))
    wp.call(route, data=fields)
    saved = wp.call(route + '?context=edit')
    require_seo(saved, article)
    with public_request(SITE + '/wp-json' + route) as response:
        public = json.load(response)
    if (public['status'] != 'publish' or public['link'] != url or public['id'] != post_id
            or public['featured_media'] != featured_media_id
            or article['verify_text'] not in public['content']['rendered']):
        raise RuntimeError('Public REST verification failed.')
    with public_request(url) as response:
        html = response.read().decode()
        page = PublishedPage()
        page.feed(html)
        if (response.status != 200 or response.geturl() != url or set(page.canonicals) != {url}
                or set(page.descriptions) != {article['excerpt']} or article['verify_text'] not in html
                or ''.join(page.titles).strip() != article['seo_title']
                or not replacement.links.issubset(page.links)
                or any(src not in page.images or alt not in page.alts for src, alt in gallery)):
            raise RuntimeError('Anonymous public HTML verification failed.')
    if gallery:
        print('PRODUCT PHOTOS VERIFIED', len(gallery), flush=True)
    print('Verified published revision', post_id, url)
    for change in changes:
        save_links(wp, SITE, public_request, change)


def verify_photo_pixels(original, served):
    from shutil import which
    from subprocess import DEVNULL, run
    from tempfile import TemporaryDirectory

    tool = which('magick') or which('compare')
    if not tool:
        raise RuntimeError('ImageMagick is required to verify the served photo.')
    with TemporaryDirectory() as scratch:
        downloaded = Path(scratch) / 'served.jpg'
        downloaded.write_bytes(served)
        command = [tool, 'compare'] if Path(tool).name == 'magick' else [tool]
        result = run(command + ['-metric', 'AE', str(original), str(downloaded), 'null:'],
                     stdout=DEVNULL, capture_output=False, stderr=DEVNULL, timeout=30)
        if result.returncode != 0:
            raise RuntimeError('The served photo pixels differ from the uploaded original.')
    print('WordPress file bytes differ; all image pixels match.', flush=True)


def prepare_feature_gallery(article, wp):
    from hashlib import sha256

    gallery = []
    pending_checks = []
    for photo in article.get('original_gallery', []):
        path = Path(__file__).resolve().parents[1] / photo['file']
        original = path.read_bytes()
        if sha256(original).hexdigest() != photo['sha256']:
            raise RuntimeError('A product photo failed its integrity check.')
        token = photo['token']
        if article['content'].count(token) != 1:
            raise RuntimeError('Expected exactly one placeholder for each product photo.')
        media = upload_media(wp, path.stem, path.name, photo['alt'],
                             base64.b64encode(original).decode('ascii'))
        src = media['source_url']
        if not src.startswith(SITE + '/wp-content/uploads/'):
            raise RuntimeError('The product photo URL is outside WordPress media.')
        pending_checks.append((path, photo, src))
        article['content'] = article['content'].replace(token, src)
        gallery.append((src, photo['alt']))
    for path, photo, src in pending_checks:
        with public_request(src) as response:
            served = response.read()
        if sha256(served).hexdigest() not in {photo['sha256'], photo.get('pixel_identical_public_sha256')}:
            verify_photo_pixels(path, served)
    return gallery


def publish_single_feature(batch, wp):
    from publish_character_hub import link_changes, public_checks, save_links

    article = batch['article']
    original_photo = article.get('original_photo')
    if original_photo:
        from hashlib import sha256

        photo_path = Path(__file__).resolve().parents[1] / original_photo['file']
        binary = photo_path.read_bytes()
        if sha256(binary).hexdigest() != original_photo['sha256']:
            raise RuntimeError('The original product photo failed its integrity check.')
        article['image_base64'] = base64.b64encode(binary).decode('ascii')
    url = f"{SITE}/{article['slug']}/"
    targets = batch['targets']
    keep_as_draft = batch.get('keep_as_draft', False)
    if keep_as_draft and (article['status'] != 'draft' or targets):
        raise RuntimeError('A draft-only feature must stay unpublished and have no backlink edits.')
    links = PublishedPage()
    links.feed(article['content'])
    if any(target['url'] not in links.links or any(dest != url for dest, _ in target['links'])
           for target in targets):
        raise RuntimeError('A related link edit is outside the article scope.')
    changes = link_changes(wp, SITE, public_request, targets)
    row = article_post(wp, article)
    if row is None:
        for code in article['codes']:
            search = parse.urlencode({
                'search': code, 'context': 'edit', 'per_page': 1,
                'status': 'draft,publish,pending,private,future', '_fields': 'id',
            })
            if wp.call('/wp/v2/posts?' + search):
                raise RuntimeError(f'Existing editorial content requires review for {code}.')
    if row is None and original_photo and article.get('original_gallery'):
        upload_media(wp, article['slug'] + '-cover', article['image_filename'],
                     article['alt_text'], article['image_base64'])
    gallery = prepare_feature_gallery(article, wp)
    if row is None:
        publish(article, wp)
        row = article_post(wp, article)
    if not row or row['status'] not in ('draft', 'publish'):
        raise RuntimeError('The article is missing or has an unexpected status.')
    if keep_as_draft and row['status'] != 'draft':
        raise RuntimeError('A draft-only feature must target an unpublished draft.')
    route = f"/wp/v2/posts/{row['id']}"
    current = wp.call(route + '?context=edit')
    media = wp.call(f"/wp/v2/media/{current['featured_media']}?_fields=id,source_url,alt_text")
    if original_photo:
        with public_request(media['source_url']) as response:
            verified_hashes = {original_photo['sha256']}
            if original_photo.get('pixel_identical_public_sha256'):
                verified_hashes.add(original_photo['pixel_identical_public_sha256'])
            served = response.read()
            if sha256(served).hexdigest() not in verified_hashes:
                verify_photo_pixels(photo_path, served)
    content = article['content'].replace('{{image_url}}', media['source_url'])
    if (current['title']['raw'] != article['title'] or current['content']['raw'].strip() != content.strip()
            or media['alt_text'] != article['alt_text']):
        raise RuntimeError('The saved draft differs from the reviewed article.')
    if current['status'] == 'draft':
        fields = {'meta': seo_metadata(article)}
        if article.get('tags'):
            fields['tags'] = article['tags']
        current = wp.call(route, data=fields)
        require_seo(current, article)
        if keep_as_draft:
            if current['status'] != 'draft' or current['featured_media'] != media['id']:
                raise RuntimeError('The staged feature is not a draft with the reviewed image.')
            print('FEATURE DRAFT VERIFIED', current['id'], 'MEDIA', media['id'], flush=True)
            return
        wp.call(route, data={'status': 'publish'})
    item = wp.call(route + '?context=edit')
    require_seo(item, article)
    verify_anonymous(article, item, media)
    page_source, _ = public_checks(public_request, url)
    if gallery:
        page = PublishedPage()
        page.feed(page_source)
        if any(src not in page.images or alt not in page.alts for src, alt in gallery):
            raise RuntimeError('A product image or alt text is missing from the public article.')
        print('PRODUCT PHOTOS VERIFIED', len(gallery) + 1, flush=True)
    for change in changes:
        save_links(wp, SITE, public_request, change)


def add_feature_click_tracking(batch, wp):
    from html import escape
    from runpy import run_path

    tracking = run_path(str(Path(__file__).with_name('instrument-affiliate-click-tracking.py')))
    url = f"{SITE}/{batch['slug']}/"
    route = f"/wp/v2/posts/{int(batch['id'])}"
    current = wp.call(route + '?context=edit')
    if current['link'] != url or current['status'] != 'publish':
        raise RuntimeError('The tracking target does not match the published article.')
    original = current['content']['raw']
    if any(code not in original for code in batch['codes']):
        raise RuntimeError('The expected products are missing from the article.')
    content, counts = tracking['instrument'](original)
    if counts != {'amazon': 3, 'rakuten': 3}:
        raise RuntimeError('Expected six marketplace links.')
    related_event = 'related_article_click'
    handler = escape(
        "if(typeof window.gtag==='function'){window.gtag('event','related_article_click',"
        "{link_url:this.href,link_text:(this.innerText||this.textContent||'').trim(),transport_type:'beacon'});}",
        quote=True,
    )
    related_hits = 0

    def track_related(match):
        nonlocal related_hits
        tag = match[0]
        if tracking['attr'](tag, 'href') not in batch['related']:
            return tag
        related_hits += 1
        if tracking['attr'](tag, tracking['MARKER']) == related_event:
            return tag
        if tracking['attr'](tag, 'onclick'):
            raise RuntimeError('A related link has another click handler.')
        return tag[:-1] + f' data-sf-ga4-event="{related_event}" onclick="{handler}">'

    content = tracking['OPEN_TAG_RE'].sub(track_related, content)
    if related_hits != len(batch['related']):
        raise RuntimeError('The expected related article links are missing.')
    latest = wp.call(route + '?context=edit')
    if latest['content']['raw'] != original or latest['modified_gmt'] != current['modified_gmt']:
        raise RuntimeError('The article changed during tracking setup.')
    if original != content:
        wp.call(route, data={'content': content})
    with public_request(url) as response:
        source = response.read().decode('utf-8')
    markers = {event: source.count(f'data-sf-ga4-event="{event}"')
               for event in [*tracking['EVENTS'].values(), related_event]}
    if list(markers.values()) != [3, 3, related_hits]:
        raise RuntimeError('The tracking markers did not survive public rendering.')
    print('FEATURE TRACKING VERIFIED', url, markers)


def add_feature_photos(batch, wp):
    from hashlib import sha256
    from html import escape

    url = f"{SITE}/{batch['slug']}/"
    route = f"/wp/v2/posts/{int(batch['id'])}"
    current = wp.call(route + '?context=edit')
    if current['link'] != url or current['status'] != 'publish':
        raise RuntimeError('The photo target does not match the published article.')
    original = current['content']['raw']
    content = original
    photos = []
    cover_id = None
    cover_anchor = batch.get('cover_anchor')
    if cover_anchor and sum(p['anchor'] == cover_anchor for p in batch['photos']) != 1:
        raise RuntimeError('Select exactly one reviewed photo for the cover.')
    for photo in batch['photos']:
        level = photo.get('heading_level', 3)
        size = photo.get('square_size', 900)
        if level not in (2, 3) or not isinstance(size, int) or not 100 <= size <= 2400:
            raise RuntimeError('Invalid reviewed photo placement or size.')
        heading = re.compile(fr'<h{level} id="' + re.escape(photo['anchor']) + fr'">[^<]+</h{level}>')
        if len(heading.findall(original)) != 1:
            raise RuntimeError('The expected product heading was not found.')
        path = Path(__file__).resolve().parents[1] / photo['file']
        binary = path.read_bytes()
        if sha256(binary).hexdigest() != photo['sha256']:
            raise RuntimeError('An attached photo failed the integrity check.')
        slug = path.stem
        media = upload_media(wp, slug, path.name, photo['alt'], base64.b64encode(binary).decode('ascii'))
        src = media['source_url']
        if photo['anchor'] == cover_anchor:
            cover_id = media['id']
        if not src.startswith(SITE + '/wp-content/uploads/'):
            raise RuntimeError('WordPress returned an unexpected media URL.')
        with public_request(src) as response:
            if response.headers.get_content_type() != 'image/jpeg':
                raise RuntimeError('The served media is not a JPEG.')
            served = response.read()
        if sha256(served).hexdigest() != photo['sha256']:
            if not batch.get('verify_pixel_identical_if_reencoded'):
                raise RuntimeError('The public image differs from the attached original.')
            verify_photo_pixels(path, served)
        if src not in content:
            figure = (
                '\n<figure class="wp-block-image size-large"><img src="' + escape(src, quote=True)
                + '" alt="' + escape(photo['alt'], quote=True)
                + f'" width="{size}" height="{size}" style="max-width:100%;height:auto;object-fit:contain" loading="lazy" decoding="async"></figure>\n'
            )
            content = heading.sub(lambda match: match[0] + figure, content, count=1)
        photos.append((photo, src))
    latest = wp.call(route + '?context=edit')
    if latest['content']['raw'] != original or latest['modified_gmt'] != current['modified_gmt']:
        raise RuntimeError('The article changed during photo preparation.')
    featured_id = current['featured_media']
    if cover_id:
        if featured_id not in (0, cover_id):
            raise RuntimeError('A different featured image was added after review.')
        featured_id = cover_id
    if content != original or current['featured_media'] != featured_id:
        wp.call(route, data={'content': content, 'featured_media': featured_id})
    saved = wp.call(route + '?context=edit')
    if (saved['content']['raw'].strip() != content.strip() or saved['featured_media'] != featured_id
            or saved['title'] != current['title'] or saved['meta'] != current['meta']):
        raise RuntimeError('WordPress did not save the expected photo update.')
    with public_request(url) as response:
        page = PublishedPage()
        page.feed(response.read().decode('utf-8'))
    for photo, src in photos:
        if photo['alt'] not in page.alts or src not in page.images:
            raise RuntimeError('An original product photo is missing from the public article.')
    print('FEATURE PHOTOS VERIFIED', url, len(photos), flush=True)


def replace_feature_amazon_link(batch, wp):
    from html import escape, unescape

    url = f"{SITE}/{batch['slug']}/"
    route = f"/wp/v2/posts/{int(batch['id'])}"
    new_url = batch['amazon_url']
    destination = parse.urlsplit(new_url)
    is_product_url = (
        destination.scheme == 'https' and destination.netloc == 'www.amazon.co.jp'
        and re.fullmatch(r'/dp/[A-Z0-9]{10}', destination.path)
        and bool(parse.parse_qs(destination.query).get('tag'))
    )
    if not is_product_url and not re.fullmatch(r'https://link\.amazon/[A-Za-z0-9]+', new_url):
        raise RuntimeError('Invalid Amazon affiliate link.')
    search_term = batch.get('search_term', 'SANG-701CY')
    label = 'Amazonで商品を見る' if is_product_url else 'Amazonで見る'
    post = wp.call(route + '?context=edit')
    if post['status'] != 'publish' or post['link'] != url:
        raise RuntimeError('Unexpected article identity.')
    original = post['content']['raw']
    if search_term not in original:
        raise RuntimeError('The confirmed product was not found in the article.')
    links = re.findall(r'<a\b[^>]+>[^<]+</a>', original)
    candidates = []
    for link in links:
        href = re.search(r'\bhref="([^"]+)"', link)
        if not href or 'data-sf-ga4-event="amazon_affiliate_click"' not in link:
            continue
        old_url = unescape(href[1])
        parts = parse.urlsplit(old_url)
        if old_url == new_url or (parts.hostname == 'www.amazon.co.jp' and parts.path == '/s'
                                  and parse.parse_qs(parts.query).get('k') == [search_term]):
            candidates.append((link, href))
    if len(candidates) != 1:
        raise RuntimeError('Expected one tracked Amazon link for the product.')
    link, href = candidates[0]
    updated = link[:href.start(1)] + escape(new_url, quote=True) + link[href.end(1):]
    updated = re.sub(r'>Amazonで(?:探す|見る|商品を見る)</a>$', f'>{label}</a>', updated)
    if f'>{label}</a>' not in updated:
        raise RuntimeError('The Amazon button label did not match.')
    content = original.replace(link, updated, 1)
    latest = wp.call(route + '?context=edit')
    if latest['content']['raw'] != original or latest['modified_gmt'] != post['modified_gmt']:
        raise RuntimeError('A concurrent edit was detected.')
    if content != original:
        wp.call(route, data={'content': content})
    with public_request(url) as response:
        source = response.read().decode('utf-8')
    if not any(new_url in unescape(anchor) and 'amazon_affiliate_click' in anchor
               for anchor in re.findall(r'<a\b[^>]+>', source)):
        raise RuntimeError('The public Amazon link or click tracking is missing.')
    print('AMAZON PRODUCT LINK VERIFIED', url, flush=True)


def insert_feature_photo_section(batch, wp):
    from publish_character_hub import public_checks

    route = f"/wp/v2/posts/{int(batch['id'])}"
    url = f"{SITE}/{batch['slug']}/"
    post = wp.call(route + '?context=edit')
    if post['status'] != 'publish' or post['link'] != url:
        raise RuntimeError('The photo section target does not match the published article.')
    original = post['content']['raw']
    anchor = batch['insert_before']
    marker = batch['section_id']
    if original.count(anchor) != 1:
        raise RuntimeError('The section placement was not found.')
    gallery = prepare_feature_gallery(batch, wp)
    section = batch['content']
    if original.count(f'id="{marker}"') > 1:
        raise RuntimeError('The photo section is already duplicated.')
    if f'id="{marker}"' in original:
        if section not in original:
            raise RuntimeError('An existing photo section needs review.')
    else:
        latest = wp.call(route + '?context=edit')
        if latest['content']['raw'] != original or latest['modified_gmt'] != post['modified_gmt']:
            raise RuntimeError('The article changed during photo preparation.')
        content = original.replace(anchor, section + '\n' + anchor, 1)
        wp.call(route, data={'content': content})
        saved = wp.call(route + '?context=edit')
        if saved['content']['raw'].strip() != content.strip() or saved['featured_media'] != post['featured_media']:
            raise RuntimeError('The saved photo section did not pass verification.')
    source, _ = public_checks(public_request, url)
    page = PublishedPage()
    page.feed(source)
    if f'id="{marker}"' not in source or any(src not in page.images or alt not in page.alts for src, alt in gallery):
        raise RuntimeError('A course map or its alt text is missing from the public article.')
    print('COURSE MAPS VERIFIED', url, len(gallery), flush=True)


def correct_published_tags(batch, wp):
    route = f"/wp/v2/posts/{int(batch['id'])}"
    current = wp.call(route + '?context=edit')
    url = f"{SITE}/{batch['slug']}/"
    if (current['status'] != 'publish' or current['link'] != url
            or current['modified_gmt'] != batch['expected_modified_gmt']
            or sorted(current['tags']) != sorted(batch['expected_tags'])):
        raise RuntimeError('The published taxonomy target changed after review.')
    tags = sorted(set(batch['tags']))
    wp.call(route, data={'tags': tags})
    with public_request(SITE + '/wp-json' + route + '?_fields=tags,link') as response:
        saved = json.load(response)
    if saved['link'] != url or sorted(saved['tags']) != tags:
        raise RuntimeError('Published tags did not match the requested tags.')
    print('PUBLISHED TAGS VERIFIED', current['id'], tags, flush=True)


def publish_text_feature(batch, wp):
    """Publish a reviewed article whose source images cannot be republished."""
    from publish_character_hub import link_changes, public_checks, save_links

    article = batch['article']
    slug = article['slug']
    if not re.fullmatch(r'[a-z0-9-]{3,80}', slug):
        raise RuntimeError('Invalid text feature slug.')
    if any(k in article for k in ('image_base64', 'original_photo', 'original_gallery', 'featured_media')):
        raise RuntimeError('Text features may not include a photo.')
    if re.search(r'<\s*(?:img|picture|iframe|script)\b|\{\{[^}]+\}\}', article['content'], re.I):
        raise RuntimeError('Text feature contains unexpected embedded content.')
    url = f'{SITE}/{slug}/'
    links = PublishedPage()
    links.feed(article['content'])
    if not set(article['sources']).issubset(links.links):
        raise RuntimeError('Text feature is missing a source or merchant link.')
    targets = batch['targets']
    if any(item['url'] not in links.links or any(dest != url for dest, _ in item['links']) for item in targets):
        raise RuntimeError('A related link edit is outside the article scope.')
    changes = link_changes(wp, SITE, public_request, targets)
    row = article_post(wp, article)
    if row is None:
        for code in article['codes']:
            dup = parse.urlencode({'search': code, 'context': 'edit', 'per_page': 1,
                                   'status': 'draft,publish,pending,private,future', '_fields': 'id'})
            if wp.call('/wp/v2/posts?' + dup):
                raise RuntimeError('Existing editorial content requires review for ' + code)
        terms = wp.call('/wp/v2/categories?' + parse.urlencode({'slug': article['category_slug'], '_fields': 'id,slug'}))
        if len(terms) != 1 or terms[0]['slug'] != article['category_slug']:
            raise RuntimeError('The requested editorial category was not found.')
        row = wp.call('/wp/v2/posts', data={
            'status': 'draft', 'title': article['title'], 'slug': slug, 'content': article['content'],
            'excerpt': article['excerpt'], 'categories': [terms[0]['id']], 'tags': article['tags'],
            'meta': seo_metadata(article),
        })
    route = f"/wp/v2/posts/{row['id']}"
    current = wp.call(route + '?context=edit')
    if (current['slug'] != slug or current['status'] not in ('draft', 'publish')
            or current['title']['raw'] != article['title'] or current['featured_media']
            or current['content']['raw'].strip() != article['content'].strip()
            or sorted(current['tags']) != sorted(article['tags'])):
        raise RuntimeError('The saved text article differs from the reviewed draft.')
    require_seo(current, article)
    if current['status'] == 'draft':
        wp.call(route, data={'status': 'publish'})
    with public_request(SITE + '/wp-json' + route) as response:
        live = json.load(response)
    if live['status'] != 'publish' or live['link'] != url or live['featured_media']:
        raise RuntimeError('The anonymous WordPress response did not match the text feature.')
    source, _ = public_checks(public_request, url)
    page = PublishedPage()
    page.feed(source)
    if (''.join(page.titles).strip() != article['seo_title']
            or set(page.descriptions) != {article['excerpt']}
            or not set(article['sources']).issubset(page.links)):
        raise RuntimeError('The public title, metadata or merchant links did not match the draft.')
    print('PUBLISHED AND VERIFIED', live['id'], url, flush=True)
    for change in changes:
        save_links(wp, SITE, public_request, change)


def process_reviewed_batch(batch, wp):
    if batch['mode'] == 'publish_text_feature':
        publish_text_feature(batch, wp)
        return
    if batch['mode'] == 'correct_published_tags':
        correct_published_tags(batch, wp)
        return
    if batch['mode'] == 'feature_photo_section':
        insert_feature_photo_section(batch, wp)
        return
    if batch['mode'] == 'feature_amazon_link':
        replace_feature_amazon_link(batch, wp)
        return
    if batch['mode'] == 'feature_product_photos':
        add_feature_photos(batch, wp)
        return
    if batch['mode'] == 'feature_click_tracking':
        add_feature_click_tracking(batch, wp)
        return
    if batch['mode'] == 'publish_single_feature':
        publish_single_feature(batch, wp)
        return
    if batch['mode'] == 'character_hub_publish':
        from publish_character_hub import publish_hub
        publish_hub(batch, wp, SITE, public_request, seo_metadata, require_seo, upload_media)
        return
    if batch['mode'] == 'character_hub_audit':
        from publish_character_hub import audit
        audit(batch, wp, SITE, public_request)
        return
    if batch['mode'] == 'hub_links_audit':
        from publish_character_hub import audit_hub_links
        audit_hub_links(batch, wp, SITE, public_request)
        return
    if batch['mode'] == 'hub_links_apply':
        from publish_character_hub import apply_hub_links
        apply_hub_links(batch, wp, SITE, public_request)
        return
    if batch['mode'] == 'revise_published':
        for article in batch.get('revisions', [batch.get('article')]):
            revise_published_article({**batch, 'article': article}, wp)
        return
    mode = batch['mode']
    articles = batch['articles']
    if len(articles) != 3 or len({article['slug'] for article in articles}) != 3:
        raise RuntimeError('The reviewed batch must contain three distinct drafts.')
    if mode == 'draft':
        failures = []
        for article in articles:
            try:
                stage_reviewed(wp, article)
            except (RuntimeError, error.URLError, ValueError, KeyError, OSError) as exc:
                detail = str(exc) if isinstance(exc, RuntimeError) else type(exc).__name__
                print('DRAFT FAILED', article['slug'], detail, file=sys.stderr, flush=True)
                failures.append(article['slug'])
        if failures:
            raise RuntimeError('One or more reviewed drafts failed.')
        return
    article = next((article for article in articles if article['slug'] == batch.get('active_slug')), None)
    if mode != 'publish' or article is None:
        raise RuntimeError('A reviewed article must be selected explicitly for publication.')
    row = article_post(wp, article)
    if not row or row['id'] != batch.get('reviewed_post_id') or row['status'] not in ('draft', 'publish'):
        raise RuntimeError('The reviewed WordPress post ID or status could not be verified.')
    draft, media = verify_reviewed_draft(wp, article, row)
    require_seo(draft, article)
    if draft['status'] == 'draft':
        wp.call(f"/wp/v2/posts/{draft['id']}", data={'status': 'publish'})
    saved = wp.call(f"/wp/v2/posts/{draft['id']}?context=edit")
    if saved['status'] != 'publish':
        raise RuntimeError('WordPress did not publish the selected draft.')
    require_seo(saved, article)
    verify_anonymous(article, saved, media)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('article_json')
    args = parser.parse_args()
    try:
        path = Path(args.article_json)
        reviewed_target = reviewed_batch_target(path)
        if path.name == reviewed_target:
            process_reviewed_batch(json.loads(path.read_text(encoding='utf-8')), WordPress())
        elif not reviewed_target and not REVIEW_BATCH.fullmatch(path.name):
            publish(json.loads(path.read_text(encoding='utf-8')), WordPress())
    except (RuntimeError, error.URLError, ValueError, KeyError, OSError) as exc:
        print(str(exc) if isinstance(exc, RuntimeError) else 'Operation failed; inspect configuration and article data.', file=sys.stderr)
        sys.exit(1)
