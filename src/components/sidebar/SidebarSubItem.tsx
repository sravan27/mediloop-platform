
import { ReactNode } from "react";
import { cn } from "@/lib/utils";
import {
  chatAppSidebarNavActiveClass,
  chatAppSidebarNavInactiveClass,
} from "@/lib/chatAppChrome";

interface SidebarSubItemProps {
  icon: ReactNode;
  label: string;
  isActive: boolean;
  onClick: () => void;
}

const SidebarSubItem = ({ icon, label, isActive, onClick }: SidebarSubItemProps) => {
  return (
    <button
      type="button"
      className={cn(
        "flex w-full min-w-0 items-center gap-3 rounded-2xl py-2.5 pl-10 pr-4 text-sm font-medium transition-colors",
        isActive ? chatAppSidebarNavActiveClass : chatAppSidebarNavInactiveClass,
      )}
      onClick={onClick}
    >
      <span
        className={cn(
          "shrink-0 [&_svg]:h-4 [&_svg]:w-4",
          isActive ? "text-violet-700" : "text-slate-600",
        )}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1 truncate text-left leading-snug">{label}</span>
    </button>
  );
};

export default SidebarSubItem;
