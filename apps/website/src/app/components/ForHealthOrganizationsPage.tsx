import { Building2, BarChart3, Shield, Database, TrendingUp, Users, CheckCircle, ArrowRight, FileText, Activity, MessageSquare } from "lucide-react";
import { Button } from "./ui/button";
import { ImageWithFallback } from "./figma/ImageWithFallback";
import { Card } from "./ui/card";
import { useLanguage } from "../contexts/LanguageContext";

export function ForHealthOrganizationsPage() {
  const { t } = useLanguage();
  
  const features = [
    {
      icon: <BarChart3 className="w-6 h-6" />,
      title: t('forOrganizationsPage.feature1Title'),
      description: t('forOrganizationsPage.feature1Desc')
    },
    {
      icon: <Database className="w-6 h-6" />,
      title: t('forOrganizationsPage.feature2Title'),
      description: t('forOrganizationsPage.feature2Desc')
    },
    {
      icon: <Activity className="w-6 h-6" />,
      title: t('forOrganizationsPage.feature3Title'),
      description: t('forOrganizationsPage.feature3Desc')
    },
    {
      icon: <FileText className="w-6 h-6" />,
      title: t('forOrganizationsPage.feature4Title'),
      description: t('forOrganizationsPage.feature4Desc')
    },
    {
      icon: <MessageSquare className="w-6 h-6" />,
      title: t('forOrganizationsPage.feature5Title'),
      description: t('forOrganizationsPage.feature5Desc')
    },
    {
      icon: <Shield className="w-6 h-6" />,
      title: t('forOrganizationsPage.feature6Title'),
      description: t('forOrganizationsPage.feature6Desc')
    }
  ];

  const steps = [
    {
      number: 1,
      title: t('forOrganizationsPage.step1Title'),
      description: t('forOrganizationsPage.step1Desc'),
      image: "https://images.unsplash.com/photo-1651235732694-0d057ace2f30?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxkaWdpdGFsJTIwYXV0aGVudGljYXRpb24lMjBzZWN1cmV8ZW58MXx8fHwxNzYxNTMzNTI2fDA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral"
    },
    {
      number: 2,
      title: t('forOrganizationsPage.step2Title'),
      description: t('forOrganizationsPage.step2Desc'),
      image: "https://images.unsplash.com/photo-1747224317356-6dd1a4a078fd?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxoZWFsdGhjYXJlJTIwYW5hbHl0aWNzJTIwZGFzaGJvYXJkfGVufDF8fHx8MTc2MTc0NjI3Nnww&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral"
    },
    {
      number: 3,
      title: t('forOrganizationsPage.step3Title'),
      description: t('forOrganizationsPage.step3Desc'),
      image: "https://images.unsplash.com/photo-1631217868264-e5b90bb7e133?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxkb2N0b3IlMjBwYXRpZW50JTIwY29uc3VsdGF0aW9ufGVufDF8fHx8MTc2MTQ1NzQxNHww&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral"
    },
    {
      number: 4,
      title: t('forOrganizationsPage.step4Title'),
      description: t('forOrganizationsPage.step4Desc'),
      image: "https://images.unsplash.com/photo-1758691462749-a95ce1bd7f96?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxkaWdpdGFsJTIwcHJlc2NyaXB0aW9uJTIwbWVkaWNhbHxlbnwxfHx8fDE3NjE4MDAyNDV8MA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral"
    }
  ];

  const organizations = [
    {
      name: "CNS (Caisse Nationale de Santé)",
      country: "Luxembourg",
      description: "National health insurance fund"
    },
    {
      name: "Assurance Maladie",
      country: "France",
      description: "National health insurance system"
    },
    {
      name: "Mutuelles",
      country: "France",
      description: "Complementary health insurance organizations"
    },
    {
      name: "Ministry of Health",
      country: "Luxembourg & France",
      description: "Government health departments"
    },
    {
      name: "STATEC",
      country: "Luxembourg",
      description: "National Institute of Statistics"
    },
    {
      name: "Health Data Research Centers",
      country: "Europe",
      description: "Research and policy institutions"
    }
  ];

  const dataInsights = [
    t('forOrganizationsPage.insight1'),
    t('forOrganizationsPage.insight2'),
    t('forOrganizationsPage.insight3'),
    t('forOrganizationsPage.insight4'),
    t('forOrganizationsPage.insight5'),
    t('forOrganizationsPage.insight6'),
    t('forOrganizationsPage.insight7'),
    t('forOrganizationsPage.insight8')
  ];

  return (
    <div className="bg-white">
      {/* Hero Section */}
      <section className="relative bg-gradient-to-br from-indigo-50 via-purple-50 to-blue-50 py-24">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center max-w-4xl mx-auto space-y-8">
            <div className="inline-flex items-center justify-center w-20 h-20 rounded-3xl bg-gradient-to-br from-indigo-500 to-purple-500 text-white shadow-lg mb-4">
              <Building2 className="w-10 h-10" />
            </div>
            <h1 className="text-5xl text-gray-900">{t('forOrganizationsPage.heroTitle')}</h1>
            <p className="text-xl text-gray-600">
              {t('forOrganizationsPage.heroSubtitle')}
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center pt-6">
              <Button className="bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white px-10 py-6 text-lg rounded-xl shadow-xl">
                {t('forOrganizationsPage.becomePartner')}
                <ArrowRight className="ml-2 w-5 h-5" />
              </Button>
              <Button variant="outline" className="border-2 border-indigo-600 text-indigo-600 hover:bg-indigo-50 px-10 py-6 text-lg rounded-xl">
                {t('forOrganizationsPage.scheduleDemo')}
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Ideal Partners Section */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl text-gray-900 mb-4">{t('forOrganizationsPage.idealPartnersTitle')}</h2>
            <p className="text-lg text-gray-600">
              {t('forOrganizationsPage.idealPartnersSubtitle')}
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-6xl mx-auto">
            {organizations.map((org, index) => (
              <Card key={index} className="p-6 bg-white border-2 border-gray-200 hover:border-indigo-500 hover:shadow-xl transition-all">
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-gradient-to-br from-indigo-100 to-purple-100 text-indigo-600 mb-4">
                  <Building2 className="w-6 h-6" />
                </div>
                <h3 className="text-xl text-gray-900 mb-2">{org.name}</h3>
                <p className="text-sm text-indigo-600 mb-2">{org.country}</p>
                <p className="text-sm text-gray-600">{org.description}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="py-20 bg-gradient-to-br from-gray-50 to-indigo-50">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-4xl text-gray-900 mb-4">{t('forOrganizationsPage.stepsTitle')}</h2>
            <p className="text-xl text-gray-600">
              {t('forOrganizationsPage.stepsSubtitle')}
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
                      <span className="text-2xl bg-gradient-to-r from-indigo-600 to-purple-600 bg-clip-text text-transparent">{step.number}</span>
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
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl text-gray-900 mb-4">{t('forOrganizationsPage.featuresTitle')}</h2>
            <p className="text-lg text-gray-600">
              {t('forOrganizationsPage.featuresSubtitle')}
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8 max-w-6xl mx-auto">
            {features.map((feature, index) => (
              <Card key={index} className="p-6 bg-white border-0 shadow-lg hover:shadow-xl transition-shadow">
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-gradient-to-br from-indigo-100 to-purple-100 text-indigo-600 mb-4">
                  {feature.icon}
                </div>
                <h3 className="text-xl text-gray-900 mb-2">{feature.title}</h3>
                <p className="text-gray-600">{feature.description}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Data Insights Section */}
      <section className="py-20 bg-gradient-to-br from-gray-50 to-purple-50">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl text-gray-900 mb-4">{t('forOrganizationsPage.insightsTitle')}</h2>
            <p className="text-lg text-gray-600">
              {t('forOrganizationsPage.insightsSubtitle')}
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-6 max-w-4xl mx-auto">
            {dataInsights.map((insight, index) => (
              <div key={index} className="flex items-start gap-3 p-4 rounded-xl bg-white shadow-md">
                <div className="text-indigo-600 mt-1">
                  <CheckCircle className="w-5 h-5" />
                </div>
                <p className="text-gray-900">{insight}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Benefits Section */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div>
              <h2 className="text-3xl text-gray-900 mb-6">{t('forOrganizationsPage.benefitsTitle')}</h2>
              <div className="space-y-6">
                <div className="flex items-start gap-4">
                  <div className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-100 to-purple-100 text-indigo-600 flex-shrink-0">
                    <TrendingUp className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-lg text-gray-900 mb-2">{t('forOrganizationsPage.benefit1Title')}</h4>
                    <p className="text-gray-600">{t('forOrganizationsPage.benefit1Desc')}</p>
                  </div>
                </div>
                <div className="flex items-start gap-4">
                  <div className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-100 to-purple-100 text-indigo-600 flex-shrink-0">
                    <Users className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-lg text-gray-900 mb-2">{t('forOrganizationsPage.benefit2Title')}</h4>
                    <p className="text-gray-600">{t('forOrganizationsPage.benefit2Desc')}</p>
                  </div>
                </div>
                <div className="flex items-start gap-4">
                  <div className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-100 to-purple-100 text-indigo-600 flex-shrink-0">
                    <Shield className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-lg text-gray-900 mb-2">{t('forOrganizationsPage.benefit3Title')}</h4>
                    <p className="text-gray-600">{t('forOrganizationsPage.benefit3Desc')}</p>
                  </div>
                </div>
                <div className="flex items-start gap-4">
                  <div className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-100 to-purple-100 text-indigo-600 flex-shrink-0">
                    <BarChart3 className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-lg text-gray-900 mb-2">Cost Optimization</h4>
                    <p className="text-gray-600">Identify inefficiencies and optimize healthcare spending with detailed analytics</p>
                  </div>
                </div>
              </div>
            </div>
            <div className="relative">
              <div className="relative rounded-2xl overflow-hidden shadow-2xl">
                <ImageWithFallback 
                  src="https://images.unsplash.com/photo-1747224317356-6dd1a4a078fd?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxoZWFsdGhjYXJlJTIwYW5hbHl0aWNzJTIwZGFzaGJvYXJkfGVufDF8fHx8MTc2MTc0NjI3Nnww&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral"
                  alt="Healthcare analytics dashboard"
                  className="w-full h-96 object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 bg-gradient-to-br from-indigo-600 to-purple-600">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 text-center">
          <div className="max-w-3xl mx-auto space-y-8">
            <h2 className="text-4xl text-white">{t('forOrganizationsPage.ctaTitle')}</h2>
            <p className="text-xl text-indigo-50">
              {t('forOrganizationsPage.ctaSubtitle')}
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Button className="bg-white text-indigo-600 hover:bg-gray-100 px-10 py-6 text-lg rounded-xl shadow-xl">
                {t('forOrganizationsPage.requestInfo')}
                <ArrowRight className="ml-2 w-5 h-5" />
              </Button>
              <Button variant="outline" className="border-2 border-white bg-white/10 text-white hover:bg-white hover:text-indigo-600 px-10 py-6 text-lg rounded-xl backdrop-blur-sm">
                {t('forOrganizationsPage.scheduleDemo')}
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}