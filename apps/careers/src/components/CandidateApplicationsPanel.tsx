import Link from "next/link";
import { SignOutButton } from "@/components/SignOutButton";

export function CandidateApplicationsPanel({ email }: { email: string }) {
  return (
    <div className="space-y-6" data-testid="careers-candidate-applications-panel">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">My applications</h1>
        <p className="mt-2 text-sm text-gray-600">
          Signed in as {email}
        </p>
      </div>

      <section className="rounded-xl border border-dashed border-gray-300 bg-white p-8 text-center">
        <p className="text-sm text-gray-600">
          Application tracking is a placeholder. Real job application workflow
          and Neon HR backend integration are out of scope for this PR.
        </p>
      </section>

      <div className="flex flex-wrap gap-4 text-sm">
        <Link
          href="/candidate/account"
          className="text-ml-teal-700 hover:underline"
        >
          Account settings
        </Link>
        <Link href="/jobs" className="text-gray-600 hover:text-ml-teal-700">
          Browse jobs
        </Link>
        <SignOutButton />
      </div>
    </div>
  );
}
