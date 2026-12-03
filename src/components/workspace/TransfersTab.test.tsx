import { afterEach,describe,expect,it,vi } from 'vitest';
import { cleanup,fireEvent,render,screen,waitFor } from '@testing-library/react';
import { TransferModal } from './TransfersTab';
import { StockTransferService,type StockTransfer } from '@/lib/stock-transfer-service';
vi.mock('@/lib/stock-transfer-service',()=>({StockTransferService:{receive:vi.fn().mockResolvedValue('received'),reportDiscrepancy:vi.fn().mockResolvedValue('disputed')}}));
const transfer:StockTransfer={id:'transfer',transfer_number:'TO-TEST',status:'in_transit',priority:'normal',reason:null,notes:null,decision_note:null,receive_note:null,from_branch_id:'source',to_branch_id:'destination',requested_by:'requester',approved_by:'manager',dispatched_by:'dispatcher',received_by:null,created_at:'2026-12-03T08:00:00Z',approved_at:null,dispatched_at:null,received_at:null,events:[],items:[{id:'item',product_id:'product',product_name:'Medicine',sku:'SKU',requested_qty:42,approved_qty:42,dispatched_qty:42,received_qty:null,damaged_qty:null,note:null,batches:[]}]};
const show=(t=transfer)=>render(<TransferModal t={t} mode="receive" bName={id=>id??''} person={id=>id??''} branches={[]} products={[]} onClose={()=>{}} onDone={()=>{}}/>);
afterEach(()=>{cleanup();vi.clearAllMocks();});
describe('receipt manifest UI',()=>{
  it('shows dispatched quantity without an editable received or damaged number field',async()=>{
    show();
    expect(screen.queryByRole('spinbutton')).toBeNull();
    fireEvent.click(screen.getByRole('button',{name:'Confirm receipt as dispatched'}));
    await waitFor(()=>expect(StockTransferService.receive).toHaveBeenCalledWith('transfer',[{item_id:'item',note:''}],''));
  });
  it('reports a discrepancy comment rather than a new stock quantity',async()=>{
    show();
    fireEvent.change(screen.getByLabelText('Comment for Medicine'),{target:{value:'Parcel is short by two'}});
    fireEvent.click(screen.getByRole('button',{name:'Report discrepancy'}));
    await waitFor(()=>expect(StockTransferService.reportDiscrepancy).toHaveBeenCalledWith('transfer',[{item_id:'item',note:'Parcel is short by two'}],''));
    expect(StockTransferService.receive).not.toHaveBeenCalled();
  });
  it('blocks receipt while a discrepancy is unresolved',()=>{
    show({...transfer,receipt_discrepancy:{reported_by:'receiver',reported_at:'2026-12-03T09:00:00Z',comments:[],note:'Short delivery',resolved_at:null,resolution_note:null}});
    expect(screen.getByRole('button',{name:'Confirm receipt as dispatched'})).toBeDisabled();
  });
});
