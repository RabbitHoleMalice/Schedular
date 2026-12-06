import http from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {mkdirSync,readFileSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const base=dirname(fileURLToPath(import.meta.url)),dataDir=process.env.DATA_DIR||join(base,'data');mkdirSync(dataDir,{recursive:true});
const db=new DatabaseSync(join(dataDir,'schedular.sqlite'));db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; CREATE TABLE IF NOT EXISTS polls(id TEXT PRIMARY KEY,payload TEXT NOT NULL); CREATE TABLE IF NOT EXISTS responses(poll_id TEXT NOT NULL REFERENCES polls(id), id TEXT NOT NULL, token TEXT NOT NULL, name TEXT NOT NULL, slots TEXT NOT NULL, PRIMARY KEY(poll_id,id));');
const uuid=s=>typeof s==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(s);
const fail=(msg,status=400)=>Object.assign(Error(msg),{status});
const json=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data))};
async function body(req){let buf='';for await(const chunk of req){buf+=chunk;if(buf.length>100000)throw fail('Request too large.',413)}try{return JSON.parse(buf)}catch{throw fail('Invalid JSON.')}}
const files={'/':'index.html','/index.html':'index.html','/style.css':'style.css','/voodoo-veve.webp':'voodoo-veve.webp','/app.mjs':'app.mjs','/api.mjs':'api.mjs','/config.mjs':'config.mjs','/core.mjs':'core.mjs'};
function text(v,n){return typeof v==='string'&&v.trim().length>0&&v.trim().length<=n;}
function validPoll(p){if(!uuid(p.id)||!text(p.title,100)||!text(p.zone,100)||![1,2,3,4,6].includes(p.duration)||!Array.isArray(p.rows)||p.rows.length<1||p.rows.length>14)throw fail('Invalid poll.');try{new Intl.DateTimeFormat('en',{timeZone:p.zone})}catch{throw fail('Invalid timezone.')}for(const row of p.rows){if(!Array.isArray(row)||row.length!==24||!row.every((s,i)=>Number.isSafeInteger(s)&&s>=0&&s<=4102444800000&&(i===0||s===row[i-1]+1800000)))throw fail('Invalid time slots.');}}
const server=http.createServer(async(req,res)=>{
 try{const path=new URL(req.url,'http://localhost').pathname;
 if(req.method==='GET'&&files[path]){const f=files[path];res.writeHead(200,{'Content-Type':f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.webp')?'image/webp':'text/javascript; charset=utf-8','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"});res.end(readFileSync(join(base,f)));return;}
 if(path==='/api/polls'&&req.method==='POST'){const p=await body(req);validPoll(p);db.prepare('INSERT INTO polls VALUES(?,?)').run(p.id,JSON.stringify({id:p.id,title:p.title.trim(),zone:p.zone,rows:p.rows,duration:p.duration}));return json(res,201,{id:p.id});}
 const match=path.match(/^\/api\/polls\/([0-9a-f-]+)(\/responses)?$/i);if(!match||!uuid(match[1]))throw fail('Not found.',404);
 const id=match[1],found=db.prepare('SELECT payload FROM polls WHERE id=?').get(id);if(!found)throw fail('Poll not found. Check your invite link.',404);const poll=JSON.parse(found.payload);
 if(req.method==='GET'&&!match[2]){const responses=db.prepare('SELECT id,name,slots FROM responses WHERE poll_id=? ORDER BY rowid').all(id).map(r=>({...r,slots:JSON.parse(r.slots)}));return json(res,200,{poll,responses});}
 if(req.method==='PUT'&&match[2]){const r=await body(req),valid=new Set(poll.rows.flat());if(!uuid(r.id)||!uuid(r.token)||!text(r.name,80)||!Array.isArray(r.slots)||r.slots.length>valid.size||!r.slots.every(s=>valid.has(s)))throw fail('Invalid response.');const prior=db.prepare('SELECT token FROM responses WHERE poll_id=? AND id=?').get(id,r.id);if(prior&&prior.token!==r.token)throw fail('This response belongs to another device.',403);if(!prior&&db.prepare('SELECT count(*) n FROM responses WHERE poll_id=?').get(id).n>=200)throw fail('Poll participant limit reached.',409);db.prepare('INSERT INTO responses VALUES(?,?,?,?,?) ON CONFLICT(poll_id,id) DO UPDATE SET name=excluded.name,slots=excluded.slots').run(id,r.id,r.token,r.name.trim(),JSON.stringify([...new Set(r.slots)]));return json(res,200,{ok:true});}
 throw fail('Not found.',404);
 }catch(err){json(res,err.status||500,{error:err.status?err.message:'Server error. Try again.'});}
});
server.listen(Number(process.env.PORT||3000),process.env.HOST||'0.0.0.0',()=>console.log('Schedular listening on port '+server.address().port));
