// Exercise the native application adapter as ordinary owners, not privileged SQL alone.
// All pharmacies, products, batches, configuration and operation receipts roll back.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { registerHooks } from 'node:module';
import postgres from 'postgres';
registerHooks({ resolve(s, c, next) { try { return next(s, c); } catch (e) {
  if (e.code === 'ERR_MODULE_NOT_FOUND' && s.startsWith('.') && !s.endsWith('.ts')) return next(s + '.ts', c);
  throw e;
} } });
const { executeCloudQuery } = await import('../src/lib/cloudhike-query.server.ts');
const target = process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL;
assert.equal(process.env.CLOUDHIKE_AUTH_DEVELOPMENT, '1');
assert.ok(target && ![process.env.CLOUDHIKE_DIRECT_URL, process.env.CLOUDHIKE_DATABASE_URL].includes(target));
const db = postgres(target, { max: 1, prepare: false, onnotice() {}, connection: { statement_timeout: 300000 } });
const rollback = Error('Verified validation rollback');
const fixtureIds = [];
try {
  assert.equal((await db`select runtime_environment from afyadawa_primary.workspace_state where singleton`)[0].runtime_environment, 'development');
  try { await db.begin(async tx => {
    const nested = new Proxy(tx, { get(t, k) { return k === 'begin' ? fn => tx.savepoint(fn) : Reflect.get(t, k); } });
    const actor = id => ({ id, email: '', version: 'enterprise-validation-regression', method: 'password' });
    await tx`select set_config('afyadawa.rpc_definer','on',true)`;
    const [admin] = await tx`select user_id from user_roles where role='super_admin' limit 1`;
    assert.ok(admin);
    const sources = await tx`select distinct on (p.business_type) p.id,p.owner_id,p.business_type from pharmacies p
      where pharmacy_is_current(p.id) and p.owner_id is not null
      and not exists(select 1 from user_roles r where r.user_id=p.owner_id and r.role='super_admin')
      order by p.business_type,p.created_at`;
    assert.deepEqual(sources.map(p => p.business_type).sort(), ['pharmacy', 'supplier']);
    for (const source of sources) {
      const started = Date.now(), business = randomUUID(), prefix = randomUUID();
      fixtureIds.push(business);
      await tx`select set_config('afyadawa.rpc_definer','on',true),set_config('request.jwt.claim.sub',${admin.user_id},true)`;
      await tx`insert into pharmacies(id,name,owner_id,business_type,status,plan_id,trial_ends_at,subscription_ends_at)
        select ${business},'Rollback validation context',owner_id,business_type,status,plan_id,trial_ends_at,subscription_ends_at from pharmacies where id=${source.id}`;
      const [branch] = await tx`insert into branches(pharmacy_id,name,code,is_main,is_active) values(${business},'Main','001',true,true) returning id`;
      const rpc = async (who, name, args) => (await executeCloudQuery(nested, actor(who), { kind: 'rpc', name, args, requestId: randomUUID() })).data;
      await rpc(admin.user_id, 'admin_save_enterprise', { _business: business, _revision: 0, _payload: { active: true, features: ['custom_imports'], max_branches: 2 }, _request: randomUUID() });
      await tx`select set_config('afyadawa.rpc_definer','on',true),set_config('request.jwt.claim.sub',${admin.user_id},true)`;
      const [other] = await tx`insert into branches(pharmacy_id,name,code,is_active) values(${business},'Other','002',true) returning id`;
      const [category] = await tx`insert into categories(pharmacy_id,name,slug) values(${business},'General',${'context-' + business}) returning id`;
      const productRows = Array.from({ length: 3317 }, (_, i) => ({ 'Product Name': `Context ${prefix} ${i + 1}`, Barcode: `CTX-${prefix}-${i + 1}`, Category: 'General', 'Min Stock': '1', Type: 'Stockable' }));
      const preview = (kind, rows, branchId = branch.id, defaults = {}) => rpc(source.owner_id, 'enterprise_import_preview', {
        _business: business, _branch: branchId, _kind: kind, _rows: rows,
        _defaults: defaults, _feature: 'custom_imports',
      });
      const products = await preview('products', productRows);
      assert.equal(products.valid, true, JSON.stringify(products.rows.find(r => r.errors.length)));
      assert.equal(products.rows.length, 3317);
      console.log('PASS ordinary owner product validation with 3,317 barcodes/categories', { businessType: source.business_type, elapsedMs: Date.now() - started });
      await tx`select set_config('afyadawa.rpc_definer','on',true),set_config('request.jwt.claim.sub',${admin.user_id},true),set_config('statement_timeout','300000',true)`;
      await tx`insert into products(pharmacy_id,name,sku,barcode,unit_of_measurement,cost_price,selling_price,min_stock_level,category_id)
        select ${business},'Context '||${prefix}||' '||n,'CTX-'||${prefix}||'-'||n,'CTX-'||${prefix}||'-'||n,'piece',1000,1500,1,${category.id}
        from generate_series(1,3317) n`;
      const stockRows = productRows.map((p, i) => ({ Code: String(i + 1), 'Product Name': p['Product Name'], 'Buy Price': '1000', 'Sell Price': '1500', Quantity: '2' }));
      const defaults = { batch_number: 'VALIDATION-BATCH', expiry_date: '2029-12-31' };
      const stockStarted = Date.now();
      const stock = await preview('stock', stockRows, branch.id, defaults);
      assert.equal(stock.valid, true, JSON.stringify(stock.rows.find(r => r.errors.length)));
      assert.equal(stock.rows.length, 3317);
      assert.equal(stock.rows[0].quantity, 2);
      console.log('PASS ordinary owner stock validation with 3,317 external codes', { businessType: source.business_type, elapsedMs: Date.now() - stockStarted });
      const duplicate = await preview('stock', [stockRows[0], stockRows[0]], branch.id, defaults);
      assert.equal(duplicate.valid, false);
      assert.match(duplicate.rows[1].errors.join(' '), /Duplicate/);
      const categoryError = await preview('products', [{ ...productRows[0], Category: 'Unmatched category' }]);
      assert.equal(categoryError.valid, false);
      assert.match(categoryError.rows[0].errors.join(' '), /Category/);
      const missing = await preview('stock', [{ ...stockRows[0], Code: 'missing', 'Product Name': 'Not in this catalogue' }], branch.id, defaults);
      assert.equal(missing.valid, false);
      await tx`select set_config('afyadawa.rpc_definer','on',true),set_config('request.jwt.claim.sub',${admin.user_id},true)`;
      const [product] = await tx`select id from products where pharmacy_id=${business} and sku=${'CTX-' + prefix + '-1'}`;
      await tx`insert into inventory_batches(pharmacy_id,product_id,branch_id,batch_number,expiry_date,quantity,cost_per_unit)
        values(${business},${product.id},${other.id},'OTHER-BRANCH','2029-12-31',7,1000)`;
      const foreignStock = await preview('stock', [stockRows[0]], branch.id, defaults);
      assert.equal(foreignStock.valid, false);
      const ownStock = await preview('stock', [stockRows[0]], other.id, defaults);
      assert.equal(ownStock.valid, true);
      await tx`select set_config('afyadawa.rpc_definer','on',true)`;
      assert.equal((await tx`select sum(quantity)::int n from inventory_batches where pharmacy_id=${business}`)[0].n, 7);
      assert.equal((await tx`select count(*)::int n from afyadawa_private.enterprise_imports where business_id=${business}`)[0].n, 0);
      assert.equal((await tx`select count(*)::int n from products where pharmacy_id=${business}`)[0].n, 3317);
      console.log('PASS row errors and branch isolation; validation did not import or change stock', source.business_type);
    }
    throw rollback;
  }); } catch (error) { if (error !== rollback) throw error; }
  await db.begin('read only', async tx => {
    await tx`select set_config('afyadawa.rpc_definer','on',true)`;
    assert.equal((await tx`select count(*)::int n from pharmacies where id=any(${fixtureIds}::uuid[])`)[0].n, 0);
  });
  console.log('PASS supplier/pharmacy native validation fixtures rolled back; no emails, AI or existing-business mutations.');
} finally { await db.end(); }
