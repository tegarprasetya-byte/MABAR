// Offline/local operator tool. Does not load .env, seed.sql or any stored credentials.
// Install pg in your local checkout: npm install --no-save --package-lock=false pg
// Set the environment variables described in database/postgres/MIGRATION.md.
const mysql = require('mysql2/promise');
const { Client } = require('pg');
const fs = require('node:fs');
const tables = ['users','products','orders','barters','pembayaran','pembayaran_transfer_bank','pembayaran_ewallet_qris','informasi_cod','conversations','messages','reports','report_evidence','platform_fee_history','notifications'];
const required = name => { const v=process.env[name]; if(!v) throw new Error('Missing configuration: '+name); return v; };
const quote = name => '"' + name.replace(/"/g,'""') + '"';
async function main() {
  const url = new URL(required('MABAR_TARGET_DATABASE_URL'));
  if (url.protocol !== 'postgresql:' && url.protocol !== 'postgres:') throw new Error('Target must be PostgreSQL');
  if (!url.hostname.endsWith('.supabase.co') && !url.hostname.endsWith('.pooler.supabase.com')) throw new Error('Target must be Supabase');
  if (!url.hostname.includes('phxcpslspoybulpqftmd') && !decodeURIComponent(url.username).endsWith('.phxcpslspoybulpqftmd')) throw new Error('Target project is not mabar-db');
  for (const k of ['sslmode','sslcert','sslkey','sslrootcert']) url.searchParams.delete(k);
  const pg = new Client({connectionString:url.toString(),ssl:{rejectUnauthorized:true,...(process.env.MABAR_TARGET_CA_FILE?{ca:fs.readFileSync(process.env.MABAR_TARGET_CA_FILE,'utf8')}: {})}});
  let source;
  let targetConnected=false;
  try {
    source=await mysql.createConnection({host:required('MABAR_SOURCE_HOST'),port:Number(process.env.MABAR_SOURCE_PORT||3306),user:required('MABAR_SOURCE_USER'),password:process.env.MABAR_SOURCE_PASSWORD||'',database:required('MABAR_SOURCE_DB'),timezone:required('MABAR_SOURCE_TIMEZONE'),multipleStatements:false});
    await source.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    await source.query('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY');
    await pg.connect(); targetConnected=true;
    await pg.query('BEGIN');
    await pg.query('LOCK TABLE '+[...tables,'password_reset_codes'].map(t=>'mabar.'+quote(t)).join(',')+' IN ACCESS EXCLUSIVE MODE');
    for(const t of [...tables,'password_reset_codes']){
      const count=(await pg.query('SELECT count(*)::int AS n FROM mabar.'+quote(t))).rows[0].n;
      if(count!==0) throw new Error('Target not empty: '+t);
    }
    for(const t of tables){
      const [srcCols]=await source.query('SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=?',[t]);
      if(!srcCols.length) throw new Error('Missing source table: '+t);
      const dst=(await pg.query("SELECT column_name FROM information_schema.columns WHERE table_schema='mabar' AND table_name=$1 ORDER BY ordinal_position",[t])).rows.map(r=>r.column_name);
      const columns=dst.filter(c=>srcCols.some(r=>r.name===c));
      if(!columns.length) throw new Error('No matching columns: '+t);
      const srcNames=columns.map(c=>'`'+c.replace(/`/g,'``')+'`').join(',');
      const [counts]=await source.query('SELECT COUNT(*) AS n FROM `'+t+'`');
      const expected=Number(counts[0].n);
      let copied=0;
      // One consistent read-only source snapshot; page in primary-key order.
      const [keys]=await source.query("SELECT COLUMN_NAME AS name FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND CONSTRAINT_NAME='PRIMARY' ORDER BY ORDINAL_POSITION",[t]);
      if(!keys.length) throw new Error('Missing source primary key: '+t);
      const ordering=keys.map(r=>'`'+r.name.replace(/`/g,'``')+'`').join(',');
      for(let offset=0;offset<expected;offset+=200){
        const [rows]=await source.query('SELECT '+srcNames+' FROM `'+t+'` ORDER BY '+ordering+' LIMIT 200 OFFSET ?',[offset]);
        for(const row of rows){
          await pg.query('INSERT INTO mabar.'+quote(t)+' ('+columns.map(quote).join(',')+') VALUES ('+columns.map((_,i)=>'$'+(i+1)).join(',')+')',columns.map(c=>row[c]));
          copied++;
        }
      }
      const actual=(await pg.query('SELECT count(*)::int AS n FROM mabar.'+quote(t))).rows[0].n;
      if(copied!==expected||actual!==expected) throw new Error('Count mismatch: '+t);
      console.log(t+': '+actual+' rows checked');
      if(['users','messages','report_evidence','platform_fee_history','notifications'].includes(t)){
        const seq=(await pg.query("SELECT pg_get_serial_sequence($1,'id') AS seq",['mabar.'+t])).rows[0].seq;
        if(seq) await pg.query('SELECT setval($1::regclass,COALESCE((SELECT MAX(id) FROM mabar.'+quote(t)+'),1),EXISTS(SELECT 1 FROM mabar.'+quote(t)+'))',[seq]);
      }
    }
    if(process.argv.includes('--commit')){await pg.query('COMMIT');console.log('Migration committed.');}
    else {await pg.query('ROLLBACK');console.log('Dry run complete; no rows retained. Repeat with --commit after review.');}
  }catch(err){if(targetConnected) await pg.query('ROLLBACK').catch(()=>{});throw err;}
  finally {if(source){await source.query('ROLLBACK').catch(()=>{});await source.end();}if(targetConnected)await pg.end();}
}
main().catch(e=>{console.error('Migration stopped:',e.code||e.message?.split('\n')[0]||'Unknown error');process.exitCode=1;});
