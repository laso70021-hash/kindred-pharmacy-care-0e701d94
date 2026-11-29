import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, it, expect, vi } from 'vitest';
import { ShiftHeaderWidget, ShiftReminders } from '@/components/workspace/ShiftControl';
import type { Workspace } from '@/lib/pharmacy-types';
import { DEFAULT_SHIFT_RULES } from '@/lib/shift-management';
const mocks=vi.hoisted(()=>({state:vi.fn(),start:vi.fn(),close:vi.fn()}));
vi.mock('@/hooks/useShiftState',()=>({useShiftState:mocks.state}));
vi.mock('@/lib/shift-service',()=>({ShiftService:{start:mocks.start,close:mocks.close}}));
vi.mock('@/lib/shift.functions',()=>({deliverShiftReport:vi.fn()}));
vi.mock('@/lib/pharmacy-service',()=>({WorkspaceService:{}}));
vi.mock('@tanstack/react-start',()=>({useServerFn:(fn:unknown)=>fn}));
const ws={id:'p',role:'owner'} as Workspace;
const state={mine:null,snapshot:{shifts:[],rules:DEFAULT_SHIFT_RULES},now:0,stale:false,isLoading:false,isError:false};
afterEach(()=>{cleanup();vi.clearAllMocks();vi.useRealTimers();});
describe('verified shift status and manual start',()=>{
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
});
