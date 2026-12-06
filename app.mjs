import {makeSlots,rankWindows,formatSlot,step} from './core.mjs';
import {createPoll,getPoll,saveResponse} from './api.mjs';
const $=s=>document.querySelector(s), el=(tag,text,cls)=>{let a=document.createElement(tag);if(text!==undefined)a.textContent=text;if(cls)a.className=cls;return a;};
const defaultZone=Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC';
const zones=[...new Set([defaultZone,'UTC',...(Intl.supportedValuesOf?.('timeZone')||['America/New_York','America/Chicago','America/Denver','America/Los_Angeles','Europe/London','Europe/Paris','Asia/Tokyo','Australia/Sydney'])])].sort();
const popularZones={'America/New_York':'Eastern (New York)','America/Chicago':'Central (Chicago)','America/Denver':'Mountain (Denver)','America/Los_Angeles':'Pacific (Los Angeles)','America/Phoenix':'Arizona (Phoenix)','America/Toronto':'Toronto','America/Jamaica':'Jamaica','America/Port-au-Prince':'Haiti (Port-au-Prince)','Europe/London':'United Kingdom (London)','Europe/Paris':'Central Europe (Paris)','Australia/Sydney':'Australia (Sydney)','UTC':'UTC (Universal Time)'};
for(const select of document.querySelectorAll('.zone')){
 const common=el('optgroup');common.label='Common time zones';
 const detected=el('option','Your local time — '+(popularZones[defaultZone]||defaultZone.replaceAll('_',' ')));detected.value=defaultZone;common.append(detected);
 for(const [tz,label] of Object.entries(popularZones)){if(tz===defaultZone)continue;const option=el('option',label);option.value=tz;common.append(option)}
 select.append(common);const other=el('optgroup');other.label='All other time zones';for(const tz of zones){if(tz===defaultZone||tz in popularZones)continue;const option=el('option',tz.replaceAll('_',' '));option.value=tz;other.append(option)}select.append(other);select.value=defaultZone;
}
let zone=defaultZone,poll,responses=[],selected=new Set(),credential,dirty=false,drag=null,timer;
const SOURCE='jⒶ883rw0c|<';
const currentUrl=new URL(location.href);
const code=currentUrl.searchParams.get('meeting')||currentUrl.searchParams.get('poll');
if(code){currentUrl.searchParams.delete('poll');currentUrl.searchParams.set('meeting',code);currentUrl.searchParams.set('source',SOURCE)}
for(const key of ['source','utm_source'])if(currentUrl.searchParams.has(key))currentUrl.searchParams.set(key,SOURCE);
if(currentUrl.href!==location.href)history.replaceState(history.state,'',currentUrl.href);
function meetingUrl(id){const url=new URL(location.href);url.search='';url.searchParams.set('meeting',id);url.searchParams.set('source',SOURCE);return url.href;}
const validId=id=>/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id||'');
const uuid=()=>crypto.randomUUID();
const msg=(text='',error=false)=>{$('#message').textContent=text;$('#message').classList.toggle('error',error)};
const safe=fn=>async e=>{e?.preventDefault();try{await fn(e)}catch(err){msg(err.message.replace(/\b[Pp]oll(s)?\b/g,(word,plural)=>(word[0]==='P'?'Meeting':'meeting')+(plural?'s':'')),true)}};
function setBusy(button,busy){button.disabled=busy;button.setAttribute('aria-busy',String(busy))}
function dateLabel(ms){return new Intl.DateTimeFormat(undefined,{timeZone:zone,weekday:'short',month:'short',day:'numeric'}).format(ms)}
function interval(start,end){return formatSlot(start,zone)+' → '+formatSlot(end,zone,dateLabel(start)!==dateLabel(end))}
function updateSelection(){ $('#selected').textContent=selected.size+' half-hour slots selected'+(dirty?' · unsaved changes':'');}
function render(){
 $('#title').textContent=poll.title;$('#code').textContent='// '+poll.id.slice(0,8).toUpperCase();
 $('#subtitle').textContent=poll.duration*30+' min meeting · '+poll.rows.length+' candidate window'+(poll.rows.length===1?'':'s')+' · all times in '+zone.replaceAll('_',' ');
 $('#count').textContent=responses.length+' response'+(responses.length===1?'':'s');
 const grid=$('#grid'), inspected=$('#inspect').value;
 grid.replaceChildren();grid.classList.toggle('single',poll.rows.length===1);grid.style.gridTemplateColumns='repeat('+poll.rows.length+',minmax(132px,1fr))';
 for(const row of poll.rows){const start=dateLabel(row[0]),end=dateLabel(row.at(-1));grid.append(el('div',start+(start!==end?' → '+end:''),'datehead'));}
 const sets=responses.map(r=>({id:r.id,name:r.name,slots:new Set(r.slots)}));
 for(let i=0;i<24;i++)for(const row of poll.rows){
  const s=row[i],people=sets.filter(r=>r.slots.has(s)),n=people.length,btn=el('button',undefined,'slot');btn.type='button';btn.dataset.slot=s;
  const time=el('span',formatSlot(s,zone,false)),sub=el('small',n+'/'+responses.length+' available'+(i>0&&dateLabel(s)!==dateLabel(row[i-1])?' · '+dateLabel(s):''));
  btn.append(time,sub);btn.classList.toggle('mine',selected.has(s));btn.classList.toggle('inspected',!!inspected&&people.some(p=>p.id===inspected));btn.setAttribute('aria-pressed',String(selected.has(s)));
  const detail=interval(s,s+step)+' · '+(people.length?people.map(p=>p.name).join(', '):'Nobody available');btn.title=detail;btn.setAttribute('aria-label',detail);
  btn.style.setProperty('--heat',n?'hsl(158 52% '+(17+15*n/responses.length)+'%)':'#10201e');
  btn.addEventListener('focus',()=>$('#detail').textContent=detail);btn.addEventListener('pointerenter',()=>{ $('#detail').textContent=detail;if(drag!==null)paint(btn,drag); });
  let mousePainted=false;btn.addEventListener('pointerdown',e=>{mousePainted=e.pointerType==='mouse'&&e.button===0;if(mousePainted){drag=!selected.has(s);paint(btn,drag);e.preventDefault();}});
  btn.addEventListener('click',e=>{if(e.detail===0||!mousePainted){paint(btn,!selected.has(s));$('#detail').textContent=detail;}mousePainted=false;});
  grid.append(btn);
 }
 const best=$('#best');best.replaceChildren();
 const windows=rankWindows(poll.rows,responses,poll.duration);
 if(!responses.length){best.append(el('p','Waiting for the first response.','muted'));}
 else if(!windows[0]?.count){best.append(el('p','No participant has marked a full meeting window yet.','muted'));}
 else{for(const [i,w] of windows.filter(w=>w.count>0).slice(0,8).entries()){const line=el('div',undefined,'rank'),left=el('div');left.append(el('strong',(i+1)+'. '+interval(w.start,w.end)),el('small',w.names.join(', ')));line.append(left,el('span',w.count+'/'+responses.length+' available','chip'));best.append(line);}}
 const members=$('#members');members.replaceChildren();for(const r of responses)members.append(el('span',r.name+' · '+r.slots.length+' slots'+(r.id===credential.id?' (you)':''),'participant'));if(!responses.length)members.append(el('p','No responses yet.','muted'));
 const inspect=$('#inspect');inspect.replaceChildren(new Option('Everyone',''));for(const r of responses)inspect.append(new Option(r.name,r.id));inspect.value=responses.some(r=>r.id===inspected)?inspected:'';
 updateSelection();
}
function paint(btn,yes){const s=Number(btn.dataset.slot);if(yes)selected.add(s);else selected.delete(s);btn.classList.toggle('mine',yes);btn.setAttribute('aria-pressed',String(yes));dirty=true;updateSelection();}
window.addEventListener('pointerup',()=>drag=null);window.addEventListener('pointercancel',()=>drag=null);window.addEventListener('blur',()=>drag=null);
async function refresh(initial=false){const data=await getPoll(code);poll=data.poll;responses=data.responses;const mine=responses.find(x=>x.id===credential.id);if(initial&&mine){selected=new Set(mine.slots);$('#person').value=mine.name;}render();}
function credentialFor(id){
 const key='schedular:'+id;let c;try{c=JSON.parse(localStorage.getItem(key)||'null')}catch{}if(!c||!validId(c.id)||!validId(c.token)){c={id:uuid(),token:uuid()};try{localStorage.setItem(key,JSON.stringify(c))}catch{msg('This browser cannot store your edit key. You can still answer, but revisiting may require a new response.',true)}}return c;
}
if(code){if(!validId(code)){msg('Invalid meeting link.',true);$('#home').hidden=false;}else{credential=credentialFor(code);safe(async()=>{await refresh(true);$('#poll').hidden=false;timer=setInterval(()=>{if(!document.hidden&&drag===null&&!dirty&&document.activeElement?.dataset?.slot===undefined)refresh().catch(()=>{});},20000)})()}}
else{$('#home').hidden=false;}
const today=new Intl.DateTimeFormat('en-CA',{timeZone:defaultZone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const setup=$('#create'),first=setup.elements.first,last=setup.elements.last,more=$('#moreDates');
first.value=today;last.value=today;last.min=today;last.disabled=true;
function updateWindowHint(){try{const rows=makeSlots(first.value,first.value,setup.elements.start.value,setup.elements.zone.value);const a=rows[0][0],b=a+24*step;$('#windowHint').textContent='12-hour window: '+formatSlot(a,setup.elements.zone.value,false)+' to '+formatSlot(b,setup.elements.zone.value,false)+(new Intl.DateTimeFormat('en-CA',{timeZone:setup.elements.zone.value,dateStyle:'short'}).format(a)!==new Intl.DateTimeFormat('en-CA',{timeZone:setup.elements.zone.value,dateStyle:'short'}).format(b)?' (next day)':'')+'. Members select 30-minute slots.';}catch{$('#windowHint').textContent='Members select 30-minute slots within your 12-hour window.'}}
function syncDates(){last.min=first.value;if(!more.checked||last.value<first.value)last.value=first.value;updateWindowHint()}
more.addEventListener('change',()=>{$('#moreDatesPanel').hidden=!more.checked;last.disabled=!more.checked;syncDates()});
first.addEventListener('change',syncDates);setup.elements.start.addEventListener('change',updateWindowHint);setup.elements.zone.addEventListener('change',updateWindowHint);syncDates();
$('#create').addEventListener('submit',safe(async()=>{const form=$('#create'),data=Object.fromEntries(new FormData(form)),button=form.querySelector('button');setBusy(button,true);try{const rows=makeSlots(data.first,data.last||data.first,data.start,data.zone);const id=uuid();await createPoll({id,title:data.title.trim(),zone:data.zone,rows,duration:Number(data.duration)});location.href=meetingUrl(id);}finally{setBusy(button,false)}}));
$('#join').addEventListener('submit',safe(()=>{const raw=$('#join').elements.code.value.trim();let id=raw;try{const params=new URL(raw).searchParams;id=params.get('meeting')||params.get('poll')}catch{}if(!validId(id))throw Error('Enter a valid meeting link or code.');location.href=meetingUrl(id);}));
$('#displayZone').addEventListener('change',()=>{zone=$('#displayZone').value;render()});
$('#inspect').addEventListener('change',render);
$('#person').addEventListener('input',()=>{dirty=true;updateSelection()});
$('#clear').addEventListener('click',()=>{selected.clear();dirty=true;render()});
$('#share').addEventListener('click',safe(async()=>{const url=meetingUrl(code);try{await navigator.clipboard.writeText(url);msg('Invite link copied. Share it with your crew.')}catch{prompt('Copy your invite link:',url)}}));
$('#refresh').addEventListener('click',safe(async()=>{await refresh();msg('Responses refreshed.')}));
$('#save').addEventListener('click',safe(async()=>{const name=$('#person').value.trim();if(!name)throw Error('Enter your name or handle before saving.');const button=$('#save');setBusy(button,true);try{await saveResponse(code,{...credential,name,slots:[...selected].sort((a,b)=>a-b)},responses.some(r=>r.id===credential.id));dirty=false;await refresh();msg('Availability saved and visible to the group.')}finally{setBusy(button,false)}}));
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
