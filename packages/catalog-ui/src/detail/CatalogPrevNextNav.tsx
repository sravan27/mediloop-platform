import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "../utils/cn";

export type CatalogNavItem = {
  id: string;
  title: string;
  imageUrl?: string;
};

export type CatalogPrevNextNavProps = {
  previous?: CatalogNavItem | null;
  next?: CatalogNavItem | null;
  onNavigate: (id: string) => void;
  renderThumbnail?: (props: { src?: string; alt: string; className: string }) => ReactNode;
  className?: string;
};

function DefaultThumbnail({ src, alt, className }: { src?: string; alt: string; className: string }) {
  if (!src) {
    return <div className={cn(className, "bg-gray-100")} aria-label={alt} />;
  }
  return <img src={src} alt={alt} className={className} />;
}

export function CatalogPrevNextNav({
  previous,
  next,
  onNavigate,
  renderThumbnail,
  className,
}: CatalogPrevNextNavProps) {
  if (!previous && !next) {
    return null;
  }

  const Thumbnail = renderThumbnail ?? DefaultThumbnail;

  return (
    <div className={cn("rounded-lg border border-gray-200 bg-white p-6", className)}>
      <div className="flex items-center justify-between gap-4">
        {previous ? (
          <button
            type="button"
            onClick={() => onNavigate(previous.id)}
            className="group flex flex-1 items-center gap-4 rounded-lg p-4 text-left transition-all hover:bg-teal-50"
          >
            <ChevronLeft className="h-6 w-6 flex-shrink-0 text-teal-600" />
            <div className="h-16 w-16 flex-shrink-0 overflow-hidden rounded-lg bg-gray-100">
              <Thumbnail src={previous.imageUrl} alt={previous.title} className="h-full w-full object-cover" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="mb-1 text-xs text-gray-500">Previous</p>
              <p className="line-clamp-1 text-sm text-gray-900 transition-colors group-hover:text-teal-600">
                {previous.title}
              </p>
            </div>
          </button>
        ) : (
          <div className="flex-1" />
        )}

        {next ? (
          <button
            type="button"
            onClick={() => onNavigate(next.id)}
            className="group flex flex-1 items-center gap-4 rounded-lg p-4 text-right transition-all hover:bg-teal-50"
          >
            <div className="min-w-0 flex-1">
              <p className="mb-1 text-xs text-gray-500">Next</p>
              <p className="line-clamp-1 text-sm text-gray-900 transition-colors group-hover:text-teal-600">
                {next.title}
              </p>
            </div>
            <div className="h-16 w-16 flex-shrink-0 overflow-hidden rounded-lg bg-gray-100">
              <Thumbnail src={next.imageUrl} alt={next.title} className="h-full w-full object-cover" />
            </div>
            <ChevronRight className="h-6 w-6 flex-shrink-0 text-teal-600" />
          </button>
        ) : (
          <div className="flex-1" />
        )}
      </div>
    </div>
  );
}
