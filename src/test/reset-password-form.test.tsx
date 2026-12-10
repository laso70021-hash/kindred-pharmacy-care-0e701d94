import{cleanup,fireEvent,render,screen,waitFor}from'@testing-library/react';import{afterEach,expect,it,vi}from'vitest';
const mocks=vi.hoisted(()=>({navigate:vi.fn(),update:vi.fn(async()=>({error:null}))}));
vi.mock('@tanstack/react-router',()=>({createFileRoute:()=>()=>({}),useNavigate:()=>mocks.navigate}));
vi.mock('@/lib/cloudhike-browser-client',()=>({cloudhike:{auth:{getSession:async()=>({data:{session:null}}),updateUser:mocks.update}}}));
import{ResetPasswordPage}from'@/routes/reset-password';
afterEach(()=>{cleanup();vi.clearAllMocks();history.replaceState(null,'','/');});
it('checks matching passwords and uses role-based navigation after mailbox recovery',async()=>{
 history.replaceState(null,'','/reset-password#native_reset='+'x'.repeat(43));render(<ResetPasswordPage/>);
 const password=await screen.findByLabelText('New password'),confirmation=screen.getByLabelText('Confirm new password');
 fireEvent.change(password,{target:{value:' New-password-2026! '}});fireEvent.change(confirmation,{target:{value:'New-password-2026!'}});
 fireEvent.submit(password.closest('form')!);expect(screen.getByRole('alert')).toHaveTextContent('do not match');expect(mocks.update).not.toHaveBeenCalled();
 fireEvent.change(confirmation,{target:{value:' New-password-2026! '}});fireEvent.submit(password.closest('form')!);
 await waitFor(()=>expect(mocks.update).toHaveBeenCalledWith({password:' New-password-2026! '}));
 await waitFor(()=>expect(mocks.navigate).toHaveBeenCalledWith({to:'/auth',replace:true}));expect(mocks.navigate).not.toHaveBeenCalledWith({to:'/admin',replace:true});
});
it('submits the displayed autofilled password without requiring a second auth listener',async()=>{
 history.replaceState(null,'','/reset-password#native_reset='+'x'.repeat(43));render(<ResetPasswordPage/>);
 const password=await screen.findByLabelText('New password'),confirmation=screen.getByLabelText('Confirm new password'),setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!;
 setter.call(password,'Autofilled-password-2026!');setter.call(confirmation,'Autofilled-password-2026!');fireEvent.submit(password.closest('form')!);
 await waitFor(()=>expect(mocks.update).toHaveBeenCalledWith({password:'Autofilled-password-2026!'}));
});
