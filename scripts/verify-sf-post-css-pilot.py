#!/usr/bin/env python3
"""Private runner baseline/simulation/post-deploy verification; only aggregate outputs."""
import argparse,collections,gzip,hashlib,html.parser,json,re,urllib.request
from pathlib import Path
SITE='https://sanrio-fan.site'
ASSET=SITE+'/wp-content/uploads/sf-catalog-assets/cocoon-a784ba69778ee35b721c201a51479dbe7cf25dbce912120ad3da28dc630063e0.css'
SUFFIX='a784ba69778ee35b721c201a51479dbe7cf25dbce912120ad3da28dc630063e0'
PREFIX='b3c8b9f6cb8adf0219b1d4d2c79aac0e42274f258ea0412b337b6187906a29d3'
TARGETS={9296:'toptoy-hello-kitty-little-family',9379:'sf-daily-product-f056fe85aabb2f30dfb0'}
CONTROL={9039:'takaratomy-punirunes-sanrio-characters'}
LINK='<link rel="stylesheet" id="sf-cocoon-cache-css" href="'+ASSET+'" media="all">'
STYLE=re.compile(r'<style id="cocoon-style-inline-css">(.*?)</style>',re.S)

def fetch(url):
    with urllib.request.urlopen(urllib.request.Request(url,headers={'Accept-Encoding':'gzip','User-Agent':'Mozilla/5.0 (Sanrio read-only CSS verification)'}),timeout=30) as r:
        assert r.status==200 and r.geturl()==url, ('HTTP',r.status)
        b=r.read(5000000);enc=r.headers.get('Content-Encoding','');data=gzip.decompress(b) if enc=='gzip' else b
        return data.decode('utf-8'),len(b),enc,r.headers

def sha(s):return hashlib.sha256(s.encode('utf-8')).hexdigest()
def split(h,pid):
    styles=STYLE.findall(h);assert len(styles)==1, 'style_duplicate_or_missing';css=styles[0]
    rules=list(re.finditer(r'body::after\{content:url\(https://sanrio-fan\.site/wp-content/themes/cocoon-master/lib/analytics/access\.php\?post_id='+str(pid)+r'&post_type=post&t=[0-9]+\)!important;visibility:hidden;position:absolute;bottom:0;right:0;width:1px;height:1px;overflow:hidden;display:inline!important\}',css));assert len(rules)==1,'analytics_rule'
    m=rules[0];pre=css[:m.start()];suffix=css[m.end():];assert sha(pre)==PREFIX,'prefix_hash';return pre,m[0],suffix

def simulate(h,pid):
    assert pid in TARGETS and 'sf-cocoon-cache-css' not in h,'scope_or_repeat'
    pre,rule,suffix=split(h,pid);assert len(suffix.encode())==244575 and sha(suffix)==SUFFIX,'suffix_hash'
    source='<style id="cocoon-style-inline-css">'+pre+rule+suffix+'</style>'
    replacement='<style id="cocoon-style-inline-css">'+pre+rule+'</style>'+LINK
    assert h.count(source)==1
    after=h.replace(source,replacement,1)
    assert after.replace(replacement,source,1)==h,'outside_style_changed'
    assert after.count(LINK)==1 and split(after,pid)[2]=='','new_style'
    return after

class Fingerprint(html.parser.HTMLParser):
    def __init__(self,h,pid):
        super().__init__(convert_charrefs=True);self.pid=pid;self.meta=[];self.canonical=[];self.links=[];self.images=[];self.scripts=[];self.forms=[];self.headings=[];self.article_text=[];self.title=[];self.mode=None;self.schema=[];self.schema_buffer=[];self.in_article=0;self.entry_depth=0;self.main_article_seen=0;self.feed(h);assert self.main_article_seen==1 and self.article_text,'primary article not detected'
    def handle_starttag(self,t,attrs):
        d=dict(attrs)
        if t=='article' and (self.in_article or d.get('id')=='post-'+str(self.pid)):
            if not self.in_article:self.main_article_seen+=1
            self.in_article+=1
        if t=='div' and self.in_article and (self.entry_depth or 'entry-content' in d.get('class','').split()):self.entry_depth+=1
        if t=='meta' and (d.get('name','').lower() in ('robots','googlebot','description') or d.get('property','').lower().startswith(('og:','twitter:'))):self.meta.append(tuple(sorted(attrs)))
        if t=='link' and d.get('rel')=='canonical':self.canonical.append(d.get('href'))
        if t=='title':self.mode='title'
        if t=='script':
            self.scripts.append((d.get('src'),d.get('id'),d.get('type')))
            if d.get('type')=='application/ld+json':self.mode='schema';self.schema_buffer=[]
            else:self.mode='script'
        if t=='style': self.mode='style'
        if t in ('h1','h2','h3') and (self.entry_depth or t=='h1' and self.in_article):self.mode='heading:'+t
        if t=='a' and self.entry_depth:self.links.append((d.get('href'), d.get('rel')))
        if t=='img' and self.entry_depth:self.images.append(tuple((n,d.get(n)) for n in ('src','srcset','data-src','data-srcset','alt','width','height')))
        if t in ('form','input','button') and self.entry_depth:self.forms.append((t,d.get('action'),d.get('name'),d.get('type'),d.get('id')))
    def handle_endtag(self,t):
        if t=='article' and self.in_article:self.in_article-=1
        if t=='div' and self.entry_depth:self.entry_depth-=1
        if t=='style' and self.mode=='style':self.mode=None
        if t=='script' and self.mode=='script':self.mode=None
        if t=='title' or (self.mode or '').startswith('heading:') and t==(self.mode or '')[8:]:self.mode=None
        if t=='script' and self.mode=='schema':
            value=''.join(self.schema_buffer)
            try:value=json.dumps(json.loads(value),sort_keys=True,ensure_ascii=False,separators=(',',':'))
            except ValueError:pass
            self.schema.append(value);self.mode=None
    def handle_data(self,d):
        if self.mode=='schema':self.schema_buffer.append(d)
        elif self.mode=='title':self.title.append(d.strip())
        elif (self.mode or '').startswith('heading:') and d.strip():self.headings.append((self.mode,d.strip()))
        if self.entry_depth and self.mode not in ('schema','script','style') and d.strip():self.article_text.append(d.strip())
    def facts(self):return {k:getattr(self,k) for k in ('title','meta','canonical','links','images','forms','headings','article_text','scripts','schema')}

def lookup(state,pid):return state/('baseline-'+str(pid)+'.html')
def main():
    p=argparse.ArgumentParser();p.add_argument('mode',choices=('baseline','simulate','verify'));p.add_argument('--state-dir',type=Path,required=True);args=p.parse_args();state=args.state_dir;state.mkdir(exist_ok=True,parents=True)
    css,wire,enc,heads=fetch(ASSET);assert sha(css)==SUFFIX and len(css.encode())==244575,'live_asset_hash';assert not re.search(r'url\(|@import\b',css,re.I),'Relative URLs/imports need explicit review';print('shared CSS',len(css.encode()),'wire',wire,enc,'cache',heads.get('Cache-Control'))
    for pid,slug in (TARGETS|CONTROL).items():
        baseline=lookup(state,pid)
        if args.mode=='baseline':
            h,wire,enc,_=fetch(SITE+'/'+slug+'/');assert sha(split(h,pid)[2])==SUFFIX,'already_split_or_changed';baseline.write_text(h,encoding='utf8');print('baseline',pid,len(h.encode()),wire,enc);continue
        before=baseline.read_text(encoding='utf8');b=Fingerprint(before,pid).facts()
        if args.mode=='simulate':
            if pid not in TARGETS: print('control excluded',pid);continue
            after=simulate(before,pid);assert b==Fingerprint(after,pid).facts(),'simulation_fingerprint';print('simulated',pid,len(before.encode()),'->',len(after.encode()),'model gzip',len(gzip.compress(before.encode(),mtime=0)),'->',len(gzip.compress(after.encode(),mtime=0)));continue
        after,wire,enc,headers=fetch(SITE+'/'+slug+'/');pre,rule,suffix=split(after,pid)
        if pid in TARGETS:
            assert suffix=='' and after.count(LINK)==1,'target_not_applied_or_cached';assert len(after.encode())<len(before.encode())-220000,'decoded_byte_savings'
        else:assert sha(suffix)==SUFFIX and 'sf-cocoon-cache-css' not in after,'control_modified'
        d=Fingerprint(after,pid).facts();changed=[k for k in b if b[k]!=d[k]];assert not changed,('changed_semantic_fields',pid,changed)
        assert d['canonical']==[SITE+'/'+slug+'/'],'canonical'; assert not any('noindex' in str(v).lower() for v in d['meta']),'noindex'
        print('verified',pid,'decoded',len(before.encode()),'->',len(after.encode()),'wire now',wire,enc,'all semantic fields unchanged','cache',headers.get('X-LiteSpeed-Cache'))
if __name__=='__main__':main()
