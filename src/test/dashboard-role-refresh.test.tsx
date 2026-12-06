import { act,cleanup,render,screen,waitFor } from '@testing-library/react';
import { QueryClient,QueryClientProvider } from '@tanstack/react-query';
import { afterEach,beforeEach,expect,it,vi } from 'vitest';
import { notifyRoleChange, ROLE_REFRESH_INTERVAL_MS } from '@/lib/role-refresh';
import { AuthProvider,useAuth } from '@/hooks/useAuth';
const mocks=vi.hoisted(()=>({navigate:vi.fn(),router:{invalidate:vi.fn()},clear:vi.fn(async()=>{}),stamp:vi.fn(),admin:false}));
vi.mock('@tanstack/react-router',()=>({useNavigate:()=>mocks.navigate,useRouter:()=>mocks.router}));
vi.mock('@/lib/pharmacy-service',()=>({PharmacyService:{dashboardRoleStamp:mocks.stamp}}));
vi.mock('@/lib/offline-auth',()=>({clearOfflineIdentity:mocks.clear,saveOfflineIdentity:vi.fn(async()=>{}),readOfflineIdentity:vi.fn()}));
vi.mock('@/lib/offline-sync',()=>({isNetworkFailure:()=>false}));
vi.mock('@/lib/cloudhike-browser-client',()=>{
 const user={id:'same-user',email:'fixture@example.test',created_at:'2026-11-28',user_metadata:{}};
 return {cloudhike:{auth:{onAuthStateChange:()=>({data:{subscription:{unsubscribe:vi.fn()}}}),getSession:async()=>({data:{session:{user}}})},from:(table:string)=>{
  const result=()=>({data:table==='profiles'?{full_name:'Same employee',email:user.email,created_at:user.created_at}:mocks.admin?[{role:'super_admin'}]:[],error:null});
  const q:any={select:()=>q,eq:()=>q,maybeSingle:async()=>result(),then:(resolve:any)=>Promise.resolve(result()).then(resolve)};return q;
 }}};
});
beforeEach(()=>{vi.clearAllMocks();mocks.admin=false;});
afterEach(()=>{cleanup();vi.useRealTimers();vi.restoreAllMocks();});
function Status(){const a=useAuth();return <p>{a.isLoading?'loading':`${a.user?.id}:${a.isSuperAdmin?'admin':'tenant'}`}</p>;}
it('refreshes changed database roles on focus without signing in again or changing identity',async()=>{
 const first=JSON.stringify({roles:[],owned:[],memberships:[]});
 mocks.stamp.mockResolvedValue(first);const routerInvalidate=mocks.router.invalidate;
 const client=new QueryClient();render(<QueryClientProvider client={client}><AuthProvider><Status/></AuthProvider></QueryClientProvider>);
 await screen.findByText('same-user:tenant');await waitFor(()=>expect(mocks.stamp).toHaveBeenCalled());
 mocks.clear.mockImplementationOnce(()=>new Promise<void>(()=>{}));
 mocks.admin=true;mocks.stamp.mockResolvedValue(JSON.stringify({roles:['super_admin'],owned:[],memberships:[]}));
 await act(async()=>{window.dispatchEvent(new Event('focus'));});
 await screen.findByText('same-user:admin');expect(mocks.clear).toHaveBeenCalledWith('same-user');expect(routerInvalidate).toHaveBeenCalled();
 await waitFor(()=>expect(mocks.navigate).toHaveBeenCalledWith({to:'/admin',replace:true}));
});

const tenantStamp=JSON.stringify({roles:[],owned:[],memberships:[]});
const adminStamp=JSON.stringify({roles:['super_admin'],owned:[],memberships:[]});
async function ready(){
 mocks.stamp.mockResolvedValue(tenantStamp);
 render(<QueryClientProvider client={new QueryClient()}><AuthProvider><Status/></AuthProvider></QueryClientProvider>);
 await screen.findByText('same-user:tenant');
 await waitFor(()=>expect(mocks.stamp).toHaveBeenCalled());
 await act(async()=>{});
}
it('rechecks immediately after a role save in this window',async()=>{
 await ready();mocks.stamp.mockResolvedValue(adminStamp);
 await act(async()=>notifyRoleChange());
 await screen.findByText('same-user:admin');
});
it('rechecks a role-save hint from another tab without trusting any role in the event',async()=>{
 await ready();mocks.stamp.mockResolvedValue(adminStamp);
 await act(async()=>window.dispatchEvent(new StorageEvent('storage',{key:'afyadawa:access-refresh',newValue:'wake-up-only'})));
 await screen.findByText('same-user:admin');
});
it('detects changes from another device on the three-second fallback',async()=>{
 await ready();mocks.stamp.mockResolvedValue(adminStamp);
 expect(ROLE_REFRESH_INTERVAL_MS).toBe(3000);
 await screen.findByText('same-user:admin',{}, {timeout:4500});
});
it('does not lose a save notification while a server recheck is already running',async()=>{
 await ready();let finish!:(value:string)=>void;
 mocks.stamp.mockImplementationOnce(()=>new Promise<string>(resolve=>{finish=resolve;})).mockResolvedValue(adminStamp);
 await act(async()=>window.dispatchEvent(new Event('focus')));
 await act(async()=>notifyRoleChange());
 await act(async()=>finish(tenantStamp));
 await screen.findByText('same-user:admin');
});
