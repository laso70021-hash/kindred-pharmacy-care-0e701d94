import { expect, it } from 'vitest';
import { importErrorMessage } from '@/lib/import-error';

it('preserves native row messages and a safe reference for failed imports', () => {
  const reference = '1451af33-d1bf-45ce-bfb9-456c14200bf2';
  expect(importErrorMessage(Object.assign(new Error('Validation timed out'), { reference }), 'Failed'))
    .toBe(`Validation timed out\nReference: ${reference}`);
  expect(importErrorMessage(new Error('Category is missing'), 'Failed')).toBe('Category is missing');
  expect(importErrorMessage({ reference: '<untrusted>' }, 'Failed')).toBe('Failed');
});
