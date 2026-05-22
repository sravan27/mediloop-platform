import * as React from "react";
import * as ScrollAreaPrimitive from "@radix-ui/react-scroll-area";

import { cn } from "@/lib/utils";

interface SidebarNavScrollAreaProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Scrollable sidebar nav using Radix/shadcn scroll area (not native overflow).
 * Scrollbar is soft grey and only visible while hovering the nav region.
 */
export function SidebarNavScrollArea({
  children,
  className,
}: SidebarNavScrollAreaProps) {
  return (
    <ScrollAreaPrimitive.Root
      className={cn(
        "group/sidebar-nav relative min-h-0 flex-1 overflow-hidden",
        className,
      )}
    >
      <ScrollAreaPrimitive.Viewport className="h-full w-full px-4 py-7">
        {children}
      </ScrollAreaPrimitive.Viewport>
      <ScrollAreaPrimitive.ScrollAreaScrollbar
        orientation="vertical"
        className={cn(
          "flex w-1.5 touch-none select-none border-l border-l-transparent p-0",
          "opacity-0 transition-opacity duration-200",
          "group-hover/sidebar-nav:opacity-100",
        )}
      >
        <ScrollAreaPrimitive.ScrollAreaThumb
          className={cn(
            "relative flex-1 rounded-full",
            "bg-slate-300/90 hover:bg-slate-400/90",
          )}
        />
      </ScrollAreaPrimitive.ScrollAreaScrollbar>
      <ScrollAreaPrimitive.Corner />
    </ScrollAreaPrimitive.Root>
  );
}
