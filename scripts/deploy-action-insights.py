"""Guard the existing dashboard reader against concurrent Work updates.
Deploy only from the expected base or identical bytes; restore on failed live validation.
"""
import ftplib, hashlib, io, os, pathlib, secrets, ssl, subprocess, tempfile, urllib.parse
NAME='sanrio-sites-insights.php'
EXPECTED='2eb50a6cc6ff4e1835aa8f7c7dfad3aaffb685c2b4cb314ebcb12bdfadf05398'
def main():
    data=pathlib.Path('server/lolipop/'+NAME).read_bytes()
    settings=os.environ
    host=urllib.parse.urlsplit(settings['HOST'] if '://' in settings['HOST'] else 'ftp://'+settings['HOST'])
    def read(f,name):
        b=io.BytesIO()
        def append(chunk):
            if b.tell()+len(chunk)>3000000:raise RuntimeError('remote cap')
            b.write(chunk)
        f.retrbinary('RETR '+name,append);return b.getvalue()
    with ftplib.FTP_TLS(context=ssl.create_default_context(),timeout=40) as f:
        f.connect(host.hostname,host.port or 21);f.login(settings['USER_FTP'],settings['PASS_FTP']);f.prot_p();f.cwd(settings['DIR'])
        previous=read(f,NAME)
        if previous!=data and hashlib.sha256(previous).hexdigest()!=EXPECTED:
            raise RuntimeError('Remote endpoint differs from reviewed Work base; no change made')
        stage=NAME+'.'+secrets.token_hex(8)+'.tmp'
        installed=False
        try:
            if previous!=data:
                f.storbinary('STOR '+stage,io.BytesIO(data))
                if read(f,stage)!=data or read(f,NAME)!=previous:raise RuntimeError('Staging or concurrent change')
                # FTP rename on the same directory is atomic on the server.
                f.rename(stage,NAME);installed=True
                if read(f,NAME)!=data:raise RuntimeError('Readback mismatch')
            with tempfile.NamedTemporaryFile(suffix='.php') as c:
                c.write(read(f,'config.php'));c.flush()
                subprocess.run(['php','scripts/verify-sanrio-sites-insights.php',c.name,'--expect-compare','--expect-lifecycle'],check=True,timeout=100)
            print('Action dashboard endpoint exact bytes; authorized readback and unauthenticated denial verified',flush=True)
        except Exception:
            if installed and read(f,NAME)==data:
                rollback=NAME+'.'+secrets.token_hex(8)+'.tmp'
                f.storbinary('STOR '+rollback,io.BytesIO(previous))
                if read(f,rollback)==previous and read(f,NAME)==data:
                    f.rename(rollback,NAME)
                    print('Previous reader restored',flush=True)
            raise RuntimeError('Dashboard change not verified') from None
        finally:
            try:
                if read(f,stage)==data:f.delete(stage)
            except ftplib.error_perm:pass
if __name__=='__main__':main()
