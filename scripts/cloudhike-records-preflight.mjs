import postgres from 'postgres';
import { writeFile } from 'node:fs/promises';
const source = postgres(process.env.CLOUDHIKE_DIRECT_URL || process.env.CLOUDHIKE_DATABASE_URL, { max: 1, prepare: false, connect_timeout: 15, onnotice() {} });
const target = postgres(process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL, { max: 1, prepare: false, connect_timeout: 15, onnotice() {} });
try {
  const tables = await source`select source_schema,name,columns,primary_keys,row_count from afyadawa_mirror.tables order by source_schema,name`;
  const columns = await target`select table_schema,table_name,column_name from information_schema.columns where table_schema in ('public','afyadawa_private')`;
  const byName = new Map();
  for (const c of columns) { const key=c.table_schema+'.'+c.table_name; if(!byName.has(key))byName.set(key,new Set()); byName.get(key).add(c.column_name); }
  const plan = tables.filter(t=>t.source_schema==='public').map(t=>({ table:t.name, sourceRows:Number(t.row_count), missing:!byName.has('public.'+t.name), missingColumns:t.columns.filter(c=>!byName.get('public.'+t.name)?.has(c.name)).map(c=>c.name) }));
  await writeFile('tmp/cloudhike-records-plan.json',JSON.stringify(plan,null,2));
  console.log(JSON.stringify({ source:'Existing CloudHike production replica (read only)', target:'Existing CloudHike development database', tables:plan.length, missingTables:plan.filter(t=>t.missing).map(t=>t.table), missingColumns:plan.filter(t=>!t.missing&&t.missingColumns.length), sourceRows:plan.reduce((n,t)=>n+t.sourceRows,0) }));
} catch (error) { console.error(JSON.stringify({ code:error.code??'PREFLIGHT_FAILED',message:error.message }));process.exitCode=1; }
finally { await source.end({timeout:2});await target.end({timeout:2}); }
