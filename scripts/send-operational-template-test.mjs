import fs from 'node:fs/promises';
import ts from 'typescript';
const load = async path => import('data:text/javascript;base64,' + Buffer.from(ts.transpileModule(await fs.readFile(path, 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText).toString('base64'));
const { operationalReportEmail } = await load('src/lib/operational-email-template.ts');
const { sendAppEmail } = await load('src/lib/cloudhike-email.server.ts');
await fs.mkdir('tmp/email-previews', { recursive: true });
for (const frequency of ['daily', 'weekly', 'monthly']) {
  const email = operationalReportEmail({ businessId: '7c7e1cc5-efdb-4b02-93fb-5bacdd2a10ab', business: 'Example Pharmacy — QA Preview', frequency, period: { start: '2026-11-28T21:00:00Z', end: '2026-11-29T21:00:00Z' }, sales: { count: 0, total: 0 }, expenses: { count: 0, total: 0 }, orders: { count: 0, total: 0 }, stock: { currentUnits: 0, expiredUnits: 0, expiringWithin30Days: 0 }, insights: 'Synthetic template preview only. These figures do not represent any business records. No profitability, inventory movement or staff performance conclusion can be drawn from this test.', test: true });
  await fs.writeFile(`tmp/email-previews/${frequency}.html`, email.html);
  await sendAppEmail('laso70021@gmail.com', email.subject, email.text, `operational-template-20261130-v1:${frequency}`, email.html);
  console.log(JSON.stringify({ frequency, recipient: 'laso70021@gmail.com', providerAccepted: true }));
}
