/**
 * PR-21 — Supplier marketplace advertising (flat monthly campaigns).
 */

import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ErrorPanel } from "@/components/prescriptions/ErrorPanel";
import { LoadingPanel } from "@/components/prescriptions/LoadingPanel";
import { listSupplierMarketplaceListings } from "@/services/supplierMarketplaceApi";
import {
  AD_CAMPAIGN_MONTHLY_FEE_EUR,
  createSupplierAdCampaign,
  deleteSupplierAdCampaign,
  fetchSupplierAdCampaignAnalyticsSummary,
  fetchSupplierAdCampaigns,
  updateSupplierAdCampaign,
  type AdCampaignType,
} from "@/services/supplierMarketplaceAdvertisingApi";

function formatCtr(ctr: number | null | undefined): string {
  if (ctr == null) return "—";
  return `${(ctr * 100).toFixed(1)}%`;
}

function defaultDateRange() {
  const start = new Date();
  const end = new Date(start);
  end.setMonth(end.getMonth() + 1);
  return {
    startAt: start.toISOString().slice(0, 16),
    endAt: end.toISOString().slice(0, 16),
  };
}

export default function SupplierMarketplaceAdvertisingPage() {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [campaignType, setCampaignType] = useState<AdCampaignType>("featured_product");
  const [listingId, setListingId] = useState("");
  const { startAt: defaultStart, endAt: defaultEnd } = useMemo(() => defaultDateRange(), []);
  const [startAt, setStartAt] = useState(defaultStart);
  const [endAt, setEndAt] = useState(defaultEnd);

  const campaignsQuery = useQuery({
    queryKey: ["supplier-ad-campaigns"],
    queryFn: fetchSupplierAdCampaigns,
  });

  const summaryQuery = useQuery({
    queryKey: ["supplier-ad-campaigns-summary"],
    queryFn: fetchSupplierAdCampaignAnalyticsSummary,
  });

  const listingsQuery = useQuery({
    queryKey: ["supplier-marketplace-listings"],
    queryFn: listSupplierMarketplaceListings,
  });

  const createMutation = useMutation({
    mutationFn: createSupplierAdCampaign,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["supplier-ad-campaigns"] });
      void queryClient.invalidateQueries({ queryKey: ["supplier-ad-campaigns-summary"] });
      setName("");
      setListingId("");
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({
      campaignId,
      status,
    }: {
      campaignId: string;
      status: "active" | "paused" | "completed";
    }) => updateSupplierAdCampaign(campaignId, { status }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["supplier-ad-campaigns"] });
      void queryClient.invalidateQueries({ queryKey: ["supplier-ad-campaigns-summary"] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteSupplierAdCampaign,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["supplier-ad-campaigns"] });
      void queryClient.invalidateQueries({ queryKey: ["supplier-ad-campaigns-summary"] });
    },
  });

  if (campaignsQuery.isLoading || summaryQuery.isLoading) {
    return <LoadingPanel message="Loading advertising…" />;
  }

  if (campaignsQuery.isError || summaryQuery.isError) {
    const err = campaignsQuery.error ?? summaryQuery.error;
    return (
      <ErrorPanel
        title="Could not load advertising"
        message={err instanceof Error ? err.message : "Unknown error"}
      />
    );
  }

  const summary = summaryQuery.data;
  const publishedListings = (listingsQuery.data?.listings ?? []).filter(
    (listing) => listing.status === "published",
  );

  return (
    <div className="space-y-6" data-testid="supplier-marketplace-advertising">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Marketplace advertising</h1>
          <p className="text-sm text-muted-foreground">
            Flat monthly campaigns · clearly labeled promotional placements only (no clinical targeting).
          </p>
        </div>
        <Link to="/supplier/marketplace" className="text-sm text-primary hover:underline">
          Back to marketplace
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Active campaigns", value: summary.activeCampaigns },
          { label: "Impressions", value: summary.totalImpressions },
          { label: "Clicks", value: summary.totalClicks },
          { label: "CTR", value: formatCtr(summary.ctr) },
        ].map((card) => (
          <Card key={card.label}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {card.label}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-semibold">{card.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Create campaign</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="ad-campaign-name">Campaign name</Label>
            <Input
              id="ad-campaign-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Summer featured product"
            />
          </div>
          <div className="space-y-2">
            <Label>Campaign type</Label>
            <Select
              value={campaignType}
              onValueChange={(value) => setCampaignType(value as AdCampaignType)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="featured_product">
                  Featured product (€{AD_CAMPAIGN_MONTHLY_FEE_EUR.featured_product}/mo)
                </SelectItem>
                <SelectItem value="featured_category">
                  Featured category (€{AD_CAMPAIGN_MONTHLY_FEE_EUR.featured_category}/mo)
                </SelectItem>
                <SelectItem value="search_boost">
                  Search boost (€{AD_CAMPAIGN_MONTHLY_FEE_EUR.search_boost}/mo)
                </SelectItem>
                <SelectItem value="homepage_banner">
                  Homepage banner (€{AD_CAMPAIGN_MONTHLY_FEE_EUR.homepage_banner}/mo)
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Listing</Label>
            <Select value={listingId} onValueChange={setListingId}>
              <SelectTrigger>
                <SelectValue placeholder="Select a published listing" />
              </SelectTrigger>
              <SelectContent>
                {publishedListings.map((listing) => (
                  <SelectItem key={listing.id} value={listing.id}>
                    {listing.title ?? listing.id}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="ad-start-at">Start</Label>
              <Input
                id="ad-start-at"
                type="datetime-local"
                value={startAt}
                onChange={(event) => setStartAt(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ad-end-at">End</Label>
              <Input
                id="ad-end-at"
                type="datetime-local"
                value={endAt}
                onChange={(event) => setEndAt(event.target.value)}
              />
            </div>
          </div>
          <div className="md:col-span-2 flex flex-wrap gap-2">
            <Button
              type="button"
              disabled={!name.trim() || !listingId || createMutation.isPending}
              onClick={() => {
                createMutation.mutate({
                  name: name.trim(),
                  campaignType,
                  listingIds: [listingId],
                  startAt: new Date(startAt).toISOString(),
                  endAt: new Date(endAt).toISOString(),
                  status: "draft",
                });
              }}
            >
              Save draft
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={!name.trim() || !listingId || createMutation.isPending}
              onClick={() => {
                createMutation.mutate({
                  name: name.trim(),
                  campaignType,
                  listingIds: [listingId],
                  startAt: new Date(startAt).toISOString(),
                  endAt: new Date(endAt).toISOString(),
                  status: "active",
                });
              }}
            >
              Activate now
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Campaign performance</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Impressions</TableHead>
                <TableHead className="text-right">Clicks</TableHead>
                <TableHead className="text-right">CTR</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {campaignsQuery.data.campaigns.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-muted-foreground">
                    No campaigns yet.
                  </TableCell>
                </TableRow>
              ) : (
                campaignsQuery.data.campaigns.map((campaign) => (
                  <TableRow key={campaign.id}>
                    <TableCell className="font-medium">{campaign.name}</TableCell>
                    <TableCell>{campaign.campaignType.replace(/_/g, " ")}</TableCell>
                    <TableCell>{campaign.status}</TableCell>
                    <TableCell className="text-right">{campaign.impressions ?? 0}</TableCell>
                    <TableCell className="text-right">{campaign.clicks ?? 0}</TableCell>
                    <TableCell className="text-right">{formatCtr(campaign.ctr)}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        {campaign.status === "draft" || campaign.status === "paused" ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              updateMutation.mutate({
                                campaignId: campaign.id,
                                status: "active",
                              })}
                          >
                            Activate
                          </Button>
                        ) : null}
                        {campaign.status === "active" ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              updateMutation.mutate({
                                campaignId: campaign.id,
                                status: "paused",
                              })}
                          >
                            Pause
                          </Button>
                        ) : null}
                        {campaign.status !== "active" ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => deleteMutation.mutate(campaign.id)}
                          >
                            Delete
                          </Button>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
