import {beforeEach,expect,it,vi} from 'vitest';
const mocks=vi.hoisted(()=>({local:vi.fn(),remote:vi.fn(),upload:vi.fn()}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{rpc:mocks.remote,storage:{from:()=>({upload:mocks.upload})}}}));
vi.mock('@/lib/local-stock-client',()=>({localStockEnabled:true,localStockRpc:mocks.local}));
vi.mock('@/lib/management.functions',()=>({sendRecordEmail:vi.fn()}));
import {WholesaleService} from '@/lib/pharmacy-service';
beforeEach(()=>{vi.clearAllMocks();mocks.local.mockImplementation(async(op:string)=>({data:op==='upload_order_receipt'?'owner/local.pdf':'order-id',error:null}));});
const args={userId:'owner',buyerId:'buyer',supplierId:'supplier',branchId:'branch',items:[{product_id:'product',quantity:5}],mode:'quote' as const,method:'mpesa',reference:'',contact:{name:'Owner',phone:'phone',address:'Branch',note:''},requestId:'stable-request'};
it('submits creation and delivery through one sandbox transaction',async()=>{expect(await WholesaleService.createMarketplaceOrder(args)).toBe('order-id');expect(mocks.local).toHaveBeenCalledTimes(1);expect(mocks.local).toHaveBeenCalledWith('submit_marketplace_order',expect.objectContaining({_contact:args.contact,_items:args.items,_request:'stable-request'}));expect(mocks.remote).not.toHaveBeenCalled();});
it('reuses the receipt on retry so the same request fingerprint is retained',async()=>{const input={...args,mode:'pay' as const,file:new File(['test'],'receipt.pdf',{type:'application/pdf'})};await WholesaleService.createMarketplaceOrder(input);await WholesaleService.createMarketplaceOrder(input);expect(mocks.local.mock.calls.filter(([op])=>op==='upload_order_receipt')).toHaveLength(1);expect(mocks.local.mock.calls.filter(([op])=>op==='submit_marketplace_order')).toHaveLength(2);expect(mocks.remote).not.toHaveBeenCalled();expect(mocks.upload).not.toHaveBeenCalled();});

it('routes final product confirmation and business chat to the local database only',async()=>{
 await WholesaleService.confirmReceipt('order',[{item_id:'item',condition:'good'}],'Verified products');
 expect(mocks.local).toHaveBeenCalledWith('confirm_order_receipt',{_order:'order',_review:[{item_id:'item',condition:'good'}],_note:'Verified products'});
 await WholesaleService.sendMessage({buyerId:'buyer',supplierId:'supplier',side:'supplier',senderId:'actor',senderName:'Ignored client name',body:'Delivery response',requestId:'request'});
 expect(mocks.local).toHaveBeenCalledWith('send_business_message',{_buyer:'buyer',_supplier:'supplier',_side:'supplier',_body:'Delivery response',_request:'request'});
 expect(mocks.remote).not.toHaveBeenCalled();
});
