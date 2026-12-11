import postgres from 'postgres';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
const target=process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL;
assert.equal(process.env.CLOUDHIKE_AUTH_DEVELOPMENT,'1');assert.ok(target&&![process.env.CLOUDHIKE_DIRECT_URL,process.env.CLOUDHIKE_DATABASE_URL].includes(target));
const db=postgres(target,{max:1,prepare:false,onnotice(){},connection:{statement_timeout:180000}});const rollback=Error('Verified rollback');let checks=0;
try{
 assert.equal((await db`select runtime_environment from afyadawa_primary.workspace_state where singleton`)[0].runtime_environment,'development');
 try{await db.begin(async tx=>{
  await tx`select set_config('afyadawa.rpc_definer','on',true)`;
  const [admin]=await tx`select user_id from user_roles where role='super_admin' limit 1`;assert.ok(admin);
  const businesses=await tx`select distinct on(p.business_type) p.id,p.owner_id,p.business_type from pharmacies p where pharmacy_is_current(p.id) and owner_id is not null order by p.business_type,p.created_at`;
  for(const business of businesses){
   await tx`select set_config('afyadawa.rpc_definer','on',true)`;
   console.log('Testing Enterprise Elite:',business.business_type);
   const branches=await tx`select id from branches where pharmacy_id=${business.id} and is_active order by is_main desc,id`;const branch=branches[0].id;
   const baseRevision=(await tx`select revision from afyadawa_private.enterprise_configurations where business_id=${business.id}`)[0]?.revision??0;
   const claim=async user=>tx`select set_config('request.jwt.claim.sub',${user},true),set_config('request.jwt.claim.role','authenticated',true),set_config('afyadawa.rpc_definer','off',true)`;
   await claim(business.owner_id);
   const prior=(await tx`select row(coalesce(sp.max_branches,1),coalesce(sp.max_employees,3)) limits from pharmacies p left join subscription_plans sp on sp.id=p.plan_id where p.id=${business.id}`)[0].limits;
   await assert.rejects(tx.savepoint(()=>tx`select admin_save_enterprise(${business.id},0,'{}',${randomUUID()})`));checks++;
   await assert.rejects(tx.savepoint(()=>tx`select enterprise_configuration(NULL)`));checks++;
   await claim(admin.user_id);
   const cfg={active:true,ends_at:null,features:['custom_imports','custom_pricing','import_ai'],max_branches:50,max_employees:500,ai_monthly_tokens:100,price_tzs:900000,billing_period:'annual',retail_markup:66.6667,wholesale_markup:26.5,allow_price_override:true,code_mode:'external',note:'rollback test'};
   const request=randomUUID();let saved=(await tx`select admin_save_enterprise(${business.id},${baseRevision},${tx.json(cfg)},${request}) c`)[0].c;checks++;
   assert.deepEqual((await tx`select admin_save_enterprise(${business.id},${baseRevision},${tx.json(cfg)},${request}) c`)[0].c,saved);checks++;
   if(business.business_type==='pharmacy'){await assert.rejects(tx.savepoint(()=>tx`select admin_save_enterprise(${business.id},${saved.revision},${tx.json({...cfg,features:[...cfg.features,'forecasting']})},${randomUUID()})`));checks++;}
   await assert.rejects(tx.savepoint(()=>tx`select admin_save_enterprise(${business.id},${baseRevision},${tx.json(cfg)},${randomUUID()})`));checks++;
   await claim(business.owner_id);
   assert.equal((await tx`select max_branches n from pharmacy_plan_limits(${business.id})`)[0].n,50);checks++;
   await assert.rejects(tx.savepoint(()=>tx`select enterprise_service_features(${business.id})`));checks++;
   assert.equal((await tx`select pharmacy_has_plan_feature(${business.id},'import_ai') yes`)[0].yes,true);checks++;
   assert.equal((await tx`select enterprise_configuration(${business.id}) c`)[0].c.note,undefined);checks++;
   const legacyChoices=(await tx`select enterprise_product_choices(${business.id},${branch}) c`)[0].c;
   const unkeyed=legacyChoices.find(p=>!p.sku);
   if(unkeyed){
    const legacyRows=[{'Product ID':unkeyed.id,Code:'','Product Name':unkeyed.name,'Buy Price':'1500','Sell Price':'2500','Wholesale Price':'1897.5',Quantity:'2'}];
    const legacyDefaults={batch_number:'LEGACY-'+randomUUID(),expiry_date:'2029-12-31'};
    const manual=(await tx`select enterprise_import_preview(${business.id},${branch},'stock',${tx.json(legacyRows)},${tx.json(legacyDefaults)},'custom_pricing') p`)[0].p;
    assert.ok(manual.valid,JSON.stringify(manual));checks++;
    const [received]=await tx`select enterprise_commit_import(${business.id},${branch},'stock',${tx.json(legacyRows)},${tx.json(legacyDefaults)},'custom_pricing',${saved.revision},${randomUUID()}) r`;
    assert.equal(received.r.saved,1);checks++;
   }
   const [quota]=await tx`select * from admit_covlo_request(${business.owner_id},${business.id},${branch},NULL,NULL,101,'import_ai')`;
   assert.equal(quota.plan_limit,100);assert.equal(quota.admitted,false);checks++;
   const name='Enterprise rollback '+randomUUID(),barcode=randomUUID();
   const products=[{'Product Name':name,Barcode:barcode,Category:'','Min Stock':'2',Type:'Stockable'}];
   const preview=async(kind,rows,defaults={})=>(await tx`select enterprise_import_preview(${business.id},${branch},${kind},${tx.json(rows)},${tx.json(defaults)},'custom_imports') p`)[0].p;
   const p=await preview('products',products);assert.ok(p.valid,JSON.stringify(p));checks++;
   const commit=async(kind,rows,defaults={},key=randomUUID())=>(await tx`select enterprise_commit_import(${business.id},${branch},${kind},${tx.json(rows)},${tx.json(defaults)},'custom_imports',${saved.revision},${key}) r`)[0].r;
   const key=randomUUID();const result=await commit('products',products,{},key);assert.equal(result.saved,1);checks++;
   assert.deepEqual(await commit('products',products,{},key),result);checks++;
   await assert.rejects(tx.savepoint(()=>commit('products',products)));checks++;
   const defaults={batch_number:'EL-'+randomUUID(),expiry_date:'2029-12-31'};
   const stock=[{Code:'CODE-'+randomUUID(),'Product Name':name,'Buy Price':'1500','Sell Price':'2500',Quantity:'2','Wholesale Price':'1897.5'}];
   let s=await preview('stock',stock,defaults);assert.ok(s.valid,JSON.stringify(s));assert.equal(Number(s.rows[0].total_cost),3000);checks++;
   await commit('stock',stock,defaults);checks++;
   assert.equal((await tx`select current_setting('afyadawa.rpc_definer') value`)[0].value,'off');checks++;
   assert.equal((await preview('stock',stock,defaults)).valid,false);checks++;
   assert.equal((await preview('stock',[{...stock[0],Quantity:''}],{...defaults,batch_number:randomUUID()})).valid,false);checks++;
   await tx`select set_config('afyadawa.rpc_definer','on',true)`;
   const [vendor]=await tx`insert into suppliers(pharmacy_id,name) values(${business.id},${'Enterprise vendor '+randomUUID()}) returning id`;
   const [product]=await tx`select id from products where pharmacy_id=${business.id} and barcode=${barcode}`;
   await tx`update products set supplier_id=${vendor.id} where id=${product.id}`;
   await claim(business.owner_id);
   await commit('products',[{...products[0],Barcode:'','Min Stock':'3'}]);checks++;
   await tx`select set_config('afyadawa.rpc_definer','on',true)`;
   const [retained]=await tx`select supplier_id,barcode,wholesale_price from products where id=${product.id}`;
   assert.equal(retained.supplier_id,vendor.id);assert.equal(retained.barcode,barcode);assert.equal(Number(retained.wholesale_price),1897.5);checks++;
   await tx`select set_config('afyadawa.rpc_definer','on',true)`;
   const [foreign]=await tx`select id from branches where pharmacy_id<>${business.id} limit 1`;
   await claim(business.owner_id);
   await assert.rejects(tx.savepoint(()=>tx`select enterprise_import_preview(${business.id},${foreign.id},'stock',${tx.json(stock)},${tx.json(defaults)},'custom_imports')`));checks++;
   await claim(randomUUID());await assert.rejects(tx.savepoint(()=>tx`select enterprise_configuration(${business.id})`));checks++;
   await claim(admin.user_id);await tx`select admin_save_enterprise(${business.id},${saved.revision},${tx.json({...cfg,active:false,features:[],price_tzs:null,ends_at:null,max_branches:null,max_employees:null,ai_monthly_tokens:null})},${randomUUID()})`;checks++;
   await claim(business.owner_id);assert.deepEqual((await tx`select pharmacy_plan_limits(${business.id}) limits`)[0].limits,prior);checks++;
   await assert.rejects(tx.savepoint(()=>preview('products',products)));checks++;
  }
  await tx`select set_config('afyadawa.rpc_definer','on',true)`;
  const registrant=randomUUID();await tx`insert into auth.users(id,email,created_at,updated_at) values(${registrant},${'enterprise-'+registrant+'@example.invalid'},now(),now())`;
  await tx`insert into profiles(id,email,full_name) values(${registrant},${'enterprise-'+registrant+'@example.invalid'},'Test owner')`;
  await tx`select set_config('request.jwt.claim.sub',${registrant},true),set_config('afyadawa.rpc_definer','off',true)`;
  const registration={business_type:'other',business_category:'Cosmetics',business_name:'Enterprise registration rollback',plan_slug:'starter',billing_choice:'trial',owner_name:'Test owner'};
  const [created]=await tx`select create_registration(${registrant},${tx.json(registration)}) id`;
  await tx`select set_config('afyadawa.rpc_definer','on',true)`;
  const [registered]=await tx`select business_type,settings from pharmacies where id=${created.id}`;
  assert.equal(registered.business_type,'pharmacy');assert.equal(registered.settings.account_type,'other');assert.equal(registered.settings.business_category,'Cosmetics');checks++;
  await tx`select set_config('afyadawa.rpc_definer','off',true)`;
  await assert.rejects(tx.savepoint(()=>tx`select create_registration(${randomUUID()},${tx.json(registration)})`));checks++;
  await assert.rejects(tx.savepoint(()=>tx`select create_registration(${registrant},${tx.json({...registration,business_category:'invalid'})})`));checks++;
  throw rollback;
 });}catch(e){if(e!==rollback)throw e;}
 console.log(`PASS ${checks} Enterprise Elite checks; all business fixtures rolled back, no email/AI calls.`);
}catch(e){console.error({code:e.code,message:e.message,where:e.where});process.exitCode=1;}finally{await db.end({timeout:2});}
