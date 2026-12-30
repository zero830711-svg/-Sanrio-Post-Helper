"""Deploy just the scoped aggregate MU plugin via the existing verified FTPS root."""
import ftplib,ssl,os,io,urllib.parse,urllib.request
from pathlib import Path
HOST=os.environ['LOLIPOP_FTP_HOST']
ep=urllib.parse.urlsplit(HOST if '://' in HOST else 'ftp://'+HOST)
name='sf-daily-article-metrics.php'
data=Path(__file__).with_name(name).read_bytes()
def read(ftp,n):
    out=io.BytesIO();ftp.retrbinary('RETR '+n,out.write);return out.getvalue()
with ftplib.FTP_TLS(context=ssl.create_default_context(),timeout=45) as ftp:
    ftp.connect(ep.hostname,ep.port or 21);ftp.login(os.environ['LOLIPOP_FTP_USER'],os.environ['LOLIPOP_FTP_PASSWORD']);ftp.prot_p()
    ftp.cwd('sanrio-fan')
    with urllib.request.urlopen('https://sanrio-fan.site/robots.txt',timeout=20) as r:
        if r.status!=200 or read(ftp,'robots.txt')!=r.read():raise RuntimeError('WordPress root identity mismatch')
    if 'wp-config.php' not in ftp.nlst():raise RuntimeError('WordPress root missing')
    ftp.cwd('wp-content/mu-plugins')
    if name in ftp.nlst():
        old=read(ftp,name)
        if old!=data:raise RuntimeError('Unexpected existing metrics module; refusing overwrite')
        print('Scoped daily metrics plugin already verified.')
    else:
        tmp=name+'.'+os.environ['GITHUB_RUN_ID']+'.tmp'
        ftp.storbinary('STOR '+tmp,io.BytesIO(data))
        if read(ftp,tmp)!=data:raise RuntimeError('Plugin upload verification failed')
        ftp.rename(tmp,name)
        if read(ftp,name)!=data:raise RuntimeError('Plugin readback verification failed')
        print('Scoped aggregate plugin installed with exact bytes; no post data changed.')

# Public raw HTML read only: never run the script or send a synthetic signal.
verified=False
for path in ('sf-daily-product-d7cea434ba3d4b010a93/','sf-daily-product-7dc5172ec7a76330ffe9/'):
    try:
        q=urllib.request.Request('https://sanrio-fan.site/'+path+'?sfam-verify=1',headers={'Cache-Control':'no-cache','User-Agent':'SanrioMetricsReadback/1.0'})
        with urllib.request.urlopen(q,timeout=15) as r:
            body=r.read(1500000).decode('utf-8','replace')
            if r.status==200 and body.count('id="sf-daily-article-metrics-v1"')==1:
                verified=True;break
    except Exception:pass
if verified:print('Public managed article contains one aggregate script; no event generated.')
else:print('Public script readback not confirmed (site cache or article unavailable); do not claim live tracking yet.')
