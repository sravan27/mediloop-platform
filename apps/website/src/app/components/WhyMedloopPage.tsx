import { Heart, Users, Zap, Stethoscope, Building2, Smartphone, Activity, Clock, Shield, CheckCircle, ArrowRight, Sparkles, Brain, Database } from "lucide-react";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Badge } from "./ui/badge";
import { ImageWithFallback } from "./figma/ImageWithFallback";
import { useLanguage } from "../contexts/LanguageContext";
import heroIllustration from "figma:asset/0d6e8f8dfcaf80d5ef3fd8df9323467c17eaa4ab.png";
import consultationIllustration from "figma:asset/7570fa621aa629b227e1e6fc82ec4ea5936252fc.png";
import medicationReminderImage from "figma:asset/715c6ba5a58f1b5c84b16a216dd8fe0c5753fa05.png";
import deliveryImage from "figma:asset/b859196818954646eae839cb39f8aede965c9ef2.png";
import pharmacyConnectionImage from "figma:asset/22da3ad16dc87e3f604148ba449f65ba9bd8c124.png";

export function WhyMedloopPage() {
  const { t } = useLanguage();

  console.log('[WhyMedloopPage] Component rendering');
  console.log('[WhyMedloopPage] heroBadge:', t('whyMedloopPage.heroBadge'));
  console.log('[WhyMedloopPage] heroTitle1:', t('whyMedloopPage.heroTitle1'));

  const healthCycleSteps = [
    {
      number: "01",
      title: t('whyMedloopPage.step1Title'),
      description: t('whyMedloopPage.step1Description'),
      icon: <Stethoscope className="w-6 h-6" />,
      color: "from-teal-500 to-cyan-500"
    },
    {
      number: "02",
      title: t('whyMedloopPage.step2Title'),
      description: t('whyMedloopPage.step2Description'),
      icon: <Clock className="w-6 h-6" />,
      color: "from-blue-500 to-indigo-500"
    },
    {
      number: "03",
      title: t('whyMedloopPage.step3Title'),
      description: t('whyMedloopPage.step3Description'),
      icon: <Building2 className="w-6 h-6" />,
      color: "from-violet-500 to-purple-500"
    },
    {
      number: "04",
      title: t('whyMedloopPage.step4Title'),
      description: t('whyMedloopPage.step4Description'),
      icon: <Zap className="w-6 h-6" />,
      color: "from-pink-500 to-rose-500"
    },
    {
      number: "05",
      title: t('whyMedloopPage.step5Title'),
      description: t('whyMedloopPage.step5Description'),
      icon: <Heart className="w-6 h-6" />,
      color: "from-orange-500 to-amber-500"
    }
  ];

  const coreValues = [
    {
      icon: <Users className="w-8 h-8" />,
      title: t('whyMedloopPage.value1Title'),
      description: t('whyMedloopPage.value1Desc'),
      gradient: "gradient-teal"
    },
    {
      icon: <Smartphone className="w-8 h-8" />,
      title: t('whyMedloopPage.value2Title'),
      description: t('whyMedloopPage.value2Desc'),
      gradient: "gradient-blue"
    },
    {
      icon: <Shield className="w-8 h-8" />,
      title: t('whyMedloopPage.value3Title'),
      description: t('whyMedloopPage.value3Desc'),
      gradient: "gradient-purple"
    },
    {
      icon: <Activity className="w-8 h-8" />,
      title: t('whyMedloopPage.value4Title'),
      description: t('whyMedloopPage.value4Desc'),
      gradient: "gradient-pink"
    }
  ];

  const partnerships = [
    {
      category: t('whyMedloopPage.partnership1Category'),
      items: [
        t('whyMedloopPage.partnership1Item1'),
        t('whyMedloopPage.partnership1Item2'),
        t('whyMedloopPage.partnership1Item3'),
        t('whyMedloopPage.partnership1Item4')
      ]
    },
    {
      category: t('whyMedloopPage.partnership2Category'),
      items: [
        t('whyMedloopPage.partnership2Item1'),
        t('whyMedloopPage.partnership2Item2'),
        t('whyMedloopPage.partnership2Item3'),
        t('whyMedloopPage.partnership2Item4')
      ]
    },
    {
      category: t('whyMedloopPage.partnership3Category'),
      items: [
        t('whyMedloopPage.partnership3Item1'),
        t('whyMedloopPage.partnership3Item2'),
        t('whyMedloopPage.partnership3Item3'),
        t('whyMedloopPage.partnership3Item4')
      ]
    },
    {
      category: t('whyMedloopPage.partnership4Category'),
      items: [
        t('whyMedloopPage.partnership4Item1'),
        t('whyMedloopPage.partnership4Item2'),
        t('whyMedloopPage.partnership4Item3'),
        t('whyMedloopPage.partnership4Item4')
      ]
    }
  ];

  return (
    <div className="min-h-screen bg-white">
      {/* CRITICAL DEBUG - THIS SHOULD BE VISIBLE */}
      <div style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        backgroundColor: 'red',
        color: 'white',
        padding: '20px',
        fontSize: '24px',
        fontWeight: 'bold',
        zIndex: 9999,
        textAlign: 'center'
      }}>
        ⚠️ WHY MEDILOOP PAGE IS LOADED ⚠️
      </div>
      
      {/* Hero Section */}
      <div className="relative bg-gradient-to-br from-teal-50 via-white to-blue-50 overflow-hidden">
        <div className="absolute inset-0 bg-grid-pattern opacity-5 pointer-events-none"></div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-32">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div className="space-y-8">
              <div className="bg-red-500 text-white p-4 rounded">
                DEBUG: {t('whyMedloopPage.heroBadge')}
              </div>
              <Badge className="bg-purple-600 hover:bg-purple-600 text-white px-4 py-2 inline-flex items-center gap-2">
                <Sparkles className="w-4 h-4" />
                {t('whyMedloopPage.heroBadge')}
              </Badge>
              
              <div className="space-y-6">
                <h1 className="text-5xl sm:text-6xl lg:text-7xl">
                  <span className="block text-gray-900">{t('whyMedloopPage.heroTitle1')}</span>
                  <span className="block text-transparent bg-clip-text bg-gradient-to-r from-purple-600 to-pink-600">
                    {t('whyMedloopPage.heroTitle2')}
                  </span>
                </h1>
                
                <p className="text-xl text-gray-600 max-w-xl leading-relaxed">
                  {t('whyMedloopPage.heroDescription')}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-4">
                <Button size="lg" className="bg-purple-600 hover:bg-purple-700 text-white px-8 py-6 rounded-xl group">
                  {t('whyMedloopPage.joinLoopButton')}
                  <ArrowRight className="w-5 h-5 ml-2 group-hover:translate-x-1 transition-transform" />
                </Button>
                <Button variant="outline" size="lg" className="border-gray-300 text-gray-700 hover:bg-gray-50 px-8 py-6 rounded-xl">
                  {t('whyMedloopPage.learnMoreButton')}
                </Button>
              </div>

              {/* Trust Stats */}
              <div className="grid grid-cols-3 gap-6 pt-8 border-t border-gray-200">
                <div>
                  <div className="text-3xl text-purple-600">{t('whyMedloopPage.stat1')}</div>
                  <div className="text-sm text-gray-600">{t('whyMedloopPage.stat1Label')}</div>
                </div>
                <div>
                  <div className="text-3xl text-purple-600">{t('whyMedloopPage.stat2')}</div>
                  <div className="text-sm text-gray-600">{t('whyMedloopPage.stat2Label')}</div>
                </div>
                <div>
                  <div className="text-3xl text-purple-600">{t('whyMedloopPage.stat3')}</div>
                  <div className="text-sm text-gray-600">{t('whyMedloopPage.stat3Label')}</div>
                </div>
              </div>
            </div>

            <div className="relative">
              <div className="relative rounded-3xl overflow-hidden shadow-2xl">
                <img 
                  src={heroIllustration} 
                  alt="Doctor consulting with patient"
                  className="w-full h-auto"
                />
              </div>
              {/* Floating elements */}
              <div className="absolute -top-6 -right-6 bg-white p-4 rounded-2xl shadow-xl hidden lg:block">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-green-100 flex items-center justify-center">
                    <CheckCircle className="w-6 h-6 text-green-600" />
                  </div>
                  <div>
                    <div className="text-sm text-gray-900">{t('whyMedloopPage.floatingBadgeTitle')}</div>
                    <div className="text-xs text-gray-500">{t('whyMedloopPage.floatingBadgeSubtitle')}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Our Vision Section */}
      <div className="py-20 sm:py-32 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto space-y-6 mb-16">
            <Badge className="bg-blue-100 text-blue-700 px-4 py-2">{t('whyMedloopPage.visionBadge')}</Badge>
            <h2 className="text-4xl sm:text-5xl text-gray-900">
              {t('whyMedloopPage.visionTitle1')}{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-teal-600 to-blue-600">
                {t('whyMedloopPage.visionTitle2')}
              </span>
            </h2>
            <p className="text-xl text-gray-600 leading-relaxed">
              {t('whyMedloopPage.visionParagraph1')}
            </p>
            <p className="text-lg text-gray-600 leading-relaxed">
              {t('whyMedloopPage.visionParagraph2')}
            </p>
          </div>

          {/* Core Values Grid */}
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8">
            {coreValues.map((value, index) => (
              <div key={index} className="relative group h-full">
                <div className="relative bg-white rounded-2xl sm:rounded-3xl p-6 sm:p-8 shadow-lg hover:shadow-2xl transition-all duration-500 hover:-translate-y-2 border border-gray-100 h-full flex flex-col">
                  <div className={`w-14 h-14 sm:w-16 sm:h-16 rounded-xl sm:rounded-2xl bg-gradient-to-br ${value.gradient} p-3 sm:p-4 mb-4 sm:mb-6 text-white shadow-lg flex-shrink-0`}>
                    {value.icon}
                  </div>
                  <h3 className="text-xl sm:text-2xl mb-3 text-gray-900 flex-shrink-0">{value.title}</h3>
                  <p className="text-gray-600 leading-relaxed flex-grow">{value.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* The Complete Health Cycle */}
      <div className="py-20 sm:py-32 bg-gradient-to-br from-gray-50 to-blue-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto space-y-6 mb-20">
            <Badge className="bg-teal-100 text-teal-700 px-4 py-2">{t('whyMedloopPage.cycleBadge')}</Badge>
            <h2 className="text-4xl sm:text-5xl text-gray-900">
              {t('whyMedloopPage.cycleTitle1')}{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-teal-600 to-blue-600">
                {t('whyMedloopPage.cycleTitle2')}
              </span>
            </h2>
            <p className="text-xl text-gray-600 leading-relaxed">
              {t('whyMedloopPage.cycleDescription')}
            </p>
          </div>

          {/* Health Cycle Steps */}
          <div className="space-y-8">
            {healthCycleSteps.map((step, index) => (
              <div key={index} className={`flex flex-col lg:flex-row gap-8 items-center ${index % 2 === 1 ? 'lg:flex-row-reverse' : ''}`}>
                <div className="flex-1 space-y-4">
                  <div className="flex items-center gap-4">
                    <div className={`w-16 h-16 rounded-2xl bg-gradient-to-br ${step.color} flex items-center justify-center text-white shadow-lg`}>
                      {step.icon}
                    </div>
                    <div>
                      <div className="text-sm text-gray-500">{t('whyMedloopPage.stepLabel')} {step.number}</div>
                      <h3 className="text-2xl text-gray-900">{step.title}</h3>
                    </div>
                  </div>
                  <p className="text-lg text-gray-600 leading-relaxed pl-20">
                    {step.description}
                  </p>
                </div>
                
                <div className="flex-1">
                  {index === 0 && (
                    <div className="relative rounded-2xl overflow-hidden shadow-xl">
                      <ImageWithFallback 
                        src="https://images.unsplash.com/photo-1706777373948-4a6cdce75975?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxoZWFsdGhjYXJlJTIwdGVjaG5vbG9neSUyMGRpZ2l0YWx8ZW58MXx8fHwxNzYxNTIxNTcwfDA&ixlib=rb-4.1.0&q=80&w=1080"
                        alt="Healthcare technology"
                        className="w-full h-80 object-cover"
                      />
                    </div>
                  )}
                  {index === 1 && (
                    <div className="relative rounded-2xl overflow-hidden shadow-xl">
                      <img 
                        src={consultationIllustration} 
                        alt="Medical consultation"
                        className="w-full h-auto"
                      />
                    </div>
                  )}
                  {index === 2 && (
                    <div className="relative rounded-2xl overflow-hidden shadow-xl">
                      <img 
                        src={pharmacyConnectionImage}
                        alt="Pharmacy connection"
                        className="w-full h-auto"
                      />
                    </div>
                  )}
                  {index === 3 && (
                    <div className="relative rounded-2xl overflow-hidden shadow-xl">
                      <img 
                        src={deliveryImage}
                        alt="Pharmacy delivery to your door"
                        className="w-full h-auto"
                      />
                    </div>
                  )}
                  {index === 4 && (
                    <div className="relative rounded-2xl overflow-hidden shadow-xl bg-gray-50 max-w-md mx-auto">
                      <img 
                        src={medicationReminderImage} 
                        alt="Medication reminder notification"
                        className="w-full h-auto"
                      />
                    </div>
                  )}
                </div>

                {index < healthCycleSteps.length - 1 && (
                  <div className="lg:hidden w-full flex justify-center">
                    <div className="w-px h-12 bg-gradient-to-b from-gray-300 to-transparent"></div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* AI & Technology Section */}
      <div className="py-20 sm:py-32 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-16 items-center">
            <div>
              <Badge className="bg-violet-100 text-violet-700 px-4 py-2 mb-6">{t('whyMedloopPage.aiBadge')}</Badge>
              <h2 className="text-4xl sm:text-5xl text-gray-900 mb-6">
                {t('whyMedloopPage.aiTitle1')}{" "}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-violet-600 to-purple-600">
                  {t('whyMedloopPage.aiTitle2')}
                </span>
              </h2>
              <div className="space-y-6 text-lg text-gray-600 leading-relaxed">
                <p>{t('whyMedloopPage.aiParagraph1')}</p>
                <p>{t('whyMedloopPage.aiParagraph2')}</p>
                <p>
                  {t('whyMedloopPage.aiParagraph3')}
                  <strong className="text-gray-900"> {t('whyMedloopPage.aiParagraph3Bold')}</strong>.
                </p>
              </div>

              <div className="mt-8 grid grid-cols-2 gap-6">
                <div className="bg-gradient-to-br from-violet-50 to-purple-50 p-6 rounded-2xl border border-violet-100">
                  <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-violet-500 to-purple-500 flex items-center justify-center mb-4 shadow-lg">
                    <Brain className="w-6 h-6 text-white" />
                  </div>
                  <div className="text-lg text-gray-900">{t('whyMedloopPage.aiCard1Title')}</div>
                  <div className="text-sm text-gray-600">{t('whyMedloopPage.aiCard1Subtitle')}</div>
                </div>
                <div className="bg-gradient-to-br from-teal-50 to-cyan-50 p-6 rounded-2xl border border-teal-100">
                  <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-teal-500 to-cyan-500 flex items-center justify-center mb-4 shadow-lg">
                    <Database className="w-6 h-6 text-white" />
                  </div>
                  <div className="text-lg text-gray-900">{t('whyMedloopPage.aiCard2Title')}</div>
                  <div className="text-sm text-gray-600">{t('whyMedloopPage.aiCard2Subtitle')}</div>
                </div>
              </div>
            </div>

            <div className="relative">
              <div className="relative rounded-2xl overflow-hidden shadow-2xl">
                <ImageWithFallback 
                  src="https://images.unsplash.com/photo-1758691463203-cce9d415b2b5?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxkaWdpdGFsJTIwaGVhbHRoJTIwaW5ub3ZhdGlvbnxlbnwxfHx8fDE3NjE1MjE1NzJ8MA&ixlib=rb-4.1.0&q=80&w=1080"
                  alt="Digital health innovation"
                  className="w-full h-[500px] object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Partnership Network */}
      <div className="py-20 sm:py-32 bg-gradient-to-br from-teal-50 via-white to-blue-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto space-y-6 mb-16">
            <Badge className="bg-teal-100 text-teal-700 px-4 py-2">{t('whyMedloopPage.partnershipBadge')}</Badge>
            <h2 className="text-4xl sm:text-5xl text-gray-900">
              {t('whyMedloopPage.partnershipTitle1')}{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-teal-600 to-blue-600">
                {t('whyMedloopPage.partnershipTitle2')}
              </span>
            </h2>
            <p className="text-xl text-gray-600 leading-relaxed">
              {t('whyMedloopPage.partnershipDescription')}
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8">
            {partnerships.map((partnership, index) => (
              <Card key={index} className="p-6 hover:shadow-lg transition-shadow border-gray-200">
                <h3 className="text-lg text-gray-900 mb-4 pb-4 border-b border-gray-200">
                  {partnership.category}
                </h3>
                <ul className="space-y-3">
                  {partnership.items.map((item, itemIndex) => (
                    <li key={itemIndex} className="flex items-start gap-2 text-gray-600">
                      <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            ))}
          </div>

          {/* Integration Badges */}
          <div className="mt-16 text-center">
            <p className="text-sm text-gray-600 mb-6">{t('whyMedloopPage.keyIntegrationsLabel')}</p>
            <div className="flex flex-wrap justify-center gap-4">
              <Badge variant="outline" className="px-6 py-3 border-teal-200 text-teal-700">
                Dossier Médical Partagé
              </Badge>
              <Badge variant="outline" className="px-6 py-3 border-blue-200 text-blue-700">
                CNS Luxembourg
              </Badge>
              <Badge variant="outline" className="px-6 py-3 border-violet-200 text-violet-700">
                Assurance Maladie France
              </Badge>
              <Badge variant="outline" className="px-6 py-3 border-pink-200 text-pink-700">
                Mutuelles
              </Badge>
            </div>
          </div>
        </div>
      </div>

      {/* Medical Team Collaboration */}
      <div className="py-20 sm:py-32 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-16 items-center">
            <div className="relative">
              <div className="relative rounded-2xl overflow-hidden shadow-2xl">
                <ImageWithFallback 
                  src="https://images.unsplash.com/photo-1758574437870-f83c160efd82?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxtZWRpY2FsJTIwdGVhbSUyMGNvbGxhYm9yYXRpb258ZW58MXx8fHwxNzYxNDg4MDMyfDA&ixlib=rb-4.1.0&q=80&w=1080"
                  alt="Medical team collaboration"
                  className="w-full h-[500px] object-cover"
                />
              </div>
            </div>

            <div>
              <Badge className="bg-blue-100 text-blue-700 px-4 py-2 mb-6">{t('whyMedloopPage.professionalsBadge')}</Badge>
              <h2 className="text-4xl sm:text-5xl text-gray-900 mb-6">
                {t('whyMedloopPage.professionalsTitle1')}{" "}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-teal-600">
                  {t('whyMedloopPage.professionalsTitle2')}
                </span>
              </h2>
              <div className="space-y-6 text-lg text-gray-600 leading-relaxed mb-8">
                <p>{t('whyMedloopPage.professionalsParagraph1')}</p>
                <p>{t('whyMedloopPage.professionalsParagraph2')}</p>
              </div>

              <div className="space-y-4">
                <div className="flex items-center gap-3 p-4 bg-gray-50 rounded-xl">
                  <CheckCircle className="w-6 h-6 text-teal-600 flex-shrink-0" />
                  <span className="text-gray-900">{t('whyMedloopPage.professionalsFeature1')}</span>
                </div>
                <div className="flex items-center gap-3 p-4 bg-gray-50 rounded-xl">
                  <CheckCircle className="w-6 h-6 text-teal-600 flex-shrink-0" />
                  <span className="text-gray-900">{t('whyMedloopPage.professionalsFeature2')}</span>
                </div>
                <div className="flex items-center gap-3 p-4 bg-gray-50 rounded-xl">
                  <CheckCircle className="w-6 h-6 text-teal-600 flex-shrink-0" />
                  <span className="text-gray-900">{t('whyMedloopPage.professionalsFeature3')}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* CTA Section */}
      <div className="py-20 sm:py-32 bg-gradient-to-br from-purple-600 to-pink-600 text-white">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-8">
          <h2 className="text-4xl sm:text-5xl">
            {t('whyMedloopPage.ctaTitle')}
          </h2>
          <p className="text-xl text-purple-50 leading-relaxed">
            {t('whyMedloopPage.ctaDescription')}
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Button size="lg" className="bg-white text-purple-600 hover:bg-gray-100 px-8 py-6 rounded-xl">
              {t('whyMedloopPage.ctaGetStartedButton')}
            </Button>
            <Button size="lg" className="bg-white/20 backdrop-blur-sm border-2 border-white text-white hover:bg-white hover:text-purple-600 px-8 py-6 rounded-xl transition-all">
              {t('whyMedloopPage.ctaContactButton')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}