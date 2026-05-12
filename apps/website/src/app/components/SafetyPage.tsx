import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import safetyHeroImage from "figma:asset/6c65e26a8198cdbe5462ae8cf693f5ceb4aebb13.png";
import { useState } from "react";
import { ReportSafetyConcernDialog } from "./ReportSafetyConcernDialog";
import { Shield, UserCheck, Lock, FileText, Eye, Bell, AlertCircle, Heart, CheckCircle, Phone, ArrowRight, Clock, BadgeCheck as Verified } from "lucide-react";
import { useLanguage } from "../contexts/LanguageContext";

export function SafetyPage() {
  const { t } = useLanguage();
  const [isReportDialogOpen, setIsReportDialogOpen] = useState(false);

  const stats = [
    { value: "100%", label: t('safetyPage.stat1') },
    { value: "GDPR", label: t('safetyPage.stat2') },
    { value: "24/7", label: t('safetyPage.stat3') },
    { value: "256-bit", label: t('safetyPage.stat4') }
  ];

  const safetyFeatures = [
    {
      icon: UserCheck,
      title: t('safetyPage.feature1Title'),
      description: t('safetyPage.feature1Desc')
    },
    {
      icon: Lock,
      title: t('safetyPage.feature2Title'),
      description: t('safetyPage.feature2Desc')
    },
    {
      icon: Shield,
      title: t('safetyPage.feature3Title'),
      description: t('safetyPage.feature3Desc')
    },
    {
      icon: FileText,
      title: t('safetyPage.feature4Title'),
      description: t('safetyPage.feature4Desc')
    },
    {
      icon: Eye,
      title: t('safetyPage.feature5Title'),
      description: t('safetyPage.feature5Desc')
    },
    {
      icon: Bell,
      title: t('safetyPage.feature6Title'),
      description: t('safetyPage.feature6Desc')
    }
  ];

  const emergencyProtocols = [
    {
      title: t('safetyPage.emergency1Title'),
      content: t('safetyPage.emergency1Content')
    },
    {
      title: t('safetyPage.emergency2Title'),
      content: t('safetyPage.emergency2Content')
    },
    {
      title: t('safetyPage.emergency3Title'),
      content: t('safetyPage.emergency3Content')
    },
    {
      title: t('safetyPage.emergency4Title'),
      content: t('safetyPage.emergency4Content')
    }
  ];

  const reportingSteps = [
    t('safetyPage.reportStep1'),
    t('safetyPage.reportStep2'),
    t('safetyPage.reportStep3'),
    t('safetyPage.reportStep4')
  ];

  return (
    <div className="bg-white">
      {/* Hero Section with Image and Stats */}
      <section className="relative bg-gradient-to-br from-teal-50 via-blue-50 to-violet-50 overflow-hidden">
        <div className="absolute inset-0 bg-grid-pattern opacity-5 pointer-events-none"></div>
        
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            {/* Left Content */}
            <div className="space-y-8">
              <Badge className="bg-teal-600 hover:bg-teal-600 text-white px-4 py-2 inline-flex items-center gap-2">
                <Shield className="w-4 h-4" />
                {t('safetyPage.badge')}
              </Badge>
              
              <div className="space-y-6">
                <h1 className="text-5xl sm:text-6xl lg:text-7xl">
                  <span className="block text-gray-900">{t('safetyPage.hero1')}</span>
                  <span className="block text-transparent bg-clip-text bg-gradient-to-r from-teal-600 to-blue-600">
                    {t('safetyPage.hero2')}
                  </span>
                </h1>
                
                <p className="text-xl text-gray-600 max-w-xl">
                  {t('safetyPage.heroDesc')}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-4 pt-4">
                <Button size="lg" className="bg-teal-600 hover:bg-teal-700 text-white px-8 py-6 rounded-xl group" onClick={() => setIsReportDialogOpen(true)}>
                  {t('safetyPage.reportConcern')}
                  <ArrowRight className="w-5 h-5 ml-2 group-hover:translate-x-1 transition-transform" />
                </Button>
                <Button variant="outline" size="lg" className="border-gray-300 text-gray-700 hover:bg-gray-50 px-8 py-6 rounded-xl">
                  {t('safetyPage.contactSafety')}
                </Button>
              </div>

              {/* Stats */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 pt-8">
                {stats.map((stat, index) => (
                  <div key={index} className="text-center lg:text-left">
                    <div className="text-3xl sm:text-4xl text-teal-600 mb-1">
                      {stat.value}
                    </div>
                    <div className="text-sm text-gray-600">
                      {stat.label}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Image */}
            <div className="relative hidden lg:block">
              <div className="relative rounded-3xl overflow-hidden shadow-2xl">
                <img
                  src={safetyHeroImage}
                  alt="Healthcare Safety"
                  className="w-full h-auto"
                />
              </div>
              
              {/* Floating Card - Top Right */}
              <div className="absolute -top-6 -right-6 bg-white rounded-2xl shadow-xl p-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 bg-teal-100 rounded-full flex items-center justify-center">
                    <Verified className="w-6 h-6 text-teal-600" />
                  </div>
                  <div>
                    <div className="text-sm text-gray-900">{t('safetyPage.floatingCertified')}</div>
                    <div className="text-xs text-gray-500">{t('safetyPage.floatingGDPR')}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Safety Features Grid */}
      <section className="py-20 sm:py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-4xl sm:text-5xl text-gray-900 mb-6">
              {t('safetyPage.howWeKeepSafe')}
            </h2>
            <p className="text-xl text-gray-600 max-w-2xl mx-auto">
              {t('safetyPage.howWeKeepSafeDesc')}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {safetyFeatures.map((feature, index) => {
              const Icon = feature.icon;
              return (
                <div 
                  key={index} 
                  className="bg-white rounded-3xl p-8 shadow-sm border-2 border-gray-100 hover:shadow-2xl hover:border-teal-500 transition-all duration-300"
                >
                  <div className="inline-flex items-center justify-center w-14 h-14 bg-gradient-to-br from-teal-500 to-blue-500 rounded-2xl mb-5 shadow-xl">
                    <Icon className="w-7 h-7 text-white" />
                  </div>
                  <h3 className="text-xl text-gray-900 mb-3">
                    {feature.title}
                  </h3>
                  <p className="text-gray-600 leading-relaxed">
                    {feature.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Emergency Protocols */}
      <section className="py-20 sm:py-24 bg-gradient-to-br from-red-50 via-orange-50 to-yellow-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-br from-teal-500 to-blue-500 rounded-2xl mb-6 shadow-xl">
              <AlertCircle className="w-8 h-8 text-white" />
            </div>
            <h2 className="text-4xl sm:text-5xl text-gray-900 mb-6">
              {t('safetyPage.emergencyProtocolsTitle')}
            </h2>
            <p className="text-xl text-gray-600">
              {t('safetyPage.emergencyProtocolsDesc')}
            </p>
          </div>

          <div className="space-y-4">
            {emergencyProtocols.map((protocol, index) => (
              <div 
                key={index}
                className="bg-white rounded-3xl p-8 shadow-sm border-2 border-gray-100 hover:shadow-lg transition-all duration-300"
              >
                <h3 className="text-xl text-gray-900 mb-3">
                  {protocol.title}
                </h3>
                <p className="text-gray-600 leading-relaxed">
                  {protocol.content}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-8 bg-gradient-to-br from-red-600 to-orange-600 rounded-3xl p-10 text-white shadow-2xl">
            <div className="flex flex-col md:flex-row items-center gap-8">
              <div className="flex-shrink-0">
                <div className="w-20 h-20 bg-white/20 rounded-full flex items-center justify-center shadow-xl">
                  <Phone className="w-10 h-10 text-white" />
                </div>
              </div>
              <div className="flex-1 text-center md:text-left">
                <h3 className="text-2xl mb-4">
                  {t('safetyPage.emergencyNumbersTitle')}
                </h3>
                <div className="space-y-2">
                  <p className="text-lg">{t('safetyPage.emergencyNumbersLux')}</p>
                  <p className="text-lg">{t('safetyPage.emergencyNumbersFra')}</p>
                  <p className="text-red-100 mt-4 text-sm">
                    {t('safetyPage.emergencyNumbersNote')}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Medication Safety */}
      <section className="py-20 sm:py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-br from-teal-500 to-blue-500 rounded-2xl mb-6 shadow-xl">
              <Heart className="w-8 h-8 text-white" />
            </div>
            <h2 className="text-4xl sm:text-5xl text-gray-900 mb-6">
              {t('safetyPage.medicationSafetyTitle')}
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              {t('safetyPage.medicationSafetyDesc')}
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            <div className="bg-white rounded-3xl p-8 shadow-sm border-2 border-gray-100 hover:shadow-2xl hover:border-purple-500 transition-all duration-300">
              <div className="space-y-5">
                <div className="flex gap-3">
                  <div className="flex-shrink-0 w-6 h-6 bg-gradient-to-br from-purple-500 to-pink-500 rounded-full flex items-center justify-center shadow-md">
                    <CheckCircle className="w-4 h-4 text-white" />
                  </div>
                  <p className="text-gray-700 leading-relaxed">
                    {t('safetyPage.medSafety1')}
                  </p>
                </div>
                <div className="flex gap-3">
                  <div className="flex-shrink-0 w-6 h-6 bg-gradient-to-br from-purple-500 to-pink-500 rounded-full flex items-center justify-center shadow-md">
                    <CheckCircle className="w-4 h-4 text-white" />
                  </div>
                  <p className="text-gray-700 leading-relaxed">
                    {t('safetyPage.medSafety2')}
                  </p>
                </div>
                <div className="flex gap-3">
                  <div className="flex-shrink-0 w-6 h-6 bg-gradient-to-br from-purple-500 to-pink-500 rounded-full flex items-center justify-center shadow-md">
                    <CheckCircle className="w-4 h-4 text-white" />
                  </div>
                  <p className="text-gray-700 leading-relaxed">
                    {t('safetyPage.medSafety3')}
                  </p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-3xl p-8 shadow-sm border-2 border-gray-100 hover:shadow-2xl hover:border-purple-500 transition-all duration-300">
              <div className="space-y-5">
                <div className="flex gap-3">
                  <div className="flex-shrink-0 w-6 h-6 bg-gradient-to-br from-purple-500 to-pink-500 rounded-full flex items-center justify-center shadow-md">
                    <CheckCircle className="w-4 h-4 text-white" />
                  </div>
                  <p className="text-gray-700 leading-relaxed">
                    {t('safetyPage.medSafety4')}
                  </p>
                </div>
                <div className="flex gap-3">
                  <div className="flex-shrink-0 w-6 h-6 bg-gradient-to-br from-purple-500 to-pink-500 rounded-full flex items-center justify-center shadow-md">
                    <CheckCircle className="w-4 h-4 text-white" />
                  </div>
                  <p className="text-gray-700 leading-relaxed">
                    {t('safetyPage.medSafety5')}
                  </p>
                </div>
                <div className="flex gap-3">
                  <div className="flex-shrink-0 w-6 h-6 bg-gradient-to-br from-purple-500 to-pink-500 rounded-full flex items-center justify-center shadow-md">
                    <CheckCircle className="w-4 h-4 text-white" />
                  </div>
                  <p className="text-gray-700 leading-relaxed">
                    {t('safetyPage.medSafety6')}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Reporting Safety Concerns */}
      <section className="py-20 sm:py-24 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-4xl sm:text-5xl text-gray-900 mb-6">
              {t('safetyPage.reportSafetyConcernTitle')}
            </h2>
            <p className="text-xl text-gray-600">
              {t('safetyPage.reportSafetyConcernDesc')}
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-8">
            {/* How to Report */}
            <div className="bg-white rounded-3xl p-8 shadow-sm border-2 border-gray-100 hover:shadow-2xl transition-all duration-300">
              <div className="flex items-center gap-3 mb-6">
                <div className="w-12 h-12 bg-gradient-to-br from-teal-500 to-blue-500 rounded-2xl flex items-center justify-center shadow-xl">
                  <FileText className="w-6 h-6 text-white" />
                </div>
                <h3 className="text-2xl text-gray-900">
                  {t('safetyPage.howToReportTitle')}
                </h3>
              </div>
              <div className="space-y-5">
                {reportingSteps.map((step, index) => (
                  <div key={index} className="flex gap-4 items-start group">
                    <div className="flex-shrink-0 w-10 h-10 bg-gradient-to-br from-teal-100 to-blue-100 rounded-full flex items-center justify-center shadow-md group-hover:shadow-lg transition-all">
                      <span className="text-teal-700 font-semibold">{index + 1}</span>
                    </div>
                    <p className="text-gray-700 pt-1.5 leading-relaxed">{step}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Safety Team Contact */}
            <div className="bg-gradient-to-br from-teal-600 to-blue-600 rounded-3xl p-8 text-white shadow-2xl hover:shadow-3xl transition-all duration-300">
              <div className="flex items-center gap-3 mb-6">
                <div className="w-12 h-12 bg-white/20 rounded-2xl flex items-center justify-center shadow-xl">
                  <Phone className="w-6 h-6 text-white" />
                </div>
                <h3 className="text-2xl">
                  {t('safetyPage.safetyTeamContactTitle')}
                </h3>
              </div>
              <p className="text-teal-50 mb-8 leading-relaxed">
                {t('safetyPage.safetyTeamContactDesc')}
              </p>
              <div className="space-y-4">
                <div className="bg-white/10 rounded-2xl p-4 backdrop-blur-sm">
                  <div className="text-xs text-teal-100 mb-1">{t('safetyPage.emailLabel')}</div>
                  <p className="font-semibold text-lg">safety@mediloop.com</p>
                </div>
                <div className="bg-white/10 rounded-2xl p-4 backdrop-blur-sm">
                  <div className="text-xs text-teal-100 mb-1">{t('safetyPage.phoneLabel')}</div>
                  <p className="font-semibold text-lg">+352 123 456 789</p>
                </div>
                <div className="flex items-center gap-2 text-teal-100 text-sm pt-2">
                  <Clock className="w-4 h-4" />
                  <span>{t('safetyPage.available24x7')}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Data Protection Summary */}
      <section className="py-20 sm:py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="bg-gradient-to-br from-blue-50 via-indigo-50 to-purple-50 rounded-3xl p-10 lg:p-16 border-2 border-blue-200 shadow-2xl hover:shadow-3xl transition-all duration-300">
            <div className="grid lg:grid-cols-2 gap-12 items-start">
              {/* Left: Header and Description */}
              <div className="space-y-6">
                <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-br from-blue-600 to-indigo-600 rounded-2xl shadow-2xl">
                  <Lock className="w-8 h-8 text-white" />
                </div>
                <div>
                  <h2 className="text-4xl lg:text-5xl text-gray-900 mb-4">
                    {t('safetyPage.dataControlTitle')}
                  </h2>
                  <p className="text-xl text-gray-700 leading-relaxed">
                    {t('safetyPage.dataControlDesc')}
                  </p>
                </div>
                <a href="#/privacy">
                  <Button 
                    variant="outline" 
                    size="lg" 
                    className="border-2 border-blue-600 text-blue-600 hover:bg-blue-600 hover:text-white px-8 py-6 rounded-xl group"
                  >
                    {t('safetyPage.readPrivacyPolicy')}
                    <ArrowRight className="w-5 h-5 ml-2 group-hover:translate-x-1 transition-transform" />
                  </Button>
                </a>
              </div>

              {/* Right: Features */}
              <div className="space-y-4">
                {[
                  t('safetyPage.dataFeature1'),
                  t('safetyPage.dataFeature2'),
                  t('safetyPage.dataFeature3'),
                  t('safetyPage.dataFeature4'),
                  t('safetyPage.dataFeature5')
                ].map((feature, index) => (
                  <div key={index} className="flex items-start gap-4 bg-white/60 backdrop-blur-sm rounded-2xl p-4 hover:bg-white transition-all duration-300">
                    <div className="flex-shrink-0 w-6 h-6 bg-gradient-to-br from-teal-500 to-blue-500 rounded-full flex items-center justify-center shadow-md">
                      <CheckCircle className="w-4 h-4 text-white" />
                    </div>
                    <p className="text-gray-700 pt-0.5 leading-relaxed">{feature}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Report Safety Concern Dialog */}
      <ReportSafetyConcernDialog 
        open={isReportDialogOpen} 
        onOpenChange={setIsReportDialogOpen} 
      />
    </div>
  );
}