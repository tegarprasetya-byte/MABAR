export function onRequest() { return Response.json({status:'ok',mode:'preview'},{headers:{'Cache-Control':'no-store'}}); }
