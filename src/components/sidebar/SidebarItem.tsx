
import { ReactNode } from "react";
import { cn } from "@/lib/utils";
import {
  chatAppSidebarNavActiveClass,
  chatAppSidebarNavInactiveClass,
  chatAppSidebarNavRowClass,
} from "@/lib/chatAppChrome";

interface SidebarItemProps {
  icon: ReactNode;
  label: string;
  isActive: boolean;
  onClick: () => void;
}

/** Messages-demo sidebar row: h-14, inset accent when active, flat icon (no gradient tile). */
const SidebarItem = ({ icon, label, isActive, onClick }: SidebarItemProps) => {
  return (
    <button
      type="button"
      className={cn(
        chatAppSidebarNavRowClass,
        "text-left",
        isActive ? chatAppSidebarNavActiveClass : chatAppSidebarNavInactiveClass,
      )}
      onClick={onClick}
    >
      <span
        className={cn(
          "shrink-0 [&_svg]:h-5 [&_svg]:w-5",
          isActive ? "text-violet-700" : "text-slate-700",
        )}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1 truncate leading-snug">{label}</span>
    </button>
  );
};

export default SidebarItem;
