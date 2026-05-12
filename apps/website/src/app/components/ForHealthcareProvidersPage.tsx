import { Shield, Users, Laptop, CreditCard, CheckCircle, ArrowRight, Stethoscope } from "lucide-react";
import { Button } from "./ui/button";
import { ImageWithFallback } from "./figma/ImageWithFallback";
import { Card } from "./ui/card";
import { useLanguage } from "../contexts/LanguageContext";
import doctorHeroImage from "figma:asset/8a4c75c6e8f4289a165dab092d9c8f5787497e7d.png";

export function ForHealthcareProvidersPage() {
  const { t } = useLanguage();
  
  const steps = [
    {
      number: 1,
      icon: <Shield className="w-8 h-8" />,
      title: t('forProvidersPage.step1Title'),
      description: t('forProvidersPage.step1Desc'),
      image: "https://images.unsplash.com/photo-1651235732694-0d057ace2f30?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxkaWdpdGFsJTIwYXV0aGVudGljYXRpb24lMjBzZWN1cmV8ZW58MXx8fHwxNzYxNTMzNTI2fDA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral"
    },
    {
      number: 2,
      icon: <Users className="w-8 h-8" />,
      title: t('forProvidersPage.step2Title'),
      description: t('forProvidersPage.step2Desc'),
      image: "https://images.unsplash.com/photo-1631217868264-e5b90bb7e133?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxkb2N0b3IlMjBwYXRpZW50JTIwY29uc3VsdGF0aW9ufGVufDF8fHx8MTc2MTQ1NzQxNHww&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral"
    },
    {
      number: 3,
      icon: <Laptop className="w-8 h-8" />,
      title: t('forProvidersPage.step3Title'),
      description: t('forProvidersPage.step3Desc'),
      image: "https://images.unsplash.com/photo-1747224317356-6dd1a4a078fd?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxoZWFsdGhjYXJlJTIwcGxhdGZvcm0lMjBkYXNoYm9hcmR8ZW58MXx8fHwxNzYxNTMzNTI2fDA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral"
    },
    {
      number: 4,
      icon: <CreditCard className="w-8 h-8" />,
      title: t('forProvidersPage.step4Title'),
      description: t('forProvidersPage.step4Desc'),
      image: "https://images.unsplash.com/photo-1655823969846-6101948ceb1a?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxwcmVzY3JpcHRpb24lMjBtZWRpY2F0aW9uJTIwZGVsaXZlcnl8ZW58MXx8fHwxNzYxNTMzNTI2fDA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral"
    },
    {
      number: 5,
      icon: <CheckCircle className="w-8 h-8" />,
      title: t('forProvidersPage.step5Title'),
      description: t('forProvidersPage.step5Desc'),
      image: "https://images.unsplash.com/photo-1627301021815-3a04366c7d07?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxkaWdpdGFsJTIwaGVhbHRoJTIwY3ljbGV8ZW58MXx8fHwxNzYxNTMzNTI3fDA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral"
    }
  ];

  const features = [
    {
      title: t('forProvidersPage.feature1Title'),
      items: [t('forProvidersPage.feature1Item1'), t('forProvidersPage.feature1Item2'), t('forProvidersPage.feature1Item3'), t('forProvidersPage.feature1Item4')]
    },
    {
      title: t('forProvidersPage.feature2Title'),
      items: [t('forProvidersPage.feature2Item1'), t('forProvidersPage.feature2Item2'), t('forProvidersPage.feature2Item3'), t('forProvidersPage.feature2Item4')]
    },
    {
      title: t('forProvidersPage.feature3Title'),
      items: [t('forProvidersPage.feature3Item1'), t('forProvidersPage.feature3Item2'), t('forProvidersPage.feature3Item3'), t('forProvidersPage.feature3Item4')]
    },
    {
      title: t('forProvidersPage.feature4Title'),
      items: [t('forProvidersPage.feature4Item1'), t('forProvidersPage.feature4Item2'), t('forProvidersPage.feature4Item3'), t('forProvidersPage.feature4Item4')]
    },
    {
      title: t('forProvidersPage.feature5Title'),
      items: [t('forProvidersPage.feature5Item1'), t('forProvidersPage.feature5Item2'), t('forProvidersPage.feature5Item3'), t('forProvidersPage.feature5Item4')]
    }
  ];

  return (
    <div className="bg-white">
      {/* Hero Section */}
      <section className="relative bg-gradient-to-br from-blue-50 via-teal-50 to-violet-50 overflow-hidden py-20 sm:py-32">
        <div className="absolute inset-0 bg-grid-pattern opacity-5 pointer-events-none"></div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div className="space-y-8">
              <div className="inline-flex items-center justify-center w-20 h-20 rounded-3xl bg-gradient-to-br from-blue-500 to-teal-500 text-white shadow-lg">
                <Stethoscope className="w-10 h-10" />
              </div>
              
              <div className="space-y-6">
                <h1 className="text-5xl sm:text-6xl lg:text-7xl">
                  <span className="block text-gray-900">{t('forProvidersPage.heroTitle1')}</span>
                  <span className="block text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-teal-600">
                    {t('forProvidersPage.heroTitle2')}
                  </span>
                </h1>
                
                <p className="text-xl text-gray-600 max-w-xl leading-relaxed">
                  {t('forProvidersPage.heroSubtitle')}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-4">
                <Button size="lg" className="bg-gradient-to-r from-blue-600 to-teal-600 hover:from-blue-700 hover:to-teal-700 text-white px-8 py-6 rounded-xl group">
                  {t('forProvidersPage.signUpAsProvider')}
                  <ArrowRight className="w-5 h-5 ml-2 group-hover:translate-x-1 transition-transform" />
                </Button>
                <Button variant="outline" size="lg" className="border-2 border-blue-600 text-blue-600 hover:bg-blue-50 px-8 py-6 rounded-xl">
                  {t('forProvidersPage.learnMore')}
                </Button>
              </div>

              {/* Trust Stats */}
              <div className="grid grid-cols-3 gap-6 pt-8 border-t border-gray-200">
                <div>
                  <div className="text-3xl text-blue-600">5K+</div>
                  <div className="text-sm text-gray-600">Doctors</div>
                </div>
                <div>
                  <div className="text-3xl text-blue-600">100K+</div>
                  <div className="text-sm text-gray-600">Patients</div>
                </div>
                <div>
                  <div className="text-3xl text-blue-600">Fast</div>
                  <div className="text-sm text-gray-600">Reimbursement</div>
                </div>
              </div>
            </div>

            <div className="relative">
              <div className="relative rounded-3xl overflow-hidden shadow-2xl">
                <img 
                  src={doctorHeroImage} 
                  alt="Healthcare provider"
                  className="w-full h-auto"
                />
              </div>
              {/* Floating element */}
              <div className="absolute -top-6 -right-6 bg-white p-4 rounded-2xl shadow-xl hidden lg:block">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center">
                    <CheckCircle className="w-6 h-6 text-blue-600" />
                  </div>
                  <div>
                    <div className="text-sm text-gray-900">CNS Integration</div>
                    <div className="text-xs text-gray-500">Fast Reimbursement</div>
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
            <h2 className="text-4xl text-gray-900 mb-4">{t('forProvidersPage.stepsTitle')}</h2>
            <p className="text-xl text-gray-600">
              {t('forProvidersPage.stepsSubtitle')}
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
                      className="w-full h-96 object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/30 to-transparent pointer-events-none" />
                    {/* Step Number Badge */}
                    <div className="absolute top-6 left-6 w-16 h-16 bg-white rounded-full flex items-center justify-center shadow-lg">
                      <span className="text-2xl bg-gradient-to-r from-blue-600 to-teal-600 bg-clip-text text-transparent">{step.number}</span>
                    </div>
                  </div>
                </div>

                {/* Content */}
                <div className="flex-1 space-y-6">
                  <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-500 to-teal-500 text-white shadow-lg">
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
            <h2 className="text-3xl text-gray-900 mb-4">{t('forProvidersPage.featuresTitle')}</h2>
            <p className="text-lg text-gray-600">
              {t('forProvidersPage.featuresSubtitle')}
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8 max-w-6xl mx-auto">
            {features.map((feature, index) => (
              <Card key={index} className="p-6 bg-white border-0 shadow-lg hover:shadow-xl transition-shadow">
                <h3 className="text-xl text-gray-900 mb-4">{feature.title}</h3>
                <ul className="space-y-2">
                  {feature.items.map((item, itemIndex) => (
                    <li key={itemIndex} className="flex items-start gap-2">
                      <CheckCircle className="w-4 h-4 text-teal-600 flex-shrink-0 mt-1" />
                      <span className="text-sm text-gray-600">{item}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 bg-gradient-to-br from-blue-600 to-teal-600">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 text-center">
          <div className="max-w-3xl mx-auto space-y-8">
            <h2 className="text-4xl text-white">{t('forProvidersPage.ctaTitle')}</h2>
            <p className="text-xl text-blue-50">
              {t('forProvidersPage.ctaSubtitle')}
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
              <Button className="bg-white text-blue-600 hover:bg-gray-100 px-10 py-6 text-lg rounded-xl shadow-xl">
                {t('forProvidersPage.signUpNow')}
                <ArrowRight className="ml-2 w-5 h-5" />
              </Button>
              <Button variant="outline" className="border-2 border-white bg-white/10 text-white hover:bg-white hover:text-blue-600 px-10 py-6 text-lg rounded-xl backdrop-blur-sm">
                {t('forProvidersPage.contactUs')}
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}