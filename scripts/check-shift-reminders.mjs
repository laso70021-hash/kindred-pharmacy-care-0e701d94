import { createClient } from '@supabase/supabase-js';
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const { data: config, error } = await db.rpc('get_shift_start_delivery_config');
if (error || !config?.worker_url) throw new Error('Reminder configuration unavailable.');
const unauthorized = await fetch(config.worker_url, { method: 'POST', body: '{}' });
const ready = await fetch(config.worker_url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-reminder-secret': config.cron_secret }, body: JSON.stringify({ dryRun: true }), signal: AbortSignal.timeout(30000) });
const result = await ready.json();
console.log(JSON.stringify({ unauthorizedStatus: unauthorized.status, authorizedStatus: ready.status, ...result }));
if (unauthorized.status !== 401 || !ready.ok || !result.ready) process.exitCode = 1;
