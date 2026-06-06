import React from "react";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type CardThemeIconToggleProps = {
  value: "dark" | "light";
  onChange: (theme: "dark" | "light") => void;
  disabled?: boolean;
  className?: string;
};

/** Compact sun/moon icon toggle for wallet card display theme. */
export function CardThemeIconToggle({
  value,
  onChange,
  disabled = false,
  className,
}: CardThemeIconToggleProps) {
  return (
    <div
      className={cn(
        "inline-flex items-center rounded-md border border-slate-200 bg-white p-0.5",
        className,
      )}
      role="group"
      aria-label="Card display theme"
    >
      <Button
        type="button"
        variant="ghost"
        size="icon"
        disabled={disabled}
        aria-pressed={value === "dark"}
        aria-label="Dark card theme"
        className={cn(
          "h-7 w-7 rounded-sm",
          value === "dark" && "bg-slate-900 text-white hover:bg-slate-800 hover:text-white",
        )}
        onClick={() => onChange("dark")}
      >
        <Moon className="h-3.5 w-3.5" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        disabled={disabled}
        aria-pressed={value === "light"}
        aria-label="Light card theme"
        className={cn(
          "h-7 w-7 rounded-sm",
          value === "light" && "bg-amber-100 text-amber-900 hover:bg-amber-100 hover:text-amber-900",
        )}
        onClick={() => onChange("light")}
      >
        <Sun className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
}
