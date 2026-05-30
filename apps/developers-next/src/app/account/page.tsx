import Link from "next/link";
import { SignOutButton } from "@/components/SignOutButton";
import { requireUser } from "@/lib/auth/requireUser";

export default async function AccountPage() {
  const user = await requireUser("/account");

  return (
    <main className="mx-auto max-w-3xl px-6 py-16" data-testid="developers-account-page">
      <h1 className="text-2xl font-semibold">Developer account</h1>
      <p className="mt-2 text-sm text-gray-600">
        Signed in as {user.email ?? "Developer"}
      </p>
      <div className="mt-6 flex gap-4 text-sm">
        <Link href="/console" className="text-ml-teal-700 hover:underline">
          Open console
        </Link>
        <SignOutButton />
      </div>
    </main>
  );
}
