import { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  chatAppSidebarNavActiveClass,
  chatAppSidebarNavInactiveClass,
  chatAppSidebarNavRowClass,
} from "@/lib/chatAppChrome";

interface SidebarCollapsibleItemProps {
  icon: ReactNode;
  label: string;
  isOpen: boolean;
  isActive: boolean;
  children: ReactNode;
  onOpenChange: (isOpen: boolean) => void;
}

const SidebarCollapsibleItem = ({
  icon,
  label,
  isOpen,
  isActive,
  children,
  onOpenChange,
}: SidebarCollapsibleItemProps) => {
  return (
    <Collapsible open={isOpen} onOpenChange={onOpenChange} className="w-full">
      <CollapsibleTrigger
        className={cn(
          chatAppSidebarNavRowClass,
          "cursor-pointer text-left",
          isActive && !isOpen ? chatAppSidebarNavActiveClass : chatAppSidebarNavInactiveClass,
        )}
      >
        <span className="flex min-w-0 flex-1 items-center gap-4">
          <span
            className={cn(
              "shrink-0 [&_svg]:h-5 [&_svg]:w-5",
              isActive && !isOpen ? "text-violet-700" : "text-slate-700",
            )}
          >
            {icon}
          </span>
          <span className="min-w-0 flex-1 truncate leading-snug">{label}</span>
        </span>
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 text-slate-600 transition-transform",
            isOpen ? "rotate-180" : "",
          )}
        />
      </CollapsibleTrigger>
      <CollapsibleContent className="mt-0 mb-0">
        {children}
      </CollapsibleContent>
    </Collapsible>
  );
};

export default SidebarCollapsibleItem;
