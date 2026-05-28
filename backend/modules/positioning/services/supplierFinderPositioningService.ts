import {
  isSupplierPositioningApply,
  isSupplierPositioningShadowMode,
} from "../config/positioningFlags.ts";
import type {
  SupplierFinderInputItem,
  SupplierFinderPositioningDebugRow,
  SupplierFinderPositioningRequest,
  SupplierFinderPositioningResponse,
} from "../types/supplierFinderPositioning.ts";
import type { PositioningEntityInput, PositioningSearchContext } from "../types/positioning.ts";
import { computePositioningScore } from "./positioningScoreService.ts";
import { sortSuppliersLegacy } from "./supplierFinderLegacySort.ts";
import type { VisibilityCampaign } from "../../visibility/types/visibilityCampaign.ts";
import { visibilityCampaignRepository } from "../../visibility/repositories/visibilityCampaignRepository.ts";

const SUPPLIER_SURFACE_CAMPAIGN_TYPES = new Set([
  "featured_supplier",
  "seasonal_campaign",
  "category_placement",
]);

function isSupplierSurfaceCampaign(c: VisibilityCampaign): boolean {
  if (c.targetEntityType === "supplier") {
    return SUPPLIER_SURFACE_CAMPAIGN_TYPES.has(c.campaignType) ||
      c.campaignType === "featured_supplier";
  }
  if (c.campaignType === "category_placement") {
    const scope = c.metadata?.scope;
    return scope === "supplier_category" || c.ownerType === "supplier";
  }
  return false;
}

function relevanceFromSearch(
  item: SupplierFinderInputItem,
  searchQuery?: string,
): number {
  if (!searchQuery?.trim()) return 0.85;
  const q = searchQuery.toLowerCase().trim();
  const hay = [
    item.companyName,
    ...(item.categories ?? []),
    item.country,
    item.region ?? "",
  ].join(" ").toLowerCase();
  if (hay.includes(q)) return 1;
  const tokens = q.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return 0.85;
  const hits = tokens.filter((t) => hay.includes(t)).length;
  return Math.min(1, hits / tokens.length);
}

function categoryMatch(
  item: SupplierFinderInputItem,
  categoryFilter?: string[],
): boolean {
  if (!categoryFilter?.length) return true;
  const cats = (item.categories ?? []).map((c) => c.toLowerCase());
  return categoryFilter.some((f) => {
    const needle = f.toLowerCase();
    return cats.some((c) => c.includes(needle) || needle.includes(c));
  });
}

function geographyMatch(
  item: SupplierFinderInputItem,
  countryCode?: string,
): boolean {
  if (!countryCode?.trim()) return true;
  return item.country.toUpperCase() === countryCode.trim().toUpperCase();
}

function toPositioningInput(
  item: SupplierFinderInputItem,
  req: SupplierFinderPositioningRequest,
): PositioningEntityInput {
  const geoOk = geographyMatch(item, req.countryCode);
  const catOk = categoryMatch(item, req.categoryFilter);

  return {
    id: item.id,
    entityType: "supplier",
    name: item.companyName,
    signals: {
      relevance: relevanceFromSearch(item, req.searchQuery),
      geographyMatch: geoOk,
      categoryMatch: catOk,
      isActive: item.isActive,
      availability: item.hasActiveCatalog ? 0.9 : 0.35,
      fulfilmentReliability: item.fulfilmentReliability ??
        (item.hasActiveCatalog ? 0.75 : 0.3),
      profileCompleteness: item.categories.length > 0 ? 0.85 : 0.55,
      engagement: item.marketplaceParticipation ? 0.7 : 0.45,
    },
  };
}

async function loadActiveSupplierCampaigns(): Promise<{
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
    if (!isSupplierSurfaceCampaign(c)) continue;
    if (c.targetEntityId) {
      const list = byEntityId.get(c.targetEntityId) ?? [];
      list.push(c);
      byEntityId.set(c.targetEntityId, list);
    } else if (c.ownerType === "supplier" || c.campaignType === "featured_supplier") {
      platform.push(c);
    }
  }
  return { byEntityId, platform };
}

function sortByPositioningScore<
  T extends SupplierFinderInputItem & { _finalScore: number },
>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const diff = b._finalScore - a._finalScore;
    if (diff !== 0) return diff;
    return (a.companyName ?? "").localeCompare(b.companyName ?? "", undefined, {
      sensitivity: "base",
    });
  });
}

export async function processSupplierFinderPositioning(
  req: SupplierFinderPositioningRequest,
  options: { allowDebug?: boolean } = {},
): Promise<SupplierFinderPositioningResponse> {
  const shadowMode = isSupplierPositioningShadowMode();
  const applyMode = isSupplierPositioningApply();
  const scoringActive = shadowMode || applyMode;

  const legacyOrdered = sortSuppliersLegacy(req.suppliers, {
    categoryFilter: req.categoryFilter,
    countryCode: req.countryCode,
  });

  if (!scoringActive) {
    return {
      sortMode: "legacy",
      shadowMode: false,
      applyMode: false,
      suppliers: legacyOrdered.map((s) => ({ ...s, positioning: null })),
    };
  }

  let campaignsByEntityId = new Map<string, VisibilityCampaign[]>();
  let platformCampaigns: VisibilityCampaign[] = [];
  try {
    const loaded = await loadActiveSupplierCampaigns();
    campaignsByEntityId = loaded.byEntityId;
    platformCampaigns = loaded.platform;
  } catch (e) {
    console.warn("[supplier-finder-positioning] campaign load failed:", e);
  }

  const context: PositioningSearchContext = {
    geography: req.countryCode ? { countryCode: req.countryCode } : undefined,
    categoryIds: req.categoryFilter,
    campaignsByEntityId,
    platformCampaigns,
  };

  const scored = legacyOrdered.map((item, index) => {
    const positioning = computePositioningScore(
      toPositioningInput(item, req),
      context,
    );
    return { item, currentRank: index + 1, positioning };
  });

  const proposedOrder = [...scored].sort((a, b) => {
    if (a.positioning.eligible !== b.positioning.eligible) {
      return a.positioning.eligible ? -1 : 1;
    }
    const diff = b.positioning.finalScore - a.positioning.finalScore;
    if (diff !== 0) return diff;
    return (a.item.companyName ?? "").localeCompare(
      b.item.companyName ?? "",
      undefined,
      { sensitivity: "base" },
    );
  });

  const proposedRankById = new Map(
    proposedOrder.map((row, i) => [row.item.id, i + 1]),
  );

  const debugRows: SupplierFinderPositioningDebugRow[] | undefined =
    options.allowDebug
      ? scored.map((row) => ({
        id: row.item.id,
        name: row.item.companyName,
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
      "[supplier-finder-positioning] shadow comparison",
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
    const eligible = enriched
      .filter((s) => {
        const row = scored.find((r) => r.item.id === s.id);
        return row?.positioning.eligible !== false;
      })
      .map((s) => ({
        ...s,
        _finalScore: s.positioning!.positioningScore,
      }));
    const ineligible = sortSuppliersLegacy(
      enriched.filter((s) => {
        const row = scored.find((r) => r.item.id === s.id);
        return row?.positioning.eligible === false;
      }),
      { categoryFilter: req.categoryFilter, countryCode: req.countryCode },
    );
    visibleOrder = [
      ...sortByPositioningScore(eligible).map(({ _finalScore, ...rest }) => rest),
      ...ineligible,
    ];
  } else {
    visibleOrder = sortSuppliersLegacy(enriched, {
      categoryFilter: req.categoryFilter,
      countryCode: req.countryCode,
    });
  }

  const rankChanges = debugRows
    ? debugRows.filter((d) => d.currentRank !== d.proposedRank).length
    : 0;

  return {
    sortMode: applyMode ? "positioning" : "legacy",
    shadowMode,
    applyMode,
    suppliers: visibleOrder,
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
