import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import { ShiftTeamPanel } from '@/components/workspace/ShiftTeamPanel';
import { DEFAULT_SHIFT_RULES, type ManagedShift, type ShiftSnapshot } from '@/lib/shift-management';
vi.mock('@tanstack/react-start',()=>({useServerFn:()=>vi.fn()}));
vi.mock('@/lib/shift.functions',()=>({deliverShiftReport:vi.fn()}));
const approveClosingTime = vi.hoisted(()=>vi.fn());
const endNow = vi.hoisted(()=>vi.fn());
vi.mock('@/lib/shift-service',()=>({ShiftService:{approveClosingTime,endNow}}));
vi.mock('@/components/workspace/ShiftControl',()=>({CloseShiftModal:({onClosed}:{onClosed:()=>void})=><button onClick={onClosed}>Confirm counted cash and close</button>}));
const base={id:'s',user_id:'u',pharmacy_id:'p',branch_id:'b',status:'active',started_at:'2026-11-28T05:00:00Z',ended_at:null,scheduled_minutes:480,extended_minutes:0,break_seconds:0,break_started_at:null,employee_name:'Employee One',employee_role:'Cashier',branch_name:'HQ',avatar_url:null,last_activity_at:null,sales_count:2,net_sales:100,daily_sales:[],events:[]} as unknown as ManagedShift;
const snapshot={server_time:'2026-11-28T06:00:00Z',mine:null,rules:DEFAULT_SHIFT_RULES,owner:true,can_manage:true,branches:[{id:'b',name:'HQ',is_active:true},{id:'empty',name:'Empty branch',is_active:true}],shifts:[base,{...base,id:'second',user_id:'u2',employee_name:'Employee Two'},{...base,id:'handover',ended_at:'2026-11-28T05:00:00Z',status:'transferred',accepted_at:null,handover_to:'incoming',handover_name:'Incoming employee'}]} as ShiftSnapshot;
afterEach(cleanup);
it('ends the chosen shift immediately and keeps ended receipts available to the manager',async()=>{
 const ended={...base,id:'ended',status:'ended' as const,ended_at:snapshot.server_time,awaiting_declaration:true,closing_extension:{id:'req',receipts:['e321ce39-test'],deadline:snapshot.server_time,approved:false}};
 render(<QueryClientProvider client={new QueryClient()}><ShiftTeamPanel snapshot={{...snapshot,shifts:[base,ended]}} now={Date.parse(snapshot.server_time)} pharmacyId="p" onReport={()=>{}}/></QueryClientProvider>);
 fireEvent.click(screen.getByRole('button',{name:'End shift now'}));
 expect(endNow).toHaveBeenCalledWith('s');
 await waitFor(()=>expect(screen.getByRole('button',{name:'Review saved receipts'})).toBeEnabled());
 fireEvent.click(screen.getByRole('button',{name:'Review saved receipts'}));
 expect(screen.getByText('e321ce39')).toBeInTheDocument();
 expect(screen.getByRole('button',{name:'Approve receipts'})).toBeInTheDocument();
});
it('lets a manager approve the listed receipts up to the actual close without estimating minutes',async()=>{
 const client=new QueryClient();
 const shift={...base,closing_extension:{id:'request',receipts:['cf2137f4-original'],deadline:snapshot.server_time,approved:false}};
 render(<QueryClientProvider client={client}><ShiftTeamPanel snapshot={{...snapshot,shifts:[shift]}} now={Date.parse(snapshot.server_time)} pharmacyId="p" onReport={()=>{}}/></QueryClientProvider>);
 fireEvent.click(screen.getByRole('button',{name:'Approve closing extension'}));
 expect(screen.getByText('cf2137f4')).toBeInTheDocument();
 expect(screen.queryByLabelText('Approved extra minutes')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'Extend to shift end'}));
 await waitFor(()=>expect(approveClosingTime).toHaveBeenCalledWith('s','request',expect.any(String)));
});
it('shows simultaneous employees, empty branches and recorded next handovers',()=>{
 const client=new QueryClient();render(<QueryClientProvider client={client}><ShiftTeamPanel snapshot={snapshot} now={Date.parse(snapshot.server_time)} pharmacyId="p" onReport={()=>{}}/></QueryClientProvider>);
 expect(screen.getByText('Employee One')).toBeInTheDocument();expect(screen.getByText('Employee Two')).toBeInTheDocument();expect(screen.getAllByText('Empty branch')).toHaveLength(1);expect(screen.getByText('Next handover: Incoming employee')).toBeInTheDocument();
 fireEvent.change(screen.getByLabelText('Filter shift employee'),{target:{value:'Employee Two'}});expect(screen.queryByText('Employee One')).not.toBeInTheDocument();
});
it('updates the team view when the top-bar branch changes without adding another selector',()=>{
 const client=new QueryClient();
 const page=render(<QueryClientProvider client={client}><ShiftTeamPanel branchId="b" snapshot={snapshot} now={Date.parse(snapshot.server_time)} pharmacyId="p" onReport={()=>{}}/></QueryClientProvider>);
 expect(screen.getByText('Employee One')).toBeInTheDocument();
 expect(screen.queryByLabelText('Filter shift branch')).not.toBeInTheDocument();
 page.rerender(<QueryClientProvider client={client}><ShiftTeamPanel branchId="empty" snapshot={snapshot} now={Date.parse(snapshot.server_time)} pharmacyId="p" onReport={()=>{}}/></QueryClientProvider>);
 expect(screen.queryByText('Employee One')).not.toBeInTheDocument();
 expect(screen.getByText('Empty branch')).toBeInTheDocument();
});
