import postgres from 'postgres';
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {parseEnv} from 'node:util';
const source=parseEnv(await readFile('.env.cloudhike.production.source','utf8'));
assert.ok([source.DATABASE_URL,source.DIRECT_URL].includes(process.env.CLOUDHIKE_DIRECT_URL));
const tables=['pharmacies','profiles','user_roles','pharmacy_memberships','products','inventory_batches','sales','sale_items','expenses','wholesale_orders','business_documents','purchase_orders'];
const db=postgres(process.env.CLOUDHIKE_DIRECT_URL,{max:1,prepare:false,onnotice(){}}),file='tmp/workspace-architecture-preservation.json';
try{
 const result=await db.begin('read only',async tx=>{
  await tx`select set_config('afyadawa.rpc_definer','on',true)`;
  assert.equal((await tx`select runtime_environment from afyadawa_primary.workspace_state where singleton`)[0].runtime_environment,'production');
  const rows={};for(const table of tables){rows[table]=(await tx.unsafe(`select count(*)::integer count,md5(coalesce(string_agg(md5(to_jsonb(r)::text),'' order by to_jsonb(r)::text),'')) fingerprint from public."${table}" r`))[0];}
  rows.accounts=(await tx`select count(*)::integer count,md5(coalesce(string_agg(md5(to_jsonb(c)::text),'' order by user_id),'')) fingerprint from afyadawa_primary.credentials c`)[0];
  return rows;
 });
 if(process.argv.includes('--capture')){await writeFile(file,JSON.stringify(result));console.log(`Captured production preservation fingerprints for ${tables.length} operational tables and all accounts.`);}
 else{const before=JSON.parse(await readFile(file,'utf8'));const changed=Object.keys(before).filter(key=>JSON.stringify(before[key])!==JSON.stringify(result[key]));console.log(JSON.stringify({verified:changed.length===0,checked:tables.length+1,changed,accounts:result.accounts.count}));assert.deepEqual(changed,[],'Production data changed between snapshots; review concurrent activity before claiming preservation');}
}finally{await db.end({timeout:2});}
