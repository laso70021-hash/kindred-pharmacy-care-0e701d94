import { describe, expect, it } from 'vitest';
import { copyScheduleInput, rosterDayName, rotationDayDate, scheduleCalendar, type ShiftScheduleDefinition } from '@/lib/shift-schedule';

describe('copy saved roster', () => {
  it('labels calendar dates and rotation offsets with their actual weekdays', () => {
    const week = scheduleCalendar('2026-12-01', 'week');
    expect(week.dates.map(rosterDayName)).toEqual(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']);
    expect(week.dates[0]).toBe('2026-11-30');
    expect(rosterDayName(rotationDayDate('2026-12-01', 3))).toBe('Friday');
    expect(rotationDayDate('2026-12-01', 6)).toBe('2026-12-07');
  });
  it('creates an independent draft without carrying over identity or employee', () => {
    const original: ShiftScheduleDefinition = {
      id: 'original', pharmacy_id: 'tenant', branch_id: 'branch', user_id: 'first-employee',
      timezone: 'Africa/Dar_es_Salaam', recurrence: 'weekly', start_date: '2026-12-01',
      end_date: '2026-12-31', shift_label: 'night', occurrence_status: 'working',
      start_time: '22:00', end_time: '06:00', weekly_days: [
        { weekday: 1, status: 'working', start: '22:00', end: '06:00' },
        { weekday: 2, status: 'off' },
      ], rotation: [{ day_offset: 0, status: 'off' }],
      rotation_anchor_date: '2026-12-01', notes: 'Handover at opening', revision: 4,
    };
    const draft = copyScheduleInput(original);
    expect(draft).not.toHaveProperty('id');
    expect(draft).not.toHaveProperty('revision');
    expect(draft.user_id).toBe('');
    expect(draft).toMatchObject({ branch_id: 'branch', timezone: original.timezone,
      start_date: original.start_date, end_date: original.end_date, shift_label: 'night',
      start_time: '22:00', end_time: '06:00', weekly_days: original.weekly_days });
    draft.weekly_days[0]!.start = '21:00';
    draft.rotation[0]!.status = 'working';
    expect(original.weekly_days[0]!.start).toBe('22:00');
    expect(original.rotation[0]!.status).toBe('off');
  });
});
