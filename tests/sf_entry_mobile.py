"""Mobile smoke tests of the published, signed-out HTML. No analytics or store visits."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from sf_entry_pages import public, MARK, CTA, URLS, SITE
from playwright.sync_api import sync_playwright

def serve(route,body):
    req=route.request
    if req.resource_type=='document':
        return route.fulfill(body=body, content_type='text/html;charset=utf-8')
    if req.resource_type=='stylesheet' and req.url.startswith(SITE):
        return route.continue_()
    return route.abort()

with sync_playwright() as p:
    browser=p.chromium.launch(channel='chrome',args=['--no-sandbox'])
    for pid in URLS:
        suffix='?utm_source=x&utm_medium=social&utm_campaign='+('profile' if pid==805 else 'goods')
        body,_=public(pid,suffix)
        t=browser.new_page(is_mobile=True,has_touch=True,viewport={'width':390,'height':844})
        t.set_default_timeout(10000)
        t.route('**/*',lambda route:serve(route,body))
        fragment = '#sf-x-entry' if pid in CTA else ('' if pid==805 else '#sf-gift-examples')
        t.goto(URLS[pid]+suffix+fragment,wait_until='load')
        root=t.locator('#'+MARK[pid])
        assert root.count()==1 and root.is_visible(),pid
        for width in [320,390,430]:
            t.set_viewport_size({'width':width,'height':844})
            assert root.evaluate('e => e.scrollWidth<=e.clientWidth+2'), (pid,width)
            items=root.locator('a')
            assert items.evaluate_all('(els) => els.every(e => e.getBoundingClientRect().left>=-1 && e.getBoundingClientRect().right<=innerWidth+1)'),pid
            if pid in CTA:
                buttons=root.locator('.sf-marketplace-button')
                assert buttons.count()==len(CTA[pid])
                assert buttons.evaluate_all('(els)=>els.every(e=>e.getBoundingClientRect().height>=44 && e.relList.contains("sponsored"))')
                assert buttons.first.bounding_box()['y'] < t.locator('#toc').first.bounding_box()['y']
                assert t.locator('#sf-compare').count()==1
                notice=t.locator('#sf-x-entry')
                assert 'アフィリエイト広告' in notice.inner_text()
                # Simulate the native fragment position after the viewport resize.
                notice.evaluate('e=>e.scrollIntoView({behavior:"instant",block:"start"})')
                end=buttons.last.evaluate('e=>e.getBoundingClientRect().bottom')
                start=notice.bounding_box()['y']
                print('LANDING',pid,width,'ad',round(start),'last button',round(end))
                assert 0 <= start < 200 and end < 780
            if pid==805:
                cards=t.locator('#sf-home-recent .wp-block-latest-posts__list > li')
                print('LATEST',cards.count(),'TOC',t.locator('#sf-home-recent #toc li').count())
                assert cards.count()==3 and all(card.is_visible() for card in cards.all())
                assert t.locator('#sf-release').count()==1
                assert items.count()==3 and items.evaluate_all('(els)=>els.every(e=>e.getBoundingClientRect().height>=44)')
            if pid==374:
                assert all(root.locator('a[href="'+URLS[i]+'"]').count()==1 for i in CTA)
            print('MOBILE',pid,width,'links',items.count(),'start',round(root.bounding_box()['y']))
        if pid in CTA:
            events=root.evaluate("""el=>{
                const clicks=[];
                window.gtag=(...args)=>clicks.push(args);
                el.addEventListener('click',e=>e.preventDefault(),true);
                el.querySelectorAll('.sf-marketplace-button').forEach(e=>e.click());
                return clicks.filter(row=>row[1].endsWith('_affiliate_click')).map(row=>[row[1],row[2].placement]);
            }""")
            print('CLICK TEST',pid,events)
            assert events==[['amazon_affiliate_click','intro'],['rakuten_affiliate_click','intro']][:len(CTA[pid])]
        t.close()
    browser.close()
