import { ConsolePanel } from "@/components/ConsolePanel";
import { requireUser } from "@/lib/auth/requireUser";

export default async function ConsolePage() {
  const user = await requireUser("/console");

  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <ConsolePanel email={user.email ?? "Developer"} />
    </main>
  );
}
