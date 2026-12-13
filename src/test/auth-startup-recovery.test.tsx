import {act,cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
const test=vi.hoisted(()=>({getSession:vi.fn(),signOut:vi.fn(),toastError:vi.fn(),profileHangs:false,profileFails:false,listener:undefined as undefined|((event:string,session:unknown)=>void),router:{invalidate:vi.fn()},navigate:vi.fn()}));
vi.mock('sonner',()=>({toast:{error:test.toastError}}));
vi.mock('@tanstack/react-router',()=>({useRouter:()=>test.router,useNavigate:()=>test.navigate,useLocation:()=>({pathname:'/admin'})}));
vi.mock('@/lib/offline-auth',()=>({readOfflineIdentity:vi.fn(async()=>null),saveOfflineIdentity:vi.fn(async()=>{}),clearOfflineIdentity:vi.fn(async()=>{})}));
vi.mock('@/lib/offline-store',()=>({purgeBlindFinancialCache:vi.fn(async()=>{}),readOfflineCache:vi.fn(async()=>null),offlineOperations:vi.fn(async()=>[]),writeOfflineCache:vi.fn(async()=>{}),addOfflineOperation:vi.fn(),patchOfflineOperation:vi.fn(),replaceRejectedOperation:vi.fn()}));
vi.mock('@/lib/pharmacy-service',()=>({PharmacyService:{dashboardRoleStamp:async()=>JSON.stringify({roles:[],owned:[],memberships:[]})}}));
vi.mock('@/lib/offline-sync',()=>({isNetworkFailure:()=>false,syncOfflineOperations:vi.fn(async()=>{})}));
vi.mock('@/hooks/useOnline',()=>({useOnline:()=>true}));
vi.mock('@/lib/offline-prepare',()=>({persistableQuery:()=>false}));
vi.mock('@/lib/cloudhike-browser-client',()=>({cloudhike:{auth:{getSession:test.getSession,signOut:test.signOut,onAuthStateChange:(callback:typeof test.listener)=>{test.listener=callback;return {data:{subscription:{unsubscribe:()=>{test.listener=undefined;}}}};}},from:(table:string)=>{
 const result={data:table==='profiles'?{full_name:'Verified account',email:'test@example.invalid',created_at:'2026-12-05'}:[],error:test.profileFails?{message:'Temporary backend failure'}:null};
 const q:any={select:()=>q,eq:()=>q,maybeSingle:()=>test.profileHangs?new Promise(()=>{}):Promise.resolve(result),then:(resolve:any)=>Promise.resolve(result).then(resolve)};return q;
}}}));
import {AuthProvider,useAuth} from '@/hooks/useAuth';
import {OfflineProvider} from '@/components/pwa/OfflineProvider';
const session={user:{id:'test-actor',email:'test@example.invalid',created_at:'2026-12-05',user_metadata:{}}};
function open(){render(<QueryClientProvider client={new QueryClient()}><AuthProvider><OfflineProvider><p>Verified workspace ready</p></OfflineProvider></AuthProvider></QueryClientProvider>);}
beforeEach(()=>{vi.clearAllMocks();test.profileHangs=false;test.profileFails=false;test.signOut.mockReset();test.signOut.mockResolvedValue({error:null});test.getSession.mockReset();test.getSession.mockResolvedValue({data:{session},error:null});});
afterEach(()=>{cleanup();vi.useRealTimers();vi.restoreAllMocks();});
it('retries a failed sign-in check in place and opens the verified workspace',async()=>{
 test.getSession.mockResolvedValueOnce({data:{session:null},error:new TypeError('Failed to fetch')});open();
 expect(await screen.findByRole('alert')).toHaveTextContent('We couldn’t verify your sign-in');
 expect(screen.queryByText('Verified workspace ready')).not.toBeInTheDocument();
 fireEvent.click(screen.getByRole('button',{name:'Try again'}));
 expect(await screen.findByText('Verified workspace ready')).toBeInTheDocument();
 expect(test.getSession).toHaveBeenCalledTimes(2);
});
it('shows pending verification at twelve seconds and a recoverable error for a profile read that never settles',async()=>{
 vi.useFakeTimers();test.profileHangs=true;open();await act(async()=>{});
 await act(async()=>{await vi.advanceTimersByTimeAsync(12000);});
 expect(screen.getByText('Verifying your sign-in…')).toBeInTheDocument();
 expect(screen.queryByRole('alert')).not.toBeInTheDocument();
 await act(async()=>{await vi.advanceTimersByTimeAsync(13000);});
 expect(screen.getByRole('alert')).toHaveTextContent('We couldn’t verify your sign-in');
 expect(screen.queryByText('Verified workspace ready')).not.toBeInTheDocument();
 test.profileHangs=false;fireEvent.click(screen.getByRole('button',{name:'Try again'}));await act(async()=>{});
 expect(screen.getByText('Verified workspace ready')).toBeInTheDocument();
});
it('finishes hydration from a verified initial-session event and ignores an older stalled request',async()=>{
 vi.useFakeTimers();test.getSession.mockImplementation(()=>new Promise(()=>{}));open();
 await act(async()=>{test.listener?.('INITIAL_SESSION',session);await vi.advanceTimersByTimeAsync(1);});
 expect(screen.getByText('Verified workspace ready')).toBeInTheDocument();
 await act(async()=>{await vi.advanceTimersByTimeAsync(25000);});
 expect(screen.getByText('Verified workspace ready')).toBeInTheDocument();
 expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
it('does not grant fallback dashboard access after profile or role verification fails',async()=>{
 test.profileFails=true;open();expect(await screen.findByRole('alert')).toHaveTextContent('could not be verified');
 expect(screen.queryByText('Verified workspace ready')).not.toBeInTheDocument();
});
function SignOutProbe(){const auth=useAuth();return <><p>{auth.isLoading?'Loading':auth.user?.email??'Signed out'}</p><button onClick={()=>void auth.signOut()}>Sign out</button></>;}
function openSignOut(){const client=new QueryClient();client.setQueryData(['preserved-on-error'],42);render(<QueryClientProvider client={client}><AuthProvider><SignOutProbe/></AuthProvider></QueryClientProvider>);return client;}
it('waits for the server pause before clearing identity and ignores duplicate sign-out clicks',async()=>{
 let finish!:(value:{error:null})=>void;
 test.signOut.mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));
 const client=openSignOut();await screen.findByText(session.user.email);
 fireEvent.click(screen.getByRole('button',{name:'Sign out'}));fireEvent.click(screen.getByRole('button',{name:'Sign out'}));
 expect(test.signOut).toHaveBeenCalledTimes(1);expect(test.signOut).toHaveBeenCalledWith({scope:'global'});
 expect(screen.getByText(session.user.email)).toBeInTheDocument();expect(client.getQueryData(['preserved-on-error'])).toBe(42);
 await act(async()=>{finish({error:null});});
 await screen.findByText('Signed out');expect(client.getQueryData(['preserved-on-error'])).toBeUndefined();
 expect(test.navigate).toHaveBeenCalledWith({to:'/auth',replace:true});
});
it('keeps the identity and cached data when the server cannot pause the shift',async()=>{
 test.signOut.mockResolvedValue({error:new Error('Pause failed')});
 const client=openSignOut();await screen.findByText(session.user.email);
 fireEvent.click(screen.getByRole('button',{name:'Sign out'}));
 await waitFor(()=>expect(test.toastError).toHaveBeenCalledWith('Sign-out could not be completed',{description:'Pause failed'}));
 expect(screen.getByText(session.user.email)).toBeInTheDocument();expect(client.getQueryData(['preserved-on-error'])).toBe(42);
 expect(test.navigate).not.toHaveBeenCalled();
 test.signOut.mockResolvedValue({error:null});fireEvent.click(screen.getByRole('button',{name:'Sign out'}));await screen.findByText('Signed out');
});
it('asks for reconnection instead of claiming an unconfirmed offline pause',async()=>{
 openSignOut();await screen.findByText(session.user.email);
 vi.spyOn(navigator,'onLine','get').mockReturnValue(false);
 fireEvent.click(screen.getByRole('button',{name:'Sign out'}));
 expect(test.signOut).not.toHaveBeenCalled();expect(test.toastError).toHaveBeenCalledWith('Sign-out could not be completed',{description:'Reconnect to sign out and pause your shift.'});
 expect(screen.getByText(session.user.email)).toBeInTheDocument();
});
