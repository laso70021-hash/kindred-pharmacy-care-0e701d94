import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { toPng } from "html-to-image";
import { jsPDF } from "jspdf";
import { PdfReportCanvas } from "./PdfReportCanvas";
import type { IntelligenceDocument } from "@/lib/sales-intelligence.functions";

/** The caller must authorize export server-side before passing a document here. */
export async function downloadIntelligencePdf(report: IntelligenceDocument) {
  const host = document.createElement("div");
  host.className = "report-pdf-export";
  host.style.cssText = "position:fixed;left:-12000px;top:0;width:996px;pointer-events:none;";
  host.setAttribute("aria-hidden", "true");
  document.body.append(host);
  const root = createRoot(host);
  try {
    const pdf = new jsPDF({
      orientation: "landscape",
      unit: "pt",
      format: [996, 576],
      compress: true,
    });
    pdf.setProperties({
      title: `${report.source.business.name} — Sales & Ranking`,
      author: "AfyaDawa",
    });
    for (const [index, view] of (["home", "revenue", "ranking"] as const).entries()) {
      flushSync(() =>
        root.render(
          <PdfReportCanvas key={view} document={report} initialView={view} clean changed={false} />,
        ),
      );
      await document.fonts.ready;
      // Allow ResizeObserver and ResponsiveContainer to measure the fixed PDF page.
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      await new Promise((resolve) => setTimeout(resolve, 200));
      const page = host.querySelector<HTMLElement>(".pdf-home,.pdf-shell");
      if (!page) throw new Error("Report page could not be rendered.");
      const image = await toPng(page, {
        pixelRatio: 2,
        width: 996,
        height: 576,
        cacheBust: false,
        skipFonts: true,
      });
      if (index) pdf.addPage([996, 576], "landscape");
      pdf.addImage(image, "PNG", 0, 0, 996, 576);
    }
    const name =
      report.source.business.name.replace(/[^a-z0-9 -]/gi, "").slice(0, 70) || "Business";
    pdf.save(`AfyaDawa-${name}-${report.filters.starts_on}-${report.filters.ends_on}.pdf`);
  } finally {
    root.unmount();
    host.remove();
  }
}
