(()=>{
 const names={tequila:'Tequila shot',vodka:'Vodka shot',6:'The Discretionary',43:'Hello Tea',103:'Bamboo Grove',25:'Hoji Negroni',61:'Oolonging for You',42:'Gochujang Paloma',77:'Taisho Era',242:'Cigarettes After Sex',long0:'Toki Highball',long1:'Yuzu Highball',long2:'Cherry Highball'};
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
 try{localStorage.removeItem('mattmade-staff-'+url)}catch{}
 const db=supabase.createClient(url,key,{auth:{storageKey:'mattmade-staff-v2-'+url,detectSessionInUrl:false}});
 let orders=[],completed=false,loaded=false,live=false,reading=false,again=false,timer,lastRead;
 const sending=new Set();
 // Recipes are read through staff RLS and stay in memory until sign-out.
 const book=$('book'),content=$('bookContent');
 const signatures=['6','43','61','103','77','25'];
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
 $('availability').onclick=async()=>{
  if(!loaded)return;
  const page=++view;
  openBook('Availability','Live menu',false);
  const info=node('p','Loading…');
  content.append(info);
  try{
   const {data,error}=await db.rpc('menu_availability').abortSignal(AbortSignal.timeout(9000));
   if(page!==view)return;
   if(error)throw error;
   info.textContent='Save each change to update the guest menu. Notes appear on new tickets. Existing orders stay as placed.';
   for(const [title,ids] of [['Cocktails',signatures],['Highballs',highballs],['Game shots',['tequila','vodka']],['Secret shot',['secret']]]){
    content.append(node('h3',title));
    for(const id of ids){
     let item=data[id];
     const name=names[id]||'Secret shot';
     const row=node('form',null,'stockRow');
     const label=node('label',name),state=node('select'),input=node('input'),save=node('button','Save'),msg=node('small');
     state.append(new Option('Available','in'),new Option('Sold out','out'));
     state.setAttribute('aria-label',name+' availability');
     input.type='text';input.maxLength=80;input.placeholder=id==='43'?'No cheese foam':'Optional guest note';
     input.setAttribute('aria-label',name+' guest note');
     msg.setAttribute('role','status');
     const dirty=()=>state.value!==(item.sold_out?'out':'in')||input.value.trim()!==item.note;
     function update(){
      row.classList.toggle('out',state.value==='out');
      save.disabled=!dirty();msg.textContent=dirty()?'Unsaved':''
     }
     state.value=item.sold_out?'out':'in';input.value=item.note;
     input.oninput=state.onchange=update;
     label.htmlFor=input.id='note-'+id;
     if(id==='43'){
      const foam=node('button','No cheese foam','foamShortcut');foam.type='button';
      foam.onclick=()=>{state.value='in';input.value='No cheese foam';update()};
      label.append(foam)
     }
     row.append(label,state,input,save,msg);
     row.onsubmit=async e=>{
      e.preventDefault();if(save.disabled)return;
      const args={item:id,unavailable:state.value==='out',message:input.value.trim(),expected:item.revision};
      for(const el of row.elements)el.disabled=true;
      msg.textContent='Saving…';
      try{
       const res=await db.rpc('set_menu_availability',args).abortSignal(AbortSignal.timeout(9000));
       if(res.error)throw res.error;
       item=res.data;input.value=item.note;msg.textContent='Saved';
      }catch{msg.textContent='Reopen to check';}
      finally{for(const el of row.elements)el.disabled=false;save.disabled=!dirty()}
     };
     update();content.append(row)
    }
   }
  }catch{info.textContent='Could not load availability. Close and reopen to retry.'}
 };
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
 const quiz=$('nightQuiz'),answer=$('nightAnswer'),next=$('nightNext');
 let deck=[],position=0,revealed=false,expanded=false;
 function winners(question,totals,unit='drink',extreme=Math.max){
  const high=extreme(...totals.values());
  const leaders=[...totals].filter(([,n])=>n===high).map(([name])=>name);
  const tied=leaders.length>1;
  return [question,leaders,high+' '+unit+(high===1?'':'s')+(tied?' each · It’s a tie!':'')];
 }
 function gameRounds(players){
  if(!players.length)return [];
  const scores=new Map(),sent=new Map(),received=new Map();
  for(const p of players){
   scores.set(p.nickname,p.best);
   if(p.sent)sent.set(p.nickname,p.sent);
   if(p.received)received.set(p.nickname,p.received)
  }
  const rounds=[];
  if(sent.size)rounds.push(winners('Who sent the most teases?',sent,'tease'));
  if(received.size)rounds.push(winners('Who got teased the most?',received,'tease'));
  if(scores.size>1&&new Set(scores.values()).size>1){
   rounds.push(winners('Who had the lowest personal best in Bar Rush?',scores,'point',Math.min))
  }
  rounds.push(winners('Who topped the Bar Rush leaderboard?',scores,'point'));
  return rounds
 }
 async function startQuiz(guests,drinks,pours){
  if(!loaded||!summarizing)return;
  const play=$('startQuiz'),status=$('quizStatus');
  play.disabled=true;status.textContent='Loading game results…';
  let extras=[];
  try{
   const {data,error}=await db.rpc('bar_game_stats').abortSignal(AbortSignal.timeout(7000));
   if(error)throw error;
   extras=gameRounds(data)
  }catch{
   if(!play.isConnected)return;
   status.textContent='Game results unavailable. Try again.';
   play.disabled=false;
   if(orders.length){
    const skip=node('button','Play drinks only');
    skip.onclick=()=>presentQuiz(guests,drinks,pours,[]);
    status.append(' ',skip)
   }
   return
  }
  if(!loaded||!play.isConnected)return;
  play.disabled=false;
  if(!extras.length&&!orders.length){status.textContent='Place an order or finish a game to unlock the quiz.';return}
  status.textContent='';
  presentQuiz(guests,drinks,pours,extras)
 }
 function presentQuiz(guests,drinks,pours,extras){
  deck=orders.length?orderRounds(guests,drinks,pours,extras):extras;
  position=0;showRound(false);quiz.hidden=false;
  $('board').inert=true;document.querySelector('header').inert=true;next.focus()
 }
 function orderRounds(guests,drinks,pours,extras){
  const first=orders[0];
  const seen=new Map(),variety=new Map();
  let repeat,firstHighball,firstPrize;
  const who=(question,order,id)=>[question,[order.guest],names[id]+' · Ticket #'+order.number];
  for(const o of orders){
   if(!seen.has(o.guest))seen.set(o.guest,new Set());
   const drinksSeen=seen.get(o.guest);
   for(const id of Object.keys(o.items)){
    if(drinksSeen.has(id))repeat??=who('Who was first to order the same drink twice?',o,id);
    if(highballs.includes(id))firstHighball??=who('Who kicked off the highballs?',o,id);
    if(id==='vodka'||id==='tequila')firstPrize??=who('Who claimed the first game prize?',o,id);
    drinksSeen.add(id)
   }
   variety.set(o.guest,drinksSeen.size)
  }
  const opener=who('Who placed the first order?',first,Object.keys(first.items)[0]);
  const special=orders.slice(1).find(o=>o.guest!==first.guest&&Object.keys(o.items).some(id=>signatures.includes(id)&&drinks.get(names[id])===1));
  const soloId=special&&Object.keys(special.items).find(id=>signatures.includes(id)&&drinks.get(names[id])===1);
  const solo=special&&who('Who was the only guest to order '+names[soloId]+'?',special,soloId);
  const widest=Math.max(...variety.values())>1&&winners('Who tried the widest variety of drinks?',variety,'different drink');
  const last=orders[orders.length-1];
  const personal=[repeat,firstPrize,firstHighball,solo,widest].filter(Boolean);
  if(!personal.length&&orders.length>1)personal.push(who('Who placed the latest order?',last,Object.keys(last.items)[0]));
  return [
   opener,
   ...personal.slice(0,2),
   ['How many drinks did we order altogether?',[String(pours)],guests.size+' guest'+(guests.size===1?'':'s')+' at the bar'],
   ...personal.slice(2),
   ...extras,
   winners('Which drinks were ordered the most?',drinks),
   winners('Who ordered the most drinks?',guests)
  ];
 }
 function showRound(show){
  revealed=show;
  const [title,values,detail]=deck[position];
  $('nightCount').textContent='Round '+(position+1)+' / '+deck.length;
  $('nightTitle').textContent=title;
  answer.replaceChildren();
  if(show){
   const labels=node('div',null,'nightLabels');
   for(const v of values)labels.append(node('bdi',v));
   labels.classList.toggle('many',values.join('').length>36);
   answer.append(labels,node('div',detail,'nightDetail'));
  }else answer.append(node('div','Call out your guesses','nightDetail'));
  answer.scrollTop=0;
  $('nightPrev').disabled=!position&&!show;
  next.textContent=show?(position===deck.length-1?'Play again':'Next question →'):'Reveal answer';
 }
 next.onclick=()=>{
  if(revealed)position=(position+1)%deck.length;
  showRound(!revealed)
 };
 $('nightPrev').onclick=()=>{
  if(!revealed&&position)position--;
  showRound(!revealed)
 };
 $('nightExit').onclick=closeQuiz;
 const expand=$('nightExpand');
 expand.hidden=!document.fullscreenEnabled;
 expand.onclick=async()=>{
  try{
   if(document.fullscreenElement)await document.exitFullscreen();
   else{await quiz.requestFullscreen();expanded=true}
  }catch{expand.hidden=true}
 };
 document.addEventListener('fullscreenchange',()=>{
  expand.textContent=document.fullscreenElement?'Exit full screen':'Full screen';
  if(!document.fullscreenElement)expanded=false
 });
 quiz.onkeydown=e=>{
  if(e.key==='Escape'){closeQuiz();return}
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'||e.key===' '){
   e.preventDefault();
   if(!e.repeat)(e.key==='ArrowLeft'?$('nightPrev'):next).click()
  }
 };
 function closeQuiz(){
  quiz.hidden=true;
  $('board').inert=false;document.querySelector('header').inert=false;$('startQuiz')?.focus();
  deck=[];answer.replaceChildren();
  if(expanded&&document.fullscreenElement)document.exitFullscreen().catch(()=>{})
 };
 let feedbackBusy=false;
 async function loadFeedback(){
  const box=$('barFeedback');
  if(!box||!loaded||feedbackBusy||!summarizing||!quiz.hidden)return;
  feedbackBusy=true;
  try{
   const {data,error}=await db.rpc('bar_reviews').abortSignal(AbortSignal.timeout(9000));
   if(!box.isConnected||!loaded)return;
   if(error)throw error;
   const totals=new Map(),rows=[],owners=new Map(orders.map(order=>[order.number,order.guest]));
   for(const r of data){
    const name=names[r.drink_id]||'Drink';
    const entry=totals.get(name)||{sum:0,count:0};
    if(r.halves){entry.sum+=r.halves/2;entry.count++;totals.set(name,entry)}
    const row=node('div',null,'guestNote');
    row.append(node('strong',name+(r.halves?' · '+r.halves/2+' ★':'')),node('bdi',(owners.get(r.ticket)||'Guest')+' · #'+r.ticket));
    if(r.note)row.append(node('p',r.note));
    rows.push(row)
   }
   const averages=node('div',null,'ratingAverages');
   for(const [name,{sum,count}] of totals){
    averages.append(node('div',name+' · '+(sum/count).toFixed(1)+' / 5 ('+count+')'))
   }
   box.querySelector('summary').textContent='Guest feedback · '+rows.length;
   box.lastElementChild.replaceChildren(averages,...rows);
   if(!rows.length)box.lastElementChild.append(node('p','No feedback yet.'))
  }catch{
   if(box.isConnected)box.querySelector('summary').textContent='Feedback unavailable · retrying'
  }finally{feedbackBusy=false}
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
  const title=node('div',null,'summaryTitle'),play=node('button','Play the quiz');
  play.id='startQuiz';
  play.onclick=()=>startQuiz(guests,drinks,pours);
  title.append(node('h2','Event summary'),play);
  const quizStatus=node('p');quizStatus.id='quizStatus';quizStatus.setAttribute('role','status');
  dashboard.append(title,quizStatus);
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
  const feedback=node('details');
  feedback.id='barFeedback';
  feedback.append(node('summary','Guest feedback'),node('div'));
  dashboard.append(feedback);
  rows.append(dashboard);loadFeedback()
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
    if(id==='tequila'||id==='vodka'){
     a.querySelector('section').append(node('bdi',count+' × '+names[id]+' · Game prize'));
     continue
    }
    const link=node('button',null,'drinkLink');
    link.setAttribute('aria-haspopup','dialog');
    link.append(node('bdi',count+' × '+names[id]),node('small','Recipe'));
    link.onclick=()=>showRecipe(id,o.number);
    a.querySelector('section').append(link)
   }
   if(o.menu_note)a.querySelector('section').append(node('small',o.menu_note,'ticketNote'));
   a.querySelector('span').textContent=o.status;
   if(!completed){
    const button=document.createElement('button');
    button.textContent=({Pending:'Start preparing',Preparing:'Mark ready',Ready:'Mark served'})[o.status];
    button.disabled=sending.has(o.number);
    button.onclick=()=>advance(o,button);
    const cancel=node('button','Cancel','cancelTicket');
    cancel.disabled=button.disabled;
    cancel.setAttribute('aria-label','Cancel ticket #'+o.number);
    cancel.onclick=()=>{
     if(confirm('Cancel ticket #'+o.number+' for '+o.guest+'? The guest will see the cancellation and can order again.')){
      advance(o,cancel,true)
     }
    };
    a.append(button,cancel)
   }
   rows.append(a)
  }
 }
 async function advance(o,button,cancelling=false){
  if(sending.has(o.number))return;
  button.disabled=true;
  sending.add(o.number);
  $('problem').textContent='';
  try{
   const {data,error}=await db.rpc(cancelling?'cancel_event_order':'advance_event_order',{ticket:o.number,expected:o.status}).abortSignal(AbortSignal.timeout(10000));
   if(error)throw error;
   if(cancelling&&!data)$('problem').textContent='Ticket changed. Check its current status before cancelling.'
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
   const {data,error,status}=await db.from('event_orders').select('number,guest,items,submitted,status,menu_note').order('number').abortSignal(AbortSignal.timeout(10000));
   if(status===401||status===403)return logout();
   if(error)throw error;
   if(!loaded)return;
   const visible=data.filter(o=>o.status!=='Cancelled');
   if(JSON.stringify(visible)!==JSON.stringify(orders)||!lastRead){orders=visible;render()}
   else if(summarizing)loadFeedback();
   lastRead=new Date().toLocaleTimeString();
   indicator()
  }catch{$('connection').textContent='Offline · retrying'+(lastRead?' · last update '+lastRead:'')}
  finally{reading=false;if(again){again=false;reload()}}
 }
 function clear(){
  if(!quiz.hidden)closeQuiz();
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
