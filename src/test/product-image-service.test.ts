import {afterEach,expect,it,vi} from 'vitest';
const mocks=vi.hoisted(()=>({rpc:vi.fn(),upload:vi.fn(async()=>({error:null})),remove:vi.fn(async()=>({error:null}))}));
vi.mock('@/lib/cloudhike-browser-client',()=>({cloudhike:{rpc:mocks.rpc,storage:{from:()=>({upload:mocks.upload,remove:mocks.remove})}}}));
import {EntryService} from '@/lib/pharmacy-service';
afterEach(()=>vi.clearAllMocks());
const photo=()=>new File(['photo'],'product.jpg',{type:'image/jpeg'});
it('refuses to overwrite an existing photo and cleans up only the new upload',async()=>{
 mocks.rpc.mockResolvedValue({data:false,error:null});
 await expect(EntryService.photoIfMissing('pharmacy-1','product-1',photo())).rejects.toThrow('No existing photo was changed');
 expect(mocks.rpc).toHaveBeenCalledWith('attach_product_image',expect.objectContaining({_pharmacy:'pharmacy-1',_product:'product-1',_if_missing:true}));
 expect(mocks.remove).toHaveBeenCalledWith([expect.stringMatching(/^pharmacy-1\//)]);
});
it('keeps the uploaded photo after a successful conditional attachment',async()=>{
 mocks.rpc.mockResolvedValue({data:true,error:null});
 await EntryService.photoIfMissing('pharmacy-1','product-1',photo());
 expect(mocks.remove).not.toHaveBeenCalled();
});
it('cleans up an unattached upload when the database denies attachment',async()=>{
 mocks.rpc.mockResolvedValue({data:null,error:{message:'Permission changed'}});
 await expect(EntryService.photoIfMissing('pharmacy-1','product-1',photo())).rejects.toThrow('Permission changed');
 expect(mocks.remove).toHaveBeenCalledOnce();
});
