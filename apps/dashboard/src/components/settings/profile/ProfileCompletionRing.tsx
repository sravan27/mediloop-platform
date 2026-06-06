import React from "react";
import { cn } from "@/lib/utils";

type ProfileCompletionRingProps = {
  percent: number;
  children: React.ReactNode;
  size?: number;
  strokeWidth?: number;
  className?: string;
};

/** Circular progress ring wrapping the profile avatar. */
export function ProfileCompletionRing({
  percent,
  children,
  size = 96,
  strokeWidth = 4,
  className,
}: ProfileCompletionRingProps) {
  const clamped = Math.max(0, Math.min(100, percent));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;
  const svgSize = size + strokeWidth * 2;

  return (
    <div
      className={cn("relative inline-flex flex-col items-center gap-2", className)}
    >
      <div
        className="relative inline-flex items-center justify-center"
        style={{ width: svgSize, height: svgSize }}
        aria-label={`Profile ${clamped}% complete`}
      >
        <svg
          className="absolute inset-0 -rotate-90"
          width={svgSize}
          height={svgSize}
          viewBox={`0 0 ${svgSize} ${svgSize}`}
          aria-hidden
        >
          <circle
            cx={svgSize / 2}
            cy={svgSize / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            className="text-slate-200"
          />
          <circle
            cx={svgSize / 2}
            cy={svgSize / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="text-violet-600 transition-[stroke-dashoffset] duration-500 ease-out"
          />
        </svg>
        <div className="relative z-10">{children}</div>
      </div>
      <p className="text-xs font-medium text-muted-foreground">
        Profile {clamped}% complete
      </p>
    </div>
  );
}
