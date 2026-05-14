import React, { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { toast } from "@/components/ui/use-toast";

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

function formatCountdown(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}:${pad2(m)}:${pad2(sec)}`;
  return `${m}:${pad2(sec)}`;
}

const TEN_MIN_SEC = 10 * 60;

/**
 * Counts down to scheduled end; warns at 10 minutes; calls onTimeExpired once at 0.
 */
const TeleconsultationSessionTimer: React.FC<{
  scheduledStart: Date;
  scheduledEnd: Date;
  onTimeExpired: () => void;
  className?: string;
  /** Single-line layout for the workspace sticky bar (same countdown + expiry behavior). */
  variant?: "default" | "compact";
}> = ({ scheduledStart, scheduledEnd, onTimeExpired, className, variant = "default" }) => {
  const [now, setNow] = useState(() => Date.now());
  const warnedTenRef = useRef(false);
  const expiredRef = useRef(false);

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const scheduledDurationSec = Math.max(
    0,
    Math.floor((scheduledEnd.getTime() - scheduledStart.getTime()) / 1000),
  );
  const rawRemainingSec = Math.max(
    0,
    Math.floor((scheduledEnd.getTime() - now) / 1000),
  );
  const remainingSec =
    scheduledDurationSec > 0
      ? Math.min(rawRemainingSec, scheduledDurationSec)
      : rawRemainingSec;
  const elapsedSec =
    scheduledDurationSec > 0
      ? Math.max(0, scheduledDurationSec - remainingSec)
      : Math.max(0, Math.floor((now - scheduledStart.getTime()) / 1000));

  useEffect(() => {
    if (
      remainingSec > 0 &&
      remainingSec <= TEN_MIN_SEC &&
      !warnedTenRef.current
    ) {
      warnedTenRef.current = true;
      toast({
        title: "10 minutes remaining",
        description:
          "This teleconsultation will end at the scheduled time. Please wrap up clinical topics.",
      });
    }
  }, [remainingSec]);

  useEffect(() => {
    if (remainingSec <= 0 && !expiredRef.current) {
      expiredRef.current = true;
      onTimeExpired();
    }
  }, [remainingSec, onTimeExpired]);

  const urgent = remainingSec > 0 && remainingSec <= TEN_MIN_SEC;
  const over = remainingSec <= 0;

  if (variant === "compact") {
    return (
      <div
        className={cn(
          "inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-xs transition-all",
          urgent && !over && "animate-pulse border-amber-500 bg-amber-100 text-amber-950 shadow-lg shadow-amber-500/25 ring-2 ring-amber-300/80 dark:bg-amber-950/70 dark:text-amber-50",
          over && "border-muted bg-muted/50 text-muted-foreground",
          !urgent && !over && "border-border/80 bg-muted/40",
          className,
        )}
      >
        <span
          className={cn(
            "font-medium text-muted-foreground",
            urgent && !over && "font-bold text-amber-950 dark:text-amber-50",
          )}
        >
          {urgent && !over ? "Ending soon" : "Time left"}
        </span>
        <span
          className={cn(
            "font-mono text-sm font-semibold tabular-nums",
            urgent && !over && "text-base font-extrabold text-amber-950 dark:text-amber-50",
          )}
        >
          {over ? "0:00" : formatCountdown(remainingSec)}
        </span>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex flex-col gap-0.5 rounded-md border px-3 py-2 text-sm transition-all",
        urgent && !over && "animate-pulse border-amber-500 bg-amber-100 text-amber-950 shadow-lg shadow-amber-500/25 ring-2 ring-amber-300/80 dark:bg-amber-950/70 dark:text-amber-50",
        over && "border-muted bg-muted/40 text-muted-foreground",
        !urgent && !over && "border-border bg-muted/30",
        className,
      )}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {urgent && !over ? "Ending soon" : "Session timer"}
        </span>
        <span
          className={cn(
            "font-mono text-base font-semibold tabular-nums",
            urgent && !over && "text-xl font-extrabold text-amber-950 dark:text-amber-50",
          )}
        >
          {over ? "0:00" : formatCountdown(remainingSec)}
        </span>
      </div>
      <div className="text-xs text-muted-foreground">
        {urgent && !over
          ? "Less than 10 minutes left. Please wrap up the consultation."
          : `Elapsed ${formatCountdown(elapsedSec)} · ends at scheduled time`}
      </div>
    </div>
  );
};

export default TeleconsultationSessionTimer;
