// Development-only, isolated tenant; every product, audit row and fixture rolls back.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import postgres from 'postgres';

const target = process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL;
assert.equal(process.env.CLOUDHIKE_AUTH_DEVELOPMENT, '1');
assert.ok(target && ![process.env.CLOUDHIKE_DIRECT_URL, process.env.CLOUDHIKE_DATABASE_URL].includes(target));
const db = postgres(target, { max: 1, prepare: false, onnotice() {}, connection: { statement_timeout: 300000 } });
const rollback = Error('Verified rollback');
const business = randomUUID();
try {
  assert.equal((await db`select runtime_environment from afyadawa_primary.workspace_state where singleton`)[0].runtime_environment, 'development');
  try {
    await db.begin(async tx => {
      await tx`select set_config('afyadawa.rpc_definer','on',true)`;
      const [admin] = await tx`select user_id from user_roles where role='super_admin' limit 1`;
      assert.ok(admin);
      await tx`select set_config('request.jwt.claim.sub',${admin.user_id},true),set_config('request.jwt.claim.role','authenticated',true)`;
      const [source] = await tx`select id from pharmacies where pharmacy_is_current(id) and owner_id is not null order by created_at limit 1`;
      assert.ok(source);
      await tx`insert into pharmacies(id,name,owner_id,business_type,status,plan_id,trial_ends_at,subscription_ends_at)
        select ${business},'Rollback large import',${admin.user_id},business_type,status,plan_id,trial_ends_at,subscription_ends_at from pharmacies where id=${source.id}`;
      const [branch] = await tx`insert into branches(pharmacy_id,name,code,is_main,is_active) values(${business},'Rollback branch','001',true,true) returning id`;
      await tx`select admin_save_enterprise(${business},0,'{"active":true,"features":["custom_imports"]}',${randomUUID()})`;
      await tx`select set_config('afyadawa.rpc_definer','off',true),set_config('statement_timeout','300000',true)`;
      const prefix = randomUUID();
      const rows = Array.from({ length: 3317 }, (_, i) => ({ 'Product Name': `Bulk regression ${prefix} ${i}`, Barcode: '', Category: '', 'Min Stock': '1', Type: 'Stockable' }));
      const started = Date.now();
      const preview = (await tx`select enterprise_import_preview(${business},${branch.id},'products',${tx.json(rows)},'{}','custom_imports') p`)[0].p;
      assert.equal(preview.valid, true);
      assert.equal(preview.rows.length, rows.length);
      console.log('PASS 3,317-row preview', { elapsedMs: Date.now() - started });
      const request = randomUUID();
      const save = async key => (await tx`select enterprise_commit_import(${business},${branch.id},'products',${tx.json(rows)},'{}','custom_imports',${preview.revision},${key}) result`)[0].result;
      const saved = await save(request);
      assert.equal(saved.saved, rows.length);
      assert.ok(saved.id);
      assert.deepEqual(await save(request), saved);
      await assert.rejects(tx.savepoint(() => save(randomUUID())), /already saved/);
      await tx`select set_config('afyadawa.rpc_definer','on',true)`;
      assert.equal((await tx`select count(*)::int n from products where pharmacy_id=${business}`)[0].n, rows.length);
      assert.equal((await tx`select count(*)::int n from inventory_batches where pharmacy_id=${business}`)[0].n, 0);
      console.log('PASS 3,317 products saved, retry returns the same receipt, repeat file blocked, no opening stock', { elapsedMs: Date.now() - started });
      throw rollback;
    });
  } catch (error) { if (error !== rollback) throw error; }
  await db.begin('read only', async tx => {
    await tx`select set_config('afyadawa.rpc_definer','on',true)`;
    assert.equal((await tx`select count(*)::int n from pharmacies where id=${business}`)[0].n, 0);
    assert.equal((await tx`select count(*)::int n from products where pharmacy_id=${business}`)[0].n, 0);
  });
  console.log('PASS all large-import fixtures rolled back; existing businesses preserved.');
} finally { await db.end(); }
