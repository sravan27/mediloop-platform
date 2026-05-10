
import React from "react";
import { cn } from "@/lib/utils";
import {
  chatAppSidebarNavActiveClass,
  chatAppSidebarNavInactiveClass,
  chatAppSidebarNavRowClass,
} from "@/lib/chatAppChrome";

interface SidebarLinkProps {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  active?: boolean;
}

const SidebarLink: React.FC<SidebarLinkProps> = ({
  icon,
  label,
  onClick,
  active = false,
}) => {
  return (
    <button
      type="button"
      className={cn(
        chatAppSidebarNavRowClass,
        "text-left",
        active ? chatAppSidebarNavActiveClass : chatAppSidebarNavInactiveClass,
      )}
      onClick={onClick}
    >
      <span
        className={cn(
          "shrink-0 [&_svg]:h-5 [&_svg]:w-5",
          active ? "text-violet-700" : "text-slate-700",
        )}
      >
        {icon}
      </span>
      <span className="min-w-0 truncate leading-snug">{label}</span>
    </button>
  );
};

export default SidebarLink;
