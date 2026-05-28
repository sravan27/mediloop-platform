import {
  canExposePositioningDebug,
  isPositioningApplyPharmacySearch,
  isPositioningShadowMode,
} from "../config/positioningFlags.ts";
import type {
  PharmacyFinderInputItem,
  PharmacyFinderPositioningDebugRow,
  PharmacyFinderPositioningRequest,
  PharmacyFinderPositioningResponse,
} from "../types/pharmacyFinderPositioning.ts";
import type { PositioningEntityInput, PositioningSearchContext } from "../types/positioning.ts";
import { computePositioningScore } from "./positioningScoreService.ts";
import { sortPharmaciesLegacy } from "./pharmacyFinderLegacySort.ts";
import type { VisibilityCampaign } from "../../visibility/types/visibilityCampaign.ts";
import { visibilityCampaignRepository } from "../../visibility/repositories/visibilityCampaignRepository.ts";

const DEFAULT_MAX_DISTANCE_KM = 50;

function relevanceFromSearch(
  item: PharmacyFinderInputItem,
  searchQuery?: string,
): number {
  if (!searchQuery?.trim()) return 0.85;
  const q = searchQuery.toLowerCase().trim();
  const hay = [item.name, item.address, item.city].filter(Boolean).join(" ")
    .toLowerCase();
  if (hay.includes(q)) return 1;
  const tokens = q.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return 0.85;
  const hits = tokens.filter((t) => hay.includes(t)).length;
  return Math.min(1, hits / tokens.length);
}

function distanceKmValue(item: PharmacyFinderInputItem): number | null {
  if (item.distanceKm == null || !Number.isFinite(item.distanceKm)) return null;
  return item.distanceKm;
}

function toPositioningInput(
  item: PharmacyFinderInputItem,
  req: PharmacyFinderPositioningRequest,
): PositioningEntityInput {
  const distanceKm = distanceKmValue(item);
  const maxKm = req.maxDistanceKm ?? DEFAULT_MAX_DISTANCE_KM;
  const geographyMatch = distanceKm == null
    ? true
    : distanceKm <= maxKm;
  const isDatabase = item.source === "database";

  return {
    id: item.tenantId ?? item.id,
    entityType: "pharmacy",
    name: item.name,
    signals: {
      relevance: relevanceFromSearch(item, req.searchQuery),
      distanceKm: distanceKm ?? undefined,
      maxDistanceKm: maxKm,
      geographyMatch,
      categoryMatch: true,
      isActive: item.isActive !== false,
      availability: isDatabase ? 0.9 : 0.65,
      profileCompleteness: isDatabase
        ? (item.hasPhone && item.hasHours ? 0.95 : item.hasPhone || item.hasHours ? 0.75 : 0.6)
        : 0.4,
      engagement: isDatabase ? 0.7 : 0.3,
    },
  };
}

async function loadActivePharmacyCampaigns(): Promise<{
  byEntityId: Map<string, VisibilityCampaign[]>;
  platform: VisibilityCampaign[];
}> {
  const active = await visibilityCampaignRepository.list({
    status: "active",
    limit: 500,
  });
  const byEntityId = new Map<string, VisibilityCampaign[]>();
  const platform: VisibilityCampaign[] = [];
  for (const c of active) {
    if (c.targetEntityType !== "pharmacy" && c.ownerType !== "pharmacy") continue;
    if (c.targetEntityId) {
      const list = byEntityId.get(c.targetEntityId) ?? [];
      list.push(c);
      byEntityId.set(c.targetEntityId, list);
    } else {
      platform.push(c);
    }
  }
  return { byEntityId, platform };
}

function sortRegisteredByPositioning<
  T extends PharmacyFinderInputItem & { _finalScore: number; _distance: number },
>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const diff = b._finalScore - a._finalScore;
    if (diff !== 0) return diff;
    if (a._distance !== b._distance) return a._distance - b._distance;
    return (a.name ?? "").localeCompare(b.name ?? "", undefined, {
      sensitivity: "base",
    });
  });
}

export async function processPharmacyFinderPositioning(
  req: PharmacyFinderPositioningRequest,
  options: { allowDebug?: boolean } = {},
): Promise<PharmacyFinderPositioningResponse> {
  const shadowMode = isPositioningShadowMode();
  const applyMode = isPositioningApplyPharmacySearch();
  const scoringActive = shadowMode || applyMode;

  const legacyOrdered = sortPharmaciesLegacy(
    req.pharmacies.map((p) => ({
      ...p,
      distanceKm: distanceKmValue(p),
    })),
  );

  if (!scoringActive) {
    return {
      sortMode: "legacy",
      shadowMode: false,
      applyMode: false,
      pharmacies: legacyOrdered.map((p) => ({ ...p, positioning: null })),
    };
  }

  let campaignsByEntityId = new Map<string, VisibilityCampaign[]>();
  let platformCampaigns: VisibilityCampaign[] = [];
  try {
    const loaded = await loadActivePharmacyCampaigns();
    campaignsByEntityId = loaded.byEntityId;
    platformCampaigns = loaded.platform;
  } catch (e) {
    console.warn("[pharmacy-finder-positioning] campaign load failed:", e);
  }

  const context: PositioningSearchContext = {
    geography: req.countryCode ? { countryCode: req.countryCode } : undefined,
    campaignsByEntityId,
    platformCampaigns,
  };

  const scored = legacyOrdered.map((item, index) => {
    const positioning = computePositioningScore(toPositioningInput(item, req), context);
    return {
      item,
      currentRank: index + 1,
      positioning,
    };
  });

  const proposedOrder = [...scored].sort((a, b) => {
    if (a.positioning.eligible !== b.positioning.eligible) {
      return a.positioning.eligible ? -1 : 1;
    }
    const diff = b.positioning.finalScore - a.positioning.finalScore;
    if (diff !== 0) return diff;
    const da = distanceKmValue(a.item) ?? Number.POSITIVE_INFINITY;
    const db = distanceKmValue(b.item) ?? Number.POSITIVE_INFINITY;
    if (da !== db) return da - db;
    return (a.item.name ?? "").localeCompare(b.item.name ?? "", undefined, {
      sensitivity: "base",
    });
  });

  const proposedRankById = new Map(
    proposedOrder.map((row, i) => [row.item.id, i + 1]),
  );

  const debugRows: PharmacyFinderPositioningDebugRow[] | undefined =
    options.allowDebug
      ? scored.map((row) => ({
        id: row.item.id,
        name: row.item.name,
        currentRank: row.currentRank,
        proposedRank: proposedRankById.get(row.item.id) ?? row.currentRank,
        finalScore: row.positioning.finalScore,
        baseScore: row.positioning.baseScore,
        components: row.positioning.components,
        sponsoredLabel: row.positioning.sponsoredLabel,
        why: row.positioning.why,
        eligible: row.positioning.eligible,
      }))
      : undefined;

  if (options.allowDebug) {
    const changes = debugRows!.filter((d) => d.currentRank !== d.proposedRank);
    console.info(
      "[pharmacy-finder-positioning] shadow comparison",
      JSON.stringify({
        total: debugRows!.length,
        rankChanges: changes.length,
        sample: changes.slice(0, 5).map((c) => ({
          id: c.id,
          name: c.name,
          currentRank: c.currentRank,
          proposedRank: c.proposedRank,
          finalScore: c.finalScore,
        })),
      }),
    );
  }

  const enriched = scored.map((row) => ({
    ...row.item,
    positioning: {
      positioningScore: row.positioning.finalScore,
      baseScore: row.positioning.baseScore,
      sponsoredLabel: row.positioning.sponsoredLabel,
      campaignId: row.positioning.campaignId,
      labels: row.positioning.labels,
      ...(options.allowDebug
        ? {
          scoreComponents: row.positioning.components,
          why: row.positioning.why,
        }
        : {}),
    },
  }));

  let visibleOrder: typeof enriched;

  if (applyMode) {
    const registered = enriched
      .filter((p) => p.source === "database" && p.positioning)
      .map((p) => ({
        ...p,
        _finalScore: p.positioning!.positioningScore,
        _distance: distanceKmValue(p) ?? Number.POSITIVE_INFINITY,
      }));
    const overpass = enriched.filter((p) => p.source !== "database");
    const ineligibleRegistered = enriched.filter(
      (p) => p.source === "database" && !p.positioning,
    );
    const positionedRegistered = sortRegisteredByPositioning(
      registered.filter((p) => {
        const row = scored.find((s) => s.item.id === p.id);
        return row?.positioning.eligible !== false;
      }),
    );
    const ineligibleRegPlain = sortPharmaciesLegacy(
      registered.filter((p) => {
        const row = scored.find((s) => s.item.id === p.id);
        return row?.positioning.eligible === false;
      }).map((p) => ({ ...p, distanceKm: p._distance })),
    );
    visibleOrder = [
      ...positionedRegistered.map(({ _finalScore, _distance, ...rest }) => rest),
      ...ineligibleRegPlain,
      ...ineligibleRegistered,
      ...sortPharmaciesLegacy(
        overpass.map((p) => ({ ...p, distanceKm: distanceKmValue(p) })),
      ),
    ];
  } else {
    visibleOrder = sortPharmaciesLegacy(
      enriched.map((p) => ({ ...p, distanceKm: distanceKmValue(p) })),
    );
  }

  const rankChanges = debugRows
    ? debugRows.filter((d) => d.currentRank !== d.proposedRank).length
    : 0;

  return {
    sortMode: applyMode ? "positioning" : "legacy",
    shadowMode,
    applyMode,
    pharmacies: visibleOrder,
    positioningDebug: debugRows,
    comparisonSummary: debugRows
      ? {
        total: debugRows.length,
        rankChanges,
        topProposedIds: proposedOrder.slice(0, 5).map((r) => r.item.id),
      }
      : undefined,
  };
}
