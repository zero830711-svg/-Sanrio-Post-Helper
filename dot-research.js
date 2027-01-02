/* Private, read-only by default, dedicated discovery inbox. No SNS auto posting. */
(function(){
'use strict';
const endpoint='https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/dot-research.php';
const $=id=>document.getElementById(id);
const key=()=>{try{return localStorage.getItem('sanrioCloudSyncKey')||'';}catch{return '';}};
const stateLabels={ready:'投稿準備候補',watch:'先行監視・一般予約待ち',restock:'再入荷待ち',reference:'参考・既報'};
const imageLabels={verified:'商品写真確認済み',unverified:'写真未確認',placeholder:'商品写真未公開',restricted:'転載制限あり'};
const reviewLabels={new:'未確認',reviewed:'確認済み',dismissed:'見送り'};
function element(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
function safe(raw){try{const u=new URL(raw),h=u.hostname.toLowerCase();return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&/^[a-z0-9.-]+\.[a-z]{2,63}$/.test(h)&&!/(?:\.local|\.internal|\.localhost)$/.test(h)&&!/[\s<>\"\\]/.test(raw)?u.href:'';}catch{return '';}}
const saleLabels={preorder:'一般予約受付',available:'販売中',soldout:'売り切れ',closed:'受付終了',unverified:'販売未確認'};
const photoUrl=raw=>{const u=safe(raw);return u&&!/(?:^|\/)(?:logo|banner|favicon|sprite|placeholder)(?:[._-]|\/)/i.test(new URL(u).pathname)?u:'';};
const photos=r=>r.imageState==='verified'?[...new Set((Array.isArray(r.imageUrls)?r.imageUrls:[]).map(photoUrl).filter(Boolean))].slice(0,12):[];
function ready(r,now=Date.now()){
 if(!r||!['sanrio','chiikawa'].includes(r.ip)||!/^[a-f0-9]{64}$/.test(r.id||''))return false;
 const at=Number(r.saleCheckedAt)*1000;
 return r.state==='ready'&&['preorder','available'].includes(r.saleState)&&Number.isFinite(at)&&at>0&&now-at>=0&&now-at<=86400000&&!!safe(r.saleEvidenceUrl)&&photos(r).length>0;
}
function saleLabel(r){return [saleLabels[r.saleState]||'販売未確認',r.saleCheckedAt?'確認 '+fmt(r.saleCheckedAt):''].filter(Boolean).join(' ・ ');}
function clean(value,limit=180){return [...String(value||'').replace(/https?:\/\/\S+/gu,'').replace(/[<>#♡♥☆★✦]/gu,'').replace(/\s+/gu,' ').trim()].slice(0,limit).join('');}
function evidence(r){
 return [r.maker?'メーカー：'+clean(r.maker):'',r.characters?'キャラクター：'+clean(r.characters):'',r.release?'掲載元の発売・出荷予定：'+clean(r.release):'',r.price?'掲載元の価格：'+clean(r.price):'',saleLabel(r),r.reservation?'掲載元の予約・販売：'+clean(r.reservation):''].filter(Boolean);
}
function title(r,limit=80){return clean(r.title,limit);}
function draftKey(r){const u=new URL(safe(r.saleEvidenceUrl)||safe(r.sourceUrls?.[0]));u.hash='sph-dot-'+r.id;return u.href;}
function retailUrl(raw,k){const u=safe(raw);if(!u)return '';const p=new URL(u);return (k==='rakuten'?p.hostname==='item.rakuten.co.jp':['www.amazon.co.jp','amazon.co.jp'].includes(p.hostname))?u:'';}
function buildDraft(r,links=[]){
 const ip=r.ip==='chiikawa'?'ちいかわ':'サンリオ';
 const linkLines=links.map(x=>({...x,url:affiliate(x?.url,x?.kind)})).filter(x=>x.url).map(x=>(x.kind==='amazon'?'Amazon：':'楽天：')+x.url);
 const head='🎀【'+title(r,66)+'】🎀';
 // No unsupported stock/price claims; label the observed time and refer to source.
 const lines=[head,r.saleState==='preorder'?'🗓️ '+fmt(r.saleCheckedAt)+' 一般予約掲載を確認':'🛍️ '+fmt(r.saleCheckedAt)+' 販売掲載を確認','最新の条件は掲載元でご確認ください。'];
 const footer=linkLines.length?['🛍️ '+linkLines.join('\n'),'#'+ip+' #pr']:[...(r.ip==='chiikawa'?[]:['🔎 詳細はこちら\n'+safe(r.saleEvidenceUrl)]),'#'+ip];
 const weighted=t=>{let c=0;const v=t.replace(/https?:\/\/[^\s<>]+/gu,()=>{c+=23;return '';});for(const ch of v)c+=ch.codePointAt(0)<=0x10ff?1:2;return c;};
 let text=[...lines,...footer].join('\n\n');
 if(weighted(text)>280)text=[head,...footer].join('\n\n');
 return text;
}
async function fetchPhoto(raw,index=0){
 const url=photoUrl(raw);if(!url)throw Error('確認済み商品写真を選んでください。');
 // Browser-direct, no proxy, cookies, credentials, or redirect to unknown hosts.
 const res=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)});
 if(!res.ok||Number(res.headers.get('Content-Length'))>6000000)throw Error('写真を取得できません。元ページで確認してください。');
 const blob=await res.blob(),ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[blob.type];
 if(!ext||!blob.size||blob.size>6000000)throw Error('写真形式・サイズを確認してください。');
 return new File([blob],'dot-product-'+(index+1)+'.'+ext,{type:blob.type});
}
// Individual Dot draft storage is kept apart from existing editors and posting history.
const dotDraftKey=id=>'sphDotProductDraft:'+id;
function readDraft(id){try{return JSON.parse(localStorage.getItem(dotDraftKey(id))||'null');}catch{return null;}}
function saveDraft(id,value){localStorage.setItem(dotDraftKey(id),JSON.stringify(value));}
function affiliate(raw,kind){try{const u=new URL(raw),h=u.hostname;if(u.protocol!=='https:'||u.username||u.password||u.port||/[\s<>]/.test(raw))return '';if(kind==='amazon'&&(['amzn.to','amzn.asia','a.co','link.amazon'].includes(h)||['amazon.co.jp','www.amazon.co.jp'].includes(h)&&u.searchParams.get('tag')&&(/\/(?:dp|gp\/product|gp\/aw\/d)\/[a-z0-9]{10}(?:\/|$)/i.test(u.pathname)||/^\/(?:s|gp\/search)\/?$/.test(u.pathname))))return raw;if(kind==='rakuten'&&['a.r10.to','hb.afl.rakuten.co.jp'].includes(h))return raw;}catch{}return '';}
function threadVariant(r,getLinks){
 const lp=getLinks().map(x=>({...x,url:affiliate(x.url,x.kind)})).filter(x=>x.url),name=title(r,80);
 return {body:[name+' 🎀',r.saleState==='preorder'?'一般予約の掲載情報を見つけました。':'販売ページの掲載情報を見つけました。','気になる方は掲載元の最新情報をチェック。'].join('\n'),reply:lp.length?['🛍️ 購入先を確認',...lp.map(x=>(x.kind==='amazon'?'Amazon：':'楽天：')+x.url),'#pr'].join('\n'):['掲載元の最新情報はこちら',safe(r.saleEvidenceUrl)].join('\n')};
}
function mountThreads(host,r,getLinks){
 host.querySelector('.dot-threads-draft')?.remove();
 const section=element('section','dot-threads-draft lovely-post-draft'),h=element('h4','','Threads文案（編集可）');section.append(h);
 const guide=element('p','backup-note','確認できた掲載情報からの簡易案です。紹介リンクは入力済みの自分のリンクだけを返信に反映します。');section.append(guide);
 let prev;try{prev=JSON.parse(localStorage.getItem('sphDotThreads:'+r.id)||'null');}catch{}
 const v=prev||threadVariant(r,getLinks),fields={};
 function save(){try{localStorage.setItem('sphDotThreads:'+r.id,JSON.stringify({body:fields.body.value,reply:fields.reply.value}));}catch{}}
 ['body','reply'].forEach(k=>{
  const label=element('label','',k==='body'?'親投稿（リンクなし）':'返信用リンク'),field=element('textarea');field.rows=3;field.setAttribute('aria-label',k==='body'?'Threads親投稿':'Threads返信');field.value=String(v[k]||'');fields[k]=field;label.append(field);section.append(label);
  field.addEventListener('input',save);
  const copy=btn(k==='body'?'Threads本文をコピー':'Threads返信をコピー',async()=>{try{await navigator.clipboard.writeText(field.value);copy.textContent='コピー済み';}catch{field.focus();field.select();}});section.append(copy);
 });
 section.append(btn('紹介リンク・文案を作り直す',()=>{if(!confirm('Threadsの編集済み本文・返信を作り直しますか？'))return;const next=threadVariant(r,getLinks);fields.body.value=next.body;fields.reply.value=next.reply;save();}));
 host.append(section);return section;
}
function link(label,raw){const u=safe(raw);if(!u)return null;const a=element('a','small-btn dot-research-link',label);a.href=u;a.target='_blank';a.rel='noopener noreferrer';return a;}
function btn(label,fn){const b=element('button','small-btn',label);b.type='button';b.addEventListener('click',fn);return b;}
function fmt(stamp){return Number.isFinite(Number(stamp))&&stamp>0?new Date(stamp*1000).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):'未確認';}
function line(host,label,text){if(!text)return;const p=element('p','dot-research-fact');p.append(element('strong','',label+'：'),document.createTextNode(text));host.append(p);}
const cache={sanrio:{rows:[],at:0,loaded:false,more:false,filtered:false},chiikawa:{rows:[],at:0,loaded:false,more:false,filtered:false}};
async function request(action,method='GET',payload=null,ip=''){
 const token=key();if(!token)throw Error('アプリの同期キーが未設定です');
 const u=endpoint+'?action='+action+(ip?'&ip='+encodeURIComponent(ip):'');
 const opt={method,cache:'no-store',headers:{Authorization:'Bearer '+token}};
 if(payload){opt.headers['Content-Type']='application/json';opt.body=JSON.stringify(payload);}
 const r=await fetch(u,opt);if(!r.ok)throw Error(r.status===401?'同期キーを確認してください。':'取得失敗（HTTP '+r.status+'）');
 const d=await r.json();if(!d.ok)throw Error('候補を確認できませんでした');return d;
}
function create(ip,anchor){
 const wrap=element('section','dot-research-inbox');wrap.id='dotResearch-'+ip;wrap.dataset.ip=ip;
 const head=element('div','today-group-head');head.append(element('h3','today-group-title','💎 Dot発掘'));
 const refresh=btn('更新',()=>load(ip,true));head.append(refresh);wrap.append(head);
 const status=element('p','backup-note','同期確認中…');status.setAttribute('role','status');status.dataset.dotStatus='';wrap.append(status);
 const guide=element('p','backup-note','Dotが見つけた独自情報。未確認商品・写真待ちは投稿候補と分けています。');wrap.append(guide);
 const inbox=element('div','dot-research-list');inbox.dataset.dotRows='';wrap.append(inbox);
 const bottom=element('div','dot-research-actions');
 const more=btn('もっと見る',()=>{cache[ip].more=!cache[ip].more;render(ip);});more.dataset.dotMore='';bottom.append(more);
 const reviewed=btn('確認済み・見送りも表示',()=>{cache[ip].filtered=!cache[ip].filtered;render(ip);});reviewed.dataset.dotReviewed='';bottom.append(reviewed);
 wrap.append(bottom);anchor.parentNode.insertBefore(wrap,anchor);
 if(ip==='sanrio'){const editor=element('div','dot-research-editor');editor.id='dotSanrioEditorHost';editor.hidden=true;wrap.after(editor);}
 return wrap;
}
async function reviewCandidate(id,state,ip){
 await request('review','POST',{id,reviewState:state});
 const r=cache[ip]?.rows.find(x=>x.id===id);if(r)r.reviewState=state;render(ip);
}
function openSanrio(r){
 const host=$('dotSanrioEditorHost'),section=$('dotResearch-sanrio');
 if(!host||!section||!section.getClientRects().length||typeof lovelyWatch?.openProduct!=='function')throw Error('投稿編集画面を開けません。');
 const y=window.scrollY,images=photos(r),source=safe(r.saleEvidenceUrl);
 const rakuten=retailUrl(r.rakutenUrl,'rakuten')||retailUrl(source,'rakuten'),amazon=retailUrl(r.amazonUrl,'amazon')||retailUrl(source,'amazon');
 const item={url:draftKey(r),dotResearch:r,source:'Dot確認情報',title:r.title,origin:'product-search',products:[rakuten?{store:'楽天',url:rakuten}:null,amazon?{store:'Amazon',url:amazon}:null].filter(Boolean),selectedPhotos:images.map((_,i)=>i),productInfo:{url:rakuten||source,title:r.title,jan:(r.jans||[]).length===1?r.jans[0]:'',images,contents:[],specs:Object.fromEntries(evidence(r).map((v,i)=>['確認 '+(i+1),v])),snsFacts:evidence(r),checkedAt:new Date(r.saleCheckedAt*1000).toISOString()}};
 host.hidden=false;
 lovelyWatch.openProduct(item,{host,dotDraft:readDraft(r.id),fetchImage:i=>fetchPhoto(images[i],i),onDraft:async draft=>saveDraft(r.id,draft),onBack:async draft=>{if(draft)saveDraft(r.id,draft);},onMark:async(reason,draft)=>{if(draft)saveDraft(r.id,draft);await reviewCandidate(r.id,reason==='used'?'reviewed':'dismissed','sanrio');},onClose:()=>{host.hidden=true;section.hidden=false;window.scrollTo({top:y,behavior:'instant'});}});
 host.hidden=false;section.hidden=true;
 mountThreads($('lovelyEditor'),r,()=>['amazon','rakuten'].map(k=>({kind:k,url:$(k==='amazon'?'lovelyAmazon':'lovelyRakuten').value.trim()})));
 const threads=$('lovelyEditor').querySelector('.dot-threads-draft');$('lovelyQuickShareBlock').before(threads);
 $('lovelyEditor').scrollIntoView({block:'start'});
}
async function openReady(ip,r){
 // Check the latest server candidate before opening, rather than using a stale card.
 const data=await request('list','GET',null,ip),fresh=data.items?.find(x=>x.id===r.id&&x.ip===ip);
 if(!fresh||!ready(fresh))throw Error('最新情報で投稿準備条件を確認できません。更新してください。');
 if(ip==='sanrio')openSanrio(fresh);else if(!await window.sphChiikawaOpenDot?.(fresh))throw Error('ちいかわの投稿編集画面を開けません。');
}
window.sphDotResearch={ready,photos,photoUrl,fetchPhoto,saleLabel,evidence,title,draftKey,retailUrl,buildDraft,readDraft,saveDraft,mountThreads,reviewCandidate,openReady};
function buildCard(ip,r){
 const card=element('article','dot-research-card');card.dataset.dotId=r.id;
 const flex=element('div','dot-research-badges'),canPrepare=ready(r);
 flex.append(element('span','dot-research-state '+(canPrepare?'dot-ready':''),stateLabels[canPrepare?'ready':r.state==='ready'?'watch':r.state]||'要確認'),element('span','dot-research-priority',r.priority==='A'?'優先A':r.priority==='B'?'優先B':'参考'));
 if(r.reviewState&&r.reviewState!=='new')flex.append(element('span','dot-research-review',reviewLabels[r.reviewState]||'確認済み'));
 card.append(flex,element('h4','dot-research-title',r.title));
 line(card,'メーカー',r.maker);line(card,'掲載価格',r.price||'未確認');
 line(card,'発売・出荷',r.release||'未確認');line(card,'予約・販売',r.reservation||'未確認');line(card,'販売確認',saleLabel(r));
 line(card,'写真',imageLabels[r.imageState]||'未確認');line(card,'初回発見',r.foundAt||fmt(r.firstAt));
 line(card,'理由',r.reason);
 const links=element('div','dot-research-actions');
 const sale=link('確認した販売ページ',r.saleEvidenceUrl);if(sale)links.append(sale);
 (r.sourceUrls||[]).slice(0,3).forEach((u,i)=>{const a=link(i===0?'情報元を確認':'別情報元 '+(i+1),u);if(a)links.append(a);});
 if(r.imageState==='verified')(r.imageUrls||[]).slice(0,2).forEach((u,i)=>{const a=link('写真を確認 '+(i+1),u);if(a)links.append(a);});
 for(const [name,url,host] of [['Amazon掲載',r.amazonUrl,'amazon.co.jp'],['楽天掲載',r.rakutenUrl,'rakuten.co.jp']]){
  const u=safe(url);if(u){const h=new URL(u).hostname;if(h===host||h.endsWith('.'+host)){const a=link(name+'（販売状況要確認）',u);if(a)links.append(a);}}
 }card.append(links);
 const acts=element('div','dot-research-actions');
 if(canPrepare){
  const img=element('img','dot-research-thumb');img.src=photos(r)[0];img.alt='確認済み商品写真';img.loading='lazy';img.referrerPolicy='no-referrer';img.onerror=()=>{img.hidden=true;};card.insertBefore(img,links);if(ip==='sanrio'&&r.reviewState==='new')card.dataset.postingReady='Dot確認済み';
  const prepare=btn('投稿準備',async()=>{prepare.disabled=true;try{await openReady(ip,r);}catch(e){const live=$('dotResearch-'+ip)?.querySelector('[data-dot-status]');if(live)live.textContent=e.message;else status.textContent=e.message;}finally{prepare.disabled=false;}});
  prepare.classList.add('dot-prepare');acts.append(prepare);const status=element('p','backup-note','');status.setAttribute('role','status');card.append(status);
 }
 const q=encodeURIComponent((r.jans||[]).length===1?r.jans[0]:r.title);
 const amazon=link('Amazonで探す','https://www.amazon.co.jp/s?k='+q),rakuten=link('楽天で探す','https://search.rakuten.co.jp/search/mall/'+q+'/');
 if(amazon)acts.append(amazon);if(rakuten)acts.append(rakuten);
 const note=btn(canPrepare?'投稿準備メモをコピー':'調査メモをコピー',async()=>{
  const t=[r.title,r.release?'掲載元の予定：'+r.release:'',r.price?'掲載元の価格：'+r.price:'',r.reservation?'販売情報：'+r.reservation:'',...(r.sourceUrls||[]).slice(0,2),'※未確認の発売日・在庫・画像は要確認。'].filter(Boolean).join('\n');
  try{await navigator.clipboard.writeText(t);note.textContent='コピー済み';}catch{note.textContent='コピーできませんでした';}
 });acts.append(note);card.append(acts);
 const detail=element('details','dot-research-details');detail.append(element('summary','','詳しい根拠・JAN・収益候補'));
 line(detail,'キャラクター',r.characters);line(detail,'JAN',(r.jans||[]).join('・'));line(detail,'競合確認',r.competitor);line(detail,'収益化',r.monetization);line(detail,'希少性・注意',r.rarity);line(detail,'根拠',r.evidence);line(detail,'最終確認',fmt(r.lastAt));
 card.append(detail);
 const review=element('div','dot-research-actions dot-review-row');
 for(const [label,v] of r.reviewState==='new'?[['確認済み','reviewed'],['見送る','dismissed']]:[['未確認に戻す','new']]){
  let b=btn(label,async()=>{b.disabled=true;try{await request('review','POST',{id:r.id,reviewState:v});r.reviewState=v;render(ip);}catch{b.textContent='保存失敗・再試行';b.disabled=false;}});review.append(b);
 }card.append(review);return card;
}
function render(ip){
 const wrap=$('dotResearch-'+ip);if(!wrap)return;const c=cache[ip],rows=c.rows.filter(r=>c.filtered||r.reviewState==='new');
 rows.sort((a,b)=>Number(ready(b))-Number(ready(a))||String(a.priority).localeCompare(String(b.priority))||Number(b.lastAt)-Number(a.lastAt));
 const host=wrap.querySelector('[data-dot-rows]');host.replaceChildren(...rows.slice(0,c.more?50:3).map(r=>buildCard(ip,r)));
 const status=wrap.querySelector('[data-dot-status]');status.textContent=(c.loaded?'未確認 '+c.rows.filter(r=>r.reviewState==='new').length+'件・投稿準備 '+c.rows.filter(r=>r.reviewState==='new'&&ready(r)).length+'件・全'+c.rows.length+'件 ｜ '+fmt(c.at)+'確認':'未取得')+(c.error?' ｜ '+c.error:'');
 if(c.loaded&&!rows.length)host.append(element('p','backup-note','該当する候補はありません。'));
 const more=wrap.querySelector('[data-dot-more]');more.hidden=rows.length<=3;more.textContent=c.more?'少なく表示':'もっと見る（'+Math.max(0,rows.length-3)+'件）';
 wrap.querySelector('[data-dot-reviewed]').textContent=c.filtered?'未確認だけ表示':'確認済み・見送りも表示';
}
async function load(ip,force=false){
 const c=cache[ip];if(c.loading||(!force&&Date.now()/1000-c.at<300))return;c.loading=true;
 const panel=$('dotResearch-'+ip);if(!panel){c.loading=false;return;}
 try{const d=await request('list','GET',null,ip);if(!Array.isArray(d.items))throw Error('形式が不正です');c.rows=d.items.filter(r=>r.ip===ip&&typeof r.title==='string'&&/^[a-f0-9]{64}$/.test(r.id));c.at=Number(d.checkedAt)||Math.floor(Date.now()/1000);c.loaded=true;c.error='';}
 catch(e){c.error=e.message;c.at=Math.floor(Date.now()/1000);}finally{c.loading=false;render(ip);}
}
function init(){
 const s=$('todayDotAnchor')||$('todayNow'),c=$('otaTodayList');if(s)create('sanrio',s);if(c)create('chiikawa',c);
 function visible(ip){const e=$('dotResearch-'+ip);return e&&(ip==='sanrio'?!$('todayHomePanel').hidden&&$('accountSanrio').getAttribute('aria-pressed')==='true':e.getClientRects().length>0);}
 function active(){for(const ip of ['sanrio','chiikawa'])if(visible(ip))load(ip);}
 // Visibility only, no background refresh while an account/tab is hidden.
 document.addEventListener('click',()=>setTimeout(active,50),{passive:true});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)active();});
 window.addEventListener('focus',active);setInterval(()=>{if(!document.hidden)active();},300000);active();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
