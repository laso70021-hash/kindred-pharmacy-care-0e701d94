import { supabase } from '@/integrations/supabase/client';
export const localStockEnabled = import.meta.env.DEV && import.meta.env['VITE_LOCAL_STOCK_WORKFLOW'] === '1';

/** No remote-write fallback: an unavailable sandbox must fail closed. */
export async function localStockRpc(operation: string, args: object) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Sign in to use the local stock workspace');
  const response = await fetch('/_local/stock', { method: 'POST', headers: {
    'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}`,
  }, body: JSON.stringify({ operation, args }) });
  const result = await response.json();
  if (!response.ok && !result.error) throw new Error('Local stock database is unavailable');
  return result;
}
