import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import guidelinesHeroImage from "figma:asset/bdd137daec5985a64aafd35a3f4f5bbb317425bd.png";
import { Users, MessageSquare, Pill, Calendar, Clock, FileCheck, AlertTriangle, ThumbsUp, BookOpen, ArrowRight, CheckCircle2, Shield } from "lucide-react";
import { useLanguage } from "../contexts/LanguageContext";

export function GuidelinesPage() {
  const { t } = useLanguage();
  
  const stats = [
    { value: "95%", label: t('guidelinesPage.stat1') },
    { value: "50K+", label: t('guidelinesPage.stat4') },
    { value: "4.8/5", label: t('guidelinesPage.stat5') },
    { value: t('guidelinesPage.stat2'), label: t('guidelinesPage.stat3') }
  ];

  const guidelineCategories = [
    {
      icon: Users,
      title: t('guidelinesPage.category1Title'),
      description: t('guidelinesPage.category1Desc'),
      color: "from-blue-100 to-indigo-100",
      iconColor: "text-blue-600"
    },
    {
      icon: MessageSquare,
      title: t('guidelinesPage.category2Title'),
      description: t('guidelinesPage.category2Desc'),
      color: "from-teal-100 to-cyan-100",
      iconColor: "text-teal-600"
    },
    {
      icon: Pill,
      title: t('guidelinesPage.category3Title'),
      description: t('guidelinesPage.category3Desc'),
      color: "from-purple-100 to-pink-100",
      iconColor: "text-purple-600"
    },
    {
      icon: Calendar,
      title: t('guidelinesPage.category4Title'),
      description: t('guidelinesPage.category4Desc'),
      color: "from-green-100 to-emerald-100",
      iconColor: "text-green-600"
    }
  ];

  const communityGuidelines = [
    {
      title: t('guidelinesPage.communityGuideline1Title'),
      points: [
        t('guidelinesPage.communityGuideline1Point1'),
        t('guidelinesPage.communityGuideline1Point2'),
        t('guidelinesPage.communityGuideline1Point3'),
        t('guidelinesPage.communityGuideline1Point4')
      ]
    },
    {
      title: t('guidelinesPage.communityGuideline2Title'),
      points: [
        t('guidelinesPage.communityGuideline2Point1'),
        t('guidelinesPage.communityGuideline2Point2'),
        t('guidelinesPage.communityGuideline2Point3'),
        t('guidelinesPage.communityGuideline2Point4')
      ]
    },
    {
      title: t('guidelinesPage.communityGuideline3Title'),
      points: [
        t('guidelinesPage.communityGuideline3Point1'),
        t('guidelinesPage.communityGuideline3Point2'),
        t('guidelinesPage.communityGuideline3Point3'),
        t('guidelinesPage.communityGuideline3Point4')
      ]
    },
    {
      title: t('guidelinesPage.communityGuideline4Title'),
      points: [
        t('guidelinesPage.communityGuideline4Point1'),
        t('guidelinesPage.communityGuideline4Point2'),
        t('guidelinesPage.communityGuideline4Point3'),
        t('guidelinesPage.communityGuideline4Point4')
      ]
    }
  ];

  const teleconsultationGuidelines = [
    {
      icon: Clock,
      title: t('guidelinesPage.teleconsultation1Title'),
      items: [
        t('guidelinesPage.teleconsultation1Item1'),
        t('guidelinesPage.teleconsultation1Item2'),
        t('guidelinesPage.teleconsultation1Item3'),
        t('guidelinesPage.teleconsultation1Item4'),
        t('guidelinesPage.teleconsultation1Item5')
      ]
    },
    {
      icon: MessageSquare,
      title: t('guidelinesPage.teleconsultation2Title'),
      items: [
        t('guidelinesPage.teleconsultation2Item1'),
        t('guidelinesPage.teleconsultation2Item2'),
        t('guidelinesPage.teleconsultation2Item3'),
        t('guidelinesPage.teleconsultation2Item4'),
        t('guidelinesPage.teleconsultation2Item5')
      ]
    },
    {
      icon: FileCheck,
      title: t('guidelinesPage.teleconsultation3Title'),
      items: [
        t('guidelinesPage.teleconsultation3Item1'),
        t('guidelinesPage.teleconsultation3Item2'),
        t('guidelinesPage.teleconsultation3Item3'),
        t('guidelinesPage.teleconsultation3Item4'),
        t('guidelinesPage.teleconsultation3Item5')
      ]
    }
  ];

  const prescriptionGuidelines = [
    {
      title: t('guidelinesPage.prescription1Title'),
      description: t('guidelinesPage.prescription1Desc')
    },
    {
      title: t('guidelinesPage.prescription2Title'),
      description: t('guidelinesPage.prescription2Desc')
    },
    {
      title: t('guidelinesPage.prescription3Title'),
      description: t('guidelinesPage.prescription3Desc')
    },
    {
      title: t('guidelinesPage.prescription4Title'),
      description: t('guidelinesPage.prescription4Desc')
    }
  ];

  const bookingPolicies = [
    {
      title: t('guidelinesPage.booking1Title'),
      description: t('guidelinesPage.booking1Desc'),
      icon: Calendar
    },
    {
      title: t('guidelinesPage.booking2Title'),
      description: t('guidelinesPage.booking2Desc'),
      icon: Clock
    },
    {
      title: t('guidelinesPage.booking3Title'),
      description: t('guidelinesPage.booking3Desc'),
      icon: AlertTriangle
    },
    {
      title: t('guidelinesPage.booking4Title'),
      description: t('guidelinesPage.booking4Desc'),
      icon: ThumbsUp
    }
  ];

  return (
    <div className="bg-white">
      {/* Hero Section with Image and Stats */}
      <section className="relative bg-gradient-to-br from-blue-50 via-indigo-50 to-violet-50 overflow-hidden">
        <div className="absolute inset-0 bg-grid-pattern opacity-5 pointer-events-none"></div>
        
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            {/* Left Content */}
            <div className="space-y-8">
              <Badge className="bg-blue-600 hover:bg-blue-600 text-white px-4 py-2 inline-flex items-center gap-2">
                <BookOpen className="w-4 h-4" />
                {t('guidelinesPage.badge')}
              </Badge>
              
              <div className="space-y-6">
                <h1 className="text-5xl sm:text-6xl lg:text-7xl">
                  <span className="block text-gray-900">{t('guidelinesPage.hero1')}</span>
                  <span className="block text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-indigo-600">
                    {t('guidelinesPage.hero2')}
                  </span>
                </h1>
                
                <p className="text-xl text-gray-600 max-w-xl">
                  {t('guidelinesPage.heroDesc')}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-4 pt-4">
                <Button size="lg" className="bg-blue-600 hover:bg-blue-700 text-white px-8 py-6 rounded-xl group">
                  {t('guidelinesPage.getStarted')}
                  <ArrowRight className="w-5 h-5 ml-2 group-hover:translate-x-1 transition-transform" />
                </Button>
                <Button variant="outline" size="lg" className="border-gray-300 text-gray-700 hover:bg-gray-50 px-8 py-6 rounded-xl">
                  {t('guidelinesPage.contactSupport')}
                </Button>
              </div>

              {/* Stats */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 pt-8">
                {stats.map((stat, index) => (
                  <div key={index} className="text-center lg:text-left">
                    <div className="text-3xl sm:text-4xl text-blue-600 mb-1">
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
            <div className="relative hidden lg:block w-auto mx-auto">
              <div className="relative rounded-3xl overflow-hidden shadow-2xl h-[360px] w-auto bg-gradient-to-br from-blue-50 to-indigo-50">
                <img
                  src={guidelinesHeroImage}
                  alt="Healthcare Guidelines"
                  className="h-full w-auto object-contain object-center"
                />
              </div>
              
              {/* Floating Card - Top Right */}
              <div className="absolute -top-6 -right-6 bg-white rounded-2xl shadow-xl p-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center">
                    <CheckCircle2 className="w-6 h-6 text-blue-600" />
                  </div>
                  <div>
                    <div className="text-sm text-gray-900">{t('guidelinesPage.floatingBestPractices')}</div>
                    <div className="text-xs text-gray-500">{t('guidelinesPage.floatingEasyToFollow')}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Categories Overview */}
      <section className="py-20 sm:py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {guidelineCategories.map((category, index) => {
              const Icon = category.icon;
              return (
                <div 
                  key={index}
                  className="bg-white rounded-3xl p-8 shadow-sm border-2 border-gray-100 hover:shadow-2xl hover:border-teal-500 transition-all duration-300 text-center"
                >
                  <div className={`inline-flex items-center justify-center w-16 h-16 bg-gradient-to-br ${category.color} rounded-2xl mb-4 shadow-xl`}>
                    <Icon className={`w-8 h-8 ${category.iconColor}`} />
                  </div>
                  <h3 className="text-xl text-gray-900 mb-2">
                    {category.title}
                  </h3>
                  <p className="text-gray-600">
                    {category.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Community Guidelines */}
      <section className="py-20 sm:py-24 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center mb-16">
              <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-br from-teal-500 to-blue-500 rounded-2xl mb-6 shadow-xl">
                <Users className="w-8 h-8 text-white" />
              </div>
              <h2 className="text-4xl sm:text-5xl text-gray-900 mb-6">
                {t('guidelinesPage.communityTitle')}
              </h2>
              <p className="text-xl text-gray-600">
                {t('guidelinesPage.communityDesc')}
              </p>
            </div>

            <div className="space-y-6">
              {communityGuidelines.map((section, index) => (
                <div 
                  key={index}
                  className="bg-white rounded-3xl p-8 shadow-sm border-2 border-gray-100 hover:shadow-lg transition-all duration-300"
                >
                  <h3 className="text-2xl text-gray-900 mb-5">
                    {section.title}
                  </h3>
                  <ul className="space-y-4">
                    {section.points.map((point, pointIndex) => (
                      <li key={pointIndex} className="flex gap-3 items-start">
                        <div className="w-1.5 h-1.5 bg-teal-500 rounded-full mt-2 flex-shrink-0"></div>
                        <span className="text-gray-700">{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
        </div>
      </section>

      {/* Teleconsultation Guidelines */}
      <section className="py-20 sm:py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-br from-teal-500 to-blue-500 rounded-2xl mb-6 shadow-xl">
              <MessageSquare className="w-8 h-8 text-white" />
            </div>
            <h2 className="text-4xl sm:text-5xl text-gray-900 mb-6">
              {t('guidelinesPage.teleconsultationTitle')}
            </h2>
            <p className="text-xl text-gray-600">
              {t('guidelinesPage.teleconsultationDesc')}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {teleconsultationGuidelines.map((section, index) => {
              const Icon = section.icon;
              return (
                <div 
                  key={index}
                  className="bg-white rounded-3xl p-8 shadow-sm border-2 border-gray-100 hover:shadow-2xl hover:border-teal-500 transition-all duration-300"
                >
                  <div className="inline-flex items-center justify-center w-14 h-14 bg-gradient-to-br from-teal-100 to-cyan-100 rounded-2xl mb-5 shadow-xl">
                    <Icon className="w-7 h-7 text-teal-600" />
                  </div>
                  <h3 className="text-xl text-gray-900 mb-5">
                    {section.title}
                  </h3>
                  <ul className="space-y-3">
                    {section.items.map((item, itemIndex) => (
                      <li key={itemIndex} className="flex gap-2 items-start">
                        <span className="text-teal-500 mt-1">✓</span>
                        <span className="text-gray-700">{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Prescription Guidelines */}
      <section className="py-20 sm:py-24 bg-gradient-to-br from-purple-50 via-pink-50 to-purple-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center mb-16">
              <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-br from-teal-500 to-blue-500 rounded-2xl mb-6 shadow-xl">
                <Pill className="w-8 h-8 text-white" />
              </div>
              <h2 className="text-4xl sm:text-5xl text-gray-900 mb-6">
                {t('guidelinesPage.prescriptionTitle')}
              </h2>
              <p className="text-xl text-gray-600">
                {t('guidelinesPage.prescriptionDesc')}
              </p>
            </div>

            <div className="space-y-6">
              {prescriptionGuidelines.map((guideline, index) => (
                <div 
                  key={index}
                  className="bg-white rounded-3xl p-8 shadow-sm border-2 border-gray-100 hover:shadow-lg transition-all duration-300"
                >
                  <h3 className="text-xl text-gray-900 mb-3">
                    {guideline.title}
                  </h3>
                  <p className="text-gray-700 leading-relaxed">
                    {guideline.description}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-8 bg-gradient-to-br from-purple-50 to-indigo-50 border-2 border-purple-200 rounded-3xl p-8">
              <div className="flex items-start gap-4">
                <Shield className="w-8 h-8 flex-shrink-0 mt-1 text-purple-600" />
                <div>
                  <h3 className="mb-3 text-purple-900">
                    {t('guidelinesPage.prescriptionReminderTitle')}
                  </h3>
                  <p className="text-purple-800 text-sm leading-relaxed">
                    {t('guidelinesPage.prescriptionReminderText')}
                  </p>
                </div>
              </div>
            </div>
        </div>
      </section>

      {/* Booking and Scheduling Policies */}
      <section className="py-20 sm:py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center mb-16">
              <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-br from-teal-500 to-blue-500 rounded-2xl mb-6 shadow-xl">
                <Calendar className="w-8 h-8 text-white" />
              </div>
              <h2 className="text-4xl sm:text-5xl text-gray-900 mb-6">
                {t('guidelinesPage.bookingTitle')}
              </h2>
              <p className="text-xl text-gray-600">
                {t('guidelinesPage.bookingDesc')}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {bookingPolicies.map((policy, index) => {
                const Icon = policy.icon;
                return (
                  <div 
                    key={index}
                    className="bg-white rounded-3xl p-8 shadow-sm border-2 border-gray-100 hover:shadow-lg transition-all duration-300"
                  >
                    <div className="inline-flex items-center justify-center w-12 h-12 bg-gradient-to-br from-green-100 to-emerald-100 rounded-xl mb-4 shadow-xl">
                      <Icon className="w-6 h-6 text-green-600" />
                    </div>
                    <h3 className="text-xl text-gray-900 mb-3">
                      {policy.title}
                    </h3>
                    <p className="text-gray-700 leading-relaxed">
                      {policy.description}
                    </p>
                  </div>
                );
              })}
            </div>
        </div>
      </section>

      {/* Enforcement and Violations */}
      <section className="py-20 sm:py-24 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="bg-white rounded-3xl p-10 shadow-sm border-2 border-gray-100">
              <div className="text-center mb-12">
                <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-br from-teal-500 to-blue-500 rounded-2xl mb-6 shadow-xl">
                  <AlertTriangle className="w-8 h-8 text-white" />
                </div>
                <h2 className="text-4xl text-gray-900 mb-4">
                  {t('guidelinesPage.enforcementTitle')}
                </h2>
                <p className="text-lg text-gray-600">
                  {t('guidelinesPage.enforcementDesc')}
                </p>
              </div>

              <div className="space-y-4 max-w-2xl mx-auto">
                <div className="p-6 bg-gray-50 rounded-2xl border border-gray-200 hover:shadow-md transition-all duration-300">
                  <h3 className="text-gray-900 mb-2">
                    {t('guidelinesPage.enforcement1Title')}
                  </h3>
                  <p className="text-gray-700">
                    {t('guidelinesPage.enforcement1Desc')}
                  </p>
                </div>
                <div className="p-6 bg-yellow-50 rounded-2xl border border-yellow-200 hover:shadow-md transition-all duration-300">
                  <h3 className="text-gray-900 mb-2">
                    {t('guidelinesPage.enforcement2Title')}
                  </h3>
                  <p className="text-gray-700">
                    {t('guidelinesPage.enforcement2Desc')}
                  </p>
                </div>
                <div className="p-6 bg-red-50 rounded-2xl border border-red-200 hover:shadow-md transition-all duration-300">
                  <h3 className="text-gray-900 mb-2">
                    {t('guidelinesPage.enforcement3Title')}
                  </h3>
                  <p className="text-gray-700">
                    {t('guidelinesPage.enforcement3Desc')}
                  </p>
                </div>
              </div>

              <div className="mt-8 p-6 bg-blue-50 rounded-2xl text-center border border-blue-200 hover:shadow-md transition-all duration-300">
                <p className="text-gray-700">
                  {t('guidelinesPage.enforcementReportText')} <span className="text-blue-600 font-medium">support@mediloop.com</span>
                </p>
              </div>
            </div>
        </div>
      </section>

      {/* Questions Section */}
      <section className="py-20 sm:py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <h2 className="text-4xl sm:text-5xl text-gray-900 mb-6">
              {t('guidelinesPage.questionsTitle')}
            </h2>
            <p className="text-xl text-gray-600 mb-12">
              {t('guidelinesPage.questionsDesc')}
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Button size="lg" className="bg-gradient-to-r from-teal-600 to-blue-600 hover:from-teal-700 hover:to-blue-700 text-white px-10 py-6 text-lg rounded-xl shadow-xl">
                {t('guidelinesPage.contactSupport')}
              </Button>
              <Button 
                variant="outline" 
                size="lg" 
                className="border-2 border-gray-300 text-gray-700 hover:border-teal-600 hover:text-teal-600 px-10 py-6 text-lg rounded-xl"
                onClick={() => window.location.href = '#/help'}
              >
                {t('guidelinesPage.viewFAQ')}
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}