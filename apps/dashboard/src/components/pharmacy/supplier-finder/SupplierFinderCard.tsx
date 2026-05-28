import * as React from "react";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Mail, Package, Truck } from "lucide-react";
import type { SupplierDiscoverItem } from "@/services/supplierDiscoverApi";
import { visibilityLabelDisplay } from "@/services/supplierDiscoverApi";

type Props = {
  supplier: SupplierDiscoverItem;
};

export function SupplierFinderCard({ supplier }: Props) {
  const label =
    visibilityLabelDisplay(supplier.visibility.sponsoredLabel) ??
    (supplier.featured ? "Featured" : null);

  return (
    <Card className="flex flex-col h-full">
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="text-lg leading-tight">
            {supplier.companyName}
          </CardTitle>
          {label ? (
            <Badge variant="secondary" className="shrink-0">
              {label}
            </Badge>
          ) : null}
        </div>
        {supplier.tradingName && supplier.tradingName !== supplier.companyName ? (
          <CardDescription>{supplier.tradingName}</CardDescription>
        ) : null}
      </CardHeader>
      <CardContent className="flex-1 space-y-3 text-sm">
        <p className="text-muted-foreground">
          {[supplier.region, supplier.country].filter(Boolean).join(", ")}
        </p>
        {supplier.categories.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {supplier.categories.slice(0, 4).map((cat) => (
              <Badge key={cat} variant="outline" className="text-xs">
                {cat}
              </Badge>
            ))}
          </div>
        ) : null}
        <div className="flex flex-wrap gap-2">
          {supplier.marketplaceParticipation ? (
            <Badge variant="outline" className="gap-1">
              <Package className="h-3 w-3" />
              B2B catalog
            </Badge>
          ) : null}
          {supplier.deliveryCapabilities.includes("express") ? (
            <Badge variant="outline" className="gap-1">
              <Truck className="h-3 w-3" />
              Express
            </Badge>
          ) : null}
          {supplier.otcCatalogAvailable ? (
            <Badge variant="outline">OTC / parapharmacy</Badge>
          ) : null}
        </div>
      </CardContent>
      <CardFooter className="flex flex-col gap-2 sm:flex-row">
        {supplier.marketplaceParticipation ? (
          <Button type="button" variant="default" className="flex-1" asChild>
            <Link to={`/pharmacy/supplier-catalog/${supplier.supplierId}`}>
              Browse catalogue
            </Link>
          </Button>
        ) : (
          <Button type="button" variant="secondary" disabled className="flex-1">
            Catalogue unavailable
          </Button>
        )}
        <Button type="button" variant="outline" className="flex-1" asChild>
          <a href={`mailto:${supplier.contactEmail}`}>
            <Mail className="h-4 w-4 mr-2" />
            Contact
          </a>
        </Button>
      </CardFooter>
    </Card>
  );
}
