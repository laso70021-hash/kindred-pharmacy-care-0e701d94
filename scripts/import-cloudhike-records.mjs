// CloudHike-to-CloudHike import. Production replica is strictly read-only.
// Existing development rows are retained; source-only rows are inserted atomically.
// Legacy schema identifiers below are frozen tables hosted inside CloudHike,
// not connections, clients or credentials for the retired provider.
import postgres from 'postgres';
import { createHmac, createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { openIdentity, sealIdentity, identityVersion } from '../src/lib/continuity-identity.server.ts';
const sourceUrl=process.env.CLOUDHIKE_DIRECT_URL||process.env.CLOUDHIKE_DATABASE_URL;
const targetUrl=process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL;
if(!sourceUrl||!targetUrl||sourceUrl===targetUrl||process.env.CLOUDHIKE_AUTH_DEVELOPMENT!=='1')throw new Error('Distinct, explicit CloudHike source and development target required');
const source=postgres(sourceUrl,{max:1,prepare:false,connect_timeout:15,onnotice(){}});
const target=postgres(targetUrl,{max:1,prepare:false,connect_timeout:15,onnotice(){}});
const q=s=>'"'+s.replaceAll('"','""')+'"';
const report={source:'CloudHike replica',target:'CloudHike development',productionWritten:false,tables:[],credentials:0};
try{
 const [state]=await target`select runtime_environment from afyadawa_primary.workspace_state where singleton`;
 if(state?.runtime_environment!=='development')throw new Error('Development marker required');
 let tables,users,identities,control;
 await source.begin('isolation level repeatable read read only',async read=>{
  [control]=await read`select completed_at,pending_events from afyadawa_mirror.control where singleton`;
  if(!control?.completed_at||Number(control.pending_events)!==0)throw new Error('Completed CloudHike replica required');
  tables=await read`select source_schema,name,columns,primary_keys from afyadawa_mirror.tables where source_schema='public' order by name`;
  users=await read`select to_jsonb(u)::text as row from supabase_mirror_auth.users u order by id`;
  const credentials=await read`select user_id,envelope,version from afyadawa_continuity.identities order by user_id`;
  identities=credentials.map(c=>{
   const identity=openIdentity(c.envelope,process.env.CLOUDHIKE_SOURCE_PROJECT_ID,c.user_id,process.env.CLOUDHIKE_IDENTITY_KEY);
   if(identityVersion(identity)!==c.version)throw new Error('Replica identity integrity failure');
   return {identity,envelope:sealIdentity(identity,process.env.CLOUDHIKE_SOURCE_PROJECT_ID,process.env.CLOUDHIKE_PRIMARY_IDENTITY_KEY,'primary')};
  });
  for(const t of tables){
   t.rawRows=[];
   const ordering=t.primary_keys.length?' ORDER BY '+t.primary_keys.map(q).join(','):'';
   for(let offset=0;;offset+=500){
    const rows=await read.unsafe(`SELECT to_jsonb(t)::text AS row FROM supabase_mirror.${q(t.name)} t${ordering} LIMIT 500 OFFSET ${offset}`);
    t.rawRows.push(...rows.map(r=>r.row));if(rows.length<500)break;
   }
  }
 });
  await target.begin(async tx=>{
   await tx`select pg_advisory_xact_lock(hashtext('cloudhike-record-import')),set_config('afyadawa.rpc_definer','on',true)`;
   const constraints=await tx`select n.nspname schema,t.relname table_name,c.conname,c.condeferrable,c.condeferred from pg_constraint c join pg_class t on t.oid=c.conrelid join pg_namespace n on n.oid=t.relnamespace where c.contype='f' and n.nspname in ('public','afyadawa_private','afyadawa_primary','auth','storage')`;
   for(const c of constraints)await tx.unsafe(`ALTER TABLE ${q(c.schema)}.${q(c.table_name)} ALTER CONSTRAINT ${q(c.conname)} DEFERRABLE INITIALLY DEFERRED`);
   await tx.unsafe('SET CONSTRAINTS ALL DEFERRED');
   const names=['auth.users',...tables.map(t=>'public.'+t.name)];
   for(const name of names){const [schema,table]=name.split('.');await tx.unsafe(`ALTER TABLE ${q(schema)}.${q(table)} DISABLE TRIGGER USER`);}
   if(users.length)await tx`insert into auth.users select * from jsonb_populate_recordset(null::auth.users,${'['+users.map(r=>r.row).join(',')+']'}::text::jsonb) on conflict(id) do nothing`;
   for(const t of tables){
    report.currentTable=t.name;
    const table=q(t.name),columns=t.columns.map(c=>q(c.name)).join(',');let inserted=0,seen=0;
    for(let offset=0;offset<t.rawRows.length;offset+=500){
     const rows=t.rawRows.slice(offset,offset+500);seen+=rows.length;
     const result=await tx.unsafe(`INSERT INTO public.${table} (${columns}) SELECT ${columns} FROM jsonb_populate_recordset(NULL::public.${table},$1::text::jsonb) ON CONFLICT DO NOTHING`,['['+rows.join(',')+']']);
     inserted+=result.count;
    }
    report.tables.push({name:t.name,sourceRows:seen,inserted,existingRetained:seen-inserted});
   }
   for(const {identity,envelope} of identities){
    const lookup=createHmac('sha256',process.env.CLOUDHIKE_PRIMARY_LOOKUP_KEY).update(identity.email.trim().toLowerCase()).digest('hex');
    await tx`insert into afyadawa_primary.credentials(user_id,email_lookup,envelope,security_version) values(${identity.id},${lookup},${tx.json(envelope)},${identityVersion(identity)}) on conflict(user_id) do nothing`;
    report.credentials++;
   }
   await tx.unsafe('SET CONSTRAINTS ALL IMMEDIATE');
   for(const c of constraints)await tx.unsafe(`ALTER TABLE ${q(c.schema)}.${q(c.table_name)} ALTER CONSTRAINT ${q(c.conname)} ${c.condeferrable?'DEFERRABLE INITIALLY '+(c.condeferred?'DEFERRED':'IMMEDIATE'):'NOT DEFERRABLE'}`);
   for(const name of names){const [schema,table]=name.split('.');await tx.unsafe(`ALTER TABLE ${q(schema)}.${q(table)} ENABLE TRIGGER USER`);}
  });
 report.snapshot=control.completed_at;
 await writeFile('tmp/cloudhike-record-import-report.json',JSON.stringify(report,null,2));
 console.log(JSON.stringify({status:'CloudHike development records imported',tables:report.tables.length,inserted:report.tables.reduce((n,t)=>n+t.inserted,0),existingRetained:report.tables.reduce((n,t)=>n+t.existingRetained,0),credentials:report.credentials,productionWritten:false}));
}catch(error){console.error(JSON.stringify({code:error.code??'IMPORT_FAILED',message:error.message,table:report.currentTable}));process.exitCode=1;}
finally{await source.end({timeout:2});await target.end({timeout:2});}
