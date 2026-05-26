/**
 * CODE128 barcode for prescription reference / professional id (no clinical data).
 */
import * as React from "react";

export interface PrescriptionCode128BarcodeProps {
  value: string;
  label: string;
  testId?: string;
}

export function PrescriptionCode128Barcode({
  value,
  label,
  testId,
}: PrescriptionCode128BarcodeProps) {
  const svgRef = React.useRef<SVGSVGElement | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      const JsBarcode = (await import("jsbarcode")).default;
      if (cancelled || !svgRef.current) return;
      JsBarcode(svgRef.current, value, {
        format: "CODE128",
        displayValue: true,
        fontSize: 11,
        height: 48,
        margin: 4,
      });
    })().catch(() => {
      /* render failure is non-fatal */
    });
    return () => {
      cancelled = true;
    };
  }, [value]);

  return (
    <div className="text-center" data-testid={testId}>
      <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-gray-500">
        {label}
      </p>
      <svg ref={svgRef} role="img" aria-label={label} />
    </div>
  );
}
