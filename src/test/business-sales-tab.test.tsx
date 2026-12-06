import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import type {Workspace} from '@/lib/pharmacy-types';
const state=vi.hoisted(()=>({load:vi.fn(),allowed:true}));
vi.mock('@/hooks/useAuth',()=>({useAuth:()=>({user:{id:'actor'}})}));
vi.mock('@/hooks/useInventoryScope',()=>({useInventoryScope:(ws:Workspace)=>({branches:[{id:'branch',name:ws.business_type==='supplier'?'Main warehouse':'Main branch'}],branch:'branch',setBranch:vi.fn(),allowAll:false,key:(kind:string,branch='')=>['ws',ws.id,kind,branch],queryIds:['branch'],ready:true,error:null})}));
vi.mock('@/lib/pharmacy-service',()=>({BusinessHoursService:{load:async()=>({configuration:{timezone:'Africa/Dar_es_Salaam'}})},DailyDashboardService:{load:state.load}}));
import {BusinessSalesTab} from '@/components/workspace/BusinessSalesTab';
const base={id:'business',role:'owner',status:'active',assigned_branch_ids:null} as Workspace;
const row=(id:string,channel:'pos'|'wholesale',total:number)=>({id,channel,number:id,total,at:'2026-12-05T10:00:00Z',userId:'actor',customerId:null,method:'cash',status:'paid',shiftId:null,items:[{productId:'product',name:'Recorded medicine',amount:total,quantity:1}]});
const range={preset:'custom' as const,from:'2026-12-05',to:'2026-12-05'};
function open(type:'pharmacy'|'supplier'){
 render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><BusinessSalesTab ws={{...base,business_type:type}} range={range} onRangeChange={vi.fn()}/></QueryClientProvider>);
}
beforeEach(()=>{vi.clearAllMocks();state.allowed=true;state.load.mockImplementation(async(ws:Workspace)=>{const sales=ws.business_type==='supplier'?[row('INV-POS','pos',100),row('WO-CONFIRMED','wholesale',200)]:[row('INV-PHARMACY','pos',100)];return {sales,payments:sales.map(s=>({id:s.id,saleId:s.id,number:s.number,amount:s.total,method:s.method,at:s.at,status:s.status})),salesAllowed:state.allowed,team:true,prescriptions:{pending:0,dispensed:0},deliveries:[]};});});
afterEach(cleanup);
it('opens pharmacy Sales as a record ledger instead of a report-generation form',async()=>{
 open('pharmacy');expect(screen.getByRole('heading',{name:'Sales'})).toBeInTheDocument();
 expect(await screen.findByText('INV-PHARMACY')).toBeInTheDocument();expect(screen.getByText('POS')).toBeInTheDocument();
 expect(screen.queryByText('Wholesale')).not.toBeInTheDocument();
 expect(state.load).toHaveBeenCalledWith(expect.objectContaining({business_type:'pharmacy'}),'actor','branch',['branch'],expect.objectContaining({start:'2026-12-04T21:00:00Z',end:'2026-12-05T21:00:00Z'}),{includeCosts:false});
});
it('opens supplier Sales with POS and confirmed wholesale records together',async()=>{
 open('supplier');expect(await screen.findByText('WO-CONFIRMED')).toBeInTheDocument();expect(screen.getByText('INV-POS')).toBeInTheDocument();
 expect(screen.getByText('Wholesale')).toBeInTheDocument();expect(screen.getByText('POS')).toBeInTheDocument();
 expect(screen.getAllByText('TZS 300')).toHaveLength(2);
});
it('shows loading and retries failed sales reads without pretending there were no sales',async()=>{
 state.load.mockRejectedValueOnce(new Error('Temporary connection failure'));open('pharmacy');
 expect(screen.getByRole('status')).toHaveTextContent('Loading sales');
 expect(await screen.findByRole('alert')).toHaveTextContent('Sales could not be loaded');
 expect(screen.queryByText('No sales in this period.')).not.toBeInTheDocument();fireEvent.click(screen.getByRole('button',{name:'Try again'}));
 expect(await screen.findByText('INV-PHARMACY')).toBeInTheDocument();
});
it('keeps unavailable sales history behind verified permissions',async()=>{
 state.allowed=false;open('pharmacy');await waitFor(()=>expect(screen.getByRole('alert')).toHaveTextContent('Sales history requires permission'));
 expect(screen.queryByText('INV-PHARMACY')).not.toBeInTheDocument();
});
