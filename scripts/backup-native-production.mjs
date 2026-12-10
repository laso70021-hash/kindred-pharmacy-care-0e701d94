import postgres from 'postgres';
import {readFile,writeFile} from 'node:fs/promises';
import {parseEnv} from 'node:util';
import {createCipheriv,createDecipheriv,createHash,randomBytes} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
const source=parseEnv(await readFile('.env.cloudhike.production.source','utf8'));
const url=process.env.CLOUDHIKE_DIRECT_URL;if(![source.DIRECT_URL,source.DATABASE_URL].includes(url))throw Error('Verified production target required');
const db=postgres(url,{max:1,prepare:false,connect_timeout:15,onnotice(){}});
const supplied=process.argv.find(arg=>arg.startsWith('--name='))?.slice(7);if(supplied&&!/^[a-z0-9-]+$/.test(supplied))throw Error('Invalid backup name');
const stem=supplied??(process.argv.includes('--after')?'native-production-after':'native-production-before');
const q=s=>'"'+s.replaceAll('"','""')+'"';const sha=b=>createHash('sha256').update(b).digest('hex');
try{
 const capture=await db.begin('isolation level repeatable read read only',async tx=>{
  await tx`select set_config('afyadawa.rpc_definer','on',true)`;
  await tx`select set_config('statement_timeout','60000',true)`;
  const [state]=await tx`select current_database() database,runtime_environment from afyadawa_primary.workspace_state where singleton`;
  if(state.database!=='p_512efc20c56c'||state.runtime_environment!=='production')throw Error('Wrong destination');
  const tables=await tx`select n.nspname schema,c.relname name,c.relrowsecurity rls,c.relforcerowsecurity force_rls,c.oid::int oid from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind='r' and n.nspname in ('public','auth','storage','afyadawa_private','afyadawa_primary','afyadawa_auth_impl','afyadawa_mirror','afyadawa_continuity','supabase_mirror','supabase_mirror_auth','supabase_mirror_storage') order by n.nspname,c.relname`;
  const columns=await tx`select n.nspname schema,c.relname table_name,a.attname name,format_type(a.atttypid,a.atttypmod) type,a.attnotnull not_null,pg_get_expr(d.adbin,d.adrelid) default_expr from pg_attribute a join pg_class c on c.oid=a.attrelid join pg_namespace n on n.oid=c.relnamespace left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum where a.attnum>0 and not a.attisdropped and n.nspname in ('public','auth','storage','afyadawa_private','afyadawa_primary') order by n.nspname,c.relname,a.attnum`;
  const functions=await tx`select n.nspname schema,p.proname name,pg_get_functiondef(p.oid) definition from pg_proc p join pg_namespace n on n.oid=p.pronamespace where p.prokind='f' and n.nspname in ('public','auth','storage','afyadawa_private','afyadawa_primary','afyadawa_auth_impl')`;
  const constraints=await tx`select n.nspname schema,c.relname table_name,k.conname name,pg_get_constraintdef(k.oid,true) definition from pg_constraint k join pg_class c on c.oid=k.conrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('public','auth','storage','afyadawa_private','afyadawa_primary')`;
  const records=[];for(let offset=0;offset<tables.length;offset+=12){records.push(...await tx.unsafe(tables.slice(offset,offset+12).map(t=>`select '${t.schema}.${t.name}' name,coalesce(json_agg(to_jsonb(t)::text),'[]'::json) rows from ${q(t.schema)}.${q(t.name)} t`).join(' UNION ALL ')));}
  return{project:'8d809c8f-b170-4bad-a3e9-bdd6a330a550',capturedAt:new Date().toISOString(),state,tables,columns,functions,constraints,records};
 });
 const bytes=Buffer.from(JSON.stringify(capture)),key=Buffer.from(parseEnv(await readFile('.env.cutover-20261210.backup','utf8')).CUTOVER_BACKUP_KEY,'hex'),nonce=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,nonce);
 const encrypted=Buffer.concat([cipher.update(gzipSync(bytes)),cipher.final()]);const envelope={version:1,nonce:nonce.toString('base64'),tag:cipher.getAuthTag().toString('base64'),data:encrypted.toString('base64')};
 const path='tmp/cutover-20261210/'+stem+'.json.enc';await writeFile(path,JSON.stringify(envelope),{mode:0o600,flag:'wx'});
 const readBack=JSON.parse(await readFile(path,'utf8')),decipher=createDecipheriv('aes-256-gcm',key,Buffer.from(readBack.nonce,'base64'));decipher.setAuthTag(Buffer.from(readBack.tag,'base64'));
 if(sha(gunzipSync(Buffer.concat([decipher.update(Buffer.from(readBack.data,'base64')),decipher.final()])))!==sha(bytes))throw Error('Backup read-back mismatch');
 const manifest={path,capturedAt:capture.capturedAt,sha256:sha(bytes),encryptedSha256:sha(await readFile(path)),tables:capture.tables.length,rows:capture.records.reduce((s,t)=>s+t.rows.length,0),counts:Object.fromEntries(capture.records.map(r=>[r.name,r.rows.length])),verified:true,sourceWrites:0};
 await writeFile('tmp/cutover-20261210/'+stem+'.manifest',JSON.stringify(manifest,null,2),{mode:0o600});
 console.log(JSON.stringify({backupVerified:true,tables:manifest.tables,records:manifest.rows,sourceWrites:0}));
}finally{await db.end({timeout:2})}
