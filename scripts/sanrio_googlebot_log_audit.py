#!/usr/bin/env python3
"""Read-only crawler evidence from dedicated domain access logs; output aggregates only.

No raw IP, referrer, URI, User-Agent or credentials are printed or persisted.
The Google Search Console URL Inspection API is NOT a server access log.
"""
import argparse
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta, timezone
import ftplib
import gzip
import ipaddress
import json
import os
import re
import ssl
import sys
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

GOOGLE_RANGES = 'https://developers.google.com/crawling/ipranges/common-crawlers.json'
DOMAIN = 'sanrio-fan.site'
JST = timezone(timedelta(hours=9))
MAX_BYTES = 100 * 1024 * 1024
MONTHS = {m: i for i,m in enumerate('Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(), 1)}
# Apache combined; optionally starts with an explicit domain/port virtual-host field.
LOG = re.compile(r'^(?:(?P<vhost>\S+) )?(?P<ip>\S+) \S+ \S+ \[(?P<stamp>[^\]]+)\] "(?P<method>\S+) (?P<target>[^" ]+) [^" ]+" (?P<status>\d{3}) (?:\d+|-) "(?:\\.|[^"\\])*" "(?P<agent>(?:\\.|[^"\\])*)"(?:\s.*)?$')
STAMP = re.compile(r'^(\d{2})/([A-Za-z]{3})/(\d{4}):(\d{2}):(\d{2}):(\d{2}) ([+-])(\d{2})(\d{2})$')
SEARCH_BOT = re.compile(r'(?<![\w-])Googlebot(?:/|\b)(?!-)',re.I)
NON_SEARCH_BOT = re.compile(r'Google-InspectionTool|Googlebot-(?:Image|Video|News)|AdsBot|Storebot|GoogleOther', re.I)
RESOURCE = re.compile(r'\.(?:avif|bmp|gif|ico|jpe?g|png|svg|webp|css|js|mjs|woff2?|ttf|otf|eot|mp[34]|pdf|zip|webm|wav|map)(?:$|/)', re.I)
PRIVATE = re.compile(r'^/(?:wp-admin(?:/|$)|wp-login\.php(?:/|$)|wp-json(?:/|$)|xmlrpc\.php(?:/|$)|wp-content(?:/|$)|wp-includes(?:/|$))', re.I)
LOG_DIR_NAMES = frozenset({'logs','log','accesslogs','access_logs','access_log','accesslogs','access-log','.logs'})
ALLOWED_HOSTS = {DOMAIN, 'www.'+DOMAIN}


def get_date(stamp):
    m = STAMP.fullmatch(stamp)
    if not m:return None
    d,mo,y,h,mi,s,sign,zh,zm = m.groups()
    try:
        ofs=timedelta(hours=int(zh),minutes=int(zm)); ofs = -ofs if sign=='-' else ofs
        return datetime(int(y),MONTHS[mo],int(d),int(h),int(mi),int(s),tzinfo=timezone(ofs)).astimezone(JST)
    except (ValueError,KeyError):return None


def read_limited_json(url, max_bytes=2*1024*1024):
    req=Request(url, headers={'User-Agent':'Sanrio read-only aggregate audit'})
    with urlopen(req, timeout=25) as r:
        if r.status!=200:raise ValueError('HTTP')
        data=r.read(max_bytes+1)
        if len(data)>max_bytes:raise ValueError('response cap')
        return json.loads(data)


def ranges_from_payload(doc):
    nets=[]
    for row in doc['prefixes']:
        fields = [row[k] for k in ('ipv4Prefix','ipv6Prefix') if k in row]
        if len(fields)!=1:raise ValueError('range shape')
        net=ipaddress.ip_network(fields[0]);
        if net.prefixlen==0:raise ValueError('invalid broad range')
        nets.append(net)
    if not nets:raise ValueError('empty IP list')
    return nets


def verified_ip(value, nets):
    try: ip=ipaddress.ip_address(value)
    except ValueError:return False
    if getattr(ip, 'ipv4_mapped', None):ip=ip.ipv4_mapped
    return any(ip.version==n.version and ip in n for n in nets)


def path_for(target):
    try:u=urlsplit(target)
    except ValueError:return None
    if u.netloc and (u.hostname not in ALLOWED_HOSTS or u.username or u.password):return None
    if u.scheme not in ('','http','https') or not u.path.startswith('/') or u.path.startswith('//'):return None
    if any(ord(c)<32 or ord(c)==127 for c in u.path):return None
    # Never merge parameterized URLs into canonical paths; query URLs counted separately.
    return u.path,bool(u.query)


def load_catalog(max_pages=15):
    """Public posts only. Date+link from ordinary WP REST. Incomplete response is explicit."""
    cat={}; complete=False; seen_broken=0
    for page in range(1,max_pages+1):
        try:
            rows=read_limited_json('https://'+DOMAIN+'/wp-json/wp/v2/posts?per_page=100&_fields=link,date&page='+str(page))
            if not isinstance(rows,list):break
            for row in rows:
                try:
                    path,query=path_for(row['link']); published=date.fromisoformat(row['date'][:10]);
                    if not query:cat[path]=published
                except (KeyError,TypeError,ValueError):seen_broken+=1
            if len(rows)<100:complete=not seen_broken;break
        except Exception:break
    return cat, complete


def age_bucket(published, day):
    if published is None:return 'unmatched'
    age=(day-published).days
    if age<0:return 'before_publication_date'
    if age<=7:return 'published_0_7d'
    if age<=30:return 'published_8_30d'
    return 'published_over_30d'


def classify_path(path, query, catalog):
    if PRIVATE.search(path):return 'platform_or_private'
    if path=='/robots.txt':return 'robots'
    if path.endswith('.xml') or path.endswith('.xml.gz'):return 'xml'
    if RESOURCE.search(path):return 'asset'
    if query:return 'query_url'
    if path in catalog:return 'registered_wordpress_post'
    if path=='/':return 'home'
    return 'other_url'


def aggregate(lines, nets, catalog, start, end, expected_days=None):
    parsed=Counter(); counts=Counter(); statuses=Counter(); by_type=Counter(); cohort=Counter(); device=Counter(); by_day=defaultdict(Counter); paths=set(); seen_by_cohort=defaultdict(set); first_seen_by_cohort=Counter(); first_seen={}; dates=set()
    for line in lines:
        if isinstance(line,bytes):line=line.decode('utf-8','replace')
        m=LOG.match(line)
        if not m:
            parsed['unparsed']+=1;continue
        d=m.groupdict(); stamp=get_date(d['stamp'])
        if stamp is None:
            parsed['unparsed']+=1;continue
        day=stamp.date(); parsed['parsed_any_day']+=1
        if d['vhost'] and d['vhost'].split(':',1)[0].lower() not in ALLOWED_HOSTS:
            parsed['other_vhost']+=1;continue
        if not start<=day<=end:continue
        dates.add(day); parsed['in_window']+=1
        agent=d['agent']
        if NON_SEARCH_BOT.search(agent):
            counts['excluded_special_or_test_ua']+=1;continue
        if not SEARCH_BOT.search(agent):continue
        if not verified_ip(d['ip'],nets):
            counts['unverified_search_ua']+=1;continue
        counts['verified_search_bot']+=1
        if d['method'] not in ('GET','HEAD'):
            counts['other_method']+=1;continue
        counts['verified_get_head']+=1
        device['mobile' if ('Mobile' in agent or 'Android' in agent) else 'desktop_or_unspecified']+=1
        status=int(d['status']); statuses[str(status)]+=1
        item=path_for(d['target'])
        if not item:
            by_type['invalid_or_other_host_target']+=1;continue
        path, query=item; kind=classify_path(path,query,catalog)
        by_type[kind]+=1; by_day[str(day)]['verified_get_head']+=1; by_day[str(day)][kind]+=1
        if kind=='registered_wordpress_post':
            bucket=age_bucket(catalog[path],day);cohort[bucket]+=1;seen_by_cohort[bucket].add(path)
            paths.add(path)
            if path not in first_seen or stamp<first_seen[path]:first_seen[path]=stamp
    for path,stamp in first_seen.items():first_seen_by_cohort[age_bucket(catalog[path],stamp.date())]+=1
    denominator=Counter(age_bucket(p,end) for p in catalog.values() if p<=end)
    unique_by_end_age=Counter(age_bucket(catalog[p],end) for p in paths if catalog[p]<=end)
    for k in ('verified_search_bot','verified_get_head','unverified_search_ua','excluded_special_or_test_ua'):
        if parsed['in_window']:counts.setdefault(k,0)
    expected=set(expected_days or []) if expected_days is not None else None
    return {'state':'observed' if parsed['in_window'] else 'no_parseable_rows_in_window',
            'timezone':'Asia/Tokyo','from':str(start),'through':str(end),
            'observed_log_days':[str(d) for d in sorted(dates)],
            'input_day_completeness':'caller_asserted_daily_files' if expected is not None else 'not_verified',
            'missing_expected_days':[str(d) for d in sorted(expected-dates)] if expected is not None else None,
            'parse':dict(parsed),'verification':dict(counts),'status_counts':dict(statuses),
            'request_types':dict(by_type),'device_ua_heuristic':dict(device),'daily':dict(by_day),
            'known_post_request_age':dict(cohort),'unique_known_posts_total':len(paths),
            'unique_known_posts_by_age_at_access':{k:len(v) for k,v in seen_by_cohort.items()},
            'first_observed_in_window_by_age_at_access':dict(first_seen_by_cohort),
            'unique_known_posts_by_age_at_window_end':dict(unique_by_end_age),
            'catalog_posts_by_age_at_window_end':dict(denominator),
            'warning':'Observed server requests, not Google Search indexed pages. First observed is not first discovery; assets, query URLs and unknown WordPress URLs are not posts. Missing days/cache/proxy/rotated logs can hide visits. Current IP ranges may differ from past ranges.'}


def source_lines(paths, bytecap=MAX_BYTES):
    size=0
    for p in paths:
        opener=gzip.open if str(p).endswith('.gz') else open
        with opener(p,'rb') as f:
            for line in f:
                size+=len(line)
                if size>bytecap:raise ValueError('analysis byte cap')
                yield line


def ftp_probe():
    """Read-only, scope limited to root metadata and names suggesting a log directory.
    No RETR, STOR, server config or filenames in output. 'possible' is not confirmed logs.
    """
    host=urlsplit(os.environ['LOLIPOP_FTP_HOST'] if '://' in os.environ['LOLIPOP_FTP_HOST'] else 'ftp://'+os.environ['LOLIPOP_FTP_HOST'])
    if not host.hostname:raise ValueError('FTP host absent')
    with ftplib.FTP_TLS(context=ssl.create_default_context(),timeout=25) as f:
        f.connect(host.hostname,host.port or 21)
        f.login(os.environ['LOLIPOP_FTP_USER'],os.environ['LOLIPOP_FTP_PASSWORD']);f.prot_p()
        start=f.pwd(); dirs=0; possible=0; unavailable=0
        def entries(directory):
            try:
                f.cwd(directory)
                # No broad recursive listing. Only candidate directories in the current FTP root.
                return list(f.mlsd())[:2500]
            finally:f.cwd(start)
        def matches(name):
            n=name.lower()
            return (DOMAIN in n and bool(re.search(r'(?:access|\.log(?:\.gz)?$|\.txt(?:\.gz)?$)',n)))
        def safe_name(name):return name not in ('.','..') and '/' not in name and '\\' not in name and '\n' not in name and '\r' not in name
        root=entries(start)
        possible+=sum(1 for n,v in root if matches(n) and v.get('type')=='file')
        for n,v in root:
            if safe_name(n) and v.get('type')=='dir' and n.lower() in LOG_DIR_NAMES:
                dirs+=1
                try:
                    rows=entries(n);possible+=sum(1 for n2,v2 in rows if matches(n2) and v2.get('type')=='file')
                    if any(safe_name(n2) and n2.lower()==DOMAIN and v2.get('type')=='dir' for n2,v2 in rows):
                        nested=entries(n+'/'+DOMAIN)
                        possible+=sum(1 for n2,v2 in nested if re.search(r'(?:access|\.log(?:\.gz)?$|\.txt(?:\.gz)?$)',n2,re.I) and v2.get('type')=='file')
                except ftplib.all_errors:unavailable+=1
        return {'state':'candidate_log_files_found_unverified' if possible else 'no_domain_raw_logs_in_bounded_ftp_listing', 'matching_log_directories':dirs,'candidate_domain_files':possible,'unreadable_directories':unavailable,'log_data_read':False,'note':'FTP capability probe only; no logs read; use owner console raw domain export when not available.'}


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--ftp-probe',action='store_true')
    p.add_argument('--domain-log',action='append',default=[],help='Explicit per-domain Apache combined log (.gz optional); files must be non-overlapping and chronological')
    p.add_argument('--from-date',type=date.fromisoformat)
    p.add_argument('--through-date',type=date.fromisoformat)
    p.add_argument('--output',help='Aggregate JSON, no raw access logs')
    args=p.parse_args(); state=''; result=None
    try:
        if args.ftp_probe and not args.domain_log:
            result=ftp_probe()
        elif args.domain_log and not args.ftp_probe and args.from_date and args.through_date and args.from_date<=args.through_date and (args.through_date-args.from_date).days<=90:
            # Never allow live probes to call themselves 0 when Google range retrieval fails.
            payload=read_limited_json(GOOGLE_RANGES);nets=ranges_from_payload(payload)
            catalog,complete=load_catalog()
            result=aggregate(source_lines(args.domain_log),nets,catalog,args.from_date,args.through_date)
            result.update(ip_range_source=GOOGLE_RANGES,ip_range_creation_time=payload.get('creationTime'),catalog_count=len(catalog),catalog_complete=complete)
        else:
            raise ValueError('invalid options')
    except Exception as exc:
        # Avoid logging untrusted path, IP or credentials within exception text.
        result={'state':'unavailable','error_type':type(exc).__name__,'log_data_read':False}
    print(json.dumps(result,ensure_ascii=False,sort_keys=True))
    if args.output:
        with open(args.output,'x',encoding='utf-8') as f:json.dump(result,f,ensure_ascii=False,indent=2)
    return 1 if result['state']=='unavailable' else 0

if __name__=='__main__':raise SystemExit(main())
