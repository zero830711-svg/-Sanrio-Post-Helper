"""One-off authorized reporting-list check; no report bytes or account changes."""
import ftplib, hashlib, io, json, os, pathlib, secrets, ssl, time
import urllib.request as u
from urllib.error import HTTPError
from urllib.parse import urlsplit

BASE = 'https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/'
STATES = {'listed','invalid_schema','oauth_unavailable','report_access_denied',
          'rate_limited','upstream_unavailable','transport_or_response_limit',
          'existing_route_missing','busy','provider_backoff','local_or_transport_unavailable'}
class NoRedirect(u.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None
def post(name, key):
    req=u.Request(BASE+name,data=b'',headers={'X-Report-Probe':key},method='POST')
    with u.build_opener(NoRedirect).open(req,timeout=65) as res:
        body=res.read(8193)
        if len(body)>8192: raise RuntimeError('response limit')
        return json.loads(body)
def validated(x):
    if type(x) is not dict or x.get('state') not in STATES or type(x.get('status')) is not int or not 0<=x['status']<=599:
        raise RuntimeError('unexpected response')
    fields={'report_count','creator_central','creator_connections','unknown'}
    if x['state']=='listed':
        if set(x)!=fields|{'state','status'} or x['status']!=200 or any(type(x[k]) is not int or not 0<=x[k]<=1000000 for k in fields):
            raise RuntimeError('unexpected counters')
        if x['report_count']!=sum(x[k] for k in fields-{'report_count'}):raise RuntimeError('inconsistent counters')
    elif set(x)!={'state','status'}:raise RuntimeError('unexpected fields')
    return x
def main():
    f=None; name='amazon-report-probe-'+secrets.token_hex(16)+'.php'; tmp=name+'.tmp'
    digest_key=secrets.token_hex(32)
    data=(pathlib.Path(__file__).with_name('report_probe.php').read_text()
          .replace('__EXPIRY__',str(int(time.time())+480))
          .replace('__DIGEST__',hashlib.sha256(digest_key.encode()).hexdigest()).encode())
    uploaded=[]
    def exact(p):
        b=io.BytesIO(); f.retrbinary('RETR '+p,b.write); return b.getvalue()==data
    try:
        raw=os.environ['HOST']; parsed=urlsplit(raw if '://' in raw else '//'+raw)
        if parsed.username or parsed.password or not parsed.hostname or parsed.path not in ('','/'):raise RuntimeError('bad FTPS host')
        f=ftplib.FTP_TLS(context=ssl.create_default_context(),timeout=30)
        f.connect(parsed.hostname,parsed.port or 21); f.login(os.environ['USER_FTP'],os.environ['PASS_FTP']); f.prot_p(); f.cwd(os.environ['DIR'])
        files=set(os.path.basename(p) for p in f.nlst())
        if not {'amazon-creators.php','config.php'}<=files or {name,tmp}&files:raise RuntimeError('wrong root')
        f.storbinary('STOR '+tmp,io.BytesIO(data));uploaded.append(tmp)
        if not exact(tmp):raise RuntimeError('bad temporary upload')
        f.rename(tmp,name);uploaded.remove(tmp);uploaded.append(name)
        if not exact(name):raise RuntimeError('bad probe upload')
        try:
            post(name,'invalid')
        except HTTPError as e:
            if e.code!=403:raise RuntimeError('authorization guard not verified') from None
        else:raise RuntimeError('authorization guard not verified')
        result=validated(post(name,digest_key))
    finally:
        failed=False
        if f:
            for p in uploaded:
                try:
                    if exact(p): f.delete(p)
                    else:failed=True
                except Exception:failed=True
            try:f.quit()
            except Exception:f.close()
        if failed:raise RuntimeError('temporary probe cleanup needs review')
    # Public CI logs disclose only entitlement state, never actual report names, counts or financial fields.
    report={'state':result['state'],'status':result['status']}
    if result['state']=='listed':report['has_reports']=result['report_count']>0;report['has_creator_central']=result['creator_central']>0;report['has_creator_connections']=result['creator_connections']>0
    print(json.dumps(report,ensure_ascii=True))
if __name__=='__main__':
    try:main()
    except Exception:
        # External/FTPS errors may contain URLs or private metadata. Never print them.
        raise SystemExit('Report entitlement probe failed; no private response emitted.')
