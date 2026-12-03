// Cloudflare Pages preview: fail closed until the migrated backend is connected.
export function onRequest() {
  return Response.json({success:false,message:'MABAR sedang dalam mode preview. Database dan fitur akun belum diaktifkan.'},{status:503,headers:{'Cache-Control':'no-store'}});
}
