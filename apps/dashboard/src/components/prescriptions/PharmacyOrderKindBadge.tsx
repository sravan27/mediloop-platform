import { Badge } from "@/components/ui/badge";
import {
  pharmacyOrderKind,
  type PharmacyOrderKind,
} from "@/lib/pharmacy/pharmacyQueueDisplay";

export interface PharmacyOrderKindBadgeProps {
  refillRequestId: string | null | undefined;
  className?: string;
}

const KIND_COPY: Record<
  PharmacyOrderKind,
  { label: string; className: string; testId: string }
> = {
  refill: {
    label: "Refill",
    className: "bg-sky-100 text-sky-900 hover:bg-sky-100",
    testId: "pharmacy-order-kind-refill",
  },
  first_prescription: {
    label: "First prescription",
    className: "bg-slate-100 text-slate-800 hover:bg-slate-100",
    testId: "pharmacy-order-kind-first",
  },
};

export function PharmacyOrderKindBadge({
  refillRequestId,
  className,
}: PharmacyOrderKindBadgeProps) {
  const kind = pharmacyOrderKind({ refillRequestId });
  const copy = KIND_COPY[kind];
  return (
    <Badge
      variant="secondary"
      className={`${copy.className} ${className ?? ""}`}
      data-testid={copy.testId}
    >
      {copy.label}
    </Badge>
  );
}
