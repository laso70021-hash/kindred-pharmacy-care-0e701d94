import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { InventoryDocumentUpload } from '@/components/workspace/InventoryDocumentUpload';
import type { Workspace } from '@/lib/pharmacy-types';
const mocks=vi.hoisted(()=>({read:vi.fn(),start:vi.fn(),analyze:vi.fn()}));
vi.mock('@/lib/covlo-document-reader',async(importOriginal)=>({...await importOriginal<typeof import('@/lib/covlo-document-reader')>(),readCovloDocument:mocks.read}));
vi.mock('@/lib/covlo-document.functions',()=>({readCovloLegacyDoc:vi.fn(),startCovloDocument:mocks.start,analyzeCovloDocumentSection:mocks.analyze}));
vi.mock('@/components/workspace/DataMapBusinessCanvas',()=>({DataMapBusinessCanvas:()=>null}));
afterEach(()=>{cleanup();vi.clearAllMocks();});
describe('Bulk Imports PDF and image extraction',()=>{
 it('finishes every section before handing the inventory datasheet to validation',async()=>{
  const chunks=[{sources:[{ref:'p1',text:'Product A'}],context:''},{sources:[{ref:'p2',text:'Product B'}],context:''}];
  mocks.read.mockResolvedValue({name:'inventory.pdf',fingerprint:'a'.repeat(64),chunks,sourceCount:2});
  mocks.start.mockResolvedValue({id:'review1',revision:1,chunks:[]});
  const analyses=chunks.map((_,index)=>({index,analysis:{document_type:'inventory',rows:[{source_name:`Product ${index+1}`} ]}}));
  mocks.analyze.mockResolvedValueOnce({id:'review1',revision:2,chunks:analyses.slice(0,1)}).mockResolvedValueOnce({id:'review1',revision:3,chunks:analyses});
  const prepared=vi.fn(async()=>{});
  render(<InventoryDocumentUpload ws={{id:'business1'} as Workspace} branchId="branch1" disabled={false} onPrepared={prepared} onBusy={vi.fn()}/>);
  const file=new File(['example'],'inventory.pdf',{type:'application/pdf'});
  fireEvent.change(screen.getByLabelText('Upload inventory PDF or image'),{target:{files:[file]}});
  await waitFor(()=>expect(prepared).toHaveBeenCalledWith(expect.arrayContaining([{source_name:'Product 1'},{source_name:'Product 2'}]),file,'review1'));
  expect(mocks.analyze.mock.calls[1]?.[0].data.expected).toBe(2);
  expect(await screen.findByText(/2 rows extracted/)).toBeInTheDocument();
 });
 it('does not return an empty or failed extraction as a ready datasheet',async()=>{
  mocks.read.mockRejectedValue(new Error('Unreadable PDF'));
  const prepared=vi.fn();
  render(<InventoryDocumentUpload ws={{id:'business1'} as Workspace} branchId="branch1" disabled={false} onPrepared={prepared} onBusy={vi.fn()}/>);
  fireEvent.change(screen.getByLabelText('Upload inventory PDF or image'),{target:{files:[new File(['x'],'scan.png',{type:'image/png'})]}});
  expect(await screen.findByRole('alert')).toHaveTextContent('Unreadable PDF');
  expect(prepared).not.toHaveBeenCalled();
 });
 it('shows report findings without handing sold quantities to the inventory datasheet',async()=>{
  mocks.read.mockResolvedValue({name:'sales.pdf',fingerprint:'a'.repeat(64),chunks:[{sources:[{ref:'p1',text:'Sales report'}],context:''}],sourceCount:1});
  mocks.start.mockResolvedValue({id:'review1',revision:1,chunks:[]});
  mocks.analyze.mockResolvedValue({id:'review1',revision:2,chunks:[{index:0,analysis:{document_type:'sales_report',summary:'Monthly sales analysis only',rows:[]}}]});
  const prepared=vi.fn();render(<InventoryDocumentUpload ws={{id:'business1'} as Workspace} branchId="branch1" disabled={false} onPrepared={prepared} onBusy={vi.fn()}/>);
  fireEvent.change(screen.getByLabelText('Upload inventory PDF or image'),{target:{files:[new File(['x'],'sales.pdf',{type:'application/pdf'})]}});
  expect(await screen.findByText('Monthly sales analysis only')).toBeInTheDocument();
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.getByRole('button',{name:'Review and route in DataMap'})).toBeInTheDocument();
  expect(prepared).not.toHaveBeenCalled();
 });
});
