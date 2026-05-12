import { Heart, AlertTriangle, TrendingUp, Users, Clock, FileText, MessageSquare, Puzzle, CheckCircle, ArrowRight } from "lucide-react";
import { Button } from "./ui/button";
import { ImageWithFallback } from "./figma/ImageWithFallback";
import { Card } from "./ui/card";
import { Badge } from "./ui/badge";
import { useLanguage } from "../contexts/LanguageContext";
import whyWeCareHero from "figma:asset/5da8a4edebc7897134909b4eaa923896225c8eaa.png";

export function WhyWeCarePage() {
  const { t } = useLanguage();

  const problems = [
    {
      icon: <Puzzle className="w-6 h-6" />,
      title: t('whyWeCarePage.problem1Title'),
      description: t('whyWeCarePage.problem1Desc')
    },
    {
      icon: <FileText className="w-6 h-6" />,
      title: t('whyWeCarePage.problem2Title'),
      description: t('whyWeCarePage.problem2Desc')
    },
    {
      icon: <MessageSquare className="w-6 h-6" />,
      title: t('whyWeCarePage.problem3Title'),
      description: t('whyWeCarePage.problem3Desc')
    },
    {
      icon: <Clock className="w-6 h-6" />,
      title: t('whyWeCarePage.problem4Title'),
      description: t('whyWeCarePage.problem4Desc')
    }
  ];

  const statistics = [
    {
      value: t('whyWeCarePage.stat1Value'),
      label: t('whyWeCarePage.stat1Text'),
      source: t('whyWeCarePage.stat1Source'),
      color: "from-rose-500 to-pink-500"
    },
    {
      value: t('whyWeCarePage.stat2Value'),
      label: t('whyWeCarePage.stat2Text'),
      source: t('whyWeCarePage.stat2Source'),
      color: "from-violet-500 to-purple-500"
    },
    {
      value: t('whyWeCarePage.stat3Value'),
      label: t('whyWeCarePage.stat3Text'),
      source: t('whyWeCarePage.stat3Source'),
      color: "from-blue-500 to-indigo-500"
    },
    {
      value: t('whyWeCarePage.stat4Value'),
      label: t('whyWeCarePage.stat4Text'),
      source: t('whyWeCarePage.stat4Source'),
      color: "from-teal-500 to-cyan-500"
    }
  ];

  const frustrations = [
    t('whyWeCarePage.frustration1'),
    t('whyWeCarePage.frustration2'),
    t('whyWeCarePage.frustration3'),
    t('whyWeCarePage.frustration4'),
    t('whyWeCarePage.frustration5'),
    t('whyWeCarePage.frustration6'),
    t('whyWeCarePage.frustration7'),
    t('whyWeCarePage.frustration8'),
    t('whyWeCarePage.frustration9'),
    t('whyWeCarePage.frustration10')
  ];

  const drivingFactors = [
    {
      title: t('whyWeCarePage.factor1Title'),
      description: t('whyWeCarePage.factor1Desc'),
      icon: <Users className="w-5 h-5" />
    },
    {
      title: t('whyWeCarePage.factor2Title'),
      description: t('whyWeCarePage.factor2Desc'),
      icon: <TrendingUp className="w-5 h-5" />
    },
    {
      title: t('whyWeCarePage.factor3Title'),
      description: t('whyWeCarePage.factor3Desc'),
      icon: <AlertTriangle className="w-5 h-5" />
    },
    {
      title: t('whyWeCarePage.factor4Title'),
      description: t('whyWeCarePage.factor4Desc'),
      icon: <Heart className="w-5 h-5" />
    }
  ];

  const traditionalItems = [
    t('whyWeCarePage.traditionalItem1'),
    t('whyWeCarePage.traditionalItem2'),
    t('whyWeCarePage.traditionalItem3'),
    t('whyWeCarePage.traditionalItem4'),
    t('whyWeCarePage.traditionalItem5'),
    t('whyWeCarePage.traditionalItem6')
  ];

  const medloopItems = [
    t('whyWeCarePage.medloopItem1'),
    t('whyWeCarePage.medloopItem2'),
    t('whyWeCarePage.medloopItem3'),
    t('whyWeCarePage.medloopItem4'),
    t('whyWeCarePage.medloopItem5'),
    t('whyWeCarePage.medloopItem6')
  ];

  return (
    <div className="bg-white">
      {/* Hero Section */}
      <section className="relative bg-gradient-to-br from-rose-50 via-violet-50 to-blue-50 overflow-hidden">
        <div className="absolute inset-0 bg-grid-pattern opacity-5 pointer-events-none"></div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-32">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div className="space-y-8">
              <Badge className="bg-rose-600 hover:bg-rose-600 text-white px-4 py-2 inline-flex items-center gap-2">
                <Heart className="w-4 h-4" />
                {t('whyWeCarePage.heroBadge')}
              </Badge>
              
              <div className="space-y-6">
                <h1 className="text-5xl sm:text-6xl lg:text-7xl">
                  <span className="block text-gray-900">{t('whyWeCarePage.heroTitle1')}</span>
                  <span className="block text-transparent bg-clip-text bg-gradient-to-r from-rose-600 to-violet-600">
                    {t('whyWeCarePage.heroTitle2')}
                  </span>
                </h1>
                
                <p className="text-xl text-gray-600 max-w-xl leading-relaxed">
                  {t('whyWeCarePage.heroDescription')}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-4">
                <Button size="lg" className="bg-rose-600 hover:bg-rose-700 text-white px-8 py-6 rounded-xl group">
                  {t('whyWeCarePage.learnMoreButton')}
                  <ArrowRight className="w-5 h-5 ml-2 group-hover:translate-x-1 transition-transform" />
                </Button>
                <Button variant="outline" size="lg" className="border-gray-300 text-gray-700 hover:bg-gray-50 px-8 py-6 rounded-xl">
                  {t('whyWeCarePage.ourSolutionsButton')}
                </Button>
              </div>

              {/* Trust Stats */}
              <div className="grid grid-cols-3 gap-6 pt-8 border-t border-gray-200">
                <div>
                  <div className="text-3xl text-rose-600">{t('whyWeCarePage.stat1')}</div>
                  <div className="text-sm text-gray-600">{t('whyWeCarePage.stat1Label')}</div>
                </div>
                <div>
                  <div className="text-3xl text-rose-600">{t('whyWeCarePage.stat2')}</div>
                  <div className="text-sm text-gray-600">{t('whyWeCarePage.stat2Label')}</div>
                </div>
                <div>
                  <div className="text-3xl text-rose-600">{t('whyWeCarePage.stat3')}</div>
                  <div className="text-sm text-gray-600">{t('whyWeCarePage.stat3Label')}</div>
                </div>
              </div>
            </div>

            <div className="relative">
              <div className="relative rounded-3xl overflow-hidden shadow-2xl">
                <img 
                  src={whyWeCareHero}
                  alt="Healthcare professional caring for patient"
                  className="w-full h-auto"
                />
              </div>
              {/* Floating element */}
              <div className="absolute -top-6 -right-6 bg-white p-4 rounded-2xl shadow-xl hidden lg:block">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-rose-100 flex items-center justify-center">
                    <Heart className="w-6 h-6 text-rose-600" />
                  </div>
                  <div>
                    <div className="text-sm text-gray-900">{t('whyWeCarePage.floatingBadgeTitle')}</div>
                    <div className="text-xs text-gray-500">{t('whyWeCarePage.floatingBadgeSubtitle')}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* The Problem Section */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-4xl text-gray-900 mb-4">{t('whyWeCarePage.problemsTitle')}</h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              {t('whyWeCarePage.problemsDescription')}
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-8 max-w-6xl mx-auto mb-16">
            {problems.map((problem, index) => (
              <Card key={index} className="p-8 border-2 border-gray-200 hover:border-rose-300 hover:shadow-xl transition-all">
                <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-br from-rose-100 to-violet-100 text-rose-600 mb-6">
                  {problem.icon}
                </div>
                <h3 className="text-2xl text-gray-900 mb-3">{problem.title}</h3>
                <p className="text-gray-600 leading-relaxed">{problem.description}</p>
              </Card>
            ))}
          </div>

          {/* Frustrations */}
          <div className="bg-gradient-to-br from-gray-50 to-rose-50 rounded-3xl p-12">
            <h3 className="text-2xl text-gray-900 text-center mb-8">{t('whyWeCarePage.frustrationsTitle')}</h3>
            <div className="grid md:grid-cols-2 gap-4 max-w-4xl mx-auto">
              {frustrations.map((frustration, index) => (
                <div key={index} className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-rose-600 flex-shrink-0 mt-0.5" />
                  <span className="text-gray-700">{frustration}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Visual Comparison */}
      <section className="py-20 bg-gradient-to-br from-violet-50 to-blue-50">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div>
              <div className="bg-white rounded-2xl p-8 shadow-lg border-2 border-red-200">
                <h3 className="text-2xl text-gray-900 mb-6 flex items-center gap-3">
                  <span className="w-8 h-8 rounded-full bg-red-100 text-red-600 flex items-center justify-center">✗</span>
                  {t('whyWeCarePage.traditionalTitle')}
                </h3>
                <div className="space-y-4">
                  {traditionalItems.map((item, index) => (
                    <div key={index} className="flex items-start gap-3 text-gray-600">
                      <span className="text-red-500">•</span>
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div>
              <div className="bg-white rounded-2xl p-8 shadow-lg border-2 border-teal-200">
                <h3 className="text-2xl text-gray-900 mb-6 flex items-center gap-3">
                  <span className="w-8 h-8 rounded-full bg-teal-100 text-teal-600 flex items-center justify-center">✓</span>
                  {t('whyWeCarePage.medloopTitle')}
                </h3>
                <div className="space-y-4">
                  {medloopItems.map((item, index) => (
                    <div key={index} className="flex items-start gap-3 text-gray-600">
                      <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0" />
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Rising Chronic Diseases */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-16">
            <Badge className="bg-violet-100 text-violet-700 px-4 py-2 mb-6">{t('whyWeCarePage.statsBadge')}</Badge>
            <h2 className="text-4xl text-gray-900 mb-4">{t('whyWeCarePage.statsTitle')}</h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              {t('whyWeCarePage.statsDescription')}
            </p>
          </div>

          {/* Statistics Grid */}
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6 mb-16">
            {statistics.map((stat, index) => (
              <Card key={index} className="p-6 text-center border-0 shadow-lg hover:shadow-xl transition-shadow">
                <div className={`text-4xl lg:text-5xl bg-gradient-to-r ${stat.color} bg-clip-text text-transparent mb-3`}>
                  {stat.value}
                </div>
                <div className="text-gray-900 mb-2">{stat.label}</div>
                <div className="text-sm text-gray-500">{stat.source}</div>
              </Card>
            ))}
          </div>

          {/* Driving Factors */}
          <div className="grid md:grid-cols-2 gap-8 max-w-6xl mx-auto">
            {drivingFactors.map((factor, index) => (
              <Card key={index} className="p-6 bg-gradient-to-br from-white to-violet-50 border border-violet-100">
                <div className="flex items-start gap-4">
                  <div className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-br from-violet-500 to-purple-500 text-white flex-shrink-0">
                    {factor.icon}
                  </div>
                  <div>
                    <h4 className="text-lg text-gray-900 mb-2">{factor.title}</h4>
                    <p className="text-gray-600 text-sm leading-relaxed">{factor.description}</p>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Image Section */}
      <section className="py-20 bg-gradient-to-br from-gray-50 to-blue-50">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div className="relative rounded-2xl overflow-hidden shadow-2xl">
              <ImageWithFallback 
                src="https://images.unsplash.com/photo-1630845523933-2d2028d56e41?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxlbGRlcmx5JTIwaGVhbHRoY2FyZSUyMGFnaW5nJTIwcG9wdWxhdGlvbnxlbnwxfHx8fDE3NjE4MDI3MTh8MA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral"
                alt="Elderly healthcare"
                className="w-full h-96 object-cover"
              />
            </div>
            <div>
              <h2 className="text-3xl text-gray-900 mb-6">{t('whyWeCarePage.urgencyTitle')}</h2>
              <div className="space-y-4 text-lg text-gray-600 leading-relaxed">
                <p>{t('whyWeCarePage.urgencyParagraph1')}</p>
                <p>{t('whyWeCarePage.urgencyParagraph2')}</p>
                <p>
                  {t('whyWeCarePage.urgencyParagraph3')}
                  <strong className="text-gray-900"> {t('whyWeCarePage.urgencyParagraph3Bold')}</strong>.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Our Solution */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-4xl text-gray-900 mb-4">{t('whyWeCarePage.solutionTitle')}</h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              {t('whyWeCarePage.solutionDescription')}
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8 max-w-6xl mx-auto">
            <Card className="p-8 text-center bg-gradient-to-br from-teal-50 to-cyan-50 border-teal-200">
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-teal-500 to-cyan-500 text-white mb-6 shadow-lg">
                <Users className="w-8 h-8" />
              </div>
              <h3 className="text-xl text-gray-900 mb-3">{t('whyWeCarePage.solutionCard1Title')}</h3>
              <p className="text-gray-600">{t('whyWeCarePage.solutionCard1Desc')}</p>
            </Card>
            <Card className="p-8 text-center bg-gradient-to-br from-blue-50 to-indigo-50 border-blue-200">
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-500 text-white mb-6 shadow-lg">
                <Heart className="w-8 h-8" />
              </div>
              <h3 className="text-xl text-gray-900 mb-3">{t('whyWeCarePage.solutionCard2Title')}</h3>
              <p className="text-gray-600">{t('whyWeCarePage.solutionCard2Desc')}</p>
            </Card>
            <Card className="p-8 text-center bg-gradient-to-br from-violet-50 to-purple-50 border-violet-200">
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-violet-500 to-purple-500 text-white mb-6 shadow-lg">
                <TrendingUp className="w-8 h-8" />
              </div>
              <h3 className="text-xl text-gray-900 mb-3">{t('whyWeCarePage.solutionCard3Title')}</h3>
              <p className="text-gray-600">{t('whyWeCarePage.solutionCard3Desc')}</p>
            </Card>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 bg-gradient-to-br from-rose-600 via-violet-600 to-blue-600">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 text-center">
          <div className="max-w-3xl mx-auto space-y-8">
            <h2 className="text-4xl text-white">{t('whyWeCarePage.ctaTitle')}</h2>
            <p className="text-xl text-rose-50">
              {t('whyWeCarePage.ctaDescription')}
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Button className="bg-white text-violet-600 hover:bg-gray-100 px-10 py-6 text-lg rounded-xl shadow-xl">
                {t('whyWeCarePage.ctaGetStartedButton')}
                <ArrowRight className="ml-2 w-5 h-5" />
              </Button>
              <Button variant="outline" className="border-2 border-white bg-white/10 text-white hover:bg-white hover:text-violet-600 px-10 py-6 text-lg rounded-xl backdrop-blur-sm">
                {t('whyWeCarePage.ctaLearnMoreButton')}
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
