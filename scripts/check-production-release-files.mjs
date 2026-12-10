import{execFileSync}from'node:child_process';import{readFile}from'node:fs/promises';import{sha256}from'./cutover-archive.mjs';
const files=execFileSync('git',['diff','--cached','--diff-filter=ACMR','--name-only','-z'],{encoding:'utf8'}).split('\0').filter(Boolean),secretFindings=[],migrationByteChanges=[];
const batch=execFileSync('git',['cat-file','--batch'],{input:files.map(n=>':'+n+'\n').join(''),maxBuffer:80*1024*1024});let offset=0;
for(const name of files){const end=batch.indexOf(10,offset),header=batch.subarray(offset,end).toString('utf8'),size=Number(header.split(' ')[2]);if(!Number.isSafeInteger(size))throw Error('Missing staged file');offset=end+1;const bytes=batch.subarray(offset,offset+size),text=bytes.toString('utf8');offset+=size+1;
 if(/^(tmp|artifacts|node_modules)\//.test(name)||/^\.env(?!\.example$)/.test(name))secretFindings.push(name);
 if(/postgres(?:ql)?:\/\/[^\s"']+:[^\s"']+@|sk-or-v1-[a-f0-9]{40,}|SUPABASE_SERVICE_ROLE_KEY\s*[:=]\s*["']?eyJ/.test(text))secretFindings.push(name);
 if(name.startsWith('cloudhike/migrations/')&&name.endsWith('.sql')&&sha256(bytes)!==sha256(await readFile(name)))migrationByteChanges.push(name);
}
console.log(JSON.stringify({stagedFiles:files.length,secretFindings,migrationByteChanges}));if(secretFindings.length||migrationByteChanges.length)process.exitCode=1;
