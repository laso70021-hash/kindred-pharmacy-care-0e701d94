import {cleanup,fireEvent,render,screen} from '@testing-library/react';
import {afterEach,expect,it,vi} from 'vitest';
import {AdminBusinessRegistryState} from '@/components/dashboard/AdminBusinessRegistryState';
const db=vi.hoisted(()=>({result:{data:[] as unknown[]|null,error:null as null|{message:string}}}));
vi.mock('@/lib/cloudhike-browser-client',()=>({cloudhike:{from:()=>{const q:any={select:()=>q,order:async()=>db.result};return q;}}}));
vi.mock('@/lib/management.functions',()=>({sendRecordEmail:vi.fn()}));
import {PharmacyService} from '@/lib/pharmacy-service';
afterEach(()=>{cleanup();vi.clearAllMocks();db.result={data:[],error:null};});
const props=()=>({loading:false,error:null as unknown,total:0,inPeriod:0,visible:0,onRetry:vi.fn(),onShowAll:vi.fn()});
it('shows a spinner while loading instead of claiming there are no businesses',()=>{
 render(<AdminBusinessRegistryState {...props()} loading/>);
 expect(screen.getByRole('status')).toHaveTextContent('Loading businesses');
 expect(screen.queryByText(/No businesses registered/)).not.toBeInTheDocument();
});
it('shows a retriable load failure rather than an empty registry',()=>{
 const p=props();render(<AdminBusinessRegistryState {...p} error={new Error('Connection interrupted')}/>);
 expect(screen.getByRole('alert')).toHaveTextContent('Businesses could not be loaded');
 fireEvent.click(screen.getByRole('button',{name:'Try again'}));expect(p.onRetry).toHaveBeenCalledOnce();
 expect(screen.queryByText(/No businesses registered/)).not.toBeInTheDocument();
});
it('distinguishes date filtering from a genuinely empty registry and lets the user show all dates',()=>{
 const p=props();render(<AdminBusinessRegistryState {...p} total={3}/>);
 expect(screen.getByText(/selected dates/)).toBeInTheDocument();
 fireEvent.click(screen.getByRole('button',{name:'Show all businesses'}));expect(p.onShowAll).toHaveBeenCalledOnce();
});
it('distinguishes an unmatched search and keeps successful populated lists free of empty-state messages',()=>{
 const p=props();const {rerender}=render(<AdminBusinessRegistryState {...p} total={3} inPeriod={3}/>);
 expect(screen.getByText('No businesses match your search.')).toBeInTheDocument();
 rerender(<AdminBusinessRegistryState {...p} total={3} inPeriod={3} visible={3}/>);
 expect(screen.queryByText(/No businesses/)).not.toBeInTheDocument();
});
it('propagates registry API failures so query retry can recover',async()=>{
 db.result={data:null,error:{message:'Temporary registry failure'}};
 await expect(PharmacyService.getPharmacies()).rejects.toThrow('Temporary registry failure');
 db.result={data:[{id:'business',name:'Supplier business',business_type:'supplier',created_at:'2026-11-13T08:30:42Z',status:'active',subscription_plans:{name:'Network',slug:'network'}}],error:null};
 expect(await PharmacyService.getPharmacies()).toMatchObject([{id:'business',name:'Supplier business',registered_at:'13 Nov 2026'}]);
});
it('returns an empty list only for an actual empty response, and rejects invalid responses',async()=>{
 expect(await PharmacyService.getPharmacies()).toEqual([]);
 db.result={data:null,error:null};await expect(PharmacyService.getPharmacies()).rejects.toThrow('invalid response');
});
