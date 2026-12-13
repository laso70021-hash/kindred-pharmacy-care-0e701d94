import {afterEach,beforeEach,expect,it,vi} from 'vitest';

const fetchMock=vi.fn();
const identity={user:{id:'actor',email:'staff@example.invalid'},csrf:'verified-csrf',method:'password'};
const response=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
beforeEach(()=>{vi.resetModules();fetchMock.mockReset();vi.stubGlobal('fetch',fetchMock);history.replaceState(null,'','/auth');});
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();});

it('preserves the authenticated client and CSRF when sign-out fails, then permits retry',async()=>{
 const {nativeAuth}=await import('@/lib/cloudhike-browser-client');
 fetchMock.mockResolvedValueOnce(response(identity));
 await nativeAuth.signInWithPassword({email:identity.user.email,password:'test-only'});
 fetchMock.mockResolvedValueOnce(response({error:'Pause could not be saved',code:'AUTH_UNAVAILABLE'},503));
 expect((await nativeAuth.signOut({scope:'global'})).error).toBeInstanceOf(Error);
 fetchMock.mockResolvedValueOnce(response({signedOut:true}));
 expect((await nativeAuth.signOut({scope:'global'})).error).toBeNull();
 for(const index of [1,2]){
  const options=fetchMock.mock.calls[index]![1];
  expect(options.headers['x-afyadawa-csrf']).toBe(identity.csrf);
  expect(JSON.parse(options.body)).toEqual({action:'logout',global:true});
 }
});
it('does not restore a stale session read after the server has paused the shift and signed out',async()=>{
 const {nativeAuth}=await import('@/lib/cloudhike-browser-client');
 fetchMock.mockResolvedValueOnce(response(identity));
 await nativeAuth.signInWithPassword({email:identity.user.email,password:'test-only'});
 let finish!:(response:Response)=>void;
 fetchMock.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
 const pending=nativeAuth.getSession();
 fetchMock.mockResolvedValueOnce(response({signedOut:true}));
 expect((await nativeAuth.signOut({scope:'global'})).error).toBeNull();
 finish(response(identity));
 expect((await pending).data.session).toBeNull();
});
it('finishes local cleanup when a retry finds the session already revoked',async()=>{
 const {nativeAuth}=await import('@/lib/cloudhike-browser-client');
 fetchMock.mockResolvedValueOnce(response(identity));
 await nativeAuth.signInWithPassword({email:identity.user.email,password:'test-only'});
 fetchMock.mockResolvedValueOnce(response({error:'Session no longer valid',code:'INVALID_SESSION'},401));
 expect((await nativeAuth.signOut({scope:'global'})).error).toBeNull();
});
it('allows retry after a sign-out response stalls without replaying the request automatically',async()=>{
 const {nativeAuth}=await import('@/lib/cloudhike-browser-client');
 fetchMock.mockResolvedValueOnce(response(identity));
 await nativeAuth.signInWithPassword({email:identity.user.email,password:'test-only'});
 vi.useFakeTimers();
 let finish!:(response:Response)=>void;
 fetchMock.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
 const pending=nativeAuth.signOut({scope:'global'});
 await vi.advanceTimersByTimeAsync(20001);
 expect((await pending).error).toMatchObject({message:'Sign-out timed out. Check your connection and try again.'});
 expect(fetchMock).toHaveBeenCalledTimes(2);
 finish(response({signedOut:true}));
 fetchMock.mockResolvedValueOnce(response({code:'INVALID_SESSION'},401));
 expect((await nativeAuth.signOut({scope:'global'})).error).toBeNull();
});
