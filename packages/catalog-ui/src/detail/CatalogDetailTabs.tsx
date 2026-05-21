import { useState } from "react";
import type { CatalogDetailTab } from "../types/catalogPresentationModel";
import { cn } from "../utils/cn";

export type CatalogDetailTabsProps = {
  tabs: CatalogDetailTab[];
  defaultTabId?: string;
  className?: string;
  listClassName?: string;
};

export function CatalogDetailTabs({
  tabs,
  defaultTabId,
  className,
  listClassName,
}: CatalogDetailTabsProps) {
  const [activeTabId, setActiveTabId] = useState(defaultTabId ?? tabs[0]?.id ?? "");
  const activeTab = tabs.find((tab) => tab.id === activeTabId) ?? tabs[0];

  if (tabs.length === 0) {
    return null;
  }

  return (
    <div className={cn("w-full", className)}>
      <div
        role="tablist"
        aria-label="Catalog detail sections"
        className={cn(
          "grid w-full max-w-md grid-cols-3 rounded-lg bg-gray-100 p-1",
          listClassName,
        )}
        style={{ gridTemplateColumns: `repeat(${Math.min(tabs.length, 4)}, minmax(0, 1fr))` }}
      >
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTabId === tab.id}
            onClick={() => setActiveTabId(tab.id)}
            className={cn(
              "rounded-md px-3 py-2 text-sm font-medium transition-colors",
              activeTabId === tab.id ? "bg-white text-gray-900 shadow-sm" : "text-gray-600 hover:text-gray-900",
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" className="mt-6">
        {activeTab?.content}
      </div>
    </div>
  );
}
