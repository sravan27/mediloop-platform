"use client";

import { useState } from "react";
import {
  signInWithMagicLink,
  signInWithPassword,
} from "@mediloop/public-supabase-auth";
import { createClient } from "@/lib/supabase/client";

export function LoginForm({ returnTo }: { returnTo: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"password" | "magic">("password");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handlePasswordSubmit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setMessage(null);
    try {
      const client = createClient();
      await signInWithPassword(client, email, password);
      window.location.href = returnTo;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed.");
    } finally {
      setLoading(false);
    }
  }

  async function handleMagicLinkSubmit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setMessage(null);
    try {
      const client = createClient();
      const redirectTo =
        `${window.location.origin}/auth/callback?returnTo=${encodeURIComponent(returnTo)}`;
      await signInWithMagicLink(client, email, redirectTo);
      setMessage("Check your email for the sign-in link.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send magic link.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-md space-y-6" data-testid="careers-login-form">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">Candidate sign in</h1>
        <p className="mt-2 text-sm text-gray-600">
          Shared Supabase identity (same project as developers). After sign-in
          you return to the careers candidate area. Application records will
          migrate to the Mediloop Neon HR backend later.
        </p>
      </div>

      <div className="flex gap-2 text-sm">
        <button
          type="button"
          className={mode === "password" ? "font-medium text-ml-teal-700" : "text-gray-500"}
          onClick={() => setMode("password")}
        >
          Email & password
        </button>
        <span className="text-gray-300">|</span>
        <button
          type="button"
          className={mode === "magic" ? "font-medium text-ml-teal-700" : "text-gray-500"}
          onClick={() => setMode("magic")}
        >
          Magic link
        </button>
      </div>

      {mode === "password" ? (
        <form onSubmit={handlePasswordSubmit} className="space-y-4">
          <label className="block text-sm">
            Email
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2"
            />
          </label>
          <label className="block text-sm">
            Password
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2"
            />
          </label>
          <button
            type="submit"
            disabled={loading}
            className="rounded-lg bg-ml-teal-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {loading ? "Signing in…" : "Sign in"}
          </button>
        </form>
      ) : (
        <form onSubmit={handleMagicLinkSubmit} className="space-y-4">
          <label className="block text-sm">
            Email
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2"
            />
          </label>
          <button
            type="submit"
            disabled={loading}
            className="rounded-lg bg-ml-teal-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {loading ? "Sending…" : "Send magic link"}
          </button>
        </form>
      )}

      {message ? <p className="text-sm text-green-700">{message}</p> : null}
      {error ? <p className="text-sm text-red-600" role="alert">{error}</p> : null}
    </div>
  );
}
