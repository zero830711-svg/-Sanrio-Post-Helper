self.addEventListener('push',event=>{
 event.waitUntil(self.registration.showNotification('Sanrio fan info 速報',{body:event.data?.text()||'新しい速報があります'}));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 const url=new URL('./?flash=1',self.registration.scope);
 event.waitUntil((async()=>{
  for(const c of await clients.matchAll({type:'window',includeUncontrolled:true})){
   const u=new URL(c.url);
   if([url.pathname,url.pathname+'index.html'].includes(u.pathname)){
    await c.focus();c.postMessage('show-flash');return;
   }
  }
  await clients.openWindow(url.href);
 })());
});
