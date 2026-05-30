import { CandidateApplicationsPanel } from "@/components/CandidateApplicationsPanel";
import { requireCandidate } from "@/lib/auth/requireCandidate";

export default async function CandidateApplicationsPage() {
  const user = await requireCandidate("/candidate/applications");

  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <CandidateApplicationsPanel email={user.email ?? "Candidate"} />
    </main>
  );
}
