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
import { ImageWithFallback } from "../figma/ImageWithFallback";
import { buildSupplierPortalLoginUrl } from "../../../lib/navigation/providerNav";

const DASHBOARD_URL = import.meta.env.VITE_DASHBOARD_URL || "http://localhost:3000";

const steps = [
  {
    number: 1,
    icon: <BadgeCheck className="w-8 h-8" />,
    title: "Apply online in under 10 minutes",
    description:
      "Complete our partner application form — tell us about your products, company size, and partnership goals. No commitment required, free to join as Associate.",
    image:
      "https://images.unsplash.com/photo-1486312338219-ce68d2c6f44d?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080",
  },
  {
    number: 2,
    icon: <Users className="w-8 h-8" />,
    title: "Onboarding call with a partner specialist",
    description:
      "A dedicated partner specialist walks you through the portal, API documentation, and helps you plan your first product uploads. Most partners go live within 48 hours.",
    image:
      "https://images.unsplash.com/photo-1600880292203-757bb62b4baf?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080",
  },
  {
    number: 3,
    icon: <Zap className="w-8 h-8" />,
    title: "Go live on the Mediloop marketplace",
    description:
      "Upload your catalogue via API or CSV. Products are reviewed and published to the marketplace within 48 hours — visible to hundreds of thousands of patients and healthcare professionals.",
    image:
      "https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080",
  },
  {
    number: 4,
    icon: <TrendingUp className="w-8 h-8" />,
    title: "Grow your tier and unlock better benefits",
    description:
      "Hit volume milestones and automatically progress from Associate → Silver → Gold → Platinum. Each tier unlocks better commission rates, co-marketing budget, and strategic support.",
    image:
      "https://images.unsplash.com/photo-1551288049-bebda4e38f71?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080",
  },
];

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
      <section className="relative bg-gradient-to-br from-purple-50 via-pink-50 to-rose-50 overflow-hidden py-20 sm:py-32">
        <div className="absolute inset-0 bg-grid-pattern opacity-5 pointer-events-none" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div className="space-y-8">
              <div className="inline-flex items-center justify-center w-20 h-20 rounded-3xl bg-gradient-to-br from-purple-500 to-pink-500 text-white shadow-lg">
                <Handshake className="w-10 h-10" />
              </div>
              <div className="space-y-6">
                <h1 className="text-5xl sm:text-6xl lg:text-7xl">
                  <span className="block text-gray-900">Grow together with</span>
                  <span className="block text-transparent bg-clip-text bg-gradient-to-r from-purple-600 to-pink-600">
                    Mediloop Partners
                  </span>
                </h1>
                <p className="text-xl text-gray-600 max-w-xl leading-relaxed">
                  Join a structured programme that rewards growth. From your first product listing to
                  an exclusive Platinum partnership — unlock better rates, co-marketing support, and
                  strategic alignment as you scale.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-4">
                <Button
                  size="lg"
                  className="bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white px-8 py-6 rounded-xl group"
                  onClick={() => { window.location.href = "#/become-partner/apply"; }}
                >
                  Apply now — free to join
                  <ArrowRight className="w-5 h-5 ml-2 group-hover:translate-x-1 transition-transform" />
                </Button>
                <Button
                  variant="outline"
                  size="lg"
                  className="border-2 border-purple-600 text-purple-600 hover:bg-purple-50 px-8 py-6 rounded-xl"
                  onClick={() => { window.location.href = supplierLoginUrl; }}
                >
                  <LogIn className="w-4 h-4 mr-2" />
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
                  <div className="text-sm text-gray-600">GMV generated</div>
                </div>
                <div>
                  <div className="text-3xl text-purple-600">4</div>
                  <div className="text-sm text-gray-600">Partnership tiers</div>
                </div>
              </div>
            </div>
            <div className="relative">
              <div className="relative rounded-3xl overflow-hidden shadow-2xl">
                <ImageWithFallback
                  src="https://images.unsplash.com/photo-1521737604893-d14cc237f11d?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080"
                  alt="Business partnership"
                  className="w-full h-auto object-cover"
                />
              </div>
              <div className="absolute -top-6 -right-6 bg-white p-4 rounded-2xl shadow-xl hidden lg:block">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-purple-100 flex items-center justify-center">
                    <Star className="w-6 h-6 text-purple-600" />
                  </div>
                  <div>
                    <div className="text-sm text-gray-900">Gold tier unlocked</div>
                    <div className="text-xs text-gray-500">€50k GMV milestone</div>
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
            <h2 className="text-4xl text-gray-900 mb-4">From application to first sale in days</h2>
            <p className="text-xl text-gray-600">
              A straightforward process designed to get you earning as quickly as possible.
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
                  <p className="text-lg text-gray-600 leading-relaxed">{step.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Tier cards */}
      <section className="py-24 bg-gradient-to-br from-gray-50 to-purple-50">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-16 max-w-2xl mx-auto">
            <h2 className="text-4xl text-gray-900 mb-4">Four tiers, one clear path upward</h2>
            <p className="text-lg text-gray-600">
              Progress is automatic — hit the milestones and your benefits upgrade without any paperwork.
            </p>
          </div>
          <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-6">
            {tiers.map((tier, i) => (
              <Card
                key={i}
                className={`p-8 border-2 ${tier.border} ${
                  tier.highlight ? "shadow-2xl ring-2 ring-yellow-200 relative" : "shadow-md"
                } bg-white`}
              >
                {tier.highlight && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <span className="inline-flex items-center gap-1 px-3 py-1 bg-yellow-500 text-white text-xs font-bold rounded-full shadow">
                      <Star className="w-3 h-3" /> Most achieved
                    </span>
                  </div>
                )}
                <div
                  className={`w-12 h-12 rounded-xl bg-gradient-to-br ${tier.color} flex items-center justify-center mb-4 shadow-sm`}
                >
                  <Handshake className="w-6 h-6 text-white" />
                </div>
                <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold mb-2 ${tier.badge}`}>
                  {tier.name}
                </span>
                <p className="text-sm text-gray-500 mb-4">{tier.description}</p>
                <p className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-3">Eligibility</p>
                <p className="text-sm text-gray-700 mb-5 font-medium">{tier.requirements}</p>
                <p className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-3">Benefits</p>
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
      <section className="py-24 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-16 max-w-2xl mx-auto">
            <h2 className="text-4xl text-gray-900 mb-4">Why partners choose Mediloop</h2>
            <p className="text-lg text-gray-600">
              More than a marketplace — a growth engine backed by a team that is invested in your success.
            </p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {programBenefits.map((benefit, i) => (
              <div key={i} className="flex gap-5">
                <div className="w-12 h-12 rounded-xl bg-purple-50 border border-purple-100 text-purple-600 flex items-center justify-center flex-shrink-0 shadow-sm">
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

      {/* FAQ */}
      <section className="py-20 bg-gray-50">
        <div className="max-w-3xl mx-auto px-6 lg:px-8">
          <h2 className="text-3xl text-gray-900 mb-10 text-center">Frequently asked questions</h2>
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
      <section className="py-24 bg-gradient-to-br from-purple-600 to-pink-600">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 text-center">
          <div className="max-w-3xl mx-auto space-y-8">
            <h2 className="text-4xl text-white">Ready to become a Mediloop partner?</h2>
            <p className="text-xl text-purple-100">
              Join hundreds of health and wellness brands already growing with Mediloop.
              Application takes less than 10 minutes.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
              <Button
                className="bg-white text-purple-600 hover:bg-gray-100 px-10 py-6 text-lg rounded-xl shadow-xl"
                onClick={() => { window.location.href = "#/become-partner/apply"; }}
              >
                Apply now — free to join
                <ArrowRight className="ml-2 w-5 h-5" />
              </Button>
              <Button
                variant="outline"
                className="border-2 border-white bg-white/10 text-white hover:bg-white hover:text-purple-600 px-10 py-6 text-lg rounded-xl backdrop-blur-sm"
                onClick={() => { window.location.href = "#/become-partner"; }}
              >
                <Handshake className="w-5 h-5 mr-2" />
                View partnership models
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
