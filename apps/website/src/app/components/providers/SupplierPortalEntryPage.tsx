import {
  ArrowRight,
  CheckCircle,
  Store,
  LogIn,
  Package,
  BarChart3,
  Bell,
  CreditCard,
  ShieldCheck,
  ClipboardList,
  TrendingUp,
  Truck,
  Handshake,
} from "lucide-react";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import { ImageWithFallback } from "../figma/ImageWithFallback";
import { buildSupplierPortalLoginUrl } from "../../../lib/navigation/providerNav";

const DASHBOARD_URL = import.meta.env.VITE_DASHBOARD_URL || "http://localhost:3000";

const steps = [
  {
    number: 1,
    icon: <Package className="w-8 h-8" />,
    title: "Manage your full product catalogue",
    description:
      "Upload and update products via API or CSV import. Add rich descriptions, images, and regulatory information. Real-time sync ensures patients always see accurate availability and pricing.",
    image:
      "https://images.unsplash.com/photo-1553413077-190dd305871c?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080",
  },
  {
    number: 2,
    icon: <ClipboardList className="w-8 h-8" />,
    title: "Process orders with speed and precision",
    description:
      "Incoming orders appear instantly in your portal with full patient and prescription context. Confirm, prepare, and dispatch — with automated status updates sent to patients throughout.",
    image:
      "https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080",
  },
  {
    number: 3,
    icon: <BarChart3 className="w-8 h-8" />,
    title: "Track performance with live analytics",
    description:
      "Sales trends, top-selling SKUs, return rates, and customer satisfaction scores — all updated every 15 minutes. Export reports for your finance team with one click.",
    image:
      "https://images.unsplash.com/photo-1551288049-bebda4e38f71?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080",
  },
  {
    number: 4,
    icon: <CreditCard className="w-8 h-8" />,
    title: "Receive automated monthly payouts",
    description:
      "Revenue is calculated transparently from your dashboard and paid out on a fixed monthly schedule via SEPA transfer — no invoicing, no chasing, no surprises.",
    image:
      "https://images.unsplash.com/photo-1580048915913-4f8f5cb481c4?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080",
  },
];

const modules = [
  {
    icon: <Package className="w-6 h-6" />,
    title: "Catalogue Management",
    description:
      "Bulk upload, version control, and real-time pricing sync across the entire Mediloop marketplace.",
  },
  {
    icon: <ClipboardList className="w-6 h-6" />,
    title: "Order Management",
    description:
      "Centralised order inbox with prescription context, priority flags, and one-click dispatch confirmation.",
  },
  {
    icon: <BarChart3 className="w-6 h-6" />,
    title: "Sales Analytics",
    description:
      "Live dashboards for revenue, conversion rates, top SKUs, and customer satisfaction — updated every 15 minutes.",
  },
  {
    icon: <CreditCard className="w-6 h-6" />,
    title: "Payouts & Billing",
    description:
      "Automated SEPA transfers on a fixed monthly schedule with full transaction-level reporting.",
  },
  {
    icon: <Bell className="w-6 h-6" />,
    title: "Notifications & Alerts",
    description:
      "Low-stock warnings, order spikes, and compliance deadline reminders delivered via portal, email, or webhook.",
  },
  {
    icon: <ShieldCheck className="w-6 h-6" />,
    title: "Compliance & Audit",
    description:
      "Automated regulatory checks, HDS-certified data storage, and a complete audit trail for every transaction.",
  },
];

export function SupplierPortalEntryPage() {
  const supplierLoginUrl = buildSupplierPortalLoginUrl(DASHBOARD_URL);

  return (
    <div className="bg-white">
      {/* Hero */}
      <section className="relative bg-gradient-to-br from-violet-50 via-indigo-50 to-purple-50 overflow-hidden py-20 sm:py-32">
        <div className="absolute inset-0 bg-grid-pattern opacity-5 pointer-events-none" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div className="space-y-8">
              <div className="inline-flex items-center justify-center w-20 h-20 rounded-3xl bg-gradient-to-br from-violet-500 to-indigo-500 text-white shadow-lg">
                <Store className="w-10 h-10" />
              </div>
              <div className="space-y-6">
                <h1 className="text-5xl sm:text-6xl lg:text-7xl">
                  <span className="block text-gray-900">Your supplier portal,</span>
                  <span className="block text-transparent bg-clip-text bg-gradient-to-r from-violet-600 to-indigo-600">
                    built for growth
                  </span>
                </h1>
                <p className="text-xl text-gray-600 max-w-xl leading-relaxed">
                  Manage your catalogue, process orders, track real-time analytics, and receive
                  automated payouts — all from a single, healthcare-grade supplier portal.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-4">
                <Button
                  size="lg"
                  className="bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white px-8 py-6 rounded-xl group"
                  onClick={() => { window.location.href = supplierLoginUrl; }}
                >
                  <LogIn className="w-5 h-5 mr-2" />
                  Sign in to supplier portal
                  <ArrowRight className="w-5 h-5 ml-2 group-hover:translate-x-1 transition-transform" />
                </Button>
                <Button
                  variant="outline"
                  size="lg"
                  className="border-2 border-violet-600 text-violet-600 hover:bg-violet-50 px-8 py-6 rounded-xl"
                  onClick={() => { window.location.href = "#/become-partner"; }}
                >
                  <Handshake className="w-4 h-4 mr-2" />
                  Not yet a partner?
                </Button>
              </div>
              {/* Trust Stats */}
              <div className="grid grid-cols-3 gap-6 pt-8 border-t border-gray-200">
                <div>
                  <div className="text-3xl text-violet-600">500+</div>
                  <div className="text-sm text-gray-600">Active suppliers</div>
                </div>
                <div>
                  <div className="text-3xl text-violet-600">50K+</div>
                  <div className="text-sm text-gray-600">Products listed</div>
                </div>
                <div>
                  <div className="text-3xl text-violet-600">Monthly</div>
                  <div className="text-sm text-gray-600">Automated payouts</div>
                </div>
              </div>
            </div>
            <div className="relative">
              <div className="relative rounded-3xl overflow-hidden shadow-2xl">
                <ImageWithFallback
                  src="https://images.unsplash.com/photo-1441986300917-64674bd600d8?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080"
                  alt="Supplier warehouse"
                  className="w-full h-auto object-cover"
                />
              </div>
              <div className="absolute -top-6 -right-6 bg-white p-4 rounded-2xl shadow-xl hidden lg:block">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-violet-100 flex items-center justify-center">
                    <TrendingUp className="w-6 h-6 text-violet-600" />
                  </div>
                  <div>
                    <div className="text-sm text-gray-900">Revenue this month</div>
                    <div className="text-xs text-gray-500">+24% vs last month</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Steps Section */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-4xl text-gray-900 mb-4">Everything you need, in one place</h2>
            <p className="text-xl text-gray-600">
              From catalogue to cash — the supplier portal handles every step of your Mediloop operation.
            </p>
          </div>
          <div className="space-y-24">
            {steps.map((step, index) => (
              <div
                key={index}
                className={`flex flex-col ${
                  index % 2 === 0 ? "lg:flex-row" : "lg:flex-row-reverse"
                } gap-12 items-center`}
              >
                <div className="flex-1">
                  <div className="relative rounded-2xl overflow-hidden shadow-xl">
                    <ImageWithFallback
                      src={step.image}
                      alt={step.title}
                      className="w-full h-96 object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/30 to-transparent pointer-events-none" />
                    <div className="absolute top-6 left-6 w-16 h-16 bg-white rounded-full flex items-center justify-center shadow-lg">
                      <span className="text-2xl bg-gradient-to-r from-violet-600 to-indigo-600 bg-clip-text text-transparent">
                        {step.number}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex-1 space-y-6">
                  <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-500 text-white shadow-lg">
                    {step.icon}
                  </div>
                  <h3 className="text-3xl text-gray-900">{step.title}</h3>
                  <p className="text-lg text-gray-600 leading-relaxed">{step.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Portal modules grid */}
      <section className="py-24 bg-gradient-to-br from-gray-50 to-violet-50">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-16 max-w-2xl mx-auto">
            <h2 className="text-4xl text-gray-900 mb-4">Six modules, one portal</h2>
            <p className="text-lg text-gray-600">
              Each module is purpose-built for healthcare supply — not adapted from generic e-commerce tools.
            </p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {modules.map((module, i) => (
              <Card
                key={i}
                className="p-6 border border-gray-100 hover:border-violet-200 hover:shadow-lg transition-all group bg-white"
              >
                <div className="w-12 h-12 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center mb-4 group-hover:bg-violet-100 transition-colors">
                  {module.icon}
                </div>
                <h3 className="font-semibold text-gray-900 mb-2">{module.title}</h3>
                <p className="text-sm text-gray-600 leading-relaxed">{module.description}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Compliance callout */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="rounded-3xl bg-gradient-to-r from-violet-600 to-indigo-600 p-12 lg:p-16 flex flex-col lg:flex-row items-center gap-10">
            <div className="flex-1 text-white">
              <div className="flex items-center gap-3 mb-4">
                <ShieldCheck className="w-8 h-8 text-violet-200" />
                <span className="text-violet-200 font-semibold uppercase tracking-wide text-sm">Security &amp; Compliance</span>
              </div>
              <h2 className="text-3xl mb-4">Healthcare data handled with care</h2>
              <p className="text-violet-100 text-lg leading-relaxed mb-6">
                The supplier portal runs on HDS-certified infrastructure with end-to-end encryption,
                GDPR-compliant data processing, and a complete audit trail — so you meet regulatory
                requirements without extra effort.
              </p>
              <div className="flex flex-wrap gap-3">
                {["HDS Certified", "GDPR Compliant", "ISO 27001", "SEPA Payouts"].map((badge) => (
                  <span
                    key={badge}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 text-white text-sm font-medium"
                  >
                    <CheckCircle className="w-3.5 h-3.5" />
                    {badge}
                  </span>
                ))}
              </div>
            </div>
            <div className="flex-shrink-0">
              <div className="w-48 h-48 rounded-full bg-white/10 flex items-center justify-center">
                <Truck className="w-24 h-24 text-white/70" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-24 bg-gradient-to-br from-violet-600 to-indigo-600">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 text-center">
          <div className="max-w-3xl mx-auto space-y-8">
            <h2 className="text-4xl text-white">Ready to access your supplier portal?</h2>
            <p className="text-xl text-violet-50">
              Existing partners can sign in directly below. If you are not yet a Mediloop partner,
              apply in under 10 minutes — free to join.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
              <Button
                className="bg-white text-violet-600 hover:bg-gray-100 px-10 py-6 text-lg rounded-xl shadow-xl"
                onClick={() => { window.location.href = supplierLoginUrl; }}
              >
                <LogIn className="w-5 h-5 mr-2" />
                Sign in to supplier portal
                <ArrowRight className="ml-2 w-5 h-5" />
              </Button>
              <Button
                variant="outline"
                className="border-2 border-white bg-white/10 text-white hover:bg-white hover:text-violet-600 px-10 py-6 text-lg rounded-xl backdrop-blur-sm"
                onClick={() => { window.location.href = "#/become-partner"; }}
              >
                <Handshake className="w-5 h-5 mr-2" />
                Apply to become a partner
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
