const {test,expect}=require('@playwright/test');
test('同じ価格帯・直近・前年同月と展開可能なURLだけを集計',()=>{
 const api=require('../archive-score.js');
 const posts=Array.from({length:15},(_,i)=>({id:String(i),postedAt:i<4?'2026-12-10':i<7?'2025-12-02':'2025-11-01',text:'クロミ ポーチ '+(i<12?'1,500':'500')+'円 https://t.co/a',archiveTargets:i<8?{'https://t.co/a':'https://a.r10.to/shop'}:{},impressions:2000,urlClicks:40,bookmarks:i<4?40:5,reposts:10}));
 const r=api.build(posts,Date.parse('2026-12-27'))({title:'クロミ ポーチ',price:1500});
 expect([r.n,r.recent,r.seasonal,r.metrics.shop.count,r.metrics.ctr.count,r.confidence]).toEqual([12,4,3,8,8,'中']);
 expect(r.label).toContain('千〜3千円未満');
});
test('失敗した情報元のみ自動再試行し取得状況を表示',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('sanrioCloudSyncKey','fixture'));
 let count=0,ok=0;
 await page.route('**/lovely-watch.php?**',r=>{
  const p=new URL(r.request().url()).searchParams;
  if(p.get('action')==='list'){
   if(!p.get('source')&&++count===1)return r.fulfill({status:503,json:{ok:false}});
   if(p.get('source')==='sanrio')ok++;
  }
  return r.fulfill({json:{ok:true,items:[],configured:true}});
 });
 await page.goto('/');await page.locator('#homeNewTab').click();
 await expect(page.locator('#sourceHealth')).toContainText('再試行済み',{timeout:25000});
 expect(count).toBe(2);expect(ok).toBe(1);
 await expect(page.locator('#sourceHealthSummary')).toContainText('失敗 0件');
});
