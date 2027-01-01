/* Private, read-only by default, dedicated discovery inbox. No SNS auto posting. */
(function(){
'use strict';
const endpoint='https://fan-info.zombie.jp/sanrio-fan/sanrio-sync/dot-research.php';
const $=id=>document.getElementById(id);
const key=()=>{try{return localStorage.getItem('sanrioCloudSyncKey')||'';}catch{return '';}};
const stateLabels={ready:'投稿準備候補',watch:'先行監視・一般予約等待ち',restock:'再入荷待ち',reference:'参考・既報'};
const imageLabels={verified:'商品写真確認済み',unverified:'写真未確認',placeholder:'商品写真未公開',restricted:'転載制限あり'};
const reviewLabels={new:'未確認',reviewed:'確認済み',dismissed:'見送り'};
function element(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
function safe(raw){try{const u=new URL(raw);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port?u.href:'';}catch{return '';}}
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
 wrap.append(bottom);anchor.parentNode.insertBefore(wrap,anchor);return wrap;
}
function buildCard(ip,r){
 const card=element('article','dot-research-card');card.dataset.dotId=r.id;
 const flex=element('div','dot-research-badges');
 flex.append(element('span','dot-research-state '+(r.state==='ready'?'dot-ready':''),stateLabels[r.state]||'要確認'),element('span','dot-research-priority',r.priority==='A'?'優先A':r.priority==='B'?'優先B':'参考'));
 if(r.reviewState&&r.reviewState!=='new')flex.append(element('span','dot-research-review',reviewLabels[r.reviewState]||'確認済み'));
 card.append(flex,element('h4','dot-research-title',r.title));
 line(card,'メーカー',r.maker);line(card,'掲載価格',r.price||'未確認');
 line(card,'発売・出荷',r.release||'未確認');line(card,'予約・販売',r.reservation||'未確認');
 line(card,'写真',imageLabels[r.imageState]||'未確認');line(card,'初回発見',r.foundAt||fmt(r.firstAt));
 line(card,'理由',r.reason);
 const links=element('div','dot-research-actions');
 (r.sourceUrls||[]).slice(0,3).forEach((u,i)=>{const a=link(i===0?'情報元を確認':'別情報元 '+(i+1),u);if(a)links.append(a);});
 if(r.imageState==='verified')(r.imageUrls||[]).slice(0,2).forEach((u,i)=>{const a=link('写真を確認 '+(i+1),u);if(a)links.append(a);});
 for(const [name,url,host] of [['Amazon掲載',r.amazonUrl,'amazon.co.jp'],['楽天掲載',r.rakutenUrl,'rakuten.co.jp']]){
  const u=safe(url);if(u){const h=new URL(u).hostname;if(h===host||h.endsWith('.'+host)){const a=link(name+'（販売状況要確認）',u);if(a)links.append(a);}}
 }card.append(links);
 const acts=element('div','dot-research-actions');
 const q=encodeURIComponent((r.jans||[]).length===1?r.jans[0]:r.title);
 const amazon=link('Amazonで探す','https://www.amazon.co.jp/s?k='+q),rakuten=link('楽天で探す','https://search.rakuten.co.jp/search/mall/'+q+'/');
 if(amazon)acts.append(amazon);if(rakuten)acts.append(rakuten);
 const note=btn(r.state==='ready'?'投稿準備メモをコピー':'調査メモをコピー',async()=>{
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
 rows.sort((a,b)=>(b.state==='ready')-(a.state==='ready')||String(a.priority).localeCompare(String(b.priority))||Number(b.lastAt)-Number(a.lastAt));
 const host=wrap.querySelector('[data-dot-rows]');host.replaceChildren(...rows.slice(0,c.more?50:3).map(r=>buildCard(ip,r)));
 const status=wrap.querySelector('[data-dot-status]');status.textContent=(c.loaded?'未確認 '+c.rows.filter(r=>r.reviewState==='new').length+'件・全'+c.rows.length+'件 ｜ '+fmt(c.at)+'確認':'未取得')+(c.error?' ｜ '+c.error:'');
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
 const s=$('todayNow'),c=$('otaTodayList');if(s)create('sanrio',s);if(c)create('chiikawa',c);
 function visible(ip){const e=$('dotResearch-'+ip);return e&&e.getClientRects().length>0;}
 function active(){for(const ip of ['sanrio','chiikawa'])if(visible(ip))load(ip);}
 // Visibility only, no background refresh while an account/tab is hidden.
 document.addEventListener('click',()=>setTimeout(active,50),{passive:true});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)active();});
 window.addEventListener('focus',active);setInterval(()=>{if(!document.hidden)active();},300000);active();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
