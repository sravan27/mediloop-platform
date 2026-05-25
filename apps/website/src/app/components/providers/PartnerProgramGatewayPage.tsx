import {
  Handshake,
  CheckCircle,
  ArrowRight,
  BadgeCheck,
  Users,
  Zap,
  TrendingUp,
  Star,
  Globe,
  BarChart3,
  DollarSign,
  HeadphonesIcon,
  Rocket,
  Gift,
} from "lucide-react";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import { ImageWithFallback } from "../figma/ImageWithFallback";
import { buildSupplierPortalLoginUrl } from "../../../lib/navigation/providerNav";

const DASHBOARD_URL = import.meta.env.VITE_DASHBOARD_URL || "http://localhost:3000";

const steps = [
  {
    number: 1,
    icon: <BadgeCheck className="w-8 h-8" />,
    title: "Apply online in 10 minutes",
    description:
      "Complete our partner application with basic details about your company, products, and goals. No commitment required — our team reviews every application within 3 business days.",
    image:
      "https://images.unsplash.com/photo-1450101499163-c8848c66ca85?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080",
  },
  {
    number: 2,
    icon: <Users className="w-8 h-8" />,
    title: "Onboard with your dedicated specialist",
    description:
      "A partner specialist walks you through the portal, API documentation, and helps you plan your first product uploads. Most partners go from approval to live catalogue in under a week.",
    image:
      "https://images.unsplash.com/photo-1573496799652-408c2ac9fe98?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080",
  },
  {
    number: 3,
    icon: <Zap className="w-8 h-8" />,
    title: "Go live and start earning",
    description:
      "Upload your catalogue via our API or CSV import. Products are reviewed and published to the Mediloop marketplace within 48 hours — instantly visible to thousands of health-conscious shoppers.",
    image:
      "https://images.unsplash.com/photo-1487017159836-4e23ece2e4cf?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080",
  },
  {
    number: 4,
    icon: <TrendingUp className="w-8 h-8" />,
    title: "Grow your tier automatically",
    description:
      "Hit volume milestones and your tier upgrades automatically — better commission rates, priority placement, co-marketing budget, and a dedicated account manager, all without any paperwork.",
    image:
      "https://images.unsplash.com/photo-1551288049-bebda4e38f71?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080",
  },
];

const tiers = [
  {
    name: "Associate",
    requirements: "Free to join",
    badge: "bg-slate-100 text-slate-600",
    color: "from-slate-400 to-slate-500",
    border: "border-slate-200",
    benefits: [
      "Partner portal access",
      "Up to 50 product listings",
      "Standard commission rate",
      "Community forum",
    ],
  },
  {
    name: "Silver",
    requirements: "6 months + €10k GMV",
    badge: "bg-gray-200 text-gray-700",
    color: "from-gray-400 to-gray-600",
    border: "border-gray-300",
    benefits: [
      "All Associate benefits",
      "Unlimited listings",
      "Reduced commission tier",
      "Named account manager",
      "Co-marketing access",
    ],
  },
  {
    name: "Gold",
    requirements: "12 months + €50k GMV",
    badge: "bg-yellow-100 text-yellow-700",
    color: "from-yellow-500 to-amber-500",
    border: "border-yellow-200",
    highlight: true,
    benefits: [
      "All Silver benefits",
      "Priority marketplace placement",
      "Quarterly business reviews",
      "Joint press releases",
      "Training & certification",
      "Preferential payment terms",
    ],
  },
  {
    name: "Platinum",
    requirements: "By invitation — €200k+ GMV",
    badge: "bg-violet-100 text-violet-700",
    color: "from-violet-500 to-purple-600",
    border: "border-violet-200",
    benefits: [
      "All Gold benefits",
      "White-label options",
      "Dedicated integration engineer",
      "Executive sponsor relationship",
      "Revenue-sharing arrangements",
      "Custom SLA & uptime",
    ],
  },
];

const programBenefits = [
  {
    icon: <Globe className="w-6 h-6" />,
    title: "Pan-European reach",
    description:
      "Tap into Mediloop's user base across France, Luxembourg, Belgium, Germany, and beyond without building your own distribution.",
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
    icon: <Gift className="w-6 h-6" />,
    title: "Compliance handled for you",
    description:
      "Sell through a platform that already carries HDS certification and GDPR compliance — reducing your regulatory burden significantly.",
  },
];

export function PartnerProgramGatewayPage() {
  const supplierLoginUrl = buildSupplierPortalLoginUrl(DASHBOARD_URL);

  return (
    <div className="bg-white">
      {/* Hero Section */}
      <section className="relative bg-gradient-to-br from-purple-50 via-pink-50 to-violet-50 overflow-hidden py-20 sm:py-32">
        <div className="absolute inset-0 bg-grid-pattern opacity-5 pointer-events-none" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div className="space-y-8">
              <div className="inline-flex items-center justify-center w-20 h-20 rounded-3xl bg-gradient-to-br from-purple-500 to-pink-500 text-white shadow-lg">
                <Handshake className="w-10 h-10" />
              </div>
              <div className="space-y-6">
                <h1 className="text-5xl sm:text-6xl lg:text-7xl">
                  <span className="block text-gray-900">Grow together</span>
                  <span className="block text-transparent bg-clip-text bg-gradient-to-r from-purple-600 to-pink-600">
                    with Mediloop Partners
                  </span>
                </h1>
                <p className="text-xl text-gray-600 max-w-xl leading-relaxed">
                  A structured programme that rewards growth. From your first
                  listing to an exclusive Platinum partnership — unlock better
                  rates, co-marketing support, and strategic alignment as you
                  scale.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-4">
                <Button
                  size="lg"
                  className="bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white px-8 py-6 rounded-xl group"
                  onClick={() => {
                    window.location.href = "#/become-partner/apply";
                  }}
                >
                  Apply now — free to join
                  <ArrowRight className="w-5 h-5 ml-2 group-hover:translate-x-1 transition-transform" />
                </Button>
                <Button
                  variant="outline"
                  size="lg"
                  className="border-2 border-purple-600 text-purple-600 hover:bg-purple-50 px-8 py-6 rounded-xl"
                  onClick={() => {
                    window.location.href = supplierLoginUrl;
                  }}
                >
                  Existing partner sign-in
                </Button>
              </div>
              {/* Trust Stats */}
              <div className="grid grid-cols-3 gap-6 pt-8 border-t border-gray-200">
                <div>
                  <div className="text-3xl text-purple-600">500+</div>
                  <div className="text-sm text-gray-600">Active partners</div>
                </div>
                <div>
                  <div className="text-3xl text-purple-600">€10M+</div>
                  <div className="text-sm text-gray-600">Partner GMV</div>
                </div>
                <div>
                  <div className="text-3xl text-purple-600">4</div>
                  <div className="text-sm text-gray-600">Programme tiers</div>
                </div>
              </div>
            </div>
            <div className="relative">
              <div className="relative rounded-3xl overflow-hidden shadow-2xl">
                <ImageWithFallback
                  src="https://images.unsplash.com/photo-1521791136064-7986c2920216?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080"
                  alt="Business partnership"
                  className="w-full h-auto"
                />
              </div>
              <div className="absolute -top-6 -right-6 bg-white p-4 rounded-2xl shadow-xl hidden lg:block">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-yellow-100 flex items-center justify-center">
                    <Star className="w-6 h-6 text-yellow-500" />
                  </div>
                  <div>
                    <div className="text-sm text-gray-900">Gold Partner</div>
                    <div className="text-xs text-gray-500">Unlocked automatically</div>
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
              From application to first sale in days
            </h2>
            <p className="text-xl text-gray-600">
              A streamlined process designed to get you earning as quickly as
              possible.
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
                      <span className="text-2xl bg-gradient-to-r from-purple-600 to-pink-600 bg-clip-text text-transparent">
                        {step.number}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex-1 space-y-6">
                  <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-purple-500 to-pink-500 text-white shadow-lg">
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

      {/* Tiers Section */}
      <section className="py-20 bg-gradient-to-br from-gray-50 to-purple-50">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-4xl text-gray-900 mb-4">
              Four tiers, one clear path upward
            </h2>
            <p className="text-xl text-gray-600">
              Progress is automatic — hit the milestones and your benefits
              upgrade without any paperwork.
            </p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {tiers.map((tier, i) => (
              <Card
                key={i}
                className={`p-8 border-2 ${tier.border} ${
                  tier.highlight
                    ? "shadow-2xl ring-2 ring-yellow-200 relative"
                    : "shadow-md"
                }`}
              >
                {tier.highlight && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <span className="inline-flex items-center gap-1 px-3 py-1 bg-yellow-500 text-white text-xs font-bold rounded-full shadow">
                      <Star className="w-3 h-3" /> Most achieved
                    </span>
                  </div>
                )}
                <div
                  className={`w-12 h-12 rounded-xl bg-gradient-to-br ${
                    tier.color
                  } flex items-center justify-center mb-4 shadow-sm`}
                >
                  <Handshake className="w-6 h-6 text-white" />
                </div>
                <span
                  className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold mb-2 ${
                    tier.badge
                  }`}
                >
                  {tier.name}
                </span>
                <p className="text-xs text-gray-500 mb-4">{tier.requirements}</p>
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

      {/* Benefits Section */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl text-gray-900 mb-4">
              Why partners choose Mediloop
            </h2>
            <p className="text-lg text-gray-600">
              More than a marketplace — a growth engine backed by a team
              invested in your success.
            </p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8 max-w-6xl mx-auto">
            {programBenefits.map((benefit, i) => (
              <Card key={i} className="p-6 bg-white border-0 shadow-lg hover:shadow-xl transition-shadow">
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-gradient-to-br from-purple-100 to-pink-100 text-purple-600 mb-4">
                  {benefit.icon}
                </div>
                <h3 className="text-xl text-gray-900 mb-2">{benefit.title}</h3>
                <p className="text-gray-600 text-sm leading-relaxed">{benefit.description}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 bg-gradient-to-br from-purple-600 to-pink-600">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 text-center">
          <div className="max-w-3xl mx-auto space-y-8">
            <h2 className="text-4xl text-white">
              Ready to become a Mediloop partner?
            </h2>
            <p className="text-xl text-purple-100">
              Join 500+ health and wellness brands already growing with
              Mediloop. Application takes less than 10 minutes.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
              <Button
                className="bg-white text-purple-600 hover:bg-gray-100 px-10 py-6 text-lg rounded-xl shadow-xl"
                onClick={() => {
                  window.location.href = "#/become-partner/apply";
                }}
              >
                Apply now — free to join
                <ArrowRight className="ml-2 w-5 h-5" />
              </Button>
              <Button
                variant="outline"
                className="border-2 border-white bg-white/10 text-white hover:bg-white hover:text-purple-600 px-10 py-6 text-lg rounded-xl backdrop-blur-sm"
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
