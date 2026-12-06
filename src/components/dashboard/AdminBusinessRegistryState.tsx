import { Loader2 } from 'lucide-react';
import { errorText } from '@/components/workspace/ws-ui';

export function AdminBusinessRegistryState({loading,error,total,inPeriod,visible,onRetry,onShowAll}:{loading:boolean;error:unknown;total:number;inPeriod:number;visible:number;onRetry:()=>void;onShowAll:()=>void}) {
  if(loading && !total) return <div role="status" className="flex items-center justify-center gap-2 p-8 text-center text-xs text-slate-500"><Loader2 aria-hidden="true" className="h-4 w-4 animate-spin text-blue-600 motion-reduce:animate-none"/>Loading businesses…</div>;
  if(error) return <div role="alert" className="space-y-2 p-8 text-center text-xs text-slate-600"><p>Businesses could not be loaded. {errorText(error)}</p><button type="button" className="font-bold text-blue-600 hover:underline" onClick={onRetry}>Try again</button></div>;
  if(visible) return null;
  return <div className="space-y-2 p-8 text-center text-xs text-slate-500">{!total?<p>No businesses registered yet. Click &quot;Register New Pharmacy&quot;.</p>:!inPeriod?<><p>No businesses were registered in the selected dates.</p><button type="button" className="font-bold text-blue-600 hover:underline" onClick={onShowAll}>Show all businesses</button></>:<p>No businesses match your search.</p>}</div>;
}
