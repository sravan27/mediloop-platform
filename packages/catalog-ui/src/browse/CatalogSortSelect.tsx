import { cn } from "../utils/cn";

export type CatalogSortOption = {
  value: string;
  label: string;
};

export type CatalogSortSelectProps = {
  value: string;
  onChange: (value: string) => void;
  options: CatalogSortOption[];
  className?: string;
  ariaLabel?: string;
};

export function CatalogSortSelect({
  value,
  onChange,
  options,
  className,
  ariaLabel = "Sort by",
}: CatalogSortSelectProps) {
  return (
    <select
      value={value}
      aria-label={ariaLabel}
      onChange={(event) => onChange(event.target.value)}
      className={cn(
        "h-12 w-[200px] rounded-md border border-gray-300 bg-white px-3 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-500",
        className,
      )}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}
