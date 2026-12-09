const MAX_FILE=5*1024*1024, MAX_REQUEST=27*1024*1024;
const fail=(status,message)=>Object.assign(Error(message),{status});
const allowed={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'};
function actualType(bytes){
 if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'image/jpeg';
 if(bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71&&bytes[4]===13&&bytes[5]===10&&bytes[6]===26&&bytes[7]===10)return 'image/png';
 if(String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP')return 'image/webp';
 return '';
}
export async function parseBody(request,req){
 req.body=Object.create(null);req.filesInput=[];
 if(['GET','HEAD','DELETE'].includes(request.method)||!request.body)return;
 const type=request.headers.get('content-type')||'';
 const limit=type.includes('multipart/form-data')?MAX_REQUEST:65536;
 if(Number(request.headers.get('content-length')||0)>limit)throw fail(413,'Ukuran permintaan terlalu besar.');
 const reader=request.body.getReader();let total=0;const chunks=[];
 while(true){const {value,done}=await reader.read();if(done)break;total+=value.byteLength;if(total>limit){await reader.cancel();throw fail(413,'Ukuran permintaan terlalu besar.');}chunks.push(value);}
 const data=new Uint8Array(total);let offset=0;for(const c of chunks){data.set(c,offset);offset+=c.byteLength;}
 if(total===0)return;
 try{
  if(type.includes('multipart/form-data')){
   const form=await new Response(data,{headers:{'Content-Type':type}}).formData();
   for(const [k,v] of form){if(typeof v==='string'){if(v.length>10000)throw fail(400,'Data terlalu panjang.');req.body[k]=v;}else req.filesInput.push([k,v]);}
   if(req.filesInput.length>5)throw fail(400,'Maksimal 5 file.');
  }else if(type.includes('application/json')){
   const value=JSON.parse(new TextDecoder().decode(data));if(!value||Array.isArray(value)||typeof value!=='object')throw fail(400,'Data tidak valid.');
   req.body=value;
  }else if(type.includes('application/x-www-form-urlencoded')){
   for(const [k,v] of new URLSearchParams(new TextDecoder().decode(data)))req.body[k]=v;
  }else throw fail(415,'Format permintaan tidak didukung.');
 }catch(e){if(e.status)throw e;throw fail(400,'Data permintaan tidak valid.');}
}
export function makeStorage({url,key}){
 const base=url+'/storage/v1/object/';
 const headers={apikey:key,...(key.startsWith('eyJ')?{Authorization:'Bearer '+key}:{})};
 const fresh=new Set(),discard=new Set(),replacedProfiles=new Set();
 async function upload(field,file){
  if(file.size<=0||file.size>MAX_FILE)throw fail(400,'Ukuran file maksimal 5 MB.');
  const bytes=new Uint8Array(await file.arrayBuffer());
  const type=actualType(bytes);
  if(!type||file.type!==type)throw fail(400,'Format gambar harus JPG, PNG, atau WEBP.');
  const prefix={ktm:'ktm',foto:'produk',buktiBayar:'bukti',bukti:'report',fotoProfil:'profile'}[field];
  if(!prefix)throw fail(400,'Jenis file tidak valid.');
  const filename=prefix+'-'+crypto.randomUUID()+'.'+allowed[type];
  const r=await fetch(base+'mabar-private/'+filename,{method:'POST',headers:{...headers,'Content-Type':type,'x-upsert':'false'},body:bytes,signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw fail(503,'Penyimpanan file belum tersedia.');
  fresh.add(filename);return {filename,mimetype:type,size:bytes.length};
 }
 function middleware(field,many,max=1){return async (req,res,next)=>{
  if(req.filesInput.some(([k])=>k!==field)||req.filesInput.length>max)throw fail(400,'Jumlah atau jenis file tidak valid.');
  const files=[];for(const [k,v] of req.filesInput)files.push(await upload(k,v));
  if(many)req.files=files;else req.file=files[0];next();
 };}
 return {
  middleware:{single:field=>middleware(field,false),array:(field,max)=>middleware(field,true,max)},
  markDiscard(path){const file=String(path||'').split('/').pop();if(fresh.has(file))discard.add(file);},
  markReplacedProfile(path){const file=String(path||'').split('/').pop();if(/^profile-[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/i.test(file))replacedProfiles.add(file);},
  async download(file){const r=await fetch(base+'authenticated/mabar-private/'+encodeURIComponent(file),{headers,signal:AbortSignal.timeout(10000)});if(!r.ok)throw fail(r.status===404?404:503,'File tidak tersedia.');return r;},
  async cleanup(success){
   const names=[...new Set([...fresh].filter(f=>!success||discard.has(f)).concat(success?[...replacedProfiles]:[]))];
   if(!names.length)return;
   try{await fetch(base+'mabar-private',{method:'DELETE',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({prefixes:names}),signal:AbortSignal.timeout(5000)});}catch(_){}
  }
 };
}
