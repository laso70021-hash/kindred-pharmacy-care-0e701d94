import{readFile}from'node:fs/promises';import{readArchive,cutoverRoot}from'./cutover-archive.mjs';
export async function mergeLiveFiles(tx){
 const backup=await readArchive(cutoverRoot+'native-production-before.json.enc',cutoverRoot+'native-production-before.manifest'),mirror=backup.records.find(t=>t.name==='afyadawa_mirror.files').rows.map(JSON.parse),byId=new Map(mirror.map(r=>[r.source_id,r]));
 const manifest=JSON.parse(await readFile(cutoverRoot+'live-private-file-links.json.local','utf8'));if(!manifest.verified||manifest.links.length!==38)throw Error('Verified source files required');
 let added=0,changed=0;
 for(const table of ['buckets','objects']){const capture=await readArchive(cutoverRoot+'exact-source-storage-'+table+'.json.local.enc');
  const columns=await tx`select a.attname from pg_attribute a where a.attrelid=${'storage.'+table}::regclass and a.attnum>0 and not a.attisdropped and a.attgenerated='' and a.attidentity='' order by a.attnum`;
  const q=s=>'"'+s.replaceAll('"','""')+'"',cols=columns.map(c=>q(c.attname));
  // Existing object metadata is retained; current immutable file bytes are linked separately.
  await tx.unsafe(`insert into storage.${table}(${cols.join(',')}) select ${cols.map(c=>'r.'+c).join(',')} from jsonb_array_elements_text($1::text::jsonb) x(v) cross join lateral jsonb_populate_record(null::storage.${table},v::jsonb${table==='buckets'?"||jsonb_build_object('public',false)":''}) r where not exists(select 1 from storage.${table} n where n.id=r.id${table==='objects'?' or (n.bucket_id=r.bucket_id and n.name=r.name)':''})`,[JSON.stringify(capture.rows)]);
 }
 for(const file of manifest.links){const [prior]=await tx`select * from afyadawa_primary.file_links where bucket=${file.bucket} and path=${file.path} for update`;if(prior?.sha256===file.sha256)continue;
  if(prior&&byId.get(file.source_id)?.sha256!==prior.sha256)throw Error('Source and native private file both changed');
  await tx`insert into afyadawa_primary.file_links(bucket,path,object_key,owner_id,sha256,size) values(${file.bucket},${file.path},${file.object_key},${file.owner_id},${file.sha256},${file.size}) on conflict(bucket,path) do update set object_key=excluded.object_key,owner_id=excluded.owner_id,sha256=excluded.sha256,size=excluded.size`;if(prior)changed++;else added++;
 }
 const [proof]=await tx`select (select count(*)::int from storage.objects) objects,(select count(*)::int from afyadawa_primary.file_links) links,(select count(*)::int from storage.buckets where public) public_buckets`;
 if(proof.public_buckets||proof.links<38)throw Error('Private file preservation failed');return{...proof,sourceFiles:38,added,changed};
}
