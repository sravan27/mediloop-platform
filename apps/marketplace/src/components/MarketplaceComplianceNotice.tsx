import { PUBLIC_MARKETPLACE_COMPLIANCE_NOTICE } from "@mediloop/public-marketplace-catalog";
import { Alert, AlertDescription, AlertTitle } from "@mediloop/ui";

export function MarketplaceComplianceNotice() {
  return (
    <Alert variant="info" data-testid="marketplace-compliance-notice">
      <AlertTitle>Public marketplace only</AlertTitle>
      <AlertDescription>
        <p>{PUBLIC_MARKETPLACE_COMPLIANCE_NOTICE}</p>
        <p className="mt-2 text-xs text-gray-600">
          Prescription medicines are not sold on this public storefront. Clinical
          fulfilment stays on the pharmacy workflow.
        </p>
      </AlertDescription>
    </Alert>
  );
}
