import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Maximize2 } from "lucide-react";
import { cn } from "@/lib/utils";

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

function formatRemaining(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m}:${pad2(sec)}`;
}

interface TeleconsultationMiniCallIndicatorProps {
  patientName: string;
  scheduledEnd: Date | null;
  onMaximize: () => void;
  className?: string;
}

/**
 * Thin persistent strip when a mini-call is active outside the full workspace (spec §13).
 * Countdown is display-only; expiry + toasts are handled by the timer on the floating mini window.
 */
const TeleconsultationMiniCallIndicator: React.FC<TeleconsultationMiniCallIndicatorProps> = ({
  patientName,
  scheduledEnd,
  onMaximize,
  className,
}) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const remainingSec = scheduledEnd
    ? Math.max(0, Math.floor((scheduledEnd.getTime() - now) / 1000))
    : null;

  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3 border-b border-border/80 bg-card/95 px-5 py-2 text-sm shadow-sm backdrop-blur-sm",
        className,
      )}
    >
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
        <span className="truncate font-semibold text-foreground">{patientName}</span>
        <span className="text-muted-foreground">Consultation in progress</span>
        {remainingSec != null && (
          <span className="font-mono text-xs tabular-nums text-muted-foreground">
            {formatRemaining(remainingSec)} left
          </span>
        )}
      </div>
      <Button type="button" size="sm" variant="secondary" className="shrink-0 gap-1" onClick={onMaximize}>
        <Maximize2 className="h-3.5 w-3.5" />
        Workspace
      </Button>
    </div>
  );
};

export default TeleconsultationMiniCallIndicator;
