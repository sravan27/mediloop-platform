import { Shield, FileText, Truck, CreditCard, CheckCircle, ArrowRight, QrCode, Gift, Pill } from "lucide-react";
import { Button } from "./ui/button";
import { ImageWithFallback } from "./figma/ImageWithFallback";
import { Card } from "./ui/card";
import { useLanguage } from "../contexts/LanguageContext";
import deliveryImage from "figma:asset/d360c8b2307f2390495574c0796b2c98ecc891dc.png";
import pharmacistHeroImage from "figma:asset/c635b651c6bd0f26e381d000e936dbb3cf1875c1.png";

export function ForPharmacistsPage() {
  const { t } = useLanguage();
  
  const steps = [
    {
      number: 1,
      icon: <Shield className="w-8 h-8" />,
      title: t('forPharmacistsPage.step1Title'),
      description: t('forPharmacistsPage.step1Desc'),
      image: "https://images.unsplash.com/photo-1651235732694-0d057ace2f30?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxkaWdpdGFsJTIwYXV0aGVudGljYXRpb24lMjBzZWN1cmV8ZW58MXx8fHwxNzYxNTMzNTI2fDA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral"
    },
    {
      number: 2,
      icon: <FileText className="w-8 h-8" />,
      title: t('forPharmacistsPage.step2Title'),
      description: t('forPharmacistsPage.step2Desc'),
      image: "https://images.unsplash.com/photo-1655823969846-6101948ceb1a?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxwcmVzY3JpcHRpb24lMjBtZWRpY2F0aW9uJTIwZGVsaXZlcnl8ZW58MXx8fHwxNzYxNTMzNTI2fDA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral"
    },
    {
      number: 3,
      icon: <Truck className="w-8 h-8" />,
      title: t('forPharmacistsPage.step3Title'),
      description: t('forPharmacistsPage.step3Desc'),
      image: deliveryImage
    },
    {
      number: 4,
      icon: <CreditCard className="w-8 h-8" />,
      title: t('forPharmacistsPage.step4Title'),
      description: t('forPharmacistsPage.step4Desc'),
      image: "https://images.unsplash.com/photo-1592494645549-b24c87c42151?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxwaGFybWFjeSUyMHN0b3JlZnJvbnR8ZW58MXx8fHwxNzYxNTMzNTI1fDA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral"
    },
    {
      number: 5,
      icon: <CheckCircle className="w-8 h-8" />,
      title: t('forPharmacistsPage.step5Title'),
      description: t('forPharmacistsPage.step5Desc'),
      image: "https://images.unsplash.com/photo-1627301021815-3a04366c7d07?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxkaWdpdGFsJTIwaGVhbHRoJTIwY3ljbGV8ZW58MXx8fHwxNzYxNTMzNTI3fDA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral"
    }
  ];

  const benefits = [
    {
      icon: <FileText className="w-6 h-6" />,
      title: t('forPharmacistsPage.benefit1Title'),
      description: t('forPharmacistsPage.benefit1Desc')
    },
    {
      icon: <QrCode className="w-6 h-6" />,
      title: t('forPharmacistsPage.benefit2Title'),
      description: t('forPharmacistsPage.benefit2Desc')
    },
    {
      icon: <Truck className="w-6 h-6" />,
      title: t('forPharmacistsPage.benefit3Title'),
      description: t('forPharmacistsPage.benefit3Desc')
    },
    {
      icon: <CreditCard className="w-6 h-6" />,
      title: t('forPharmacistsPage.benefit4Title'),
      description: t('forPharmacistsPage.benefit4Desc')
    },
    {
      icon: <Shield className="w-6 h-6" />,
      title: t('forPharmacistsPage.benefit5Title'),
      description: t('forPharmacistsPage.benefit5Desc')
    },
    {
      icon: <CheckCircle className="w-6 h-6" />,
      title: t('forPharmacistsPage.benefit6Title'),
      description: t('forPharmacistsPage.benefit6Desc')
    },
    {
      icon: <Gift className="w-6 h-6" />,
      title: t('forPharmacistsPage.benefit7Title'),
      description: t('forPharmacistsPage.benefit7Desc')
    }
  ];

  return (
    <div className="bg-white">
      {/* Hero Section */}
      <section className="relative bg-gradient-to-br from-teal-50 via-blue-50 to-violet-50 overflow-hidden py-20 sm:py-32">
        <div className="absolute inset-0 bg-grid-pattern opacity-5 pointer-events-none"></div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div className="space-y-8">
              <div className="inline-flex items-center justify-center w-20 h-20 rounded-3xl bg-gradient-to-br from-teal-500 to-blue-500 text-white shadow-lg">
                <Pill className="w-10 h-10" />
              </div>
              
              <div className="space-y-6">
                <h1 className="text-5xl sm:text-6xl lg:text-7xl">
                  <span className="block text-gray-900">{t('forPharmacistsPage.heroTitle1')}</span>
                  <span className="block text-transparent bg-clip-text bg-gradient-to-r from-teal-600 to-blue-600">
                    {t('forPharmacistsPage.heroTitle2')}
                  </span>
                </h1>
                
                <p className="text-xl text-gray-600 max-w-xl leading-relaxed">
                  {t('forPharmacistsPage.heroSubtitle')}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-4">
                <Button size="lg" className="bg-gradient-to-r from-teal-600 to-blue-600 hover:from-teal-700 hover:to-blue-700 text-white px-8 py-6 rounded-xl group">
                  {t('forPharmacistsPage.signUpAsPharmacist')}
                  <ArrowRight className="w-5 h-5 ml-2 group-hover:translate-x-1 transition-transform" />
                </Button>
                <Button variant="outline" size="lg" className="border-2 border-teal-600 text-teal-600 hover:bg-teal-50 px-8 py-6 rounded-xl">
                  {t('forPharmacistsPage.learnMore')}
                </Button>
              </div>

              {/* Trust Stats */}
              <div className="grid grid-cols-3 gap-6 pt-8 border-t border-gray-200">
                <div>
                  <div className="text-3xl text-teal-600">2K+</div>
                  <div className="text-sm text-gray-600">Pharmacies</div>
                </div>
                <div>
                  <div className="text-3xl text-teal-600">100K+</div>
                  <div className="text-sm text-gray-600">Prescriptions</div>
                </div>
                <div>
                  <div className="text-3xl text-teal-600">Fast</div>
                  <div className="text-sm text-gray-600">Payment</div>
                </div>
              </div>
            </div>

            <div className="relative">
              <div className="relative rounded-3xl overflow-hidden shadow-2xl">
                <img 
                  src={pharmacistHeroImage} 
                  alt="Pharmacist professional"
                  className="w-full h-auto"
                />
              </div>
              {/* Floating element */}
              <div className="absolute -top-6 -right-6 bg-white p-4 rounded-2xl shadow-xl hidden lg:block">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-teal-100 flex items-center justify-center">
                    <CheckCircle className="w-6 h-6 text-teal-600" />
                  </div>
                  <div>
                    <div className="text-sm text-gray-900">Prescription Ready</div>
                    <div className="text-xs text-gray-500">Instant Notification</div>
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
            <h2 className="text-4xl text-gray-900 mb-4">{t('forPharmacistsPage.stepsTitle')}</h2>
            <p className="text-xl text-gray-600">
              {t('forPharmacistsPage.stepsSubtitle')}
            </p>
          </div>

          <div className="space-y-24">
            {steps.map((step, index) => (
              <div 
                key={index}
                className={`flex flex-col ${index % 2 === 0 ? 'lg:flex-row' : 'lg:flex-row-reverse'} gap-12 items-center`}
              >
                {/* Image */}
                <div className="flex-1">
                  <div className="relative rounded-2xl overflow-hidden shadow-xl">
                    <ImageWithFallback 
                      src={step.image}
                      alt={step.title}
                      className={`w-full ${step.number === 3 ? 'h-[36rem]' : 'h-[28rem]'} object-cover`}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/30 to-transparent pointer-events-none" />
                    {/* Step Number Badge */}
                    <div className="absolute top-6 left-6 w-16 h-16 bg-white rounded-full flex items-center justify-center shadow-lg">
                      <span className="text-2xl bg-gradient-to-r from-teal-600 to-blue-600 bg-clip-text text-transparent">{step.number}</span>
                    </div>
                  </div>
                </div>

                {/* Content */}
                <div className="flex-1 space-y-6">
                  <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-teal-500 to-blue-500 text-white shadow-lg">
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

      {/* Benefits Section */}
      <section className="py-20 bg-gradient-to-br from-gray-50 to-teal-50">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl text-gray-900 mb-4">{t('forPharmacistsPage.benefitsTitle')}</h2>
            <p className="text-lg text-gray-600">
              {t('forPharmacistsPage.benefitsSubtitle')}
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8 max-w-6xl mx-auto">
            {benefits.map((benefit, index) => (
              <Card key={index} className="p-6 bg-white border-0 shadow-lg hover:shadow-xl transition-shadow">
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-gradient-to-br from-teal-100 to-blue-100 text-teal-600 mb-4">
                  {benefit.icon}
                </div>
                <h3 className="text-xl text-gray-900 mb-2">{benefit.title}</h3>
                <p className="text-gray-600">{benefit.description}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 bg-gradient-to-br from-teal-600 to-blue-600">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 text-center">
          <div className="max-w-3xl mx-auto space-y-8">
            <h2 className="text-4xl text-white">{t('forPharmacistsPage.ctaTitle')}</h2>
            <p className="text-xl text-teal-50">
              {t('forPharmacistsPage.ctaSubtitle')}
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
              <Button className="bg-white text-teal-600 hover:bg-gray-100 px-10 py-6 text-lg rounded-xl shadow-xl">
                {t('forPharmacistsPage.signUpNow')}
                <ArrowRight className="ml-2 w-5 h-5" />
              </Button>
              <Button variant="outline" className="border-2 border-white bg-white/10 text-white hover:bg-white hover:text-teal-600 px-10 py-6 text-lg rounded-xl backdrop-blur-sm">
                {t('forPharmacistsPage.contactUs')}
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}