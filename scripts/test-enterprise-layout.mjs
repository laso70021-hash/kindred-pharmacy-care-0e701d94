// Development-only real UI checks. Temporary users/configuration are removed in finally.
import postgres from 'postgres';import assert from 'node:assert/strict';
import {randomUUID,randomBytes,createHmac} from 'node:crypto';
import {registerHooks,createRequire} from 'node:module';import {mkdirSync} from 'node:fs';
registerHooks({resolve(s,c,next){try{return next(s,c);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&s.startsWith('.')&&!s.endsWith('.ts'))return next(s+'.ts',c);throw e;}}});
const {nativeAccounts}=await import('../src/lib/native-accounts.server.ts');
assert.equal(process.env.CLOUDHIKE_AUTH_DEVELOPMENT,'1');
const url=process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL;assert.ok(url&&![process.env.CLOUDHIKE_DIRECT_URL,process.env.CLOUDHIKE_DATABASE_URL].includes(url));
const db=postgres(url,{max:1,prepare:false,onnotice(){}}),actors=[];let browser;let tenant;let globalLimit;let globalLimitCaptured=false;
const hash=s=>createHmac('sha256',process.env.CLOUDHIKE_PRIMARY_LOOKUP_KEY).update(s.trim().toLowerCase()).digest('hex');
const require=createRequire('C:/Users/issam/.codex/tmp/afyadawa-design-tools/package.json');const puppeteer=require('puppeteer-core');
const out='artifacts/enterprise-elite';mkdirSync(out,{recursive:true});
try{
 assert.equal((await db`select runtime_environment from afyadawa_primary.workspace_state where singleton`)[0].runtime_environment,'development');
 await db.begin(async tx=>{
  await tx`select set_config('afyadawa.rpc_definer','on',true)`;
  [tenant]=await tx`select p.id,p.name,r.id role from pharmacies p join pharmacy_access_roles r on r.pharmacy_id=p.id and r.code='organization_admin' and r.is_default where p.id=${process.env.AFYADAWA_ENTERPRISE_BRANCHLESS==='1'?'fce887d6-a559-4ae0-9d05-59678b73f098':process.env.AFYADAWA_ENTERPRISE_UI_BUSINESS==='supplier'?'7df2d4e7-df3d-48ad-8a7c-381315edc574':'e4d9a6e3-ce6d-41e4-8ec4-acdd95e33200'}`;
  assert.ok(tenant);
  if(process.env.AFYADAWA_ENTERPRISE_BRANCHLESS==='1')assert.equal((await tx`select count(*)::int n from branches where pharmacy_id=${tenant.id}`)[0].n,0,'Branchless fixture required; no branch will be saved');
  else if(process.env.AFYADAWA_ENTERPRISE_USE_EXISTING==='1')assert.equal((await tx`select active and 'custom_imports'=any(features) enabled from afyadawa_private.enterprise_configurations where business_id=${tenant.id}`)[0]?.enabled,true,'Existing custom import service required; configuration will not be modified');
  else assert.equal((await tx`select count(*)::int n from afyadawa_private.enterprise_configurations where business_id=${tenant.id}`)[0].n,0,'Use an unconfigured demo fixture only');
  [globalLimit]=await tx`select * from afyadawa_primary.login_limits where key_hash=${hash('signup-total:deployment')}`;
  globalLimitCaptured=true;
  const nested=new Proxy(tx,{get(t,k){return k==='begin'?fn=>tx.savepoint(fn):Reflect.get(t,k);}});
  const messages=[];const accounts=nativeAccounts({db:nested,project:process.env.CLOUDHIKE_SOURCE_PROJECT_ID,identityKey:process.env.CLOUDHIKE_PRIMARY_IDENTITY_KEY,lookupKey:process.env.CLOUDHIKE_PRIMARY_LOOKUP_KEY,origin:'http://127.0.0.1:5173',send:async(...args)=>messages.push(args)});
  for(const kind of process.env.AFYADAWA_ENTERPRISE_USE_EXISTING==='1'?['staff']:['admin','staff']){
   const email='enterprise-ui-'+randomUUID()+'@example.invalid',password=randomBytes(24).toString('base64url');
   const signed=await accounts.signUp({email,password,fullName:'Temporary enterprise verification'});const actor={id:signed.user.id,email,password,kind};actors.push(actor);
   await accounts.redeem(messages.at(-1)[2].split('#native_verify=')[1]);
   if(kind==='admin')await tx`insert into user_roles(user_id,role) values(${actor.id},'super_admin')`;
   else actor.membership=(await tx`insert into pharmacy_memberships(pharmacy_id,user_id,role,access_role_id,branch_ids,organization_access,is_active) values(${tenant.id},${actor.id},'manager',${tenant.role},'{}'::uuid[],true,true) returning id`)[0].id;
  }
 });
 browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 for(const actor of actors){
  const context=await browser.createBrowserContext();const page=await context.newPage();await page.setViewport({width:1440,height:1000});
  page.on('pageerror',e=>console.log('Browser error',e.message));
  await page.goto('http://127.0.0.1:5173/auth',{waitUntil:'domcontentloaded',timeout:90000});
  await page.waitForFunction(()=>{const e=document.querySelector('#email');return e&&Object.keys(e).some(k=>k.startsWith('__reactProps'));},{timeout:90000});
  await page.type('#email',actor.email);await page.type('#password',actor.password);await page.click('form button[type="submit"]');
  await page.waitForFunction(()=>!document.querySelector('#password'),{timeout:90000});
  if(actor.kind==='admin'){
   await page.waitForFunction(()=>Array.from(document.querySelectorAll('button')).some(b=>b.textContent.trim()==='Enterprise Elite'),{timeout:120000});
   await page.evaluate(()=>Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()==='Enterprise Elite').click());
   await page.waitForSelector('#enterprise-search',{timeout:120000});await page.type('#enterprise-search',tenant.name);
   await page.waitForFunction(name=>Array.from(document.querySelectorAll('[aria-label="Enterprise businesses"] button')).some(b=>b.textContent.includes(name)),{timeout:120000},tenant.name);
   await page.evaluate(name=>Array.from(document.querySelectorAll('[aria-label="Enterprise businesses"] button')).find(b=>b.textContent.includes(name)).click(),tenant.name);
   for(const text of ['Activate Enterprise Elite for this business','Custom product and stock imports','Retail and wholesale pricing workspace'])await page.evaluate(text=>Array.from(document.querySelectorAll('label')).find(l=>l.textContent.trim()===text).querySelector('input').click(),text);
   await page.evaluate(()=>Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()==='Save Enterprise configuration').click());
   await page.waitForFunction(()=>document.body.innerText.includes('revision 1'),{timeout:120000});
   await page.waitForFunction(()=>Array.from(document.querySelectorAll('button')).some(b=>b.textContent.trim()==='Save Enterprise configuration'&&!b.disabled),{timeout:120000});
   await page.screenshot({path:out+'/admin-desktop.png',fullPage:true});
   await page.setViewport({width:390,height:844});await page.screenshot({path:out+'/admin-phone.png',fullPage:true});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Admin page fits phone');
   console.log('PASS admin selected-business configuration, desktop and phone');
  }else{
   await page.waitForSelector('.af-workspace',{timeout:120000});
   if(process.env.AFYADAWA_ENTERPRISE_BULK_ONLY!=='1'){
   await page.waitForFunction(()=>document.querySelector('nav button[aria-label="Enterprise Elite"]'),{timeout:120000});
   for(const candidate of await page.$$('nav button[aria-label="Enterprise Elite"]')){
    const group=await candidate.evaluate(b=>{const g=b.closest('[role="group"]');return g?.hidden?g.id:null;});
    if(group)for(const toggle of await page.$$('button[aria-controls]'))if(await toggle.isVisible()&&await toggle.evaluate((b,id)=>b.getAttribute('aria-controls')===id,group)){await toggle.click();break;}
   }
   const target=await page.$$('nav button[aria-label="Enterprise Elite"]');let opened=false;for(const candidate of target)if(await candidate.isVisible()){await candidate.click();opened=true;break;}assert.ok(opened,'Enterprise navigation must be accessible');
   await page.waitForFunction(()=>document.querySelector('main')?.innerText.includes('Template imports'),{timeout:120000});
   await page.evaluate(()=>{const s=document.querySelector('main select');s.value='stock';s.dispatchEvent(new Event('change',{bubbles:true}));});
   await page.evaluate(()=>Array.from(document.querySelectorAll('main button')).find(b=>b.textContent.includes('Add product / receive stock')).click());
   await page.waitForSelector('[role="dialog"]');
   await page.waitForFunction(()=>Array.from(document.querySelectorAll('main label')).some(l=>l.textContent.includes('Unit Cost')),{timeout:120000});
   await page.waitForFunction(()=>Array.from(document.querySelectorAll('main label')).find(l=>l.querySelector('span')?.textContent==='Product')?.querySelector('select')?.options.length>1,{timeout:120000});
   const labelInput=async(label,value)=>page.evaluate((label,value)=>{const field=Array.from(document.querySelectorAll('main label')).find(l=>l.querySelector('span')?.textContent.trim()===label).querySelector('input');const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;setter.call(field,value);field.dispatchEvent(new Event('input',{bubbles:true}));},label,value);
   const productId=await page.$eval('[role="dialog"] select',s=>Array.from(s.options).find(o=>o.value)?.value);
   assert.ok(productId);await page.select('[role="dialog"] select',productId);
   await labelInput('Unit Cost (TZS)','1500');await labelInput('Retail Price','2500');await labelInput('Wholesale Price','1897.5');
   await labelInput('Quantity to add','2');await labelInput('Batch No','UI-'+randomUUID());await labelInput('Expiry Date','2029-12-31');
   const rates=await page.evaluate(()=>Array.from(document.querySelectorAll('main label')).filter(l=>l.querySelector('span')?.textContent==='Markup %').map(l=>Number(l.querySelector('input').value)));
   assert.ok(Math.abs(rates[0]-66.6666667)<0.0001);assert.equal(rates[1],26.5);
   await page.screenshot({path:out+'/workspace-desktop.png',fullPage:true});await page.setViewport({width:390,height:844});await page.screenshot({path:out+'/workspace-phone.png',fullPage:true});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Custom pricing fits phone');
   assert.ok(await page.$eval('[role="dialog"] footer',e=>e.getBoundingClientRect().bottom<=innerHeight),'Product form actions stay visible');
   await page.evaluate(()=>Array.from(document.querySelectorAll('[role="dialog"] button')).find(b=>b.textContent.trim()==='Validate & preview').click());
   await page.waitForFunction(()=>document.querySelector('main')?.innerText.includes('Resolved preview'),{timeout:120000});
   if(!await page.evaluate(()=>document.querySelector('main').innerText.includes('Validation passed')))console.log('Preview evidence:',await page.$eval('main',e=>e.innerText));
   assert.ok(await page.evaluate(()=>document.querySelector('main').innerText.includes('Validation passed')),'Manual stock preview resolves the selected branch product');
   assert.equal(await page.evaluate(()=>Array.from(document.querySelectorAll('main button')).find(b=>b.textContent.trim()==='Save reviewed records').disabled),true,'Confirmation is required');
   await page.evaluate(()=>Array.from(document.querySelectorAll('main button')).find(b=>b.textContent.includes('Template imports')).click());
   await page.evaluate(()=>{const s=document.querySelector('main select');s.value='products';s.dispatchEvent(new Event('change',{bubbles:true}));});
   await page.waitForSelector('input[aria-label="Enterprise import file"]');
   await (await page.$('input[aria-label="Enterprise import file"]')).uploadFile('C:/Users/issam/Downloads/products_import_template (2).xlsx');
   await page.waitForFunction(()=>document.querySelector('main')?.innerText.includes('1 rows loaded'),{timeout:90000});
   assert.equal(await page.$eval('input[aria-label="Row 2 Product Name"]',e=>e.value),'Sample Product');
   await page.evaluate(()=>{const s=document.querySelector('main select');s.value='stock';s.dispatchEvent(new Event('change',{bubbles:true}));});
   await (await page.$('input[aria-label="Enterprise import file"]')).uploadFile('C:/Users/issam/Downloads/stock_import_template (1).xlsx');
   await page.waitForFunction(()=>document.querySelector('main')?.innerText.includes('3317 rows loaded'),{timeout:90000});
   assert.equal(await page.$eval('input[aria-label="Row 2 Buy Price"]',e=>e.value),'');assert.equal(await page.$eval('input[aria-label="Row 2 Quantity"]',e=>e.value),'');
   await page.screenshot({path:out+'/stock-template-phone.png',fullPage:true});
   console.log('PASS both supplied XLSX templates, 3317 stock rows, blank preservation and explicit preview confirmation');
   console.log('PASS custom pricing percentages, branch products, desktop and phone');
   }
   await page.setViewport({width:1440,height:1000});
   for(const candidate of await page.$$('nav button[aria-label="Bulk Import"]')){
    const group=await candidate.evaluate(b=>{const g=b.closest('[role="group"]');return g?.hidden?g.id:null;});
    if(group)for(const toggle of await page.$$('button[aria-controls]'))if(await toggle.isVisible()&&await toggle.evaluate((b,id)=>b.getAttribute('aria-controls')===id,group)){await toggle.click();break;}
   }
   let importsOpened=false;for(const button of await page.$$('nav button[aria-label="Bulk Import"]'))if(await button.isVisible()){await button.click();importsOpened=true;break;}assert.ok(importsOpened);
   await page.waitForSelector('select[aria-label="Import template"]',{timeout:120000});
   if(process.env.AFYADAWA_ENTERPRISE_BRANCHLESS==='1'){
    await page.select('select[aria-label="Import template"]','products');
    await page.waitForSelector('input[aria-label="Enterprise import file"]',{timeout:90000});
    assert.ok(await page.evaluate(()=>document.body.innerText.includes('Set up a branch to complete your import')));
    assert.equal(await page.evaluate(()=>Array.from(document.querySelectorAll('button')).some(b=>b.textContent.trim()==='Register pharmacy')),false);
    await(await page.$('input[aria-label="Enterprise import file"]')).uploadFile('C:/Users/issam/Downloads/products_import_template (2).xlsx');
    await page.waitForSelector('input[aria-label="Row 2 Product Name"]',{timeout:90000});
    assert.equal(await page.evaluate(()=>Array.from(document.querySelectorAll('main button')).find(b=>b.textContent.trim()==='Validate & preview').disabled),true);
    await page.evaluate(()=>Array.from(document.querySelectorAll('main button')).find(b=>b.textContent.trim()==='Add branch').click());
    await page.waitForSelector('input[value="Paman Supplier"]',{timeout:90000});
    await page.screenshot({path:out+'/branchless-add-branch.png',fullPage:true});
    console.log('PASS branchless business shows exact file review and branch setup; validation remains blocked; no branch or stock saved');
    await context.close();continue;
   }
   assert.equal(await page.$eval('select[aria-label="Import template"]',s=>s.value),'products','Assigned custom imports must be used in Bulk Import by default');
   const sourceHeaders=()=>page.$$eval('table[aria-label="Template source rows"] thead th',hs=>hs.map(h=>h.textContent.trim()));
   const productHeaders=['Product Name','Barcode','Category','Min Stock','Type'];
   assert.deepEqual(await sourceHeaders(),productHeaders);
   await(await page.$('input[aria-label="Enterprise import file"]')).uploadFile('C:/Users/issam/Downloads/products_import_template (2).xlsx');
   await page.waitForSelector('input[aria-label="Row 2 Product Name"]',{timeout:90000});
   await page.evaluate(()=>Array.from(document.querySelectorAll('main button')).find(b=>b.textContent.trim()==='Validate & preview').click());
   await page.waitForSelector('table[aria-label="Validated template preview"]',{timeout:120000});
   assert.deepEqual(await page.$$eval('table[aria-label="Validated template preview"] thead th',hs=>hs.map(h=>h.textContent.trim())),productHeaders);
   assert.equal(await page.evaluate(()=>/unit_of_measurement|selling_price|generic_name/.test(document.querySelector('main').innerText)),false,'Generic entry-model fields must not leak into selected product template');
   await page.screenshot({path:out+'/bulk-import-exact-products-desktop.png',fullPage:true});
   await page.select('select[aria-label="Import template"]','stock');
   await(await page.$('input[aria-label="Enterprise import file"]')).uploadFile('C:/Users/issam/Downloads/stock_import_template (1).xlsx');
   await page.waitForFunction(()=>document.querySelector('main').innerText.includes('3317 rows loaded'),{timeout:90000});
   assert.deepEqual(await sourceHeaders(),['Code','Product Name','Buy Price','Sell Price','Quantity']);
   if(process.env.AFYADAWA_ENTERPRISE_VALIDATE_LARGE==='1'){
    const pending=page.waitForResponse(response=>{
     if(!response.url().includes('/api/cloudhike-workspace'))return false;
     try{const input=JSON.parse(response.request().postData()||'{}');return input.name==='enterprise_import_preview'&&input.args?._kind==='stock';}catch{return false;}
    },{timeout:150000});
    await page.evaluate(()=>Array.from(document.querySelectorAll('main button')).find(b=>b.textContent.trim()==='Validate & preview').click());
    const response=await pending,body=await response.json();
    assert.equal(response.status(),200,JSON.stringify(body.error));assert.equal(body.error,null);
    assert.equal(body.data.rows.length,3317);
    await page.waitForSelector('table[aria-label="Validated template preview"]',{timeout:90000});
    console.log('PASS real authenticated HTTP validation of the supplied 3,317-row stock XLSX; row issues returned normally, no transport/database error and no records saved');
   }
   await page.setViewport({width:390,height:844});await page.screenshot({path:out+'/bulk-import-exact-stock-phone.png',fullPage:true});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   console.log('PASS actual Bulk Import navigation uses exact product/stock headers, including validated product preview, with no generic required fields');
  }
  await context.close();
 }
}catch(error){
 if(browser)for(const context of browser.browserContexts())for(const page of await context.pages())await page.screenshot({path:out+'/failure.png',fullPage:true}).catch(()=>{});
 throw error;
}finally{
 if(browser)await browser.close();
 await db.begin(async tx=>{
  await tx`select set_config('afyadawa.rpc_definer','on',true)`;
  const ids=actors.map(a=>a.id);
  if(tenant&&ids.length){
   await tx`delete from afyadawa_private.enterprise_configurations where business_id=${tenant.id} and updated_by=any(${ids}::uuid[])`;
   await tx`delete from afyadawa_private.enterprise_requests where actor_id=any(${ids}::uuid[])`;
  }
  for(const actor of actors){
   await tx`delete from afyadawa_private.business_chat_presence where user_id=${actor.id}`;
   await tx`delete from pharmacy_memberships where user_id=${actor.id}`;await tx`delete from notifications where user_id=${actor.id}`;
   await tx`delete from audit_logs where user_id=${actor.id} or(entity='pharmacy_memberships' and entity_id=${actor.membership??''})`;
   await tx`delete from user_roles where user_id=${actor.id}`;await tx`delete from afyadawa_primary.operation_keys where user_id=${actor.id}`;
   await tx`delete from afyadawa_primary.sessions where user_id=${actor.id}`;await tx`delete from afyadawa_primary.auth_audit where user_id=${actor.id}`;
   await tx`delete from afyadawa_primary.email_tokens where user_id=${actor.id}`;await tx`delete from afyadawa_primary.credentials where user_id=${actor.id}`;await tx`delete from auth.users where id=${actor.id}`;
   await tx`delete from afyadawa_primary.login_limits where key_hash=any(${[hash('email:'+actor.email),hash('signup:'+actor.email)]}::text[])`;
  }
  const globalKey=hash('signup-total:deployment');
  if(globalLimitCaptured){if(globalLimit)await tx`update afyadawa_primary.login_limits set attempts=${globalLimit.attempts},window_start=${globalLimit.window_start} where key_hash=${globalKey}`;
  else await tx`delete from afyadawa_primary.login_limits where key_hash=${globalKey}`;}
 });await db.end({timeout:2});console.log(process.env.AFYADAWA_ENTERPRISE_USE_EXISTING==='1'?'Temporary development users cleaned up; existing business configuration preserved.':'Temporary development users and Enterprise configuration cleaned up; no operational writes.');
}
