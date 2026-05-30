import Link from "next/link";
import { SignOutButton } from "@/components/SignOutButton";
import { getWebsiteHomeUrl } from "@/lib/publicAppUrls";

export function CandidateAccountPanel({ email }: { email: string }) {
  const websiteUrl = getWebsiteHomeUrl();

  return (
    <div className="space-y-6" data-testid="careers-candidate-account-panel">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">Candidate account</h1>
        <p className="mt-2 text-sm text-gray-600">
          Signed in as <span className="font-medium">{email}</span>
        </p>
      </div>

      <section className="rounded-xl border border-gray-200 bg-white p-6 space-y-2">
        <h2 className="text-lg font-medium">Candidate profile</h2>
        <p className="text-sm text-gray-600">
          App-specific candidate data (future <code>candidate_profiles</code> in
          the shared Supabase project) is separate from developer profiles.
          The same Supabase user can also use developers.mediloop.com.
        </p>
        <h2 className="text-lg font-medium pt-2">Identity boundary</h2>
        <p className="text-sm text-gray-600">
          Supabase provides temporary candidate identity and session only.
          Application records and HR workflows will move to the Mediloop Neon
          recruitment backend in a future phase.
        </p>
      </section>

      <div className="flex flex-wrap gap-4 text-sm">
        <Link
          href="/candidate/applications"
          className="text-ml-teal-700 hover:underline"
        >
          View applications (placeholder)
        </Link>
        <Link href="/jobs" className="text-gray-600 hover:text-ml-teal-700">
          Browse jobs
        </Link>
        <a href={websiteUrl} className="text-gray-600 hover:text-ml-teal-700">
          Mediloop.com
        </a>
        <SignOutButton />
      </div>
    </div>
  );
}
