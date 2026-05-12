import { Rocket, Heart, Users, Zap, Award, Target, CheckCircle, ArrowRight, Lightbulb, Globe } from "lucide-react";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Badge } from "./ui/badge";
import { ImageWithFallback } from "./figma/ImageWithFallback";
import { useLanguage } from "../contexts/LanguageContext";

export function AboutUsPage() {
  const { t } = useLanguage();

  const milestones = [
    {
      year: t('aboutUsPage.milestone1Year'),
      title: t('aboutUsPage.milestone1Title'),
      description: t('aboutUsPage.milestone1Desc')
    },
    {
      year: t('aboutUsPage.milestone2Year'),
      title: t('aboutUsPage.milestone2Title'),
      description: t('aboutUsPage.milestone2Desc')
    },
    {
      year: t('aboutUsPage.milestone3Year'),
      title: t('aboutUsPage.milestone3Title'),
      description: t('aboutUsPage.milestone3Desc')
    }
  ];

  const values = [
    {
      icon: <Heart className="w-6 h-6" />,
      title: t('aboutUsPage.value1Title'),
      description: t('aboutUsPage.value1Desc')
    },
    {
      icon: <Zap className="w-6 h-6" />,
      title: t('aboutUsPage.value2Title'),
      description: t('aboutUsPage.value2Desc')
    },
    {
      icon: <Users className="w-6 h-6" />,
      title: t('aboutUsPage.value3Title'),
      description: t('aboutUsPage.value3Desc')
    },
    {
      icon: <Target className="w-6 h-6" />,
      title: t('aboutUsPage.value4Title'),
      description: t('aboutUsPage.value4Desc')
    }
  ];

  const teamHighlights = [
    t('aboutUsPage.teamHighlight1'),
    t('aboutUsPage.teamHighlight2'),
    t('aboutUsPage.teamHighlight3'),
    t('aboutUsPage.teamHighlight4'),
    t('aboutUsPage.teamHighlight5'),
    t('aboutUsPage.teamHighlight6')
  ];

  return (
    <div className="bg-white">
      {/* Hero Section */}
      <section className="relative bg-gradient-to-br from-blue-50 via-teal-50 to-violet-50 overflow-hidden">
        <div className="absolute inset-0 bg-grid-pattern opacity-5 pointer-events-none"></div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-32">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div className="space-y-8">
              <Badge className="bg-blue-600 hover:bg-blue-600 text-white px-4 py-2 inline-flex items-center gap-2">
                <Rocket className="w-4 h-4" />
                {t('aboutUsPage.heroBadge')}
              </Badge>
              
              <div className="space-y-6">
                <h1 className="text-5xl sm:text-6xl lg:text-7xl">
                  <span className="block text-gray-900">{t('aboutUsPage.heroTitle1')}</span>
                  <span className="block text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-indigo-600">
                    {t('aboutUsPage.heroTitle2')}
                  </span>
                </h1>
                
                <p className="text-xl text-gray-600 max-w-xl leading-relaxed">
                  {t('aboutUsPage.heroDescription')}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-4">
                <Button size="lg" className="bg-blue-600 hover:bg-blue-700 text-white px-8 py-6 rounded-xl group">
                  {t('aboutUsPage.joinOurTeam')}
                  <ArrowRight className="w-5 h-5 ml-2 group-hover:translate-x-1 transition-transform" />
                </Button>
                <Button variant="outline" size="lg" className="border-gray-300 text-gray-700 hover:bg-gray-50 px-8 py-6 rounded-xl">
                  {t('aboutUsPage.ourStory')}
                </Button>
              </div>

              {/* Trust Stats */}
              <div className="grid grid-cols-3 gap-6 pt-8 border-t border-gray-200">
                <div>
                  <div className="text-3xl text-blue-600">2025</div>
                  <div className="text-sm text-gray-600">{t('aboutUsPage.foundedLabel')}</div>
                </div>
                <div>
                  <div className="text-3xl text-blue-600">7K+</div>
                  <div className="text-sm text-gray-600">{t('aboutUsPage.usersLabel')}</div>
                </div>
                <div>
                  <div className="text-3xl text-blue-600">2</div>
                  <div className="text-sm text-gray-600">{t('aboutUsPage.countriesLabel')}</div>
                </div>
              </div>
            </div>

            <div className="relative">
              <div className="relative rounded-3xl overflow-hidden shadow-2xl">
                <ImageWithFallback 
                  src="https://images.unsplash.com/photo-1758873268663-5a362616b5a7?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxzdGFydHVwJTIwdGVhbSUyMGNvbGxhYm9yYXRpb258ZW58MXx8fHwxNzYxODA0NTY5fDA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral"
                  alt="Startup team collaboration"
                  className="w-full h-auto"
                />
              </div>
              {/* Floating element */}
              <div className="absolute -top-6 -right-6 bg-white p-4 rounded-2xl shadow-xl hidden lg:block">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-teal-100 flex items-center justify-center">
                    <Rocket className="w-6 h-6 text-teal-600" />
                  </div>
                  <div>
                    <div className="text-sm text-gray-900">Fit4Start</div>
                    <div className="text-xs text-gray-500">{t('aboutUsPage.acceleratorBadge')}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Our Story */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div className="relative">
              <div className="relative rounded-2xl overflow-hidden shadow-2xl">
                <ImageWithFallback 
                  src="https://images.unsplash.com/photo-1758873268663-5a362616b5a7?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxzdGFydHVwJTIwdGVhbSUyMGNvbGxhYm9yYXRpb258ZW58MXx8fHwxNzYxODA0NTY5fDA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral"
                  alt="Startup team collaboration"
                  className="w-full h-96 object-cover"
                />
              </div>
            </div>
            <div className="space-y-6">
              <Badge className="bg-blue-100 text-blue-700 px-4 py-2">{t('aboutUsPage.storyBadge')}</Badge>
              <h2 className="text-4xl text-gray-900">
                {t('aboutUsPage.storyTitle1')}{" "}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-teal-600 to-blue-600">
                  {t('aboutUsPage.storyTitle2')}
                </span>
              </h2>
              <div className="space-y-4 text-lg text-gray-600 leading-relaxed">
                <p>{t('aboutUsPage.storyParagraph1')}</p>
                <p>{t('aboutUsPage.storyParagraph2')}</p>
                <p>
                  {t('aboutUsPage.storyParagraph3')}
                </p>
                <p>{t('aboutUsPage.storyParagraph4')}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Fit4Start Section */}
      <section className="py-20 bg-gradient-to-br from-gray-50 to-blue-50">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div className="space-y-6">
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-teal-500 to-blue-500 text-white shadow-lg mb-4">
                <Award className="w-8 h-8" />
              </div>
              <h2 className="text-3xl text-gray-900">{t('aboutUsPage.fit4StartTitle')}</h2>
              <div className="space-y-4 text-lg text-gray-600 leading-relaxed">
                <p>{t('aboutUsPage.fit4StartParagraph1')}</p>
                <p>{t('aboutUsPage.fit4StartParagraph2')}</p>
              </div>
              <div className="flex items-start gap-3 p-4 bg-white rounded-xl shadow-md">
                <CheckCircle className="w-6 h-6 text-teal-600 flex-shrink-0 mt-1" />
                <div>
                  <div className="text-gray-900 mb-1">{t('aboutUsPage.fit4StartCardTitle')}</div>
                  <div className="text-sm text-gray-600">{t('aboutUsPage.fit4StartCardDesc')}</div>
                </div>
              </div>
            </div>
            <div className="relative">
              <div className="relative rounded-2xl overflow-hidden shadow-2xl">
                <ImageWithFallback 
                  src="https://images.unsplash.com/photo-1742042314436-eb55f2d44478?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxMdXhlbWJvdXJnJTIwdGVjaG5vbG9neSUyMGlubm92YXRpb258ZW58MXx8fHwxNzYxODA0NTY5fDA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral"
                  alt="Luxembourg technology innovation"
                  className="w-full h-96 object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Our Values */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-16">
            <Badge className="bg-violet-100 text-violet-700 px-4 py-2 mb-6">{t('aboutUsPage.valuesBadge')}</Badge>
            <h2 className="text-4xl text-gray-900 mb-4">{t('aboutUsPage.valuesTitle')}</h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              {t('aboutUsPage.valuesDescription')}
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8">
            {values.map((value, index) => (
              <Card key={index} className="p-6 border-0 shadow-lg hover:shadow-xl transition-shadow">
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-gradient-to-br from-teal-100 to-blue-100 text-teal-600 mb-4">
                  {value.icon}
                </div>
                <h3 className="text-xl text-gray-900 mb-2">{value.title}</h3>
                <p className="text-gray-600">{value.description}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Team Highlights */}
      <section className="py-20 bg-gradient-to-br from-teal-50 to-blue-50">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="max-w-4xl mx-auto">
            <div className="text-center mb-12">
              <Badge className="bg-teal-100 text-teal-700 px-4 py-2 mb-6">{t('aboutUsPage.teamBadge')}</Badge>
              <h2 className="text-4xl text-gray-900 mb-4">
                {t('aboutUsPage.teamTitle')}
              </h2>
              <p className="text-xl text-gray-600">
                {t('aboutUsPage.teamDescription')}
              </p>
            </div>

            <div className="grid md:grid-cols-2 gap-6">
              {teamHighlights.map((highlight, index) => (
                <div key={index} className="flex items-start gap-3 p-4 bg-white rounded-xl shadow-md">
                  <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                  <span className="text-gray-900">{highlight}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Timeline */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-16">
            <Badge className="bg-blue-100 text-blue-700 px-4 py-2 mb-6">{t('aboutUsPage.journeyBadge')}</Badge>
            <h2 className="text-4xl text-gray-900 mb-4">{t('aboutUsPage.journeyTitle')}</h2>
            <p className="text-xl text-gray-600">
              {t('aboutUsPage.journeyDescription')}
            </p>
          </div>

          <div className="max-w-4xl mx-auto space-y-8">
            {milestones.map((milestone, index) => (
              <div key={index} className="flex gap-8">
                <div className="flex-shrink-0 w-32 text-right">
                  <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-gradient-to-br from-teal-500 to-blue-500 text-white shadow-lg">
                    <span className="text-2xl">{milestone.year}</span>
                  </div>
                </div>
                <div className="flex-1 pb-8 border-l-2 border-gray-200 pl-8 relative">
                  <div className="absolute -left-2 top-8 w-4 h-4 rounded-full bg-teal-500"></div>
                  <Card className="p-6 shadow-lg hover:shadow-xl transition-shadow">
                    <h3 className="text-2xl text-gray-900 mb-2">{milestone.title}</h3>
                    <p className="text-gray-600">{milestone.description}</p>
                  </Card>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Mission Statement */}
      <section className="py-20 bg-gradient-to-br from-gray-50 to-violet-50">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="max-w-4xl mx-auto text-center space-y-6">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-teal-500 to-blue-500 text-white shadow-lg mb-4">
              <Lightbulb className="w-8 h-8" />
            </div>
            <h2 className="text-4xl text-gray-900">{t('aboutUsPage.missionTitle')}</h2>
            <p className="text-2xl text-gray-700 leading-relaxed">
              {t('aboutUsPage.missionStatement')}
            </p>
            <p className="text-lg text-gray-600">
              {t('aboutUsPage.missionDescription')}
            </p>
          </div>
        </div>
      </section>

      {/* Geographic Reach */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-12 items-start">
            <div>
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-teal-500 to-blue-500 text-white shadow-lg mb-6">
                <Globe className="w-8 h-8" />
              </div>
              <h2 className="text-3xl text-gray-900 mb-6">{t('aboutUsPage.geographicTitle')}</h2>
              <div className="space-y-4 text-lg text-gray-600 leading-relaxed mb-8">
                <p>{t('aboutUsPage.geographicParagraph1')}</p>
                <p>{t('aboutUsPage.geographicParagraph2')}</p>
              </div>
              <div className="grid grid-cols-2 gap-6">
                <div className="bg-gradient-to-br from-teal-50 to-blue-50 p-6 rounded-2xl border border-teal-100">
                  <div className="text-3xl text-teal-600 mb-2">🇱🇺</div>
                  <div className="text-lg text-gray-900">{t('aboutUsPage.luxembourgLabel')}</div>
                  <div className="text-sm text-gray-600">{t('aboutUsPage.luxembourgSubLabel')}</div>
                </div>
                <div className="bg-gradient-to-br from-blue-50 to-violet-50 p-6 rounded-2xl border border-blue-100">
                  <div className="text-3xl text-blue-600 mb-2">🇫🇷</div>
                  <div className="text-lg text-gray-900">{t('aboutUsPage.franceLabel')}</div>
                  <div className="text-sm text-gray-600">{t('aboutUsPage.franceSubLabel')}</div>
                </div>
              </div>
            </div>
            <div className="lg:mt-[88px]">
              <Card className="p-8 bg-gradient-to-br from-teal-50 to-blue-50 border-teal-200 h-full">
                <h3 className="text-2xl text-gray-900 mb-6">{t('aboutUsPage.whyEuropeTitle')}</h3>
                <div className="space-y-4">
                  <div className="flex items-start gap-3">
                    <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                    <div>
                      <div className="text-gray-900 mb-1">{t('aboutUsPage.whyEurope1Title')}</div>
                      <div className="text-sm text-gray-600">{t('aboutUsPage.whyEurope1Desc')}</div>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                    <div>
                      <div className="text-gray-900 mb-1">{t('aboutUsPage.whyEurope2Title')}</div>
                      <div className="text-sm text-gray-600">{t('aboutUsPage.whyEurope2Desc')}</div>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                    <div>
                      <div className="text-gray-900 mb-1">{t('aboutUsPage.whyEurope3Title')}</div>
                      <div className="text-sm text-gray-600">{t('aboutUsPage.whyEurope3Desc')}</div>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <CheckCircle className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                    <div>
                      <div className="text-gray-900 mb-1">{t('aboutUsPage.whyEurope4Title')}</div>
                      <div className="text-sm text-gray-600">{t('aboutUsPage.whyEurope4Desc')}</div>
                    </div>
                  </div>
                </div>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 bg-gradient-to-br from-blue-600 to-indigo-600">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 text-center">
          <div className="max-w-3xl mx-auto space-y-8">
            <h2 className="text-4xl text-white">{t('aboutUsPage.ctaTitle')}</h2>
            <p className="text-xl text-blue-50">
              {t('aboutUsPage.ctaDescription')}
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Button className="bg-white text-blue-600 hover:bg-gray-100 px-10 py-6 text-lg rounded-xl shadow-xl">
                {t('aboutUsPage.getStartedButton')}
                <ArrowRight className="ml-2 w-5 h-5" />
              </Button>
              <Button variant="outline" className="border-2 border-white bg-white/10 text-white hover:bg-white hover:text-blue-600 px-10 py-6 text-lg rounded-xl backdrop-blur-sm">
                {t('aboutUsPage.contactTeamButton')}
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}