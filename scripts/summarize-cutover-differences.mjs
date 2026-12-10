import{readFile,writeFile}from'node:fs/promises';import{cutoverRoot,readArchive}from'./cutover-archive.mjs';import{stable}from'./production-reconciliation.mjs';
const backup=await readArchive(cutoverRoot+'native-production-before.json.enc',cutoverRoot+'native-production-before.manifest'),records=new Map(backup.records.map(t=>[t.name,t.rows.map(JSON.parse)]));
const cat=JSON.parse(await readFile(cutoverRoot+'source-catalog.json.local','utf8')),result=[];
for(const t of cat.filter(t=>t.schema==='public')){
 const source=(await readArchive(cutoverRoot+'exact-source-'+t.schema+'-'+t.table_name+'.json.local.enc')).rows.map(JSON.parse),base=records.get('supabase_mirror.'+t.table_name)||[],native=records.get('public.'+t.table_name)||[];
 const key=r=>stable(t.primary_keys.map(k=>r[k])),bm=new Map(base.map(r=>[key(r),r])),nm=new Map(native.map(r=>[key(r),r]));
 let additions=0,deletions=0;const conflicts=[];
 for(const s of source){const k=key(s),b=bm.get(k),n=nm.get(k);if(!n){if(b)deletions++;else additions++;continue}for(const f of t.columns.map(c=>c.name)){if(!(f in n))continue;if(stable(s[f])!==stable(b?.[f])&&stable(n[f])!==stable(b?.[f])&&stable(s[f])!==stable(n[f])&&!['updated_at','last_sign_in_at','last_accessed_at'].includes(f))conflicts.push({key:k,field:f,baseline:b?.[f],source:s[f],native:n[f]});}}
 if(additions||deletions||conflicts.length)result.push({table:t.table_name,source:source.length,native:native.length,additions,deletions,conflicts});
}
await writeFile(cutoverRoot+'local-difference-review.json.local',JSON.stringify(result,null,2),{mode:0o600});
console.log(JSON.stringify(result.map(({conflicts,...t})=>({...t,conflictFields:Object.fromEntries(Object.entries(Object.groupBy(conflicts,c=>c.field)).map(([f,cs])=>[f,cs.length]))})),null,2));
