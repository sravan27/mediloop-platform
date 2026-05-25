import {
  Store,
  CheckCircle,
  ArrowRight,
  LayoutDashboard,
  Package,
  BarChart3,
  CreditCard,
  Bell,
  LogIn,
  ShieldCheck,
} from "lucide-react";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import { ImageWithFallback } from "../figma/ImageWithFallback";
import { useLanguage } from "../../contexts/LanguageContext";
import { buildSupplierPortalLoginUrl } from "../../../lib/navigation/providerNav";

const DASHBOARD_URL = import.meta.env.VITE_DASHBOARD_URL || "http://localhost:3000";

const portalModules = [
  {
    icon: <Package className="w-6 h-6" />,
    title: "Product Catalogue",
    description:
      "Upload, edit, and manage your entire product range via the portal UI or the REST API. Bulk CSV import, image management, and multi-variant support included.",
  },
  {
    icon: <LayoutDashboard className="w-6 h-6" />,
    title: "Order Management",
    description:
      "Receive new orders in real time, confirm fulfilment, update tracking information, and handle returns — all from a single operational dashboard.",
  },
  {
    icon: <BarChart3 className="w-6 h-6" />,
    title: "Sales Analytics",
    description:
      "Track revenue, unit volume, conversion rates, and customer retention trends. Filter by product, category, or date range and export monthly reports.",
  },
  {
    icon: <CreditCard className="w-6 h-6" />,
    title: "Payouts & Invoicing",
    description:
      "View your commission breakdown, upcoming payout dates, and download itemised invoices. Automated transfers to your bank account every month.",
  },
  {
    icon: <Bell className="w-6 h-6" />,
    title: "Notifications & Alerts",
    description:
      "Instant notifications for new orders, low-stock warnings, policy updates, and tier-progress milestones — configurable by email, SMS, or push.",
  },
  {
    icon: <ShieldCheck className="w-6 h-6" />,
    title: "Compliance Tools",
    description:
      "Access your audit logs, data-processing agreements, and GDPR consent records. Our compliance team keeps documentation up to date on your behalf.",
  },
];

const stats = [
  { value: "500+", label: "Active suppliers" },
  { value: "50K+", label: "Products listed" },
  { value: "Monthly", label: "Automated payouts" },
];

export function SupplierPortalEntryPage() {
  const { t } = useLanguage();
  const supplierLoginUrl = buildSupplierPortalLoginUrl(DASHBOARD_URL);

  return (
    <div className="bg-white">
      {/* Hero Section */}
      <section className="relative bg-gradient-to-br from-violet-50 via-white to-slate-50 overflow-hidden py-20 sm:py-32">
        <div className="absolute inset-0 bg-grid-pattern opacity-5 pointer-events-none" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div className="space-y-8">
              <div className="inline-flex items-center justify-center w-20 h-20 rounded-3xl bg-gradient-to-br from-violet-500 to-purple-600 text-white shadow-lg">
                <Store className="w-10 h-10" />
              </div>
              <div className="space-y-6">
                <h1 className="text-5xl sm:text-6xl lg:text-7xl">
                  <span className="block text-gray-900">Your supplier</span>
                  <span className="block text-transparent bg-clip-text bg-gradient-to-r from-violet-600 to-purple-600">
                    command centre
                  </span>
                </h1>
                <p className="text-xl text-gray-600 max-w-xl leading-relaxed">
                  Everything you need to manage your Mediloop partnership in
                  one place — products, orders, analytics, and payouts — with
                  full API access for automated workflows.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-4">
                <Button
                  size="lg"
                  className="bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 text-white px-8 py-6 rounded-xl group"
                  onClick={() => {
                    window.location.href = supplierLoginUrl;
                  }}
                >
                  <LogIn className="w-5 h-5 mr-2" />
                  Sign into the portal
                  <ArrowRight className="w-5 h-5 ml-2 group-hover:translate-x-1 transition-transform" />
                </Button>
                <Button
                  variant="outline"
                  size="lg"
                  className="border-2 border-violet-600 text-violet-600 hover:bg-violet-50 px-8 py-6 rounded-xl"
                  onClick={() => {
                    window.location.href = "#/become-partner";
                  }}
                >
                  Not a partner yet? Apply free
                </Button>
              </div>
              {/* Trust Stats */}
              <div className="grid grid-cols-3 gap-6 pt-8 border-t border-gray-200">
                {stats.map((stat, i) => (
                  <div key={i}>
                    <div className="text-3xl text-violet-600">{stat.value}</div>
                    <div className="text-sm text-gray-600">{stat.label}</div>
                  </div>
                ))}
              </div>
            </div>
            <div className="relative">
              <div className="relative rounded-3xl overflow-hidden shadow-2xl">
                <ImageWithFallback
                  src="https://images.unsplash.com/photo-1580281657527-47f249e8f4df?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080"
                  alt="Supplier managing products"
                  className="w-full h-auto"
                />
              </div>
              <div className="absolute -top-6 -right-6 bg-white p-4 rounded-2xl shadow-xl hidden lg:block">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-violet-100 flex items-center justify-center">
                    <CheckCircle className="w-6 h-6 text-violet-600" />
                  </div>
                  <div>
                    <div className="text-sm text-gray-900">Payout processed</div>
                    <div className="text-xs text-gray-500">Transferred to your bank</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Portal Modules */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl text-gray-900 mb-4">
              Everything you manage in the portal
            </h2>
            <p className="text-lg text-gray-600">
              One dashboard replaces email chains, spreadsheets, and manual
              reconciliation.
            </p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8 max-w-6xl mx-auto">
            {portalModules.map((mod, i) => (
              <Card
                key={i}
                className="p-6 bg-white border-0 shadow-lg hover:shadow-xl transition-shadow"
              >
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-gradient-to-br from-violet-100 to-purple-100 text-violet-600 mb-4">
                  {mod.icon}
                </div>
                <h3 className="text-xl text-gray-900 mb-2">{mod.title}</h3>
                <p className="text-gray-600 text-sm leading-relaxed">{mod.description}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 bg-gradient-to-br from-violet-600 to-purple-600">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 text-center">
          <div className="max-w-3xl mx-auto space-y-8">
            <h2 className="text-4xl text-white">Ready to manage your partnership?</h2>
            <p className="text-xl text-violet-100">
              Sign in to your supplier portal to manage products, track orders,
              and monitor your performance — or apply to join if you are new to
              Mediloop.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
              <Button
                className="bg-white text-violet-600 hover:bg-gray-100 px-10 py-6 text-lg rounded-xl shadow-xl"
                onClick={() => {
                  window.location.href = supplierLoginUrl;
                }}
              >
                <LogIn className="w-5 h-5 mr-2" />
                Sign into supplier portal
              </Button>
              <Button
                variant="outline"
                className="border-2 border-white bg-white/10 text-white hover:bg-white hover:text-violet-600 px-10 py-6 text-lg rounded-xl backdrop-blur-sm"
                onClick={() => {
                  window.location.href = "#/become-partner/apply";
                }}
              >
                Apply to become a partner
                <ArrowRight className="ml-2 w-5 h-5" />
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
