import { createFileRoute } from '@tanstack/react-router';
export const Route=createFileRoute('/api/public/ai-reports')({server:{handlers:{GET:async({request})=>{
 const secret=process.env['CRON_SECRET'];
 if(!secret||request.headers.get('authorization')!==`Bearer ${secret}`)return new Response('Unauthorized',{status:401});
 const {processAIReports}=await import('@/lib/report-processor.server');
 try{
  const {supabaseAdmin}=await import('@/integrations/supabase/client.server');
  const {processShiftReports}=await import('@/lib/shift-email.server');
  const {error}=await (supabaseAdmin.rpc as any)('shift_reminders');if(error)throw error;
  const shifts=await processShiftReports();
  return Response.json({...await processAIReports(),shiftReports:shifts});
 }catch(err){console.error('Report processor failed',err instanceof Error?err.message:'unknown');return new Response('Report processing failed',{status:500});}
}}}});
