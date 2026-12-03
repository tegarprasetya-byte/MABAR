// Read-only smoke tests for the deployed MABAR site. No real account credentials or data.
const test = require('node:test');
const assert = require('node:assert/strict');
const base = process.env.MABAR_TEST_URL || 'https://mabar-7sx.pages.dev';
async function call(path, init={}) {
  const r = await fetch(base + path, {...init,redirect:'manual',signal:AbortSignal.timeout(25000)});
  return {status:r.status,body:await r.json()};
}
test('PostgreSQL backend health',async()=>{
  const {status,body}=await call('/health');
  assert.equal(status,200);assert.equal(body.status,'ok');assert.equal(body.mode,'application');assert.equal(body.database,'connected');
});
test('login and registration pages resolve',async()=>{
  for(const path of ['/login','/register']){
    const r=await fetch(base+path,{redirect:'manual',signal:AbortSignal.timeout(15000)});
    assert.equal(r.status,200);assert.match(await r.text(),/MABAR/i);
  }
});
test('unauthenticated protected routes reject requests',async()=>{
  for(const path of ['/api/auth/me','/api/products','/api/admin/dashboard']){
    const {status,body}=await call(path);assert.equal(status,401);assert.equal(body.success,false);
  }
});
test('invalid login input rejected',async()=>{
  const {status,body}=await call('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
  assert.equal(status,400);assert.equal(body.success,false);
});
