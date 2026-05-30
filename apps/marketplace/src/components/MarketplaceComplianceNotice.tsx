import { PUBLIC_MARKETPLACE_COMPLIANCE_NOTICE } from "@mediloop/public-marketplace-catalog";

export function MarketplaceComplianceNotice() {
  return (
    <aside
      className="rounded-lg border border-ml-teal-100 bg-ml-teal-50/60 px-4 py-3 text-sm text-gray-700"
      data-testid="marketplace-compliance-notice"
    >
      <p className="font-medium text-ml-teal-800">Public marketplace only</p>
      <p className="mt-1">{PUBLIC_MARKETPLACE_COMPLIANCE_NOTICE}</p>
      <p className="mt-2 text-xs text-gray-600">
        Prescription medicines are not sold on this public storefront. Clinical
        fulfilment stays on the pharmacy workflow.
      </p>
    </aside>
  );
}
