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
} from "lucide-react";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import { useLanguage } from "../../contexts/LanguageContext";
import { buildSupplierPortalLoginUrl } from "../../../lib/navigation/providerNav";

const DASHBOARD_URL = import.meta.env.VITE_DASHBOARD_URL || "http://localhost:3000";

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

const stats = [
  { value: "3 200+", label: "Partner pharmacies across Europe" },
  { value: "98 %", label: "Prescription processing accuracy" },
  { value: "2×", label: "Average revenue uplift within 6 months" },
  { value: "< 30 s", label: "Average prescription fulfilment time" },
];

const steps = [
  {
    number: "01",
    title: "Connect your PMS",
    description:
      "Integrate Mediloop with your existing pharmacy management system via our plug-and-play API or certified connectors.",
  },
  {
    number: "02",
    title: "Onboard your team",
    description:
      "Our customer-success team provides guided onboarding and training sessions tailored to your workflow.",
  },
  {
    number: "03",
    title: "Go live",
    description:
      "Start receiving digital prescriptions, managing stock, and engaging patients — usually within one week.",
  },
  {
    number: "04",
    title: "Grow & optimise",
    description:
      "Use analytics insights to expand your product range, run targeted campaigns, and increase dispensing volume.",
  },
];

export function PharmacySolutionsGatewayPage() {
  const { t } = useLanguage();
  const supplierLoginUrl = buildSupplierPortalLoginUrl(DASHBOARD_URL);

  return (
    <div className="bg-white">
      {/* Hero */}
      <section className="relative bg-gradient-to-br from-teal-50 via-white to-cyan-50 py-24 overflow-hidden">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute -top-32 -right-32 w-[500px] h-[500px] rounded-full bg-teal-100/40 blur-3xl" />
          <div className="absolute -bottom-20 -left-20 w-[400px] h-[400px] rounded-full bg-cyan-100/40 blur-3xl" />
        </div>
        <div className="relative max-w-7xl mx-auto px-6 lg:px-8">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-teal-100 text-teal-700 text-sm font-semibold mb-6 uppercase tracking-wide">
              <Pill className="w-4 h-4" />
              For Pharmacies
            </div>
            <h1 className="text-5xl font-bold text-gray-900 leading-tight mb-6">
              The all-in-one platform built{" "}
              <span className="text-teal-600">for modern pharmacies</span>
            </h1>
            <p className="text-xl text-gray-600 mb-10 leading-relaxed">
              From digital prescriptions to smart inventory management and
              patient engagement — Mediloop gives independent and chain
              pharmacies every tool they need to thrive in the digital health
              era.
            </p>
            <div className="flex flex-col sm:flex-row gap-4">
              <Button
                className="bg-teal-600 hover:bg-teal-700 text-white px-8 py-6 text-base rounded-xl shadow-lg"
                onClick={() => {
                  window.location.href = "#/become-partner/apply";
                }}
              >
                Request a demo
                <ArrowRight className="ml-2 w-5 h-5" />
              </Button>
              <Button
                variant="outline"
                className="border-2 border-teal-200 text-teal-700 hover:bg-teal-50 px-8 py-6 text-base rounded-xl"
                onClick={() => {
                  window.location.href = supplierLoginUrl;
                }}
              >
                <LogIn className="w-4 h-4 mr-2" />
                Partner sign-in
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Stats bar */}
      <section className="bg-teal-600 py-12">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-8 text-center">
            {stats.map((stat, i) => (
              <div key={i}>
                <p className="text-3xl font-bold text-white mb-1">{stat.value}</p>
                <p className="text-teal-100 text-sm">{stat.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features grid */}
      <section className="py-24 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-16 max-w-2xl mx-auto">
            <h2 className="text-4xl font-bold text-gray-900 mb-4">
              Everything your pharmacy needs, connected
            </h2>
            <p className="text-lg text-gray-600">
              One integrated platform replaces the patchwork of disconnected
              tools most pharmacies rely on today.
            </p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((feature, i) => (
              <Card
                key={i}
                className="p-6 border border-gray-100 hover:border-teal-200 hover:shadow-lg transition-all group"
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

      {/* How it works */}
      <section className="py-24 bg-gradient-to-br from-gray-50 to-teal-50">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-16 max-w-2xl mx-auto">
            <h2 className="text-4xl font-bold text-gray-900 mb-4">
              Up and running in days, not months
            </h2>
            <p className="text-lg text-gray-600">
              Our streamlined onboarding process is designed to minimise
              disruption to your daily operations.
            </p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8">
            {steps.map((step, i) => (
              <div key={i} className="relative">
                {i < steps.length - 1 && (
                  <div className="hidden lg:block absolute top-8 left-full w-full h-0.5 bg-teal-200 z-0 -translate-x-4" />
                )}
                <div className="relative z-10">
                  <div className="w-16 h-16 rounded-2xl bg-white border-2 border-teal-200 flex items-center justify-center mb-4 shadow-sm">
                    <span className="text-xl font-bold text-teal-600">{step.number}</span>
                  </div>
                  <h3 className="font-semibold text-gray-900 mb-2">{step.title}</h3>
                  <p className="text-sm text-gray-600 leading-relaxed">{step.description}</p>
                </div>
              </div>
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
                <span className="text-teal-200 font-semibold uppercase tracking-wide text-sm">
                  Security & Compliance
                </span>
              </div>
              <h2 className="text-3xl font-bold mb-4">
                Healthcare-grade security, built-in
              </h2>
              <p className="text-teal-100 text-lg leading-relaxed mb-6">
                Mediloop is hosted on HDS-certified infrastructure (French Hébergeur
                de Données de Santé) and is fully GDPR-compliant. All patient data
                is encrypted at rest and in transit — so you can focus on care, not
                compliance.
              </p>
              <div className="flex flex-wrap gap-3">
                {["HDS Certified", "GDPR Compliant", "ISO 27001", "HL7 FHIR Ready"].map(
                  (badge) => (
                    <span
                      key={badge}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 text-white text-sm font-medium"
                    >
                      <CheckCircle className="w-3.5 h-3.5" />
                      {badge}
                    </span>
                  )
                )}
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
      <section className="py-24 bg-gradient-to-br from-teal-50 to-cyan-50">
        <div className="max-w-4xl mx-auto px-6 lg:px-8 text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-teal-100 text-teal-600 mb-6">
            <Zap className="w-8 h-8" />
          </div>
          <h2 className="text-4xl font-bold text-gray-900 mb-4">
            Ready to modernise your pharmacy?
          </h2>
          <p className="text-xl text-gray-600 mb-10">
            Join thousands of pharmacies already using Mediloop. Book a free
            30-minute demo and see the platform in action.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Button
              className="bg-teal-600 hover:bg-teal-700 text-white px-10 py-6 text-lg rounded-xl shadow-xl"
              onClick={() => {
                window.location.href = "#/become-partner/apply";
              }}
            >
              Request a free demo
              <ArrowRight className="ml-2 w-5 h-5" />
            </Button>
            <Button
              variant="outline"
              className="border-2 border-teal-200 text-teal-700 hover:bg-teal-50 px-10 py-6 text-lg rounded-xl"
              onClick={() => {
                window.location.href = "#/become-partner";
              }}
            >
              <HandshakeIcon className="w-5 h-5 mr-2" />
              View partnership models
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
