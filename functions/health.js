// Probe only: business APIs remain disabled during migration.
export async function onRequest({env}) {
  let database = 'unconfigured';
  if (env.SUPABASE_URL && env.SUPABASE_PUBLISHABLE_KEY) {
    try {
      const res = await fetch(env.SUPABASE_URL + '/rest/v1/rpc/mabar_health', {
        method: 'POST',
        headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, 'Content-Type': 'application/json' },
        body: '{}',
        signal: AbortSignal.timeout(5000)
      });
      database = res.ok && (await res.json()) === true ? 'connected' : 'unavailable';
    } catch (_) { database = 'unavailable'; }
  }
  return Response.json({status:'ok',mode:'preview',database},{headers:{'Cache-Control':'no-store'}});
}
