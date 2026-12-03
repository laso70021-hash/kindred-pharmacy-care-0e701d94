// Development-only stock gateway. Every write targets the loopback PostgreSQL copy.
import { loadEnv } from 'vite';
import { startLocalStockDatabase } from './local-stock-db.mjs';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';

export function localStockPlugin() {
  let env;
  return {
    name: 'afyadawa-local-stock',
    apply: 'serve',
    configResolved(config) { env = loadEnv(config.mode, config.root, ''); },
    async configureServer(server) {
      if (env.VITE_LOCAL_STOCK_WORKFLOW !== '1') return;
      // Vite can reload configuration without exiting Node. Keep one cluster across reloads;
      // EmbeddedPostgres shuts it down with the process, not with a replaced HTTP server.
      const databaseKey=Symbol.for('afyadawa.local-stock-database');
      const db=await (globalThis[databaseKey]??=startLocalStockDatabase().catch(error=>{delete globalThis[databaseKey];throw error;}));
      server.middlewares.use('/_local/stock', async (req, res) => {
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        try {
          if (req.method !== 'POST') throw new Error('POST required');
          const origin = new URL(req.headers.origin ?? 'http://invalid');
          if (!['127.0.0.1', 'localhost'].includes(origin.hostname) || origin.host !== req.headers.host)
            throw new Error('Local requests only');
          const authorization = req.headers.authorization;
          if (!authorization?.startsWith('Bearer ')) throw new Error('Sign in required');
          let body = '';
          for await (const chunk of req) { body += chunk; if (body.length > 15*1024*1024) throw new Error('Request too large'); }
          const { operation, args } = JSON.parse(body);
          if(!['upload_subscription_receipt','upload_order_receipt'].includes(operation)&&body.length>200000)throw new Error('Request too large');
          const signatures = {
            report_order_item_issues: ['_order','_items','_note'],
            order_resolution_action: ['_order','_action','_note','_expected'],
            order_resolution_details: ['_order'],
            order_resolution_cases: ['_pharmacy','_branch'],
            confirm_order_receipt: ['_order','_review','_note'],
            send_business_message: ['_buyer','_supplier','_side','_body','_request'],
            business_chat_messages: ['_buyer','_supplier','_side'],
            business_conversations: ['_pharmacy'],
            business_chat_heartbeat: ['_pharmacy','_client','_active'],
            business_partner_online: ['_buyer','_supplier','_side'],
            order_fulfillment: ['_pharmacy','_side','_branch','_order'],
            workspace_products: ['_pharmacy','_branches','_catalogue','_from','_to'],
            workspace_batches: ['_pharmacy','_branches','_from','_to'],
            inventory_reservations: ['_pharmacy','_branches'],
            stock_request_catalogue: ['_pharmacy','_to_branch','_from_branch'],
            request_stock_transfer: ['_pharmacy','_to_branch','_from_branch','_items','_priority','_reason','_notes'],
            submit_stock_request: ['_pharmacy','_to_branch','_from_branch','_items','_priority','_reason','_notes','_required_by','_key'],
            review_stock_transfer: ['_transfer','_decision','_from_branch','_items','_note'],
            dispatch_stock_transfer: ['_transfer','_note'],
            receive_stock_transfer: ['_transfer','_items','_note'],
            report_stock_receipt_discrepancy: ['_transfer','_items','_note'],
            resolve_stock_receipt_discrepancy: ['_transfer','_items','_note'],
            list: ['_pharmacy','_branch'],
            cancel_stock_transfer: ['_transfer','_note'],
            stock_order_catalogue: ['_buyer','_branch'],
            submit_restock_order: ['_buyer','_supplier','_branch','_items','_note','_target','_revision','_key'],
            share_business_stock: ['_source','_buyer','_enabled'],
            orders: ['_pharmacy','_side','_branch'],
            order_events: ['_pharmacy','_side'],
            send_wholesale_quote: ['_order','_prices','_note','_decline'],
            respond_wholesale_quote: ['_order','_accept','_method','_reference','_receipt_path'],
            review_wholesale_order: ['_order','_decision','_note'],
            advance_wholesale_order: ['_order','_status','_note'],
            receive_wholesale_order: ['_order','_note'],
            wholesale_order_export: ['_order'],
            report_order_receipt_discrepancy: ['_order','_note'],
            resolve_order_receipt_discrepancy: ['_order','_note'],
            wholesale_order_readers: ['_order','_mark'],
            wholesale_product_profit_costs: ['_pharmacy','_starts_at','_ends_at'],
            subscription_checkout_quote: ['_pharmacy','_plan_slug','_months'],
            submit_subscription_checkout: ['_pharmacy','_plan_slug','_months','_method','_reference','_receipt_path','_expected_amount'],
            local_subscription_payments: ['_pharmacy'],
            upload_subscription_receipt: ['_pharmacy','_name','_mime','_base64'],
            download_subscription_receipt: ['_receipt_path'],
            download_order_receipt: ['_receipt_path'],
            upload_order_receipt: ['_buyer','_branch','_mime','_base64'],
            submit_marketplace_order: ['_buyer','_supplier','_branch','_items','_mode','_method','_reference','_receipt_path','_contact','_request'],
            order_ledger: ['_pharmacy','_side','_branch'],
          };
          if (!Object.hasOwn(signatures, operation) || !args || typeof args !== 'object') throw new Error('Unsupported local operation');
          const headers = { apikey: env.SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY,
            Authorization: authorization, 'Content-Type': 'application/json' };
          const identity = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, { headers });
          if (!identity.ok) throw new Error('Sign in again to use the local stock workspace');
          const user = await identity.json();
          if (!user.id) throw new Error('Sign in required');
          const transfer = args._transfer ? (await db.sql`select pharmacy_id,to_branch_id,from_branch_id from public.stock_transfers where id=${args._transfer}`)[0] : null;
          const receiptOrder=operation==='download_order_receipt'?(await db.sql`select id from public.wholesale_orders where receipt_path=${args._receipt_path} limit 1`)[0]:null;
          const lookupOrder=args._order??receiptOrder?.id;
          const order = lookupOrder ? (await db.sql`select buyer_pharmacy_id,supplier_id,branch_id from public.wholesale_orders where id=${lookupOrder}`)[0] : null;
          const sourceAction=['send_wholesale_quote','review_wholesale_order','advance_wholesale_order','resolve_order_receipt_discrepancy'].includes(operation);
          const receipt=operation==='download_subscription_receipt'?(await db.sql`select pharmacy_id from public.subscription_payments where receipt_path=${args._receipt_path} limit 1`)[0]:null;
          const chatOperation=['send_business_message','business_chat_messages','business_partner_online'].includes(operation);
          const pharmacy = (chatOperation?(args._side==='supplier'?args._supplier:args._buyer):null) ?? transfer?.pharmacy_id ?? receipt?.pharmacy_id ?? args._pharmacy ?? (operation==='share_business_stock'?args._source:args._buyer) ?? (order ? sourceAction ? order.supplier_id : order.buyer_pharmacy_id : null);
          const branch = operation === 'dispatch_stock_transfer' ? transfer?.from_branch_id
            : operation === 'review_stock_transfer' ? args._from_branch || transfer?.from_branch_id || transfer?.to_branch_id
            : transfer?.to_branch_id ?? args._to_branch ?? args._branch ?? (order && !sourceAction ? order.branch_id : null);
          const permission = chatOperation?(operation==='send_business_message'?'procurement.manage':'procurement.view'):operation==='order_fulfillment'?(args._side==='supplier'?'procurement.view':'inventory.view'):({report_order_item_issues:'procurement.receive',confirm_order_receipt:'procurement.receive',order_resolution_action:'procurement.receive',order_resolution_details:'inventory.view',order_resolution_cases:'inventory.view',business_conversations:'procurement.view',business_chat_heartbeat:'procurement.view',workspace_products:'inventory.view',workspace_batches:'inventory.view',inventory_reservations:'inventory.view', list: 'inventory.view', stock_request_catalogue: 'inventory.transfer', request_stock_transfer: 'inventory.transfer',submit_stock_request:'inventory.transfer',
            review_stock_transfer: 'inventory.approve_transfer', dispatch_stock_transfer: 'inventory.dispatch',
            receive_stock_transfer: 'inventory.receive', report_stock_receipt_discrepancy: 'inventory.receive',
            resolve_stock_receipt_discrepancy: 'inventory.approve_transfer', cancel_stock_transfer: 'inventory.transfer',
            stock_order_catalogue:'procurement.view',submit_restock_order:'procurement.manage',share_business_stock:'procurement.manage',
            download_order_receipt:'procurement.view',orders:'procurement.view',order_ledger:'procurement.view',submit_marketplace_order:'procurement.manage',upload_order_receipt:'procurement.manage',order_events:'procurement.view',send_wholesale_quote:'procurement.manage',respond_wholesale_quote:'procurement.manage',
            review_wholesale_order:'procurement.manage',advance_wholesale_order:'deliveries.manage',receive_wholesale_order:'procurement.receive',wholesale_order_export:'reports.export',
            report_order_receipt_discrepancy:'procurement.receive',resolve_order_receipt_discrepancy:'procurement.manage',wholesale_order_readers:'procurement.view',wholesale_product_profit_costs:'reports.finance' })[operation];
          // Read-only live authorization check prevents stale local membership granting access.
          const billing=['subscription_checkout_quote','submit_subscription_checkout','local_subscription_payments','upload_subscription_receipt','download_subscription_receipt'].includes(operation);
          const permissionResponse = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${billing?'can_manage_business_subscription':'has_business_permission'}`, {
            method: 'POST', headers, body: JSON.stringify(billing?{_pharmacy:pharmacy}:{ _pharmacy: pharmacy, _branch: branch, _permission: permission,
              _write: !['list','stock_request_catalogue','stock_order_catalogue','order_resolution_details','order_resolution_cases','business_chat_messages','business_partner_online','business_conversations','business_chat_heartbeat','order_fulfillment','workspace_products','workspace_batches','inventory_reservations','orders','order_ledger','download_order_receipt','order_events','wholesale_order_export','wholesale_product_profit_costs'].includes(operation) }),
          });
          let authorized=permissionResponse.ok && await permissionResponse.json()===true;
          if(['workspace_products','workspace_batches','inventory_reservations'].includes(operation)&&Array.isArray(args._branches)&&args._branches.length){
            authorized=true;for(const id of args._branches){const check=await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/has_business_permission`,{method:'POST',headers,body:JSON.stringify({_pharmacy:pharmacy,_branch:id,_permission:'inventory.view',_write:false})});if(!check.ok||await check.json()!==true){authorized=false;break;}}
          }
          if(!authorized&&order&&operation==='order_resolution_details'){const check=await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/has_business_permission`,{method:'POST',headers,body:JSON.stringify({_pharmacy:order.buyer_pharmacy_id,_branch:order.branch_id,_permission:'procurement.view',_write:false})});authorized=check.ok&&await check.json()===true;}
          if(!authorized&&operation==='order_resolution_cases'){for(const scope of [args._branch??null,null]){const check=await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/has_business_permission`,{method:'POST',headers,body:JSON.stringify({_pharmacy:pharmacy,_branch:scope,_permission:'procurement.view',_write:false})});if(check.ok&&await check.json()===true){authorized=true;break;}}}
          if(!authorized&&order&&['order_resolution_action','order_resolution_details'].includes(operation)){const check=await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/has_business_permission`,{method:'POST',headers,body:JSON.stringify({_pharmacy:order.supplier_id,_branch:null,_permission:operation==='order_resolution_action'?'procurement.manage':'procurement.view',_write:operation==='order_resolution_action'})});authorized=check.ok&&await check.json()===true;}
          if (!authorized && order && ['wholesale_order_export','wholesale_order_readers','download_order_receipt'].includes(operation)) {
            const sourcePermission=await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/has_business_permission`,{method:'POST',headers,body:JSON.stringify({_pharmacy:order.supplier_id,_branch:null,_permission:permission,_write:false})});
            authorized=sourcePermission.ok && await sourcePermission.json()===true;
          }
          if (!authorized) throw new Error(billing?'Business owner access is required for subscription payment proofs.':`Current business authorization required: ${permission}`);
          if(['download_subscription_receipt','download_order_receipt'].includes(operation)){
            if((!receipt&&!receiptOrder)||typeof args._receipt_path!=='string'||!/^[a-f0-9-]{36}\/[a-f0-9-]{36}\.(pdf|png|jpg|webp)$/.test(args._receipt_path))throw new Error('Receipt is unavailable');
            const file=await readFile(resolve('.local-stock','receipts',args._receipt_path));
            const ext=args._receipt_path.split('.').at(-1),mime=ext==='pdf'?'application/pdf':ext==='jpg'?'image/jpeg':`image/${ext}`;
            res.end(JSON.stringify({data:{mime,base64:file.toString('base64')},error:null}));return;
          }
          if(['upload_subscription_receipt','upload_order_receipt'].includes(operation)) {
            const ext=({'image/png':'png','image/jpeg':'jpg','image/webp':'webp','application/pdf':'pdf'})[args._mime];
            if(!ext||typeof args._base64!=='string'||!/^[A-Za-z0-9+/]*={0,2}$/.test(args._base64))throw new Error('Choose an image or PDF up to 10 MB');
            const bytes=Buffer.from(args._base64,'base64');
            if(!bytes.length||bytes.length>10*1024*1024)throw new Error('Choose an image or PDF up to 10 MB');
            const path=`${user.id}/${randomUUID()}.${ext}`;
            await mkdir(resolve('.local-stock','receipts',user.id),{recursive:true});
            await writeFile(resolve('.local-stock','receipts',path),bytes,{flag:'wx'});
            await db.sql`insert into storage.objects(id,bucket_id,name,owner_id) values(${randomUUID()},'payment-receipts',${path},${user.id})`;
            res.end(JSON.stringify({data:path,error:null}));return;
          }
          for(const additional of ({stock_order_catalogue:['prices.buying'],submit_restock_order:['procurement.view','prices.buying'],resolve_stock_receipt_discrepancy:['inventory.receive'],wholesale_product_profit_costs:['procurement.view','prices.selling','prices.buying']})[operation]??[]) {
            const check=await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/has_business_permission`,{method:'POST',headers,body:JSON.stringify({_pharmacy:pharmacy,_branch:branch,_permission:additional,_write:false})});
            if(!check.ok||await check.json()!==true) throw new Error(`Current business authorization required: ${additional}`);
          }
          if(args._from_branch) {
            const check=await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/can_access_branch`,{method:'POST',headers,body:JSON.stringify({_pharmacy:pharmacy,_branch:args._from_branch})});
            if(!check.ok||await check.json()!==true) throw new Error('Current source branch authorization required');
          }
          if(operation==='share_business_stock') {
            const owner=await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/is_pharmacy_owner`,{method:'POST',headers,body:JSON.stringify({_pharmacy_id:pharmacy})});
            let canShare=owner.ok&&await owner.json()===true;
            if(!canShare){const platform=await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/is_platform_admin`,{method:'POST',headers,body:'{}'});canShare=platform.ok&&await platform.json()===true;}
            if(!canShare)throw new Error('Only the current source owner can share its catalogue');
          }
          const result = await db.sql.begin(async tx => {
            await tx`select set_config('request.jwt.claims',${JSON.stringify({ sub: user.id, role: 'authenticated' })},true)`;
            await tx.unsafe('set local role authenticated');
            if(operation==='order_ledger')return await tx`select o.id,o.order_number,o.status,o.created_at,o.branch_id,coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'product_name',i.product_name,'quantity',i.quantity) order by i.id) from public.wholesale_order_items i where i.order_id=o.id),'[]') wholesale_order_items from public.wholesale_orders o where (case when ${args._side}='supplier' then o.supplier_id=${pharmacy}::uuid else o.buyer_pharmacy_id=${pharmacy}::uuid end) and (${args._side}='supplier' or ${args._branch??null}::uuid is null or o.branch_id=${args._branch??null}::uuid) order by o.created_at desc`;
            if(operation==='local_subscription_payments')return await tx`select * from public.subscription_payments where pharmacy_id=${pharmacy} order by created_at desc`;
            if (operation === 'orders') {
              return await tx`select o.*,coalesce((select jsonb_agg(i) from public.wholesale_order_items i where i.order_id=o.id),'[]') wholesale_order_items,
                (select to_jsonb(d) from public.order_receipt_discrepancies d where d.order_id=o.id) receipt_discrepancy
                from public.wholesale_orders o where (case when ${args._side}='supplier' then o.supplier_id=${pharmacy}::uuid else o.buyer_pharmacy_id=${pharmacy}::uuid end)
                and (${args._side}='supplier' or ${args._branch??null}::uuid is null or o.branch_id=${args._branch??null}::uuid) order by o.created_at desc`;
            }
            if (operation === 'order_events') return await tx`select e.* from public.wholesale_order_events e join public.wholesale_orders o on o.id=e.order_id where (case when ${args._side}='supplier' then o.supplier_id=${pharmacy}::uuid else o.buyer_pharmacy_id=${pharmacy}::uuid end) order by e.created_at`;
            if (operation === 'list') {
              return await tx`select t.*,coalesce((select jsonb_agg(to_jsonb(i)||jsonb_build_object('products',jsonb_build_object('name',p.name,'sku',p.sku),'stock_transfer_batches',coalesce((select jsonb_agg(b) from public.stock_transfer_batches b where b.item_id=i.id),'[]'))) from public.stock_transfer_items i join public.products p on p.id=i.product_id where i.transfer_id=t.id),'[]') stock_transfer_items,
                coalesce((select jsonb_agg(e order by e.created_at) from public.stock_transfer_events e where e.transfer_id=t.id),'[]') stock_transfer_events,
                (select to_jsonb(d) from public.stock_receipt_discrepancies d where d.transfer_id=t.id) receipt_discrepancy
                from public.stock_transfers t where t.pharmacy_id=${pharmacy} and (${args._branch ?? null}::uuid is null or t.from_branch_id=${args._branch ?? null}::uuid or t.to_branch_id=${args._branch ?? null}::uuid) order by t.created_at desc`;
            }
            const names = signatures[operation];
            const values = names.map(name => ['_items','_prices','_contact','_review'].includes(name) ? tx.json(args[name]) : args[name] ?? null);
            if(['stock_order_catalogue','wholesale_product_profit_costs','workspace_products','workspace_batches','inventory_reservations','business_chat_messages'].includes(operation)){const rows=await tx.unsafe(`select * from public.${operation}(${names.map((_,i)=>`$${i+1}`).join(',')})`,values);return ['workspace_products','workspace_batches'].includes(operation)?rows.map(row=>row[operation]):rows;}
            const rows = await tx.unsafe(`select public.${operation}(${names.map((_,i)=>`$${i+1}`).join(',')}) result`,values);
            return rows[0].result;
          });
          res.end(JSON.stringify({ data: result, error: null }));
        } catch (error) {
          res.statusCode = 400;
          res.end(JSON.stringify({ data: null, error: { message: error instanceof Error ? error.message : 'Local operation failed' } }));
        }
      });
    },
  };
}
