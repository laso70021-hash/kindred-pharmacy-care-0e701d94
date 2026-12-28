import {expect,it} from 'vitest';
import {newPasswordError} from '@/lib/password-policy';
import {primaryAuthMessage} from '@/lib/primary-auth-messages';

it('uses the same minimum and bcrypt byte limit for all new passwords',()=>{
 expect(newPasswordError('1234567')).toContain('8 characters');
 expect(newPasswordError('12345678','12345678')).toBeNull();
 expect(newPasswordError('a'.repeat(72))).toBeNull();
 expect(newPasswordError('a'.repeat(73))).toContain('too long');
 expect(newPasswordError('🙂'.repeat(19))).toContain('too long');
});
it('compares the exact password including spaces and case',()=>{
 expect(newPasswordError(' Password1! ',' Password1! ')).toBeNull();
 expect(newPasswordError('Password1!','password1!')).toContain('do not match');
 expect(newPasswordError(' Password1! ','Password1!')).toContain('do not match');
});
it('gives unknown accounts and incorrect passwords the same recovery guidance',()=>{
 const message=primaryAuthMessage('AUTH_REJECTED',401);
 expect(message).toContain('Email or password is incorrect');
 expect(message).toContain('Forgot password');
 expect(message).not.toContain('verified');
});
it('shows email verification guidance only for unconfirmed accounts',()=>{
 const message=primaryAuthMessage('AUTH_EMAIL_NOT_CONFIRMED',403);
 expect(message).toContain('verify your email');
 expect(message).toContain('same email and original password');
});
