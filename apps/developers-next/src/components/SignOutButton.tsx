"use client";

import { signOutBrowser } from "@mediloop/public-supabase-auth";
import { createClient } from "@/lib/supabase/client";

export function SignOutButton() {
  async function handleSignOut() {
    const client = createClient();
    await signOutBrowser(client);
    window.location.href = "/";
  }

  return (
    <button
      type="button"
      onClick={() => void handleSignOut()}
      className="text-sm text-gray-600 hover:text-ml-teal-700"
      data-testid="developers-sign-out-button"
    >
      Sign out
    </button>
  );
}
