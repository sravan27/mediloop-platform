import { redirect } from "next/navigation";

/** Canonical landing matches website `/developers` — docs overview, not a marketing shell. */
export default function HomePage() {
  redirect("/docs");
}
