import Link from "next/link";
import { SignOutButton } from "@/components/SignOutButton";
import { getDashboardHomeUrl, getWebsiteHomeUrl } from "@/lib/publicAppUrls";

export function ConsolePanel({
  email,
}: {
  email: string;
}) {
  const websiteUrl = getWebsiteHomeUrl();
  const dashboardUrl = getDashboardHomeUrl();

  return (
    <div className="space-y-6" data-testid="developers-console-panel">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">Developer console</h1>
        <p className="mt-2 text-sm text-gray-600">
          Signed in as <span className="font-medium">{email}</span>
        </p>
      </div>

      <section className="rounded-xl border border-gray-200 bg-white p-6 space-y-4">
        <h2 className="text-lg font-medium">Developer profile</h2>
        <p className="text-sm text-gray-600">
          App-specific developer data (future <code>developer_profiles</code> in
          the shared Supabase project) is separate from candidate profiles.
          The same Supabase user can also use careers.mediloop.com.
        </p>
        <h2 className="text-lg font-medium pt-2">Supplier account</h2>
        <p className="text-sm text-gray-600">
          Link supplier account — coming next. Supplier tenant membership and
          roles are managed by the Mediloop backend (Neon), not Supabase.
        </p>
        <button
          type="button"
          disabled
          className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-500"
          data-testid="link-supplier-account-placeholder"
        >
          Link supplier account
        </button>
      </section>

      <section className="rounded-xl border border-amber-200 bg-amber-50 p-6 space-y-2">
        <h2 className="text-lg font-medium text-amber-950">API keys</h2>
        <p className="text-sm text-amber-900">
          API keys are managed by the Mediloop backend/Neon. This console does
          not create or store API keys.
        </p>
        <p className="text-sm text-amber-900">
          Supplier tenant access coming next.
        </p>
      </section>

      <div className="flex flex-wrap gap-4 text-sm">
        <Link href="/docs/supplier-api/api-keys" className="text-ml-teal-700 hover:underline">
          Read API keys documentation
        </Link>
        <a href={dashboardUrl} className="text-gray-600 hover:text-ml-teal-700">
          Supplier operational portal
        </a>
        <a href={websiteUrl} className="text-gray-600 hover:text-ml-teal-700">
          Mediloop.com
        </a>
        <SignOutButton />
      </div>
    </div>
  );
}
