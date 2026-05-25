import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useWorkspaceContext } from "@/hooks/auth/useWorkspaceContext";
import { resolveWorkspaceLandingPath } from "@/lib/auth/resolveWorkspaceLandingPath";

export default function WorkspaceSwitcher() {
  const navigate = useNavigate();
  const { memberships, activeContext, setActiveContext, isLoading } =
    useWorkspaceContext();

  const activeMemberships = useMemo(
    () => memberships.filter((m) => m.is_active && m.status === "active"),
    [memberships],
  );

  if (isLoading || activeMemberships.length <= 1) {
    return null;
  }

  const currentValue = activeContext?.membershipId || "";

  return (
    <select
      className="h-12 max-w-[min(100vw-10rem,280px)] cursor-pointer truncate rounded-2xl border border-slate-200 bg-white px-4 text-sm text-slate-900 shadow-[0_8px_24px_rgba(15,23,42,0.06)] outline-none transition hover:bg-slate-50"
      aria-label="Workspace switcher"
      value={currentValue}
      onChange={(e) => {
        const membershipId = e.target.value;
        const match = activeMemberships.find(
          (m) => m.membership_id === membershipId,
        );
        if (!match) return;
        setActiveContext({
          membershipId: match.membership_id,
          tenantId: match.tenant_id,
        });
        navigate(resolveWorkspaceLandingPath(match), { replace: true });
      }}
    >
      {activeMemberships.map((m) => (
        <option key={m.membership_id} value={m.membership_id}>
          {m.tenant.name} ({m.role})
        </option>
      ))}
    </select>
  );
}
