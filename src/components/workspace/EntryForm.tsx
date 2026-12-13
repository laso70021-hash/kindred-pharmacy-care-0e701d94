import { productCategoryChoices } from "@/lib/product-categories";
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ENTRY_MODELS, blankEntry, afyadawaBarcode, validateEntries, type EntryModule, type EntryRow, type EntryReferences } from '@/lib/entry-model';
import { Field, Modal, inputCls } from './ws-ui';
import { SupplierEntryForm } from './SupplierEntryForm';
import { SupplierProductForm } from './SupplierProductForm';

type EntryFormProps = { module: EntryModule; businessType?: 'pharmacy' | 'supplier'; initial?: EntryRow | undefined; references: EntryReferences; existing?: EntryRow[]; onClose: () => void; onSave: (row: EntryRow) => Promise<void> };
export function EntryForm(props: EntryFormProps) {
 if (props.module === 'suppliers') return <SupplierEntryForm initial={props.initial} references={props.references} existing={props.existing} onClose={props.onClose} onSave={props.onSave} />;
 if (props.module === 'products' && props.businessType === 'supplier') return <SupplierProductForm initial={props.initial} references={props.references} existing={props.existing} onClose={props.onClose} onSave={props.onSave} />;
 if (props.module === 'products') {
   const category_name = productCategoryChoices(props.references, props.initial?.['category_name']);
   return <GenericEntryForm {...props} references={{...props.references, category_name}} />;
 }
 return <GenericEntryForm {...props} />;
}
function GenericEntryForm({ module, initial, references, existing = [], onClose, onSave }: EntryFormProps) {
 const [row,setRow]=useState<EntryRow>(()=>{const r={...blankEntry(module),...initial};if(module==='products'&&!initial?.['id'])r['product_type']??='Stockable';if(module==='products'&&!r['barcode'])r['barcode']=afyadawaBarcode();return r;});
 const [busy,setBusy]=useState(false); const [error,setError]=useState('');
 const set=(key:string,value:string)=>setRow(r=>({...r,[key]:value}));
 const contained=module==='products';
 return <Modal title={`${initial?.['id'] ? 'Edit' : 'Add'} ${ENTRY_MODELS[module].label}`} onClose={onClose} wide contained={contained}>
  <form className={contained?'flex flex-col min-h-0 overflow-hidden':'space-y-3'} onSubmit={async e=>{e.preventDefault();const errors=validateEntries(module,[row],existing.filter(r=>r['id']!==initial?.['id']),references);if(errors.length){setError(errors.map(x=>`${x.column}: ${x.reason}`).join('; '));return;}setBusy(true);try{await onSave(row);onClose();}catch(e){setError(e instanceof Error?e.message:'Save failed');}finally{setBusy(false);}}}>
   <div className={`grid grid-cols-1 sm:grid-cols-2 gap-3 ${contained?'lg:grid-cols-3 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-5 py-4 [scrollbar-gutter:stable] [&>label]:min-w-0':''}`}>
   {ENTRY_MODELS[module].fields.map(f=><Field key={f.key} label={module==='products' && initial?.['id'] && f.key==='quantity' ? 'Batch stock quantity (counted total)' : f.label}>
    {module==='products' && initial?.['id'] && f.key==='quantity' && <span className="block text-xs text-slate-500 mb-1">Set the selected batch’s total quantity. For a new delivery, enter its new batch number and expiry date. Leave blank to keep stock unchanged.</span>}
    {f.type==='boolean' ? <input type="checkbox" checked={row[f.key]==='true'} onChange={e=>set(f.key,String(e.target.checked))}/> : f.key==='branch_codes' ? <div className="flex flex-col gap-2 text-sm">{(references['branch_codes']??[]).map(o=><label key={o.value} className="flex gap-2"><input type="checkbox" checked={(row['branch_codes']??'').split(';').includes(o.value)} onChange={e=>{const values=(row['branch_codes']??'').split(';').filter(Boolean);set(f.key,(e.target.checked?[...values,o.value]:values.filter(v=>v!==o.value)).join(';'));}}/>{o.label}</label>)}</div> : f.options || references[f.key] ? <select className={inputCls} required={f.required} value={row[f.key]??''} onChange={e=>set(f.key,e.target.value)}><option value="">—</option>{(f.options?.map(v=>({value:v,label:v.replace(/_/g,' ')}))??references[f.key]??[]).map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select> : <input className={inputCls} required={f.required} type={f.type==='integer'?'number':f.type==='number'?'number':f.type==='date'?'date':f.type==='email'?'email':'text'} min={f.type==='number'||f.type==='integer'?0:undefined} step={f.type==='number'?'any':f.type==='integer'?1:undefined} value={row[f.key]??''} onChange={e=>set(f.key,e.target.value)}/>
    }
   </Field>)}
   </div>
   <div className={contained?'shrink-0 border-t border-border bg-background px-4 sm:px-5 py-3 space-y-2':'space-y-2'}>
    {error&&<p role="alert" className={`text-sm text-destructive break-words ${contained?'max-h-20 overflow-y-auto':''}`}>{error}</p>}
    <div className="flex justify-end gap-2">
     {contained&&<Button variant="outline" type="button" disabled={busy} onClick={onClose}>Cancel</Button>}
     <Button className={contained?'':'w-full'} disabled={busy} type="submit">{busy?'Saving…':'Save'}</Button>
    </div>
   </div>
  </form>
 </Modal>;
}
