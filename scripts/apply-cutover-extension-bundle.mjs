import postgres from 'postgres';import{readFile,writeFile}from'node:fs/promises';import{parseEnv}from'node:util';import{sha256,cutoverRoot,readArchive}from'./cutover-archive.mjs';
const manifest=JSON.parse(await readFile(cutoverRoot+'extension-bundle-manifest.json.local','utf8')),source=parseEnv(await readFile('.env.cloudhike.production.source','utf8'));
if(![source.DATABASE_URL,source.DIRECT_URL].includes(process.env.CLOUDHIKE_DIRECT_URL))throw Error('Verified production only');
await readArchive(cutoverRoot+'native-production-before.json.enc',cutoverRoot+'native-production-before.manifest');
const sql=await readFile('cloudhike/migrations/'+manifest.name,'utf8');if(sha256(sql)!==manifest.sha256)throw Error('Generated migration checksum mismatch');
for(const item of manifest.lineage)if(sha256(await readFile('cloudhike/migrations/'+item.name))!==item.sourceSha256)throw Error('Original migration changed');
const dryRun=!process.argv.includes('--apply'),db=postgres(process.env.CLOUDHIKE_DIRECT_URL,{max:1,prepare:false,connect_timeout:15,onnotice(){}});let result;
try{
 await db.begin(async tx=>{
  await tx`select pg_advisory_xact_lock(hashtext('afyadawa-feature-migrations')),set_config('afyadawa.rpc_definer','on',true),set_config('statement_timeout','120000',true)`;
  const [prior]=await tx`select sha256 from afyadawa_primary.extension_migrations where name=${manifest.name}`;
  if(prior){if(prior.sha256!==manifest.sha256)throw Error('Applied generated migration changed');result={alreadyApplied:true};return}
  const [before]=await tx`select (select count(*)::int from public.pharmacies) businesses,(select count(*)::int from auth.users) accounts,(select count(*)::int from public.products) products,(select count(*)::int from public.sales) sales,(select coalesce(sum(total),0)::text from public.sales) sales_total`;
  await tx.unsafe(sql).simple();
  const [after]=await tx`select (select count(*)::int from public.pharmacies) businesses,(select count(*)::int from auth.users) accounts,(select count(*)::int from public.products) products,(select count(*)::int from public.sales) sales,(select coalesce(sum(total),0)::text from public.sales) sales_total`;
  if(JSON.stringify(before)!==JSON.stringify(after))throw Error('Schema bundle changed business records');
  await tx`insert into afyadawa_primary.extension_migrations(name,sha256) values(${manifest.name},${manifest.sha256})`;
  await tx`create table if not exists afyadawa_primary.production_extension_lineage (bundle text not null,source_name text not null,source_sha256 text not null,execution_sha256 text not null,adapted boolean not null,primary key(bundle,source_name))`;
  for(const item of manifest.lineage)await tx`insert into afyadawa_primary.production_extension_lineage values(${manifest.name},${item.name},${item.sourceSha256},${item.executionSha256},${item.adapted})`;
  result={dryRun,verified:true,sources:manifest.lineage.length,preserved:after};if(dryRun)throw Object.assign(new Error('ROLLBACK_VERIFIED_BUNDLE'),{verifiedRollback:true});
 }).catch(error=>{if(!error.verifiedRollback)throw error});
 await writeFile(cutoverRoot+(dryRun?'extension-dry-run':'extension-applied')+'.json.local',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}catch(error){console.error({code:error.code,message:error.message,where:error.where});process.exitCode=1}finally{await db.end({timeout:2})}
