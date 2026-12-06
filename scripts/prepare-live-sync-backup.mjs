import postgres from 'postgres';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
if(process.env.CLOUDHIKE_AUTH_DEVELOPMENT!=='1')throw Error('Development target required');
const db=postgres(process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL,{max:1,prepare:false,connect_timeout:15,onnotice(){}});
const source=JSON.parse(await readFile('tmp/live-today-linked.json.local','utf8'));
const stable=v=>JSON.stringify(v&&typeof v==='object'?Array.isArray(v)?v.map(x=>JSON.parse(stable(x))):Object.fromEntries(Object.keys(v).sort().map(k=>[k,JSON.parse(stable(v[k]))])):v);
try{
 const backup=await db.begin('read only',async tx=>{
  await tx`select set_config('afyadawa.rpc_definer','on',true)`;
  const [m]=await tx`select runtime_environment from afyadawa_primary.workspace_state where singleton`;
  if(m?.runtime_environment!=='development')throw Error('Development marker required');
  const changes=[];
  for(const kind of ['products','inventory_batches']){
   const rows=source.filter(r=>r.kind===kind).map(r=>r.row);
   const current=await tx.unsafe('select to_jsonb(t) row from public.'+kind+' t where id=any($1::uuid[])',[rows.map(r=>r.id)]);
   for(const r of current){
    const from=rows.find(s=>s.id===r.row.id), fields=Object.keys(from).filter(k=>stable(from[k])!==stable(r.row[k]));
    if(fields.length&&Date.parse(from.updated_at)>Date.parse(r.row.updated_at))changes.push({table:kind,id:from.id,before:r.row,proposed:Object.fromEntries(fields.map(k=>[k,from[k]]))});
   }
  }
  return {capturedAt:new Date().toISOString(),target:'CloudHike development',databaseWrites:false,changes};
 });
 const bytes=JSON.stringify(backup,null,2),path='tmp/live-sync-verified-backup.json.local';
 await writeFile(path,bytes);
 const readBack=await readFile(path,'utf8');
 const digest=createHash('sha256').update(bytes).digest('hex');
 if(createHash('sha256').update(readBack).digest('hex')!==digest||JSON.parse(readBack).changes.length!==backup.changes.length)throw Error('Backup verification failed');
 const manifest={path,sha256:digest,bytes:Buffer.byteLength(readBack),verified:true,databaseWrites:false,counts:backup.changes.reduce((a,r)=>(a[r.table]=(a[r.table]??0)+1,a),{}),fields:[...new Set(backup.changes.flatMap(r=>Object.keys(r.proposed)))]};
 await writeFile('tmp/live-sync-backup-manifest.json.local',JSON.stringify(manifest,null,2));
 console.log(JSON.stringify(manifest));
}catch(e){console.error({code:e.code,message:e.message});process.exitCode=1;}finally{await db.end({timeout:2});}
