import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import { ShiftTeamPanel } from '@/components/workspace/ShiftTeamPanel';
import { ShiftSignOutPrompt } from '@/components/workspace/ShiftSignOutPrompt';
import { DEFAULT_SHIFT_RULES, type ManagedShift, type ShiftSnapshot } from '@/lib/shift-management';
import type { Workspace } from '@/lib/pharmacy-types';
vi.mock('@tanstack/react-start',()=>({useServerFn:()=>vi.fn()}));
vi.mock('@/lib/shift.functions',()=>({deliverShiftReport:vi.fn()}));
vi.mock('@/lib/shift-service',()=>({ShiftService:{}}));
vi.mock('@/components/workspace/ShiftControl',()=>({CloseShiftModal:({onClosed}:{onClosed:()=>void})=><button onClick={onClosed}>Confirm counted cash and close</button>}));
const base={id:'s',user_id:'u',pharmacy_id:'p',branch_id:'b',status:'active',started_at:'2026-11-28T05:00:00Z',ended_at:null,scheduled_minutes:480,extended_minutes:0,break_seconds:0,break_started_at:null,employee_name:'Employee One',employee_role:'Cashier',branch_name:'HQ',avatar_url:null,last_activity_at:null,sales_count:2,net_sales:100,daily_sales:[],events:[]} as unknown as ManagedShift;
const snapshot={server_time:'2026-11-28T06:00:00Z',mine:null,rules:DEFAULT_SHIFT_RULES,owner:true,can_manage:true,branches:[{id:'b',name:'HQ',is_active:true},{id:'empty',name:'Empty branch',is_active:true}],shifts:[base,{...base,id:'second',user_id:'u2',employee_name:'Employee Two'},{...base,id:'handover',ended_at:'2026-11-28T05:00:00Z',status:'transferred',accepted_at:null,handover_to:'incoming',handover_name:'Incoming employee'}]} as ShiftSnapshot;
afterEach(cleanup);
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
it('offers all three logout choices and only signs out after explicit choice',()=>{
 const leave=vi.fn();const cancel=vi.fn();render(<ShiftSignOutPrompt shift={base} ws={{id:'p'} as Workspace} error={null} onSignOut={leave} onCancel={cancel}/>);
 expect(screen.getByRole('button',{name:'Keep Shift Open and Sign Out'})).toBeInTheDocument();expect(screen.getByRole('button',{name:'Cancel'})).toBeInTheDocument();expect(leave).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button',{name:'End Shift and Sign Out'}));expect(leave).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button',{name:'Confirm counted cash and close'}));expect(leave).toHaveBeenCalledOnce();
});
