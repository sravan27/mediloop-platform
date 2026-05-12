import { useNavigate } from "react-router-dom";
import { Card } from "./ui/card";
import { Button } from "./ui/button";
import { 
  ArrowLeft, 
  Building2, 
  MapPin, 
  Mail, 
  Phone, 
  Globe, 
  Server,
  Shield,
  FileText,
  Scale,
  User,
  CheckCircle
} from "lucide-react";
import { useLanguage } from "../contexts/LanguageContext";

export function LegalNoticePage() {
  const { t } = useLanguage();
  const navigate = useNavigate();

  const infoSections = [
    {
      icon: Building2,
      title: t('legalNotice.companyInfoTitle'),
      color: "text-teal-600",
      bgColor: "bg-teal-50",
      items: [
        { label: t('legalNotice.companyName'), value: "Mediloop S.A." },
        { label: t('legalNotice.legalForm'), value: t('legalNotice.legalFormValue') },
        { label: t('legalNotice.registrationNumber'), value: "B123456" },
        { label: t('legalNotice.vatNumber'), value: "LU12345678" },
        { label: t('legalNotice.tradeRegister'), value: t('legalNotice.tradeRegisterValue') }
      ]
    },
    {
      icon: MapPin,
      title: t('legalNotice.registeredOfficeTitle'),
      color: "text-cyan-600",
      bgColor: "bg-cyan-50",
      items: [
        { label: t('legalNotice.address'), value: t('legalNotice.addressValue') },
        { label: t('legalNotice.city'), value: t('legalNotice.cityValue') },
        { label: t('legalNotice.country'), value: t('legalNotice.countryValue') }
      ]
    },
    {
      icon: User,
      title: t('legalNotice.publicationDirectorTitle'),
      color: "text-purple-600",
      bgColor: "bg-purple-50",
      items: [
        { label: t('legalNotice.name'), value: t('legalNotice.nameValue') },
        { label: t('legalNotice.position'), value: t('legalNotice.positionValue') },
        { label: t('legalNotice.email'), value: "legal@mediloop.com" }
      ]
    },
    {
      icon: Server,
      title: t('legalNotice.websiteHostingTitle'),
      color: "text-blue-600",
      bgColor: "bg-blue-50",
      items: [
        { label: t('legalNotice.hostingProvider'), value: t('legalNotice.hostingProviderValue') },
        { label: t('legalNotice.location'), value: t('legalNotice.locationValue') },
        { label: t('legalNotice.dataCenters'), value: t('legalNotice.dataCentersValue') }
      ]
    }
  ];

  const contactMethods = [
    {
      icon: Mail,
      label: t('legalNotice.emailLabel'),
      value: "contact@mediloop.com",
      href: "mailto:contact@mediloop.com"
    },
    {
      icon: Phone,
      label: t('legalNotice.phoneLabel'),
      value: "+352 27 99 00 00",
      href: "tel:+35227990000"
    },
    {
      icon: Globe,
      label: t('legalNotice.websiteLabel'),
      value: "www.mediloop.com",
      href: "https://www.mediloop.com"
    }
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-teal-50/30">
      {/* Header */}
      <div className="bg-white border-b border-gray-200">
        <div className="container mx-auto px-4 py-6">
          <div className="flex items-center gap-4">
            <button
              onClick={() => navigate(-1)}
              className="flex items-center gap-2 text-gray-600 hover:text-teal-600 transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
              <span>{t('legalNotice.back')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="container mx-auto px-4 py-12 max-w-5xl">
        {/* Hero Section */}
        <div className="text-center mb-12">
          <div className="inline-flex items-center justify-center w-20 h-20 bg-gradient-to-br from-teal-500 to-cyan-600 rounded-3xl mb-6 shadow-lg">
            <FileText className="w-10 h-10 text-white" />
          </div>
          <h1 className="text-4xl text-gray-900 mb-4">{t('legalNotice.title')}</h1>
          <p className="text-lg text-gray-600 max-w-2xl mx-auto">
            {t('legalNotice.description')}
          </p>
          <div className="mt-6 inline-flex items-center gap-2 px-4 py-2 bg-teal-50 border border-teal-200 rounded-full">
            <CheckCircle className="w-4 h-4 text-teal-600" />
            <span className="text-sm text-teal-900">{t('legalNotice.lastUpdated')}: December 23, 2024</span>
          </div>
        </div>

        {/* Introduction */}
        <Card className="rounded-3xl border-gray-200 p-8 mb-8 bg-gradient-to-br from-teal-50 to-cyan-50">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center flex-shrink-0 shadow-sm">
              <Scale className="w-6 h-6 text-teal-600" />
            </div>
            <div className="flex-1">
              <h2 className="text-xl text-gray-900 mb-3">{t('legalNotice.introTitle')}</h2>
              <p className="text-sm text-gray-700 leading-relaxed mb-3">
                {t('legalNotice.introDesc1')}
              </p>
              <p className="text-sm text-gray-700 leading-relaxed">
                {t('legalNotice.introDesc2')}
              </p>
            </div>
          </div>
        </Card>

        {/* Information Cards */}
        <div className="space-y-6 mb-8">
          {infoSections.map((section, idx) => {
            const Icon = section.icon;
            return (
              <Card key={idx} className="rounded-3xl border-gray-200 p-6">
                <div className="flex items-start gap-4 mb-6">
                  <div className={`w-14 h-14 rounded-2xl ${section.bgColor} flex items-center justify-center flex-shrink-0`}>
                    <Icon className={`w-7 h-7 ${section.color}`} />
                  </div>
                  <div className="flex-1">
                    <h2 className="text-2xl text-gray-900">{section.title}</h2>
                  </div>
                </div>
                <div className="space-y-4 ml-[72px]">
                  {section.items.map((item, itemIdx) => (
                    <div key={itemIdx} className="flex flex-col sm:flex-row sm:items-center gap-2">
                      <span className="text-sm text-gray-500 sm:w-48 flex-shrink-0">{item.label}:</span>
                      <span className="text-gray-900">{item.value}</span>
                    </div>
                  ))}
                </div>
              </Card>
            );
          })}
        </div>

        {/* Contact Information */}
        <Card className="rounded-3xl border-gray-200 p-8 mb-8">
          <div className="flex items-start gap-4 mb-6">
            <div className="w-14 h-14 rounded-2xl bg-orange-50 flex items-center justify-center flex-shrink-0">
              <Mail className="w-7 h-7 text-orange-600" />
            </div>
            <div className="flex-1">
              <h2 className="text-2xl text-gray-900 mb-2">{t('legalNotice.contactInfoTitle')}</h2>
              <p className="text-gray-600">
                {t('legalNotice.contactInfoDesc')}
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 ml-0 md:ml-[72px]">
            {contactMethods.map((method, idx) => {
              const Icon = method.icon;
              return (
                <a
                  key={idx}
                  href={method.href}
                  className="flex items-start gap-3 p-4 rounded-2xl border border-gray-200 hover:border-teal-300 hover:bg-teal-50/50 transition-all group"
                >
                  <div className="w-10 h-10 bg-teal-100 rounded-xl flex items-center justify-center flex-shrink-0 group-hover:bg-teal-200 transition-colors">
                    <Icon className="w-5 h-5 text-teal-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm text-gray-500 mb-1">{method.label}</div>
                    <div className="text-sm text-gray-900 truncate">{method.value}</div>
                  </div>
                </a>
              );
            })}
          </div>
        </Card>

        {/* Additional Legal Sections */}
        <div className="space-y-6">
          {/* Intellectual Property */}
          <Card className="rounded-3xl border-gray-200 p-8">
            <h2 className="text-2xl text-gray-900 mb-4">{t('legalNotice.intellectualPropertyTitle')}</h2>
            <div className="space-y-4 text-gray-700 text-sm leading-relaxed">
              <p>{t('legalNotice.intellectualPropertyDesc1')}</p>
              <p>{t('legalNotice.intellectualPropertyDesc2')}</p>
              <p>{t('legalNotice.intellectualPropertyDesc3')}</p>
            </div>
          </Card>

          {/* Personal Data Protection */}
          <Card className="rounded-3xl border-gray-200 p-8">
            <div className="flex items-start gap-4 mb-4">
              <div className="w-12 h-12 rounded-2xl bg-green-50 flex items-center justify-center flex-shrink-0">
                <Shield className="w-6 h-6 text-green-600" />
              </div>
              <div className="flex-1">
                <h2 className="text-2xl text-gray-900 mb-2">{t('legalNotice.dataProtectionTitle')}</h2>
              </div>
            </div>
            <div className="space-y-4 text-gray-700 text-sm leading-relaxed ml-0 md:ml-16">
              <p>{t('legalNotice.dataProtectionDesc1')}</p>
              <p>
                {t('legalNotice.dataProtectionDesc2')}{" "}
                <a href="mailto:dpo@mediloop.com" className="text-teal-600 hover:text-teal-700 underline">
                  dpo@mediloop.com
                </a>
              </p>
              <p>
                {t('legalNotice.dataProtectionDesc3')}{" "}
                <a href="#/privacy" className="text-teal-600 hover:text-teal-700 underline">
                  {t('legalNotice.privacyPolicy')}
                </a>.
              </p>
              <div className="mt-4 p-4 bg-green-50 rounded-2xl border border-green-200">
                <p className="text-sm text-green-900">
                  <strong>{t('legalNotice.yourRights')}</strong> {t('legalNotice.yourRightsDesc')}
                </p>
              </div>
            </div>
          </Card>

          {/* Regulatory Compliance */}
          <Card className="rounded-3xl border-gray-200 p-8">
            <h2 className="text-2xl text-gray-900 mb-4">{t('legalNotice.regulatoryComplianceTitle')}</h2>
            <div className="space-y-4 text-gray-700 text-sm leading-relaxed">
              <p>{t('legalNotice.regulatoryComplianceIntro')}</p>
              <ul className="space-y-2 ml-4">
                <li className="flex gap-3">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span>{t('legalNotice.compliance1')}</span>
                </li>
                <li className="flex gap-3">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span>{t('legalNotice.compliance2')}</span>
                </li>
                <li className="flex gap-3">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span>{t('legalNotice.compliance3')}</span>
                </li>
                <li className="flex gap-3">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span>{t('legalNotice.compliance4')}</span>
                </li>
                <li className="flex gap-3">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span>{t('legalNotice.compliance5')}</span>
                </li>
              </ul>
              <p className="mt-4">{t('legalNotice.regulatoryComplianceDesc')}</p>
            </div>
          </Card>

          {/* Applicable Law */}
          <Card className="rounded-3xl border-gray-200 p-8">
            <h2 className="text-2xl text-gray-900 mb-4">{t('legalNotice.applicableLawTitle')}</h2>
            <div className="space-y-4 text-gray-700 text-sm leading-relaxed">
              <p>{t('legalNotice.applicableLawDesc1')}</p>
              <p>{t('legalNotice.applicableLawDesc2')}</p>
            </div>
          </Card>

          {/* Disclaimer */}
          <Card className="rounded-3xl border-gray-200 p-8">
            <h2 className="text-2xl text-gray-900 mb-4">{t('legalNotice.disclaimerTitle')}</h2>
            <div className="space-y-4 text-gray-700 text-sm leading-relaxed">
              <p>{t('legalNotice.disclaimerDesc1')}</p>
              <p>{t('legalNotice.disclaimerDesc2')}</p>
              <p>{t('legalNotice.disclaimerDesc3')}</p>
            </div>
          </Card>
        </div>

        {/* Related Links */}
        <Card className="rounded-3xl border-gray-200 p-6 mt-8 bg-gradient-to-br from-teal-50 to-cyan-50">
          <h3 className="text-lg text-gray-900 mb-4">{t('legalNotice.relatedLinksTitle')}</h3>
          <div className="flex flex-wrap gap-3">
            <Button
              onClick={() => navigate('/privacy')}
              variant="outline"
              className="border-teal-300 text-teal-700 hover:bg-teal-100 rounded-xl"
            >
              {t('legalNotice.privacyPolicyBtn')}
            </Button>
            <Button
              onClick={() => navigate('/terms')}
              variant="outline"
              className="border-teal-300 text-teal-700 hover:bg-teal-100 rounded-xl"
            >
              {t('legalNotice.termsOfServiceBtn')}
            </Button>
            <Button
              onClick={() => navigate('/cookie-settings')}
              variant="outline"
              className="border-teal-300 text-teal-700 hover:bg-teal-100 rounded-xl"
            >
              {t('legalNotice.cookieSettingsBtn')}
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}
