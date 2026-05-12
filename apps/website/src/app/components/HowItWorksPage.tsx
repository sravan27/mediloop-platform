import { CheckCircle2, ArrowRight, Sparkles } from "lucide-react";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { ImageWithFallback } from "./figma/ImageWithFallback";
import { FAQSection } from "./FAQSection";
import { useLanguage } from "../contexts/LanguageContext";
import howItWorksHero from "figma:asset/77abf4e27fc83feb031e4673b21ffa914035cf18.png";
import bookConsultationImage from "figma:asset/756c847350a88cc6b2d706fbb91d09b72d680e9c.png";
import receivePrescriptionImage from "figma:asset/17e1dfe7c17ecbe65f626b4d853a6747a4978840.png";

export function HowItWorksPage() {
  const { t } = useLanguage();

  const steps = [
    {
      number: t('howItWorksPage.step1Number'),
      title: t('howItWorksPage.step1Title'),
      description: t('howItWorksPage.step1Description'),
      image: "https://images.unsplash.com/photo-1631217868264-e5b90bb7e133?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxkb2N0b3IlMjBwYXRpZW50JTIwY29uc3VsdGF0aW9ufGVufDF8fHx8MTc2MTQ1NzQxNHww&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral",
      useImageComponent: false,
      isFigmaAsset: false
    },
    {
      number: t('howItWorksPage.step2Number'),
      title: t('howItWorksPage.step2Title'),
      description: t('howItWorksPage.step2Description'),
      image: bookConsultationImage,
      useImageComponent: true,
      isFigmaAsset: true
    },
    {
      number: t('howItWorksPage.step3Number'),
      title: t('howItWorksPage.step3Title'),
      description: t('howItWorksPage.step3Description'),
      image: receivePrescriptionImage,
      useImageComponent: true,
      isFigmaAsset: true
    }
  ];

  const benefits = [
    t('howItWorksPage.benefitItem1'),
    t('howItWorksPage.benefitItem2'),
    t('howItWorksPage.benefitItem3'),
    t('howItWorksPage.benefitItem4'),
    t('howItWorksPage.benefitItem5'),
    t('howItWorksPage.benefitItem6')
  ];

  return (
    <div className="bg-white">
      {/* Hero Section */}
      <section className="relative bg-gradient-to-br from-teal-50 via-blue-50 to-violet-50 overflow-hidden">
        <div className="absolute inset-0 bg-grid-pattern opacity-5 pointer-events-none"></div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-32">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div className="space-y-8">
              <Badge className="bg-teal-600 hover:bg-teal-600 text-white px-4 py-2 inline-flex items-center gap-2">
                <Sparkles className="w-4 h-4" />
                {t('howItWorksPage.heroBadge')}
              </Badge>
              
              <div className="space-y-6">
                <h1 className="text-5xl sm:text-6xl lg:text-7xl">
                  <span className="block text-gray-900">{t('howItWorksPage.heroTitle1')}</span>
                  <span className="block text-transparent bg-clip-text bg-gradient-to-r from-teal-600 to-blue-600">
                    {t('howItWorksPage.heroTitle2')}
                  </span>
                </h1>
                
                <p className="text-xl text-gray-600 max-w-xl leading-relaxed">
                  {t('howItWorksPage.heroDescription')}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-4">
                <Button size="lg" className="bg-teal-600 hover:bg-teal-700 text-white px-8 py-6 rounded-xl group">
                  {t('howItWorksPage.getStartedButton')}
                  <ArrowRight className="w-5 h-5 ml-2 group-hover:translate-x-1 transition-transform" />
                </Button>
                <Button variant="outline" size="lg" className="border-gray-300 text-gray-700 hover:bg-gray-50 px-8 py-6 rounded-xl">
                  {t('howItWorksPage.watchDemoButton')}
                </Button>
              </div>

              {/* Trust Stats */}
              <div className="grid grid-cols-3 gap-6 pt-8 border-t border-gray-200">
                <div>
                  <div className="text-3xl text-teal-600">{t('howItWorksPage.stat1')}</div>
                  <div className="text-sm text-gray-600">{t('howItWorksPage.stat1Label')}</div>
                </div>
                <div>
                  <div className="text-3xl text-teal-600">{t('howItWorksPage.stat2')}</div>
                  <div className="text-sm text-gray-600">{t('howItWorksPage.stat2Label')}</div>
                </div>
                <div>
                  <div className="text-3xl text-teal-600">{t('howItWorksPage.stat3')}</div>
                  <div className="text-sm text-gray-600">{t('howItWorksPage.stat3Label')}</div>
                </div>
              </div>
            </div>

            <div className="relative">
              <div className="relative rounded-3xl overflow-hidden shadow-2xl">
                <img 
                  src={howItWorksHero}
                  alt="Healthcare professionals"
                  className="w-full h-auto"
                />
              </div>
              {/* Floating element */}
              <div className="absolute -top-6 -right-6 bg-white p-4 rounded-2xl shadow-xl hidden lg:block">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-green-100 flex items-center justify-center">
                    <CheckCircle2 className="w-6 h-6 text-green-600" />
                  </div>
                  <div>
                    <div className="text-sm text-gray-900">{t('howItWorksPage.floatingBadgeTitle')}</div>
                    <div className="text-xs text-gray-500">{t('howItWorksPage.floatingBadgeSubtitle')}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Message */}
      <section className="py-20 bg-gradient-to-br from-gray-50 to-teal-50/30">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="max-w-5xl mx-auto">
            <div className="relative bg-white rounded-3xl p-8 sm:p-12 lg:p-16 shadow-xl border border-teal-100">
              {/* Decorative element */}
              <div className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2">
                <div className="bg-gradient-to-r from-teal-600 to-blue-600 text-white px-6 py-3 rounded-full shadow-lg">
                  <Sparkles className="w-5 h-5 inline mr-2" />
                  <span className="font-medium">{t('howItWorksPage.simpleFamiliarBadge')}</span>
                </div>
              </div>
              
              <div className="text-center space-y-6 mt-4">
                <h2 className="text-3xl sm:text-4xl text-gray-900">
                  {t('howItWorksPage.mainTitle1')}{" "}
                  <span className="text-transparent bg-clip-text bg-gradient-to-r from-teal-600 to-blue-600">
                    {t('howItWorksPage.mainTitle2')}
                  </span>
                </h2>
                <p className="text-lg sm:text-xl text-gray-600 leading-relaxed max-w-3xl mx-auto">
                  {t('howItWorksPage.mainDescription')}
                </p>
                <div className="flex flex-wrap justify-center gap-4 pt-4">
                  <div className="flex items-center gap-2 bg-teal-50 px-4 py-2 rounded-lg">
                    <CheckCircle2 className="w-5 h-5 text-teal-600" />
                    <span className="text-sm text-gray-700">{t('howItWorksPage.benefit1')}</span>
                  </div>
                  <div className="flex items-center gap-2 bg-blue-50 px-4 py-2 rounded-lg">
                    <CheckCircle2 className="w-5 h-5 text-blue-600" />
                    <span className="text-sm text-gray-700">{t('howItWorksPage.benefit2')}</span>
                  </div>
                  <div className="flex items-center gap-2 bg-violet-50 px-4 py-2 rounded-lg">
                    <CheckCircle2 className="w-5 h-5 text-violet-600" />
                    <span className="text-sm text-gray-700">{t('howItWorksPage.benefit3')}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Steps Section */}
      <section className="py-20 bg-gray-50">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-4xl text-gray-900 mb-4">{t('howItWorksPage.stepsTitle')}</h2>
            <p className="text-xl text-gray-600">
              {t('howItWorksPage.stepsSubtitle')}
            </p>
          </div>

          <div className="space-y-20">
            {steps.map((step, index) => (
              <div 
                key={index}
                className={`flex flex-col ${index % 2 === 0 ? 'lg:flex-row' : 'lg:flex-row-reverse'} gap-12 items-center`}
              >
                {/* Image */}
                <div className="flex-1">
                  <div className="relative rounded-2xl overflow-hidden shadow-xl">
                    {step.useImageComponent ? (
                      <img 
                        src={step.image}
                        alt={step.title}
                        className="w-full h-auto"
                      />
                    ) : (
                      <>
                        <ImageWithFallback 
                          src={step.image}
                          alt={step.title}
                          className="w-full h-96 object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/30 to-transparent pointer-events-none" />
                      </>
                    )}
                  </div>
                </div>

                {/* Content */}
                <div className="flex-1 space-y-6">
                  <div className="inline-block px-6 py-3 bg-gradient-to-r from-teal-500 to-blue-500 text-white rounded-full text-2xl">
                    {step.number}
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
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="max-w-4xl mx-auto">
            <h2 className="text-3xl text-gray-900 text-center mb-12">{t('howItWorksPage.benefitsTitle')}</h2>
            <div className="grid md:grid-cols-2 gap-6">
              {benefits.map((benefit, index) => (
                <div key={index} className="flex items-start gap-4 p-6 rounded-xl bg-gray-50 hover:bg-gradient-to-br hover:from-violet-50 hover:to-teal-50 transition-colors">
                  <CheckCircle2 className="w-6 h-6 text-teal-600 flex-shrink-0 mt-1" />
                  <p className="text-gray-700">{benefit}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <FAQSection />

      {/* CTA Section */}
      <section className="py-20 bg-gradient-to-br from-teal-600 to-blue-600">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 text-center">
          <div className="max-w-3xl mx-auto space-y-8">
            <h2 className="text-4xl text-white">{t('howItWorksPage.ctaTitle')}</h2>
            <p className="text-xl text-teal-50">
              {t('howItWorksPage.ctaDescription')}
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Button className="bg-white text-teal-600 hover:bg-gray-100 px-8 py-6 text-lg rounded-xl">
                {t('howItWorksPage.ctaGetStartedButton')}
                <ArrowRight className="ml-2 w-5 h-5" />
              </Button>
              <Button 
                variant="outline" 
                className="border-2 border-white text-white px-8 py-6 text-lg rounded-xl transition-all"
                style={{ background: 'linear-gradient(to bottom right, rgb(13, 148, 136), rgb(37, 99, 235))' }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = 'white';
                  e.currentTarget.style.color = 'rgb(13, 148, 136)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = 'linear-gradient(to bottom right, rgb(13, 148, 136), rgb(37, 99, 235))';
                  e.currentTarget.style.color = 'white';
                }}
              >
                {t('howItWorksPage.ctaLearnMoreButton')}
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
