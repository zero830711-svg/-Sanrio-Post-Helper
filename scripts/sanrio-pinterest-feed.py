#!/usr/bin/env python3
"""One photo-led Pinterest RSS pin/day. Never republish retailer API photos or overwrite existing pins."""
from __future__ import annotations
import datetime as dt
import email.utils
import ftplib
import hashlib
import html
import io
import json
import os
from pathlib import Path
import re
import ssl
import urllib.parse as parse
import urllib.request as request
import xml.etree.ElementTree as ET
from PIL import Image, ImageDraw, ImageFont, ImageOps

HOME='https://sanrio-fan.site/'
FILE='sf-pinterest-feed.xml'
DIR='sf-pinterest-pins'
JST=dt.timezone(dt.timedelta(hours=9))
START=dt.date(2026,12,27)
PHOTO_START=dt.date(2027,1,1)
ROOT=Path(__file__).resolve().parents[1]
MANIFEST=ROOT/'config/pinterest-approved-photos.json'
FONT='/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'
BOLD='/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc'
MAX_PHOTO=12*1024*1024

class NoRedirect(request.HTTPRedirectHandler):
    def redirect_request(self,*args): return None

def fetch(url,timeout=25,max_bytes=MAX_PHOTO):
    with request.build_opener(NoRedirect()).open(request.Request(url,headers={'User-Agent':'Sanrio fan info editorial RSS verification/2.0'}),timeout=timeout) as r:
        if r.status!=200: raise ValueError('HTTP status')
        data=r.read(max_bytes+1)
    if len(data)>max_bytes:raise ValueError('response too large')
    return data

def clean(s):return ' '.join(html.unescape(re.sub(r'<[^>]+>',' ',s or '')).split())
def article_url(u):
    return isinstance(u,str) and bool(re.fullmatch(r'https://sanrio-fan\.site/[a-zA-Z0-9][a-zA-Z0-9-]{1,180}/',u))

def photo_url(u):
    # Only explicitly cleared, immutable local uploaded photos. No Rakuten/Amazon API/CDN, arbitrary URLs, or redirects.
    return isinstance(u,str) and bool(re.fullmatch(r'https://sanrio-fan\.site/wp-content/uploads/(?:[a-zA-Z0-9_-]+/)*[a-zA-Z0-9_.-]+\.(?:jpg|jpeg|png|webp)',u,re.I))

def read_manifest(raw):
    v=json.loads(raw)
    if not isinstance(v,dict) or v.get('schema')!=1 or not isinstance(v.get('entries'),list) or len(v['entries'])>100:
        raise ValueError('approval manifest')
    seen=set();out=[]
    for item in v['entries']:
        if not isinstance(item,dict):raise ValueError('approval record')
        link=item.get('article_url');id=item.get('article_id');title=item.get('short_title')
        if not article_url(link) or type(id) is not int or id<1 or id in seen or not isinstance(title,str) or not 1<=len(title.strip())<=52 or clean(title)!=title:
            raise ValueError('article approval')
        if item.get('kind') not in ('product','theme') or item.get('approved_for_pinterest') is not True:
            raise ValueError('approval must explicitly cover Pinterest')
        photos=item.get('photos')
        if not isinstance(photos,list) or not 1<=len(photos)<=3:raise ValueError('approved photos')
        if item['kind']=='theme' and len(photos)<2:raise ValueError('theme requires two distinct approved photos')
        urls=set()
        for photo in photos:
            if not isinstance(photo,dict) or not photo_url(photo.get('url')) or photo['url'] in urls or not re.fullmatch(r'[0-9a-f]{64}',str(photo.get('sha256',''))):
                raise ValueError('photo identity')
            urls.add(photo['url'])
            rights=photo.get('rights');evidence=photo.get('evidence')
            if rights not in ('owner_photo','licensed_for_pinterest_composite','licensed_for_pinterest_original') or (rights!='licensed_for_pinterest_original' and photo.get('composite_allowed') is not True) or (rights=='licensed_for_pinterest_original' and photo.get('original_allowed') is not True):
                raise ValueError('photo rights')
            if rights=='owner_photo':
                if evidence!='owner-confirmed':raise ValueError('owner permission not confirmed')
            else:
                if not isinstance(evidence,str) or not re.fullmatch(r'https://[^\s<>]+',evidence) or parse.urlsplit(evidence).username or parse.urlsplit(evidence).password:
                    raise ValueError('license evidence')
            credit=photo.get('credit','')
            if not isinstance(credit,str) or len(credit)>40 or credit!=clean(credit) or (rights!='owner_photo' and not credit):
                raise ValueError('photo credit')
        seen.add(id);out.append(item)
    return out

def approved_image(photo,loader=fetch):
    data=loader(photo['url'])
    if hashlib.sha256(data).hexdigest()!=photo['sha256']:raise ValueError('photo hash changed')
    with Image.open(io.BytesIO(data)) as original:
        if original.format not in ('JPEG','PNG','WEBP') or getattr(original,'n_frames',1)!=1:raise ValueError('image format')
        if original.width*original.height>25_000_000:raise ValueError('image dimensions')
        im=ImageOps.exif_transpose(original).convert('RGBA')
    if min(im.size)<400 or max(im.size)<650:raise ValueError('photo resolution')
    return im

def original_photo(photo,loader=fetch):
    # Retain the exact licensed file bytes. No card, resizing, crop or re-encoding.
    data=loader(photo['url'])
    approved_image(photo,lambda _:data)
    with Image.open(io.BytesIO(data)) as source:
        fmt=source.format
        source.verify()
    if fmt not in ('JPEG','PNG'):raise ValueError('original Pinterest format')
    return data,('jpg' if fmt=='JPEG' else 'png'),('image/jpeg' if fmt=='JPEG' else 'image/png')

def art(item,images):
    if len(images)!=len(item['photos']) or not images:raise ValueError('photo required')
    im=Image.new('RGB',(1000,1500),'#fff5f8');d=ImageDraw.Draw(im)
    d.rounded_rectangle((36,36,964,1464),radius=42,fill='white',outline='#ead2df',width=4)
    def font(n,b=False):return ImageFont.truetype(BOLD if b else FONT,n)
    def ctr(t,y,f,fill):d.text((500,y),t,font=f,fill=fill,anchor='mt')
    d.rounded_rectangle((66,65,934,143),radius=24,fill='#f7dce7')
    ctr('Sanrio fan info JP  |  非公式ファン情報',84,font(30,True),'#74354f')
    # Preserve the full photo; no crop, overlay, distortion or AI image replacement.
    def panel(img,box,credit):
        x,y,w,h=box
        d.rounded_rectangle((x,y,x+w,y+h),radius=23,fill='#fff',outline='#eadce4',width=3)
        credit_h=41 if credit else 8
        room=(w-24,h-28-credit_h)
        # Do not magnify an original beyond 2x.
        fitted=ImageOps.contain(img,(min(room[0],2*img.width),min(room[1],2*img.height)),Image.Resampling.LANCZOS)
        px=x+(w-fitted.width)//2;py=y+12+(h-28-credit_h-fitted.height)//2
        im.paste(fitted,(px,py),fitted)
        if credit:
            f=font(19 if w<500 else 23)
            if d.textlength(credit,font=f)>w-20:raise ValueError('credit does not fit')
            d.text((x+w//2,y+h-34),credit,font=f,fill='#5e4e57',anchor='mt')
    boxes={1:[(66,164,868,932)],2:[(66,164,868,454),(66,640,868,454)],3:[(66,164,868,490),(66,676,423,418),(511,676,423,418)]}[len(images)]
    for pic,box,photo in zip(images,boxes,item['photos']):panel(pic,box,photo.get('credit',''))
    tag='推しグッズ特集' if item['kind']=='theme' else '商品情報'
    ctr(tag,1125,font(31,True),'#af4b74')
    def wrap(text,f):
        lines=[];line=''
        for ch in text:
            if line and d.textlength(line+ch,font=f)>850:lines.append(line);line=ch
            else:line+=ch
        if line:lines.append(line)
        return lines
    for n in (64,58,52,46,40):
        f=font(n,True);lines=wrap(item['short_title'],f)
        if len(lines)<=3:break
    if len(lines)>3:raise ValueError('short title does not fit')
    y=1174
    for line in lines:ctr(line,y,f,'#422b39');y+=n+8
    ctr('詳しい商品情報・購入先はブログで',1396,font(27,True),'#823c60')
    ctr('sanrio-fan.site  |  広告を含む記事へのリンク',1430,font(20),'#6b555f')
    buf=io.BytesIO();im.save(buf,'PNG',optimize=True);return buf.getvalue()

def datestr(d):return email.utils.format_datetime(d.astimezone(dt.timezone.utc))
def itemday(i):return email.utils.parsedate_to_datetime(i.findtext('pubDate')).astimezone(JST).date()
def parsefeed(data):
    root=ET.fromstring(data)
    if root.tag!='rss' or root.findtext('./channel/link')!=HOME:raise ValueError('RSS identity')
    items=root.findall('./channel/item')
    if len(items)>10:raise ValueError('RSS length')
    seen=set();days=set()
    for i in items:
        u=i.findtext('link');day=itemday(i);enc=i.findall('enclosure')
        if not article_url(u) or i.findtext('guid')!=u or u in seen or day in days or day<START:raise ValueError('RSS duplicate or identity')
        if len(enc)!=1:raise ValueError('RSS image')
        image=enc[0].get('url','');mime=enc[0].get('type')
        if not ((mime=='image/png' and re.fullmatch(r'https://sanrio-fan\.site/sf-pinterest-pins/\d+(?:-photo|-original)?\.png',image)) or (mime=='image/jpeg' and re.fullmatch(r'https://sanrio-fan\.site/sf-pinterest-pins/\d+-original\.jpg',image))):raise ValueError('RSS image')
        seen.add(u);days.add(day)
    return items

def build(items,now=None):
    root=ET.Element('rss',version='2.0');ch=ET.SubElement(root,'channel')
    for k,v in [('title','Sanrio fan info JP | Pinterest 商品ガイド'),('link',HOME),('description','非公式のサンリオ商品ガイド。掲載記事は広告を含みます。'),('language','ja'),('lastBuildDate',datestr(now or dt.datetime.now(dt.timezone.utc)))]:ET.SubElement(ch,k).text=v
    for item in items:ch.append(item)
    out=ET.tostring(root,encoding='utf-8',xml_declaration=True);parsefeed(out);return out

def make_item(item,imgurl,length,now,mime='image/png'):
    i=ET.Element('item');title=item['short_title'];link=item['article_url']
    ET.SubElement(i,'title').text=title+'｜'+('特集' if item['kind']=='theme' else '商品情報')
    ET.SubElement(i,'link').text=link;ET.SubElement(i,'guid',isPermaLink='true').text=link
    ET.SubElement(i,'description').text=title+'の商品情報を紹介する非公式ファンブログです。広告・アフィリエイトリンクを含みます。'+(' 写真：'+item['photos'][0]['credit'] if item['photos'][0].get('credit') else '')
    ET.SubElement(i,'pubDate').text=datestr(now)
    ET.SubElement(i,'enclosure',url=imgurl,length=str(length),type=mime)
    return i

def choose(approved,items,names,today):
    if any(itemday(i)==today for i in items):return []
    used={i.findtext('link') for i in items}
    # Old rendered card filenames persist even after rolling out of the feed.
    return [p for p in approved if p['article_url'] not in used and f"{p['article_id']}.png" not in names and f"{p['article_id']}-photo.png" not in names and f"{p['article_id']}-original.png" not in names and f"{p['article_id']}-original.jpg" not in names]

def get(ftp,n):
    b=io.BytesIO();ftp.retrbinary('RETR '+n,b.write);return b.getvalue()
def putnew(ftp,name,data):
    tmp=name+'.'+os.environ['GITHUB_RUN_ID']+'.tmp'
    try:
        ftp.storbinary('STOR '+tmp,io.BytesIO(data))
        if get(ftp,tmp)!=data:raise RuntimeError('Upload integrity failure')
        ftp.rename(tmp,name)
        if get(ftp,name)!=data:raise RuntimeError('Upload verification')
    finally:
        try:ftp.delete(tmp)
        except ftplib.error_perm:pass

def read_article(item,loader=fetch):
    p=json.loads(loader(HOME+f"wp-json/wp/v2/posts/{item['article_id']}?_fields=id,link,status,title,date_gmt"))
    if p.get('id')!=item['article_id'] or p.get('link')!=item['article_url'] or p.get('status')!='publish':raise ValueError('published article identity')
    title=clean(p['title']['rendered']);page=loader(p['link']).decode('utf8','replace')
    if not title or title not in html.unescape(page) or not re.search(r'アフィリエイト|広告を含',page):raise ValueError('Live article or disclosure not confirmed')
    return p

def main():
    now=dt.datetime.now(JST);today=now.date()
    if today<PHOTO_START:raise RuntimeError('Date guard')
    approved=read_manifest(MANIFEST.read_text())
    ep=parse.urlsplit(os.environ['LOLIPOP_FTP_HOST'] if '://' in os.environ['LOLIPOP_FTP_HOST'] else 'ftp://'+os.environ['LOLIPOP_FTP_HOST'])
    with ftplib.FTP_TLS(context=ssl.create_default_context(),timeout=45) as ftp:
        ftp.connect(ep.hostname,ep.port or 21);ftp.login(os.environ['LOLIPOP_FTP_USER'],os.environ['LOLIPOP_FTP_PASSWORD']);ftp.prot_p()
        ftp.cwd('sanrio-fan')
        if get(ftp,'robots.txt')!=fetch(HOME+'robots.txt') or 'wp-config.php' not in ftp.nlst():raise RuntimeError('WordPress root identity mismatch')
        names=ftp.nlst()
        old=get(ftp,FILE) if FILE in names else None
        items=parsefeed(old) if old else []
        image_names=set()
        if DIR in names:
            ftp.cwd(DIR);image_names=set(ftp.nlst());ftp.cwd('..')
        pending=choose(approved,items,image_names,today)
        if not pending:
            if old is not None:
                actual=fetch(HOME+FILE+'?check='+os.environ['GITHUB_RUN_ID'])
                if actual!=old:raise RuntimeError('public feed readback differs')
            print(f'Photo-only mode: {len(approved)} approved article(s), {len(items)} existing entries preserved; no eligible new photo pin. No text-only fallback.')
            return
        selected=None
        for item in pending[:10]:
            try:
                read_article(item)
                picture,extension,mime=original_photo(item['photos'][0])
            except (OSError,ValueError,KeyError,TypeError) as e:
                print('Approved candidate held: identity, image or design check failed',type(e).__name__)
                continue
            selected=(item,picture,extension,mime);break
        if selected is None:
            print('No photo candidate passed checks; existing RSS preserved.');return
        item,picture,extension,mime=selected;filename=f"{int(item['article_id'])}-original.{extension}"
        if DIR not in names:ftp.mkd(DIR)
        ftp.cwd(DIR)
        if filename in ftp.nlst():raise RuntimeError('Image appeared; do not duplicate')
        putnew(ftp,filename,picture)
        ftp.cwd('..');imgurl=HOME+DIR+'/'+filename
        if fetch(imgurl)!=picture:raise RuntimeError('photo public readback')
        if old is not None and get(ftp,FILE)!=old:raise RuntimeError('Feed changed concurrently; do not overwrite')
        new=build([make_item(item,imgurl,len(picture),now,mime)]+items[:9],now)
        putnew(ftp,FILE,new)
        actual=fetch(HOME+FILE+'?check='+os.environ['GITHUB_RUN_ID'])
        if actual!=new:raise RuntimeError('Feed readback')
        parsed=parsefeed(actual)
        if parsed[0].findtext('link')!=item['article_url'] or parsed[0].find('enclosure').get('url')!=imgurl:raise RuntimeError('Article/image mismatch')
        print('Verified original unmodified photo pin: article',item['article_url'],'image',imgurl,'photos',1)
if __name__=='__main__':main()
