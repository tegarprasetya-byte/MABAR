import postgres from 'npm:postgres@3.4.7';
import * as crypto from 'node:crypto';
import { loadModules, routeGroups } from './modules.js';
import { makeDb } from './database.js';
import { makeStorage, parseBody } from './storage.js';

const get = name => Deno.env.get(name) || '';
const connectionString = get('SUPABASE_DB_URL');
const sql = connectionString ? postgres(connectionString,{prepare:false,max:2,idle_timeout:10,connect_timeout:6}) : null;
const allowedConfig=['BREVO_API_KEY','RESET_SENDER_EMAIL','MABAR_BANK_NAME','MABAR_BANK_ACCOUNT','MABAR_QRIS_IMAGE_URL'];
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const error=(status,message)=>Object.assign(Error(message),{status});
function secretStorageKey(){
 try { const keys=JSON.parse(get('SUPABASE_SECRET_KEYS')||'{}'); if(keys.default)return keys.default; } catch(_){}
 return get('SUPABASE_SERVICE_ROLE_KEY');
}
function makeResponse(){
 const headers=new Headers({'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
 return {statusCode:200,response:null,
  status(code){this.statusCode=code;return this},
  set(key,value){headers.set(key,value);return this},
  json(value){this.response=Response.json(value,{status:this.statusCode,headers});return this.response},
  sendStatus(code){return this.status(code).json({success:false,message:code===404?'Tidak ditemukan.':'Permintaan gagal.'})},
  file(upstream,privateFile){const type=upstream.headers.get('content-type')||'';if(!/^image\/(jpeg|png|webp)(;|$)/i.test(type))throw error(404,'File tidak tersedia.');headers.set('Content-Type',type);headers.set('Cache-Control',privateFile?'private, no-store':'public, max-age=60');this.response=new Response(upstream.body,{status:200,headers});return this.response;}
 };
}
function match(pattern,actual){
 const a=pattern.split('/').filter(Boolean),b=actual.split('/').filter(Boolean);
 if(a.length!==b.length)return null;
 const params=Object.create(null);
 for(let i=0;i<a.length;i++){
  if(a[i].startsWith(':')){
   if(!/^[a-zA-Z0-9_.-]{1,100}$/.test(b[i]))return null;
   params[a[i].slice(1)]=b[i];
  }else if(a[i]!==b[i])return null;
 }
 return params;
}
async function runSteps(handlers,req,res){
 for(const fn of handlers){
  let advance=false;
  await fn(req,res,err=>{if(err)throw err;advance=true});
  if(res.response)return false;
  if(!advance)throw Error('Handler did not produce a response');
 }
 return true;
}
async function takeLimit(db,bucket,max){
 const [rows]=await db.query("INSERT INTO request_limits(bucket,hits,expires_at) VALUES (?,1,NOW()+INTERVAL '10 minutes') ON CONFLICT(bucket) DO UPDATE SET hits=CASE WHEN request_limits.expires_at<=NOW() THEN 1 ELSE request_limits.hits+1 END,expires_at=CASE WHEN request_limits.expires_at<=NOW() THEN NOW()+INTERVAL '10 minutes' ELSE request_limits.expires_at END RETURNING hits",[bucket]);
 return Number(rows[0].hits)<=max;
}
async function limitPublicAuth(db,secret,path,body){
 const id=String(typeof body.username==='string'?body.username:typeof body.email==='string'?body.email:'invalid').trim().toLowerCase().slice(0,254);
 const route=path.endsWith('/register')?'register':path.endsWith('/login')?'login':path.endsWith('/request')?'otp-request':'otp-reset';
 const max={register:5,login:12,'otp-request':5,'otp-reset':12}[route];
 // Global bucket prevents unbounded per-identifier rows and mass resource abuse.
 if(!await takeLimit(db,'global:'+route,route==='register'?80:600))return false;
 const digest=crypto.createHmac('sha256',secret).update(route+'\0'+id).digest('hex');
 return takeLimit(db,'id:'+digest,max);
}
async function health(){
 if(!sql)return json({status:'unavailable',database:'unconfigured'},503);
 try{
  const [r]=await sql`SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema='mabar' AND table_name IN ('users','products','orders','barters','pembayaran','pembayaran_transfer_bank','pembayaran_ewallet_qris','informasi_cod','conversations','messages','reports','report_evidence','platform_fee_history','notifications','password_reset_codes','runtime_secrets','request_limits','product_moderation_history')`;
  return json({status:r.n===18?'ok':'unavailable',database:r.n===18?'connected':'incomplete',mode:'application'},r.n===18?200:503);
 }catch(_){return json({status:'unavailable',database:'unavailable'},503)}
}
Deno.serve(async request=>{
 const url=new URL(request.url);
 const path=url.pathname.replace(/^\/(?:functions\/v1\/)?mabar-api(?=\/|$)/,'').replace(/\/+$/,'')||'/';
 if(path==='/health'&&request.method==='GET')return health();
 if(!sql)return json({success:false,message:'Database belum dikonfigurasi.'},503);
 if(!['GET','POST','PUT','PATCH','DELETE'].includes(request.method))return json({success:false,message:'Metode tidak didukung.'},405);
 if(!path.startsWith('/api/')&&!path.startsWith('/uploads/'))return json({success:false,message:'Endpoint tidak ditemukan.'},404);
 const key=secretStorageKey();
 if(!key||!get('SUPABASE_URL'))return json({success:false,message:'Penyimpanan belum dikonfigurasi.'},503);
 const storage=makeStorage({url:get('SUPABASE_URL'),key});
 let result;
 try{
  result=await sql.begin(async tx=>{
   await tx.unsafe("SET LOCAL search_path TO mabar, pg_catalog");
   await tx.unsafe("SET LOCAL statement_timeout TO '10s'");
   const db=makeDb(tx);
   const [secrets]=await db.query('SELECT auth_secret FROM runtime_secrets WHERE id=1');
   if(!secrets[0]||secrets[0].auth_secret.length<32)throw error(503,'Autentikasi belum dikonfigurasi.');
   const authSecret=secrets[0].auth_secret;
   const environment={...Object.fromEntries(allowedConfig.map(k=>[k,get(k)])),MABAR_PAYMENT_MODE:'simulation'};
   const load=loadModules({db,storage,authSecret,environment});
   const {requireAuth,requireAdmin}=load('middleware/authGuard');
   const req={headers:{authorization:request.headers.get('x-mabar-session')||''},params:{},query:Object.fromEntries(url.searchParams),body:{},filesInput:[]};
   const res=makeResponse();
   if(path.startsWith('/uploads/')){
    if(request.method!=='GET')return json({success:false,message:'Metode tidak didukung.'},405);
    const params=match('/uploads/:filename',path);
    if(!params)return json({success:false,message:'File tidak ditemukan.'},404);
    req.params=params;
    await load('controllers/uploadAccessController').accessUpload(req,res,err=>{if(err)throw err});
    return res.response||json({success:false,message:'File tidak tersedia.'},404);
   }
   let chosen=null,group=null;
   for(const [prefix,name] of routeGroups){
    for(const route of load('routes/'+name).routes){
     const params=match('/api/'+prefix+(route.pattern==='/'?'':route.pattern),path);
     if(params&&route.method===request.method){chosen=route;group=prefix;req.params=params;break;}
    }
    if(chosen)break;
   }
   if(!chosen)return json({success:false,message:'Endpoint tidak ditemukan.'},404);
   if(group!=='auth' && !await runSteps([requireAuth,...(group==='admin'?[requireAdmin]:[])],req,res))return res.response;
   await parseBody(request,req);
   if(group==='auth'&&request.method==='POST'){
    if(!await limitPublicAuth(db,authSecret,path,req.body))return json({success:false,message:'Terlalu banyak percobaan. Coba lagi setelah 10 menit.'},429);
   }
   // Existing controller state checks are serialized for marketplace writes.
   if(request.method!=='GET'&&['products','orders','barters','reports','admin'].includes(group))await tx.unsafe('SELECT pg_advisory_xact_lock(184391)');
   await runSteps(chosen.handlers,req,res);
   return res.response||json({success:false,message:'Respons tidak tersedia.'},500);
  });
 }catch(err){
  const code=err?.code;
  const status=Number.isInteger(err?.status)&&err.status>=400&&err.status<=599?err.status:code==='23505'?409:code==='23503'?409:500;
  if(status>=500)console.error('MABAR request failed',typeof code==='string'&&/^[a-zA-Z0-9_]+$/.test(code)?code:'runtime');
  result=json({success:false,message:status===409?'Data sudah ada atau status telah berubah.':status<500?String(err.message||'Permintaan tidak valid.'):status===503?'Layanan belum tersedia.':'Terjadi kesalahan pada server. Coba lagi.'},status);
 }
 await storage.cleanup(result.ok);
 return result;
});
