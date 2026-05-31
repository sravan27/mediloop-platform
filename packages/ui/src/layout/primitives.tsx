import * as React from "react";

import { cn } from "../utils/cn";

export function Container({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      className={cn("mx-auto w-full max-w-7xl px-6 lg:px-8", className)}
      {...props}
    />
  );
}

export function Section({
  className,
  ...props
}: React.ComponentProps<"section">) {
  return <section className={cn("py-12 md:py-16", className)} {...props} />;
}

export function Stack({
  className,
  gap = "4",
  direction = "vertical",
  ...props
}: React.ComponentProps<"div"> & {
  gap?: "2" | "3" | "4" | "6" | "8";
  direction?: "vertical" | "horizontal";
}) {
  return (
    <div
      className={cn(
        direction === "horizontal" ? "flex flex-row items-center" : "flex flex-col",
        gap === "2" && "gap-2",
        gap === "3" && "gap-3",
        gap === "4" && "gap-4",
        gap === "6" && "gap-6",
        gap === "8" && "gap-8",
        className,
      )}
      {...props}
    />
  );
}

export function PageHeader({
  title,
  description,
  className,
  eyebrow,
}: {
  title: string;
  description?: string;
  className?: string;
  eyebrow?: string;
}) {
  return (
    <div className={cn("space-y-3", className)}>
      {eyebrow ? (
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {eyebrow}
        </p>
      ) : null}
      <h1 className="text-3xl font-semibold tracking-tight text-foreground md:text-4xl">
        {title}
      </h1>
      {description ? (
        <p className="max-w-3xl text-base text-muted-foreground">{description}</p>
      ) : null}
    </div>
  );
}
