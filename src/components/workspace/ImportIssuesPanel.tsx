import { useMemo, useState } from 'react';
import { Sparkles, AlertTriangle, Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { ImportIssue, IssueCategory } from '@/lib/import-issues';

const TABS: { k: 'all' | IssueCategory; l: string }[] = [
  { k: 'all', l: 'All problems' }, { k: 'product', l: 'Product' }, { k: 'batch', l: 'Batch & expiry' }, { k: 'stock', l: 'Stock' },
  { k: 'pricing', l: 'Pricing' }, { k: 'supplier', l: 'Supplier' }, { k: 'duplicate', l: 'Duplicates' }, { k: 'file', l: 'File' },
];

export function ImportIssuesPanel({ issues, validCount, excludedCount, onSet, onExclude, onRestoreAll }: {
  issues: ImportIssue[]; validCount: number; excludedCount: number;
  onSet: (index: number, column: string, value: string) => void; onExclude: (index: number) => void; onRestoreAll: () => void;
}) {
  const [tab, setTab] = useState<'all' | IssueCategory>('all');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<Record<string, string>>({});
  const shown = useMemo(() => issues.filter(i => (tab === 'all' || i.category === tab) && `${i.row} ${i.product} ${i.column} ${i.explanation}`.toLowerCase().includes(q.toLowerCase())), [issues, tab, q]);
  const errors = issues.filter(i => i.severity === 'error').length;
  return (
    <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-4 space-y-3">
      <div className="flex items-center gap-2 font-black text-sm"><Sparkles className="w-4 h-4 text-blue-600" /> Afyadawa AI – Import Assistant</div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
        <div className="rounded-lg bg-white p-2"><div className="text-lg font-black text-emerald-600">{validCount}</div><div className="text-[11px] text-slate-500">Ready rows</div></div>
        <div className="rounded-lg bg-white p-2"><div className="text-lg font-black text-rose-600">{errors}</div><div className="text-[11px] text-slate-500">Errors</div></div>
        <div className="rounded-lg bg-white p-2"><div className="text-lg font-black text-amber-600">{issues.length - errors}</div><div className="text-[11px] text-slate-500">Warnings</div></div>
        <div className="rounded-lg bg-white p-2"><div className="text-lg font-black text-slate-600">{excludedCount}</div><div className="text-[11px] text-slate-500">Skipped rows</div></div>
      </div>
      <p className="text-xs text-slate-600">I have not changed any record. Pick a fix for each problem; nothing is applied until you click it. Skipped rows are kept out of this import so the rest can be saved.{excludedCount > 0 && <> <button className="underline font-bold" onClick={onRestoreAll}>Bring back skipped rows</button></>}</p>
      <div className="flex flex-wrap gap-1">{TABS.map(t => { const n = t.k === 'all' ? issues.length : issues.filter(i => i.category === t.k).length; return n || t.k === 'all' ? <button key={t.k} onClick={() => setTab(t.k)} className={`px-2.5 py-1 rounded-full text-xs font-bold ${tab === t.k ? 'bg-blue-600 text-white' : 'bg-white text-slate-600'}`}>{t.l} ({n})</button> : null; })}</div>
      <input className="w-full border border-input rounded-lg px-3 py-1.5 text-sm bg-background" placeholder="Search row, product, column…" value={q} onChange={e => setQ(e.target.value)} />
      <ul className="space-y-2 max-h-[28rem] overflow-auto">
        {shown.slice(0, 200).map(i => (
          <li key={i.id} className="rounded-lg bg-white border border-slate-200 p-3 text-sm space-y-2">
            <div className="flex items-start gap-2">{i.severity === 'error' ? <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" /> : <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />}
              <div className="min-w-0"><div className="font-bold">{i.row ? `Row ${i.row} · ` : ''}{i.product}</div>
                <div className="text-xs text-slate-500">Field <b>{i.column}</b> · Original value: <code className="bg-slate-100 px-1 rounded">{i.original || '(empty)'}</code></div>
                <div className="text-xs mt-1">{i.explanation}</div></div></div>
            {i.index >= 0 && <div className="flex flex-wrap items-center gap-2">
              {i.actions.map((a, n) => a.kind === 'edit'
                ? <span key={n} className="flex items-center gap-1"><input aria-label={`Fix row ${i.row} ${i.column}`} className="border border-input rounded px-2 py-1 text-xs w-36 bg-background" placeholder={a.label} value={editing[i.id] ?? ''} onChange={e => setEditing(s => ({ ...s, [i.id]: e.target.value }))} /><Button size="sm" variant="outline" disabled={!editing[i.id]} onClick={() => onSet(i.index, i.column, editing[i.id]!)}>Apply</Button></span>
                : a.kind === 'set' ? <Button key={n} size="sm" variant="outline" onClick={() => onSet(i.index, i.column, a.value)}>{a.label}</Button>
                : <Button key={n} size="sm" variant="ghost" onClick={() => onExclude(i.index)}>{a.label}</Button>)}
            </div>}
          </li>))}
        {shown.length > 200 && <li className="text-xs text-slate-500">Showing 200 of {shown.length}. Use search or tabs to narrow.</li>}
        {shown.length === 0 && <li className="text-xs text-slate-500">No problems here.</li>}
      </ul>
    </div>
  );
}
