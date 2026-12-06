import {test} from 'node:test';import assert from 'node:assert/strict';import {spawn} from 'node:child_process';import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {randomUUID} from 'node:crypto';import {makeSlots} from './core.mjs';
test('two separate members share a poll; edits protected and data persists',async()=>{
const dir=mkdtempSync(join(tmpdir(),'schedular-'));let proc,host;
async function start(){proc=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'0',DATA_DIR:dir},stdio:['ignore','pipe','pipe']});await new Promise((resolve,reject)=>{proc.stdout.on('data',x=>{const m=String(x).match(/port (\d+)/);if(m){host='http://localhost:'+m[1];resolve()}});proc.on('error',reject);proc.on('exit',()=>reject(Error('server stopped')))});}
async function stop(){if(proc&&!proc.killed){await new Promise(r=>{proc.once('exit',r);proc.kill()})}}
const req=async(path,method='GET',data)=>fetch(host+path,{method,headers:{'Content-Type':'application/json'},...(data?{body:JSON.stringify(data)}:{})});
try{await start();const id=randomUUID(),rows=makeSlots('2026-12-06','2026-12-07','09:00','UTC'),poll={id,title:'Test',zone:'UTC',rows,duration:2};assert.equal((await req('/api/polls','POST',poll)).status,201);
const path='/api/polls/'+id,first={id:randomUUID(),token:randomUUID(),name:'Nova',slots:rows[0].slice(0,3)},second={id:randomUUID(),token:randomUUID(),name:'Octo',slots:rows[0].slice(1,4)};
assert.equal((await req(path+'/responses','PUT',first)).status,200);assert.equal((await req(path+'/responses','PUT',second)).status,200);
assert.equal((await req(path+'/responses','PUT',{...first,token:randomUUID(),name:'Impostor'})).status,403);
assert.equal((await req(path+'/responses','PUT',{...first,slots:[123]})).status,400);
assert.equal((await req(path+'/responses','PUT',{...first,slots:rows[0].slice(1,3)})).status,200);
await stop();await start();const saved=await(await req(path)).json();assert.equal(saved.responses.length,2);assert.deepEqual(saved.responses[0].slots,rows[0].slice(1,3));assert.ok(!('token' in saved.responses[0]));assert.equal((await req('/api/polls/'+randomUUID())).status,404);assert.equal((await req('/')).status,200);
}finally{await stop();rmSync(dir,{recursive:true,force:true})}
});
