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
    icon: <Video className="w-8 h-8" />,
    title: "Launch teleconsultation in days",
    description:
      "Enable HD video consultations with integrated e-prescribing, session recording, and post-visit summaries — live in under a week without replacing your existing tools.",
    image:
      "https://images.unsplash.com/photo-1631217868264-e5b90bb7e133?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080",
  },
  {
    number: 2,
    icon: <Calendar className="w-8 h-8" />,
    title: "Eliminate scheduling bottlenecks",
    description:
      "AI-assisted appointment booking reduces no-shows, optimises physician calendars, and sends automated patient reminders — freeing staff for higher-value tasks.",
    image:
      "https://images.unsplash.com/photo-1504439468489-c8920d796a29?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080",
  },
  {
    number: 3,
    icon: <FileText className="w-8 h-8" />,
    title: "Connect your existing EHR",
    description:
      "HL7 FHIR-compatible integration with structured clinical notes, ICD-11 diagnosis coding, and one-click referrals — without migrating your patient records.",
    image:
      "https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080",
  },
  {
    number: 4,
    icon: <BarChart3 className="w-8 h-8" />,
    title: "Drive decisions with population health analytics",
    description:
      "Readmission risk scores, outcome tracking, and departmental dashboards give clinical leaders the evidence they need to improve care pathways and reduce costs.",
    image:
      "https://images.unsplash.com/photo-1551288049-bebda4e38f71?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080",
  },
];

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

export function ClinicsHospitalsGatewayPage() {
  const supplierLoginUrl = buildSupplierPortalLoginUrl(DASHBOARD_URL);

  return (
    <div className="bg-white">
      {/* Hero */}
      <section className="relative bg-gradient-to-br from-blue-50 via-violet-50 to-indigo-50 overflow-hidden py-20 sm:py-32">
        <div className="absolute inset-0 bg-grid-pattern opacity-5 pointer-events-none" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div className="space-y-8">
              <div className="inline-flex items-center justify-center w-20 h-20 rounded-3xl bg-gradient-to-br from-blue-500 to-violet-500 text-white shadow-lg">
                <Building2 className="w-10 h-10" />
              </div>
              <div className="space-y-6">
                <h1 className="text-5xl sm:text-6xl lg:text-7xl">
                  <span className="block text-gray-900">Clinical-grade digital health</span>
                  <span className="block text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-violet-600">
                    infrastructure
                  </span>
                </h1>
                <p className="text-xl text-gray-600 max-w-xl leading-relaxed">
                  Mediloop gives clinics, hospitals, and healthcare networks a unified platform to manage
                  teleconsultations, scheduling, EHR workflows, and patient engagement — with the
                  security and compliance European healthcare demands.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-4">
                <Button
                  size="lg"
                  className="bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 text-white px-8 py-6 rounded-xl group"
                  onClick={() => { window.location.href = "#/become-partner/apply"; }}
                >
                  Schedule a demo
                  <ArrowRight className="w-5 h-5 ml-2 group-hover:translate-x-1 transition-transform" />
                </Button>
                <Button
                  variant="outline"
                  size="lg"
                  className="border-2 border-blue-600 text-blue-600 hover:bg-blue-50 px-8 py-6 rounded-xl"
                  onClick={() => { window.location.href = "#/for-providers"; }}
                >
                  <Stethoscope className="w-4 h-4 mr-2" />
                  All provider solutions
                </Button>
              </div>
              {/* Trust Stats */}
              <div className="grid grid-cols-3 gap-6 pt-8 border-t border-gray-200">
                <div>
                  <div className="text-3xl text-blue-600">450+</div>
                  <div className="text-sm text-gray-600">Institutions connected</div>
                </div>
                <div>
                  <div className="text-3xl text-blue-600">40%</div>
                  <div className="text-sm text-gray-600">Less admin overhead</div>
                </div>
                <div>
                  <div className="text-3xl text-blue-600">92%</div>
                  <div className="text-sm text-gray-600">Patient satisfaction</div>
                </div>
              </div>
            </div>
            <div className="relative">
              <div className="relative rounded-3xl overflow-hidden shadow-2xl">
                <ImageWithFallback
                  src="https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080"
                  alt="Modern hospital"
                  className="w-full h-auto object-cover"
                />
              </div>
              <div className="absolute -top-6 -right-6 bg-white p-4 rounded-2xl shadow-xl hidden lg:block">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center">
                    <CheckCircle className="w-6 h-6 text-blue-600" />
                  </div>
                  <div>
                    <div className="text-sm text-gray-900">Consultation complete</div>
                    <div className="text-xs text-gray-500">E-prescription sent</div>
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
            <h2 className="text-4xl text-gray-900 mb-4">Built for the complexity of institutional care</h2>
            <p className="text-xl text-gray-600">
              Every module is designed around real clinical workflows — not adapted from generic SaaS tools.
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
                      <span className="text-2xl bg-gradient-to-r from-blue-600 to-violet-600 bg-clip-text text-transparent">
                        {step.number}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex-1 space-y-6">
                  <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-500 to-violet-500 text-white shadow-lg">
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

      {/* Capabilities grid */}
      <section className="py-24 bg-gradient-to-br from-gray-50 to-blue-50">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-16 max-w-2xl mx-auto">
            <h2 className="text-4xl text-gray-900 mb-4">A full suite of clinical tools</h2>
            <p className="text-lg text-gray-600">
              Every capability integrates with the others — so your team works in one place, not across ten.
            </p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {capabilities.map((cap, i) => (
              <Card
                key={i}
                className="p-6 border border-gray-100 hover:border-blue-200 hover:shadow-lg transition-all group bg-white"
              >
                <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mb-4 group-hover:bg-blue-100 transition-colors">
                  {cap.icon}
                </div>
                <h3 className="font-semibold text-gray-900 mb-2">{cap.title}</h3>
                <p className="text-sm text-gray-600 leading-relaxed">{cap.description}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Integrations */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl text-gray-900 mb-3">Integrates with your existing systems</h2>
            <p className="text-lg text-gray-600">Open standards and pre-built connectors mean you keep what works.</p>
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            {integrations.map((item, i) => (
              <span
                key={i}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gray-50 border border-gray-200 text-gray-700 text-sm font-medium hover:border-blue-300 hover:bg-blue-50 transition-colors"
              >
                <BadgeCheck className="w-4 h-4 text-blue-500" />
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
              <ShieldCheck className="w-7 h-7 text-blue-400" />
              <span className="text-blue-400 font-semibold text-sm uppercase tracking-wide">Enterprise Security</span>
            </div>
            <h2 className="text-3xl mb-4">Trusted by regulated healthcare institutions</h2>
            <p className="text-slate-400 text-lg leading-relaxed mb-6">
              Mediloop operates under French HDS (Hébergeur de Données de Santé) certification,
              meaning your patient data never leaves compliant, audited European infrastructure.
              Every access is logged, every consent tracked.
            </p>
            <div className="flex flex-wrap gap-3">
              {["HDS Certified", "GDPR Article 28 DPA", "ISO 27001", "SOC 2 Type II", "HL7 FHIR R4"].map(
                (badge) => (
                  <span
                    key={badge}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 text-slate-200 text-xs font-medium border border-white/10"
                  >
                    <CheckCircle className="w-3 h-3 text-blue-400" />
                    {badge}
                  </span>
                )
              )}
            </div>
          </div>
          <div className="flex-shrink-0 grid grid-cols-2 gap-4 text-center">
            {[
              { value: "99.9%", label: "Uptime SLA" },
              { value: "AES-256", label: "Encryption at rest" },
              { value: "TLS 1.3", label: "In-transit security" },
              { value: "24/7", label: "Security monitoring" },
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
      <section className="py-24 bg-gradient-to-br from-blue-600 to-violet-600">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 text-center">
          <div className="max-w-3xl mx-auto space-y-8">
            <h2 className="text-4xl text-white">See how Mediloop fits your institution</h2>
            <p className="text-xl text-blue-50">
              Book a personalised demo with one of our clinical solution specialists. We will walk
              through your workflows and show exactly how Mediloop fits in.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
              <Button
                className="bg-white text-blue-600 hover:bg-gray-100 px-10 py-6 text-lg rounded-xl shadow-xl"
                onClick={() => { window.location.href = "#/become-partner/apply"; }}
              >
                Schedule a personalised demo
                <ArrowRight className="ml-2 w-5 h-5" />
              </Button>
              <Button
                variant="outline"
                className="border-2 border-white bg-white/10 text-white hover:bg-white hover:text-blue-600 px-10 py-6 text-lg rounded-xl backdrop-blur-sm"
                onClick={() => { window.location.href = supplierLoginUrl; }}
              >
                <LogIn className="w-5 h-5 mr-2" />
                Partner sign-in
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
