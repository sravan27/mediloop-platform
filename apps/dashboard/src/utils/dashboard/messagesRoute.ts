/** Dashboard / pharmacy shell: Messages primary view from URL. */
export function isMessagesSection(searchParams: URLSearchParams): boolean {
  return (
    searchParams.get("view") === "messages" || searchParams.get("section") === "messages"
  );
}
