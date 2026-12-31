import gzip, pathlib, re, socket,collections,functools,concurrent.futures
def verify(ip):
 try:
  h=socket.gethostbyaddr(ip)[0].lower().rstrip('.')
  return h.endswith('.googlebot.com') and ip in {r[4][0] for r in socket.getaddrinfo(h,None)}
 except Exception:return None
files=pathlib.Path.home()/'Downloads'
rows={}
for site in ('sanrio-fan.site','smart-worklab.com'):
 for path in sorted(files.glob(site+'_20??????.log.gz'))[-28:]:
  with gzip.open(path,'rt',errors='replace') as f:
   found=[]
   for line in f:
    if not re.search(r'Googlebot(?:/|\b)',line.split('"')[-2] if '"' in line else '',re.I):continue
    m=re.search(r'^(\S+) .*?"\w+ ([^ ?]+)[^"]*" (\d{3})',line)
    if m:found.append(m.groups())
   rows[path.name]=found
ips=set(x[0] for v in rows.values() for x in v)
with concurrent.futures.ThreadPoolExecutor(10) as pool:ok=dict(zip(ips,pool.map(verify,ips)))
import json
out=[]
for name,items in rows.items():
 valid=[i for i in items if ok[i[0]]]
 counts=collections.Counter(i[2][0] for i in valid)
 day=name.split('_')[1][:8]
 out.append(['smart' if name.startswith('smart') else 'sanrio',day[:4]+'-'+day[4:6]+'-'+day[6:],len(valid),len(set(i[1] for i in valid)),counts['4'],counts['5'],len(items)-len(valid)])
print(json.dumps(out))