"""Deploy new read-only endpoint using the existing private FTPS location. No database mutation."""
import ftplib,io,os,pathlib,ssl,subprocess,tempfile,urllib.parse,secrets
NAME='sanrio-sites-insights.php'

def main():
    data=pathlib.Path('server/lolipop/'+NAME).read_bytes();tmp=NAME+'.'+secrets.token_hex(8)+'.tmp'
    settings=os.environ;host=urllib.parse.urlsplit(settings['HOST'] if '://' in settings['HOST'] else 'ftp://'+settings['HOST'])
    def read(f,p):
        b=io.BytesIO()
        def append(chunk):
            if b.tell()+len(chunk)>2000000:raise RuntimeError('remote cap')
            b.write(chunk)
        f.retrbinary('RETR '+p,append);return b.getvalue()
    with ftplib.FTP_TLS(context=ssl.create_default_context(),timeout=40) as f:
        f.connect(host.hostname,host.port or 21);f.login(settings['USER_FTP'],settings['PASS_FTP']);f.prot_p();f.cwd(settings['DIR'])
        names={pathlib.PurePosixPath(n).name for n in f.nlst()}
        if not {'config.php','sanrio-insights.php'}<=names:raise RuntimeError('expected existing endpoint root missing')
        previous=read(f,NAME) if NAME in names else None
        if previous is not None and previous!=data:raise RuntimeError('refusing unexpected endpoint overwrite')
        installed=False
        try:
            if previous is None:
                f.storbinary('STOR '+tmp,io.BytesIO(data));assert read(f,tmp)==data
                assert NAME not in {pathlib.PurePosixPath(n).name for n in f.nlst()}
                f.rename(tmp,NAME);installed=True;assert read(f,NAME)==data
            # Read only existing private config into a 0600 ephemeral file; PHP emits no values or credentials.
            with tempfile.NamedTemporaryFile(suffix='.php') as c:
                c.write(read(f,'config.php'));c.flush();subprocess.run(['php','scripts/verify-sanrio-sites-insights.php',c.name],check=True,timeout=100)
            print('New aggregate endpoint exact bytes and live private access verified')
        except Exception:
            if installed and read(f,NAME)==data:f.delete(NAME);print('New endpoint removed after verification failure')
            raise RuntimeError('endpoint deployment not verified') from None
        finally:
            if tmp in {pathlib.PurePosixPath(n).name for n in f.nlst()} and read(f,tmp)==data:f.delete(tmp)
if __name__=='__main__':main()
