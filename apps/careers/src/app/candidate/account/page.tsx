import { CandidateAccountPanel } from "@/components/CandidateAccountPanel";
import { requireCandidate } from "@/lib/auth/requireCandidate";

export default async function CandidateAccountPage() {
  const user = await requireCandidate("/candidate/account");

  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <CandidateAccountPanel email={user.email ?? "Candidate"} />
    </main>
  );
}
