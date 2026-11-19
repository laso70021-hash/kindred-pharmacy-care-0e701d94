import { useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getRestockAdvice } from '@/lib/restock-advisor.functions';
import type { RestockLine } from '@/lib/restock-advisor';

const TONE = { urgent: 'bg-rose-100 text-rose-700', soon: 'bg-amber-50 text-amber-700', watch: 'bg-slate-100 text-slate-600' } as const;
export function RestockAdvisor({ pharmacyId, branchId }: { pharmacyId: string; branchId: string }) {
  const run = useServerFn(getRestockAdvice);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ lines: RestockLine[]; summary: string; error: string | null } | null>(null);
  const [err, setErr] = useState('');
  return (
    <div className="bg-white rounded-2xl border border-slate-200/70 shadow-sm p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h3 className="font-bold text-slate-900">AI restock advisor</h3><p className="text-xs text-slate-500">Uses the last 30 days of sales, current stock and stock expiring within 90 days{branchId ? ' for the selected branch' : ''}.</p></div>
        <Button disabled={busy} onClick={async () => { setBusy(true); setErr(''); try { setRes(await run({ data: { pharmacyId, branchId: branchId || null } })); } catch (e) { setErr(e instanceof Error ? e.message : 'Could not get advice'); } finally { setBusy(false); } }}><Sparkles />{busy ? 'Analysing…' : 'Analyse my stock'}</Button>
      </div>
      {err && <p role="alert" className="text-sm text-rose-600">{err}</p>}
      {res && <>
        {res.error && <p className="text-sm text-amber-700">{res.error}</p>}
        {res.summary && <div className="text-sm text-slate-700 whitespace-pre-wrap bg-blue-50/50 rounded-xl p-3">{res.summary}</div>}
        {res.lines.length > 0 && <div className="overflow-auto max-h-80"><table className="w-full text-sm text-left"><thead><tr className="text-xs text-slate-500 border-b"><th className="p-2">Product</th><th>Priority</th><th>In stock</th><th>Sold 30d</th><th>Days left</th><th>Expiring ≤90d</th><th>Order qty</th></tr></thead><tbody>
          {res.lines.map((l) => <tr key={l.id} className="border-b border-slate-100"><td className="p-2 font-semibold">{l.name}</td><td><span className={`px-2 py-0.5 rounded-full text-xs font-bold ${TONE[l.priority]}`}>{l.priority}</span></td><td>{l.stock}</td><td>{l.sold30}</td><td>{l.daysCover ?? '—'}</td><td>{l.expiring90}</td><td className="font-black text-blue-600">{l.suggestQty}</td></tr>)}
        </tbody></table></div>}
      </>}
    </div>
  );
}
