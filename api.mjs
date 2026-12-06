import {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY} from './config.mjs';
async function request(url,options={}) {
 const res=await fetch(url,options);
 let body;try{body=await res.json()}catch{}
 if(!res.ok)throw Error(body?.message||body?.error||'Request failed ('+res.status+').');
 return body;
}
const local=(path,method='GET',data)=>request('./api/'+path,{method,headers:{'Content-Type':'application/json'},...(data?{body:JSON.stringify(data)}:{})});
const remote=(path,pollId,method='GET',data,token)=>request(SUPABASE_URL+'/rest/v1/'+path,{method,headers:{apikey:SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json','x-client-info':'schedular/'+pollId+'/'+(token||''),Prefer:method==='PATCH'?'return=representation':'return=minimal'},...(data?{body:JSON.stringify(data)}:{})});
export async function createPoll(poll){
 if(!SUPABASE_URL)return local('polls','POST',poll);
 await remote('schedular_polls',poll.id,'POST',poll);return {id:poll.id};
}
export async function getPoll(id){
 if(!SUPABASE_URL)return local('polls/'+id);
 const [polls,responses]=await Promise.all([remote('schedular_polls?select=id,title,zone,rows,duration&id=eq.'+id,id),remote('schedular_responses?select=id,name,slots&poll_id=eq.'+id,id)]);
 if(!polls.length)throw Error('Poll not found. Check your invite link.');return {poll:polls[0],responses};
}
export async function saveResponse(pollId,response,existing){
 if(!SUPABASE_URL)return local('polls/'+pollId+'/responses','PUT',response);
 const {id,token,name,slots}=response;
 if(existing){const edited=await remote('schedular_responses?select=id&id=eq.'+id+'&poll_id=eq.'+pollId,pollId,'PATCH',{name,slots},token);if(!edited?.length)throw Error('Unable to edit this response. It may belong to another device.');return;}
 await remote('schedular_responses',pollId,'POST',{id,poll_id:pollId,edit_token:token,name,slots},token);
}
