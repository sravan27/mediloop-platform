import type { ReactNode } from "react";
import type { CatalogBadge, CatalogPresentationModel } from "../types/catalogPresentationModel";
import type { CatalogViewMode } from "./CatalogViewToggle";
import { cn } from "../utils/cn";

function badgeToneClass(tone: CatalogBadge["tone"] = "default") {
  switch (tone) {
    case "warning":
      return "border-amber-500 text-amber-700 bg-amber-50";
    case "destructive":
      return "bg-red-500 text-white";
    case "success":
      return "bg-green-100 text-green-700";
    case "muted":
      return "bg-gray-100 text-gray-700";
    default:
      return "bg-gray-100 text-gray-700";
  }
}

export type CatalogProductCardProps = {
  item: CatalogPresentationModel;
  viewMode: CatalogViewMode;
  onClick?: () => void;
  renderImage?: (props: { src?: string; alt: string; className: string }) => ReactNode;
  topLeftAction?: ReactNode;
  overlayBadges?: ReactNode;
  footerNotice?: ReactNode;
  primaryAction?: ReactNode;
  secondaryAction?: ReactNode;
  className?: string;
};

function DefaultImage({ src, alt, className }: { src?: string; alt: string; className: string }) {
  if (!src) {
    return <div className={cn(className, "bg-gray-100")} aria-label={alt} />;
  }
  return <img src={src} alt={alt} className={className} loading="lazy" />;
}

export function CatalogProductCard({
  item,
  viewMode,
  onClick,
  renderImage,
  topLeftAction,
  overlayBadges,
  footerNotice,
  primaryAction,
  secondaryAction,
  className,
}: CatalogProductCardProps) {
  const Image = renderImage ?? DefaultImage;
  const tagBadges = item.badges ?? [];
  const priceLabel = item.priceLabel ?? null;

  if (viewMode === "list") {
    return (
      <article
        role={onClick ? "button" : undefined}
        tabIndex={onClick ? 0 : undefined}
        onClick={onClick}
        onKeyDown={
          onClick
            ? (event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onClick();
                }
              }
            : undefined
        }
        className={cn(
          "group relative cursor-pointer rounded-lg border border-gray-200 bg-white p-6 transition-all duration-300 hover:shadow-xl",
          className,
        )}
      >
        {topLeftAction ? (
          <div className="absolute right-4 top-4 z-10" onClick={(event) => event.stopPropagation()}>
            {topLeftAction}
          </div>
        ) : null}
        <div className="flex gap-6">
          <div className="h-32 w-32 flex-shrink-0 overflow-hidden rounded-xl bg-gray-100">
            <Image
              src={item.imageUrl}
              alt={item.title}
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-110"
            />
          </div>
          <div className="flex flex-1 flex-col justify-between">
            <div>
              <div className="mb-2 flex items-start justify-between">
                <div>
                  <h3 className="text-xl text-gray-900 transition-colors group-hover:text-teal-600">{item.title}</h3>
                  {item.subtitle ? <p className="mt-1 text-sm text-gray-600">{item.subtitle}</p> : null}
                  {item.description ? <p className="mt-1 text-sm text-gray-600">{item.description}</p> : null}
                </div>
                {item.regulatoryBadges?.map((badge) => (
                  <span
                    key={badge.id}
                    className={cn("rounded-md border px-2 py-0.5 text-xs font-medium", badgeToneClass(badge.tone))}
                  >
                    {badge.label}
                  </span>
                ))}
              </div>
              {tagBadges.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  {tagBadges.map((badge) => (
                    <span key={badge.id} className={cn("rounded-md px-2 py-0.5 text-xs capitalize", badgeToneClass(badge.tone))}>
                      {badge.label}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
            <div className="mt-4 space-y-3">
              {footerNotice}
              <div className="flex items-center justify-between gap-3">
                {priceLabel ? <div className="text-2xl text-teal-600">{priceLabel}</div> : <div />}
                <div className="flex items-center gap-2">
                  {secondaryAction}
                  {primaryAction}
                </div>
              </div>
            </div>
          </div>
        </div>
      </article>
    );
  }

  return (
    <article
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={
        onClick
          ? (event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={cn(
        "group relative flex h-full cursor-pointer flex-col overflow-hidden rounded-lg border border-gray-200 bg-white transition-all duration-300 hover:shadow-xl",
        className,
      )}
    >
      {topLeftAction ? (
        <div className="absolute left-3 top-3 z-10" onClick={(event) => event.stopPropagation()}>
          {topLeftAction}
        </div>
      ) : null}
      <div className="relative">
        <div className="aspect-square overflow-hidden bg-gray-100">
          <Image
            src={item.imageUrl}
            alt={item.title}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-110"
          />
        </div>
        {overlayBadges}
        {item.regulatoryBadges?.map((badge) => (
          <span
            key={badge.id}
            className={cn("absolute right-3 top-3 rounded-md px-2 py-0.5 text-xs font-medium", badgeToneClass(badge.tone ?? "warning"))}
          >
            {badge.label}
          </span>
        ))}
      </div>
      <div className="flex flex-1 flex-col space-y-3 p-5">
        <div className="flex-1">
          <h3 className="mb-1 text-lg text-gray-900 transition-colors group-hover:text-teal-600">{item.title}</h3>
          {item.subtitle ? <p className="text-sm text-gray-600">{item.subtitle}</p> : null}
          {item.description ? <p className="line-clamp-2 text-sm text-gray-600">{item.description}</p> : null}
        </div>
        {footerNotice}
        {tagBadges.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {tagBadges.map((badge) => (
              <span key={badge.id} className={cn("rounded-md px-2 py-0.5 text-xs", badgeToneClass(badge.tone))}>
                {badge.label}
              </span>
            ))}
          </div>
        ) : null}
        <div className="mt-auto flex items-center justify-between gap-3 border-t border-gray-100 pt-3">
          {priceLabel ? <div className="text-2xl text-teal-600">{priceLabel}</div> : <div />}
          <div className="flex items-center gap-2">
            {secondaryAction}
            {primaryAction}
          </div>
        </div>
      </div>
    </article>
  );
}
