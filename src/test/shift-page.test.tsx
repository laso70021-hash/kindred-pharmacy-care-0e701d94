import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import { ShiftsTab } from '@/components/workspace/ShiftsTab';
import { DEFAULT_SHIFT_RULES, shiftDuration, type ManagedShift } from '@/lib/shift-management';
import type { Workspace } from '@/lib/pharmacy-types';
const mocks=vi.hoisted(()=>({review:vi.fn(async()=>{}),state:vi.fn()}));
vi.mock('@/hooks/useShiftState',()=>({useShiftState:mocks.state}));
vi.mock('@/components/workspace/ShiftControl',()=>({CloseShiftModal:()=>null}));
vi.mock('@tanstack/react-start',()=>({useServerFn:()=>vi.fn()}));
vi.mock('@/lib/shift.functions',()=>({deliverShiftReport:vi.fn()}));
vi.mock('@/lib/pharmacy-service',()=>({WorkspaceService:{getBranches:async()=>[{id:'b',name:'HQ'}],getStaff:async()=>[]}}));
vi.mock('@/lib/shift-service',()=>({ShiftService:{pendingHandover:async()=>null,summary:async()=>({sales_count:2,gross:100,discounts:0,net:100,cash:100,mobile:0,card:0,bank:0,other:0,refunds:0,paid_outs:0,drops:0,opening_cash:0,expected_cash:100}),activity:async()=>({sales:2,revenue:100,rx:0,stock:0,unlinkedSales:false}),timeMetrics:async()=>({confirmed_seconds:0,provisional_seconds:0,review_seconds:28800,requires_review:true}),review:mocks.review}}));
afterEach(()=>{cleanup();vi.clearAllMocks();});
it('shows the standard plan read-only and limits the editor to assigned branches',()=>{
 const ws={id:'p',role:'cashier',status:'active',active_branch_id:'b',assigned_branch_ids:['b'],
   access:{organization_access:false,branch_permissions:{b:['shifts.view']},permissions:[]}} as unknown as Workspace;
 const client=new QueryClient();
 mocks.state.mockReturnValue({mine:null,now:Date.now(),snapshot:{owner:false,can_manage:false,rules:DEFAULT_SHIFT_RULES,shifts:[],branches:[]}});
 const view=render(<QueryClientProvider client={client}><ShiftsTab ws={ws} userId="employee"/></QueryClientProvider>);
 expect(screen.getByText('12 hours 30 minutes')).toBeInTheDocument();
 expect(screen.queryByText('Adjust planned hours')).toBeNull();
 const assigned={...ws,access:{...ws.access!,branch_permissions:{b:['shifts.view','shifts.manage']}}};
 view.rerender(<QueryClientProvider client={client}><ShiftsTab ws={assigned} userId="employee"/></QueryClientProvider>);
 fireEvent.click(screen.getByText('Adjust planned hours'));
 const dialog=within(screen.getByRole('dialog'));
 expect(dialog.getByRole('spinbutton')).toHaveValue(12.5);
 expect(dialog.queryByRole('option',{name:'Business default'})).toBeNull();
 expect(dialog.getAllByRole('option')).toHaveLength(1);
});
it('prefers an employee override, then branch, then the business plan',()=>{
 const rules={...DEFAULT_SHIFT_RULES,default_shift_minutes:720,branch_shift_minutes:{b:600},employee_minutes:{u:540}};
 expect(shiftDuration(rules,'b','u')).toBe(540);
 expect(shiftDuration(rules,'b','other')).toBe(600);
 expect(shiftDuration(rules,'c','other')).toBe(720);
});
it('reuses the existing report to show server-verified hours and save a reasoned owner review',async()=>{
 const s={id:'s',pharmacy_id:'p',branch_id:'b',user_id:'employee',employee_name:'Employee',employee_role:'Cashier',branch_name:'HQ',status:'ended',started_at:'2026-11-28T05:00:00Z',ended_at:'2026-11-28T13:00:00Z',scheduled_minutes:480,extended_minutes:0,break_seconds:0,break_started_at:null,daily_sales:[{day:'2026-11-28',transactions:2,net:100}],review_status:'pending',requires_review:true,events:[]} as unknown as ManagedShift;
 mocks.state.mockReturnValue({mine:null,now:Date.parse('2026-11-28T14:00:00Z'),isLoading:false,isError:false,stale:false,snapshot:{mine:null,server_time:'2026-11-28T14:00:00Z',owner:true,can_manage:true,can_reconcile:true,rules:DEFAULT_SHIFT_RULES,shifts:[s],branches:[{id:'b',name:'HQ',is_active:true}]}});
 render(<QueryClientProvider client={new QueryClient()}><ShiftsTab ws={{id:'p',role:'owner',status:'active',active_branch_id:'b'} as Workspace} userId="owner"/></QueryClientProvider>);
 expect(screen.getByText('Confirmed closed h')).toBeInTheDocument();fireEvent.click(screen.getByRole('button',{name:'Report'}));
 const dialog=screen.getByRole('dialog');await waitFor(()=>expect(within(dialog).getByText('Server-confirmed worked hours')).toBeInTheDocument());
 fireEvent.change(within(dialog).getByLabelText('Verified review reason (required)'),{target:{value:'Verified against recorded sales and break events'}});
 fireEvent.click(within(dialog).getByRole('button',{name:'Approve verified hours'}));
 await waitFor(()=>expect(mocks.review).toHaveBeenCalledWith('s','approved','Verified against recorded sales and break events'));
});
