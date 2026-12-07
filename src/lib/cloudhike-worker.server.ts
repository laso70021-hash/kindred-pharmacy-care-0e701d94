import { AsyncLocalStorage } from 'node:async_hooks';
import { timingSafeEqual } from 'node:crypto';
import { primaryRuntime } from './primary-runtime.server';
import type { PrimaryActor } from './primary-session.server';
const context = new AsyncLocalStorage<{runtime: ReturnType<typeof primaryRuntime>;actor:PrimaryActor;worker:true}>();
export const nativeWorkerIdentity = () => context.getStore();
/** Called only after the import callback signature and persisted job ownership are verified. */
export function withImportWorker<T>(runtime:ReturnType<typeof primaryRuntime>,actor:PrimaryActor,work:()=>Promise<T>){
 return context.run({runtime,actor,worker:true},work);
}
/** Server-only scope; worker authority is never derived from browser JSON. */
export async function runNativeReportWorker<T>(request: Request, work:()=>Promise<T>) {
 const secret=process.env['CRON_SECRET'];
 const received=Buffer.from(request.headers.get('authorization')??'');
 const expected=Buffer.from('Bearer '+(secret??''));
 if(!secret||received.length!==expected.length||!timingSafeEqual(received,expected))throw new Error('Worker authorization required');
 const runtime=primaryRuntime(request);
 if(!await runtime.isActive())throw new Error('CloudHike is not active');
 return context.run({runtime,worker:true,actor:{id:'00000000-0000-4000-8000-000000000000',email:'',version:'worker',method:'password'}},work);
}
