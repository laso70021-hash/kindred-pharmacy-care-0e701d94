// Apply edited feature routines only to the existing loopback sandbox, preserving local records.
import postgres from 'postgres';
import { readFile } from 'node:fs/promises';
const sql=postgres({host:'127.0.0.1',port:55432,database:'postgres',username:'postgres',password:await readFile('.local-stock/password','utf8'),onnotice:()=>{}});
try {
  const source=await readFile('supabase/migrations/20261203165729_stock_request_receipt_controls.sql','utf8');
  await sql.begin(async tx=>{
    if(!(await tx`select to_regclass('afyadawa_private.stock_request_keys') present`)[0].present) {
      await tx.unsafe(source.slice(source.indexOf('alter table public.stock_transfers add column required_delivery_date'),source.indexOf('create function public.submit_stock_request')));
    }
    for(const table of ['order_receipt_discrepancies']) {
      if(!(await tx`select to_regclass(${`public.${table}`}) present`)[0].present) {
        const start=source.indexOf(`create table public.${table}`);
        const end=source.indexOf('create function public.report_order_receipt_discrepancy',start);
        await tx.unsafe(source.slice(start,end));
      }
    }
    await tx.unsafe('drop function if exists public.stock_order_catalogue(uuid,uuid)');
    const finalReceiptInstalled=!!(await tx`select to_regprocedure('public.confirm_order_receipt(uuid,jsonb,text)') present`)[0].present;
    for(const match of source.matchAll(/create (?:or replace )?function public\.[\s\S]*?end \$\$;/g)) {
      if(finalReceiptInstalled&&/function public\.(receive_wholesale_order|resolve_order_receipt_discrepancy)\(/.test(match[0]))continue;
      await tx.unsafe(match[0].replace(/^create function/,'create or replace function'));
    }
    for(const match of source.matchAll(/create policy (\w+) on (public\.\w+)[\s\S]*?;/g)) {
      if(finalReceiptInstalled&&match[2]==='public.order_receipt_discrepancies')continue;
      await tx.unsafe(`drop policy if exists ${match[1]} on ${match[2]}`);
      await tx.unsafe(match[0]);
    }
    // Routines already existed in the source: retain their original ACLs. New routines are authenticated-only.
    for(const match of source.matchAll(/(?:revoke all|grant execute) on function [^;]+;/g)) await tx.unsafe(match[0]);
    await tx.unsafe(await readFile('supabase/migrations/20261203165756_supplier_profit_admin_access.sql','utf8'));
    if(!(await tx`select to_regclass('afyadawa_private.marketplace_order_requests') present`)[0].present)await tx.unsafe(await readFile('supabase/migrations/20261203165806_atomic_marketplace_order_delivery.sql','utf8'));
    await tx.unsafe((await readFile('supabase/migrations/20261203165811_connected_order_fulfillment.sql','utf8')).replaceAll('create function public.','create or replace function public.'));
    if(!finalReceiptInstalled)await tx.unsafe(await readFile('supabase/migrations/20261203173957_order_receipt_resolution_center.sql','utf8'));
    if(!(await tx`select to_regprocedure('public.send_business_message(uuid,uuid,text,text,uuid)') present`)[0].present)await tx.unsafe(await readFile('supabase/migrations/20261203174002_business_chat_and_presence.sql','utf8'));
  });
  console.log('Updated feature routines in loopback database only; local records preserved.');
} finally {await sql.end();}
