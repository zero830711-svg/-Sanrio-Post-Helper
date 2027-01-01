"""Deploy exactly one scoped MU plugin; use existing FTPS credentials and verify the production WordPress root."""
import ftplib,ssl,os,io,urllib.parse,urllib.request,hashlib
from pathlib import Path
HOST=os.environ['LOLIPOP_FTP_HOST'];ep=urllib.parse.urlsplit(HOST if '://' in HOST else 'ftp://'+HOST)
name='sf-daily-product-photo.php'
data=Path(__file__).with_name(name).read_bytes()
def get(ftp,n):
    b=io.BytesIO();ftp.retrbinary('RETR '+n,b.write);return b.getvalue()
with ftplib.FTP_TLS(context=ssl.create_default_context(),timeout=45) as ftp:
    ftp.connect(ep.hostname,ep.port or 21);ftp.login(os.environ['LOLIPOP_FTP_USER'],os.environ['LOLIPOP_FTP_PASSWORD']);ftp.prot_p()
    ftp.cwd('sanrio-fan')
    with urllib.request.urlopen('https://sanrio-fan.site/robots.txt',timeout=20) as r:
        if r.status!=200 or get(ftp,'robots.txt')!=r.read():raise RuntimeError('WordPress root identity mismatch')
    if 'wp-config.php' not in ftp.nlst():raise RuntimeError('WordPress root missing')
    ftp.cwd('wp-content/mu-plugins')
    if name in ftp.nlst():
        old=get(ftp,name)
        if old!=data and hashlib.sha256(old).hexdigest() not in ('502b33e3010e5ebfa7a5d08ad8b4ff9afc107fd351826672005420d564e070db','4359f44afc6685e12d54c86152c33a39f84e562a355a6bd35ce9ae97646ee4fb'):
            raise RuntimeError('Unknown existing daily-photo plugin; refuse overwrite')
    else:old=None
    if old==data:print('Daily remote-photo plugin already verified.')
    else:
        tmp=name+'.'+os.environ['GITHUB_RUN_ID']+'.tmp'
        ftp.storbinary('STOR '+tmp,io.BytesIO(data))
        if get(ftp,tmp)!=data:raise RuntimeError('Daily photo upload verification failed')
        ftp.rename(tmp,name)
        if get(ftp,name)!=data:raise RuntimeError('Daily photo plugin verification failed')
        print('Daily remote-photo plugin installed and verified.')
