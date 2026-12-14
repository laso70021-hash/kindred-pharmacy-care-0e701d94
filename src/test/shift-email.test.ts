import { afterEach, expect, it, vi } from 'vitest';
import { processShiftReports } from '@/lib/shift-email.server';
const mocks=vi.hoisted(()=>({rpc:vi.fn(),update:vi.fn(),send:vi.fn(),from:vi.fn()}));
vi.mock('@/lib/cloudhike-server-client.server',()=>({cloudhikeAdmin:{rpc:mocks.rpc,from:mocks.from}}));
vi.mock('@/lib/cloudhike-email.server',()=>({sendAppEmail:mocks.send}));
const delivery={id:'delivery',shift_id:'s',revision:1,recipient:'fixture@example.test',business:'Fixture',employee:'Fixture employee',branch:'HQ',payload:{administrative:false,shift:{id:'s',pharmacy_id:'business',started_at:'2026-11-28T05:00:00Z',ended_at:'2026-11-28T13:00:00Z',break_seconds:0,break_started_at:null,scheduled_minutes:480,extended_minutes:0},summary:{sales_count:1,gross:100,net:90,cash:90,mobile:0,card:0,bank:0,other:0,refunds:0,paid_outs:0,drops:0,opening_cash:0,expected_cash:90,discounts:10}}};
afterEach(()=>vi.resetAllMocks());
function setup(){mocks.rpc.mockResolvedValue({data:[delivery],error:null});const query={eq:vi.fn(),then:(resolve:(v:unknown)=>unknown)=>Promise.resolve({error:null}).then(resolve)};query.eq.mockReturnValue(query);mocks.update.mockReturnValue(query);mocks.from.mockImplementation((table:string)=>table==='pharmacies'?{select:()=>({eq:()=>({single:async()=>({data:{settings:{shifts:{timezone:'Africa/Dar_es_Salaam'}}},error:null})})})}:{update:mocks.update});}
it('uses a stable report delivery idempotency key and never changes shift records',async()=>{
 setup();mocks.send.mockResolvedValue({sent:true});expect(await processShiftReports('s')).toEqual({sent:1,failed:0});
 expect(mocks.send).toHaveBeenCalledWith('fixture@example.test',expect.stringContaining('Shift sales report'),expect.stringContaining('Total shift sales: TZS 90'),'shift-report-delivery',expect.stringContaining('View Shift Details'),{standaloneHtml:true});
 expect(mocks.from).toHaveBeenCalledWith('shift_report_deliveries');expect(mocks.from).not.toHaveBeenCalledWith('employee_shifts');
});
it('a failed email preserves closure and schedules a retry with the same key',async()=>{
 setup();mocks.send.mockRejectedValue(new Error('Provider unavailable'));expect(await processShiftReports('s')).toEqual({sent:0,failed:1});
 expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({last_error:'Provider unavailable',next_attempt_at:expect.any(String)}));
 expect(mocks.update).not.toHaveBeenCalledWith(expect.objectContaining({status:'active'}));
});

it('queues incomplete financial data for review instead of sending fabricated zero totals',async()=>{
 setup();mocks.rpc.mockResolvedValue({data:[{...delivery,payload:{...delivery.payload,summary:{net:0}}}],error:null});
 expect(await processShiftReports('s')).toEqual({sent:0,failed:1});expect(mocks.send).not.toHaveBeenCalled();
});
