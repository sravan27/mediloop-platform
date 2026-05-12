import { Heart, Bell, Activity, Calendar, CheckCircle, ArrowRight, Smartphone, TrendingUp, Users, Clock } from "lucide-react";
import { Button } from "./ui/button";
import { ImageWithFallback } from "./figma/ImageWithFallback";
import { Card } from "./ui/card";
import { useLanguage } from "../contexts/LanguageContext";

export function ChronicCareManagementPage() {
  const { t } = useLanguage();
  
  const features = [
    {
      icon: <Bell className="w-6 h-6" />,
      title: t('chronicCare.feature1Title'),
      description: t('chronicCare.feature1Desc')
    },
    {
      icon: <Activity className="w-6 h-6" />,
      title: t('chronicCare.feature2Title'),
      description: t('chronicCare.feature2Desc')
    },
    {
      icon: <Calendar className="w-6 h-6" />,
      title: t('chronicCare.feature3Title'),
      description: t('chronicCare.feature3Desc')
    },
    {
      icon: <Smartphone className="w-6 h-6" />,
      title: t('chronicCare.feature4Title'),
      description: t('chronicCare.feature4Desc')
    },
    {
      icon: <TrendingUp className="w-6 h-6" />,
      title: t('chronicCare.feature5Title'),
      description: t('chronicCare.feature5Desc')
    },
    {
      icon: <Users className="w-6 h-6" />,
      title: t('chronicCare.feature6Title'),
      description: t('chronicCare.feature6Desc')
    }
  ];

  const steps = [
    {
      number: 1,
      title: t('chronicCare.step1Title'),
      description: t('chronicCare.step1Desc'),
      image: "https://images.unsplash.com/photo-1576091160550-2173dba999ef?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxjYWxlbmRhciUyMGFwcG9pbnRtZW50JTIwYm9va2luZ3xlbnwxfHx8fDE3NjE4MDAyNDZ8MA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral"
    },
    {
      number: 2,
      title: t('chronicCare.step2Title'),
      description: t('chronicCare.step2Desc'),
      image: "https://images.unsplash.com/photo-1700832082200-af7deeb63d9b?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxjaHJvbmljJTIwZGlzZWFzZSUyMG1hbmFnZW1lbnQlMjBtb25pdG9yaW5nfGVufDF8fHx8MTc2MTgwMDI0Nnww&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral"
    },
    {
      number: 3,
      title: t('chronicCare.step3Title'),
      description: t('chronicCare.step3Desc'),
      image: "https://images.unsplash.com/photo-1655823969846-6101948ceb1a?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxwcmVzY3JpcHRpb24lMjBtZWRpY2F0aW9uJTIwZGVsaXZlcnl8ZW58MXx8fHwxNzYxNTMzNTI2fDA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral"
    },
    {
      number: 4,
      title: t('chronicCare.step4Title'),
      description: t('chronicCare.step4Desc'),
      image: "https://images.unsplash.com/photo-1631217868264-e5b90bb7e133?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxkb2N0b3IlMjBwYXRpZW50JTIwY29uc3VsdGF0aW9ufGVufDF8fHx8MTc2MTQ1NzQxNHww&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral"
    }
  ];

  const conditions = [
    {
      title: t('chronicCare.condition1Title'),
      description: t('chronicCare.condition1Desc'),
      icon: <Activity className="w-5 h-5" />
    },
    {
      title: t('chronicCare.condition2Title'),
      description: t('chronicCare.condition2Desc'),
      icon: <Heart className="w-5 h-5" />
    },
    {
      title: t('chronicCare.condition3Title'),
      description: t('chronicCare.condition3Desc'),
      icon: <Activity className="w-5 h-5" />
    },
    {
      title: t('chronicCare.condition4Title'),
      description: t('chronicCare.condition4Desc'),
      icon: <Heart className="w-5 h-5" />
    },
    {
      title: t('chronicCare.condition5Title'),
      description: t('chronicCare.condition5Desc'),
      icon: <Activity className="w-5 h-5" />
    },
    {
      title: t('chronicCare.condition6Title'),
      description: t('chronicCare.condition6Desc'),
      icon: <Heart className="w-5 h-5" />
    }
  ];

  const benefits = [
    t('chronicCare.benefit1'),
    t('chronicCare.benefit2'),
    t('chronicCare.benefit3'),
    t('chronicCare.benefit4'),
    t('chronicCare.benefit5'),
    t('chronicCare.benefit6')
  ];

  return (
    <div className="bg-white">
      {/* Hero Section */}
      <section className="relative bg-gradient-to-br from-rose-50 via-violet-50 to-blue-50 py-24">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto space-y-6">
            <div className="inline-flex items-center justify-center w-20 h-20 rounded-3xl bg-gradient-to-br from-rose-500 to-violet-500 text-white shadow-lg mb-4">
              <Heart className="w-10 h-10" />
            </div>
            <h1 className="text-5xl text-gray-900">{t('chronicCare.title')}</h1>
            <p className="text-xl text-gray-600">
              {t('chronicCare.subtitle')}
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center pt-6">
              <Button className="bg-gradient-to-r from-rose-600 to-violet-600 hover:from-rose-700 hover:to-violet-700 text-white px-10 py-6 text-lg rounded-xl shadow-xl">
                {t('chronicCare.getStarted')}
                <ArrowRight className="ml-2 w-5 h-5" />
              </Button>
              <Button variant="outline" className="border-2 border-rose-600 text-rose-600 hover:bg-rose-50 px-10 py-6 text-lg rounded-xl">
                {t('chronicCare.learnMore')}
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-4xl text-gray-900 mb-4">{t('chronicCare.howItWorks')}</h2>
            <p className="text-xl text-gray-600">
              {t('chronicCare.howItWorksSubtitle')}
            </p>
          </div>

          <div className="space-y-24">
            {steps.map((step, index) => (
              <div 
                key={index}
                className={`flex flex-col ${index % 2 === 0 ? 'lg:flex-row' : 'lg:flex-row-reverse'} gap-12 items-center`}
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
                      <span className="text-2xl bg-gradient-to-r from-rose-600 to-violet-600 bg-clip-text text-transparent">{step.number}</span>
                    </div>
                  </div>
                </div>
                <div className="flex-1 space-y-6">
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
      <section className="py-20 bg-gradient-to-br from-gray-50 to-rose-50">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl text-gray-900 mb-4">{t('chronicCare.comprehensiveTools')}</h2>
            <p className="text-lg text-gray-600">
              {t('chronicCare.comprehensiveToolsSubtitle')}
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8 max-w-6xl mx-auto">
            {features.map((feature, index) => (
              <Card key={index} className="p-6 bg-white border-0 shadow-lg hover:shadow-xl transition-shadow">
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-gradient-to-br from-rose-100 to-violet-100 text-rose-600 mb-4">
                  {feature.icon}
                </div>
                <h3 className="text-xl text-gray-900 mb-2">{feature.title}</h3>
                <p className="text-gray-600">{feature.description}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Conditions Section */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl text-gray-900 mb-4">{t('chronicCare.conditionsSupport')}</h2>
            <p className="text-lg text-gray-600">
              {t('chronicCare.conditionsSupportSubtitle')}
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-5xl mx-auto">
            {conditions.map((condition, index) => (
              <div key={index} className="flex items-start gap-3 p-4 rounded-xl hover:bg-rose-50 transition-colors">
                <div className="text-rose-600 mt-1">
                  {condition.icon}
                </div>
                <div>
                  <h4 className="text-gray-900 mb-1">{condition.title}</h4>
                  <p className="text-sm text-gray-600">{condition.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Benefits Section */}
      <section className="py-20 bg-gradient-to-br from-gray-50 to-violet-50">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl text-gray-900 mb-4">{t('chronicCare.benefitsTitle')}</h2>
            <p className="text-lg text-gray-600">
              {t('chronicCare.benefitsSubtitle')}
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-4xl mx-auto">
            {benefits.map((benefit, index) => (
              <div key={index} className="flex items-start gap-3 p-4 rounded-xl bg-white shadow-md">
                <div className="text-teal-600 mt-1">
                  <CheckCircle className="w-5 h-5" />
                </div>
                <p className="text-gray-900">{benefit}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Reminder System Highlight */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="max-w-4xl mx-auto text-center space-y-6">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-rose-500 to-violet-500 text-white shadow-lg mb-4">
              <Bell className="w-8 h-8" />
            </div>
            <h2 className="text-3xl text-gray-900">{t('chronicCare.smartReminders')}</h2>
            <p className="text-lg text-gray-600">
              {t('chronicCare.smartRemindersDesc')}
            </p>
            <div className="flex flex-wrap justify-center gap-4 pt-4">
              <div className="px-6 py-3 bg-gradient-to-br from-rose-50 to-violet-50 rounded-xl">
                <span className="text-sm text-gray-700">📱 {t('chronicCare.pushNotifications')}</span>
              </div>
              <div className="px-6 py-3 bg-gradient-to-br from-rose-50 to-violet-50 rounded-xl">
                <span className="text-sm text-gray-700">📧 {t('chronicCare.emailReminders')}</span>
              </div>
              <div className="px-6 py-3 bg-gradient-to-br from-rose-50 to-violet-50 rounded-xl">
                <span className="text-sm text-gray-700">💬 {t('chronicCare.smsAlerts')}</span>
              </div>
              <div className="px-6 py-3 bg-gradient-to-br from-rose-50 to-violet-50 rounded-xl">
                <span className="text-sm text-gray-700">⏰ {t('chronicCare.customSchedules')}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 bg-gradient-to-br from-rose-600 to-violet-600">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 text-center">
          <div className="max-w-3xl mx-auto space-y-8">
            <h2 className="text-4xl text-white">{t('chronicCare.ctaTitle')}</h2>
            <p className="text-xl text-rose-50">
              {t('chronicCare.ctaSubtitle')}
            </p>
            <Button className="bg-white text-rose-600 hover:bg-gray-100 px-10 py-6 text-lg rounded-xl shadow-xl">
              {t('chronicCare.startCarePlan')}
              <ArrowRight className="ml-2 w-5 h-5" />
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}