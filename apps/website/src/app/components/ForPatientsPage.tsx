import { UserPlus, Search, Building2, CheckCircle, ArrowRight, Users } from "lucide-react";
import { Button } from "./ui/button";
import { ImageWithFallback } from "./figma/ImageWithFallback";
import { Card } from "./ui/card";
import { useLanguage } from "../contexts/LanguageContext";
import patientHeroImage from "figma:asset/2d9620318c28ca874e38a04726878821bb59c2c6.png";

export function ForPatientsPage() {
  const { t } = useLanguage();
  
  const steps = [
    {
      number: 1,
      icon: <UserPlus className="w-8 h-8" />,
      title: t('forPatientsPage.step1Title'),
      description: t('forPatientsPage.step1Desc'),
      image: "https://images.unsplash.com/photo-1750056393356-d1de9d222a29?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxtb2JpbGUlMjBzaWdudXAlMjByZWdpc3RyYXRpb258ZW58MXx8fHwxNzYxNTMzNTI1fDA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral"
    },
    {
      number: 2,
      icon: <Search className="w-8 h-8" />,
      title: t('forPatientsPage.step2Title'),
      description: t('forPatientsPage.step2Desc'),
      image: "https://images.unsplash.com/photo-1631217868264-e5b90bb7e133?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxkb2N0b3IlMjBwYXRpZW50JTIwY29uc3VsdGF0aW9ufGVufDF8fHx8MTc2MTQ1NzQxNHww&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral"
    },
    {
      number: 3,
      icon: <Building2 className="w-8 h-8" />,
      title: t('forPatientsPage.step3Title'),
      description: t('forPatientsPage.step3Desc'),
      image: "https://images.unsplash.com/photo-1592494645549-b24c87c42151?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxwaGFybWFjeSUyMHN0b3JlZnJvbnR8ZW58MXx8fHwxNzYxNTMzNTI1fDA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral"
    },
    {
      number: 4,
      icon: <CheckCircle className="w-8 h-8" />,
      title: t('forPatientsPage.step4Title'),
      description: t('forPatientsPage.step4Desc'),
      image: "https://images.unsplash.com/photo-1627301021815-3a04366c7d07?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxkaWdpdGFsJTIwaGVhbHRoJTIwY3ljbGV8ZW58MXx8fHwxNzYxNTMzNTI3fDA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral"
    }
  ];

  const benefits = [
    t('forPatientsPage.benefit1'),
    t('forPatientsPage.benefit2'),
    t('forPatientsPage.benefit3'),
    t('forPatientsPage.benefit4'),
    t('forPatientsPage.benefit5'),
    t('forPatientsPage.benefit6'),
    t('forPatientsPage.benefit7'),
    t('forPatientsPage.benefit8'),
    t('forPatientsPage.benefit9')
  ];

  return (
    <div className="bg-white">
      {/* Hero Section */}
      <section className="relative bg-gradient-to-br from-violet-50 via-teal-50 to-blue-50 overflow-hidden py-20 sm:py-32">
        <div className="absolute inset-0 bg-grid-pattern opacity-5 pointer-events-none"></div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div className="space-y-8">
              <div className="inline-flex items-center justify-center w-20 h-20 rounded-3xl bg-gradient-to-br from-violet-500 to-teal-500 text-white shadow-lg">
                <Users className="w-10 h-10" />
              </div>
              
              <div className="space-y-6">
                <h1 className="text-5xl sm:text-6xl lg:text-7xl">
                  <span className="block text-gray-900">{t('forPatientsPage.heroTitle1')}</span>
                  <span className="block text-transparent bg-clip-text bg-gradient-to-r from-violet-600 to-teal-600">
                    {t('forPatientsPage.heroTitle2')}
                  </span>
                </h1>
                
                <p className="text-xl text-gray-600 max-w-xl leading-relaxed">
                  {t('forPatientsPage.heroSubtitle')}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-4">
                <Button size="lg" className="bg-gradient-to-r from-violet-600 to-teal-600 hover:from-violet-700 hover:to-teal-700 text-white px-8 py-6 rounded-xl group">
                  {t('forPatientsPage.signUpAsPatient')}
                  <ArrowRight className="w-5 h-5 ml-2 group-hover:translate-x-1 transition-transform" />
                </Button>
                <Button variant="outline" size="lg" className="border-2 border-violet-600 text-violet-600 hover:bg-violet-50 px-8 py-6 rounded-xl">
                  {t('forPatientsPage.learnMore')}
                </Button>
              </div>

              {/* Trust Stats */}
              <div className="grid grid-cols-3 gap-6 pt-8 border-t border-gray-200">
                <div>
                  <div className="text-3xl text-violet-600">100K+</div>
                  <div className="text-sm text-gray-600">{t('forPatientsPage.stat1')}</div>
                </div>
                <div>
                  <div className="text-3xl text-violet-600">5K+</div>
                  <div className="text-sm text-gray-600">{t('forPatientsPage.stat2')}</div>
                </div>
                <div>
                  <div className="text-3xl text-violet-600">24/7</div>
                  <div className="text-sm text-gray-600">{t('forPatientsPage.stat3')}</div>
                </div>
              </div>
            </div>

            <div className="relative">
              <div className="relative rounded-3xl overflow-hidden shadow-2xl">
                <img 
                  src={patientHeroImage} 
                  alt="Patient healthcare"
                  className="w-full h-auto"
                />
              </div>
              {/* Floating element */}
              <div className="absolute -top-6 -right-6 bg-white p-4 rounded-2xl shadow-xl hidden lg:block">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-green-100 flex items-center justify-center">
                    <CheckCircle className="w-6 h-6 text-green-600" />
                  </div>
                  <div>
                    <div className="text-sm text-gray-900">{t('forPatientsPage.appointmentBooked')}</div>
                    <div className="text-xs text-gray-500">Dr. Sarah Martinez</div>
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
            <h2 className="text-4xl text-gray-900 mb-4">{t('forPatientsPage.stepsTitle')}</h2>
            <p className="text-xl text-gray-600">
              {t('forPatientsPage.stepsSubtitle')}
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
                      <span className="text-2xl bg-gradient-to-r from-violet-600 to-teal-600 bg-clip-text text-transparent">{step.number}</span>
                    </div>
                  </div>
                </div>

                {/* Content */}
                <div className="flex-1 space-y-6">
                  <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-violet-500 to-teal-500 text-white shadow-lg">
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
      <section className="py-20 bg-gradient-to-br from-gray-50 to-violet-50">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl text-gray-900 mb-4">{t('forPatientsPage.benefitsTitle')}</h2>
            <p className="text-lg text-gray-600">
              {t('forPatientsPage.benefitsSubtitle')}
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6 max-w-6xl mx-auto">
            {benefits.map((benefit, index) => (
              <Card key={index} className="p-6 hover:shadow-lg transition-shadow bg-white border-0 shadow-md">
                <div className="flex items-start gap-3">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-1" />
                  <p className="text-gray-700">{benefit}</p>
                </div>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 bg-gradient-to-br from-violet-600 to-teal-600">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 text-center">
          <div className="max-w-3xl mx-auto space-y-8">
            <h2 className="text-4xl text-white">{t('forPatientsPage.ctaTitle')}</h2>
            <p className="text-xl text-violet-50">
              {t('forPatientsPage.ctaSubtitle')}
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
              <Button className="bg-white text-violet-600 hover:bg-gray-100 px-10 py-6 text-lg rounded-xl shadow-xl">
                {t('forPatientsPage.signUpNow')}
                <ArrowRight className="ml-2 w-5 h-5" />
              </Button>
              <Button variant="outline" className="border-2 border-white bg-white/10 text-white hover:bg-white hover:text-violet-600 px-10 py-6 text-lg rounded-xl backdrop-blur-sm">
                {t('forPatientsPage.learnMore')}
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}