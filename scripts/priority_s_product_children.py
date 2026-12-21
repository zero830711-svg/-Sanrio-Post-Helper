"""Alternative pagination after native WordPress pagination canonical mismatch.
Create explicitly addressed child pages, then change the hub only after all
children have passed public verification. On error revert hub and child status.
"""
import base64, json, os, re, subprocess, time, urllib.request
from pathlib import Path
import priority_s_product_hub as base

API=base.SITE+"/wp-json/wp/v2/pages"
PREFIX="priority-catalog-"
BACKUP=Path("priority-s-child-backup.enc")

def request(path="",payload=None):
    assert re.fullmatch(r"(?:(?:/\d+)?(?:\?[a-zA-Z0-9_=&,%-]+)?)",path)
    token=base64.b64encode((os.environ["SANRIO_WP_USER"]+":"+os.environ["SANRIO_WP_APP_PASSWORD"]).encode()).decode()
    headers={"Authorization":"Basic "+token,"Content-Type":"application/json","User-Agent":"SanrioFanSiteAudit/1.0 (bounded product pagination)"}
    req=urllib.request.Request(API+path,headers=headers,data=json.dumps(payload,ensure_ascii=False).encode() if payload is not None else None)
    with urllib.request.build_opener(base.NoRedirect).open(req,timeout=45) as f:
        return json.load(f)

def slug(n): return PREFIX+str(n).zfill(2)
def url(n): return base.HUB if n==1 else base.HUB+slug(n)+"/"

def build(raw):
    updated,chunks=base.split(raw)
    parts=updated.split("<!--nextpage-->")
    for n,part in enumerate(parts):
        for i in range(2,len(parts)+1):
            part=part.replace('href="'+base.HUB+str(i)+'/"','href="'+url(i)+'"')
        if n: part=part.replace(".page-id-3100 ", ".page ")
        parts[n]=part
    assert [base.detail_links(p) for p in parts]==chunks
    assert base.detail_links(''.join(parts))==base.detail_links(raw)
    return parts,chunks

def verify(n,expected,before):
    u=url(n)
    raw,ms,headers=base.request(u)
    s=base.Scan();s.feed(raw.decode("utf-8","replace"))
    got=set(base.detail_links(raw.decode("utf-8","replace")))
    assert set(expected).issubset(got), f"page {n} missing expected links"
    assert len(got)<=len(expected)+15,f"page {n} unbounded links"
    assert len(raw)<before*.8,f"page {n} HTML not reduced"
    assert s.canonical==[u],f"page {n} canonical mismatch: {s.canonical}"
    assert not re.search(r"\b(noindex|none)\b"," ".join(s.robots+[headers.get("X-Robots-Tag","")]),re.I),f"page {n} noindex"
    assert url(1 if n>1 else 2) in s.links,f"page {n} navigation missing"
    return {"page":n,"bytes":len(raw),"ttfb_ms":ms,"links":len(got),"canonical":True}

def prepare():
    raw=base.read_page()
    parts,chunks=build(raw)
    data,ms,_=base.request(base.HUB)
    assert set(base.detail_links(raw)).issubset(base.detail_links(data.decode("utf-8","replace")))
    all_children=request("?context=edit&parent=3100&status=any&per_page=100&_fields=id,slug,status")
    assert not any(p["slug"].startswith(PREFIX) for p in all_children),"existing managed child pages: abort rather than overwrite"
    payload=json.dumps({"raw":raw,"parts":parts,"chunks":chunks,"bytes":len(data),"ms":ms},ensure_ascii=False).encode()
    subprocess.run(["openssl","enc","-aes-256-cbc","-salt","-pbkdf2","-iter","200000","-pass","env:SANRIO_WP_APP_PASSWORD","-out",str(BACKUP)],input=payload,check=True)
    print("PREPARED",json.dumps({"products":sum(map(len,chunks)),"pages":len(parts),"before_bytes":len(data),"before_ms":ms}))

def apply():
    p=json.loads(subprocess.run(["openssl","enc","-d","-aes-256-cbc","-pbkdf2","-iter","200000","-pass","env:SANRIO_WP_APP_PASSWORD","-in",str(BACKUP)],stdout=subprocess.PIPE,check=True).stdout)
    original,parts,chunks=p["raw"],p["parts"],p["chunks"]
    assert base.read_page()==original,"hub changed since preparation"
    created=[]
    hub_attempt=False
    results=[]
    try:
        for n in range(2,len(parts)+1):
            # Publish an explicit child slug; retain all new IDs for soft rollback.
            page=request("",{"title":f"サンリオグッズの商品情報｜一覧 {n}ページ目","slug":slug(n),"status":"draft","parent":3100,"content":parts[n-1],"excerpt":f"サイズ・素材付きサンリオグッズ一覧の{n}ページ目。"})
            created.append((n,page["id"]))
            assert page["slug"]==slug(n) and page["parent"]==3100 and page["status"]=="draft"
            time.sleep(1)
            saved=request("/"+str(page["id"]),{"status":"publish"})
            assert saved["link"]==url(n) and saved["status"]=="publish"
            time.sleep(2)
            result=verify(n,chunks[n-1],p["bytes"])
            results.append(result)
            print("CHILD VERIFIED",json.dumps(result),flush=True)
        assert base.read_page()==original,"concurrent hub edit"
        hub_attempt=True
        base.write(parts[0])
        assert base.read_page()==parts[0],"hub content mismatch"
        time.sleep(3)
        results.append(verify(1,chunks[0],p["bytes"]))
        print("PUBLISHED AND VERIFIED",json.dumps({"products_preserved":sum(map(len,chunks)),"pages":len(parts),"before_bytes":p["bytes"],"before_ms":p["ms"],"verified":results}),flush=True)
    except Exception:
        if hub_attempt and base.read_page()==parts[0]:
            base.write(original)
            assert base.read_page()==original
            print("HUB ROLLBACK VERIFIED",flush=True)
        if base.read_page()==original:
            for n,id in reversed(created):
                try:
                    q=request("/"+str(id)+"?context=edit")
                    if q["parent"]==3100 and q["slug"]==slug(n) and q["content"]["raw"]==parts[n-1]:
                        if q["status"]!="draft":request("/"+str(id),{"status":"draft"})
                        assert request("/"+str(id)+"?context=edit")["status"]=="draft"
                        print("CHILD DRAFT RESTORED",n,id,flush=True)
                    else:print("CHILD CHANGED: leave for review",n,id,flush=True)
                except Exception as exc:print("CHILD ROLLBACK FAILED",n,id,type(exc).__name__,flush=True)
        raise

def test():
    base.local_test()
    raw=base.MARK+'<style>.page-id-3100 .sf-detail-hub{display:grid}</style><section><div class="sf-detail-hub">'+''.join(f'<a href="{base.SITE}/product-{i:016x}/"><strong>{i}</strong></a>' for i in range(101))+'</div></section>'
    parts,chunks=build(raw)
    assert list(map(len,chunks))==[50,50,1]
    assert 'href="'+url(2)+'"' in parts[0] and ".page .sf-detail-hub" in parts[1]
    assert len(set(base.detail_links(''.join(parts))))==101
    print("PASS child URLs, CSS scope and full set preservation")

if __name__=="__main__":
    import sys
    {"test":test,"prepare":prepare,"apply":apply}[sys.argv[1]]()
