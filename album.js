'use strict';
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const feed=$('#gallery'), detail=$('#detail'), phone=$('.phone'), mobile=matchMedia('(max-width:780px)'), reduced=matchMedia('(prefers-reduced-motion: reduce)');
const icon=(id,cls='')=>`<svg class="${cls}" aria-hidden="true"><use href="#${id}"/></svg>`;
const src=i=>`assets/${String(i).padStart(2,'0')}.webp`;
const dates=['12/16','12/14','12/11','12/08','12/05','12/03','11/28','11/22'];
const names=['雪山','冲浪','城市','徒步','运动','海岛','露营','日落'];
const ranges=[[35,270],[90,1150],[300,3200]], config={position:0,speed:3,action:1,trigger:3,interval:1000,entry:0,scope:0};
const plans={
 A:'气泡先指向最新成片。气泡收起后，才开始扫光。',
 B:'当前可见的最新成片扫完后，气泡指向它的角标。',
 C:'当前可见的最新成片开始扫光时，气泡同时出现。'
};
const params=new URLSearchParams(location.search),requested=params.get('mode');
const tabs=['all','fav','photos'];
const demo={policy:0,scene:0,frame:0,amount:0,tip:null,stage:'',expected:0,touched:false};
for(const [key,limit] of Object.entries({trigger:5,speed:6,entry:2,scope:1})){
 const value=Number(params.get(key));if(params.has(key)&&Number.isInteger(value)&&value>=0&&value<=limit)config[key]=value;
}
// Map old comparison links onto the three presentation choices.
if(config.trigger===1)config.trigger=2;
if(config.trigger>3)config.trigger=3;
for(const [key,values] of Object.entries({interval:[500,1000,2000],action:[0,1],position:[0,2,5,50,75]})){
 const val=Number(params.get(key));if(params.has(key)&&values.includes(val))config[key]=val;
}
const profiles=['模拟读取缓存，首屏不到半秒就能加载完。','普通照片可能比新增成片晚几秒加载。','首屏部分照片需要约 4.5 秒才能显示。','按原视频中前 15 张缩略图的加载间隔演示。','每张需要 1.2 到 2.8 秒，前两张加载时，其余排队。','最新成片等 12 秒才显示，其他照片正常加载。','点加载失败的缩略图可重试，成功后再扫光。'];
const allowed=()=>config.scope===0||view==='all';
const recordTimes=[1420,1700,1840,1980,2560,2350,2980,2840,3230,3670,3510,3420,3840,4050,4160];
const jobs=new Map(),failedOnce=new Set();
let anchorLimit=null,anchorDeadline=0,anchorLock=null,anchorWaiting=false;
let windowStart=null;
const clearAnchorWait=()=>{clearTimeout(anchorLimit);anchorLimit=null;anchorDeadline=0;anchorLock=null;anchorWaiting=false};
function clearWindow(){clearTimeout(batchTimer);batchTimer=null;windowStart=null}
function resetScreen(){clearAnchorWait();clearWindow();screenStart=performance.now();timing.clear();timingKey=''}
function rule(){
 if(config.trigger===0)return '每张新增成片加载好就单独扫光，不等其他照片。';
 if(config.trigger===2)return '等本屏新增成片全部加载好，再一起扫光。普通照片不用等。';
 return `第一张新增成片加载好后，最多等 ${config.interval/1000} 秒再一起扫光。之后有新图加载好，就重新计时。`;
}
let screenStart=0,waitReason='',hideScrollKeys,selecting=false,timingKey='';
const timing=new Map(),resumeFrame=new Map();
function markTime(id,field,at=performance.now()){
 if(!timing.has(id))timing.set(id,{});
 const t=timing.get(id);if(t[field]===undefined)t[field]=Math.max(0,at-screenStart);
}
function showTimes(visible){
 const items=visible.filter(c=>fresh.has(c.id));
 const key=items.map(c=>[c.id,c.loaded,c.error,done.has(c.id),timing.get(c.id)?.sweep].join('/')).join(',');
 const table=$('#times');
 table.hidden=!items.length;
 setText('#count',`已扫光 ${items.filter(c=>done.has(c.id)).length} / ${items.length} 张`);
 if(key===timingKey)return;
 timingKey=key;table.replaceChildren();
 if(!items.length)return;
 const label=document.createElement('div');label.className='timeLabels';
 label.innerHTML='<span>缩略图</span><span>加载完成</span><span>开始扫光</span>';table.append(label);
 const seconds=ms=>(ms/1000).toFixed(1)+' 秒';
 for(const c of items){
  const t=timing.get(c.id)||{},col=document.createElement('div');col.className='timePhoto';
  const photo=document.createElement('span');
  if(c.loaded){const img=c.img.cloneNode();img.alt='第 '+(c.order+1)+' 张照片';photo.append(img)}
  else photo.textContent=c.error?'失败':'…';
  const load=document.createElement('span'),start=document.createElement('span');
  load.textContent=c.error?'失败':!c.loaded?'等待中':t.load===undefined?'已加载':seconds(t.load);
  start.textContent=t.sweep!==undefined?seconds(t.sweep):done.has(c.id)?'已扫过':resumeFrame.has(c.id)||running.has(c.id)?'已开始':c.error||!allowed()?'—':'等待中';
  if(done.has(c.id)||t.sweep!==undefined)start.className='swept';
  col.append(photo,load,start);table.append(col);
 }
}
function shareSettings(){
 if(location.protocol==='file:')return;
 const url=new URL(location.href);url.searchParams.delete('expiry');url.searchParams.set('mode',mode);for(const key of Object.keys(config))url.searchParams.set(key,config[key]);history.replaceState(null,'',url);
}

let mode=Object.hasOwn(plans,requested)?requested:'B';
function placeComparison(){
 $(mobile.matches?'#compactSlot':'#modeSlot').append($('#comparison'));
}
function reflectMode(){
 for(const b of $$('#modes button'))b.setAttribute('aria-pressed',b.dataset.mode===mode);
 setText('#explain',plans[mode]);setText('#triggerHint',rule());
 $('#windowRow').hidden=config.trigger!==3;
 setText('#entrySummary',`从「${['全部','收藏','照片'][config.entry]}」进入 · ${config.scope?'仅全部提醒':'各页提醒'}`);
}
// The two snapshots deliberately contain old AI results as well as the new ones.
const previous=new Set([2,7,12,19,27,30,35,37,45,51,53,61,71,74,79,88,92]);
const current=new Set([...previous,1,4,9,14,16,20,24,28,34,38,40,43,49,52,56,60,64,70,73,76,81,84,89,94]);
const fresh=new Set([...current].filter(id=>!previous.has(id)));
// Mock result metadata: completion order is independent of image decode order and grid sorting.
const completedAt=new Map([...fresh].map((id,i)=>[id,Date.UTC(2026,11,16,9,40)-i*60000]));
const newestFirst=[...fresh].sort((a,b)=>completedAt.get(b)-completedAt.get(a));
const controls={entry:'entry',scope:'scope',placement:'position',fastScroll:'position',action:'action',trigger:'trigger',interval:'interval'};
const favorites=new Set([0,1,7,9,16,22,25,32,36,47,49,55,64,70,75,82,84,91]);
const texture=new Image();texture.src='assets/sweep.png';
let ready=false, latest=null, view='all', reverse=false, cols=3, list=[], sections=[], group=0;
let bubble=null, phase='pending', batchTimer, stopTimer, scrollFrame, playingFrame, toastTimer;
let moving=false, loadingSession=0, selected=-1, mouse=null, suppressClick=false;
let autoTimer, dueAt=0, remaining=0, settledTop=0, landing=null;
const done=new Set(), running=new Map(), cached=new Set();
const heldPointers=new Set();
const paused=()=>!detail.hidden||document.hidden||document.body.classList.contains('opened');
const dateText=i=>`2026/${dates[i]}`;
function toast(text){const box=$('#toast');box.textContent=text;box.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>box.classList.remove('show'),1250)}
function setText(s,t){const el=$(s);if(el.textContent!==t)el.textContent=t}
function output(){
 const visible=list.filter(c=>c.visible),failed=visible.filter(c=>c.error).length;
 let state='本屏新增成片已扫完',tip='滑到其他日期或切换相册，扫过的成片不会重复播放。',color='#23ae7d';
 if(!detail.hidden){state='正在查看大图';tip='返回相册后继续展示其余新增成片。'}
 else if(moving||heldPointers.size){state='正在操作相册';tip='停下后再检查屏幕里有哪些新增成片。'}
 else if(!allowed()){state='当前页不提醒';tip='切回「全部」才会出现气泡和扫光。'}
 else if(phase==='visible'){
  state=running.size?`气泡已出现，${running.size} 张正在扫光`:'气泡已出现';
  const firstNew=list.find(c=>fresh.has(c.id)),r=firstNew?.el.getBoundingClientRect(),box=feed.getBoundingClientRect();
  const visiblePart=r?(Math.min(box.bottom,r.bottom)-Math.max(box.top,r.top))/r.height:0;
  if(firstNew?.id===latest&&Math.abs(visiblePart-.5)<.012)tip='这张成片刚好露出一半，角标完整可见，可以提示。';
  else if(firstNew?.id!==latest&&visiblePart>0&&visiblePart<.495)tip='最新成片露出不足一半，气泡指向下一张符合条件的成片。';
  else tip=mode==='A'?'气泡收起后才开始扫光。':'后来加载的成片只扫光，不再弹气泡。';
  color='#e8ab00'
 }

 else if(running.size){state=`${running.size} 张成片正在扫光`;tip=mode==='B'&&phase==='pending'&&running.has(latest)?'最新成片扫完后，气泡会指向它的角标。':'每张新增成片只扫一次。'}
 else if(anchorWaiting){state='正在等最新成片';tip='最多等 0.6 秒，之后气泡指向已显示的最新成片。';color='#e8ab00'}
 else if(waitReason){state=waitReason;tip=config.trigger===3?'其他新增成片如果提前到齐，就马上一起扫光。':'普通照片的加载进度不影响扫光。';color='#e8ab00'}
 else if(failed){state='有照片加载失败';tip='点失败的缩略图可重新加载。';color='#dc6932'}
 else if(!visible.some(c=>fresh.has(c.id))){state='本屏没有新增成片';tip='只有新增的 AI 成片会扫光。';color='#959aa5'}
 else if(visible.some(c=>fresh.has(c.id)&&!c.loaded)){state='正在加载新增成片';tip='照片显示出来后才会扫光，空白位置不扫。';color='#e8ab00'}
 showTimes(visible);
 setText('#timeStat',`进入相册或停滑后开始计时 · 已加载 ${visible.filter(c=>c.loaded).length}/${visible.length}${failed?' · 失败 '+failed+' 张':''}`);
 setText('#state',state);setText('#hint',tip);$('#led').style.background=color;
 setText('#group',`第 ${group+1} 组 · ${dates[group]}`);$$('#strip button').forEach((b,i)=>b.setAttribute('aria-pressed',i===group));
}
function reveal(c){
 if(c.visible&&fresh.has(c.id))markTime(c.id,'load');
 c.loaded=true;c.img.hidden=false;c.el.setAttribute('aria-busy','false');
}
// Use identical staggered delays for each comparison, including offline replay.
function loadDelay(c){
 const id=c.id, slot=id%12;
 if(demo.policy||cached.has(id))return 0;
 if(c.retrying)return 850;
 if(config.speed===3)return recordTimes[c.order%recordTimes.length];
 if(config.speed===4)return [1700,2450,1250,2800,1850,2250][c.order%6];
 if(config.speed===5&&c.primary)return 12000;
 const speed=config.speed>2?1:config.speed;
 const [lo,hi]=ranges[speed];
 if(id===5)return [480,2100,4500][speed];
 const delays=[.06,.14,.29,.24,.36,.52,.65,.46,.78,.72,.94,.87];
 const jitter=((Math.floor(id/12)*31+slot*13)%11-5)*.008;
 return Math.round(lo+(hi-lo)*(delays[slot]+jitter));
}
function cancelJob(id){
 const job=jobs.get(id);if(!job)return;
 clearTimeout(job.timer);clearTimeout(job.deadline);jobs.delete(id);
}
function fetchCell(c){
 if(c.loaded||c.error||jobs.has(c.id)||!c.intersects)return;
 const token=loadingSession,id=c.id,im=c.img,ms=loadDelay(c);
 const fail=config.speed===6&&!cached.has(id)&&!failedOnce.has(id)&&(c.primary||c.order%12===5);
 const job={};jobs.set(id,job);c.el.setAttribute('aria-busy','true');
 function finish(ok){
  if(token!==loadingSession||jobs.get(id)!==job)return;
  cancelJob(id);c.retrying=false;
  if(ok){cached.add(id);reveal(c)}
  else{
   failedOnce.add(id);c.error=true;c.el.setAttribute('aria-busy','false');c.el.title='点击重新加载';
   c.el.insertAdjacentHTML('beforeend','<span class="retry">'+icon('restart')+'重试</span>');
  }
  pump();evaluate();
 }
 job.deadline=setTimeout(()=>finish(false),16000);
 // Defer the decode itself on slow devices so at most two active slots are occupied.
 job.timer=setTimeout(()=>{
  if(fail){finish(false);return}
  im.src=src(id);im.decode().then(()=>finish(true),()=>finish(false));
 },ms);
}
function pump(){
 if(document.body.classList.contains('opened')||!detail.hidden||document.hidden)return;
 for(const c of list){
  if(!c.intersects||c.loaded||c.error||jobs.has(c.id))continue;
  if(config.speed===4&&jobs.size>=2&&!cached.has(c.id))continue;
  fetchCell(c);
 }
}
function retry(c){
 c.el.querySelector('.retry')?.remove();c.el.title='';c.error=false;c.retrying=true;
 pump();evaluate();
}
// A tip can point only to an actual, fully visible icon. The card may be partially visible.
function pickTarget(){
 const box=feed.getBoundingClientRect();
 const options=[],switcher=$('#switchView').getBoundingClientRect();
 for(const id of newestFirst){
  const c=list.find(item=>item.id===id);
  if(!c?.visible||c.error)continue;
  const badge=c.el.querySelector('.ai-mark').getBoundingClientRect();
  const covered=badge.right>switcher.left&&badge.left<switcher.right&&badge.bottom>switcher.top&&badge.top<switcher.bottom;
  if(!covered&&badge.top>=box.top&&badge.bottom<=box.bottom+0.5)options.push(c);
 }
 const locked=options.find(c=>c.id===anchorLock);
 if(locked)return locked;
 const first=options[0], loaded=options.find(c=>c.loaded);
 anchorWaiting=false;
 if(!first||first.loaded||!loaded)return first||null;
 // A delayed newest thumbnail must not hold the whole cue pipeline indefinitely.
 if(!anchorDeadline){
  anchorDeadline=performance.now()+600;
  anchorLimit=setTimeout(()=>{anchorDeadline=-1;evaluate()},600);
 }
 if(performance.now()<anchorDeadline){anchorWaiting=true;return first}
 return loaded;
}
function positionBubble(c,tip=bubble,follow=false){
 if(!tip)return;
 const r=c.el.querySelector('.ai-mark').getBoundingClientRect(),box=feed.getBoundingClientRect();
 const x=(r.left+r.right)/2-box.left, half=tip.offsetWidth/2;
 const center=Math.max(half+7,Math.min(feed.clientWidth-half-7,x));
 const gap=feed.clientWidth*.016+3;
 const below=!follow&&r.top-box.top<tip.offsetHeight+gap+4;
 tip.classList.toggle('below',below);
 tip.style.left=center+'px';
 tip.style.setProperty('--point',(x-center+half)+'px');
 tip.style.top=((follow?-phone.getBoundingClientRect().top:feed.scrollTop-box.top)+(below?r.bottom+gap:r.top-gap))+'px';
}
function pauseTimeout(){
 if(autoTimer!==undefined){remaining=Math.max(0,dueAt-performance.now());clearTimeout(autoTimer);autoTimer=undefined}
}
function armTimeout(){
 if(phase!=='visible'||paused()||autoTimer!==undefined)return;
 dueAt=performance.now()+remaining;
 autoTimer=setTimeout(()=>{autoTimer=undefined;dismiss()},remaining);
}
function showBubble(c){
 if(phase!=='pending'||moving||heldPointers.size||!c.loaded||pickTarget()!==c||feed.scrollTop!==settledTop)return;
 clearAnchorWait();phase='visible';
 bubble=document.createElement('button');bubble.id='bubble';bubble.dataset.target=c.id;
 bubble.textContent='有新的AI灵感修图成片';
 if(config.action)bubble.insertAdjacentHTML('beforeend',icon('back','go'));
 bubble.setAttribute('aria-label',`有新的AI灵感修图成片，点击${config.action?'查看这张成片':'收起'}`);
 bubble.addEventListener('click',e=>{
  e.stopPropagation();
  if(phase!=='visible'||(suppressClick&&e.detail))return;
  const i=list.indexOf(c);dismiss();
  if(config.action&&i>=0)openPhoto(i);
 });
 feed.append(bubble);positionBubble(c);remaining=3000;armTimeout();output();
}
function dismiss(){
 if(phase!=='visible')return;
 pauseTimeout();phase='dismissed';bubble.remove();bubble=null;
 // Defer scheduling only. The tip is gone before the original tap reaches its control.
 queueMicrotask(()=>evaluate());
}
function interrupt(id){const item=running.get(id);if(item){
 if(!done.has(id)&&item.frame>=0)resumeFrame.set(id,item.frame+1);
 item.layer.remove();running.delete(id)
}}
function interruptAll(){cancelAnimationFrame(playingFrame);playingFrame=0;for(const id of running.keys())interrupt(id)}
// One row in the RGBA texture per source frame, 43 fps, with the original left-to-right sweep.
function paint(time){
 let completed=false;
 for(const [id,o] of running){
  if(!o.cell.visible||paused()){interrupt(id);continue}
  const frame=Math.max(0,Math.floor((time-o.start)*43/1000));
  if(frame>=33){resumeFrame.delete(id);done.add(id);completed=true;interrupt(id);continue}
  if(frame!==o.frame){o.frame=frame;o.ctx.clearRect(0,0,146,1);o.ctx.drawImage(texture,0,frame,146,1,0,0,146,1)}
 }
 playingFrame=running.size?requestAnimationFrame(paint):0;
 if(completed||!running.size)evaluate();
}
// All plans share the same assets, eligibility, viewport tests and completion rules.
// Only the ordering of the bubble and the newly added thumbnails changes.
function evaluate(){
 if(demo.policy){renderComparison();return}
 waitReason='';output();
 if(!ready||paused()||moving||heldPointers.size||landing!==null||!allowed())return;
 if(feed.scrollTop!==settledTop){scrollStarted();return}
 const candidates=list.filter(c=>c.visible&&!c.error&&fresh.has(c.id)&&!running.has(c.id)&&!done.has(c.id));
 const eligible=candidates.filter(c=>c.loaded);
 // One deadline per group, measured from the first ready photo. New arrivals never extend it.
 if(!eligible.length)clearWindow();
 else if(config.trigger===3&&windowStart===null)windowStart=performance.now();
 if(phase==='pending'){
  latest=pickTarget()?.id??null;
  if(anchorWaiting&&mode!=='B'){output();return}
 }
 const anchor=list.find(c=>c.id===latest);
 const inView=anchor?.visible&&!anchor.error;
 if(phase==='pending'&&inView){
  if(mode==='A'){
   if(anchor.loaded&&!running.size)showBubble(anchor);
   return;
  }
  if(mode==='B'&&anchor.loaded&&done.has(latest))showBubble(anchor);
  if(mode==='C'&&anchor.loaded&&(done.has(latest)||running.has(latest)))showBubble(anchor);
 }
 if(mode==='A'&&phase==='visible')return;
 if(!eligible.length)return;
 const missing=candidates.length-eligible.length;
 if(config.trigger===2&&missing)waitReason=`还在等 ${missing} 张新增成片`;
 if(config.trigger===3&&missing){
  const left=windowStart+config.interval-performance.now();
  if(left>0){
   waitReason=`${eligible.length} 张已加载，等其他新增成片`;
   if(!batchTimer)batchTimer=setTimeout(()=>{batchTimer=null;evaluate()},Math.ceil(left));
  }
 }
 if(waitReason){output();return}
 clearWindow();
 if(mode==='C'&&phase==='pending'&&eligible.includes(anchor))showBubble(anchor);
 if(mode==='B'&&phase==='pending'&&eligible.includes(anchor))anchorLock=anchor.id;
 const start=performance.now();
 for(const c of eligible){
  markTime(c.id,'sweep',start);
  if(reduced.matches){done.add(c.id);continue}
  const layer=document.createElement('canvas');layer.width=146;layer.height=1;layer.setAttribute('aria-hidden','true');c.el.append(layer);
  running.set(c.id,{cell:c,layer,ctx:layer.getContext('2d'),start:start-(resumeFrame.get(c.id)||0)*1000/43,frame:-1});
 }
 if(running.size&&!playingFrame)playingFrame=requestAnimationFrame(paint);
 if(reduced.matches&&mode==='B'&&phase==='pending'&&inView&&done.has(latest))showBubble(anchor);
 output();
}
function inspect(){
 scrollFrame=0;const box=feed.getBoundingClientRect();if(!box.height)return;
 for(const c of list){const r=c.el.getBoundingClientRect();const shown=Math.min(box.bottom,r.bottom)-Math.max(box.top,r.top);
  // scrollTop rounds to device pixels, including a half-tile landing.
  c.visible=shown>=r.height/2-0.5;c.intersects=shown>0;
  if(!c.intersects)cancelJob(c.id);
  if(!c.visible)interrupt(c.id);
 }
 pump();
 const first=sections.find(s=>s.last.getBoundingClientRect().bottom>box.top+box.height*.23);if(first)group=first.index;
 if(phase==='visible'){const c=list.find(c=>c.id===latest);if(c?.visible)positionBubble(c);else dismiss()}
 if(!moving)settledTop=feed.scrollTop;
 evaluate();
}
function scrollStarted(){
 if(demo.policy){
  if(Math.abs(feed.scrollTop-demo.expected)>1){
   demo.touched=true;
   stopPlayback();demo.amount=Math.round(feed.scrollTop/tileHeight()*100);demo.expected=feed.scrollTop;
   demo.stage='drag';clearTimeout(stopTimer);
   stopTimer=setTimeout(()=>{if(demo.policy){demo.stage='hold';inspect()}},150);
  }
  if(!scrollFrame)scrollFrame=requestAnimationFrame(inspect);
  return;
 }
 moving=true;clearAnchorWait();dismiss();if(phase==='pending')latest=null;clearWindow();clearTimeout(stopTimer);
 if(!scrollFrame)scrollFrame=requestAnimationFrame(inspect);
 phone.classList.add('isScrolling','scrolling');clearTimeout(hideScrollKeys);
 const position=feed.scrollTop/Math.max(1,feed.scrollHeight-feed.clientHeight);
 $('#scrollKeys').style.top=feed.offsetTop+position*(feed.clientHeight-$('#scrollKeys').offsetHeight)+'px';
 stopTimer=setTimeout(()=>{moving=false;resetScreen();phone.classList.remove('scrolling');inspect()},150);
 hideScrollKeys=setTimeout(()=>phone.classList.remove('isScrolling'),880);
}
function jumpTo(y,instant=false){scrollStarted();feed.scrollTo({top:y,behavior:instant||reduced.matches?'instant':'smooth'})}
function cell(id){
 const el=document.createElement('button');el.type='button';el.className='tile';el.dataset.id=id;
 el.setAttribute('aria-label',`${names[Math.floor(id/12)]} ${id+1}${current.has(id)?' · AI 修图':''}`);el.setAttribute('aria-busy','true');
 const img=new Image();img.alt='';img.hidden=true;img.draggable=false;el.append(img);
 if(current.has(id))el.insertAdjacentHTML('beforeend',icon('magic','ai-mark'));
 else el.insertAdjacentHTML('beforeend','<span class="hdr">HDR</span>');
 const c={el,img,id,visible:false,loaded:false,order:list.length,intersects:false};list.push(c);return el;
}
function sectionTop(s){return s?(feed.classList.contains('by-date')?s.el:s.first).offsetTop:0}
function build(startIndex,offset=null){
 resetScreen();for(const id of jobs.keys())cancelJob(id);phone.classList.remove('isScrolling','scrolling');$('#filterMenu').hidden=true;$('#filter').classList.toggle('on',['ai','raw'].includes(view));
 loadingSession++;clearWindow();clearTimeout(stopTimer);cancelAnimationFrame(scrollFrame);scrollFrame=0;moving=false;
 if(phase==='visible'){pauseTimeout();bubble=null;phase='dismissed'}
 interruptAll();list=[];sections=[];feed.replaceChildren();feed.style.setProperty('--cols',cols);
 $$('[data-tab]').forEach(el=>{el.classList.toggle('active',el.dataset.tab===view);el.setAttribute('aria-pressed',el.dataset.tab===view)});
 const groups=dates.map((d,i)=>i);if(reverse)groups.reverse();
 for(const i of groups){
  const ids=Array.from({length:12},(_,k)=>i*12+k).filter(id=>view==='all'||view==='photos'||(view==='fav'&&favorites.has(id))||(view==='raw'&&!current.has(id))||(view==='ai'&&current.has(id)));
  if(!ids.length)continue;
  const el=document.createElement('section');el.innerHTML=`<div class="date">${dateText(i)}<span>${i===0?'今天':['星期日','星期一','星期二','星期三','星期四','星期五','星期六'][new Date(dateText(i).replaceAll('/','-')+'T12:00:00').getDay()]}</span></div><div class="grid"></div>`;
  const grid=el.lastElementChild;for(const id of ids)grid.append(cell(id));feed.append(el);sections.push({el,index:i,first:grid.firstElementChild,last:grid.lastElementChild});
 }
 const primary=list.find(c=>fresh.has(c.id));if(primary)primary.primary=true;
 feed.insertAdjacentHTML('beforeend',`<div class="end">${list.length?'共 '+list.length+' 张照片':(view==='fav'?'还没有收藏的照片':'暂无此类素材')}</div>`);
 feed.scrollTo({top:offset??sectionTop(sections.find(s=>s.index===startIndex)),behavior:'instant'});inspect();
}
function jumpGroup(index){
 hidePanel();detail.hidden=true;dismiss();
 const section=sections.find(s=>s.index===index);if(section)jumpTo(sectionTop(section));else toast('该分组没有符合条件的照片');
}
function restart(compare=false){
 const offset=compare&&!reverse&&cols===3&&!moving?feed.scrollTop:null;
 pauseTimeout();heldPointers.clear();landing=null;
 clearTimeout(toastTimer);$('#toast').classList.remove('show');detail.hidden=true;selected=-1;phase='pending';bubble?.remove();bubble=null;interruptAll();resumeFrame.clear();done.clear();cached.clear();failedOnce.clear();latest=null;if(!compare)view=tabs[config.entry];reverse=false;cols=3;
 for(const [k,prop] of Object.entries(controls))$$(`#${k} button`).forEach(b=>b.setAttribute('aria-pressed',+b.dataset.value===config[prop]));
 $('#speed').value=String(config.speed);setText('#range',profiles[config.speed]);
 selecting=false;$('#select').setAttribute('aria-pressed','false');feed.classList.remove('selecting');
 reflectMode();
 if(offset===null&&config.position)landing=config.position;
 build(0,offset);
 startLanding();
}
function startLanding(){
 if(landing===null||paused())return;
 const target=landing;landing=null;
 if((target===50||target===75)&&list.length){
  const first=list[0].el;
  jumpTo(first.offsetTop+first.getBoundingClientRect().height*target/100);
  return;
 }
 const section=sections.find(s=>s.index===target);
 if(section)jumpTo(sectionTop(section));else inspect();
}
function openPhoto(i){
 if(i<0||i>=list.length)return;
 dismiss();interruptAll();selected=i;detail.hidden=false;const id=list[i].id;
 $('.large img').src=src(id);$('#detailTitle').textContent=dateText(Math.floor(id/12));$('#photoCount').textContent=`${i+1} / ${list.length}${current.has(id)?'　AI 修图':''}`;$('#like').classList.toggle('active',favorites.has(id));$('#prevPhoto').disabled=i===0;$('#nextPhoto').disabled=i===list.length-1;output();
}
function closePhoto(){if(detail.hidden)return;detail.hidden=true;const y=feed.scrollTop;if(view==='fav'){build();feed.scrollTop=y}selected=-1;inspect()}
function showPanel(){
 if(!mobile.matches)return;
 pauseTimeout();document.body.classList.add('opened');$('#shade').hidden=false;interruptAll();output();
}
function hidePanel(){if(!document.body.classList.contains('opened'))return;document.body.classList.remove('opened');$('#shade').hidden=true;if(!cached.size)resetScreen();startLanding();inspect();armTimeout()}
function latestPhoto(){
 hidePanel();detail.hidden=true;
 if(view!=='all'){view='all';build()}
 const first=list.find(c=>c.id===newestFirst[0]);
 jumpTo(Math.max(0,first.el.offsetTop-feed.clientHeight*.38));
}
feed.addEventListener('scroll',scrollStarted,{passive:true});
feed.addEventListener('pointerdown',e=>{suppressClick=false;if(e.pointerType==='mouse'&&e.button===0)mouse={y:e.clientY,scroll:feed.scrollTop}});
window.addEventListener('pointermove',e=>{if(!mouse)return;const d=mouse.y-e.clientY;if(Math.abs(d)>4||suppressClick){suppressClick=true;feed.classList.add('dragging');feed.scrollTop=mouse.scroll+d}});
// Capture the start of an interaction without consuming the photo or tab click.
phone.addEventListener('pointerdown',e=>{
 heldPointers.add(e.pointerId);
 if(!e.target.closest('#bubble'))dismiss();
},true);
phone.addEventListener('wheel',()=>dismiss(),{passive:true,capture:true});
phone.addEventListener('keydown',e=>{
 if(!e.target.closest('#bubble')||!['Enter',' '].includes(e.key))dismiss()
},true);
function release(e){
 const held=heldPointers.size;
 if(e.type==='blur')heldPointers.clear();else heldPointers.delete(e.pointerId);
 mouse=null;feed.classList.remove('dragging');
 if(held&&!heldPointers.size){
  if(demo.policy&&!demo.frame&&demo.stage==='ready')demo.stage='hold';
  requestAnimationFrame(()=>evaluate());
 }
}
window.addEventListener('pointerup',release);window.addEventListener('pointercancel',release);window.addEventListener('blur',release);
feed.addEventListener('click',e=>{if(suppressClick&&e.detail){suppressClick=false;return}const b=e.target.closest('.tile');if(!b)return;const i=list.findIndex(c=>c.el===b);if(i>=0&&list[i].error){retry(list[i]);return}if(i>=0&&list[i].loaded){if(selecting)b.classList.toggle('chosen');else openPhoto(i)}});
phone.addEventListener('click',e=>{if(!e.target.closest('#bubble'))dismiss()},true);
document.addEventListener('click',e=>{if(!e.target.closest('#filter,#filterMenu'))$('#filterMenu').hidden=true});
$$('[data-tab]').forEach(b=>b.onclick=()=>{$('#filterMenu').hidden=true;if(view===b.dataset.tab){jumpTo(0);return}view=b.dataset.tab;build()});
$('#order').onclick=()=>{reverse=!reverse;build();toast(reverse?'从早到晚':'从晚到早')};
$('#filter').onclick=()=>{$('#filterMenu').hidden=!$('#filterMenu').hidden};
$('#select').onclick=()=>{selecting=!selecting;feed.classList.toggle('selecting',selecting);$('#select').setAttribute('aria-pressed',selecting);if(!selecting)$$('.chosen').forEach(b=>b.classList.remove('chosen'))};
$$('[data-preview]').forEach(b=>b.onclick=()=>toast(`${b.dataset.preview}未接入本次演示`));
$$('#switchView button').forEach((b,i)=>b.onclick=()=>{
 feed.classList.toggle('by-date',i===1);$$('#switchView button').forEach(x=>x.setAttribute('aria-pressed',b===x));
 jumpTo(sectionTop(sections.find(s=>s.index===group)),true);
});
function stepGroup(delta){const i=sections.findIndex(s=>s.index===group);if(i>=0)jumpTo(sectionTop(sections[Math.max(0,Math.min(sections.length-1,i+delta))]))}
$('#groupUp').onclick=()=>stepGroup(-1);$('#groupDown').onclick=()=>stepGroup(1);
// The comparison is a separate, scrubbable replay of the same album.
const tileHeight=()=>list[0].el.getBoundingClientRect().height;
function stopPlayback(){cancelAnimationFrame(demo.frame);demo.frame=0}
function renderComparison(){
 if(!demo.policy||!list.length)return;
 const old=demo.policy===1,after=demo.scene===0;
 const dragging=demo.stage==='drag',amount=demo.amount;
 const slide=$('#menuSlide');slide.value=String(amount);
 setText('#slideValue',amount===0?'尚未滑动':amount===50?'上滑半张':amount===100?'上滑一张':`上滑 ${(amount/100).toFixed(2)} 张`);
 const first=list.find(c=>c.id===newestFirst[0]);
 const target=after||old?first:list.find(c=>c.visible&&!c.error&&fresh.has(c.id)&&c.el.querySelector('.ai-mark').getBoundingClientRect().bottom<=feed.getBoundingClientRect().bottom);
 const visible=target?.loaded&&(after?(old||(!demo.touched&&amount===0)):demo.stage==='hold');
 if(visible){
  if(!demo.tip){
   const el=document.createElement('div');el.id='bubble';el.className='replayBubble';
   el.innerHTML='有新的AI灵感修图成片'+icon('back','go');
   (old?phone:feed).append(el);demo.tip=el;
  }
  demo.tip.dataset.target=target.id;
  positionBubble(target,demo.tip,old);
 }else{demo.tip?.remove();demo.tip=null}
 const rect=demo.tip?.getBoundingClientRect();
 const overlaps=el=>{
  const r=el.getBoundingClientRect();
  return rect&&rect.bottom>r.top&&rect.top<r.bottom&&rect.right>r.left&&rect.left<r.right;
 };
 const tools=overlaps($('.device-tools')),nav=overlaps($('nav'));
 const warning=tools||nav;
 const result=$('.compareResult');result.classList.toggle('blocked',!!warning);
 let state='顶部菜单可见',reason='气泡指向第一排滑雪照片的 AI 角标。';
 if(tools){state='气泡遮住了工具栏';reason='气泡跟着滑雪照越过了相册上边界，挡住了顶部的工具图标。'}
 else if(nav){state='气泡遮住了分类栏';reason='气泡越过了照片区域的上边界，盖住了顶部分类栏。'}
 else if(!after&&demo.stage!=='hold'){state=dragging?'滑动中，暂不显示气泡':'准备上滑';reason='照片停下后，再看气泡放在哪里。'}
 else if(after&&!old&&(demo.touched||amount>0)){state='气泡已收起，菜单可见';reason='触碰相册时立即收起，本次滑动结束后不再弹出。'}
 else if(visible&&!old&&demo.tip.classList.contains('below')){state='气泡移到角标下方';reason='上方空间不够，箭头向上指向原图，分类栏保持可见。'}
 else if(visible&&!old&&target!==first){state='气泡指向下一张新增成片';reason='滑雪照露出不足一半，停下后重新选择可见的最新成片。'}
 else if(!target){state='没有可提示的新增成片';reason='继续滑动，停下后再检查。'}
 else if(!visible){state='正在加载照片';reason='缩略图显示后再开始演示。'}
 setText('#menuResult',state);setText('#menuReason',reason);
}
function setDistance(amount,stage){
 demo.stage=stage;demo.amount=amount;demo.touched=false;
 feed.scrollTop=tileHeight()*amount/100;
 demo.expected=feed.scrollTop;
 inspect();
}
function seekMenu(value){
 stopPlayback();clearTimeout(stopTimer);
 setDistance(value,'hold');
}
function replayMenu(){
 stopPlayback();clearTimeout(stopTimer);
 setDistance(0,'ready');
 let start;
 const tick=now=>{
  if(!demo.policy)return;
  const first=list.find(c=>c.id===newestFirst[0]);
  if(!first?.loaded||document.hidden){start=undefined;demo.frame=requestAnimationFrame(tick);return}
  start??=now;
  const elapsed=now-start;
  const ease=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)};
  const end=demo.scene?50:106;
  const duration=demo.scene?1500:2720;
  if(elapsed>=duration||reduced.matches){demo.frame=0;setDistance(end,'hold');return}
  const y=demo.scene?50*ease((elapsed-400)/900):74*ease((elapsed-620)/1050)+32*ease((elapsed-2050)/670);
  if(y>0)setDistance(Math.round(y),'drag');
  demo.frame=requestAnimationFrame(tick);
 };
 demo.frame=requestAnimationFrame(tick);
}
function refreshPolicy(){
 const old=demo.policy===1;
 for(const b of $$('#menuPolicy button'))b.setAttribute('aria-pressed',+b.dataset.policy===demo.policy);
 for(const b of $$('#menuScenario button'))b.setAttribute('aria-pressed',+b.dataset.scene===demo.scene);
 setText('#toggleMenu',old?'切换至优化方案':'切换至现状模拟');
 setText('#policyCopy',demo.scene?(old?'停下后，气泡固定显示在最新照片的角标上方。':'停下后先检查位置。角标上方放不下时，气泡放在下方。'):(old?'气泡跟着滑雪照向上移动，可以越过照片区域。':'手指一碰相册就收起气泡，滑动结束后不再弹出。'));
 const url=new URL(location.href);
 if(location.protocol!=='file:'){
  if(demo.policy){url.searchParams.set('menu',demo.policy);url.searchParams.set('scene',demo.scene)}
  else{url.searchParams.delete('menu');url.searchParams.delete('scene')}
  history.replaceState(null,'',url);
 }
}
function switchPolicy(policy){
 demo.policy=policy;demo.tip?.remove();demo.tip=null;
 refreshPolicy();renderComparison();
}
function openComparison(policy=1,scene=0){
 hidePanel();pauseTimeout();clearTimeout(stopTimer);clearWindow();clearAnchorWait();
 bubble?.remove();bubble=null;phase='dismissed';detail.hidden=true;interruptAll();
 demo.policy=policy;demo.scene=scene;demo.amount=0;demo.expected=0;demo.touched=false;
 document.body.classList.add('comparing');$('#menuCompare').hidden=false;
 view='all';reverse=false;cols=3;selecting=false;feed.classList.remove('by-date','selecting');
 $$('#switchView button').forEach((b,i)=>b.setAttribute('aria-pressed',i===0));
 build(0);refreshPolicy();replayMenu();
 window.scrollTo(0,0);
}
function exitComparison(){
 stopPlayback();clearTimeout(stopTimer);demo.tip?.remove();demo.tip=null;demo.policy=0;
 document.body.classList.remove('comparing');$('#menuCompare').hidden=true;refreshPolicy();restart();
}
$$('.openCompare').forEach(b=>b.onclick=()=>openComparison());
$('#exitCompare').onclick=exitComparison;
$('#replayMenu').onclick=replayMenu;
$('#toggleMenu').onclick=()=>switchPolicy(3-demo.policy);
$$('#menuPolicy button').forEach(b=>b.onclick=()=>switchPolicy(+b.dataset.policy));
$$('#menuScenario button').forEach(b=>b.onclick=()=>{demo.scene=+b.dataset.scene;refreshPolicy();replayMenu()});
$('#menuSlide').oninput=e=>seekMenu(+e.target.value);
$$('#slideLabels button').forEach(b=>b.onclick=()=>seekMenu(+b.dataset.y));
document.addEventListener('keydown',e=>{if(demo.policy&&e.key==='Escape')exitComparison()});
phone.addEventListener('click',e=>{
 if(!demo.policy)return;
 e.stopImmediatePropagation();
 if(e.target.closest('nav,header,footer,#switchView')&&!suppressClick){
  const button=e.target.closest('button');
  exitComparison();button?.click();
 }
},true);
phone.addEventListener('pointerdown',()=>{
 if(!demo.policy)return;
 stopPlayback();demo.touched=true;renderComparison();
},true);
$('#locate').onclick=latestPhoto;
$('#settings').onclick=showPanel;$('#close').onclick=$('#shade').onclick=hidePanel;
for(const [k,prop] of Object.entries(controls))$$(`#${k} button`).forEach(b=>b.onclick=()=>{
 config[prop]=+b.dataset.value;if(k==='entry')config.position=0;shareSettings();restart(!['entry','placement','fastScroll'].includes(k));
});
$('#speed').onchange=()=>{config.speed=+$('#speed').value;shareSettings();restart(true)};
$('#replay').onclick=$('#again').onclick=()=>{hidePanel();restart()};
$('#backBtn').onclick=closePhoto;$('#nextPhoto').onclick=()=>openPhoto(selected+1);$('#prevPhoto').onclick=()=>openPhoto(selected-1);
$('#like').onclick=()=>{const c=list[selected];if(favorites.has(c.id)){favorites.delete(c.id)}else{favorites.add(c.id)}$('#like').classList.toggle('active',favorites.has(c.id))};
let swipeX;$('.large').onpointerdown=e=>{swipeX=e.clientX};$('.large').onpointerup=e=>{if(swipeX==null)return;const d=e.clientX-swipeX;swipeX=null;if(Math.abs(d)>48)openPhoto(selected+(d>0?-1:1))};
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(!$('#shade').hidden)hidePanel();else if(!detail.hidden)closePhoto();else dismiss()}if(!detail.hidden&&e.key==='ArrowLeft')openPhoto(selected-1);if(!detail.hidden&&e.key==='ArrowRight')openPhoto(selected+1)});
for(let i=0;i<8;i++){
 const b=document.createElement('button');b.title=`第 ${i+1} 组 · ${names[i]}`;b.setAttribute('aria-label',b.title);b.innerHTML=`<img alt="" draggable="false" src="${src(i*12+[1,0,2,2,0,2,0,1][i])}">`;b.onclick=()=>jumpGroup(i);$('#strip').append(b);
}
document.addEventListener('visibilitychange',()=>{if(document.hidden){pauseTimeout();interruptAll()}else{startLanding();inspect();armTimeout()}});mobile.addEventListener('change',()=>{hidePanel();placeComparison()});
placeComparison();
for(const b of $$('#modes button'))b.onclick=()=>{
 mode=b.dataset.mode;
 shareSettings();
 restart(true);
};
if(['1','2'].includes(params.get('menu')))openComparison(+params.get('menu'),Number(params.get('scene')==='1'));
else restart();
new ResizeObserver(()=>{if(demo.policy)setDistance(demo.amount,demo.stage);else inspect()}).observe(feed);texture.decode().then(()=>{ready=true;inspect()}).catch(()=>toast('扫光素材未加载，请检查资源目录'));
