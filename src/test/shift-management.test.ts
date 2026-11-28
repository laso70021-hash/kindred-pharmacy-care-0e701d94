import { describe, it, expect, vi } from 'vitest';
import { businessDateRange, businessDayKey, closingReminder, DEFAULT_SHIFT_RULES, shiftHours } from '@/lib/shift-management';
import type { Shift } from '@/lib/shifts';
const shift: Shift = { id:'s',pharmacy_id:'p',branch_id:'b',user_id:'u',status:'active',started_at:'2026-11-27T05:00:00Z',ended_at:null,scheduled_minutes:480,extended_minutes:0,break_seconds:0,break_started_at:null,handover_to:null,handover_from_shift:null,accepted_at:null,note:null };
describe('manual shift reporting rules', () => {
 it('keeps legitimate overtime open and provisional at planned hours', () => {
  const result = shiftHours(shift,Date.parse('2026-11-27T13:30:00Z'));
  expect(result.confirmed).toBe(0); expect(result.provisional).toBe(8.5*3600);expect(result.unapproved).toBe(1800);expect(shift.ended_at).toBeNull();
 });
 it('excludes forgotten shifts from confirmed and provisional hours', () => {
  const result=shiftHours(shift,Date.parse('2026-11-28T10:00:00Z'));
  expect(result.review).toBe(true);expect(result.reviewHours).toBe(29*3600);expect(result.confirmed).toBe(0);expect(result.provisional).toBe(0);
 });
 it('separates approved and unapproved overtime and excludes breaks', () => {
  const result=shiftHours({...shift,extended_minutes:30,break_seconds:1800},Date.parse('2026-11-27T15:00:00Z'));
  expect(result.worked).toBe(9.5*3600);expect(result.approved).toBe(1800);expect(result.unapproved).toBe(3600);
 });
 it('confirms only undisputed closed hours; review approval preserves raw time', () => {
  const closed={...shift,status:'ended' as const,ended_at:'2026-11-27T13:00:00Z'};
  expect(shiftHours(closed,0).confirmed).toBe(8*3600);
  expect(shiftHours({...closed,review_status:'pending'},0).confirmed).toBe(0);
  expect(shiftHours({...closed,review_status:'approved'},0).confirmed).toBe(8*3600);
 });
 it('uses tenant midnight with inclusive start and exclusive next-day boundary', () => {
  expect(businessDayKey('2026-11-27T20:59:59.999Z')).toBe('2026-11-27');
  expect(businessDayKey('2026-11-27T21:00:00.000Z')).toBe('2026-11-28');
  expect(businessDayKey('2026-11-27T21:00:00Z','America/New_York')).toBe('2026-11-27');
  expect(shiftHours(shift,Date.parse('2026-11-28T00:00:00Z')).worked).toBe(19*3600);
  expect(businessDateRange({preset:'today',from:'1999-01-01',to:'1999-01-01'},Date.parse('2026-11-27T21:00:00Z'))).toEqual({preset:'today',from:'2026-11-28',to:'2026-11-28'});
 });
 it('supports overnight operating days, branch overrides and 24-hour operation', () => {
  const rules={...DEFAULT_SHIFT_RULES,open:'20:00',close:'06:00',days:[5]};
  expect(closingReminder(Date.parse('2026-11-28T02:45:00Z'),rules)).toBe(true);
  expect(closingReminder(Date.parse('2026-11-28T02:45:00Z'),{...rules,always_open:true})).toBe(false);
  expect(closingReminder(Date.parse('2026-11-28T02:45:00Z'),{...rules,branches:{b:{open:'08:00',close:'20:00',days:[6],always_open:false}}},'b')).toBe(false);
 });
});
