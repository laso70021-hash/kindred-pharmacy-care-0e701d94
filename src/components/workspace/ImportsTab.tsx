import { PublicProductImageScan } from '@/components/common/PublicProductImageScan';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Papa from 'papaparse';
import { Download, FileSpreadsheet, Upload, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EntryService, WorkspaceService } from '@/lib/pharmacy-service';
import { ENTRY_MODELS, blankEntry, fillBarcodes, replaceEntryReference, validateEntries, type EntryModule, type EntryRow } from '@/lib/entry-model';
import type { Workspace } from '@/lib/pharmacy-types';
import { can } from '@/lib/workspace';
import { Modal, SectionHeader, inputCls } from './ws-ui';
import { ImportCategorySuggestion } from './ImportCategorySuggestion';
import { ImportAutoResolve } from './ImportAutoResolve';
import { ImportIssuesPanel } from './ImportIssuesPanel';
import { detectImportIssues, blockingRows } from '@/lib/import-issues';
import { PlanFeatureGate } from './PlanFeatureGate';
import { assignProductImportBranch, selectedImportBranch } from '@/lib/import-branch';
import { HEADER_ALIASES, normalizeImportValue } from '@/lib/import-normalize';
import { useServerFn } from '@tanstack/react-start';
import { aiMapImportColumns } from '@/lib/import-suggestions.functions';
import { matchPhotosToRows } from "@/lib/import-photos";
import { aiMatchProductPhoto } from '@/lib/import-photos.functions';
const shrink=(f:File)=>new Promise<string>((ok,no)=>{const img=new Image();const u=URL.createObjectURL(f);img.onload=()=>{const k=Math.min(1,512/Math.max(img.width,img.height));const c=document.createElement('canvas');c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);c.getContext('2d')!.drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(u);ok(c.toDataURL('image/jpeg',0.8));};img.onerror=()=>no(new Error('Unreadable image'));img.src=u;});
import { supabase } from '@/integrations/supabase/client';
import { Sparkles, ImageIcon, Camera } from 'lucide-react';
import { ProductImageBackfill } from "./ProductImageBackfill";
import { runDataMapPipeline } from '@/lib/datamap-service';
import { blankCellStatus, provenanceStatus, updateDataMapStagedRow, type DataMapStagedRow } from '@/lib/datamap-pipeline';
import { datamapEnrichRows, datamapExtractImage } from '@/lib/datamap.functions';

function download(name:string,text:string){const url=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=name;a.click();URL.revokeObjectURL(url);}
export function ImportsTab({ws}:{ws:Workspace}) {
 const [module,setModule]=useState<EntryModule>('products'); const [headers,setHeaders]=useState<string[]>([]); const [source,setSource]=useState<string[][]>([]);const [mapping,setMapping]=useState<Record<string,string>>({});const [rows,setRows]=useState<EntryRow[]>([]);
 const [file,setFile]=useState<File|null>(null);const [sheets,setSheets]=useState<string[]>([]);const [sheet,setSheet]=useState(''); const [busy,setBusy]=useState(false);const [notice,setNotice]=useState('');const [confirm,setConfirm]=useState(false);
 const [branchId,setBranchId]=useState('');
 const [excluded,setExcluded]=useState<Set<number>>(new Set());
 const [stagedRows,setStagedRows]=useState<DataMapStagedRow[]>([]);
 const qc=useQueryClient();const model=ENTRY_MODELS[module];
 const aiMap=useServerFn(aiMapImportColumns);
 const aiPhoto=useServerFn(aiMatchProductPhoto);
 const extractImg=useServerFn(datamapExtractImage);
 const enrichRows=useServerFn(datamapEnrichRows);
 const runAiMap=async()=>{setBusy(true);setNotice('');try{const r=await aiMap({data:{pharmacyId:ws.id,headers,sample:source.slice(0,6).map(row=>row.map(v=>String(v).slice(0,300))),fields:model.fields.map(f=>({key:f.key,label:f.label}))}});if(r.error)setNotice(r.error);else{setMapping(m=>({...m,...r.mapping}));setRows([]);setNotice(`AI matched ${Object.keys(r.mapping).length} columns. Check them, then preview.`);}}catch(e){setNotice(e instanceof Error?e.message:'AI mapping failed');}finally{setBusy(false);}};
 const attachPhotos=async(files:File[])=>{const imgs=files.filter(f=>f.type.startsWith('image/')&&f.size<=5*1024*1024);const matches=matchPhotosToRows(rows,imgs);setBusy(true);try{const used=new Set(matches.values());const taken=new Set(matches.keys());let aiCount=0;for(const f of imgs){if(used.has(f))continue;const candidates=rows.map((r,i)=>({i,label:[r['name'],r['brand_name'],r['generic_name'],r['strength'],r['dosage_form']].filter(Boolean).join(' · ').slice(0,200)})).filter(c=>!taken.has(c.i)&&!rows[c.i]?.['image_url']&&c.label).slice(0,800);if(!candidates.length)break;setNotice(`AI is reading photo ${f.name}…`);try{const r=await aiPhoto({data:{pharmacyId:ws.id,image:await shrink(f),candidates}});if(r.i!==null){matches.set(r.i,f);taken.add(r.i);aiCount++;}}catch(e){setNotice(e instanceof Error?e.message:'AI photo reading failed');break;}}if(!matches.size){setNotice('No photo matched a product, by file name or by AI reading the pack.');return;}const paths=new Map<number,string>();for(const [i,f] of matches){const safe=f.name.replace(/[^a-zA-Z0-9._-]/g,'_').slice(-60);const path=`${ws.id}/${Date.now()}-${i}-${safe}`;const {error}=await supabase.storage.from('product-images').upload(path,f,{contentType:f.type});if(error)throw new Error(`Photo upload failed: ${error.message}`);paths.set(i,path);}setRows(all=>all.map((r,i)=>paths.has(i)?{...r,image_url:paths.get(i)!}:r));setNotice(`${paths.size} photos matched to products (${aiCount} recognised by AI from the pack; ${rows.length-paths.size} rows still without a photo).`);}catch(e){setNotice(e instanceof Error?e.message:'Photo upload failed');}finally{setBusy(false);}};
 const refsQuery=useQuery({queryKey:['entry-refs',ws.id],queryFn:()=>EntryService.references(ws.id)});
 const existingQuery=useQuery({queryKey:['entry',ws.id,module],queryFn:()=>EntryService.list(ws.id,module)});
 const branchesQuery=useQuery({queryKey:['ws',ws.id,'branches'],queryFn:()=>WorkspaceService.getBranches(ws.id)});
 const branches=branchesQuery.data??[];
 const selectedBranch=selectedImportBranch(branches,branchId);
 const branchRequired=module==='products';
 const branchBlocked=branchRequired&&(!selectedBranch||branchesQuery.isPending||!!branchesQuery.error);
 const refs=refsQuery.data??{};
 const existing=existingQuery.data??[];
 const {data:history=[]}=useQuery({queryKey:['import-history',ws.id],queryFn:()=>EntryService.history(ws.id)});
 const allErrors=validateEntries(module,rows,existing,refs);
 const errors=allErrors.filter(e=>e.row<2||!excluded.has(e.row-2));
 const issues=detectImportIssues(rows,allErrors,excluded);
 const blocked=blockingRows(issues);
 const readyRows=rows.filter((_,i)=>!excluded.has(i));
 const setCell=(i:number,c:string,v:string,acceptedSuggestion=false)=>{
  const current=rows[i];if(!current)return;
  const staged=stagedRows[i];
  if(module==='products'&&staged){
   let updated=updateDataMapStagedRow({...staged,values:current},c,v,{catalogue:existing,selectedBranch});
   if(acceptedSuggestion)updated={...updated,provenance:{...updated.provenance,[c]:{source:'accepted_suggestion',detail:'AI candidate accepted manually in the editable grid'}}};
   setRows(rows.map((row,n)=>n===i?updated.values:row));
   setStagedRows(all=>all.map((row,n)=>n===i?updated:row));
   return;
  }
  setRows(all=>all.map((x,n)=>n===i?{...x,[c]:v}:x));
 };
 const checking=refsQuery.isPending||existingQuery.isPending;
 const lookupError=refsQuery.error??existingQuery.error;
 const unresolved=Array.from(new Map(errors.filter(e=>e.reason.startsWith('Unknown or ambiguous reference:')&&['category_name','supplier_name'].includes(e.column)).map(e=>{const value=rows[e.row-2]?.[e.column]??'';return [`${e.column}:${value.trim().toLowerCase()}`,{column:e.column,value}];})).values());
 const editable=can(ws,module==='staff'?'manageStaff':module==='branches'?'manageBranches':'manageStock',ws.status);
 const load=async(f:File,worksheet?:string,mode:'upload'|'camera'|'image'='upload')=>{if(branchBlocked){setNotice('Select an active branch before uploading products.');return;}setBusy(true);setNotice('');setRows([]);setStagedRows([]);try{let data:string[][];
  if(f.size>10*1024*1024)throw new Error('Upload a file smaller than 10 MB');
  const isImg=f.type.startsWith('image/')||/\.(png|jpe?g|webp)$/i.test(f.name);
  if(isImg){
   if(module!=='products')throw new Error('Image/camera OCR upload is supported for Products.');
   setNotice('DataMap: extracting rows from image…');
   const imgData=await shrink(f);
   const ext=await extractImg({data:{pharmacyId:ws.id,image:imgData,fileName:f.name}});
   if(ext.error)throw new Error(ext.error);
   if(!ext.headers.length||!ext.rows.length)throw new Error('No tabular product rows detected in image.');
   data=[...(ext.supplier_name?[[`Supplier: ${ext.supplier_name}`]]:[]),ext.headers,...ext.rows];
   setSheets([]);
  }else if(f.name.toLowerCase().endsWith('.csv')){const parsed=Papa.parse<string[]>(await f.text(),{skipEmptyLines:'greedy'});if(parsed.errors.length)throw new Error(parsed.errors[0]?.message??'Invalid CSV');data=parsed.data;setSheets([]);}
  else if(f.name.toLowerCase().endsWith('.xlsx')){const {default:read,readSheet}=await import('read-excel-file/browser');const names=(await read(f)).map(s=>s.sheet);setSheets(names);const selected=worksheet??names[0];setSheet(selected??'');const values=await readSheet(f,selected);data=values.map(r=>r.map(v=>v instanceof Date?v.toISOString().slice(0,10):String(v??'')));}
  else throw new Error('Choose a CSV, .xlsx, or image file');
  if(module==='products'&&selectedBranch){
   const result=await runDataMapPipeline({
    pharmacyId:ws.id,selectedBranch,fileName:f.name,mime:f.type||(isImg?'image/jpeg':'text/csv'),mode:isImg?(mode==='camera'?'camera':'image'):'upload',
    rawGrid:data,catalogue:existing,references:refs,aiEnabled:true,
    deps:{
     aiMapColumns:async(inp)=>aiMap({data:{pharmacyId:ws.id,...inp}}),
     aiEnrichRows:async(batch)=>enrichRows({data:{pharmacyId:ws.id,rows:batch}}),
    },
   });
   setHeaders(result.headers);setSource(result.sourceRows);setMapping(result.mapping);setExcluded(new Set());
   setStagedRows(result.stagedRows);setRows(result.entryRows);
   const unresolvedCount=result.stagedRows.filter(r=>r.unresolved.length>0||r.ambiguous.length>0).length;
   const parts=[`DataMap processed ${result.entryRows.length} rows automatically.`];
   if(unresolvedCount>0)parts.push(`${unresolvedCount} row(s) have unresolved or ambiguous fields kept staged.`);
   if(result.deduplicated)parts.push('Reused existing staged capture.');
   if(result.aiNotice)parts.push(result.aiNotice);
   setNotice(parts.join(' '));
   return;
  }
  const h=(data[0]??[]).map(x=>x.trim());if(!h.length||new Set(h).size!==h.length)throw new Error('Column headers must be present and unique');
  if(data.length>5001)throw new Error('Import no more than 5000 rows at a time');setHeaders(h);setSource(data.slice(1).filter(r=>r.some(v=>v.trim())));const norm=(x:string)=>x.toLowerCase().replace(/\(.*?\)/g,'').replace(/[^a-z0-9]/g,'');setMapping(Object.fromEntries(model.fields.map(f=>[f.key,h.find(x=>x.toLowerCase()===f.key)??h.find(x=>norm(x)===norm(f.key)||norm(x)===norm(f.label))??h.find(x=>(HEADER_ALIASES[f.key]??[]).includes(norm(x)))??''])));
 }catch(e){setNotice(e instanceof Error?e.message:'Upload failed');setHeaders([]);}finally{setBusy(false);}};
 const template=async(excel:boolean)=>{const keys=model.fields.map(f=>f.key);if(!excel){download(`${module}-template.csv`,Papa.unparse([keys,keys.map(k=>blankEntry(module)[k]??'')]));return;}const {default:write}=await import('write-excel-file/browser');await write([keys.map(value=>({value,type:String})),keys.map(k=>({value:blankEntry(module)[k]??'',type:String}))]).toFile(`${module}-template.xlsx`);};
 return <div className="space-y-5"><SectionHeader title="Bulk imports"/>
  <div className="flex flex-wrap items-end gap-3"><label className="text-sm">Module<select aria-label="Import module" className={inputCls} value={module} disabled={busy} onChange={e=>{setModule(e.target.value as EntryModule);setRows([]);setHeaders([]);setFile(null);setSheets([]);setConfirm(false);setNotice('');}}>{Object.entries(ENTRY_MODELS).filter(([key])=>key!=='settings').map(([key,m])=><option key={key} value={key}>{m.label}</option>)}</select></label><Button variant="outline" onClick={()=>void template(false)}><Download/>CSV template</Button><Button variant="outline" onClick={()=>void template(true)}><FileSpreadsheet/>Excel template</Button></div>
  {branchRequired&&<label className="block max-w-sm text-sm">Branch<select aria-label="Product import branch" className={inputCls} value={branchId} disabled={busy||branchesQuery.isPending} onChange={e=>{setBranchId(e.target.value);setRows([]);setConfirm(false);}}><option value="">Select a branch</option>{branches.filter(b=>b.is_active&&b.code.trim()).map(b=><option key={b.id} value={b.id}>{b.name} ({b.code})</option>)}</select></label>}
  {branchRequired&&branchesQuery.error&&<p role="alert" className="text-sm text-destructive">Could not load branches.<Button variant="outline" onClick={()=>void branchesQuery.refetch()}>Retry</Button></p>}
  {branchRequired&&!branchesQuery.isPending&&!branchesQuery.error&&branches.filter(b=>b.is_active&&b.code.trim()).length===0&&<p role="status" className="text-sm text-muted-foreground">No active branch available.</p>}
  {editable&&<div className="flex flex-wrap gap-3"><label className="flex items-center gap-3 border border-dashed border-border rounded-lg p-4 text-sm"><Upload/><span>{module==='products'?'Upload CSV, Excel, or image':'Upload CSV or Excel'}</span><input aria-label="Upload import file" type="file" accept={module==='products'?'.csv,.xlsx,image/*':'.csv,.xlsx'} disabled={busy||branchBlocked} onChange={e=>{const f=e.target.files?.[0];if(f){setFile(f);void load(f,undefined,'upload');}}}/></label>{module==='products'&&<label className="flex items-center gap-3 border border-dashed border-border rounded-lg p-4 text-sm"><Camera/><span>Camera capture</span><input aria-label="Capture stock photo" type="file" accept="image/*" capture="environment" disabled={busy||branchBlocked} onChange={e=>{const f=e.target.files?.[0];if(f){setFile(f);void load(f,undefined,'camera');}}}/></label>}</div>}
  {module === "products" && !existingQuery.isPending && !existingQuery.error && <PublicProductImageScan products={existing.map(p=>({name:p["name"]??"",strength:p["strength"],dosage_form:p["dosage_form"],image_url:p["image_url"]}))} disabled={busy}/>}
  {module === "products" && editable && (
    <ProductImageBackfill
      ws={ws}
      products={existing}
      loading={existingQuery.isPending}
      error={existingQuery.error}
      disabled={busy}
      onRefresh={async () => {
        await existingQuery.refetch();
      }}
    />
  )}
  {sheets.length>1&&<label>Worksheet<select aria-label="Worksheet" className={inputCls} value={sheet} onChange={e=>{setSheet(e.target.value);if(file)void load(file,e.target.value);}}>{sheets.map(s=><option key={s}>{s}</option>)}</select></label>}
  {headers.length>0&&<><h3 className="font-bold">Column mapping · {source.length} rows</h3><div className="grid sm:grid-cols-3 gap-3">{model.fields.map(f=><label className="text-xs" key={f.key}>{f.key}{f.required?' *':''}<select aria-label={`Map ${f.key}`} className={inputCls} value={mapping[f.key]??''} onChange={e=>{setMapping(m=>({...m,[f.key]:e.target.value}));setRows([]);}}><option value="">Default / empty</option>{headers.map(h=><option key={h}>{h}</option>)}</select></label>)}</div><div className="flex flex-wrap gap-2">{editable&&<PlanFeatureGate ws={ws} feature="import_ai"><Button variant="outline" disabled={busy||!source.length} onClick={()=>void runAiMap()}><Sparkles/>AI read my columns</Button></PlanFeatureGate>}<Button disabled={busy||branchBlocked||!source.length} onClick={()=>{if(branchBlocked)return;const mapped=source.map(values=>Object.fromEntries(model.fields.map(f=>[f.key,mapping[f.key]?normalizeImportValue(f,values[headers.indexOf(mapping[f.key]??'')]??''):f.default??''])));setExcluded(new Set());setRows(module==='products'?fillBarcodes(assignProductImportBranch(mapped,selectedBranch)):mapped);}}>Preview and validate</Button></div></>}
  {rows.length>0&&<><div className="flex flex-wrap justify-between gap-2"><h3 className="font-bold">Preview · {rows.length} records · {errors.length} errors</h3>{errors.length>0&&<Button variant="outline" onClick={()=>download(`${module}-errors.csv`,Papa.unparse(errors.map(e=>({...rows[e.row-2],row:e.row,column:e.column,reason:e.reason}))))}><Download/>Error report</Button>}</div>
   {module==='products'&&editable&&<label className="flex items-center gap-3 border border-dashed border-border rounded-lg p-3 text-sm"><ImageIcon/><span>Product photos (optional): select many images. Files named by SKU, barcode or name match instantly; for any other photo, AI reads the pack and links it to the right product. {rows.filter(r=>r['image_url']).length}/{rows.length} have photos.</span><input aria-label="Upload product photos" type="file" accept="image/*" multiple disabled={busy||branchBlocked} onChange={e=>{const f=Array.from(e.target.files??[]);e.target.value='';if(f.length)void attachPhotos(f);}}/></label>}
   {checking&&<p role="status" className="text-sm text-muted-foreground">Checking existing records…</p>}
   {lookupError&&<div role="alert" className="text-sm text-destructive">Could not check existing records: {lookupError.message}<Button variant="outline" onClick={()=>{void refsQuery.refetch();void existingQuery.refetch();}}>Retry</Button></div>}
   {!checking&&issues.length>0&&<ImportIssuesPanel issues={issues} validCount={readyRows.length-blocked.size} excludedCount={excluded.size} onSet={setCell} onExclude={i=>setExcluded(x=>new Set(x).add(i))} onRestoreAll={()=>setExcluded(new Set())}/>}
   {!checking&&unresolved.length>0&&<div className="space-y-3"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">Resolve unmatched categories and suppliers</h3><PlanFeatureGate ws={ws} feature="import_ai"><ImportAutoResolve pharmacyId={ws.id} unresolved={unresolved} rows={rows} disabled={!editable||busy||!!lookupError} onApply={async results=>{await qc.invalidateQueries({queryKey:['entry-refs',ws.id]});await refsQuery.refetch();setRows(all=>results.reduce((acc,r)=>replaceEntryReference(acc,r.column,r.value,r.name),all));}}/></PlanFeatureGate></div><div className="grid gap-3 sm:grid-cols-2">{unresolved.map(({column,value})=><div key={`${column}:${value}`} className="space-y-2"><label className="text-sm">{column==='category_name'?'Category':'Supplier'}: {value}<select aria-label={`Resolve ${column} ${value}`} className={inputCls} value="" onChange={e=>{if(e.target.value)setRows(all=>replaceEntryReference(all,column,value,e.target.value==='__none__'?'':e.target.value));}}><option value="">Choose a replacement for all matching rows</option><option value="__none__">{column==='category_name'?'No category':'No supplier'}</option>{(refs[column]??[]).map((option,i)=><option key={`${option.value}:${i}`} value={option.value}>{option.label}</option>)}</select></label>{column==='category_name'&&<PlanFeatureGate ws={ws} feature="import_ai"><ImportCategorySuggestion key={`${ws.id}:${value}`} pharmacyId={ws.id} value={value} rows={rows.filter(row=>(row['category_name']??'').trim().toLowerCase()===value.trim().toLowerCase())} disabled={!editable||busy||!!lookupError} onApply={category=>setRows(all=>replaceEntryReference(all,'category_name',value,category))}/></PlanFeatureGate>}</div>)}</div></div>}
    <div className="overflow-auto max-h-96 border border-border rounded-lg"><table className="text-xs text-left"><thead><tr><th className="p-2">Row</th>{model.fields.map(f=><th className="p-2" key={f.key}>{f.key}</th>)}</tr></thead><tbody>{rows.slice(0,100).map((r,i)=><tr key={i}><td className="p-2 align-top">{i+2}</td>{model.fields.map(f=>{
     const dataMapRow=module==='products'?stagedRows[i]:undefined;
     const prov=dataMapRow?.provenance[f.key];
     const value=r[f.key]??'';
     const suggestion=!value?dataMapRow?.suggestions[f.key]:undefined;
     const unavailable=!!dataMapRow&&!value&&!suggestion;
     const status=suggestion?'AI suggestion · not imported':unavailable?blankCellStatus(f.key):prov?provenanceStatus(prov):'';
     return <td className="p-1 align-top" key={f.key}>
      <input
       aria-label={`Row ${i+2} ${f.key}`}
       title={prov?`${provenanceStatus(prov)}${prov.detail?` (${prov.detail})`:''}`:suggestion?.detail}
       placeholder={suggestion?`Suggestion: ${suggestion.value}`:unavailable?blankCellStatus(f.key):''}
       className="border border-input rounded p-1 w-32 bg-background text-foreground placeholder:text-muted-foreground placeholder:italic"
       readOnly={branchRequired&&f.key==='branch_code'}
       value={value}
       onChange={e=>setCell(i,f.key,e.target.value)}
      />
      {status&&<div className="mt-1 max-w-32 text-[10px] leading-tight text-muted-foreground" data-cell-status={`${i}:${f.key}`}>{status}</div>}
      {suggestion&&editable&&<button type="button" className="mt-1 text-[10px] font-semibold text-primary underline" aria-label={`Use Row ${i+2} ${f.key} suggestion`} onClick={()=>setCell(i,f.key,suggestion.value,true)}>Use suggestion</button>}
     </td>;
    })}</tr>)}</tbody></table></div>{rows.length>100&&<p className="text-sm text-muted-foreground">First 100 rows shown; all {rows.length} rows validated. Correct later rows in your file and upload again.</p>}
   {!checking&&errors.length>0&&<p className="text-sm text-destructive">Import is blocked by {errors.length} errors. Fix them above, or click “Skip all problem rows” to import the {readyRows.length-blocked.size} ready rows now and fix the rest later.</p>}
   {!checking&&blocked.size>0&&<Button variant="outline" onClick={()=>setExcluded(x=>new Set([...x,...blocked]))}>Skip all problem rows ({blocked.size})</Button>}
   {!editable&&<p className="text-sm text-muted-foreground">Your account does not currently have permission to import these records.</p>}
   <Button disabled={!editable||busy||branchBlocked||checking||!!lookupError||errors.length>0||blocked.size>0||!readyRows.length} onClick={()=>setConfirm(true)}><Check/>Import {readyRows.length} records</Button>
  </>}
  {notice&&<p role="status" className="text-sm font-semibold">{notice}</p>}
  {confirm&&<Modal title="Confirm import" onClose={()=>!busy&&setConfirm(false)}><p className="text-sm">Save {readyRows.length} {model.label.toLowerCase()} to {ws.name}{branchRequired&&selectedBranch?` · ${selectedBranch.name} (${selectedBranch.code})`:''}? All records will be saved together, or none.</p><Button disabled={!editable||busy||branchBlocked||checking||!!lookupError||errors.length>0} onClick={async()=>{if(branchBlocked)return;setBusy(true);try{const importRows=branchRequired?assignProductImportBranch(readyRows,selectedBranch):readyRows;const result=await EntryService.import(ws.id,module,importRows,file?.name??'spreadsheet');setNotice(result.status==='completed'?`${result.successful_count} records imported. No failed records.`:`No records saved. ${result.error}`);if(result.status==='completed'){if(excluded.size)setNotice(`${result.successful_count} records imported. ${excluded.size} skipped rows were not saved — fix them in your file and import them again.`);setExcluded(new Set());setRows([]);setHeaders([]);}await qc.invalidateQueries({queryKey:['import-history',ws.id]});await qc.invalidateQueries({queryKey:['entry',ws.id]});await qc.invalidateQueries({queryKey:['entry-refs',ws.id]});await qc.invalidateQueries({queryKey:['ws',ws.id]});}catch(e){setNotice(e instanceof Error?e.message:'Import failed');}finally{setBusy(false);setConfirm(false);}}}>{busy?'Importing…':'Confirm import'}</Button></Modal>}
  <h3 className="font-bold">Import history</h3><div className="overflow-x-auto"><table className="w-full text-sm text-left"><thead><tr className="border-b border-border"><th className="p-2">Date</th><th>File</th><th>Module</th><th>Saved</th><th>Failed</th><th>Result</th></tr></thead><tbody>{history.map(h=><tr key={h.id} className="border-b border-border"><td className="p-2">{new Date(h.created_at).toLocaleDateString()}</td><td>{h.file_name}</td><td>{h.module}</td><td>{h.successful_count}</td><td>{h.failed_count}</td><td>{h.status}{h.error_message&&` · ${h.error_message}`}</td></tr>)}</tbody></table></div>
 </div>;
}