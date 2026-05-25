import {
  ArrowRight,
  CheckCircle,
  Handshake,
  Star,
  TrendingUp,
  Users,
  Globe,
  Zap,
  BadgeCheck,
  DollarSign,
  BarChart3,
  HeadphonesIcon,
  Rocket,
  Shield,
  Gift,
  LogIn,
} from "lucide-react";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import { buildSupplierPortalLoginUrl } from "../../../lib/navigation/providerNav";

const DASHBOARD_URL = import.meta.env.VITE_DASHBOARD_URL || "http://localhost:3000";

const tiers = [
  {
    name: "Associate",
    description: "New to the Mediloop ecosystem",
    color: "from-slate-400 to-slate-500",
    border: "border-slate-200",
    badge: "bg-slate-100 text-slate-600",
    requirements: "Application + onboarding call",
    benefits: [
      "Access to partner portal",
      "Product listing (up to 50 SKUs)",
      "Standard commission rate",
      "Community forum access",
      "Monthly newsletter & market data",
    ],
  },
  {
    name: "Silver",
    description: "Established partners with proven track record",
    color: "from-slate-400 to-slate-600",
    border: "border-slate-300",
    badge: "bg-slate-200 text-slate-700",
    requirements: "6 months active + €10k GMV",
    benefits: [
      "All Associate benefits",
      "Unlimited product listings",
      "Reduced commission tier",
      "Dedicated account manager",
      "Co-marketing opportunities",
      "Early access to new features",
    ],
  },
  {
    name: "Gold",
    description: "High-volume partners with strategic alignment",
    color: "from-yellow-500 to-amber-500",
    border: "border-yellow-200",
    badge: "bg-yellow-100 text-yellow-700",
    requirements: "12 months active + €50k GMV",
    highlight: true,
    benefits: [
      "All Silver benefits",
      "Priority placement in marketplace",
      "Custom API rate limits",
      "Quarterly business reviews",
      "Joint press releases",
      "Training & certification programme",
      "Preferential payment terms",
    ],
  },
  {
    name: "Platinum",
    description: "Strategic enterprise partnerships",
    color: "from-violet-500 to-purple-600",
    border: "border-violet-200",
    badge: "bg-violet-100 text-violet-700",
    requirements: "By invitation — €200k+ GMV",
    benefits: [
      "All Gold benefits",
      "White-label options",
      "Dedicated integration engineer",
      "Executive sponsor relationship",
      "Revenue-sharing arrangements",
      "Custom SLA & uptime guarantees",
      "Co-development roadmap influence",
    ],
  },
];

const programBenefits = [
  {
    icon: <Globe className="w-6 h-6" />,
    title: "Pan-European reach",
    description:
      "Tap into Mediloop's user base across France, Luxembourg, Belgium, Germany, and beyond — without building your own distribution.",
  },
  {
    icon: <BarChart3 className="w-6 h-6" />,
    title: "Real-time analytics",
    description:
      "Track sales, conversions, and customer trends through a dedicated partner analytics dashboard updated every 15 minutes.",
  },
  {
    icon: <DollarSign className="w-6 h-6" />,
    title: "Transparent revenue share",
    description:
      "Clear, volume-based commission tiers with automated monthly payouts — no hidden fees, no surprises.",
  },
  {
    icon: <HeadphonesIcon className="w-6 h-6" />,
    title: "Dedicated partner support",
    description:
      "Silver and above get a named account manager. Gold and Platinum enjoy a direct line to the product and technical teams.",
  },
  {
    icon: <Rocket className="w-6 h-6" />,
    title: "Go-to-market support",
    description:
      "Co-branded campaigns, featured placements, social media amplification, and inclusion in Mediloop's healthcare professional newsletters.",
  },
  {
    icon: <Shield className="w-6 h-6" />,
    title: "Compliance handled for you",
    description:
      "Sell through a platform that already carries HDS certification and GDPR compliance — reducing your regulatory burden significantly.",
  },
];

const steps = [
  {
    icon: <BadgeCheck className="w-6 h-6" />,
    title: "Apply online",
    description:
      "Complete our partner application in under 10 minutes. Tell us about your products, company size, and partnership goals.",
  },
  {
    icon: <Users className="w-6 h-6" />,
    title: "Onboarding call",
    description:
      "A partner specialist walks you through the portal, API documentation, and helps you plan your first product uploads.",
  },
  {
    icon: <Zap className="w-6 h-6" />,
    title: "Go live",
    description:
      "Upload your catalogue via API or CSV. Products are reviewed and published to the marketplace within 48 hours.",
  },
  {
    icon: <TrendingUp className="w-6 h-6" />,
    title: "Grow your tier",
    description:
      "Hit volume milestones and unlock higher tiers, better rates, and co-marketing budget automatically.",
  },
];

const faqs = [
  {
    q: "Is there a cost to join the partner programme?",
    a: "No. Joining as an Associate partner is free. Mediloop earns a commission only when your products sell.",
  },
  {
    q: "How long does the application review take?",
    a: "Most applications are reviewed within 3 business days. You will receive a decision by email along with next steps.",
  },
  {
    q: "Can I partner if I am not based in France?",
    a: "Yes. We welcome partners across the EU and EEA. Products must comply with applicable regulations for the markets where they are listed.",
  },
  {
    q: "What happens if I am already selling on other marketplaces?",
    a: "No exclusivity is required at Associate or Silver tier. Gold and Platinum arrangements may include preferred-partner agreements negotiated individually.",
  },
];

export function PartnerProgramGatewayPage() {
  const supplierLoginUrl = buildSupplierPortalLoginUrl(DASHBOARD_URL);

  return (
    <div className="bg-white">
      {/* Hero */}
      <section className="relative bg-gradient-to-br from-purple-50 via-white to-pink-50 py-24 overflow-hidden">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute -top-40 right-0 w-[600px] h-[600px] rounded-full bg-purple-100/50 blur-3xl" />
          <div className="absolute bottom-0 -left-20 w-[400px] h-[400px] rounded-full bg-pink-100/50 blur-3xl" />
        </div>
        <div className="relative max-w-7xl mx-auto px-6 lg:px-8">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-purple-100 text-purple-700 text-sm font-semibold mb-6 uppercase tracking-wide">
              <Handshake className="w-4 h-4" />
              Partner Programme
            </div>
            <h1 className="text-5xl font-bold text-gray-900 leading-tight mb-6">
              Grow together with{" "}
              <span className="bg-gradient-to-r from-purple-600 to-pink-600 bg-clip-text text-transparent">
                Mediloop Partners
              </span>
            </h1>
            <p className="text-xl text-gray-600 mb-10 leading-relaxed">
              Join a structured programme that rewards growth. From your first
              product listing to an exclusive Platinum partnership — unlock
              better rates, co-marketing support, and strategic alignment as
              you scale.
            </p>
            <div className="flex flex-col sm:flex-row gap-4">
              <Button
                className="bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white px-8 py-6 text-base rounded-xl shadow-lg"
                onClick={() => {
                  window.location.href = "#/become-partner/apply";
                }}
              >
                Apply now — it is free
                <ArrowRight className="ml-2 w-5 h-5" />
              </Button>
              <Button
                variant="outline"
                className="border-2 border-purple-200 text-purple-700 hover:bg-purple-50 px-8 py-6 text-base rounded-xl"
                onClick={() => {
                  window.location.href = supplierLoginUrl;
                }}
              >
                <LogIn className="w-4 h-4 mr-2" />
                Existing partner sign-in
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Tier overview */}
      <section className="py-24 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-16 max-w-2xl mx-auto">
            <h2 className="text-4xl font-bold text-gray-900 mb-4">
              Four tiers, one clear path upward
            </h2>
            <p className="text-lg text-gray-600">
              Progress is automatic — hit the milestones and your benefits
              upgrade without any paperwork.
            </p>
          </div>
          <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-6">
            {tiers.map((tier, i) => (
              <Card
                key={i}
                className={`p-8 border-2 ${tier.border} ${tier.highlight ? "shadow-2xl ring-2 ring-yellow-200 relative" : "shadow-md"}`}
              >
                {tier.highlight && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <span className="inline-flex items-center gap-1 px-3 py-1 bg-yellow-500 text-white text-xs font-bold rounded-full shadow">
                      <Star className="w-3 h-3" /> Most achieved
                    </span>
                  </div>
                )}
                <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${tier.color} flex items-center justify-center mb-4 shadow-sm`}>
                  <Handshake className="w-6 h-6 text-white" />
                </div>
                <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold mb-2 ${tier.badge}`}>
                  {tier.name}
                </span>
                <p className="text-sm text-gray-500 mb-4">{tier.description}</p>
                <p className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-3">
                  Eligibility
                </p>
                <p className="text-sm text-gray-700 mb-5 font-medium">{tier.requirements}</p>
                <p className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-3">
                  Benefits
                </p>
                <ul className="space-y-2">
                  {tier.benefits.map((b, j) => (
                    <li key={j} className="flex items-start gap-2 text-sm text-gray-700">
                      <CheckCircle className="w-4 h-4 text-purple-500 flex-shrink-0 mt-0.5" />
                      {b}
                    </li>
                  ))}
                </ul>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Programme benefits */}
      <section className="py-24 bg-gradient-to-br from-gray-50 to-purple-50">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-16 max-w-2xl mx-auto">
            <h2 className="text-4xl font-bold text-gray-900 mb-4">
              Why partners choose Mediloop
            </h2>
            <p className="text-lg text-gray-600">
              More than a marketplace — a growth engine backed by a team that
              is invested in your success.
            </p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {programBenefits.map((benefit, i) => (
              <div key={i} className="flex gap-5">
                <div className="w-12 h-12 rounded-xl bg-white border border-purple-100 text-purple-600 flex items-center justify-center flex-shrink-0 shadow-sm">
                  {benefit.icon}
                </div>
                <div>
                  <h3 className="font-semibold text-gray-900 mb-1">{benefit.title}</h3>
                  <p className="text-sm text-gray-600 leading-relaxed">{benefit.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How to join */}
      <section className="py-24 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-16 max-w-2xl mx-auto">
            <h2 className="text-4xl font-bold text-gray-900 mb-4">
              From application to first sale in days
            </h2>
            <p className="text-lg text-gray-600">
              A straightforward process designed to get you earning as quickly
              as possible.
            </p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8">
            {steps.map((step, i) => (
              <div key={i} className="relative text-center">
                {i < steps.length - 1 && (
                  <div className="hidden lg:block absolute top-7 left-full w-full h-0.5 bg-purple-100 z-0 -translate-x-6" />
                )}
                <div className="relative z-10">
                  <div className="w-14 h-14 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center mx-auto mb-4 border-2 border-purple-100">
                    {step.icon}
                  </div>
                  <div className="text-xs font-bold text-purple-400 uppercase tracking-wider mb-1">
                    Step {i + 1}
                  </div>
                  <h3 className="font-semibold text-gray-900 mb-2">{step.title}</h3>
                  <p className="text-sm text-gray-600 leading-relaxed">{step.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="py-20 bg-gray-50">
        <div className="max-w-3xl mx-auto px-6 lg:px-8">
          <h2 className="text-3xl font-bold text-gray-900 mb-10 text-center">
            Frequently asked questions
          </h2>
          <div className="space-y-6">
            {faqs.map((faq, i) => (
              <div key={i} className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
                <h3 className="font-semibold text-gray-900 mb-2 flex items-start gap-2">
                  <Gift className="w-5 h-5 text-purple-500 flex-shrink-0 mt-0.5" />
                  {faq.q}
                </h3>
                <p className="text-gray-600 text-sm leading-relaxed pl-7">{faq.a}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-24 bg-gradient-to-r from-purple-600 to-pink-600">
        <div className="max-w-4xl mx-auto px-6 lg:px-8 text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-white/20 text-white mb-6">
            <Rocket className="w-8 h-8" />
          </div>
          <h2 className="text-4xl font-bold text-white mb-4">
            Ready to become a Mediloop partner?
          </h2>
          <p className="text-xl text-purple-100 mb-10">
            Join hundreds of health and wellness brands already growing with
            Mediloop. Application takes less than 10 minutes.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Button
              className="bg-white text-purple-600 hover:bg-purple-50 px-10 py-6 text-lg rounded-xl shadow-xl font-semibold"
              onClick={() => {
                window.location.href = "#/become-partner/apply";
              }}
            >
              Apply now — free to join
              <ArrowRight className="ml-2 w-5 h-5" />
            </Button>
            <Button
              variant="outline"
              className="border-2 border-white/40 text-white hover:bg-white/10 px-10 py-6 text-lg rounded-xl"
              onClick={() => {
                window.location.href = "#/become-partner";
              }}
            >
              <Handshake className="w-5 h-5 mr-2" />
              View partnership models
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
