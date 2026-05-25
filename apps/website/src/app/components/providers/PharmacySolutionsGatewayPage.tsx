import {
  ArrowRight,
  CheckCircle,
  Pill,
  ClipboardList,
  Users,
  BarChart3,
  ShieldCheck,
  Zap,
  Package,
  Bell,
  RefreshCw,
  Truck,
  HeartPulse,
  LogIn,
  HandshakeIcon,
  Plug,
} from "lucide-react";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import { ImageWithFallback } from "../figma/ImageWithFallback";
import { buildSupplierPortalLoginUrl } from "../../../lib/navigation/providerNav";

const DASHBOARD_URL = import.meta.env.VITE_DASHBOARD_URL || "http://localhost:3000";

const steps = [
  {
    number: 1,
    icon: <Plug className="w-8 h-8" />,
    title: "Connect your pharmacy management system",
    description:
      "Integrate Mediloop with your existing PMS via our plug-and-play API or certified connectors. Most integrations complete in under two hours with zero downtime.",
    image:
      "https://images.unsplash.com/photo-1576091160550-2173dba999ef?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080",
  },
  {
    number: 2,
    icon: <Users className="w-8 h-8" />,
    title: "Onboard your team with guided training",
    description:
      "Our customer-success team provides tailored onboarding sessions, video tutorials, and a hands-on practice mode — so every staff member is confident from day one.",
    image:
      "https://images.unsplash.com/photo-1551601651-2a8555f1a136?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080",
  },
  {
    number: 3,
    icon: <Zap className="w-8 h-8" />,
    title: "Go live in under a week",
    description:
      "Start receiving digital prescriptions, managing stock, and engaging patients — typically within five business days of signing up.",
    image:
      "https://images.unsplash.com/photo-1587854692152-cbe660dbde88?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080",
  },
  {
    number: 4,
    icon: <BarChart3 className="w-8 h-8" />,
    title: "Grow with data-driven insights",
    description:
      "Use analytics to expand your product range, run targeted patient campaigns, and increase dispensing volume month over month.",
    image:
      "https://images.unsplash.com/photo-1551288049-bebda4e38f71?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080",
  },
];

const features = [
  {
    icon: <ClipboardList className="w-6 h-6" />,
    title: "Prescription Management",
    description:
      "Receive, validate and fulfill e-prescriptions directly from physicians in real time — no faxes, no manual re-entry.",
  },
  {
    icon: <Package className="w-6 h-6" />,
    title: "Smart Inventory Control",
    description:
      "Automated stock tracking with low-supply alerts, supplier reorders, and expiry monitoring all in one dashboard.",
  },
  {
    icon: <Users className="w-6 h-6" />,
    title: "Patient Profiles & History",
    description:
      "Access complete medication histories, allergy flags, and chronic-condition notes to deliver safer, personalised care.",
  },
  {
    icon: <RefreshCw className="w-6 h-6" />,
    title: "Refill Automation",
    description:
      "Proactive refill reminders and one-click renewal requests sent directly to prescribing physicians on behalf of patients.",
  },
  {
    icon: <Truck className="w-6 h-6" />,
    title: "Click & Collect / Delivery",
    description:
      "Offer in-store pickup or last-mile home delivery powered by Mediloop's logistics network.",
  },
  {
    icon: <BarChart3 className="w-6 h-6" />,
    title: "Revenue & Sales Analytics",
    description:
      "Track dispensing performance, best-selling categories, and margin analysis with exportable monthly reports.",
  },
  {
    icon: <Bell className="w-6 h-6" />,
    title: "Patient Notifications",
    description:
      "Automated SMS and push notifications for prescription readiness, refill due dates, and promotional campaigns.",
  },
  {
    icon: <ShieldCheck className="w-6 h-6" />,
    title: "Regulatory Compliance",
    description:
      "Built-in HDS hosting, GDPR-compliant data handling, and audit trails that satisfy European pharmacy regulations.",
  },
];

export function PharmacySolutionsGatewayPage() {
  const supplierLoginUrl = buildSupplierPortalLoginUrl(DASHBOARD_URL);

  return (
    <div className="bg-white">
      {/* Hero */}
      <section className="relative bg-gradient-to-br from-teal-50 via-cyan-50 to-blue-50 overflow-hidden py-20 sm:py-32">
        <div className="absolute inset-0 bg-grid-pattern opacity-5 pointer-events-none" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div className="space-y-8">
              <div className="inline-flex items-center justify-center w-20 h-20 rounded-3xl bg-gradient-to-br from-teal-500 to-cyan-500 text-white shadow-lg">
                <Pill className="w-10 h-10" />
              </div>
              <div className="space-y-6">
                <h1 className="text-5xl sm:text-6xl lg:text-7xl">
                  <span className="block text-gray-900">The platform built</span>
                  <span className="block text-transparent bg-clip-text bg-gradient-to-r from-teal-600 to-cyan-600">
                    for modern pharmacies
                  </span>
                </h1>
                <p className="text-xl text-gray-600 max-w-xl leading-relaxed">
                  From digital prescriptions to smart inventory management and patient engagement —
                  Mediloop gives independent and chain pharmacies every tool they need to thrive in
                  the digital health era.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-4">
                <Button
                  size="lg"
                  className="bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-700 hover:to-cyan-700 text-white px-8 py-6 rounded-xl group"
                  onClick={() => { window.location.href = "#/become-partner/apply"; }}
                >
                  Request a free demo
                  <ArrowRight className="w-5 h-5 ml-2 group-hover:translate-x-1 transition-transform" />
                </Button>
                <Button
                  variant="outline"
                  size="lg"
                  className="border-2 border-teal-600 text-teal-600 hover:bg-teal-50 px-8 py-6 rounded-xl"
                  onClick={() => { window.location.href = supplierLoginUrl; }}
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
                  <div className="text-3xl text-teal-600">98%</div>
                  <div className="text-sm text-gray-600">Prescription accuracy</div>
                </div>
                <div>
                  <div className="text-3xl text-teal-600">&lt;30s</div>
                  <div className="text-sm text-gray-600">Avg. fulfilment time</div>
                </div>
              </div>
            </div>
            <div className="relative">
              <div className="relative rounded-3xl overflow-hidden shadow-2xl">
                <ImageWithFallback
                  src="https://images.unsplash.com/photo-1631549916768-4119b2e5f926?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080"
                  alt="Modern pharmacy"
                  className="w-full h-auto object-cover"
                />
              </div>
              <div className="absolute -top-6 -right-6 bg-white p-4 rounded-2xl shadow-xl hidden lg:block">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-teal-100 flex items-center justify-center">
                    <CheckCircle className="w-6 h-6 text-teal-600" />
                  </div>
                  <div>
                    <div className="text-sm text-gray-900">Prescription received</div>
                    <div className="text-xs text-gray-500">Ready in 12 minutes</div>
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
            <h2 className="text-4xl text-gray-900 mb-4">Up and running in days, not months</h2>
            <p className="text-xl text-gray-600">
              Our streamlined onboarding is designed to minimise disruption to your daily operations.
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
                  <p className="text-lg text-gray-600 leading-relaxed">{step.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features grid */}
      <section className="py-24 bg-gradient-to-br from-gray-50 to-teal-50">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-16 max-w-2xl mx-auto">
            <h2 className="text-4xl text-gray-900 mb-4">Everything your pharmacy needs, connected</h2>
            <p className="text-lg text-gray-600">
              One integrated platform replaces the patchwork of disconnected tools most pharmacies rely on today.
            </p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((feature, i) => (
              <Card
                key={i}
                className="p-6 border border-gray-100 hover:border-teal-200 hover:shadow-lg transition-all group bg-white"
              >
                <div className="w-12 h-12 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center mb-4 group-hover:bg-teal-100 transition-colors">
                  {feature.icon}
                </div>
                <h3 className="font-semibold text-gray-900 mb-2">{feature.title}</h3>
                <p className="text-sm text-gray-600 leading-relaxed">{feature.description}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Compliance callout */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="rounded-3xl bg-gradient-to-r from-teal-600 to-cyan-600 p-12 lg:p-16 flex flex-col lg:flex-row items-center gap-10">
            <div className="flex-1 text-white">
              <div className="flex items-center gap-3 mb-4">
                <ShieldCheck className="w-8 h-8 text-teal-200" />
                <span className="text-teal-200 font-semibold uppercase tracking-wide text-sm">Security &amp; Compliance</span>
              </div>
              <h2 className="text-3xl mb-4">Healthcare-grade security, built-in</h2>
              <p className="text-teal-100 text-lg leading-relaxed mb-6">
                Mediloop is hosted on HDS-certified infrastructure and is fully GDPR-compliant.
                All patient data is encrypted at rest and in transit — so you can focus on care, not compliance.
              </p>
              <div className="flex flex-wrap gap-3">
                {["HDS Certified", "GDPR Compliant", "ISO 27001", "HL7 FHIR Ready"].map((badge) => (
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
                <HeartPulse className="w-24 h-24 text-white/70" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-24 bg-gradient-to-br from-teal-600 to-cyan-600">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 text-center">
          <div className="max-w-3xl mx-auto space-y-8">
            <h2 className="text-4xl text-white">Ready to modernise your pharmacy?</h2>
            <p className="text-xl text-teal-50">
              Join thousands of pharmacies already using Mediloop. Book a free 30-minute demo and see the platform in action.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
              <Button
                className="bg-white text-teal-600 hover:bg-gray-100 px-10 py-6 text-lg rounded-xl shadow-xl"
                onClick={() => { window.location.href = "#/become-partner/apply"; }}
              >
                Request a free demo
                <ArrowRight className="ml-2 w-5 h-5" />
              </Button>
              <Button
                variant="outline"
                className="border-2 border-white bg-white/10 text-white hover:bg-white hover:text-teal-600 px-10 py-6 text-lg rounded-xl backdrop-blur-sm"
                onClick={() => { window.location.href = "#/become-partner"; }}
              >
                <HandshakeIcon className="w-5 h-5 mr-2" />
                View partnership models
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
