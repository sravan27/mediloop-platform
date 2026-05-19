export function SupplierInactiveWorkspaceBanner() {
  return (
    <div
      className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950"
      data-testid="supplier-inactive-banner"
      role="alert"
    >
      Your supplier workspace is not active. Contact your administrator to
      restore access.
    </div>
  );
}
