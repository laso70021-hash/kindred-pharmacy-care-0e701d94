export type ReportDocumentType = "sales_report" | "stock_valuation" | "financial_report";
/** Strong report headings are exclusion evidence, never an instruction or an inventory mapping. */
export function reportDocumentType(text: string): ReportDocumentType | null {
  const s = text.toLowerCase().replace(/[_\s]+/g, " ");
  if (/stock valuation|stock value report|inventory valuation/.test(s)) return "stock_valuation";
  if (/profit\s*(?:&|and)\s*loss|gross profit|cost of goods sold/.test(s))
    return "financial_report";
  if (/sales by product|sales report|units sold|products sold|end.of.shift sales/.test(s))
    return "sales_report";
  return null;
}
