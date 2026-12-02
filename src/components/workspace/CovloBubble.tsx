import { useFloatingPosition } from '@/hooks/useFloatingPosition';
import { useEffect, useRef, useState } from 'react';
import { Bot, Send, X, Sparkles } from 'lucide-react';
import { askCovlo } from '@/lib/covlo.functions';
import { readCovloStream } from '@/lib/covlo-client';
import { CovloAvatar } from './CovloAvatar';
import { useOnline } from '@/hooks/useOnline';
import type { Workspace } from '@/lib/pharmacy-types';

type Msg = { role: 'user' | 'assistant'; content: string };
const QUICK = [
  'Give me today\'s top 5 recommendations for my business',
  'Which products should I reorder first?',
  'Which stock expires soon and what should I do?',
  'How do I import products with opening stock?',
];

/** Floating Covlo bubble: answers platform and business questions from live data on every workspace page. */
export function CovloBubble({ ws, onOpenWorkspace }: { ws: Workspace; onOpenWorkspace?:()=>void }) {
  const online = useOnline();
  const floating = useFloatingPosition();
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [thread, setThread] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [msgs, busy]);
  useEffect(() => { setMsgs([]); setThread(null); }, [ws.id, ws.active_branch_id]);

  const send = async (text: string) => {
    const t = text.trim(); if (!t || busy || !online) return;
    setMsgs((m) => [...m, { role: 'user', content: t }]); setDraft(''); setBusy(true);
    try {
      const r = await askCovlo({ data: { pharmacyId: ws.id, branchId:ws.active_branch_id??null, threadId: thread, message: t } });
      setThread(r.threadId);
      let reply = '';
      setMsgs(m => [...m, { role: 'assistant', content: '' }]);
      await readCovloStream(r.stream, event => {
        if (event.type === 'text') { reply += event.text; setMsgs(m => [...m.slice(0, -1), { role: 'assistant', content: reply }]); }
        if (event.type === 'done') setMsgs(m => [...m.slice(0, -1), { role: 'assistant', content: reply + '\n\nSources / data coverage:\n' + event.sources.join('\n') }]);
      });
    } catch (e) {
      setMsgs((m) => [...m, { role: 'assistant', content: e instanceof Error ? e.message : 'Covlo could not answer right now.' }]);
    } finally { setBusy(false); }
  };

  return (
    <div className="fixed bottom-5 right-5 z-50 print:hidden" style={floating.position ? { left: floating.position.x, top: floating.position.y, right: 'auto', bottom: 'auto' } : undefined}>
      {open && (
        <div className="fixed bottom-24 right-3 sm:right-5 w-[min(380px,calc(100vw-1.5rem))] h-[min(560px,calc(100dvh-7rem))] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
          <div className="bg-blue-600 text-white px-4 py-3 flex items-center gap-2">
            <CovloAvatar className="w-8 h-8" />
            <div className="flex-1"><div className="font-bold text-sm">Covlo AI</div><div className="text-[11px] text-blue-100">Recommendations & help for {ws.name}</div></div>
            <button aria-label="Close Covlo" onClick={() => setOpen(false)}><X className="w-4 h-4" /></button>
          </div>
          {onOpenWorkspace&&<button type="button" className="border-b bg-indigo-50 px-4 py-2 text-left text-xs font-semibold text-indigo-700" onClick={()=>{setOpen(false);onOpenWorkspace();}}>Open voice & document workspace · saved conversations are in History</button>}
          <div className="flex-1 overflow-y-auto p-3 space-y-2 text-sm">
            {msgs.length === 0 && (
              <div className="space-y-2">
                <p className="text-slate-500 text-xs">Ask anything about your stock, sales, orders or how to use Afyadawa. Answers use your live business data.</p>
                {QUICK.map((q) => (
                  <button key={q} onClick={() => void send(q)} className="w-full text-left flex gap-2 items-start px-3 py-2 rounded-xl border border-slate-200 hover:bg-blue-50 text-slate-700 text-xs"><Sparkles className="w-3.5 h-3.5 text-blue-600 mt-0.5 shrink-0" />{q}</button>
                ))}
              </div>
            )}
            {msgs.map((m, i) => (
              <div key={i} className={`whitespace-pre-wrap rounded-xl px-3 py-2 max-w-[90%] ${m.role === 'user' ? 'ml-auto bg-blue-600 text-white' : 'bg-slate-100 text-slate-800'}`}>{m.content}</div>
            ))}
            {busy && <div className="bg-slate-100 text-slate-500 rounded-xl px-3 py-2 w-fit text-xs">Covlo is thinking…</div>}
            <div ref={end} />
          </div>
          <form className="border-t border-slate-200 p-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); void send(draft); }}>
            <input aria-label="Ask Covlo" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={4000} placeholder="Ask Covlo…" className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-sm outline-none focus:border-blue-500" />
            <button type="submit" disabled={busy || !online || !draft.trim()} aria-label="Send" className="px-3 rounded-xl bg-blue-600 text-white disabled:opacity-50"><Send className="w-4 h-4" /></button>
          </form>
        </div>
      )}
      <button aria-label={open ? 'Close Covlo AI' : 'Open Covlo AI'} onDragStart={(e) => e.preventDefault()} title="Drag to move; use arrow keys when focused" onPointerDown={floating.onPointerDown} onPointerMove={floating.onPointerMove} onPointerUp={floating.onPointerUp} onPointerCancel={floating.onPointerCancel} onKeyDown={floating.onKeyDown} onClick={() => { if (!floating.consumeDragClick()) setOpen((o) => !o); }} className="touch-none select-none cursor-grab active:cursor-grabbing ml-auto flex items-center justify-center w-14 h-14 rounded-full bg-blue-600 text-white shadow-xl hover:bg-blue-700">
        {open ? <X className="w-6 h-6" /> : <CovloAvatar className="w-12 h-12" />}
      </button>
    </div>
  );
}
