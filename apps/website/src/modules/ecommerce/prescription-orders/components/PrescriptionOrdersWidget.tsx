import { Link } from "react-router-dom";
import { Package, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/** Lightweight patient-dashboard entry point — no API call on mount. */
export function PrescriptionOrdersWidget() {
  return (
    <Card className="border-teal-100 bg-gradient-to-br from-teal-50/50 to-white">
      <CardHeader className="pb-2">
        <CardTitle className="text-base flex items-center gap-2 text-gray-900">
          <Package className="h-5 w-5 text-teal-600" />
          Pharmacy prescription orders
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-gray-600">
          Track payment and delivery for prescriptions prepared by your
          pharmacy. Separate from marketplace product purchases.
        </p>
        <Button
          asChild
          size="sm"
          className="bg-gradient-to-r from-teal-600 to-cyan-600"
        >
          <Link to="/my-prescription-orders">
            View prescription orders
            <ArrowRight className="ml-2 h-4 w-4" />
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}
