export type ReportDocumentType = "sales_report" | "stock_valuation" | "financial_report";
/** Strong report headings are exclusion evidence, never an instruction or an inventory mapping. */
export function reportDocumentType(text: string): ReportDocumentType | null {
  const s = text.toLowerCase().replace(/[_\s]+/g, " ");
  if (/stock valuation|stock value report|inventory valuation/.test(s)) return "stock_valuation";
  if (/profit\s*(?:&|and)\s*loss/.test(s))
    return "financial_report";
  if (/sales performance|sales summary|sales channels|sales by (?:user|employee|branch|channel|product)|revenue by (?:channel|employee|branch)|employee (?:sales )?rankings|historical sales|sales report|units sold|products sold|end.of.shift sales/.test(s))
    return "sales_report";
  if (/revenue/.test(s)&&/order count|number of orders|transactions|sales channels|employee performance/.test(s))return 'sales_report';
  if (/gross profit|cost of goods sold/.test(s))return 'financial_report';
  return null;
}
