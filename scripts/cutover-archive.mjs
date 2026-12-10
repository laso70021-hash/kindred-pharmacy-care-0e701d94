import {readFile} from 'node:fs/promises';
import {createDecipheriv,createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {parseEnv} from 'node:util';
export const cutoverRoot='tmp/cutover-20261210/';
export const sha256=value=>createHash('sha256').update(value).digest('hex');
export async function readArchive(path,manifestPath=path.replace(/\.enc$/,'.manifest')){
 try{const pointers=JSON.parse(await readFile(cutoverRoot+'source-latest.json.local','utf8'));if(pointers[path]){path=pointers[path];manifestPath=path.replace(/\.enc$/,'.manifest')}}catch(error){if(error.code!=='ENOENT')throw error;}
 const key=Buffer.from(parseEnv(await readFile('.env.cutover-20261210.backup','utf8')).CUTOVER_BACKUP_KEY,'hex');
 const raw=await readFile(path),manifest=JSON.parse(await readFile(manifestPath,'utf8'));
 if(sha256(raw)!==manifest.encryptedSha256)throw Error('Archive checksum mismatch: '+path);
 const envelope=JSON.parse(raw),decipher=createDecipheriv('aes-256-gcm',key,Buffer.from(envelope.nonce,'base64'));decipher.setAuthTag(Buffer.from(envelope.tag,'base64'));
 const bytes=gunzipSync(Buffer.concat([decipher.update(Buffer.from(envelope.data,'base64')),decipher.final()]));
 if(sha256(bytes)!==manifest.sha256)throw Error('Archive plaintext checksum mismatch');return JSON.parse(bytes);
}
