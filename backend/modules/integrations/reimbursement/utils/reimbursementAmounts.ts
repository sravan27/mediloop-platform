import type { ReimbursementEligibilityLineInput } from "../types/reimbursementEligibility.ts";

export function roundMoney(n: number): number {
  return Math.round(n * 100) / 100;
}

export function sumOrderLineTotal(
  lines: ReimbursementEligibilityLineInput[],
): number {
  const total = lines.reduce(
    (acc, line) => acc + line.unitPrice * line.quantity,
    0,
  );
  return roundMoney(total);
}
