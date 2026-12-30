/* Private daily blog aggregate panel. These are first-party interaction signals,
   not GA4 pageviews, unique visitors, orders, or affiliate earnings. */
(function(root){
'use strict';
const SOURCE='first_party_interaction_v1',SITE='https://sanrio-fan.site/';
const $=id=>document.getElementById(id);
let section,body,showCount=10,latest=null,lastStamp='';
function n(tag,text,cls){const el=document.createElement(tag);if(text!=null)el.textContent=text;if(cls)el.className=cls;return el;}
function validURL(v){return typeof v==='string'&&/^https:\/\/sanrio-fan\.site\/sf-daily-product-[a-f0-9]{20}\/$/.test(v);}
function counts(row){return row&&validURL(row.url)&&typeof row.title==='string'&&['views','amazon','rakuten','days'].every(k=>Number.isInteger(row[k])&&row[k]>=0)&&typeof row.partial==='boolean'&&typeof row.saturated==='boolean';}
function mount(){
 if(section||!$('todayDailyPipeline'))return;
 section=n('details',null,'today-selection-help');section.id='sanrioBlogMetrics';
 section.append(n('summary','ブログ誘導の実績（操作あり閲覧・購入先クリック）'));
 body=n('div');body.id='sanrioBlogMetricsBody';body.style.cssText='overflow-wrap:anywhere;min-width:0;margin-top:8px';section.append(body);
 $('todayDailyPipeline').after(section);
 document.head.append(n('style','#todayHomePanel[data-feed]:not([data-feed="focus"]) #sanrioBlogMetrics{display:none} #sanrioBlogMetrics article{padding:8px 0;border-bottom:1px solid #eadfe6} #sanrioBlogMetrics article>a{font-size:14px;overflow-wrap:anywhere} #sanrioBlogMetrics article>p{margin:4px 0}'));
}
const format=v=>Number(v).toLocaleString('ja-JP');
function render(feed){
 root.sphClickRows?.([], "");latest=feed||null;mount();if(!body)return;
 const m=feed?.articleMetrics,stamp=m?.checkedAt||'';if(stamp!==lastStamp){showCount=10;lastStamp=stamp;}
 body.replaceChildren();
 const explanation='日次自動記事のみ。操作した表示中のページを1回、Amazon・楽天への購入リンククリックを各店につきそのページ内で1回数えます。GA4のPV・購入件数・売上ではありません。計測できない閲覧や通信失敗は含まれず、ボットを完全には除外できません。今日分は集計に入りません。';
 body.append(n('p',explanation,'backup-note'));
 if(m?.source!==SOURCE||m?.site!==SITE||m?.state==='unavailable'){
  body.append(n('p','集計を取得できていません。未取得は0件とは異なります。','backup-note'));return;
 }
 const period=(typeof m.fromDate==='string'&&typeof m.toDate==='string')?m.fromDate+' ～ '+m.toDate+'（完了日）':'対象期間未確認';
 body.append(n('p',period+(m.checkedAt?' ／ 確認 '+new Date(m.checkedAt).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'}):''),'backup-note'));
 if(m.state==='not_yet_measured'||m.state==='no_completed_signals'){
  body.append(n('p',m.state==='not_yet_measured'?'計測の開始を待っています。まだ実測値がないため、0件とは断定しません。':'完了日の操作あり閲覧・クリックの記録はまだありません。記事単位の0件は未確定です。','backup-note'));return;
 }
 if(!['available','incomplete'].includes(m.state)){body.append(n('p','集計状態を確認できません。','backup-note'));return;}
 if(!Array.isArray(m.rows)||m.rows.some(r=>!counts(r))){body.append(n('p','集計内容を確認できません。','backup-note'));return;}
 const rows=m.rows.slice().sort((a,b)=>b.views-a.views||a.url.localeCompare(b.url));
 root.sphClickRows?.(rows,period);
 if(!rows.length){body.append(n('p','記事単位の計測記録はありません。','backup-note'));return;}
 if(m.state==='incomplete')body.append(n('p','取得範囲が不完全のため、合計・選定順位の評価には使用しません。','backup-note'));
 const total={views:0,amazon:0,rakuten:0};for(const r of rows)for(const k of Object.keys(total))total[k]+=r[k];
 if(m.state==='available')body.append(n('p','記録 '+rows.length+'記事 ／ 操作あり閲覧 '+format(total.views)+' ／ Amazon '+format(total.amazon)+'クリック ／ 楽天 '+format(total.rakuten)+'クリック'));
 const selected=(Array.isArray(feed?.items)?feed.items:[]).filter(x=>x?.blogEvidence&&Number.isFinite(x.blogEvidence.bonus)&&Number.isInteger(x.blogEvidence.articles)&&Number.isInteger(x.blogEvidence.views));
 for(const x of selected)body.append(n('p','選定反映：'+(x.displayTitle||x.title)+' ／ 同ジャンル '+x.blogEvidence.articles+'記事・操作あり閲覧 '+format(x.blogEvidence.views)+'（順位補正 '+(x.blogEvidence.bonus>0?'+':'')+x.blogEvidence.bonus+'点）','backup-note'));
 if(!selected.length)body.append(n('p','十分な同ジャンル実績が集まった場合のみ、次の日の既存の実績枠で参考にします。記事は最大3件のままです。','backup-note'));
 for(const r of rows.slice(0,showCount)){
  const el=n('article'),link=n('a',r.title);link.href=r.url;link.target='_blank';link.rel='noopener noreferrer';
  el.append(link,n('p','操作あり閲覧 '+format(r.views)+' ／ Amazon '+format(r.amazon)+' ／ 楽天 '+format(r.rakuten),'backup-note'));
  if(r.partial||r.saturated)el.append(n('p','一部計測／上限：順位評価の対象外','backup-note'));
  body.append(el);
 }
 if(rows.length>showCount){const more=n('button','さらに'+Math.min(10,rows.length-showCount)+'記事を見る','small-btn');more.type='button';more.onclick=()=>{showCount+=10;render(latest)};body.append(more);}
}
root.sphDailyMetricsRender=render;
document.addEventListener('DOMContentLoaded',()=>{if(!section)render(latest);});
})(globalThis);
