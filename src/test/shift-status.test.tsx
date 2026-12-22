import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, it, expect, vi } from 'vitest';
import { ShiftHeaderWidget, ShiftReminders } from '@/components/workspace/ShiftControl';
import type { Workspace } from '@/lib/pharmacy-types';
import { DEFAULT_SHIFT_RULES } from '@/lib/shift-management';
import { shiftWindow } from '@/lib/shifts';
const mocks=vi.hoisted(()=>({state:vi.fn(),start:vi.fn(),close:vi.fn(),act:vi.fn()}));
vi.mock('@/hooks/useShiftState',()=>({useShiftState:mocks.state}));
vi.mock('@/lib/shift-service',()=>({ShiftService:{start:mocks.start,close:mocks.close,act:mocks.act}}));
vi.mock('@/lib/shift.functions',()=>({deliverShiftReport:vi.fn()}));
vi.mock('@/lib/pharmacy-service',()=>({WorkspaceService:{}}));
vi.mock('@tanstack/react-start',()=>({useServerFn:(fn:unknown)=>fn}));
const ws={id:'p',role:'owner',status:'active'} as Workspace;
const state={mine:null,snapshot:{shifts:[],rules:DEFAULT_SHIFT_RULES},now:0,stale:false,isLoading:false,isError:false};
afterEach(()=>{cleanup();vi.clearAllMocks();vi.useRealTimers();});
describe('verified shift status and manual start',()=>{
 it('allows early end but denies self-extension for a cashier on a custom plan',()=>{
   const mine={id:'s',user_id:'u',branch_id:'b',status:'active',started_at:'2026-11-29T00:00:00Z',ended_at:null,scheduled_minutes:600,break_seconds:300,extended_minutes:0} as import('@/lib/shifts').Shift;
   const now=Date.parse(mine.started_at)+570*60_000;
   expect(shiftWindow(mine,now).warning).toBe(true);
   expect(shiftWindow(mine,now+1800000).expired).toBe(true);
   const changeShift=vi.fn();
   mocks.state.mockReturnValue({...state,mine,now,window:shiftWindow(mine,now),changeShift});
   render(<ShiftReminders ws={{...ws,role:'cashier'}} userId="u"/>);
   expect(screen.queryByRole('button',{name:'Extend 30 minutes'})).toBeNull();
   fireEvent.click(screen.getByRole('button',{name:'End shift now'}));
   expect(changeShift).toHaveBeenCalledWith('end');
 });
 it('offers a choice at 12 elapsed hours, including breaks, and expires at 12:30',()=>{
   const mine={id:'s',user_id:'u',status:'active',started_at:'2026-11-29T00:00:00Z',ended_at:null,break_seconds:600,extended_minutes:0} as import('@/lib/shifts').Shift;
   const start=Date.parse(mine.started_at);
   const now=start+720*60_000;
   expect(shiftWindow(mine,now-1).warning).toBe(false);
   expect(shiftWindow(mine,now).warning).toBe(true);
   expect(shiftWindow(mine,now+1800000).expired).toBe(true);
   const changeShift=vi.fn();
   mocks.state.mockReturnValue({...state,mine,now,window:shiftWindow(mine,now),changeShift});
   render(<ShiftReminders ws={ws} userId="u"/>);
   expect(changeShift).not.toHaveBeenCalled();
   fireEvent.click(screen.getByRole('button',{name:'Extend 30 minutes'}));
   expect(changeShift).toHaveBeenCalledWith('continue');
   fireEvent.click(screen.getByRole('button',{name:'End shift now'}));
   expect(changeShift).toHaveBeenCalledWith('end');
 });
 it('distinguishes loading, error, offline/stale and confirmed off shift',()=>{
  for(const [extra,label] of [[{isLoading:true},'Loading shift'],[{isError:true,snapshot:undefined},'Shift unavailable'],[{stale:true},'offline / stale'],[{},'Start Shift']] as const){
   mocks.state.mockReturnValue({...state,...extra});const view=render(<ShiftHeaderWidget ws={ws} userId="u" onOpen={()=>{}} employeeName="Issa"/>);
   expect(screen.getByRole('button').textContent).toContain(label);view.unmount();
  }
 });
 it('keeps the actual user name through role switching and never creates a shift',()=>{
  mocks.state.mockReturnValue(state);const view=render(<ShiftHeaderWidget ws={ws} userId="u" onOpen={()=>{}} employeeName="Actual owner"/>);
  view.rerender(<ShiftHeaderWidget ws={{...ws,role:'manager'}} userId="u" onOpen={()=>{}} employeeName="Actual owner"/>);
  expect(screen.getByRole('button').textContent).toContain('Actual owner');expect(mocks.start).not.toHaveBeenCalled();expect(mocks.close).not.toHaveBeenCalled();
 });
 it('leaving the application open beyond two minutes does not start a shift',()=>{
  vi.useFakeTimers();mocks.state.mockReturnValue(state);render(<ShiftReminders ws={{...ws,role:'cashier'}} userId="u"/>);
  vi.advanceTimersByTime(180000);expect(mocks.start).not.toHaveBeenCalled();expect(mocks.close).not.toHaveBeenCalled();
 });
 it('shows End Shift for an actual open shift without closing it on render',()=>{
  mocks.state.mockReturnValue({...state,now:Date.parse('2026-11-29T10:00:00Z'),mine:{id:'actual-shift',user_id:'u',status:'active',started_at:'2026-11-29T09:00:00Z',ended_at:null,break_seconds:0,break_started_at:null}});
  render(<ShiftHeaderWidget ws={ws} userId="u" onOpen={()=>{}} employeeName="Actual user"/>);
  expect(screen.getByRole('button',{name:/End Shift/})).toBeTruthy();
  expect(mocks.close).not.toHaveBeenCalled();
 });
 it('keeps a signed-out shift paused until an explicit Resume click',async()=>{
  const refetch=vi.fn(async()=>{});
  mocks.act.mockResolvedValue('actual-shift');
  const paused={id:'actual-shift',user_id:'u',status:'on_break',started_at:'2026-11-29T09:00:00Z',ended_at:null,break_seconds:0,break_started_at:'2026-11-29T10:00:00Z'};
  mocks.state.mockReturnValue({...state,now:Date.parse('2026-11-29T11:00:00Z'),mine:paused,refetch});
  const view=render(<ShiftHeaderWidget ws={ws} userId="u" onOpen={()=>{}} employeeName="Actual user"/>);
  expect(screen.getByText('01:00:00')).toBeInTheDocument();
  expect(mocks.act).not.toHaveBeenCalled();expect(mocks.close).not.toHaveBeenCalled();
  mocks.state.mockReturnValue({...state,now:Date.parse('2026-11-29T12:00:00Z'),mine:paused,refetch});
  view.rerender(<ShiftHeaderWidget ws={ws} userId="u" onOpen={()=>{}} employeeName="Actual user"/>);
  expect(screen.getByText('01:00:00')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:/Resume Shift/}));
  await waitFor(()=>expect(refetch).toHaveBeenCalledOnce());
  expect(mocks.act).toHaveBeenCalledWith('p','resume');expect(mocks.close).not.toHaveBeenCalled();
 });
});
