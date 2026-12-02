import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { InventoryImportCamera } from '@/components/workspace/InventoryImportCamera';
afterEach(()=>{cleanup();vi.restoreAllMocks();});
describe('Bulk Imports camera',()=>{
 it('queues several scanned-photo pages before handing them to Smart Import',()=>{
  const complete=vi.fn(),capture=vi.fn();
  render(<InventoryImportCamera onCapture={capture} onClose={vi.fn()} onComplete={complete}/>);
  const files=[new File(['first'],'page1.png',{type:'image/png'}),new File(['second'],'page2.png',{type:'image/png'})];
  for(const file of files)fireEvent.change(screen.getByLabelText('Take inventory document photo'),{target:{files:[file]}});
  fireEvent.click(screen.getByRole('button',{name:'Use 2 scanned pages'}));expect(complete).toHaveBeenCalledWith(files);expect(capture).not.toHaveBeenCalled();
 });
 it('requests the rear camera only on user action, keeps a photo fallback, and stops it when closed',async()=>{
  Object.defineProperty(window,'isSecureContext',{configurable:true,value:true});
  const stop=vi.fn(),media={getTracks:()=>[{stop}]} as unknown as MediaStream;
  const getUserMedia=vi.fn(async()=>media);
  Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia}});
  vi.spyOn(HTMLMediaElement.prototype,'play').mockResolvedValue();
  const view=render(<InventoryImportCamera onCapture={vi.fn()} onClose={vi.fn()}/>);
  expect(getUserMedia).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Take inventory document photo')).toHaveAttribute('capture','environment');
  fireEvent.click(screen.getByRole('button',{name:'Start camera'}));
  await waitFor(()=>expect(getUserMedia).toHaveBeenCalledWith({video:{facingMode:{ideal:'environment'}},audio:false}));
  await waitFor(()=>expect(screen.getByRole('button',{name:'Start camera'})).toBeEnabled());
  view.unmount();expect(stop).toHaveBeenCalled();
 });
 it('explains denied access and keeps photo upload available',async()=>{
  Object.defineProperty(window,'isSecureContext',{configurable:true,value:true});
  Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:vi.fn().mockRejectedValue(new DOMException('denied','NotAllowedError'))}});
  render(<InventoryImportCamera onCapture={vi.fn()} onClose={vi.fn()}/>);
  fireEvent.click(screen.getByRole('button',{name:'Start camera'}));
  expect(await screen.findByRole('alert')).toHaveTextContent('Allow Camera');
  expect(screen.getByLabelText('Take inventory document photo')).toBeEnabled();
 });
});
