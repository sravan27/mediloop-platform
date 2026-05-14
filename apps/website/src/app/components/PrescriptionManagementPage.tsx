import { FileText, Shield, Smartphone, Clock, CheckCircle, ArrowRight, Lock, Bell, Package } from "lucide-react";
import { Button } from "./ui/button";
import { ImageWithFallback } from "./figma/ImageWithFallback";
import { Card } from "./ui/card";
import { useLanguage } from "../contexts/LanguageContext";

export function PrescriptionManagementPage() {
  const { t } = useLanguage();
  
  const features = [
    {
      icon: <Lock className="w-6 h-6" />,
      title: t('prescriptions.feature1Title'),
      description: t('prescriptions.feature1Desc')
    },
    {
      icon: <Smartphone className="w-6 h-6" />,
      title: t('prescriptions.feature2Title'),
      description: t('prescriptions.feature2Desc')
    },
    {
      icon: <Bell className="w-6 h-6" />,
      title: t('prescriptions.feature3Title'),
      description: t('prescriptions.feature3Desc')
    },
    {
      icon: <Package className="w-6 h-6" />,
      title: t('prescriptions.feature4Title'),
      description: t('prescriptions.feature4Desc')
    },
    {
      icon: <Shield className="w-6 h-6" />,
      title: t('prescriptions.feature5Title'),
      description: t('prescriptions.feature5Desc')
    },
    {
      icon: <Clock className="w-6 h-6" />,
      title: t('prescriptions.feature6Title'),
      description: t('prescriptions.feature6Desc')
    }
  ];

  const steps = [
    {
      number: 1,
      title: t('prescriptions.step1Title'),
      description: t('prescriptions.step1Desc'),
      image: "https://images.unsplash.com/photo-1758691462749-a95ce1bd7f96?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxkaWdpdGFsJTIwcHJlc2NyaXB0aW9uJTIwbWVkaWNhbHxlbnwxfHx8fDE3NjE4MDAyNDV8MA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral"
    },
    {
      number: 2,
      title: t('prescriptions.step2Title'),
      description: t('prescriptions.step2Desc'),
      image: "https://images.unsplash.com/photo-1655823969846-6101948ceb1a?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxwcmVzY3JpcHRpb24lMjBtZWRpY2F0aW9uJTIwZGVsaXZlcnl8ZW58MXx8fHwxNzYxNTMzNTI2fDA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral"
    },
    {
      number: 3,
      title: t('prescriptions.step3Title'),
      description: t('prescriptions.step3Desc'),
      image: "https://images.unsplash.com/photo-1592494645549-b24c87c42151?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxwaGFybWFjeSUyMHN0b3JlZnJvbnR8ZW58MXx8fHwxNzYxNTMzNTI1fDA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral"
    },
    {
      number: 4,
      title: t('prescriptions.step4Title'),
      description: t('prescriptions.step4Desc'),
      image: "https://images.unsplash.com/photo-1586528243235-c6e6c4a4ccbf?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxtZWRpY2F0aW9uJTIwZGVsaXZlcnklMjBwYWNrYWdlfGVufDF8fHx8MTc2MTgwMDI0Nnww&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral"
    }
  ];

  const benefits = [
    {
      title: t('prescriptions.benefit1Title'),
      description: t('prescriptions.benefit1Desc'),
      icon: <CheckCircle className="w-5 h-5" />
    },
    {
      title: t('prescriptions.benefit2Title'),
      description: t('prescriptions.benefit2Desc'),
      icon: <CheckCircle className="w-5 h-5" />
    },
    {
      title: t('prescriptions.benefit3Title'),
      description: t('prescriptions.benefit3Desc'),
      icon: <CheckCircle className="w-5 h-5" />
    },
    {
      title: t('prescriptions.benefit4Title'),
      description: t('prescriptions.benefit4Desc'),
      icon: <CheckCircle className="w-5 h-5" />
    },
    {
      title: t('prescriptions.benefit5Title'),
      description: t('prescriptions.benefit5Desc'),
      icon: <CheckCircle className="w-5 h-5" />
    },
    {
      title: t('prescriptions.benefit6Title'),
      description: t('prescriptions.benefit6Desc'),
      icon: <CheckCircle className="w-5 h-5" />
    }
  ];

  return (
    <div className="bg-white">
      {/* Hero Section */}
      <section className="relative bg-gradient-to-br from-teal-50 via-blue-50 to-violet-50 py-24">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto space-y-6">
            <div className="inline-flex items-center justify-center w-20 h-20 rounded-3xl bg-gradient-to-br from-teal-500 to-blue-500 text-white shadow-lg mb-4">
              <FileText className="w-10 h-10" />
            </div>
            <h1 className="text-5xl text-gray-900">{t('prescriptions.title')}</h1>
            <p className="text-xl text-gray-600">
              {t('prescriptions.subtitle')}
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center pt-6">
              <Button className="bg-gradient-to-r from-teal-600 to-blue-600 hover:from-teal-700 hover:to-blue-700 text-white px-10 py-6 text-lg rounded-xl shadow-xl">
                {t('prescriptions.getStarted')}
                <ArrowRight className="ml-2 w-5 h-5" />
              </Button>
              <Button variant="outline" className="border-2 border-teal-600 text-teal-600 hover:bg-teal-50 px-10 py-6 text-lg rounded-xl">
                {t('prescriptions.viewDemo')}
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-4xl text-gray-900 mb-4">{t('prescriptions.howItWorks')}</h2>
            <p className="text-xl text-gray-600">
              {t('prescriptions.howItWorksSubtitle')}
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
                      <span className="text-2xl bg-gradient-to-r from-teal-600 to-blue-600 bg-clip-text text-transparent">{step.number}</span>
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
      <section className="py-20 bg-gradient-to-br from-gray-50 to-teal-50">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl text-gray-900 mb-4">{t('prescriptions.powerfulFeatures')}</h2>
            <p className="text-lg text-gray-600">
              {t('prescriptions.powerfulFeaturesSubtitle')}
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8 max-w-6xl mx-auto">
            {features.map((feature, index) => (
              <Card key={index} className="p-6 bg-white border-0 shadow-lg hover:shadow-xl transition-shadow">
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-gradient-to-br from-teal-100 to-blue-100 text-teal-600 mb-4">
                  {feature.icon}
                </div>
                <h3 className="text-xl text-gray-900 mb-2">{feature.title}</h3>
                <p className="text-gray-600">{feature.description}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Benefits Section */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl text-gray-900 mb-4">{t('prescriptions.whyGoDigital')}</h2>
            <p className="text-lg text-gray-600">
              {t('prescriptions.whyGoDigitalSubtitle')}
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-5xl mx-auto">
            {benefits.map((benefit, index) => (
              <div key={index} className="flex items-start gap-3 p-4 rounded-xl hover:bg-teal-50 transition-colors">
                <div className="text-teal-600 mt-1">
                  {benefit.icon}
                </div>
                <div>
                  <h4 className="text-gray-900 mb-1">{benefit.title}</h4>
                  <p className="text-sm text-gray-600">{benefit.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Security Section */}
      <section className="py-20 bg-gradient-to-br from-gray-50 to-blue-50">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="max-w-4xl mx-auto text-center space-y-6">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-teal-500 to-blue-500 text-white shadow-lg mb-4">
              <Shield className="w-8 h-8" />
            </div>
            <h2 className="text-3xl text-gray-900">{t('prescriptions.securedCompliant')}</h2>
            <p className="text-lg text-gray-600">
              {t('prescriptions.securedCompliantDesc')}
            </p>
            <div className="flex flex-wrap justify-center gap-4 pt-4">
              <div className="px-6 py-3 bg-white rounded-xl shadow-md">
                <span className="text-sm text-gray-600">🔒 {t('prescriptions.encryption')}</span>
              </div>
              <div className="px-6 py-3 bg-white rounded-xl shadow-md">
                <span className="text-sm text-gray-600">✓ {t('prescriptions.gdprCompliant')}</span>
              </div>
              <div className="px-6 py-3 bg-white rounded-xl shadow-md">
                <span className="text-sm text-gray-600">🏥 {t('prescriptions.healthcareCertified')}</span>
              </div>
              <div className="px-6 py-3 bg-white rounded-xl shadow-md">
                <span className="text-sm text-gray-600">🔐 {t('prescriptions.digitalSignatures')}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 bg-gradient-to-br from-teal-600 to-blue-600">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 text-center">
          <div className="max-w-3xl mx-auto space-y-8">
            <h2 className="text-4xl text-white">{t('prescriptions.ctaTitle')}</h2>
            <p className="text-xl text-teal-50">
              {t('prescriptions.ctaSubtitle')}
            </p>
            <Button className="bg-white text-teal-600 hover:bg-gray-100 px-10 py-6 text-lg rounded-xl shadow-xl">
              {t('prescriptions.signUpNow')}
              <ArrowRight className="ml-2 w-5 h-5" />
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}