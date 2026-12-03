// Isolated local PostgreSQL. Never connects to, migrates or writes a hosted database.
import EmbeddedPostgres from 'embedded-postgres';
import postgres from 'postgres';
import { readFile, mkdir, access, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { randomBytes } from 'node:crypto';

export async function startLocalStockDatabase() {
  const root = resolve('.local-stock');
  await mkdir(root, { recursive: true });
  let password;
  try { password = await readFile(resolve(root, 'password'), 'utf8'); }
  catch { password = randomBytes(32).toString('hex'); await writeFile(resolve(root, 'password'), password); }
  // A previous dev process may leave its persistent cluster running. Reuse only this
  // workspace's authenticated loopback cluster, preserving local orders and receipts.
  const existing = postgres({ host: '127.0.0.1', port: 55432, database: 'postgres', username: 'postgres', password, max: 4, connect_timeout: 2, onnotice: () => {} });
  try {
    const [{ data_directory }] = await existing`show data_directory`;
    if (resolve(data_directory).toLowerCase() !== resolve(root, 'pg').toLowerCase()) {
      await existing.end();
      throw new Error('Port 55432 belongs to a different database; existing records were preserved.');
    }
    return { sql: existing, stop: async () => { await existing.end(); } };
  } catch (error) {
    await existing.end();
    if (error?.message?.includes('different database')) throw error;
  }
  const pg = new EmbeddedPostgres({ databaseDir: resolve(root, 'pg'), user: 'postgres', password,
    port: 55432, persistent: true, autoRehydrateSymlinks: true,
    postgresFlags: ['-h', '127.0.0.1'], onLog: () => {}, onError: () => {} });
  try { await access(resolve(root, 'pg', 'PG_VERSION')); } catch { await pg.initialise(); }
  await pg.start();
  const sql = postgres({ host: '127.0.0.1', port: 55432, database: 'postgres', username: 'postgres', password, max: 4, onnotice: () => {} });
  return { sql, stop: async () => { await sql.end(); await pg.stop(); } };
}

export async function restoreStockSnapshot(sql) {
  const snapshot = JSON.parse(await readFile('tmp/stock-schema.local.json', 'utf8'));
  const data = JSON.parse(await readFile('tmp/stock-data.local.json', 'utf8'));
  Object.assign(data.tables, JSON.parse(await readFile('tmp/stock-extra.local.json', 'utf8')));
  if ((await sql`select to_regclass('public.stock_transfers') as present`)[0].present)
    throw new Error('Local stock database already initialized. Existing local records were preserved.');
  await sql.begin(async tx => {
    await tx.unsafe(`set check_function_bodies=off;
      do $$ begin
        if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
        if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
        if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if;
      end $$;
      create schema auth; create schema extensions; create schema afyadawa_private;
      create extension pgcrypto with schema extensions;
      create extension "uuid-ossp" with schema extensions;
      create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_app_meta_data jsonb,raw_user_meta_data jsonb);
      grant usage on schema auth,public to authenticated;
    `);
    for (const statement of snapshot.enums) await tx.unsafe(statement);
    for (const table of snapshot.tables) await tx.unsafe(table.ddl);
    for (const statement of JSON.parse(await readFile('tmp/stock-identities.local.json','utf8'))) await tx.unsafe(statement);
    // Functions use the exact source definitions; no authorization stand-ins.
    for (const statement of snapshot.functions) await tx.unsafe(statement);
    for (const statement of snapshot.defaults) await tx.unsafe(statement);
    for (const user of data.users) await tx`insert into auth.users(id) values(${user.id})`;
    for (const [table, rows] of Object.entries(data.tables)) {
      if (!rows.length) continue;
      await tx.unsafe(`insert into public."${table}" select * from jsonb_populate_recordset(null::public."${table}",$1::jsonb)`, [tx.json(rows)]);
    }
    const reservations=JSON.parse(await readFile('tmp/stock-reserves.local.json','utf8'));
    if(reservations.length) await tx`insert into afyadawa_private.continuity_reservations select * from jsonb_populate_recordset(null::afyadawa_private.continuity_reservations,${tx.json(reservations)})`;
    for (const statement of snapshot.constraints.filter(s => !s.includes('FOREIGN KEY'))) await tx.unsafe(statement);
    for (const statement of JSON.parse(await readFile('tmp/stock-indexes.local.json', 'utf8'))) await tx.unsafe(statement);
    for (const statement of snapshot.constraints.filter(s => s.includes('FOREIGN KEY'))) await tx.unsafe(statement);
    for (const statement of snapshot.triggers) await tx.unsafe(statement);
    for (const statement of snapshot.policies) await tx.unsafe(statement);
    for (const table of snapshot.tables) {
      await tx.unsafe(`alter table "${table.schema}"."${table.name}" enable row level security`);
    }
    await tx.unsafe('grant select on all tables in schema public to authenticated; grant execute on all functions in schema public,auth to authenticated; revoke all on all functions in schema afyadawa_private from public,authenticated,anon;');
    await tx.unsafe(await readFile('supabase/migrations/20261203132519_stock_request_receipt_controls.sql', 'utf8'));
    await tx.unsafe(await readFile('supabase/migrations/20261203135921_supplier_profit_admin_access.sql', 'utf8'));
  });
}

if (process.argv[1]?.endsWith('local-stock-db.mjs')) {
  const db = await startLocalStockDatabase();
  try {
    if (process.argv.includes('--restore')) {
      await restoreStockSnapshot(db.sql);
      console.log('Restored read-only source snapshot and installed the new migration locally.');
    } else {
      console.log('Local stock PostgreSQL listening on 127.0.0.1:55432.');
      await new Promise(resolve => { process.once('SIGINT', resolve); process.once('SIGTERM', resolve); });
    }
  } finally { await db.stop(); }
}
