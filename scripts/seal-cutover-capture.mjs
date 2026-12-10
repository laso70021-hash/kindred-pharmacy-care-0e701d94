import {readFile,writeFile,unlink,mkdir} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
import {randomBytes,createCipheriv,createDecipheriv,createHash} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import {parseEnv} from 'node:util';
const root=resolve('tmp/cutover-20261210');await mkdir(root,{recursive:true});
const file=resolve(process.argv[2]||'');if(!file.startsWith(root+sep)||!file.endsWith('.json.local'))throw new Error('Explicit cutover capture path required');
const keyPath='.env.cutover-20261210.backup';
let key;try{key=Buffer.from(parseEnv(await readFile(keyPath,'utf8')).CUTOVER_BACKUP_KEY,'hex')}catch(error){if(error.code!=='ENOENT')throw error;key=randomBytes(32);await writeFile(keyPath,'CUTOVER_BACKUP_KEY='+key.toString('hex')+'\n',{mode:0o600,flag:'wx'})}
if(key.length!==32)throw new Error('Invalid backup key');
const bytes=await readFile(file),document=JSON.parse(bytes),nonce=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,nonce);
const encrypted=Buffer.concat([cipher.update(gzipSync(bytes)),cipher.final()]);
const envelope={version:1,nonce:nonce.toString('base64'),tag:cipher.getAuthTag().toString('base64'),data:encrypted.toString('base64')};
const target=file+'.enc';await writeFile(target,JSON.stringify(envelope),{mode:0o600,flag:'wx'});
const check=JSON.parse(await readFile(target,'utf8')),decipher=createDecipheriv('aes-256-gcm',key,Buffer.from(check.nonce,'base64'));decipher.setAuthTag(Buffer.from(check.tag,'base64'));
const restored=gunzipSync(Buffer.concat([decipher.update(Buffer.from(check.data,'base64')),decipher.final()]));
const digest=b=>createHash('sha256').update(b).digest('hex');if(digest(restored)!==digest(bytes))throw new Error('Encrypted backup read-back failed');
const manifest={schema:document.schema,table:document.table,rows:document.rows?.length??null,sourceHash:document.sourceHash,sha256:digest(bytes),encryptedSha256:digest(await readFile(target)),bytes:bytes.length,encryptedFile:target};
await writeFile(file+'.manifest',JSON.stringify(manifest,null,2),{mode:0o600});
// Only the exact validated temporary capture is removed after verified sealing.
await unlink(file);console.log(JSON.stringify({schema:manifest.schema,table:manifest.table,rows:manifest.rows,bytes:manifest.bytes,encrypted:true,readBackVerified:true}));
