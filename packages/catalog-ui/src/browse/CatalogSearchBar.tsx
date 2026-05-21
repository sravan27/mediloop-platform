import { Search } from "lucide-react";
import { cn } from "../utils/cn";

export type CatalogSearchBarProps = {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  inputClassName?: string;
};

export function CatalogSearchBar({
  value,
  onChange,
  placeholder = "Search...",
  className,
  inputClassName,
}: CatalogSearchBarProps) {
  return (
    <div className={cn("relative flex-1", className)}>
      <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className={cn(
          "h-12 w-full rounded-xl border border-gray-300 pl-12 pr-4 text-base focus:outline-none focus:ring-2 focus:ring-teal-500",
          inputClassName,
        )}
      />
    </div>
  );
}
