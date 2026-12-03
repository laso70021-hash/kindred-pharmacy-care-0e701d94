import { beforeEach, expect, it, vi } from 'vitest';
const mocks=vi.hoisted(()=>({local:vi.fn(),remote:vi.fn(),upload:vi.fn()}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{rpc:mocks.remote,storage:{from:()=>({upload:mocks.upload})}}}));
vi.mock('@/lib/local-stock-client',()=>({localStockEnabled:true,localStockRpc:mocks.local}));
vi.mock('@/lib/management.functions',()=>({sendRecordEmail:vi.fn()}));
import {PharmacyService} from '@/lib/pharmacy-service';
beforeEach(()=>{vi.clearAllMocks();mocks.local.mockImplementation(async(operation:string)=>({data:operation==='upload_subscription_receipt'?'owner/local-receipt.pdf':'local-proof',error:null}));});
const args={userId:'owner',pharmacyId:'business',planSlug:'starter',method:'bank_transfer',reference:'LOCAL-REFERENCE',months:12,expectedAmount:165000};
it('keeps local proof submissions off the production payment RPC',async()=>{
 await PharmacyService.submitPayment(args);
 expect(mocks.local).toHaveBeenCalledWith('submit_subscription_checkout',expect.objectContaining({_pharmacy:'business',_reference:'LOCAL-REFERENCE'}));
 expect(mocks.remote).not.toHaveBeenCalled();expect(mocks.upload).not.toHaveBeenCalled();
});
it('keeps local receipt bytes out of hosted storage',async()=>{
 const file=new File(['isolated test document'],'receipt.pdf',{type:'application/pdf'});
 await PharmacyService.submitPayment({...args,file});
 expect(mocks.local).toHaveBeenCalledWith('upload_subscription_receipt',expect.objectContaining({_pharmacy:'business',_mime:'application/pdf',_base64:expect.any(String)}));
 expect(mocks.local).toHaveBeenCalledWith('submit_subscription_checkout',expect.objectContaining({_receipt_path:'owner/local-receipt.pdf'}));
 expect(mocks.remote).not.toHaveBeenCalled();expect(mocks.upload).not.toHaveBeenCalled();
});
