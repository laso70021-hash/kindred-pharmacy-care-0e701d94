import {cleanup,fireEvent,render,screen,within} from '@testing-library/react';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import type {Workspace} from '@/lib/pharmacy-types';
const mocks=vi.hoisted(()=>({load:vi.fn()}));
vi.mock('@/hooks/useAuth',()=>({useAuth:()=>({user:{id:'owner'}})}));
vi.mock('@/lib/pharmacy-service',()=>({WholesaleService:{receivedOrderLedger:mocks.load}}));
vi.mock('@/components/workspace/PlanFeatureGate',()=>({PlanFeatureGate:({children}:{children:React.ReactNode})=>children}));
import {ReceivedOrdersLedger} from '@/components/workspace/ReceivedOrdersLedger';
const ws={id:'supplier',business_type:'supplier',role:'owner',status:'active',active_branch_id:'warehouse'} as Workspace;
function show(scope=ws){return render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><ReceivedOrdersLedger ws={scope}/></QueryClientProvider>);}
afterEach(cleanup);
beforeEach(()=>{vi.clearAllMocks();mocks.load.mockResolvedValue([
{id:'a',number:'ORD-A',status:'quote_requested',createdAt:'2026-12-03T10:00:00Z',items:[{id:'ia',name:'Paracetamol',quantity:50}]},
{id:'b',number:'ORD-B',status:'payment_submitted',createdAt:'2026-12-03T11:00:00Z',items:[{id:'ib',name:'Amoxicillin',quantity:20}]}]);});
it('opens each incoming order independently with exact products and quantities',async()=>{
 show();fireEvent.click(await screen.findByRole('button',{name:'View order ORD-A'}));
 let detail=screen.getByRole('dialog');expect(within(detail).getByText('Paracetamol')).toBeInTheDocument();expect(within(detail).getByText('50')).toBeInTheDocument();expect(within(detail).queryByText('Amoxicillin')).not.toBeInTheDocument();
 fireEvent.click(within(detail).getByRole('button',{name:'Close'}));fireEvent.click(screen.getByRole('button',{name:'View order ORD-B'}));
 detail=screen.getByRole('dialog');expect(within(detail).getByText('Amoxicillin')).toBeInTheDocument();expect(within(detail).getByText('20')).toBeInTheDocument();expect(within(detail).queryByText('Paracetamol')).not.toBeInTheDocument();
 expect(within(detail).queryByRole('spinbutton')).not.toBeInTheDocument();expect(mocks.load).toHaveBeenCalledWith('supplier','supplier',null);
});
it('does not query orders without procurement permission',()=>{show({...ws,role:'cashier',assigned_branch_ids:['warehouse']} as Workspace);expect(screen.getByText(/does not have permission/)).toBeInTheDocument();expect(mocks.load).not.toHaveBeenCalled();});
