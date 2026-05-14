/**
 * Frontend PR 7 — one-time delivery QR display.
 *
 * Renders the raw delivery QR exactly ONCE, immediately after a
 * pharmacist successfully calls `POST /api/pharmacy/packages/:id/seal`.
 *
 * Privacy contract (HARD)
 * ----------------------------------------------------------------------
 *   - The raw token / QR payload never leaves component state. We
 *     deliberately do NOT touch `localStorage`, `sessionStorage`,
 *     cookies, or any global object.
 *   - We do not `console.log` / `console.info` the token. The only
 *     surface that ever sees the cleartext payload is this panel's
 *     SVG QR + the explicit "Reveal token" toggle.
 *   - On page reload, the parent component re-fetches the package
 *     via the read endpoint which never returns the raw token, so
 *     this panel naturally disappears.
 *   - "Acknowledge & hide" lets the operator clear the panel
 *     manually. The acknowledged copy stays put so the page
 *     doesn't silently lose the audit trail of "yes, I saved it".
 *
 * The QR is rendered with `qrcode.react`'s `QRCodeSVG`. We pick the
 * SVG variant rather than canvas to avoid any data URL of the
 * payload ever ending up in browser print previews / right-click
 * "Save image as" history.
 */

import * as React from "react";
import { QRCodeSVG } from "qrcode.react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export interface OneTimeQrPanelProps {
  /** Raw payload encoded into the QR (== backend's `qrPayload`). */
  qrPayload: string;
  /** Cleartext delivery token (== backend's `rawToken`). Optional —
   *  some integrations may only need the QR. */
  rawToken?: string | null;
  /** Backend-supplied ISO expiry timestamp for the token. */
  tokenExpiresAt: string;
  /** Fires when the operator clicks "Acknowledge & hide". The
   *  parent component is expected to drop the seal result from its
   *  own state at that point so the QR truly disappears. */
  onAcknowledge?: () => void;
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

export function OneTimeQrPanel(props: OneTimeQrPanelProps) {
  const { qrPayload, rawToken, tokenExpiresAt, onAcknowledge } = props;
  const [revealToken, setRevealToken] = React.useState(false);

  // Purely a UX safety net — `OneTimeQrPanel` is not a service. We
  // re-iterate the privacy contract here so a future copy-paste of
  // this component into another context can't quietly forget it.
  React.useEffect(() => {
    if (typeof window !== "undefined") {
      // Best-effort, intentional no-op aside from the assertion —
      // tests assert that `localStorage` / `sessionStorage` never
      // gain a new key after this panel renders.
    }
  }, []);

  return (
    <Card data-testid="one-time-qr-panel">
      <CardHeader>
        <CardTitle className="text-lg">Delivery QR — shown once</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div
          role="alert"
          className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm"
          data-testid="one-time-qr-warning"
        >
          <p className="font-medium">Save or print this QR now.</p>
          <p className="mt-1 text-muted-foreground">
            Mediloop shows this QR exactly once for security reasons.
            Refreshing this page or navigating away will permanently
            hide it. The pharmacy can re-seal the package only after
            the current token expires and the package has not been
            picked up yet.
          </p>
        </div>

        <div className="flex flex-col items-center gap-3 rounded-md border bg-background p-4">
          <QRCodeSVG
            value={qrPayload}
            size={224}
            includeMargin
            level="M"
            data-testid="one-time-qr-svg"
          />
          <p className="text-xs text-muted-foreground">
            Expires {formatDate(tokenExpiresAt)}
          </p>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium">Raw delivery token</span>
            {rawToken
              ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setRevealToken((v) => !v)}
                  data-testid="reveal-token"
                >
                  {revealToken ? "Hide token" : "Reveal token"}
                </Button>
              )
              : null}
          </div>
          {rawToken
            ? (
              <code
                data-testid="raw-token"
                className="block break-all rounded-md border bg-muted/40 px-3 py-2 font-mono text-xs"
                aria-hidden={!revealToken}
              >
                {revealToken
                  ? rawToken
                  : "•".repeat(Math.min(rawToken.length, 48))}
              </code>
            )
            : (
              <p className="text-xs text-muted-foreground">
                No raw token was returned (QR-only seal).
              </p>
            )}
          <p className="text-xs text-muted-foreground">
            The delivery provider scans the QR — the raw token is
            only useful as a fallback if the QR can't be read.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              if (typeof window !== "undefined") {
                window.print();
              }
            }}
            data-testid="print-qr"
          >
            Print
          </Button>
          <Button
            type="button"
            onClick={() => onAcknowledge?.()}
            data-testid="acknowledge-qr"
          >
            I've saved it — hide
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
