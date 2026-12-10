import{readFile}from'node:fs/promises';import{createHmac}from'node:crypto';import{readArchive,cutoverRoot}from'./cutover-archive.mjs';import{openIdentity,sealIdentity,identityVersion}from'../src/lib/continuity-identity.server.ts';
export async function mergeLiveIdentities(tx){
 const project=process.env.CLOUDHIKE_SOURCE_PROJECT_ID,key=process.env.CLOUDHIKE_PRIMARY_IDENTITY_KEY,lookupKey=process.env.CLOUDHIKE_PRIMARY_LOOKUP_KEY;
 const archive=async(s,t)=>(await readArchive(cutoverRoot+'exact-source-'+s+'-'+t+'.json.local.enc')).rows.map(JSON.parse);
 const users=await archive('auth','users'),providers=await archive('auth','identities'),mfa=await archive('auth','mfa_factors'),onboarding=await archive('public','account_onboarding');
 const backup=await readArchive(cutoverRoot+'native-production-before.json.enc',cutoverRoot+'native-production-before.manifest'),records=new Map(backup.records.map(t=>[t.name,t.rows.map(JSON.parse)]));
 const basemap=new Map(records.get('supabase_mirror_auth.users').map(u=>[u.id,u]));
 const projectIdentity=(u,setup,factors)=>({id:u.id,email:(u.email||'').trim().toLowerCase(),passwordHash:u.encrypted_password||'',confirmed:!!u.email_confirmed_at,bannedUntil:u.banned_until||null,deleted:!!u.deleted_at,anonymous:!!u.is_anonymous,sso:!!u.is_sso_user,mfa:factors.some(f=>f.user_id===u.id&&f.status==='verified'),passwordRequired:setup.some(s=>s.user_id===u.id&&s.password_required),updatedAt:u.updated_at||null});
 const current=await tx`select * from afyadawa_primary.credentials for update`,map=new Map(current.map(c=>[c.user_id,c]));let added=0,changed=0;
 for(const u of users){const s=projectIdentity(u,onboarding,mfa),b=basemap.has(u.id)?projectIdentity(basemap.get(u.id),records.get('supabase_mirror.account_onboarding')||[],[]):null,c=map.get(u.id);let result=s;
  if(c){const n=openIdentity(c.envelope,project,u.id,key,'primary');if(identityVersion(n)!==c.security_version)throw Error('Invalid existing credential');result={...n};
   for(const f of Object.keys(s)){if(f==='updatedAt'){result[f]=new Date(Math.max(Date.parse(s[f]||0)||0,Date.parse(n[f]||0)||0)).toISOString();continue;}
    // Explicit user decision: preserve the current live website password.
    if(f==='passwordHash'){result[f]=s[f];continue;}
    if(s[f]===b?.[f]||s[f]===n[f])continue;if(n[f]===b?.[f])result[f]=s[f];else throw Error('Unresolved identity security conflict: '+f);
   }
  }
  const version=identityVersion(result),envelope=sealIdentity(result,project,key,'primary');if(identityVersion(openIdentity(envelope,project,u.id,key,'primary'))!==version)throw Error('Credential encryption readback failed');
  await tx`insert into auth.users(id,email,created_at,updated_at,email_confirmed_at) values(${u.id},${result.email},${u.created_at},${result.updatedAt},${result.confirmed?u.email_confirmed_at:null}) on conflict(id) do update set email=excluded.email,updated_at=greatest(auth.users.updated_at,excluded.updated_at),email_confirmed_at=case when ${result.confirmed} then coalesce(auth.users.email_confirmed_at,excluded.email_confirmed_at) else null end`;
  if(!c||c.security_version!==version){await tx`insert into afyadawa_primary.credentials(user_id,email_lookup,envelope,security_version) values(${u.id},${createHmac('sha256',lookupKey).update(result.email).digest('hex')},${tx.json(envelope)},${version}) on conflict(user_id) do update set email_lookup=excluded.email_lookup,envelope=excluded.envelope,security_version=excluded.security_version`;
   if(c){changed++;await tx`update afyadawa_primary.sessions set revoked_at=coalesce(revoked_at,clock_timestamp()) where user_id=${u.id} and security_version<>${version}`;}else added++;
  }
 }
 let googleAdded=0;for(const p of providers.filter(p=>p.provider==='google')){const subject=p.identity_data?.sub||p.provider_id;if(!subject||subject!==p.provider_id)throw Error('Unverified Google subject');const [prior]=await tx`select user_id from afyadawa_primary.google_identities where subject=${subject}`;if(prior&&prior.user_id!==p.user_id)throw Error('Conflicting Google account ownership');if(!prior){await tx`insert into afyadawa_primary.google_identities(subject,user_id) values(${subject},${p.user_id})`;googleAdded++;}}
 const [proof]=await tx`select (select count(*)::int from auth.users) accounts,(select count(*)::int from afyadawa_primary.credentials) credentials,(select count(*)::int from auth.users u left join afyadawa_primary.credentials c on c.user_id=u.id where c.user_id is null) missing_credentials`;
 if(proof.accounts!==proof.credentials||proof.missing_credentials)throw Error('Every account must retain credentials');
 return{...proof,sourceAccounts:users.length,added,securityUpdates:changed,googleAdded,passwordChoice:'live-website'};
}
