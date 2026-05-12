import { Video, Clock, Calendar, Shield, CheckCircle, ArrowRight, MessageSquare, FileText } from "lucide-react";
import { Button } from "./ui/button";
import { ImageWithFallback } from "./figma/ImageWithFallback";
import { Card } from "./ui/card";
import { useLanguage } from "../contexts/LanguageContext";

export function TeleconsultationsPage() {
  const { t } = useLanguage();
  
  const features = [
    {
      icon: <Video className="w-6 h-6" />,
      title: t('teleconsultations.feature1Title'),
      description: t('teleconsultations.feature1Desc')
    },
    {
      icon: <Calendar className="w-6 h-6" />,
      title: t('teleconsultations.feature2Title'),
      description: t('teleconsultations.feature2Desc')
    },
    {
      icon: <MessageSquare className="w-6 h-6" />,
      title: t('teleconsultations.feature3Title'),
      description: t('teleconsultations.feature3Desc')
    },
    {
      icon: <FileText className="w-6 h-6" />,
      title: t('teleconsultations.feature4Title'),
      description: t('teleconsultations.feature4Desc')
    },
    {
      icon: <Shield className="w-6 h-6" />,
      title: t('teleconsultations.feature5Title'),
      description: t('teleconsultations.feature5Desc')
    },
    {
      icon: <Clock className="w-6 h-6" />,
      title: t('teleconsultations.feature6Title'),
      description: t('teleconsultations.feature6Desc')
    }
  ];

  const steps = [
    {
      number: 1,
      title: t('teleconsultations.step1Title'),
      description: t('teleconsultations.step1Desc'),
      image: "https://images.unsplash.com/photo-1576091160550-2173dba999ef?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxjYWxlbmRhciUyMGFwcG9pbnRtZW50JTIwYm9va2luZ3xlbnwxfHx8fDE3NjE4MDAyNDZ8MA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral"
    },
    {
      number: 2,
      title: t('teleconsultations.step2Title'),
      description: t('teleconsultations.step2Desc'),
      image: "https://images.unsplash.com/photo-1758691463606-1493d79cc577?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHx2aWRlbyUyMGNhbGwlMjBkb2N0b3IlMjBjb25zdWx0YXRpb258ZW58MXx8fHwxNzYxODAwMjQ1fDA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral"
    },
    {
      number: 3,
      title: t('teleconsultations.step3Title'),
      description: t('teleconsultations.step3Desc'),
      image: "https://images.unsplash.com/photo-1576091160550-2173dba999ef?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxjYWxlbmRhciUyMGFwcG9pbnRtZW50JTIwYm9va2luZ3xlbnwxfHx8fDE3NjE4MDAyNDZ8MA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral"
    },
    {
      number: 4,
      title: t('teleconsultations.step4Title'),
      description: t('teleconsultations.step4Desc'),
      image: "https://images.unsplash.com/photo-1758691462749-a95ce1bd7f96?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxkaWdpdGFsJTIwcHJlc2NyaXB0aW9uJTIwbWVkaWNhbHxlbnwxfHx8fDE3NjE4MDAyNDV8MA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral"
    }
  ];

  const useCases = [
    {
      title: t('teleconsultations.useCase1Title'),
      description: t('teleconsultations.useCase1Desc'),
      icon: <CheckCircle className="w-5 h-5" />
    },
    {
      title: t('teleconsultations.useCase2Title'),
      description: t('teleconsultations.useCase2Desc'),
      icon: <CheckCircle className="w-5 h-5" />
    },
    {
      title: t('teleconsultations.useCase3Title'),
      description: t('teleconsultations.useCase3Desc'),
      icon: <CheckCircle className="w-5 h-5" />
    },
    {
      title: t('teleconsultations.useCase4Title'),
      description: t('teleconsultations.useCase4Desc'),
      icon: <CheckCircle className="w-5 h-5" />
    },
    {
      title: t('teleconsultations.useCase5Title'),
      description: t('teleconsultations.useCase5Desc'),
      icon: <CheckCircle className="w-5 h-5" />
    },
    {
      title: t('teleconsultations.useCase6Title'),
      description: t('teleconsultations.useCase6Desc'),
      icon: <CheckCircle className="w-5 h-5" />
    }
  ];

  return (
    <div className="bg-white">
      {/* Hero Section */}
      <section className="relative bg-gradient-to-br from-blue-50 via-violet-50 to-teal-50 py-24">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto space-y-6">
            <div className="inline-flex items-center justify-center w-20 h-20 rounded-3xl bg-gradient-to-br from-blue-500 to-violet-500 text-white shadow-lg mb-4">
              <Video className="w-10 h-10" />
            </div>
            <h1 className="text-5xl text-gray-900">{t('teleconsultations.title')}</h1>
            <p className="text-xl text-gray-600">
              {t('teleconsultations.subtitle')}
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center pt-6">
              <Button className="bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 text-white px-10 py-6 text-lg rounded-xl shadow-xl">
                {t('teleconsultations.bookConsultation')}
                <ArrowRight className="ml-2 w-5 h-5" />
              </Button>
              <Button variant="outline" className="border-2 border-blue-600 text-blue-600 hover:bg-blue-50 px-10 py-6 text-lg rounded-xl">
                {t('teleconsultations.learnMore')}
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-4xl text-gray-900 mb-4">{t('teleconsultations.howItWorks')}</h2>
            <p className="text-xl text-gray-600">
              {t('teleconsultations.howItWorksSubtitle')}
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
                      <span className="text-2xl bg-gradient-to-r from-blue-600 to-violet-600 bg-clip-text text-transparent">{step.number}</span>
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
      <section className="py-20 bg-gradient-to-br from-gray-50 to-blue-50">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl text-gray-900 mb-4">{t('teleconsultations.whyChoose')}</h2>
            <p className="text-lg text-gray-600">
              {t('teleconsultations.whyChooseSubtitle')}
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8 max-w-6xl mx-auto">
            {features.map((feature, index) => (
              <Card key={index} className="p-6 bg-white border-0 shadow-lg hover:shadow-xl transition-shadow">
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-gradient-to-br from-blue-100 to-violet-100 text-blue-600 mb-4">
                  {feature.icon}
                </div>
                <h3 className="text-xl text-gray-900 mb-2">{feature.title}</h3>
                <p className="text-gray-600">{feature.description}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Use Cases Section */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl text-gray-900 mb-4">{t('teleconsultations.whatYouCanTreat')}</h2>
            <p className="text-lg text-gray-600">
              {t('teleconsultations.whatYouCanTreatSubtitle')}
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-5xl mx-auto">
            {useCases.map((useCase, index) => (
              <div key={index} className="flex items-start gap-3 p-4 rounded-xl hover:bg-blue-50 transition-colors">
                <div className="text-teal-600 mt-1">
                  {useCase.icon}
                </div>
                <div>
                  <h4 className="text-gray-900 mb-1">{useCase.title}</h4>
                  <p className="text-sm text-gray-600">{useCase.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 bg-gradient-to-br from-blue-600 to-violet-600">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 text-center">
          <div className="max-w-3xl mx-auto space-y-8">
            <h2 className="text-4xl text-white">{t('teleconsultations.ctaTitle')}</h2>
            <p className="text-xl text-blue-50">
              {t('teleconsultations.ctaSubtitle')}
            </p>
            <Button className="bg-white text-blue-600 hover:bg-gray-100 px-10 py-6 text-lg rounded-xl shadow-xl">
              {t('teleconsultations.bookFirstConsultation')}
              <ArrowRight className="ml-2 w-5 h-5" />
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}