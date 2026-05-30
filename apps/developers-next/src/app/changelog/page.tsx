import { redirect } from "next/navigation";

/** Top-level changelog route aliases canonical docs changelog. */
export default function ChangelogPage() {
  redirect("/docs/changelog");
}
