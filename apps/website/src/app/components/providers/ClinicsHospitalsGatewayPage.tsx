import {
  Building2,
  CheckCircle,
  ArrowRight,
  Video,
  Calendar,
  FileText,
  BarChart3,
  ShieldCheck,
  Stethoscope,
} from "lucide-react";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import { ImageWithFallback } from "../figma/ImageWithFallback";

const steps = [
  {
    number: 1,
    icon: <Video className="w-8 h-8" />,
    title: "Launch teleconsultations in minutes",
    description:
      "HD video consultations with integrated e-prescribing, session recording, and structured post-visit summaries. Physicians see the patient's full record during the call — no context switching required.",
    image:
      "https://images.unsplash.com/photo-1612277795421-9bc7706a4a34?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080",
  },
  {
    number: 2,
    icon: <Calendar className="w-8 h-8" />,
    title: "Eliminate scheduling friction",
    description:
      "AI-assisted appointment booking reduces no-shows by 40%, optimises physician calendars, and sends automated patient reminders by SMS and push notification — without any manual coordination.",
    image:
      "https://images.unsplash.com/photo-1506784983877-45594efa4cbe?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080",
  },
  {
    number: 3,
    icon: <FileText className="w-8 h-8" />,
    title: "Integrate with your existing EHR",
    description:
      "HL7 FHIR R4-compatible connectors link Mediloop to your current electronic health records system. Structured clinical notes, ICD-11 diagnosis coding, and one-click referrals — without replacing what your clinicians already know.",
    image:
      "https://images.unsplash.com/photo-1559757148-5c350d0d3c56?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080",
  },
  {
    number: 4,
    icon: <BarChart3 className="w-8 h-8" />,
    title: "Drive outcomes with population health data",
    description:
      "Dashboards showing readmission risk scores, chronic-disease cohort trends, and outcome tracking give clinical and operational leaders the intelligence to act before problems escalate.",
    image:
      "https://images.unsplash.com/photo-1551288049-bebda4e38f71?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080",
  },
];

const features = [
  {
    title: "Teleconsultation",
    items: [
      "HD video with waiting room",
      "Integrated e-prescribing",
      "Session recording & summaries",
      "Patient-facing mobile app",
    ],
  },
  {
    title: "Scheduling",
    items: [
      "AI-optimised calendar",
      "Multi-practitioner booking",
      "Automated SMS reminders",
      "Waitlist management",
    ],
  },
  {
    title: "Clinical Records",
    items: [
      "HL7 FHIR R4 integration",
      "ICD-11 diagnosis coding",
      "One-click referrals",
      "SNOMED CT support",
    ],
  },
  {
    title: "Analytics",
    items: [
      "Population health dashboards",
      "Readmission risk scoring",
      "Outcome tracking",
      "Operational KPI reports",
    ],
  },
];

export function ClinicsHospitalsGatewayPage() {
  return (
    <div className="bg-white">
      {/* Hero Section */}
      <section className="relative bg-gradient-to-br from-blue-50 via-white to-violet-50 overflow-hidden py-20 sm:py-32">
        <div className="absolute inset-0 bg-grid-pattern opacity-5 pointer-events-none" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div className="space-y-8">
              <div className="inline-flex items-center justify-center w-20 h-20 rounded-3xl bg-gradient-to-br from-blue-500 to-violet-500 text-white shadow-lg">
                <Building2 className="w-10 h-10" />
              </div>
              <div className="space-y-6">
                <h1 className="text-5xl sm:text-6xl lg:text-7xl">
                  <span className="block text-gray-900">Digital health</span>
                  <span className="block text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-violet-600">
                    for clinics &amp; hospitals
                  </span>
                </h1>
                <p className="text-xl text-gray-600 max-w-xl leading-relaxed">
                  A unified platform for teleconsultations, scheduling, EHR
                  integration, and patient engagement — with the compliance
                  and security European healthcare demands.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-4">
                <Button
                  size="lg"
                  className="bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 text-white px-8 py-6 rounded-xl group"
                  onClick={() => {
                    window.location.href = "#/become-partner/apply";
                  }}
                >
                  Schedule a demo
                  <ArrowRight className="w-5 h-5 ml-2 group-hover:translate-x-1 transition-transform" />
                </Button>
                <Button
                  variant="outline"
                  size="lg"
                  className="border-2 border-blue-600 text-blue-600 hover:bg-blue-50 px-8 py-6 rounded-xl"
                  onClick={() => {
                    window.location.href = "#/for-providers";
                  }}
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
                  <div className="text-3xl text-blue-600">40 %</div>
                  <div className="text-sm text-gray-600">Less admin overhead</div>
                </div>
                <div>
                  <div className="text-3xl text-blue-600">92 %</div>
                  <div className="text-sm text-gray-600">Patient satisfaction</div>
                </div>
              </div>
            </div>
            <div className="relative">
              <div className="relative rounded-3xl overflow-hidden shadow-2xl">
                <ImageWithFallback
                  src="https://images.unsplash.com/photo-1579684385127-1ef15d508118?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080"
                  alt="Medical team at hospital"
                  className="w-full h-auto"
                />
              </div>
              <div className="absolute -top-6 -right-6 bg-white p-4 rounded-2xl shadow-xl hidden lg:block">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center">
                    <CheckCircle className="w-6 h-6 text-blue-600" />
                  </div>
                  <div>
                    <div className="text-sm text-gray-900">Live in &lt; 4 weeks</div>
                    <div className="text-xs text-gray-500">Guided onboarding</div>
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
              Built for the complexity of institutional care
            </h2>
            <p className="text-xl text-gray-600">
              Every module is designed around real clinical workflows — not
              adapted from generic SaaS tools.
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
      <section className="py-20 bg-gradient-to-br from-gray-50 to-blue-50">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl text-gray-900 mb-4">
              Everything under one roof
            </h2>
            <p className="text-lg text-gray-600">
              Replace disconnected point solutions with an integrated clinical
              platform your whole team can rely on.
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
                      <CheckCircle className="w-4 h-4 text-blue-600 flex-shrink-0 mt-1" />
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
          <div className="rounded-2xl bg-gradient-to-r from-blue-600 to-violet-600 p-10 flex flex-col md:flex-row items-center justify-between gap-8">
            <div className="text-white">
              <div className="flex items-center gap-2 mb-2">
                <ShieldCheck className="w-5 h-5 text-blue-200" />
                <span className="text-blue-200 text-sm font-semibold uppercase tracking-wide">
                  Enterprise Security
                </span>
              </div>
              <h3 className="text-2xl font-bold mb-1">
                Trusted by regulated healthcare institutions
              </h3>
              <p className="text-blue-100 text-sm">
                HDS-certified infrastructure, GDPR Article 28 DPA, full audit
                trails and SOC 2 Type II — patient data never leaves compliant
                European infrastructure.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 flex-shrink-0">
              {[
                "HDS Certified",
                "GDPR",
                "ISO 27001",
                "SOC 2",
                "HL7 FHIR R4",
              ].map((badge) => (
                <span
                  key={badge}
                  className="px-3 py-1.5 rounded-lg bg-white/20 text-white text-sm font-medium"
                >
                  {badge}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 bg-gradient-to-br from-blue-600 to-violet-600">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 text-center">
          <div className="max-w-3xl mx-auto space-y-8">
            <h2 className="text-4xl text-white">
              See how Mediloop fits your institution
            </h2>
            <p className="text-xl text-blue-50">
              Book a personalised demo with one of our clinical solution
              specialists — we will walk through your workflows and show
              exactly how Mediloop fits in.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
              <Button
                className="bg-white text-blue-600 hover:bg-gray-100 px-10 py-6 text-lg rounded-xl shadow-xl"
                onClick={() => {
                  window.location.href = "#/become-partner/apply";
                }}
              >
                Schedule a personalised demo
                <ArrowRight className="ml-2 w-5 h-5" />
              </Button>
              <Button
                variant="outline"
                className="border-2 border-white bg-white/10 text-white hover:bg-white hover:text-blue-600 px-10 py-6 text-lg rounded-xl backdrop-blur-sm"
                onClick={() => {
                  window.location.href = "#/for-organizations";
                }}
              >
                Enterprise &amp; group solutions
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
