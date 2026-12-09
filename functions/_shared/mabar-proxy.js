// Same-origin Pages proxy. The Supabase function validates MABAR sessions and ownership.
export async function proxyMabar({request,env}){
 const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
 const unavailable=()=>Response.json({success:false,status:'unavailable',database:'unavailable',mode:'unavailable',message:'Backend MABAR belum tersedia. Coba lagi sebentar.'},{status:503,headers});
 const incoming=new URL(request.url);
 const productionUrl='https://phxcpslspoybulpqftmd.supabase.co';
 // Never forward a Pages preview to the production database, even if bindings are inherited.
 const production=incoming.hostname==='mabar-7sx.pages.dev';
 const base=production?env.SUPABASE_URL:env.MABAR_PREVIEW_SUPABASE_URL;
 const key=production?env.SUPABASE_PUBLISHABLE_KEY:env.MABAR_PREVIEW_PUBLISHABLE_KEY;
 if(!key||typeof base!=='string'||!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(base)||(production?base!==productionUrl:base===productionUrl))return unavailable();
 const target=new URL(base+'/functions/v1/mabar-api'+incoming.pathname);
 target.search=incoming.search;
 const outgoing=new Headers({apikey:key});
 const type=request.headers.get('Content-Type');
 const auth=request.headers.get('Authorization');
 if(type)outgoing.set('Content-Type',type);
 if(auth&&auth.startsWith('Bearer ')&&auth.length<=2055)outgoing.set('x-mabar-session',auth);
 const size=request.headers.get('Content-Length');
 if(size&&Number(size)>27*1024*1024)return Response.json({success:false,message:'Ukuran permintaan terlalu besar.'},{status:413,headers});
 try{
  const response=await fetch(target,{method:request.method,headers:outgoing,body:['GET','HEAD'].includes(request.method)?undefined:request.body,redirect:'manual'});
  if(response.status>=300&&response.status<400)return unavailable();
  const contentType=response.headers.get('Content-Type');
  const resultHeaders=new Headers(headers);
  if(contentType)resultHeaders.set('Content-Type',contentType);
  // Never forward Set-Cookie or an upstream redirect.
  return new Response(response.body,{status:response.status,headers:resultHeaders});
 }catch(_){return unavailable();}
}
