import {
  ArrowRight,
  CheckCircle,
  Building2,
  Stethoscope,
  Activity,
  ShieldCheck,
  Users,
  BarChart3,
  Calendar,
  Video,
  FileText,
  Globe,
  Lock,
  Zap,
  BadgeCheck,
} from "lucide-react";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import { buildSupplierPortalLoginUrl } from "../../../lib/navigation/providerNav";

const DASHBOARD_URL = import.meta.env.VITE_DASHBOARD_URL || "http://localhost:3000";

const capabilities = [
  {
    icon: <Video className="w-6 h-6" />,
    title: "Teleconsultation Suite",
    description:
      "HD video consultations with integrated e-prescribing, session recording, and post-visit summaries — all in a single workflow.",
  },
  {
    icon: <Calendar className="w-6 h-6" />,
    title: "Smart Scheduling",
    description:
      "AI-assisted appointment booking that reduces no-shows, optimises physician calendars, and sends automated patient reminders.",
  },
  {
    icon: <FileText className="w-6 h-6" />,
    title: "Electronic Health Records",
    description:
      "HL7 FHIR-compatible EHR integration with structured clinical notes, diagnosis coding (ICD-11), and one-click referrals.",
  },
  {
    icon: <Activity className="w-6 h-6" />,
    title: "Patient Monitoring",
    description:
      "Connect IoT devices and wearables to track vitals, medication adherence, and chronic-condition trends in real time.",
  },
  {
    icon: <Users className="w-6 h-6" />,
    title: "Multi-Practitioner Workflows",
    description:
      "Role-based access for physicians, nurses, coordinators, and admin staff — each seeing exactly what they need.",
  },
  {
    icon: <BarChart3 className="w-6 h-6" />,
    title: "Clinical Analytics",
    description:
      "Population health dashboards, readmission risk scores, and outcome tracking to drive evidence-based operational decisions.",
  },
  {
    icon: <Globe className="w-6 h-6" />,
    title: "Patient Portal",
    description:
      "A branded self-service portal where patients access records, request refills, book appointments, and message their care team.",
  },
  {
    icon: <Lock className="w-6 h-6" />,
    title: "HDS & GDPR Compliance",
    description:
      "Hosted on French HDS-certified cloud infrastructure with full audit trails, consent management, and GDPR data-processing agreements.",
  },
];

const stats = [
  { value: "450+", label: "Clinics & hospitals connected" },
  { value: "40 %", label: "Reduction in administrative overhead" },
  { value: "92 %", label: "Patient satisfaction score" },
  { value: "< 4 wk", label: "Average go-live time" },
];

const integrations = [
  "HL7 FHIR R4",
  "ICD-11 Coding",
  "SNOMED CT",
  "DMP (Dossier Médical Partagé)",
  "CPAM / Sesam-Vitale",
  "Microsoft Teams",
  "Google Workspace",
  "Stripe Billing",
];

const plans = [
  {
    name: "Clinic",
    description: "For independent practices and small clinics",
    features: [
      "Up to 10 practitioners",
      "Teleconsultation suite",
      "Appointment scheduling",
      "Basic EHR integration",
      "Patient portal",
      "Email & chat support",
    ],
    accent: "border-teal-200",
    badgeColor: "bg-teal-100 text-teal-700",
    btnClass: "bg-teal-600 hover:bg-teal-700 text-white",
    highlight: false,
  },
  {
    name: "Hospital",
    description: "For multi-department hospitals and health networks",
    features: [
      "Unlimited practitioners",
      "All Clinic features",
      "Multi-site management",
      "Advanced clinical analytics",
      "Custom EHR connectors",
      "Dedicated success manager",
      "SLA-backed uptime",
    ],
    accent: "border-violet-300",
    badgeColor: "bg-violet-100 text-violet-700",
    btnClass: "bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 text-white",
    highlight: true,
  },
];

export function ClinicsHospitalsGatewayPage() {
  const supplierLoginUrl = buildSupplierPortalLoginUrl(DASHBOARD_URL);

  return (
    <div className="bg-white">
      {/* Hero */}
      <section className="relative bg-gradient-to-br from-slate-900 via-violet-950 to-slate-900 py-28 overflow-hidden">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[400px] rounded-full bg-violet-600/20 blur-3xl" />
        </div>
        <div className="relative max-w-7xl mx-auto px-6 lg:px-8">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/10 text-violet-300 text-sm font-semibold mb-6 uppercase tracking-wide border border-white/10">
              <Building2 className="w-4 h-4" />
              For Clinics &amp; Hospitals
            </div>
            <h1 className="text-5xl font-bold text-white leading-tight mb-6">
              Clinical-grade digital health{" "}
              <span className="text-violet-400">infrastructure</span>
            </h1>
            <p className="text-xl text-slate-300 mb-10 leading-relaxed">
              Mediloop gives clinics, hospitals, and healthcare networks a
              unified platform to manage teleconsultations, scheduling, EHR
              workflows, and patient engagement — with the security and
              compliance European healthcare demands.
            </p>
            <div className="flex flex-col sm:flex-row gap-4">
              <Button
                className="bg-violet-600 hover:bg-violet-500 text-white px-8 py-6 text-base rounded-xl shadow-lg shadow-violet-900/50"
                onClick={() => {
                  window.location.href = "#/become-partner/apply";
                }}
              >
                Schedule a demo
                <ArrowRight className="ml-2 w-5 h-5" />
              </Button>
              <Button
                variant="outline"
                className="border-2 border-white/20 text-white hover:bg-white/10 px-8 py-6 text-base rounded-xl"
                onClick={() => {
                  window.location.href = "#/for-providers";
                }}
              >
                <Stethoscope className="w-4 h-4 mr-2" />
                Learn about provider solutions
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Stats bar */}
      <section className="bg-violet-600 py-12">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-8 text-center">
            {stats.map((stat, i) => (
              <div key={i}>
                <p className="text-3xl font-bold text-white mb-1">{stat.value}</p>
                <p className="text-violet-200 text-sm">{stat.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Capabilities */}
      <section className="py-24 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-16 max-w-2xl mx-auto">
            <h2 className="text-4xl font-bold text-gray-900 mb-4">
              Built for the complexity of institutional care
            </h2>
            <p className="text-lg text-gray-600">
              Every module is designed around real clinical workflows — not
              adapted from generic SaaS tools.
            </p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {capabilities.map((cap, i) => (
              <Card
                key={i}
                className="p-6 border border-gray-100 hover:border-violet-200 hover:shadow-lg transition-all group"
              >
                <div className="w-12 h-12 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center mb-4 group-hover:bg-violet-100 transition-colors">
                  {cap.icon}
                </div>
                <h3 className="font-semibold text-gray-900 mb-2">{cap.title}</h3>
                <p className="text-sm text-gray-600 leading-relaxed">{cap.description}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Plans */}
      <section className="py-24 bg-gradient-to-br from-slate-50 to-violet-50">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-16 max-w-2xl mx-auto">
            <h2 className="text-4xl font-bold text-gray-900 mb-4">
              A plan that scales with your institution
            </h2>
            <p className="text-lg text-gray-600">
              Start with a single clinic and expand to a full hospital network
              — no re-implementation required.
            </p>
          </div>
          <div className="grid lg:grid-cols-2 gap-8 max-w-4xl mx-auto">
            {plans.map((plan, i) => (
              <Card
                key={i}
                className={`p-10 border-2 ${plan.accent} ${plan.highlight ? "shadow-2xl ring-2 ring-violet-200" : "shadow-md"} relative`}
              >
                {plan.highlight && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <span className="px-4 py-1 bg-violet-600 text-white text-xs font-bold rounded-full uppercase tracking-wide shadow">
                      Most popular
                    </span>
                  </div>
                )}
                <span className={`inline-block px-3 py-1 rounded-full text-xs font-semibold mb-4 ${plan.badgeColor}`}>
                  {plan.name}
                </span>
                <p className="text-gray-600 mb-6 text-sm">{plan.description}</p>
                <ul className="space-y-3 mb-8">
                  {plan.features.map((f, j) => (
                    <li key={j} className="flex items-center gap-3 text-sm text-gray-700">
                      <CheckCircle className="w-4 h-4 text-violet-500 flex-shrink-0" />
                      {f}
                    </li>
                  ))}
                </ul>
                <Button
                  className={`w-full py-5 rounded-xl ${plan.btnClass}`}
                  onClick={() => {
                    window.location.href = "#/become-partner/apply";
                  }}
                >
                  Get started
                  <ArrowRight className="ml-2 w-4 h-4" />
                </Button>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Integrations */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-gray-900 mb-3">
              Integrates with your existing systems
            </h2>
            <p className="text-lg text-gray-600">
              Open standards and pre-built connectors mean you keep what works.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            {integrations.map((item, i) => (
              <span
                key={i}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gray-50 border border-gray-200 text-gray-700 text-sm font-medium hover:border-violet-300 hover:bg-violet-50 transition-colors"
              >
                <BadgeCheck className="w-4 h-4 text-violet-500" />
                {item}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Compliance banner */}
      <section className="py-20 bg-slate-900">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 flex flex-col lg:flex-row items-center gap-12">
          <div className="flex-1 text-white">
            <div className="flex items-center gap-3 mb-4">
              <ShieldCheck className="w-7 h-7 text-violet-400" />
              <span className="text-violet-400 font-semibold text-sm uppercase tracking-wide">
                Enterprise Security
              </span>
            </div>
            <h2 className="text-3xl font-bold mb-4">
              Trusted by regulated healthcare institutions
            </h2>
            <p className="text-slate-400 text-lg leading-relaxed mb-6">
              Mediloop operates under French HDS (Hébergeur de Données de Santé)
              certification, meaning your patient data never leaves compliant,
              audited European infrastructure. Every access is logged, every
              consent tracked.
            </p>
            <div className="flex flex-wrap gap-3">
              {[
                "HDS Certified",
                "GDPR Article 28 DPA",
                "ISO 27001",
                "SOC 2 Type II",
                "HL7 FHIR R4",
              ].map((badge) => (
                <span
                  key={badge}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 text-slate-200 text-xs font-medium border border-white/10"
                >
                  <CheckCircle className="w-3 h-3 text-violet-400" />
                  {badge}
                </span>
              ))}
            </div>
          </div>
          <div className="flex-shrink-0 grid grid-cols-2 gap-4 text-center">
            {[
              { value: "99.9 %", label: "Uptime SLA" },
              { value: "AES-256", label: "Encryption at rest" },
              { value: "TLS 1.3", label: "In-transit security" },
              { value: "24 / 7", label: "Security monitoring" },
            ].map((item, i) => (
              <div key={i} className="bg-white/5 border border-white/10 rounded-xl px-6 py-5">
                <p className="text-xl font-bold text-white mb-1">{item.value}</p>
                <p className="text-slate-400 text-xs">{item.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-24 bg-gradient-to-br from-violet-50 to-purple-50">
        <div className="max-w-4xl mx-auto px-6 lg:px-8 text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-violet-100 text-violet-600 mb-6">
            <Zap className="w-8 h-8" />
          </div>
          <h2 className="text-4xl font-bold text-gray-900 mb-4">
            See how Mediloop fits your institution
          </h2>
          <p className="text-xl text-gray-600 mb-10">
            Book a personalised demo with one of our clinical solution
            specialists. We will walk through your workflows and show exactly
            how Mediloop fits in.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Button
              className="bg-violet-600 hover:bg-violet-700 text-white px-10 py-6 text-lg rounded-xl shadow-xl"
              onClick={() => {
                window.location.href = "#/become-partner/apply";
              }}
            >
              Schedule a personalised demo
              <ArrowRight className="ml-2 w-5 h-5" />
            </Button>
            <Button
              variant="outline"
              className="border-2 border-violet-200 text-violet-700 hover:bg-violet-50 px-10 py-6 text-lg rounded-xl"
              onClick={() => {
                window.location.href = "#/for-organizations";
              }}
            >
              Enterprise &amp; group solutions
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
