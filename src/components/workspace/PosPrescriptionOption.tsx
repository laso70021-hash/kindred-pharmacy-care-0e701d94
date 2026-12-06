import { FileText } from 'lucide-react';

export function PosPrescriptionOption({selected,disabled,canAttach,onChange,onAttach,onQueue}:{selected:boolean;disabled:boolean;canAttach:boolean;onChange:(selected:boolean)=>void;onAttach:()=>void;onQueue?:(()=>void)|undefined}) {
  if(!canAttach&&!onQueue)return null;
  return <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 space-y-2">
    <div className="flex items-center justify-between gap-2 text-xs font-bold"><span>Prescription handling</span><span className="bd-pill bd-pill-amber">{selected?'Review pending':'Optional'}</span></div>
    <label className="flex items-center gap-2 text-xs font-semibold"><input type="checkbox" checked={selected} disabled={disabled} onChange={event=>onChange(event.target.checked)}/>Use prescription queue for this sale</label>
    {selected?<><p className="text-[11px] text-amber-900">Send this sale for pharmacist review. AI transcription is a draft for professional review.</p><div className="flex flex-wrap gap-2">{canAttach&&<button type="button" className="bd-button" disabled={disabled} onClick={onAttach}><FileText size={12}/>Attach Rx photo</button>}{onQueue&&<button type="button" className="bd-button" disabled={disabled} onClick={onQueue}>Open prescription queue →</button>}</div></>:<p className="text-[11px] text-amber-900">Checkout can continue without using the prescription queue.</p>}
  </div>;
}
