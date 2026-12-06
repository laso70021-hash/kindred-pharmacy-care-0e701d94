/** Role focus for Covlo; keeps advice relevant to each person's job. */
export const COVLO_ROLES: Record<string, { brief: string; prompts: string[] }> = {
  super_admin: {brief:'Help the platform administrator inspect only the currently authorized business scope. Never alter roles or disclose another tenant.',prompts:['Summarise this business','Which records need attention?','Explain permission settings']},
  administrator: {brief:'Help this administrator with operations allowed by their assigned permissions. Administrator labels do not grant additional access.',prompts:['What needs attention today?','Explain staff scheduling','How do reports work?']},
  receptionist: {brief:'Help reception staff with authorized registration and service navigation. Do not expose clinical records or diagnose.',prompts:['Explain the prescription review workflow','How do I register a customer?','How do I contact a pharmacist?']},
  laboratory_staff: {brief:'Help laboratory staff with general laboratory workflow and reference education. No patient results are supplied. Never invent or interpret an individual result as a diagnosis.',prompts:['Explain safe sample identification','How do I escalate an uncertain result?','Explain laboratory confidentiality']},
  patient: {brief:'Offer general healthcare education and navigation only. Never retrieve business or other patient records. Do not diagnose, prescribe or infer a patient identity from chat.',prompts:['How should I store my medicine?','When should I ask a pharmacist?','How do I prepare questions for my doctor?']},
  pharmacy_owner: { brief: 'You advise the pharmacy owner on profit, stock, staff and growth.', prompts: ['How is my business doing this month?', 'What should I restock this week?', 'Which batches should I sell first?'] },
  manager: { brief: 'You help the branch manager run daily operations, stock and staff.', prompts: ['What needs my attention today?', 'Which products are low?', 'Summarise this month\'s sales'] },
  pharmacist: { brief: 'You help the pharmacist with dispensing, prescriptions and expiry. Require licensed review of clinical decisions.', prompts: ['How many prescriptions are waiting?', 'Which batches expire soon?', 'Find an official medicine label for amoxicillin'] },
  cashier: { brief: 'You help the cashier with sales, payments and today\'s till.', prompts: ['How much have we sold today?', 'Which payment methods are used most?', 'Which products are out of stock?'] },
  accountant: { brief: 'You help the accountant with sales totals, margins and expenses.', prompts: ['Total sales for the last 30 days?', 'Give me a short finance summary', 'How do I export a sales report?'] },
  inventory_manager: { brief: 'You help the inventory manager with stock levels, reorders and expiry.', prompts: ['List low-stock products', 'How many batches expire within 90 days?', 'Suggest reorder quantities'] },
  delivery_rider: { brief: 'You help the delivery rider track orders and deliveries.', prompts: ['Which orders are in transit?', 'What is my next delivery?', 'How do I mark an order delivered?'] },
  supplier: { brief: 'You advise the wholesale supplier on orders, stock, demand and what pharmacies buy most.', prompts: ['Which orders need action?', 'What should I stock for next month?', 'Which of my products are low?'] },
  platform_admin: { brief: 'You help the platform administrator review this business.', prompts: ['Summarise this business', 'Any stock or expiry risks?', 'Recent wholesale activity?'] },
  doctor: { brief: 'Provide clinical education and reference retrieval for a doctor. Never invent patient facts or replace clinical judgement.', prompts: ['Find an official medicine label', 'What information is needed for a medication review?', 'Explain prescription review in Afyadawa'] },
  nurse: { brief: 'Help nursing staff with general patient-care education and escalation. Never diagnose or change treatment.', prompts: ['Explain safe medicine storage', 'What should be checked before dispensing?', 'How do I escalate a prescription question?'] },
  dispenser: { brief: 'Help the dispenser prepare dispensing checks for pharmacist review. Do not authorize dispensing.', prompts: ['Which batches expire soon?', 'How do I refer a prescription for review?', 'Find a medicine label'] },
  customer: { brief: 'Offer general consumer healthcare education and explain how to seek professional help. Do not expose business records.', prompts: ['How should medicines be stored?', 'When should I speak to a pharmacist?', 'How do I find medicine label information?'] },
};
export const covloRoleBrief = (role: string) => (COVLO_ROLES[role] ?? COVLO_ROLES['customer']!).brief;
export const covloPrompts = (role: string) => (COVLO_ROLES[role] ?? COVLO_ROLES['customer']!).prompts;

export type DemandRow = { product: string; strength: string; units_90d: number; units_30d: number; units_prev_30d: number; pharmacies: number; your_stock: number };
/** Native Postgres bigint aggregates arrive as decimal strings. */
export function demandRows(value:unknown):DemandRow[]{
 if(!Array.isArray(value))throw new Error('Market demand response is unavailable. Please retry.');
 return value.map(row=>{
  if(!row||typeof row!=='object'||typeof row.product!=='string')throw new Error('Market demand response is unavailable. Please retry.');
  const number=(key:string)=>{const v=row[key];const n=typeof v==='number'||typeof v==='string'&&v.trim()!==''?Number(v):NaN;if(!Number.isSafeInteger(n)||n<0)throw new Error('Market demand totals are unavailable. Please retry.');return n;};
  return {product:row.product,strength:typeof row.strength==='string'?row.strength:'',units_90d:number('units_90d'),units_30d:number('units_30d'),units_prev_30d:number('units_prev_30d'),pharmacies:number('pharmacies'),your_stock:number('your_stock')};
 });
}
/** Trend % vs previous 30 days, and next-month batch = recent 30-day demand grown by the trend (capped ±50%), minus stock on hand. */
export function demandPlan(r: DemandRow) {
  const trend = r.units_prev_30d > 0 ? Math.round(((r.units_30d - r.units_prev_30d) / r.units_prev_30d) * 100) : r.units_30d > 0 ? 100 : 0;
  const growth = Math.max(-50, Math.min(50, trend)) / 100;
  const expected = Math.round(r.units_30d * (1 + growth));
  return { trend, expected, nextBatch: Math.max(0, expected - r.your_stock), trending: trend >= 20 && r.units_30d >= 10 };
}
