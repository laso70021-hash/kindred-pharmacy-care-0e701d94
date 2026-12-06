// Both databases and S3 services below are CloudHike. The legacy storage schema
// is a frozen CloudHike-hosted replica; its physical name preserves provenance.
import postgres from 'postgres';
import { S3Client, GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { createHash } from 'node:crypto';
const source=postgres(process.env.CLOUDHIKE_DIRECT_URL||process.env.CLOUDHIKE_DATABASE_URL,{max:1,prepare:false,connect_timeout:15});
const target=postgres(process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL,{max:1,prepare:false,connect_timeout:15});
const client=prefix=>new S3Client({endpoint:process.env[prefix+'ENDPOINT'],region:process.env[prefix+'REGION'],forcePathStyle:true,requestChecksumCalculation:'WHEN_REQUIRED',credentials:{accessKeyId:process.env[prefix+'ACCESS_KEY_ID'],secretAccessKey:process.env[prefix+'SECRET_ACCESS_KEY']}});
const from=client('CLOUDHIKE_S3_'),to=client('CLOUDHIKE_DEV_S3_');
try{
 const [state]=await target`select runtime_environment from afyadawa_primary.workspace_state where singleton`;
 if(state?.runtime_environment!=='development')throw new Error('Development target required');
 const files=await source`select f.*,coalesce(to_jsonb(o)->>'owner_id',to_jsonb(o)->>'owner') as owner_id from afyadawa_mirror.files f join supabase_mirror_storage.objects o on o.id=f.source_id order by f.source_id`;
 let copied=0;
 for(const file of files){
  if(file.name.length>1024||/[\x00-\x1f\x7f\\]/.test(file.name)||file.name.split('/').some(s=>!s||s==='..'||s==='.'))throw new Error('Unexpected private file path');
  const object=await from.send(new GetObjectCommand({Bucket:process.env.CLOUDHIKE_S3_BUCKET,Key:file.object_key}));
  const bytes=await object.Body.transformToByteArray(),digest=createHash('sha256').update(bytes).digest('hex');
  if(digest!==file.sha256||bytes.byteLength!==Number(file.size))throw new Error('Source private file verification failed');
  const key='native/'+file.bucket+'/'+file.name;
  try{await to.send(new PutObjectCommand({Bucket:process.env.CLOUDHIKE_DEV_S3_BUCKET,Key:key,Body:bytes,ContentType:object.ContentType,IfNoneMatch:'*'}));}
  catch(error){if(error.$metadata?.httpStatusCode!==412)throw error;}
  const check=await to.send(new GetObjectCommand({Bucket:process.env.CLOUDHIKE_DEV_S3_BUCKET,Key:key}));
  if(createHash('sha256').update(await check.Body.transformToByteArray()).digest('hex')!==digest)throw new Error('Destination private file verification failed');
  await target`insert into afyadawa_primary.file_links(bucket,path,object_key,owner_id,sha256,size) values(${file.bucket},${file.name},${key},${file.owner_id},${digest},${bytes.byteLength}) on conflict(bucket,path) do nothing`;
  copied++;
 }
 console.log(JSON.stringify({backend:'CloudHike development',privateFilesVerified:copied,productionWritten:false}));
}catch(error){console.error(JSON.stringify({code:error.code??error.name,message:error.message}));process.exitCode=1;}
finally{await source.end({timeout:2});await target.end({timeout:2});from.destroy();to.destroy();}
