import postgres from 'postgres';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID, createHmac } from 'node:crypto';
import { createRequire, registerHooks } from 'node:module';
import { mkdirSync, writeFileSync, readFileSync, readdirSync } from 'node:fs';
registerHooks({ resolve(s,c,next){try{return next(s,c);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&s.startsWith('.')&&!s.endsWith('.ts'))return next(s+'.ts',c);throw e;}} });
const {nativeAccounts}=await import('../src/lib/native-accounts.server.ts');
assert.equal(process.env.CLOUDHIKE_AUTH_DEVELOPMENT,'1');
const target=process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL;
assert.ok(target && ![process.env.CLOUDHIKE_DATABASE_URL,process.env.CLOUDHIKE_DIRECT_URL].includes(target));
const db=postgres(target,{max:1,prepare:false,connect_timeout:15,connection:{statement_timeout:60000},onnotice(){}});
const require=createRequire((process.env.HALLMARK_PUPPETEER||'C:/Users/issam/.codex/tmp/afyadawa-design-tools')+'/package.json');
const puppeteer=require('puppeteer-core');
const actors=[],results=[];let browser;
const out='artifacts/signed-in-layouts';mkdirSync(out,{recursive:true});
const hash=s=>createHmac('sha256',process.env.CLOUDHIKE_PRIMARY_LOOKUP_KEY).update(s.trim().toLowerCase()).digest('hex');
try {
 await db.begin(async tx=>{
  assert.equal((await tx`select runtime_environment from afyadawa_primary.workspace_state where singleton`)[0].runtime_environment,'development');
  await tx`select set_config('afyadawa.rpc_definer','on',true)`;
  const nested=new Proxy(tx,{get(t,k){return k==='begin'?fn=>tx.savepoint(fn):Reflect.get(t,k);}});
  const messages=[];
  const accounts=nativeAccounts({db:nested,project:process.env.CLOUDHIKE_SOURCE_PROJECT_ID,identityKey:process.env.CLOUDHIKE_PRIMARY_IDENTITY_KEY,lookupKey:process.env.CLOUDHIKE_PRIMARY_LOOKUP_KEY,origin:'http://127.0.0.1:5173',send:async(...args)=>messages.push(args)});
  const globalKey=hash('signup-total:deployment');
  const oldLimit=(await tx`select * from afyadawa_primary.login_limits where key_hash=${globalKey} for update`)[0];
  for(const kind of ['supplier','pharmacy']){
   if(process.env.AFYADAWA_LAYOUT_KIND && kind!==process.env.AFYADAWA_LAYOUT_KIND) continue;
   const [tenant]=await tx`select p.id,p.owner_id,b.id branch,r.id role,r.permissions from pharmacies p join branches b on b.pharmacy_id=p.id and b.is_active join pharmacy_access_roles r on r.pharmacy_id=p.id and r.code='organization_admin' and r.is_default where p.id=${process.env.AFYADAWA_LAYOUT_TENANT??(kind==='supplier'?'7df2d4e7-df3d-48ad-8a7c-381315edc574':'e4d9a6e3-ce6d-41e4-8ec4-acdd95e33200')} order by b.is_main desc limit 1`;
   assert.ok(tenant,'Demo business required');
   const email=`layout-check-${randomUUID()}@example.invalid`,password=randomBytes(24).toString('base64url');
   const signup=await accounts.signUp({email,password,fullName:'Temporary layout verification'});
   const actor={id:signup.user.id,email,password,tenant:tenant.id,kind};actors.push(actor);
   writeFileSync(out+'/current-run-identities.json',JSON.stringify(actors.map(a=>({id:a.id,kind:a.kind}))));
   await accounts.redeem(messages.at(-1)[2].split('#native_verify=')[1]);
   await tx`select set_config('afyadawa.rpc_definer','on',true),set_config('request.jwt.claim.sub',${tenant.owner_id},true)`;
   actor.accessRoleId=randomUUID();
   await tx`insert into pharmacy_access_roles(id,pharmacy_id,name,code,legacy_role,permissions) values(${actor.accessRoleId},${tenant.id},'Layout verification staff',${'layout-check-'+actor.accessRoleId},'manager',${[...new Set([...tenant.permissions,'crm.view','crm.manage','finance.reconcile','reports.finance','shifts.finance'])]})`;
   actor.membership=(await tx`insert into pharmacy_memberships(pharmacy_id,user_id,role,access_role_id,branch_ids,organization_access,is_active) values(${tenant.id},${actor.id},'manager',${actor.accessRoleId},'{}'::uuid[],true,true) returning id`)[0].id;
   assert.equal((await tx`select count(*)::int n from user_roles where user_id=${actor.id} and role='super_admin'`)[0].n,0);
   await tx`delete from afyadawa_primary.login_limits where key_hash=${hash('signup:'+email)}`;
  }
  if(oldLimit)await tx`update afyadawa_primary.login_limits set attempts=${oldLimit.attempts},window_start=${oldLimit.window_start} where key_hash=${globalKey}`;
  else await tx`delete from afyadawa_primary.login_limits where key_hash=${globalKey}`;
 });
 console.log(`Created ${actors.length} temporary non-admin staff account(s); no operational rows inserted.`);
 browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 for(const actor of [...actors].reverse()){
  const context=await browser.createBrowserContext();const page=await context.newPage();
  const requests=new Map();
  page.on('request',request=>{
    if(!request.url().endsWith('/api/cloudhike-workspace'))return;
    try { const input=JSON.parse(request.postData());requests.set(request,{name:input.name??input.table??input.kind,started:Date.now()}); }catch{}
  });
  page.on('requestfinished',request=>requests.delete(request));
  page.on('requestfailed',request=>requests.delete(request));
  await page.setViewport({width:1440,height:1000});
  const network=await page.createCDPSession(); await network.send('Network.enable'); await network.send('Network.setBlockedURLs',{urls:['*://127.0.0.1:5173/_serverFn/*','*0dbc9f2f1415c99763491ca925061aa9d4019fa9f13f645f5939e76130217361*']});
  page.on('pageerror',error=>console.log('Browser error:',error.message));
  page.on('requestfailed',request=>console.log('Request failed:',new URL(request.url()).pathname,request.failure()?.errorText));
  page.on('response',response=>{if(response.status()>=400 && !response.url().includes('mapbox')) console.log('HTTP',response.status(),new URL(response.url()).pathname);});
  await page.goto('http://127.0.0.1:5173/auth',{waitUntil:'domcontentloaded',timeout:90000});
  await page.waitForFunction(()=>{const e=document.querySelector('#email');return e&&Object.keys(e).some(k=>k.startsWith('__reactProps'));},{timeout:90000});
  await page.waitForSelector('button[aria-label="Open visitor help"]',{timeout:90000});
  if(process.env.AFYADAWA_TRACE_READS) {
    const asset=readdirSync('.output/public/assets').find(name=>name.startsWith('index-')&&name.endsWith('.js')&&readFileSync('.output/public/assets/'+name,'utf8').includes('Your session changed. Please retry in the current account.'));
    page.on('console',message=>{if(message.text().startsWith('[layout-native]'))console.log(message.text());});
    await page.evaluate(async asset=>{
      const mod=await import('/assets/'+asset);
      const client=Object.values(mod).find(value=>value&&typeof value==='object'&&value.auth&&typeof value.rpc==='function');
      if(!client)throw Error('Native client export missing');
      for(const [object,key] of [[client.auth,'getUser'],[client,'rpc']]) {
        const original=object[key];
        object[key]=function(...args){const name=key==='rpc'?args[0]:'session-read';const began=Date.now();console.debug('[layout-native] start '+name);return original.apply(this,args).then(result=>{console.debug('[layout-native] end '+name+' '+(Date.now()-began)+'ms '+(result.error?.code??'ok'));return result;});};
      }
    },asset);
  }
  if (!process.env.AFYADAWA_TEST_BUILT) await page.evaluate(async()=>{
    await Promise.all([
      import('/src/components/workspace/BusinessDashboard.tsx'),
      import('/src/components/workspace/DailyWorkspaceDashboard.tsx'),
      import('/src/components/workspace/SupplierPosTab.tsx'),
      import('/src/components/workspace/PosTab.tsx'),
      import('/src/components/workspace/SupplierPurchasingTab.tsx'),
      import('/src/components/workspace/ProcurementTab.tsx'),
      import('/src/components/workspace/CustomerStatementsTab.tsx'),
      import('/src/components/workspace/DeliveriesTab.tsx'),
    ]);
  });
  console.log('Preparing signed-in workspace:',actor.kind);
  await page.type('#email',actor.email);await page.type('#password',actor.password);
  await page.click('form button[type="submit"]');
  await page.waitForFunction(()=>!document.querySelector('#password'),{timeout:60000});
  // Let the normal post-login route settle; do not interrupt auth hydration with a second navigation.
  await page.waitForSelector('.af-workspace',{timeout:90000});
  await page.waitForSelector('.af-workspace',{timeout:60000});
  await page.waitForFunction(()=>!document.querySelector('main')?.textContent.includes('Checking branch access'),{timeout:60000});
  console.log('Workspace ready:',actor.kind);
  await page.waitForFunction(()=>document.querySelector('.af-workspace header h1')?.textContent.trim()==='POS',{timeout:30000});
  assert.equal(await page.evaluate(()=>document.body.innerText.includes('Return to admin dashboard')),false);
  for(const [size,width,height] of [['desktop',1440,1000],['phone',390,844]]){
   if(process.env.AFYADAWA_SKIP_SUPPLIER_DESKTOP && actor.kind==='supplier' && size==='desktop') continue;
   await page.setViewport({width,height});
   const available=actor.kind==='supplier'?['POS','Purchase Orders','Customer Statements','Deliveries & Tracking','Dashboard','Current stock','Stock details / batches','Stock valuation','Price list','Stock adjustment','Stock count','Petty cash','Expenses','Invoices']:['POS','Purchase approvals','Deliveries & Tracking','Dashboard','Current stock','Stock details / batches','Stock valuation','Price list','Stock adjustment','Stock count','Petty cash','Expenses','Documents'];
   if(process.env.AFYADAWA_PHARMACY_LAYOUT && actor.kind==='pharmacy')available.push('Medicines catalogue','Supplier orders','Prescriptions');
   if(process.env.AFYADAWA_PHASE_TWO)available.push('Historical valuation','Price history','Vendor payables','Sales reports','Purchasing reports','Inventory reports','Accounting reports','Reports catalogue');
   const labels=(process.env.AFYADAWA_LAYOUT_PAGES?.split('|')??available).filter(label=>available.includes(label)&&(!process.env.AFYADAWA_SKIP_OVERVIEW||label!=='Dashboard'));
   for(const label of labels){
    if(width<1280)await page.click('button[aria-label="Open navigation"]');
    const targets=await page.$$(`nav button[aria-label="${label}"]`);
    for(const candidate of targets){
      const group=await candidate.evaluate(button=>{const group=button.closest('[role="group"]');return group?.hidden?group.id:null;});
      if(group){const controls=await page.$$('button[aria-controls]');for(const toggle of controls){if(await toggle.evaluate((b,id)=>b.getAttribute('aria-controls')===id,group)&&await toggle.isVisible()){await toggle.click();break;}}}
    }
    let target;
    for(const candidate of targets) if(await candidate.isVisible()) { target=candidate;break; }
    assert.ok(target,`Visible navigation required: ${label}`);
    await target.click();
    if(width<1280) await page.waitForSelector('[role="dialog"]:has(nav)',{hidden:true,timeout:10000});
    await page.waitForFunction(label=>document.querySelector('.af-workspace header h1')?.textContent.trim()===label,{timeout:30000},label);
    await page.waitForSelector('[aria-label="Loading workspace module"]',{hidden:true,timeout:90000});
    await page.waitForFunction(()=>!(/Loading business reporting clock|Loading authorized daily activity|Checking branch access|Loading inventory|Loading corrections|Loading petty cash|Loading purchasing report|Loading historical valuation|Loading price history|Loading vendor payables/.test(document.querySelector('main')?.innerText||'')),{timeout:90000});
    if(process.env.AFYADAWA_POS_MODE_CHECK && label==='POS') {
      await page.waitForSelector('.pos-reference-product:not(:disabled)',{timeout:90000});
      await page.click('.pos-reference-product:not(:disabled)');
      const cart=await page.$eval('.pos-checkout',e=>e.innerText);
      await page.evaluate(()=>Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()==='POS mode').click());
      await page.waitForSelector('.af-pos-focused');
      await page.waitForFunction(()=>{const e=document.querySelector('.pos-checkout-footer');return e&&e.getBoundingClientRect().bottom<=innerHeight;});
      assert.equal(await page.$eval('.af-workspace-header',e=>getComputedStyle(e).display),'none');
      assert.equal(await page.$eval('.pos-checkout',e=>e.innerText),cart,'Entering POS mode preserves sale');
      await page.screenshot({path:`${out}/${actor.kind}-${size}-focused-pos.png`});
      await page.evaluate(()=>Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()==='Exit POS').click());
      await page.waitForSelector('.af-pos-focused',{hidden:true});
      assert.equal(await page.$eval('.pos-checkout',e=>e.innerText),cart,'Exiting POS mode preserves sale');
      await page.click('button[aria-label="Remove"]');
    }
    if(process.env.AFYADAWA_BRANCH_STOCK_CHECK && label==='Current stock') {
      for(const [branchId,sku] of [['1f578333-8486-4476-8c8b-a4c8d702f706','PH-374148'],['0e881404-a90b-43a2-883f-715cf60bb069','374148']]) {
        await page.waitForSelector('.af-workspace header select[aria-label="Branch"]',{timeout:90000});
        await page.select('.af-workspace header select[aria-label="Branch"]',branchId);
        await page.waitForFunction(()=>Array.from(document.querySelectorAll('main button')).some(b=>b.textContent.trim()==='Receive Stock'&&!b.disabled),{timeout:120000});
        await page.evaluate(()=>Array.from(document.querySelectorAll('main button')).find(b=>b.textContent.trim()==='Receive Stock').click());
        await page.waitForSelector('[role="dialog"]');
        const choices=await page.$eval('[role="dialog"]',d=>{
          const field=label=>Array.from(d.querySelectorAll('label')).find(l=>l.textContent.trim().startsWith(label))?.querySelector('select');
          return {products:Array.from(field('Product SKU')?.options??[]).map(o=>({value:o.value,text:o.textContent})),branches:Array.from(field('Branch code')?.options??[]).filter(o=>o.value).map(o=>o.value)};
        });
        assert.deepEqual(choices.products.filter(o=>o.text.startsWith('AGYCIN (')).map(o=>o.value),[sku],'Stock picker must show only the selected branch identity');
        assert.equal(choices.branches.length,1,'Stock form must be pinned to the selected branch');
        await page.screenshot({path:`${out}/${actor.kind}-${size}-branch-${sku}-choices.png`});
        await page.evaluate(()=>document.querySelector('[role="dialog"] button[aria-label="Close"]').click());
      }
    }
    if(process.env.AFYADAWA_PHARMACY_LAYOUT && actor.kind==='pharmacy') {
      if(label==='Supplier orders') {
        await page.waitForSelector('[aria-label="Supplier order list"]',{timeout:90000});
        const first=await page.$('[aria-label="Supplier order list"] button[aria-label^="View order"]');
        if(first) {
          await first.click();
          await page.waitForFunction(()=>document.querySelector('main')?.innerText.includes('Back to supplier orders'),{timeout:90000});
          assert.equal(await page.evaluate(()=>document.querySelector('main')?.innerText.includes('Accept & confirm')),false,'Pharmacy must not get supplier confirmation actions');
          await page.evaluate(()=>Array.from(document.querySelectorAll('main button')).find(b=>b.textContent.includes('Back to supplier orders')).click());
          await page.waitForSelector('[aria-label="Supplier order list"]',{timeout:90000});
        }
      }
      if(label==='Medicines catalogue') await page.waitForSelector('main table',{timeout:90000});
      if(label==='Prescriptions') {
        await page.waitForFunction(()=>!document.querySelector('main')?.innerText.includes('Loading prescriptions'),{timeout:90000});
        await page.evaluate(()=>Array.from(document.querySelectorAll('main button')).find(b=>b.textContent.includes('New prescription')).click());
        await page.waitForSelector('[role="dialog"][aria-label="New prescription"]');
        const fits=await page.$eval('[role="dialog"][aria-label="New prescription"]',d=>{const footer=d.querySelector('footer').getBoundingClientRect();return footer.bottom<=innerHeight&&d.scrollWidth<=d.clientWidth+1;});
        assert.ok(fits,'Pharmacy prescription form must keep actions inside viewport');
        await page.screenshot({path:`${out}/${actor.kind}-${size}-prescription-form.png`});
        await page.$eval('[role="dialog"] fieldset',body=>{body.scrollTop=body.scrollHeight;});
        await page.waitForFunction(()=>{const select=document.querySelector('[role="dialog"] select[aria-label="Medicine"]');const footer=document.querySelector('[role="dialog"] footer');return select&&footer&&select.getBoundingClientRect().bottom<=footer.getBoundingClientRect().top;});
        await page.screenshot({path:`${out}/${actor.kind}-${size}-prescription-form-medicines.png`});
        await page.evaluate(()=>document.querySelector('[role="dialog"] button[aria-label="Close"]').click());
      }
    }
    if(process.env.AFYADAWA_PHASE_TWO&&['Sales reports','Purchasing reports','Inventory reports','Accounting reports','Reports catalogue'].includes(label)){
      const expected={'Sales reports':15,'Purchasing reports':8,'Inventory reports':16,'Accounting reports':7,'Reports catalogue':15}[label];
      const count=await page.evaluate(()=>Array.from(document.querySelectorAll('main select')).find(s=>Array.from(s.options).some(o=>o.textContent.includes('Report')||o.textContent==='Current Stock Value'))?.options.length);
      assert.equal(count,expected,'Report catalogue options');
      await page.waitForFunction(()=>Array.from(document.querySelectorAll('main button')).some(b=>b.textContent.trim()==='Generate report'&&!b.disabled),{timeout:90000});
      await page.evaluate(()=>Array.from(document.querySelectorAll('main button')).find(b=>b.textContent.trim()==='Generate report').click());
      await page.waitForFunction(()=>Array.from(document.querySelectorAll('main button')).some(b=>b.textContent.trim()==='Preview')||document.querySelector('main [role="alert"]'),{timeout:120000});
      const errors=await page.$$eval('main [role="alert"]',els=>els.map(e=>e.textContent));assert.deepEqual(errors,[],'Report generation must succeed');
    }
    if(process.env.AFYADAWA_PHASE_TWO&&label==='Vendor payables'){
      await page.waitForFunction(()=>Array.from(document.querySelectorAll('main button')).some(b=>b.textContent.includes('Register vendor bill')&&!b.disabled),{timeout:90000});
      await page.evaluate(()=>Array.from(document.querySelectorAll('main button')).find(b=>b.textContent.includes('Register vendor bill')).click());
      await page.waitForSelector('[role="dialog"][aria-label="Register vendor bill"]');
      const modal=await page.$eval('[role="dialog"][aria-label="Register vendor bill"]',d=>{const footer=d.querySelector('footer').getBoundingClientRect();return{bottom:footer.bottom,height:innerHeight,scroll:d.querySelector('fieldset').scrollHeight>d.querySelector('fieldset').clientHeight};});
      assert.ok(modal.bottom<=modal.height,'Vendor form actions must remain visible');
      await page.screenshot({path:`${out}/${actor.kind}-${size}-vendor-form.png`});
      await page.evaluate(()=>document.querySelector('[role="dialog"] button[aria-label="Close"]').click());
    }
    let loadingError=null;
    if(label==='Purchase Orders'||label==='Purchase approvals') await page.waitForFunction(()=>!(/Loading purchasing records|Loading purchase requests/.test(document.querySelector('main')?.innerText||'')),{timeout:120000});
    if(label==='Dashboard') {
      await page.waitForSelector('.business-overview',{timeout:90000});
      await page.waitForFunction(()=>Array.from(document.querySelectorAll('.bd-kpi .bd-value')).every(e=>!e.textContent.includes('Loading')),{timeout:90000}).catch(error=>{loadingError=error.message;});
    }
    if(label==='Customer Statements') {
      await page.waitForFunction(()=>Array.from(document.querySelectorAll('main select')).some(s=>s.options[0]?.text==='Select customer'&&s.options.length>1),{timeout:90000});
      const option=await page.evaluate(()=>Array.from(document.querySelectorAll('main select')).find(s=>s.options[0]?.text==='Select customer').options[1].value);
      await page.select('main select',option);
      await page.waitForFunction(()=>document.querySelector('main')?.innerText.includes('Print statement'),{timeout:90000});
      await page.evaluate(()=>{window.__layoutPrint=false;window.print=()=>{window.__layoutPrint=!!document.querySelector('main section[id]');};});
      for(const button of await page.$$('main button')) if((await button.evaluate(e=>e.textContent.trim()))==='Print statement') await button.click();
      assert.equal(await page.evaluate(()=>window.__layoutPrint),true);
    }
    if(label==='Cashier (POS)') {
      await page.waitForSelector('.pos-reference-product:not(:disabled)',{timeout:90000});
      await page.click('.pos-reference-product:not(:disabled)');
      await page.click('.pos-reference-product:not(:disabled)');
      assert.equal(await page.$$eval('button[aria-label="More"]',buttons=>buttons.length),1,'Repeated product stays on one cart row');
      assert.equal(await page.$eval('button[aria-label="More"]',button=>button.previousElementSibling.textContent.trim()),'2','Repeated product increments quantity');
      await page.click('button[aria-label="Remove"]');
    }
    if(label==='Deliveries & Tracking') {
      await page.waitForFunction(()=>!document.querySelector('main')?.innerText.includes('Loading deliveries'),{timeout:90000});
      for(const button of await page.$$('main button')) if((await button.evaluate(e=>e.textContent.trim()))==='Update status') {
        await button.click();
        await page.waitForSelector('[role="dialog"]',{visible:true});
        const box=await page.$eval('[role="dialog"]',e=>({top:e.getBoundingClientRect().top,bottom:e.getBoundingClientRect().bottom,height:innerHeight}));
        assert.ok(box.top>=0&&box.bottom<=box.height+1,'Status dialog stays inside viewport');
        for(const cancel of await page.$$('[role="dialog"] button')) if((await cancel.evaluate(e=>e.textContent.trim()))==='Cancel') await cancel.click();
        break;
      }
    }
    await new Promise(r=>setTimeout(r,2500));
    await page.waitForFunction(()=>!document.querySelector('main')?.textContent.includes('Checking branch access'),{timeout:60000});
    const snapshot=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth, title:document.querySelector('.af-workspace header h1')?.textContent, dialogs:Array.from(document.querySelectorAll('[role="dialog"]')).map(d=>({width:d.getBoundingClientRect().width,screen:innerWidth})),errors:Array.from(document.querySelectorAll('main [role="alert"]')).map(e=>e.textContent)}));
    const file=`${actor.kind}-${size}-${label.toLowerCase().replace(/[^a-z0-9]+/g,'-')}`;
    await page.screenshot({path:`${out}/${file}.png`,fullPage:['Dashboard','Customer Statements','Purchase Orders','Purchase approvals'].includes(label)});
    const pending=Array.from(requests.values()).map(r=>({name:r.name,seconds:Math.round((Date.now()-r.started)/1000)}));
    results.push({kind:actor.kind,size,label,loadingError,pending,...snapshot});
    writeFileSync(out+'/results.json',JSON.stringify(results,null,2));
    if(process.env.AFYADAWA_PHASE_TWO||process.env.AFYADAWA_PHARMACY_LAYOUT||process.env.AFYADAWA_BRANCH_STOCK_CHECK) {
      // The harness blocks server functions, including AI insights. Core page alerts must still fail.
      const checkedErrors=label==='Dashboard'&&process.env.AFYADAWA_PHARMACY_LAYOUT?snapshot.errors.filter(e=>!e.includes('Insights will be checked again automatically')):snapshot.errors;
      assert.deepEqual(checkedErrors,[],'Workspace alerts');
    }
    if(loadingError)console.log('Pending native requests:',JSON.stringify(pending));
    console.log(JSON.stringify({kind:actor.kind,size,label,overflow:snapshot.overflow,errors:snapshot.errors}));
   }
  }
  await context.close();
 }
 writeFileSync(out+'/results.json',JSON.stringify(results,null,2));
} catch(error) {
 console.error('Layout verification failed:',error.message);
 if(browser) for(const context of browser.browserContexts()) for(const page of await context.pages()) { console.log('Failed page:',page.url()); await page.screenshot({path:out+'/failure.png',fullPage:true}).catch(()=>{}); }
 throw error;
} finally {
 if(browser)await browser.close();
 await db.begin(async tx=>{
  await tx`select set_config('afyadawa.rpc_definer','on',true)`;
  for(const actor of actors){
   // These records belong solely to this run; no business history is removed.
   await tx`delete from afyadawa_private.business_chat_presence where user_id=${actor.id}`;
   await tx`delete from pharmacy_memberships where user_id=${actor.id}`;
   await tx`delete from notifications where user_id=${actor.id}`;
   if(actor.accessRoleId) { await tx`delete from pharmacy_access_roles where id=${actor.accessRoleId}`; await tx`delete from audit_logs where entity='pharmacy_access_roles' and entity_id=${actor.accessRoleId}`; }
   await tx`delete from audit_logs where user_id=${actor.id} or (entity='pharmacy_memberships' and entity_id=${actor.membership||''})`;
   await tx`delete from afyadawa_primary.operation_keys where user_id=${actor.id}`;
   await tx`delete from afyadawa_primary.sessions where user_id=${actor.id}`;
   await tx`delete from afyadawa_primary.auth_audit where user_id=${actor.id}`;
   await tx`delete from afyadawa_primary.email_tokens where user_id=${actor.id}`;
   await tx`delete from afyadawa_primary.credentials where user_id=${actor.id}`;
   await tx`delete from auth.users where id=${actor.id}`;
   await tx`delete from afyadawa_primary.login_limits where key_hash=any(${[hash('email:'+actor.email),hash('signup:'+actor.email)]}::text[])`;
   assert.equal((await tx`select count(*)::int n from auth.users where id=${actor.id}`)[0].n,0);
   assert.equal((await tx`select count(*)::int n from pharmacy_memberships where user_id=${actor.id}`)[0].n,0);
  }
 });
 await db.end();console.log('Verified cleanup: temporary accounts, memberships, sessions and private test notifications removed.');
}

