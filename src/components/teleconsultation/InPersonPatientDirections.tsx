import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ExternalLink, MapPin } from "lucide-react";
import type { Teleconsultation } from "@/types/clinical";
import {
  fetchPatientAddressesApi,
  type PatientAddressApiRow,
} from "@/services/clinicalApi";
import { getMapboxToken } from "@/services/mapbox";
import { Button } from "@/components/ui/button";

function formatPatientAddressLine(a: PatientAddressApiRow): string {
  const line2 = [a.postal_code, a.city].filter((p) => String(p).trim()).join(" ").trim();
  const parts = [a.street?.trim(), line2, a.country?.trim()].filter(
    (p) => p && p.length > 0,
  );
  return parts.join(", ");
}

function destinationQuery(
  v: NonNullable<Teleconsultation["practice_visit"]>,
): string | null {
  if (v.address_line?.trim()) return v.address_line.trim();
  if (v.lat != null && v.lng != null && Number.isFinite(v.lat) && Number.isFinite(v.lng)) {
    return `${v.lat},${v.lng}`;
  }
  return null;
}

function googleDirectionsUrl(origin: string | null, destination: string): string {
  const params = new URLSearchParams({
    api: "1",
    travelmode: "driving",
    destination,
  });
  if (origin && origin.trim()) params.set("origin", origin.trim());
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

const InPersonPatientDirections: React.FC<{
  consultation: Teleconsultation;
}> = ({ consultation }) => {
  const practice = consultation.practice_visit;
  const [addresses, setAddresses] = useState<PatientAddressApiRow[] | null>(null);
  const [staticMapUrl, setStaticMapUrl] = useState<string | null>(null);

  const defaultPatientAddress = useMemo(() => {
    if (!addresses?.length) return null;
    return addresses.find((x) => x.is_default) ?? addresses[0] ?? null;
  }, [addresses]);

  const originLine = useMemo(() => {
    if (!defaultPatientAddress) return null;
    const s = formatPatientAddressLine(defaultPatientAddress);
    return s.trim() ? s : null;
  }, [defaultPatientAddress]);

  const destLine = useMemo(
    () => (practice ? destinationQuery(practice) : null),
    [practice],
  );

  const directionsUrl = useMemo(() => {
    if (!destLine) return null;
    return googleDirectionsUrl(originLine, destLine);
  }, [destLine, originLine]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const list = await fetchPatientAddressesApi();
        if (!cancelled) setAddresses(list);
      } catch {
        if (!cancelled) setAddresses([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (
      practice == null ||
      practice.lat == null ||
      practice.lng == null ||
      !Number.isFinite(practice.lat) ||
      !Number.isFinite(practice.lng)
    ) {
      setStaticMapUrl(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      const token = await getMapboxToken();
      if (cancelled || !token) return;
      const { lat, lng } = practice;
      const overlay = `pin-s+0284c7(${lng},${lat})`;
      setStaticMapUrl(
        `https://api.mapbox.com/styles/v1/mapbox/streets-v12/static/${overlay}/${lng},${lat},14/520x200@2x?access_token=${encodeURIComponent(token)}`,
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [practice]);

  if (!practice) {
    return (
      <div className="rounded-lg border border-dashed border-border/80 bg-muted/20 px-3 py-3 text-sm text-muted-foreground">
        <p className="flex items-start gap-2">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 opacity-70" aria-hidden />
          <span>
            When your clinic adds their practice address, a map and driving directions
            from your saved address will appear here.
          </span>
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-lg border border-border/70 bg-muted/20 px-3 py-3">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Getting there
        </p>
        {practice?.address_line ? (
          <p className="mt-1 text-sm font-medium text-foreground">{practice.address_line}</p>
        ) : destLine ? (
          <p className="mt-1 text-sm text-muted-foreground">Practice location (coordinates)</p>
        ) : null}
      </div>

      {staticMapUrl ? (
        <a
          href={directionsUrl ?? staticMapUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="block overflow-hidden rounded-md border border-border/60 bg-background"
        >
          <img
            src={staticMapUrl}
            alt="Map preview centred on the practice location"
            className="h-auto w-full object-cover"
            loading="lazy"
          />
        </a>
      ) : null}

      {directionsUrl ? (
        <Button variant="outline" size="sm" className="w-full sm:w-auto" asChild>
          <a href={directionsUrl} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="mr-2 h-4 w-4" aria-hidden />
            Open directions
          </a>
        </Button>
      ) : null}

      {addresses !== null && !originLine ? (
        <p className="text-xs text-muted-foreground">
          Add a{" "}
          <Link to="/settings" className="font-medium text-primary underline-offset-4 hover:underline">
            default address in Settings
          </Link>{" "}
          to start directions from your home.
        </p>
      ) : null}
    </div>
  );
};

export default InPersonPatientDirections;
