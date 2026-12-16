(()=>{
 const names={6:'The Discretionary',43:'Hello Tea',103:'Bamboo Grove',25:'Hoji Negroni',61:'Oolonging for You',42:'Gochujang Paloma',77:'Taisho Era',242:'Cigarettes After Sex',long0:'Toki Highball',long1:'Yuzu Highball',long2:'Cherry Highball'};
 const $=id=>document.getElementById(id);
 let invitation=new URLSearchParams(location.hash.slice(1)).get('pair');
 if(location.hash)history.replaceState(null,'',location.pathname);
 const {url,key}=window.eventConfig;
 const prompt='Scan your private bartender QR code with this device to open the queue.';
 if(!url||!key){
  $('error').textContent='Connect your Supabase project in config.js first.';
  $('instructions').textContent='';
  return
 }
 const db=supabase.createClient(url,key,{auth:{storageKey:'mattmade-staff-'+url,detectSessionInUrl:false}});
 let orders=[],completed=false,loaded=false,live=false,reading=false,again=false,timer,lastRead;
 const sending=new Set();
 function render(){
  const open=orders.filter(o=>o.status!=='Served'),served=orders.filter(o=>o.status==='Served').reverse();
  $('queue').textContent='Queue · '+open.length;
  $('done').textContent='Completed · '+served.length;
  $('queue').setAttribute('aria-pressed',!completed);
  $('done').setAttribute('aria-pressed',completed);
  const list=completed?served:open;
  const rows=$('rows');
  rows.replaceChildren();
  if(!list.length)rows.textContent=completed?'No completed orders yet.':'No open tickets.';
  for(const o of list){
   const a=document.createElement('article');
   a.dataset.status=o.status;
   a.dataset.ticket=o.number;
   a.innerHTML='<strong></strong><div><b></b><time></time></div><section></section><span></span>';
   a.querySelector('strong').textContent='#'+o.number;
   a.querySelector('b').textContent=o.guest;
   a.querySelector('time').textContent=new Date(o.submitted).toLocaleTimeString([],{hour:'numeric',minute:'2-digit',second:'2-digit'});
   a.querySelector('section').textContent=Object.entries(o.items).map(([id,count])=>count+' × '+names[id]).join('\n');
   a.querySelector('span').textContent=o.status;
   if(!completed){
    const button=document.createElement('button');
    button.textContent=o.status==='Pending'?'Start preparing':'Mark served';
    button.disabled=sending.has(o.number);
    button.onclick=()=>advance(o,button);
    a.append(button)
   }
   rows.append(a)
  }
 }
 async function advance(o,button){
  if(sending.has(o.number))return;
  button.disabled=true;
  sending.add(o.number);
  $('problem').textContent='';
  try{
   const {error}=await db.rpc('advance_event_order',{ticket:o.number,expected:o.status}).abortSignal(AbortSignal.timeout(10000));
   if(error)throw error
  }catch{$('problem').textContent='Change unconfirmed. Check the latest status before retrying.'}
  finally{sending.delete(o.number);button.disabled=false;reload()}
 }
 function indicator(){
  $('connection').textContent=(live?'Live':'Auto refresh')+(lastRead?' · '+lastRead:'')
 }
 async function reload(){
  if(!loaded)return;
  if(reading){again=true;return}
  reading=true;
  try{
   const {data,error,status}=await db.from('event_orders').select('number,guest,items,submitted,status').order('number').abortSignal(AbortSignal.timeout(10000));
   if(status===401||status===403)return logout();
   if(error)throw error;
   if(!loaded)return;
   if(JSON.stringify(data)!==JSON.stringify(orders)||!lastRead){orders=data;render()}
   lastRead=new Date().toLocaleTimeString();
   indicator()
  }catch{$('connection').textContent='Offline · retrying'+(lastRead?' · last update '+lastRead:'')}
  finally{reading=false;if(again){again=false;reload()}}
 }
 function clear(){
  loaded=false;clearInterval(timer);db.removeAllChannels();
  orders=[];lastRead=null;live=false;$('rows').replaceChildren();
  $('instructions').textContent=prompt;
  $('problem').textContent='';
  $('connection').textContent='Connecting…';
  $('queue').textContent='Queue';
  $('done').textContent='Completed';
  $('login').hidden=false;$('board').hidden=$('logout').hidden=true
 }
 async function logout(){
  invitation=null;
  clear();
  const {error}=await db.auth.signOut({scope:'local'});
  if(error){
   $('error').textContent='Sign out could not finish. Reconnect and try again.';
   $('retry').hidden=false;$('retry').onclick=logout
  }else{
   $('error').textContent='';$('retry').hidden=true
  }
 }
 async function enter(){
  const {data,error}=await db.rpc('is_bartender');
  if(error)throw error;
  if(data!==true){await logout();throw Error('Access denied')}
  loaded=true;
  $('login').hidden=true;$('board').hidden=$('logout').hidden=false;
  reload();
  timer=setInterval(()=>{if(!document.hidden)reload()},8000);
  db.channel('bar-orders').on('postgres_changes',{event:'*',schema:'public',table:'event_orders'},reload)
   .subscribe(state=>{
    live=state==='SUBSCRIBED';
    indicator();
    if(live)reload()
   })
 }
 $('queue').onclick=()=>{completed=false;render();window.scrollTo(0,0)};
 $('done').onclick=()=>{completed=true;render();window.scrollTo(0,0)};
 $('refresh').onclick=()=>{$('problem').textContent='';reload()};
 $('logout').onclick=logout;
 async function connect(){
  $('retry').hidden=true;
  $('error').textContent='';
  $('instructions').textContent='Checking this device…';
  try{
   const {data:{session},error}=await db.auth.getSession();
   if(error)throw error;
   if(!session){
    if(!invitation){$('instructions').textContent=prompt;return}
    const res=await fetch(url+'/functions/v1/bar-access',{
     method:'POST',headers:{apikey:key,'Content-Type':'application/json'},
     body:JSON.stringify({invite:invitation}),signal:AbortSignal.timeout(15000)
    });
    if(res.status===403){
     invitation=null;
     $('instructions').textContent=prompt;
     $('error').textContent='This invitation is invalid.';
     return
    }
    if(!res.ok)throw Error('Could not connect');
    const {token_hash}=await res.json();
    if(!token_hash)throw Error('Missing link');
    const result=await db.auth.verifyOtp({type:'email',token_hash});
    if(result.error||!result.data.session)throw Error('Could not pair')
   }
   invitation=null;
   await enter()
  }catch{
   $('instructions').textContent=prompt;
   $('error').textContent='Could not connect to the bar. Check your connection and try again.';
   $('retry').onclick=connect;
   $('retry').hidden=false
  }
 }
 db.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT')clear()});
 connect();
 addEventListener('online',reload);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)reload()})
})();
