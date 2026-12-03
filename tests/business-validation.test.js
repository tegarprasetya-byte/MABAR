const test = require('node:test');
const assert = require('node:assert/strict');
const {validateProduct,validateBarter} = require('../middleware/productValidator');
const {validateOrderCreate,validateCodSchedule} = require('../middleware/orderValidator');
const {validateChatMessage,validateReport} = require('../middleware/communityValidator');
const {validFutureWib} = require('../utils/codTime');
function pass(fn,body) { let ok=false; fn({body},{status(){return this;},json(){}},()=>ok=true); return ok; }
const product={nama:'Buku',kategori:'Buku',harga:5000,kondisi:'Bekas'};
test('product rejects malformed inputs',()=>{ assert.ok(pass(validateProduct,product)); for(const harga of [-1,1.1,' ',{},true,2000000001]) assert.equal(pass(validateProduct,{...product,harga}),false); assert.equal(pass(validateProduct,{...product,nama:{}}),false); });
test('barter money and distinct items',()=>{ const b={targetProductId:'a',offeredProductId:'b',tambahanUang:'15000'}; assert.ok(pass(validateBarter,b)); for(const tambahanUang of ['-5','1.5','Rp1000',{},2000000001]) assert.equal(pass(validateBarter,{...b,tambahanUang}),false); assert.equal(pass(validateBarter,{...b,offeredProductId:'a'}),false); });
test('order rejects malformed product id',()=>{assert.ok(pass(validateOrderCreate,{productId:'p1'})); assert.equal(pass(validateOrderCreate,{productId:{}}),false);});
test('COD uses real dates and WIB',()=>{const now=Date.parse('2026-12-03T00:00:00Z'); assert.ok(validFutureWib('2026-12-03T08:00',now)); for(const v of ['2026-12-03T06:59','2027-02-30T09:00','2027-13-01T09:00','besok']) assert.equal(validFutureWib(v,now),false); assert.equal(pass(validateCodSchedule,{lokasi:'Kampus',tanggalJam:'besok'}),false);});
test('chat and reports reject nontext data',()=>{ assert.ok(pass(validateChatMessage,{text:'Halo'})); assert.equal(pass(validateChatMessage,{text:{}}),false); assert.ok(pass(validateReport,{jenisLaporan:'Masalah',deskripsi:'Contoh laporan'})); assert.equal(pass(validateReport,{jenisLaporan:'Masalah',deskripsi:{}}),false); });
