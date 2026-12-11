import { beforeEach, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ execute: vi.fn(), authenticate: vi.fn(), db: vi.fn() }));
vi.mock('@tanstack/react-router', () => ({ createFileRoute: () => (options: unknown) => ({ options }) }));
vi.mock('@/lib/primary-runtime.server', () => ({ primaryRuntime: () => ({ db: state.db, sessions: { authenticate: state.authenticate } }) }));
vi.mock('@/lib/primary-auth-handler.server', () => ({ primarySessionToken: () => 'test-session' }));
vi.mock('@/lib/cloudhike-query.server', () => ({ executeCloudQuery: state.execute }));
import { Route } from '@/routes/api/cloudhike-workspace';

const post = (Route as unknown as { options: { server: { handlers: { POST: (input: { request: Request }) => Promise<Response> } } } }).options.server.handlers.POST;
const reference = '1451af33-d1bf-45ce-bfb9-456c14200bf2';
const request = () => new Request('http://127.0.0.1:5173/api/cloudhike-workspace', {
  method: 'POST', headers: { origin: 'http://127.0.0.1:5173', 'content-type': 'application/json', 'x-afyadawa-csrf': 'test-csrf' },
  body: JSON.stringify({ kind: 'rpc', name: 'enterprise_import_preview', args: { _rows: [{ 'Product Name': 'private-customer-product' }] }, requestId: reference }),
});
beforeEach(() => {
  vi.resetAllMocks();
  state.authenticate.mockResolvedValue({ id: 'test-actor' });
  state.db.mockResolvedValue([{ operational_ready: true }]);
});

it('correlates a native validation timeout without logging imported row data', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    state.execute.mockRejectedValue(Object.assign(new Error('Internal SQL text'), { code: '57014', routine: 'ProcessInterrupts' }));
    const response = await post({ request: request() });
    const body = await response.json();
    expect(response.status).toBe(503);
    expect(body.error).toMatchObject({ code: '57014', reference });
    expect(body.error.message).toContain('Validation did not finish in time');
    expect(body.error.message).not.toContain('Internal SQL');
    expect(log).toHaveBeenCalledWith(expect.stringContaining(reference));
    expect(JSON.stringify(log.mock.calls)).not.toContain('private-customer-product');
    expect(JSON.stringify(log.mock.calls)).not.toContain('Internal SQL');
  } finally { log.mockRestore(); }
});

it('keeps a useful row-validation message and hides unexpected database details', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    state.execute.mockRejectedValueOnce(Object.assign(new Error('Choose an authorized branch'), { code: '42501' }));
    const denied = await post({ request: request() });
    expect(denied.status).toBe(400);
    expect((await denied.json()).error.message).toBe('Choose an authorized branch');
    state.execute.mockRejectedValueOnce(Object.assign(new Error('private schema and SQL details'), { code: '42703' }));
    const failed = await post({ request: request() });
    const body = await failed.json();
    expect(body.error.reference).toBe(reference);
    expect(body.error.message).not.toContain('private schema');
    expect(body.error.message).not.toContain('No partial stock change was saved');
  } finally { log.mockRestore(); }
});
