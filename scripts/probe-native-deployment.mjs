import{readFile,writeFile}from'node:fs/promises';
const config=JSON.parse(await readFile('tmp/cutover-20261210/verification-bypass.json.local','utf8')),jar=new Map();
function cookies(r){for(const c of r.headers.getSetCookie()){const pair=c.split(';')[0],at=pair.indexOf('=');jar.set(pair.slice(0,at),pair.slice(at+1));}}
const cookie=()=>[...jar].map(([k,v])=>k+'='+v).join('; ');
const checks=[];
for(const path of ['/auth','/api/cloudhike-auth?business_context=1','/api/cloudhike-auth','/api/public/plans']){
 const r=await fetch(config.origin+path,{headers:{cookie:cookie(),'x-vercel-protection-bypass':config.bypass},redirect:'manual'}),body=await r.text();cookies(r);
 checks.push({path,status:r.status,type:r.headers.get('content-type'),noStore:r.headers.get('cache-control')?.includes('no-store'),signInPage:path==='/auth'?body.includes('Sign In | Afyadawa'):undefined,payload:path==='/auth'?undefined:JSON.parse(body)});
}
await writeFile('tmp/cutover-20261210/native-http-probe.json.local',JSON.stringify(checks,null,2),{mode:0o600});
console.log(JSON.stringify(checks.map(({payload,...c})=>({...c,errorCode:payload?.code,publicPlans:Array.isArray(payload)?payload.length:payload?.plans?.length}))));
if(checks[0].status!==200||!checks[0].signInPage||checks[1].status!==200||checks[2].status!==401||checks[3].status!==200)throw Error('Deployment probe failed');
await writeFile('tmp/cutover-20261210/deployment-cookie.json.local',JSON.stringify({origin:config.origin,cookies:[...jar]},null,2),{mode:0o600});
