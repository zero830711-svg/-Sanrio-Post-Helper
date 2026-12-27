(()=>{
"use strict";
function parseArchiveArray(text,label){
  const m=text.match(/=\s*(\[[\s\S]*\])\s*;?\s*$/);
  if(!m)throw new Error(label+" を解析できません");
  return JSON.parse(m[1]);
}
function parseTweetJs(text){
  return parseArchiveArray(text,"tweets.js").map(x=>x.tweet||x).filter(x=>x&&(x.id||x.id_str));
}
function parseNoteJs(text){
  return parseArchiveArray(text,"note-tweet.js").map(x=>x.noteTweet||x).filter(x=>x&&x.core&&x.core.text);
}
function normalizeForMatch(s){
  return String(s||"")
    .replace(/https?:\/\/t\.co\/\S+/g," ")
    .replace(/[.…]+\s*$/g,"")
    .replace(/\s+/g," ")
    .trim();
}
function attachNoteFullText(tweets,notes){
  if(!notes.length)return {matched:0};
  const pool=notes.map(n=>({n,text:String(n.core?.text||""),norm:normalizeForMatch(n.core?.text||"")}));
  let matched=0;
  for(const t of tweets){
    const short=normalizeForMatch(t.full_text||t.text||"");
    if(short.length<30)continue;
    let best=-1,bestScore=0;
    for(let i=0;i<pool.length;i++){
      const p=pool[i]; if(!p)continue;
      let score=0;
      if(p.norm.startsWith(short))score=short.length+1000;
      else if(short.length>=30&&p.norm.includes(short.slice(0,Math.min(short.length,120))))score=Math.min(short.length,120);
      if(score && score===bestScore)best=-1;else if(score>bestScore){best=i;bestScore=score}
    }
    if(best>=0){
      t.__fullText=pool[best].text;
      pool[best]=null;
      matched++;
    }
  }
  return {matched};
}
function archiveTweetId(t){return String(t?.id_str||t?.id||"").trim()}
function archiveVisibleText(tweet,raw){
  let value=String(raw||"");
  const media=[...(tweet?.entities?.media||[]),...(tweet?.extended_entities?.media||[])];
  const mediaUrls=new Set(media.map(x=>String(x?.url||"").trim()).filter(Boolean));
  let removedMediaLinks=0,expandedLinks=0;
  for(const source of mediaUrls){
    const count=value.split(source).length-1;
    if(count){value=value.split(source).join("");removedMediaLinks+=count}
  }
  const entities=[...(tweet?.entities?.urls||[]),...(tweet?.extended_entities?.urls||[])];
  const replacements=new Map();
  for(const entity of entities){
    const source=String(entity?.url||"").trim();
    if(!source||mediaUrls.has(source)||!/^https?:\/\/t\.co\//i.test(source))continue;
    const target=String(entity?.expanded_url||entity?.display_url||"").trim();
    if(!target||/^https?:\/\/t\.co\//i.test(target))continue;
    const visible=/^https?:\/\//i.test(target)?target:"https://"+target;
    replacements.set(source,visible);
  }
  for(const [source,target] of replacements){
    const count=value.split(source).length-1;
    if(count){value=value.split(source).join(target);expandedLinks+=count}
  }
  value=value.replace(/[ \t]+\n/g,"\n").replace(/\n[ \t]+/g,"\n").replace(/[ \t]{2,}/g," ").trimEnd();
  return {text:value,removedMediaLinks,expandedLinks};
}

function statusIdFromUrl(url){const m=String(url||"").match(/status\/(\d+)/);return m?m[1]:""}
function localPostId(item){return String(item?.postId||statusIdFromUrl(item?.xUrl)||"").trim()}
function textQuality(value){
  const s=String(value||"").trim();
  if(!s)return -1;
  let score=s.length;
  score+=(s.match(/\n/g)||[]).length*8;
  score+=(s.match(/https?:\/\/\S+/g)||[]).length*6;
  if(/[。！？!?)）】」』]$/.test(s))score+=8;
  if(/(?:…|\.\.\.)\s*(?:https?:\/\/\S+)?$/.test(s))score-=80;
  if(s.length<80)score-=20;
  return score;
}
function chooseFullerText(existing,candidate){
  const a=String(existing||""),b=String(candidate||"");
  return textQuality(b)>textQuality(a)?b:a;
}

async function entries(file){
 const view=async(p,n)=>new DataView(await file.slice(p,p+n).arrayBuffer());
 const start=Math.max(0,file.size-65557),tail=await view(start,65557);
 let i=tail.byteLength-22;
 while(i>=0&&(tail.getUint32(i,true)!==0x06054b50||i+22+tail.getUint16(i+20,true)!==tail.byteLength))i--;
 if(i<0)throw Error("ZIP形式を確認してください");
 let size=tail.getUint32(i+12,true),offset=tail.getUint32(i+16,true);
 const wide=(v,p)=>Number(v.getBigUint64(p,true));
 if(start+i>=20){
 const loc=await view(start+i-20,20);
 if(loc.getUint32(0,true)===0x07064b50){
 const end=await view(wide(loc,8),56);size=wide(end,40);offset=wide(end,48);
 }}
 if(size>128*1024**2||offset+size>file.size)throw Error("ZIPの目録が大きすぎるか破損しています");
 const d=await view(offset,size),out=[],dec=new TextDecoder();
 for(let p=0;p<size;){
 const u=n=>d.getUint16(p+n,true),l=n=>d.getUint32(p+n,true);
 if(l(0)!==0x02014b50)throw Error("ZIP目録エラー");
 const name=dec.decode(new Uint8Array(d.buffer,p+46,u(28))),method=u(10),crc=l(16);
 let len=l(24),packed=l(20),pos=l(42);
 for(let j=p+46+u(28);j<p+46+u(28)+u(30);j+=4+d.getUint16(j+2,true)){
 if(d.getUint16(j,true)!==1)continue;
 let q=j+4;
 if(len===4294967295){len=wide(d,q);q+=8}
 if(packed===4294967295){packed=wide(d,q);q+=8}
 if(pos===4294967295)pos=wide(d,q);
 }
 p+=46+u(28)+u(30)+u(32);
 if(!/(^|\/)data\/((tweets?|note-tweet)(-part\d+)?\.js|tweets_media\/\d+-[^/]+)$/i.test(name))continue;
 out.push({name,crc,len,async read(){
 if(len>512*1024**2||![0,8].includes(method))throw Error("読み込み不可 "+name);
 const h=await view(pos,30),b=pos+30+h.getUint16(26,true)+h.getUint16(28,true);
 const raw=file.slice(b,b+packed);
 const blob=method?await new Response(raw.stream().pipeThrough(new DecompressionStream("deflate-raw"))).blob():raw;
 if(blob.size!==len)throw Error("サイズ不一致 "+name);
 return blob;
 }});
 }
 return out
}

globalThis.chiReadTweets=async file=>{
 const out=[];
 for(const entry of await entries(file)){
  if(!/(?:^|\/)tweets?(?:-part\d+)?\.js$/i.test(entry.name))continue;
  for(const t of parseTweetJs(await (await entry.read()).text()))out.push(t);
 }
 return out;
};
const btn=document.getElementById("xZipStart"),input=document.getElementById("xZipFile");
if(!btn||!input)return;
const log=s=>document.getElementById("xZipLog").textContent=s;
const last=document.getElementById("xZipLast"),key="sanrioZipLast1";
last.textContent=localStorage.getItem(key)||"";
btn.onclick=()=>input.click();
async function upload(e,id,x){
 const blob=await e.read(),field=/\.(mp4|mov|webm)$/i.test(e.name)?"videos":"images";
 const urls=mediaArray(x[field]);
 if(urls.length){
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await blob.arrayBuffer())),b=>b.toString(16).padStart(2,"0")).join("");
 if(urls.some(url=>url.includes("/"+id+"/"+hash+".")))return false;
 }
 const form=new FormData();
 form.append("post_ids[]",id);form.append("media[]",blob,e.name.split("/").pop());
 const res=await fetch(archiveMediaApiUrl(),{method:"POST",headers:{Authorization:"Bearer "+cloudSettings().key},body:form,signal:AbortSignal.timeout(120000)});
 if(!res.ok)throw Error("メディア保存 HTTP "+res.status);
 const row=(await res.json()).results?.[0];
 if(!row?.ok||!row.publicUrl||String(row.postId)!==id)throw Error(row?.error||"メディア保存失敗");
 if(urls.includes(row.publicUrl))return false;
 x[field]=[...urls,row.publicUrl];return true;
}
async function refreshZipViews(){
 const results=await Promise.allSettled([renderToday,renderAnalytics,renderArchive,renderArchiveCloudStatus,renderDataHealth,renderRevenuePick,renderRecentUsed,renderTodayProgress,renderDataFreshness].map(fn=>Promise.resolve().then(()=>fn())));
 if(results.some(r=>r.status==="rejected"))log("保存結果は下記の通りです。一部の集計を表示できません。再読み込みしてください。");
}
input.onchange=async()=>{
 const file=input.files[0];if(!file)return;
 input.value="";btn.disabled=true;
 let locked=false,added=0,updated=0,failed=0,uploaded=0,reason="";
 try{
 if(!cloudConfigured())throw Error("先にクラウド同期設定を確認してください");
 log("ZIPを確認中…");
 const posts=new Map(),notes=[],files=new Map();
 for(const e of await entries(file)){
 const m=e.name.match(/tweets_media\/(\d+)-/i);
 if(m){if(!files.has(m[1]))files.set(m[1],[]);files.get(m[1]).push(e);continue}
 const s=await (await e.read()).text();
 if(/\/note-tweet/i.test(e.name)){for(const n of parseNoteJs(s))notes.push(n)}
 else for(const t of parseTweetJs(s)){
 const id=archiveTweetId(t);if(/^\d+$/.test(id))posts.set(id,t);
 }
 }
 if(!posts.size)throw Error("data/tweets.js に投稿が見つかりません");
 attachNoteFullText([...posts.values()],notes);
 log(posts.size+"件をクラウドと照合中…");
 if(!(await cloudPullMerge({refresh:false})).ok)throw Error("クラウド読込失敗");
 await acquireCloudOperation();locked=true;
 const known=new Map((await dbGetAll()).map(x=>[localPostId(x),x]));
 let batch=[],i=0;
 async function save(){
 if(!batch.length)return;
 await sendCloudItems(batch);await dbPutMany(batch);batch=[];
 }
 for(const [id,t] of posts){
 log("確認中 "+(++i)+" / "+posts.size+"件　メディア追加 "+uploaded+"件");
 const old=known.get(id);
 const text=archiveVisibleText(t,t.__fullText||t.full_text||t.text).text;
 const x=old?{...old}:{id:"xarchive-"+id,postId:id,xUrl:"https://x.com/i/web/status/"+id,source:"x-archive",postedAt:t.created_at||"",text};
 if(old&&(!old.text||old.source==="x-archive"&&!old.editedAt&&!old.edited))x.text=chooseFullerText(old.text,text);
 let changed=!old||old.text!==x.text;
 if(typeof archiveLinkMap!=="undefined")for(const entity of t.entities?.urls||[]){
  const src=entity.expanded_url,dst=entity.unwound_url||entity.unwound?.url;
  if(/^https?:\/\/t\.co\/[a-z0-9]+$/i.test(entity.url||'')&&/^https?:\/\//i.test(src||'')&&x.archiveTargets?.[entity.url]!==src){
   x.archiveTargets={...x.archiveTargets,[entity.url]:src};changed=true;
  }
  const kind=archiveLinkMap.kind(src);
  if(kind&&archiveLinkMap.parse(dst,kind)&&!x.archiveTargets?.[src]){
   const target=new URL(dst);x.archiveTargets={...x.archiveTargets,[src]:target.origin+target.pathname};changed=true;
  }
 }
 for(const e of files.get(id)||[]){
 try{if(await upload(e,id,x)){changed=true;uploaded++}}
 catch(err){failed++;reason=err.message}
 }
 if(changed){
 if(old)updated++;else added++;
 x.updatedAt=new Date().toISOString();batch.push(x);
 if(batch.length>=10)await save();
 }
 }
 await save();
 releaseCloudOperation();locked=false;
 searchIndex=null;searchIndexSignature="";
 const summary="追加 "+added+"件・補完 "+updated+"件・メディア追加 "+uploaded+"件";
 last.textContent=new Date().toLocaleString("ja-JP")+"　"+summary+"・失敗 "+failed+"件";
 localStorage.setItem(key,last.textContent);
 log(failed?"未完了 "+reason+"。同じZIPで再試行できます。":"同期完了");
 await refreshZipViews();
 }catch(e){if(locked){releaseCloudOperation();locked=false;await refreshZipViews()}log("更新停止　"+e.message+"。同じZIPを選び直すと保存済みの分を照合して再開します。")}
 finally{if(locked)releaseCloudOperation();btn.disabled=false}
};
})();