import { createFileRoute } from '@tanstack/react-router';
export const Route=createFileRoute('/api/public/ai-reports')({server:{handlers:{GET:async({request})=>{
 const secret=process.env['CRON_SECRET'];
 if(!secret||request.headers.get('authorization')!==`Bearer ${secret}`)return new Response('Unauthorized',{status:401});
 const {processAIReports}=await import('@/lib/report-processor.server');
 try{
  const {runNativeReportWorker}=await import('@/lib/cloudhike-worker.server');
  return await runNativeReportWorker(request,async()=>{
  const {cloudhikeAdmin}=await import('@/lib/cloudhike-server-client.server');
  const {processShiftReports}=await import('@/lib/shift-email.server');
  const {error}=await (cloudhikeAdmin.rpc as any)('shift_reminders');if(error)throw error;
  const shifts=await processShiftReports();
  return Response.json({...await processAIReports(),shiftReports:shifts});
  });
 }catch(err){console.error('Report processor failed',err instanceof Error?err.message:'unknown');return new Response('Report processing failed',{status:500});}
}}}});
