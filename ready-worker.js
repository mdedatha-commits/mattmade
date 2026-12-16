// This worker only handles pickup notifications. The menu always loads from Pages.
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('push',event=>{
 const ticket=event.data?.json()?.ticket;
 if(!Number.isSafeInteger(ticket)||ticket<1)return;
 event.waitUntil((async()=>{
  await self.registration.showNotification('Your drink is ready!',{
   body:'Pick up ticket #'+ticket+' at the bar.',
   tag:'mattmade-'+ticket,icon:'./mattmade-192.png',data:{ticket}
  });
  for(const client of await self.clients.matchAll({type:'window'}))client.postMessage({type:'pickup',ticket})
 })())
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil((async()=>{
  const menu=self.registration.scope;
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  for(const client of windows){
   const url=new URL(client.url);
   if(url.origin+url.pathname===menu||url.origin+url.pathname===menu+'index.html'){
    client.postMessage({type:'pickup',ticket:event.notification.data.ticket});
    return client.focus()
   }
  }
  return self.clients.openWindow(menu)
 })())
});
