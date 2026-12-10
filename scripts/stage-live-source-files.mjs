import {readFile,writeFile} from 'node:fs/promises';
import {parseEnv} from 'node:util';
import {S3Client,PutObjectCommand,GetObjectCommand} from '@aws-sdk/client-s3';
import {getSignedUrl} from '@aws-sdk/s3-request-presigner';
import {readArchive,cutoverRoot,sha256} from './cutover-archive.mjs';
const source=parseEnv(await readFile('tmp/pre-cloudhike.env.local','utf8'));
const origin=new URL(source.SUPABASE_URL);if(origin.hostname!=='jegvtxmdxdpedqfptwiv.supabase.co'||!source.SUPABASE_SERVICE_ROLE_KEY)throw Error('Verified read-only source access required');
const production=parseEnv(await readFile('.env.cloudhike.production.source','utf8'));
if(process.env.CLOUDHIKE_S3_BUCKET!==production.S3_BUCKET||process.env.CLOUDHIKE_S3_ENDPOINT!==production.S3_ENDPOINT)throw Error('Required CloudHike production storage only');
const client=new S3Client({endpoint:production.S3_ENDPOINT,region:production.S3_REGION,forcePathStyle:true,requestChecksumCalculation:'WHEN_REQUIRED',credentials:{accessKeyId:production.S3_ACCESS_KEY_ID,secretAccessKey:production.S3_SECRET_ACCESS_KEY}});
const rows=(await readArchive(cutoverRoot+'exact-source-storage-objects.json.local.enc')).rows.map(r=>JSON.parse(r));const links=[];
try{
 for(const row of rows){
  const bucket=String(row.bucket_id),path=String(row.name);if(!/^[a-z0-9._-]+$/i.test(bucket)||path.length>1024||/[\x00-\x1f\x7f\\]/.test(path)||path.split('/').some(s=>!s||s==='.'||s==='..'))throw Error('Invalid source object path');
  // Existing source data is downloaded only with GET. No source object is changed.
  const url=new URL('/storage/v1/object/'+encodeURIComponent(bucket)+'/'+path.split('/').map(encodeURIComponent).join('/'),origin);
  const response=await fetch(url,{headers:{apikey:source.SUPABASE_SERVICE_ROLE_KEY,authorization:'Bearer '+source.SUPABASE_SERVICE_ROLE_KEY},signal:AbortSignal.timeout(60000)});
  if(!response.ok)throw Error('Source private file download failed: HTTP '+response.status);
  const bytes=new Uint8Array(await response.arrayBuffer()),hash=sha256(bytes),key='native/cutover-20261210-source/'+hash+'/'+bucket+'/'+path;
  const object={Bucket:production.S3_BUCKET,Key:key};
  try{await client.send(new PutObjectCommand({...object,Body:bytes,ContentType:response.headers.get('content-type')||'application/octet-stream',IfNoneMatch:'*'}))}catch(error){if(error.$metadata?.httpStatusCode!==412)throw error;}
  const check=await client.send(new GetObjectCommand(object));if(sha256(await check.Body.transformToByteArray())!==hash)throw Error('Destination private file checksum mismatch');
  links.push({source_id:row.id,bucket,path,object_key:key,owner_id:row.owner_id||row.owner||null,sha256:hash,size:bytes.length,source_updated_at:row.updated_at});
 }
 const first=links[0];if(first){const signed=await getSignedUrl(client,new GetObjectCommand({Bucket:production.S3_BUCKET,Key:first.object_key}),{expiresIn:60});const unsigned=new URL(signed);unsigned.search='';const denied=await fetch(unsigned);if(![401,403].includes(denied.status))throw Error('Private files must deny anonymous reads');}
 await writeFile(cutoverRoot+'live-private-file-links.json.local',JSON.stringify({capturedAt:new Date().toISOString(),verified:true,links},null,2),{mode:0o600});
 console.log(JSON.stringify({sourceFiles:rows.length,copiedAndChecksumVerified:links.length,sourceWrites:0,existingObjectsOverwritten:0,anonymousReadsDenied:true}));
}finally{client.destroy()}
