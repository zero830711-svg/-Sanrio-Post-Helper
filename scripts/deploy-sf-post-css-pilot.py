#!/usr/bin/env python3
"""Transactional two-post MU plugin deployment using existing verified FTPS scope.
No WP post, URL, SEO settings, JS or data changes. No site-wide cache purge.
"""
import argparse,base64,ftplib,hashlib,importlib.util,io,json,os,re,secrets,ssl,subprocess,sys,tempfile,time,urllib.parse,urllib.request
from pathlib import Path
BASE=Path(__file__).resolve().parent
NAME='sf-post-css-pilot.php'
HASH='bc015947ec95600c8b08af52e18439797b4bb7923e278a386f07344a8488f162'
TEST_HASH='d4be5aa3da31962044767ac4f6fd466304633f1846207ad50a905e38a86d8ff1'
VERIFY_HASH='d7cc4c267049c079532521d7324639b922e94aa4c338f770930ce946272966a1'
BROWSER_HASH='a195fd74bb0d30659823e939d86bafbb53fed1ddac44e7d3349c2f98c059a6bf'
SITE='https://sanrio-fan.site'; IDS=[9296,9379];CONTROL=9039
HELPER='sf-post-css-purge-onetime.php';ROUTE=SITE+'/wp-json/sf-maint/v1/post-css-pilot-cache'
spec=importlib.util.spec_from_file_location('verify',BASE/'verify-sf-post-css-pilot.py');v=importlib.util.module_from_spec(spec);spec.loader.exec_module(v)

def hash_bytes(data):return hashlib.sha256(data).hexdigest()
def checked_source(name,expected):
    data=(BASE/name).read_bytes()
    if hash_bytes(data)!=expected:raise RuntimeError('Reviewed source hash mismatch: '+name)
    return data

def checks():
    plugin=checked_source(NAME,HASH)
    checked_source('test-sf-post-css-pilot.php',TEST_HASH);checked_source('verify-sf-post-css-pilot.py',VERIFY_HASH);checked_source('check-sf-post-css-browser.cjs',BROWSER_HASH)
    assert list(v.TARGETS)==IDS and list(v.CONTROL)==[CONTROL]
    subprocess.run(['php','-l',str(BASE/NAME)],check=True)
    subprocess.run(['php',str(BASE/'test-sf-post-css-pilot.php')],check=True)
    return plugin

def verify(mode,state):
    subprocess.run([sys.executable,str(BASE/'verify-sf-post-css-pilot.py'),mode,'--state-dir',str(state)],check=True,timeout=150)

def prepare(state):
    checks();verify('baseline',state);verify('simulate',state)
    css,*_=v.fetch(v.ASSET);assert v.sha(css)==v.SUFFIX
    (state/'shared.css').write_text(css,encoding='utf8')
    php=r'''
    define('ABSPATH',1);function add_action(...$args){}function esc_url($url){return htmlspecialchars($url,ENT_QUOTES,'UTF-8');}
    require $argv[1]; echo sf_post_css_pilot_transform(file_get_contents($argv[2]),(int)$argv[3],$argv[4]);
    '''
    for ident in IDS:
        base=state/('baseline-'+str(ident)+'.html')
        expected=v.simulate(base.read_text(encoding='utf8'),ident)
        # Newline normalization may differ only in test runner's file read; use exact byte baseline for PHP comparison.
        raw=base.read_bytes().decode('utf8');expected=v.simulate(raw,ident)
        transformed=subprocess.check_output(['php','-r',php,str(BASE/NAME),str(base),str(ident),v.ASSET],timeout=25).decode('utf8')
        assert transformed==expected,'actual PHP transform differs from independent simulation'
        (state/('after-'+str(ident)+'.html')).write_text(transformed,encoding='utf8')
        print('PHP actual source matches independent preview',ident,flush=True)
    subprocess.run(['node',str(BASE/'check-sf-post-css-browser.cjs'),str(state)],check=True,timeout=120)
    (state/'prepared.ok').write_text(HASH,encoding='ascii')

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args):return None

def get_public(url):
    with urllib.request.build_opener(NoRedirect()).open(urllib.request.Request(url,headers={'User-Agent':'Sanrio CSS audit'}),timeout=20) as r:
        assert r.status==200 and r.geturl()==url
        return r.read(1048576)

def connect():
    ep=urllib.parse.urlsplit(os.environ['HOST'] if '://' in os.environ['HOST'] else 'ftp://'+os.environ['HOST'])
    f=ftplib.FTP_TLS(context=ssl.create_default_context(),timeout=45)
    try:
        f.connect(ep.hostname,ep.port or 21);f.login(os.environ['USER_FTP'],os.environ['PASS_FTP']);f.prot_p();f.cwd('sanrio-fan')
        if 'wp-config.php' not in f.nlst() or read(f,'robots.txt',1048576)!=get_public(SITE+'/robots.txt'):raise RuntimeError('FTPS WordPress root did not match public robots')
        f.cwd('wp-content/mu-plugins')
        if not {'sf-home-lean.php','sf-product-lean.php'}.issubset(set(f.nlst())):raise RuntimeError('Existing MU plugin root not verified')
        return f
    except Exception:
        f.close();raise

def read(f,n,limit=400000):
    b=io.BytesIO()
    def append(chunk):
        if b.tell()+len(chunk)>limit:raise RuntimeError('Remote file exceeds comparison cap')
        b.write(chunk)
    f.retrbinary('RETR '+n,append);return b.getvalue()

def put_new(f,n,body,run):
    tmp=n+'.'+run+'.tmp'
    if n in f.nlst() or tmp in f.nlst():raise RuntimeError('Refusing to overwrite existing file')
    try:
        f.storbinary('STOR '+tmp,io.BytesIO(body))
        assert read(f,tmp)==body,'Uploaded temporary bytes mismatch'
        if n in f.nlst():raise RuntimeError('Destination appeared during upload')
        f.rename(tmp,n)
        assert read(f,n)==body,'Renamed file bytes mismatch'
    finally:
        if tmp in f.nlst():
            if read(f,tmp)==body:f.delete(tmp)
            else:raise RuntimeError('Unexpected temporary contents left untouched')

def remove_if_owned(f,n,body):
    if n not in f.nlst():return False
    if read(f,n)!=body:raise RuntimeError('Remote file not exact reviewed bytes; not deleted: '+n)
    f.delete(n)
    if n in f.nlst():raise RuntimeError('File deletion not confirmed')
    return True

def helper_body(token):
    digest=hashlib.sha256(token.encode()).hexdigest();expires=int(time.time())+1100
    # No caller-provided URLs; two fixed post IDs and exact slugs only. WordPress REST app password and random expiring token required.
    body=r'''<?php
defined('ABSPATH') || exit;
add_action('rest_api_init',static function(){
 $posts=[9296=>'toptoy-hello-kitty-little-family',9379=>'sf-daily-product-f056fe85aabb2f30dfb0'];
 register_rest_route('sf-maint/v1','/post-css-pilot-cache',[
  'methods'=>'POST',
  'permission_callback'=>static function($r)use($posts){
   if(time()>__EXPIRES__||!hash_equals('__TOKEN_HASH__',hash('sha256',(string)$r->get_header('X-SF-Pilot-Token'))))return false;
   foreach($posts as $id=>$slug){if(!current_user_can('edit_post',$id))return false;}
   return true;
  },
  'callback'=>static function($r)use($posts){
   $mode=$r->get_param('mode');
   if(!in_array($mode,['check','purge'],true)||!has_action('litespeed_purge_url'))return new WP_Error('sf_pilot_no_hook','Scoped cache maintenance unavailable',['status'=>503]);
   $urls=[];
   foreach($posts as $id=>$slug){
    $p=get_post($id);$url='https://sanrio-fan.site/'.$slug.'/';
    if(!($p instanceof WP_Post)||$p->post_status!=='publish'||$p->post_type!=='post'||$p->post_name!==$slug||get_permalink($p)!==$url)return new WP_Error('sf_pilot_wrong_post','Target changed',['status'=>409]);
    $urls[]=$url;
   }
   if($mode==='purge'){foreach($urls as $url){do_action('litespeed_purge_url',$url);}}
   return ['mode'=>$mode,'ids'=>array_keys($posts)];
  }
 ]);
});
'''.replace('__EXPIRES__',str(expires)).replace('__TOKEN_HASH__',digest).encode()
    with tempfile.NamedTemporaryFile(suffix='.php') as f:
        f.write(body);f.flush();subprocess.run(['php','-l',f.name],check=True,stdout=subprocess.DEVNULL)
    return body

def cache_request(mode,token):
    basic=base64.b64encode((os.environ['WP_USER']+':'+os.environ['WP_PASS']).encode()).decode()
    req=urllib.request.Request(ROUTE,headers={'Authorization':'Basic '+basic,'X-SF-Pilot-Token':token,'Content-Type':'application/json','User-Agent':'Sanrio scoped cache check'},data=json.dumps({'mode':mode}).encode(),method='POST')
    with urllib.request.build_opener(NoRedirect()).open(req,timeout=25) as r:
        if r.status!=200 or r.geturl()!=ROUTE:raise RuntimeError('Scoped cache request failed')
        result=json.loads(r.read(1024));assert result=={'mode':mode,'ids':IDS},'Unexpected scoped purge response'
    print('Scoped cache',mode,'confirmed for IDs',IDS,flush=True)

def deploy(state):
    data=checks()
    if (state/'prepared.ok').read_text().strip()!=HASH:raise RuntimeError('Preview not confirmed')
    # Refresh both baseline pages just before upload; abort if content changed after preview.
    for pid,slug in (v.TARGETS|v.CONTROL).items():
        h,*_=v.fetch(SITE+'/'+slug+'/');old=(state/('baseline-'+str(pid)+'.html')).read_text()
        if v.Fingerprint(h,pid).facts()!=v.Fingerprint(old,pid).facts() or v.sha(v.split(h,pid)[2])!=v.SUFFIX:
            raise RuntimeError('Content or CSS changed during preview')
    run=os.environ.get('GITHUB_RUN_ID','')+'.'+os.environ.get('GITHUB_RUN_ATTEMPT','')
    if not re.fullmatch(r'\d+\.\d+',run):raise RuntimeError('GitHub run identity unavailable')
    token=secrets.token_hex(32);helper=helper_body(token);f=None;reserved=False;plugin_attempted=False;success=False
    try:
        f=connect()
        if NAME in f.nlst() or HELPER in f.nlst():raise RuntimeError('Pilot/helper exists; refusing overwrite')
        reserved=True
        put_new(f,HELPER,helper,run)
        cache_request('check',token)
        plugin_attempted=True
        put_new(f,NAME,data,run)
        cache_request('purge',token)
        verify('verify',state)
        # Confirm second ordinary public GET shows unchanged semantic fields, preventing stale/cold-only false success.
        verify('verify',state)
        success=True
        print('CSS pilot live verified, both target posts and untouched control; plugin SHA256',HASH,flush=True)
    except Exception as exc:
        # Never print external exception text (URLs, response contents, secrets); only the error class.
        print('Deployment verification failed:',type(exc).__name__,flush=True)
        if reserved:
            if f:
                try:f.close()
                except Exception:pass
            f=connect()
            if plugin_attempted:
                deleted=remove_if_owned(f,NAME,data)
                print('Exact pilot rollback removal',deleted,flush=True)
                # WordPress may have cached the optimized HTML even on a failed verification; purge only these two URLs.
                if HELPER in f.nlst() and read(f,HELPER)==helper:cache_request('purge',token)
                elif deleted:raise RuntimeError('Rollback removed exact plugin but scoped cache helper unavailable')
                for pid,slug in v.TARGETS.items():
                    restored,*_=v.fetch(SITE+'/'+slug+'/')
                    if 'sf-cocoon-cache-css' in restored or v.sha(v.split(restored,pid)[2])!=v.SUFFIX:raise RuntimeError('Rollback page cache or CSS not yet verified')
                print('Both public post CSS baselines restored after rollback',flush=True)
        raise RuntimeError('Pilot not verified; review deployment and rollback logs') from None
    finally:
        if f and reserved:
            try:remove_if_owned(f,HELPER,helper)
            finally:f.close()
        elif f:f.close()
    if success:print('Temporary scoped purge helper removed',flush=True)

def main():
    p=argparse.ArgumentParser();p.add_argument('mode',choices=('preview','deploy'));p.add_argument('--state-dir',type=Path,required=True);a=p.parse_args();a.state_dir.mkdir(parents=True,exist_ok=True)
    if a.mode=='preview':prepare(a.state_dir)
    else:deploy(a.state_dir)
if __name__=='__main__':main()
