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
 // Recipes are read through staff RLS and stay in memory until sign-out.
 const book=$('book'),content=$('bookContent');
 const signatures=['6','43','61','103','42','77','25','242'];
 const highballs=['long0','long1','long2'];
 let cards={},fetching,session=0,view=0;
 function node(tag,text,cls){
  const el=document.createElement(tag);
  if(text!=null)el.textContent=text;
  if(cls)el.className=cls;
  return el
 }
 function resetBook(){
  ++session;++view;cards={};fetching=null;
  if(book.open)book.close();
  content.replaceChildren()
 }
 function loadRecipes(){
  if(fetching)return fetching;
  const start=session;
  fetching=(async()=>{
   try{
    const {data,error}=await db.from('bar_recipes').select('drink_id,card').abortSignal(AbortSignal.timeout(9000));
    if(start===session&&!error&&data)cards=Object.fromEntries(data.map(r=>[r.drink_id,r.card]))
   }catch{
    // The queue remains available during a failed recipe request.
   }finally{if(start===session)fetching=null}
  })();
  return fetching
 }
 function openBook(title,context,back){
  $('allRecipes').hidden=!back;
  $('bookContext').textContent=context;
  const heading=node('h2',title);
  heading.id='bookTitle';
  content.replaceChildren(heading);
  if(!book.open)book.showModal();
  book.scrollTop=0;$('closeBook').focus({preventScroll:true})
 }
 function showContents(){
  if(!loaded)return;
  ++view;
  openBook('Recipes','mattmade',false);
  for(const [title,ids] of [['Cocktails',signatures],['Highballs',highballs]]){
   const group=node('section',null,'shelf'),links=node('div');
   for(const id of ids){
    const link=node('button',names[id]);
    link.onclick=()=>showRecipe(id);
    links.append(link)
   }
   group.append(node('h3',title),links);content.append(group)
  }
 }
 function recipeGrid(part,isPrep=false){
  const grid=node('div',null,'recipeGrid');
  const ingredients=node('section'),method=node('section'),dl=node('dl'),ol=node('ol');
  for(const [measure,label] of part.items){
   const row=node('div');
   row.append(node('dt',label),node('dd',ounces(measure)));dl.append(row)
  }
  for(const step of part.steps)ol.append(node('li',ounces(step)));
  const tag=isPrep?'h4':'h3';
  ingredients.append(node(tag,'Ingredients'),dl);
  method.append(node(tag,isPrep?'Method':'To serve'),ol);
  grid.append(ingredients,method);
  return grid
 }
 async function showRecipe(id,ticket){
  if(!loaded)return;
  const currentView=++view;
  openBook(names[id],ticket?'Ticket #'+ticket:'One drink',true);
  if(!cards[id]){
   const status=node('p','Loading recipe…');
   content.append(status);
   await loadRecipes();
   if(!loaded||!book.open||view!==currentView)return;
   if(!cards[id]){
    status.textContent='Unable to load the recipe. Check your connection.';
    const retry=node('button','Try again');
    retry.onclick=()=>showRecipe(id,ticket);
    content.append(retry);return
   }
   status.remove()
  }
  const card=cards[id];
  content.append(node('p',card.serve,'serve'),recipeGrid(card));
  if(card.alert)content.append(node('p',card.alert,'allergy'));
  if(card.note)content.append(node('p',ounces(card.note),'note'));
  for(const part of card.prep){
   const prep=node('details');
   prep.append(node('summary','Prep · '+part.title),recipeGrid(part,true));
   content.append(prep)
  }
  const story=node('section',null,'story');
  story.append(node('h3','The story'),node('p',card.story));
  content.append(story,node('p',card.credit,'source'))
 }
 $('recipes').onclick=showContents;
 $('allRecipes').onclick=showContents;
 $('closeBook').onclick=()=>book.close();
 book.addEventListener('click',e=>{
  if(e.target!==book)return;
  const box=book.getBoundingClientRect();
  if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)book.close()
 });
 // The catalogue uses a 30 ml bar measure per fluid ounce.
 function ounces(text){
  const fractions=['','¹⁄₁₂','⅙','¼','⅓','⁵⁄₁₂','½','⁷⁄₁₂','⅔','¾','⅚','¹¹⁄₁₂'];
  return text.replace(/(\d+(?:\.\d+)?)\s*ml\b/gi,(_,measure)=>{
   const parts=Math.round(Number(measure)/2.5);
   if(!parts||Math.abs(parts*2.5-Number(measure))>.001)return (Number(measure)/30).toFixed(2)+' oz';
   return (Math.floor(parts/12)||'')+fractions[parts%12]+' oz'
  })
 }
 let summarizing=false;
 function tally(map,name,count){
  map.set(name,(map.get(name)||0)+count)
 }
 function ranking(title,totals){
  const group=node('section',null,'ranking');
  group.append(node('h3',title));
  const entries=[...totals].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
  for(const [label,total] of entries){
   const line=node('div');
   line.style.setProperty('--portion',(100*total/entries[0][1])+'%');
   line.append(node('bdi',label),node('strong',total));
   group.append(line)
  }
  return group
 }
 function renderSummary(rows){
  const states={Pending:0,Preparing:0,Ready:0,Served:0};
  const drinks=new Map(),guests=new Map();
  let pours=0;
  for(const order of orders){
   states[order.status]++;
   for(const [id,count] of Object.entries(order.items)){
    pours+=count;
    tally(drinks,names[id]||'Other',count);
    tally(guests,order.guest,count)
   }
  }
  const dashboard=node('section',null,'summary');
  dashboard.append(node('h2','Event summary'));
  const count=(n,label)=>n+' '+label+(n===1?'':'s');
  dashboard.append(node('p',count(pours,'drink')+' ordered · '+count(orders.length,'ticket')+' · '+count(guests.size,'distinct name')));
  const counts=node('dl',null,'counts');
  for(const [label,count] of Object.entries(states)){
   const block=node('div');
   block.append(node('dt',label),node('dd',count));
   counts.append(block)
  }
  dashboard.append(counts);
  if(orders.length){
   const groups=node('div',null,'rankings');
   groups.append(ranking('Drinks ordered',drinks),ranking('Drinks by guest name',guests));
   dashboard.append(groups)
  }else dashboard.append(node('p','Your first order will appear here.'));
  rows.append(dashboard)
 }
 function render(){
  const open=orders.filter(o=>o.status!=='Served'),served=orders.filter(o=>o.status==='Served').reverse();
  $('queue').textContent='Queue · '+open.length;
  $('done').textContent='Completed · '+served.length;
  $('queue').setAttribute('aria-pressed',!completed&&!summarizing);
  $('done').setAttribute('aria-pressed',completed&&!summarizing);
  $('summary').setAttribute('aria-pressed',summarizing);
  const list=completed?served:open;
  const rows=$('rows');
  rows.replaceChildren();
  if(summarizing)return renderSummary(rows);
  if(!list.length)rows.textContent=completed?'No completed orders yet.':'No open tickets.';
  for(const o of list){
   const a=document.createElement('article');
   a.dataset.status=o.status;
   a.dataset.ticket=o.number;
   a.innerHTML='<strong></strong><div><b></b><time></time></div><section></section><span></span>';
   a.querySelector('strong').textContent='#'+o.number;
   a.querySelector('b').textContent=o.guest;
   a.querySelector('time').textContent=new Date(o.submitted).toLocaleTimeString([],{hour:'numeric',minute:'2-digit',second:'2-digit'});
   for(const [id,count] of Object.entries(o.items)){
    const link=node('button',null,'drinkLink');
    link.setAttribute('aria-haspopup','dialog');
    link.append(node('bdi',count+' × '+names[id]),node('small','Recipe'));
    link.onclick=()=>showRecipe(id,o.number);
    a.querySelector('section').append(link)
   }
   a.querySelector('span').textContent=o.status;
   if(!completed){
    const button=document.createElement('button');
    button.textContent=({Pending:'Start preparing',Preparing:'Mark ready',Ready:'Mark served'})[o.status];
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
  resetBook();summarizing=completed=false;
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
  loadRecipes();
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
 $('summary').onclick=()=>{summarizing=true;render();window.scrollTo(0,0)};
 $('queue').onclick=()=>{summarizing=false;completed=false;render();window.scrollTo(0,0)};
 $('done').onclick=()=>{summarizing=false;completed=true;render();window.scrollTo(0,0)};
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
