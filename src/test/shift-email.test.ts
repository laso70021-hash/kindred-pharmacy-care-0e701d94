import { afterEach, expect, it, vi } from 'vitest';
import { processShiftReports } from '@/lib/shift-email.server';
const mocks=vi.hoisted(()=>({rpc:vi.fn(),update:vi.fn(),send:vi.fn(),from:vi.fn()}));
vi.mock('@/integrations/supabase/client.server',()=>({supabaseAdmin:{rpc:mocks.rpc,from:mocks.from}}));
vi.mock('@/lib/resend.server',()=>({sendAppEmail:mocks.send}));
const delivery={id:'delivery',shift_id:'s',revision:1,recipient:'fixture@example.test',business:'Fixture',employee:'Fixture employee',branch:'HQ',payload:{administrative:false,shift:{id:'s',started_at:'2026-11-28T05:00:00Z',ended_at:'2026-11-28T13:00:00Z',break_seconds:0,break_started_at:null,scheduled_minutes:480,extended_minutes:0},summary:{gross:100,net:90,cash:90}}};
afterEach(()=>vi.resetAllMocks());
function setup(){mocks.rpc.mockResolvedValue({data:[delivery],error:null});const query={eq:vi.fn(),then:(resolve:(v:unknown)=>unknown)=>Promise.resolve({error:null}).then(resolve)};query.eq.mockReturnValue(query);mocks.update.mockReturnValue(query);mocks.from.mockReturnValue({update:mocks.update});}
it('uses a stable report delivery idempotency key and never changes shift records',async()=>{
 setup();mocks.send.mockResolvedValue({sent:true});expect(await processShiftReports('s')).toEqual({sent:1,failed:0});
 expect(mocks.send).toHaveBeenCalledWith('fixture@example.test',expect.stringContaining('Shift sales report'),expect.stringContaining('net: 90'),'shift-report-delivery');
 expect(mocks.from).toHaveBeenCalledWith('shift_report_deliveries');expect(mocks.from).not.toHaveBeenCalledWith('employee_shifts');
});
it('a failed email preserves closure and schedules a retry with the same key',async()=>{
 setup();mocks.send.mockRejectedValue(new Error('Provider unavailable'));expect(await processShiftReports('s')).toEqual({sent:0,failed:1});
 expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({last_error:'Provider unavailable',next_attempt_at:expect.any(String)}));
 expect(mocks.update).not.toHaveBeenCalledWith(expect.objectContaining({status:'active'}));
});
