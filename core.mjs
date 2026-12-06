export const step=1800000;
const parts=(ms,zone)=>Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(ms).map(p=>[p.type,p.value]));
export function wallToUtc(date,time,zone){
 const wanted=Date.parse(date+'T'+time+':00Z');
 if(!Number.isFinite(wanted))throw Error('Invalid date or start time.');
 let guess=wanted;
 // Iterate offsets, then verify that the requested local time actually exists.
 for(let i=0;i<5;i++){const p=parts(guess,zone);const observed=Date.parse(p.year+'-'+p.month+'-'+p.day+'T'+p.hour+':'+p.minute+':00Z');if(observed===wanted)return guess;guess+=wanted-observed;}
 throw Error('This start time does not exist in the selected timezone (daylight saving transition). Choose another start time.');
}
export function makeSlots(first,last,start,zone){
 const startDate=Date.parse(first+'T00:00:00Z'),endDate=Date.parse(last+'T00:00:00Z');
 if(!Number.isFinite(startDate)||!Number.isFinite(endDate)||endDate<startDate||endDate-startDate>13*86400000)throw Error('Choose a valid date range of 1–14 days.');
 if(!/^([01]\d|2[0-3]):(00|30)$/.test(start))throw Error('Start time must be on the hour or half-hour.');
 const rows=[];
 for(let d=startDate;d<=endDate;d+=86400000){const date=new Date(d).toISOString().slice(0,10);const t=wallToUtc(date,start,zone);rows.push(Array.from({length:24},(_,i)=>t+i*step));}
 return rows;
}
export function rankWindows(rows,responses,length){
 const sets=responses.map(r=>({name:r.name,slots:new Set(r.slots)})),windows=[];
 for(const row of rows)for(let i=0;i+length<=row.length;i++){
  const slots=row.slice(i,i+length);const names=sets.filter(p=>slots.every(s=>p.slots.has(s))).map(p=>p.name);windows.push({start:slots[0],end:slots.at(-1)+step,names,count:names.length});
 }
 return windows.sort((a,b)=>b.count-a.count||a.start-b.start);
}
export function formatSlot(ms,zone,withDate=true){return new Intl.DateTimeFormat(undefined,{timeZone:zone,...(withDate?{weekday:'short',month:'short',day:'numeric'}:{}),hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(ms);}
