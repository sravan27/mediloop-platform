import {
  Pill,
  CheckCircle,
  ArrowRight,
  ClipboardList,
  Package,
  RefreshCw,
  BarChart3,
  ShieldCheck,
  LogIn,
} from "lucide-react";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import { ImageWithFallback } from "../figma/ImageWithFallback";
import { buildSupplierPortalLoginUrl } from "../../../lib/navigation/providerNav";

const DASHBOARD_URL = import.meta.env.VITE_DASHBOARD_URL || "http://localhost:3000";

const steps = [
  {
    number: 1,
    icon: <ClipboardList className="w-8 h-8" />,
    title: "Receive e-prescriptions instantly",
    description:
      "Digital prescriptions flow directly from prescribing physicians into your dispensing queue. No faxes, no phone calls — validated, ready-to-fill orders with full patient context appear in seconds.",
    image:
      "https://images.unsplash.com/photo-1576602976047-174e57a47881?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080",
  },
  {
    number: 2,
    icon: <Package className="w-8 h-8" />,
    title: "Manage inventory automatically",
    description:
      "Real-time stock tracking with smart reorder thresholds, expiry alerts, and direct supplier integration. Never run out of critical medications — the platform orders for you when stock runs low.",
    image:
      "https://images.unsplash.com/photo-1586773860418-d37222d8fce3?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080",
  },
  {
    number: 3,
    icon: <RefreshCw className="w-8 h-8" />,
    title: "Engage patients proactively",
    description:
      "Automated refill reminders, loyalty programmes, and personalised health notifications keep your patients coming back and improve their medication adherence — with zero manual effort from your team.",
    image:
      "https://images.unsplash.com/photo-1631217868264-e5b90bb7e133?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080",
  },
  {
    number: 4,
    icon: <BarChart3 className="w-8 h-8" />,
    title: "Grow with data-driven insights",
    description:
      "Dashboards showing top-selling categories, margin analysis, patient retention rates, and competitor benchmarks — everything you need to optimise your product range and boost dispensing revenue.",
    image:
      "https://images.unsplash.com/photo-1551288049-bebda4e38f71?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080",
  },
];

const features = [
  {
    title: "Digital Prescriptions",
    items: [
      "Real-time e-prescription reception",
      "Automated validation & safety checks",
      "Physician messaging for clarifications",
      "Full audit trail compliance",
    ],
  },
  {
    title: "Inventory Management",
    items: [
      "Live stock tracking across all locations",
      "Automatic reorder triggers",
      "Expiry monitoring & alerts",
      "Supplier integration & ordering",
    ],
  },
  {
    title: "Patient Experience",
    items: [
      "Click & collect + home delivery",
      "Refill reminders & scheduling",
      "Loyalty programme management",
      "Secure patient messaging",
    ],
  },
  {
    title: "Analytics & Revenue",
    items: [
      "Sales performance dashboards",
      "Margin & category analysis",
      "Best-seller identification",
      "Monthly exportable reports",
    ],
  },
];

export function PharmacySolutionsGatewayPage() {
  const supplierLoginUrl = buildSupplierPortalLoginUrl(DASHBOARD_URL);

  return (
    <div className="bg-white">
      {/* Hero Section */}
      <section className="relative bg-gradient-to-br from-teal-50 via-white to-cyan-50 overflow-hidden py-20 sm:py-32">
        <div className="absolute inset-0 bg-grid-pattern opacity-5 pointer-events-none" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div className="space-y-8">
              <div className="inline-flex items-center justify-center w-20 h-20 rounded-3xl bg-gradient-to-br from-teal-500 to-cyan-500 text-white shadow-lg">
                <Pill className="w-10 h-10" />
              </div>
              <div className="space-y-6">
                <h1 className="text-5xl sm:text-6xl lg:text-7xl">
                  <span className="block text-gray-900">The platform</span>
                  <span className="block text-transparent bg-clip-text bg-gradient-to-r from-teal-600 to-cyan-600">
                    built for pharmacies
                  </span>
                </h1>
                <p className="text-xl text-gray-600 max-w-xl leading-relaxed">
                  From e-prescriptions to smart inventory and patient engagement
                  — one connected platform for modern independent and chain
                  pharmacies.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-4">
                <Button
                  size="lg"
                  className="bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-700 hover:to-cyan-700 text-white px-8 py-6 rounded-xl group"
                  onClick={() => {
                    window.location.href = "#/become-partner/apply";
                  }}
                >
                  Request a demo
                  <ArrowRight className="w-5 h-5 ml-2 group-hover:translate-x-1 transition-transform" />
                </Button>
                <Button
                  variant="outline"
                  size="lg"
                  className="border-2 border-teal-600 text-teal-600 hover:bg-teal-50 px-8 py-6 rounded-xl"
                  onClick={() => {
                    window.location.href = supplierLoginUrl;
                  }}
                >
                  <LogIn className="w-4 h-4 mr-2" />
                  Partner sign-in
                </Button>
              </div>
              {/* Trust Stats */}
              <div className="grid grid-cols-3 gap-6 pt-8 border-t border-gray-200">
                <div>
                  <div className="text-3xl text-teal-600">3,200+</div>
                  <div className="text-sm text-gray-600">Partner pharmacies</div>
                </div>
                <div>
                  <div className="text-3xl text-teal-600">98 %</div>
                  <div className="text-sm text-gray-600">Processing accuracy</div>
                </div>
                <div>
                  <div className="text-3xl text-teal-600">&lt; 30 s</div>
                  <div className="text-sm text-gray-600">Avg. fulfilment time</div>
                </div>
              </div>
            </div>
            <div className="relative">
              <div className="relative rounded-3xl overflow-hidden shadow-2xl">
                <ImageWithFallback
                  src="https://images.unsplash.com/photo-1576602976047-174e57a47881?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080"
                  alt="Modern pharmacy"
                  className="w-full h-auto"
                />
              </div>
              <div className="absolute -top-6 -right-6 bg-white p-4 rounded-2xl shadow-xl hidden lg:block">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-teal-100 flex items-center justify-center">
                    <CheckCircle className="w-6 h-6 text-teal-600" />
                  </div>
                  <div>
                    <div className="text-sm text-gray-900">Prescription received</div>
                    <div className="text-xs text-gray-500">Ready to dispense</div>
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
            <h2 className="text-4xl text-gray-900 mb-4">
              How Mediloop works for your pharmacy
            </h2>
            <p className="text-xl text-gray-600">
              One integrated workflow from prescription to patient — no
              disconnected tools.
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
                      <span className="text-2xl bg-gradient-to-r from-teal-600 to-cyan-600 bg-clip-text text-transparent">
                        {step.number}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex-1 space-y-6">
                  <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-teal-500 to-cyan-500 text-white shadow-lg">
                    {step.icon}
                  </div>
                  <h3 className="text-3xl text-gray-900">{step.title}</h3>
                  <p className="text-lg text-gray-600 leading-relaxed">
                    {step.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-20 bg-gradient-to-br from-gray-50 to-teal-50">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl text-gray-900 mb-4">
              Everything your pharmacy needs, connected
            </h2>
            <p className="text-lg text-gray-600">
              One platform replaces the patchwork of disconnected tools most
              pharmacies rely on today.
            </p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8 max-w-6xl mx-auto">
            {features.map((feature, index) => (
              <Card
                key={index}
                className="p-6 bg-white border-0 shadow-lg hover:shadow-xl transition-shadow"
              >
                <h3 className="text-xl text-gray-900 mb-4">{feature.title}</h3>
                <ul className="space-y-2">
                  {feature.items.map((item, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <CheckCircle className="w-4 h-4 text-teal-600 flex-shrink-0 mt-1" />
                      <span className="text-sm text-gray-600">{item}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Compliance banner */}
      <section className="py-16 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="rounded-2xl bg-gradient-to-r from-teal-600 to-cyan-600 p-10 flex flex-col md:flex-row items-center justify-between gap-8">
            <div className="text-white">
              <div className="flex items-center gap-2 mb-2">
                <ShieldCheck className="w-5 h-5 text-teal-200" />
                <span className="text-teal-200 text-sm font-semibold uppercase tracking-wide">
                  Security &amp; Compliance
                </span>
              </div>
              <h3 className="text-2xl font-bold mb-1">
                HDS certified. GDPR compliant. Built for Europe.
              </h3>
              <p className="text-teal-100 text-sm">
                All patient data stays on French HDS-certified infrastructure
                — audit trails and consent tracking included.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 flex-shrink-0">
              {["HDS Certified", "GDPR", "ISO 27001", "HL7 FHIR"].map(
                (badge) => (
                  <span
                    key={badge}
                    className="px-3 py-1.5 rounded-lg bg-white/20 text-white text-sm font-medium"
                  >
                    {badge}
                  </span>
                )
              )}
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 bg-gradient-to-br from-teal-600 to-cyan-600">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 text-center">
          <div className="max-w-3xl mx-auto space-y-8">
            <h2 className="text-4xl text-white">
              Ready to modernise your pharmacy?
            </h2>
            <p className="text-xl text-teal-50">
              Join 3,200+ pharmacies already using Mediloop. Book a free
              30-minute demo and see the platform live.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
              <Button
                className="bg-white text-teal-600 hover:bg-gray-100 px-10 py-6 text-lg rounded-xl shadow-xl"
                onClick={() => {
                  window.location.href = "#/become-partner/apply";
                }}
              >
                Request a free demo
                <ArrowRight className="ml-2 w-5 h-5" />
              </Button>
              <Button
                variant="outline"
                className="border-2 border-white bg-white/10 text-white hover:bg-white hover:text-teal-600 px-10 py-6 text-lg rounded-xl backdrop-blur-sm"
                onClick={() => {
                  window.location.href = "#/become-partner";
                }}
              >
                View partnership models
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
