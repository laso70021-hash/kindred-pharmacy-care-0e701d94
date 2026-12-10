// Forward-only release. No development restore, credential changes or operational writes.
import postgres from 'postgres';
import assert from 'node:assert/strict';
import {readFile, readdir, writeFile} from 'node:fs/promises';
import {parseEnv} from 'node:util';
import {createHash} from 'node:crypto';
const source=parseEnv(await readFile('.env.cloudhike.production.source','utf8'));
const url=process.env.CLOUDHIKE_DIRECT_URL;
assert.ok([source.DIRECT_URL,source.DATABASE_URL].includes(url));
assert.notEqual(url,process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL);
const backup=JSON.parse(await readFile('tmp/cutover-20261210/workspace-email-pos-before-20261210.manifest','utf8'));
assert.equal(backup.verified,true);
assert.equal(createHash('sha256').update(await readFile(backup.path)).digest('hex'),backup.encryptedSha256);
const db=postgres(url,{max:1,prepare:false,connect_timeout:15,onnotice(){}});
const quote=s=>'"'+s.replaceAll('"','""')+'"';
const apply=process.argv.includes('--apply');
const evidence={production:true,backupVerified:true,applied:[],preservedTables:0,existingRows:0,committed:false};
try {
 await db.begin(async tx=>{
  const [state]=await tx`select current_database() name,runtime_environment from afyadawa_primary.workspace_state where singleton`;
  assert.equal(state.name,'p_512efc20c56c');assert.equal(state.runtime_environment,'production');
  await tx`select set_config('afyadawa.rpc_definer','on',true),set_config('lock_timeout','10000',true),set_config('statement_timeout','120000',true)`;
  await tx`select pg_advisory_xact_lock(hashtext('afyadawa-feature-migrations'))`;
  const tables=await tx`select n.nspname schema,c.relname name from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind='r' and n.nspname in ('public','auth','afyadawa_primary','afyadawa_private','storage') order by n.nspname,c.relname`;
  // Short write pause: stable baseline, no lost concurrent writes. Reads continue.
  await tx.unsafe('LOCK TABLE '+tables.map(t=>quote(t.schema)+'.'+quote(t.name)).join(',')+' IN SHARE ROW EXCLUSIVE MODE');
  const stable=tables.filter(t=>!(t.schema==='afyadawa_primary'&&['extension_migrations','source_metadata'].includes(t.name)));
  async function fingerprints(){
   const result=[];
   for(let i=0;i<stable.length;i+=15) result.push(...await tx.unsafe(stable.slice(i,i+15).map(t=>`select '${t.schema}.${t.name}' name,count(*)::int rows,md5(coalesce(string_agg(md5(to_jsonb(r)::text),'' order by md5(to_jsonb(r)::text)),'')) digest from ${quote(t.schema)}.${quote(t.name)} r`).join(' UNION ALL ')));
   return result;
  }
  const before=await fingerprints();
  for(const name of (await readdir('cloudhike/migrations')).filter(n=>/^010[0-5]_.*\.sql$/.test(n)).sort()) {
   const bytes=await readFile('cloudhike/migrations/'+name),hash=createHash('sha256').update(bytes).digest('hex');
   const [prior]=await tx`select sha256 from afyadawa_primary.extension_migrations where name=${name}`;
   if(prior){assert.equal(prior.sha256,hash);continue;}
   await tx.unsafe(bytes.toString('utf8'));
   await tx`insert into afyadawa_primary.extension_migrations(name,sha256) values(${name},${hash})`;
   evidence.applied.push(name);
  }
  assert.deepEqual(await fingerprints(),before,'Existing accounts, passwords or business records changed');
  evidence.preservedTables=before.length;evidence.existingRows=before.reduce((n,t)=>n+t.rows,0);
  if(!apply)throw Object.assign(new Error('Verified rollback rehearsal'),{rehearsal:true});
 });
 evidence.committed=true;
} catch(error) {if(!error.rehearsal)throw error;}
finally{await db.end({timeout:2});}
await writeFile('tmp/workspace-production-release'+(apply?'':'-rehearsal')+'.json.local',JSON.stringify(evidence,null,2));
console.log(JSON.stringify(evidence));
