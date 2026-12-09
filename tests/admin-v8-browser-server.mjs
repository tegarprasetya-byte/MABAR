// Local-only browser test server. PostgreSQL is real; object storage is isolated in memory.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { randomBytes, scryptSync } from 'node:crypto';
import postgres from 'postgres';
const url=process.env.MABAR_TEST_DATABASE_URL;
if(!url||new URL(url).hostname!=='127.0.0.1'||!new URL(url).pathname.endsWith('_browser'))throw Error('Browser suite requires disposable localhost database.');
const sql=postgres(url,{prepare:false,max:1});
const password=process.env.MABAR_BROWSER_PASSWORD;
if(!password||password.length<16)throw Error('Use a generated ephemeral test password.');
const salt=randomBytes(16).toString('hex'),hash='scrypt$'+salt+'$'+scryptSync(password,salt,64).toString('hex');
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jP/0AAAAASUVORK5CYII=','base64');
const files=new Map([['ktm-test.png',png],['report-test.png',png],['product-test.png',png],['product-new-test.png',png]]);
await sql.begin(async t=>{
 await t.unsafe("SET LOCAL search_path TO mabar,pg_catalog");
 for(const [id,nama,npm,email,role,status,ktm] of [[901,'Admin Uji','901','admin@example.test','admin','verified',null],[902,'Pelapor Uji','902','reporter@example.test','user','verified',null],[903,'Penjual Uji','903','seller@example.test','user','verified',null],[904,'KTM Menunggu','904','pending@example.test','user','pending','/uploads/ktm-test.png'],[905,'KTM Ditolak Uji','905','reject@example.test','user','pending','/uploads/ktm-test.png']]){
  await t.unsafe('INSERT INTO users(id,nama,npm,email,password_hash,role,status,ktm_path,created_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,NOW())',[id,nama,npm,email,hash,role,status,ktm]);
 }
 await t.unsafe("INSERT INTO products(id,user_id,nama,kategori,harga,kondisi,deskripsi,foto,status,created_at) VALUES ('p-new',903,'Buku Baru Uji','Buku',10000,'Bekas','Produk pengujian','/uploads/product-new-test.png','Baru',NOW()),('p-live',903,'Buku Aktif Uji','Buku',12000,'Bekas','Produk pengujian','/uploads/product-test.png','Aktif',NOW())");
 await t.unsafe("INSERT INTO reports(id,reporter_id,reported_user_id,product_id,source,jenis,deskripsi,created_at) VALUES ('r-valid',902,903,'p-live','Produk','Kendala COD','Deskripsi pengujian valid',NOW()),('r-invalid',902,903,'p-live','Produk','Dugaan Penipuan','Deskripsi pengujian tidak valid',NOW())");
 await t.unsafe("INSERT INTO report_evidence(report_id,path) VALUES ('r-valid','/uploads/report-test.png')");
});await sql.end();
const root=resolve('public');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.webp':'image/webp'};
http.createServer(async(req,res)=>{
 try{
  const u=new URL(req.url,'http://127.0.0.1:4173');
  if(u.pathname.startsWith('/storage/v1/object/')){
   const name=u.pathname.split('/').pop();
   if(req.method==='GET'&&files.has(name)){res.writeHead(200,{'Content-Type':'image/png'});res.end(files.get(name));return;}
   if(req.method==='POST'){const parts=[];for await(const c of req)parts.push(c);files.set(name,Buffer.concat(parts));res.writeHead(200);res.end('{}');return;}
   if(req.method==='DELETE'){res.writeHead(200);res.end('{}');return;}
   res.writeHead(404);res.end('{}');return;
  }
  if(u.pathname==='/health'||u.pathname.startsWith('/api/')||u.pathname.startsWith('/uploads/')){
   const headers={};if(req.headers.authorization)headers['x-mabar-session']=req.headers.authorization;if(req.headers['content-type'])headers['content-type']=req.headers['content-type'];
   const chunks=[];for await(const c of req)chunks.push(c);
   const response=await fetch('http://127.0.0.1:8000/functions/v1/mabar-api'+u.pathname+u.search,{method:req.method,headers,body:['GET','HEAD'].includes(req.method)?undefined:Buffer.concat(chunks)});
   res.writeHead(response.status,{'Content-Type':response.headers.get('content-type')||'application/json','Cache-Control':'no-store'});res.end(Buffer.from(await response.arrayBuffer()));return;
  }
  let path=resolve(root,'.'+decodeURIComponent(u.pathname==='/'?'/login.html':u.pathname));if(path===root)path=resolve(root,'login.html');if(!path.startsWith(root+sep)){res.writeHead(403);res.end();return;}
  if(!extname(path))path+='.html';
  const body=await readFile(path);res.writeHead(200,{'Content-Type':mime[extname(path)]||'application/octet-stream'});res.end(body);
 }catch(e){res.writeHead(404);res.end('Not available');}
}).listen(4173,'127.0.0.1',()=>console.log('Isolated browser server ready'));
