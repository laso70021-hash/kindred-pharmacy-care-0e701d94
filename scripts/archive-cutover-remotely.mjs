import{readdir,readFile,writeFile}from'node:fs/promises';import{parseEnv}from'node:util';
import{S3Client,PutObjectCommand,GetObjectCommand}from'@aws-sdk/client-s3';import{getSignedUrl}from'@aws-sdk/s3-request-presigner';
import{cutoverRoot,sha256,readArchive}from'./cutover-archive.mjs';
const e=parseEnv(await readFile('.env.cloudhike.production.source','utf8'));
const c=new S3Client({endpoint:e.S3_ENDPOINT,region:e.S3_REGION,forcePathStyle:true,requestChecksumCalculation:'WHEN_REQUIRED',credentials:{accessKeyId:e.S3_ACCESS_KEY_ID,secretAccessKey:e.S3_SECRET_ACCESS_KEY}});
const pointers=JSON.parse(await readFile(cutoverRoot+'source-latest.json.local','utf8').catch(error=>{if(error.code==='ENOENT')return '{}';throw error}));
const after=process.argv.includes('--after');
const files=(await readdir(cutoverRoot)).filter(f=>f==='native-production-before.json.enc'||(after&&f==='native-production-after.json.enc')||/^exact-source-[^.]+\.json\.local\.enc$/.test(f)).map(f=>(pointers[cutoverRoot+f]||cutoverRoot+f).slice(cutoverRoot.length));if(files.length!==(after?115:114))throw Error('Complete native and source backups required');
const verified=[];
try{for(let i=0;i<files.length;i+=4)await Promise.all(files.slice(i,i+4).map(async name=>{
 await readArchive(cutoverRoot+name,name.startsWith('native-production-')?cutoverRoot+name.replace('.json.enc','.manifest'):undefined);
 const body=await readFile(cutoverRoot+name),key='native/backups/cutover-20261210/'+sha256(body)+'/'+name,obj={Bucket:e.S3_BUCKET,Key:key};
 try{await c.send(new PutObjectCommand({...obj,Body:body,ContentType:'application/octet-stream',IfNoneMatch:'*'}))}catch(error){if(error.$metadata?.httpStatusCode!==412)throw error}
 const check=await c.send(new GetObjectCommand(obj));if(sha256(await check.Body.transformToByteArray())!==sha256(body))throw Error('Remote backup checksum failed');verified.push({name,key,sha256:sha256(body)});
 }));
const url=new URL(await getSignedUrl(c,new GetObjectCommand({Bucket:e.S3_BUCKET,Key:verified[0].key}),{expiresIn:60}));url.search='';const status=(await fetch(url)).status;if(![401,403].includes(status))throw Error('Backups must be private');
await writeFile(cutoverRoot+(after?'remote-after-backups':'remote-backups')+'.json.local',JSON.stringify({verified:true,encrypted:true,anonymousStatus:status,files:verified},null,2),{mode:0o600});console.log(JSON.stringify({encryptedBackupsVerified:verified.length,anonymousStatus:status}));
}finally{c.destroy()}
