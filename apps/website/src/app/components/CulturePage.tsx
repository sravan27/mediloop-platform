import { Heart, Users, Lightbulb, Globe, TrendingUp, BookOpen, Eye, Zap, MapPin, Calendar, Coffee, Mountain, Dumbbell, GraduationCap, MessageSquare, Award, Target, Sparkles, Building2, ArrowRight, CheckCircle } from "lucide-react";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Badge } from "./ui/badge";
import { ImageWithFallback } from "./figma/ImageWithFallback";
import { useNavigate } from "react-router-dom";
import { useLanguage } from "../contexts/LanguageContext";
import cultureHeroImage from "figma:asset/ee5e6e3fb771f00b51c75f28abbd03dd709d0bd3.png";

export function CulturePage() {
  const navigate = useNavigate();
  const { t } = useLanguage();

  const coreValues = [
    {
      icon: <Heart className="w-8 h-8" />,
      titleKey: "value1Title",
      descKey: "value1Desc",
      color: "from-rose-500 to-pink-500",
      bgColor: "from-rose-50 to-pink-50"
    },
    {
      icon: <Users className="w-8 h-8" />,
      titleKey: "value2Title",
      descKey: "value2Desc",
      color: "from-blue-500 to-indigo-500",
      bgColor: "from-blue-50 to-indigo-50"
    },
    {
      icon: <Lightbulb className="w-8 h-8" />,
      titleKey: "value3Title",
      descKey: "value3Desc",
      color: "from-teal-500 to-cyan-500",
      bgColor: "from-teal-50 to-cyan-50"
    },
    {
      icon: <Globe className="w-8 h-8" />,
      titleKey: "value4Title",
      descKey: "value4Desc",
      color: "from-purple-500 to-violet-500",
      bgColor: "from-purple-50 to-violet-50"
    }
  ];

  const supportingValues = [
    {
      icon: <Eye className="w-6 h-6" />,
      titleKey: "support1Title",
      descKey: "support1Desc"
    },
    {
      icon: <BookOpen className="w-6 h-6" />,
      titleKey: "support2Title",
      descKey: "support2Desc"
    },
    {
      icon: <TrendingUp className="w-6 h-6" />,
      titleKey: "support3Title",
      descKey: "support3Desc"
    },
    {
      icon: <Coffee className="w-6 h-6" />,
      titleKey: "support4Title",
      descKey: "support4Desc"
    }
  ];

  const teamStructure = [
    {
      icon: <Zap className="w-6 h-6" />,
      titleKey: "team1Title",
      descKey: "team1Desc",
      color: "bg-teal-100 text-teal-600"
    },
    {
      icon: <Building2 className="w-6 h-6" />,
      titleKey: "team2Title",
      descKey: "team2Desc",
      color: "bg-blue-100 text-blue-600"
    },
    {
      icon: <Users className="w-6 h-6" />,
      titleKey: "team3Title",
      descKey: "team3Desc",
      color: "bg-purple-100 text-purple-600"
    }
  ];

  const workEnvironment = [
    {
      icon: <MapPin className="w-6 h-6" />,
      titleKey: "env1Title",
      descKey: "env1Desc",
      gradient: "from-teal-500 to-cyan-500"
    },
    {
      icon: <Globe className="w-6 h-6" />,
      titleKey: "env2Title",
      descKey: "env2Desc",
      gradient: "from-blue-500 to-indigo-500"
    },
    {
      icon: <Building2 className="w-6 h-6" />,
      titleKey: "env3Title",
      descKey: "env3Desc",
      gradient: "from-purple-500 to-pink-500"
    }
  ];

  const growthOpportunities = [
    {
      icon: <GraduationCap className="w-6 h-6" />,
      titleKey: "growth1Title",
      descKey: "growth1Desc"
    },
    {
      icon: <MessageSquare className="w-6 h-6" />,
      titleKey: "growth2Title",
      descKey: "growth2Desc"
    },
    {
      icon: <Calendar className="w-6 h-6" />,
      titleKey: "growth3Title",
      descKey: "growth3Desc"
    },
    {
      icon: <Target className="w-6 h-6" />,
      titleKey: "growth4Title",
      descKey: "growth4Desc"
    }
  ];

  const teamActivities = [
    {
      icon: <Mountain className="w-12 h-12" />,
      titleKey: "activity1Title",
      descKey: "activity1Desc",
      image: "https://images.unsplash.com/photo-1551632811-561732d1e306?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHx0ZWFtJTIwaGlraW5nJTIwb3V0ZG9vcnxlbnwxfHx8fDE3MzQ4ODAwMDB8MA&ixlib=rb-4.1.0&q=80&w=1080"
    },
    {
      icon: <Dumbbell className="w-12 h-12" />,
      titleKey: "activity2Title",
      descKey: "activity2Desc",
      image: "https://images.unsplash.com/photo-1517836357463-d25dfeac3438?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxmaXRuZXNzJTIwZ3JvdXAlMjB0ZWFtfGVufDF8fHx8MTczNDg4MDAwMHww&ixlib=rb-4.1.0&q=80&w=1080"
    },
    {
      icon: <Coffee className="w-12 h-12" />,
      titleKey: "activity3Title",
      descKey: "activity3Desc",
      image: "https://images.unsplash.com/photo-1521737711867-e3b97375f902?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHx0ZWFtJTIwbWVldGluZyUyMGNvZmZlZXxlbnwxfHx8fDE3MzQ4ODAwMDB8MA&ixlib=rb-4.1.0&q=80&w=1080"
    }
  ];

  const milestones = [
    {
      yearKey: "milestone1Year",
      titleKey: "milestone1Title",
      descKey: "milestone1Desc",
      achieved: true
    },
    {
      yearKey: "milestone2Year",
      titleKey: "milestone2Title",
      descKey: "milestone2Desc",
      achieved: false
    },
    {
      yearKey: "milestone3Year",
      titleKey: "milestone3Title",
      descKey: "milestone3Desc",
      achieved: false
    }
  ];

  return (
    <div className="min-h-screen bg-white">
      {/* Hero Section */}
      <div className="relative bg-gradient-to-br from-teal-50 via-white to-cyan-50 overflow-hidden">
        <div className="absolute inset-0 bg-grid-pattern opacity-5 pointer-events-none"></div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-32">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            {/* Left side - Text Content */}
            <div className="space-y-8">
              <Badge className="bg-teal-600 hover:bg-teal-600 text-white px-4 py-2 inline-flex items-center gap-2">
                <Sparkles className="w-4 h-4" />
                {t('culture.badge')}
              </Badge>
              
              <h1 className="text-5xl sm:text-6xl lg:text-7xl">
                <span className="block text-gray-900">{t('culture.heroTitle1')}</span>
                <span className="block text-transparent bg-clip-text bg-gradient-to-r from-teal-600 to-cyan-600">
                  {t('culture.heroTitle2')}
                </span>
              </h1>
              
              <p className="text-xl text-gray-600 leading-relaxed">
                {t('culture.heroDescription')}
              </p>

              <div className="flex flex-col sm:flex-row gap-4 pt-6">
                <Button 
                  size="lg" 
                  className="bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-700 hover:to-cyan-700 text-white px-8 py-6 rounded-xl group"
                  onClick={() => navigate('/careers')}
                >
                  {t('culture.exploreCareers')}
                  <ArrowRight className="w-5 h-5 ml-2 group-hover:translate-x-1 transition-transform" />
                </Button>
                <Button 
                  size="lg" 
                  variant="outline"
                  className="border-2 border-teal-600 text-teal-600 hover:bg-teal-50 px-8 py-6 rounded-xl"
                  onClick={() => navigate('/careers')}
                >
                  {t('culture.viewOpenRoles')}
                </Button>
              </div>
            </div>

            {/* Right side - Image */}
            <div className="relative">
              <div className="aspect-square rounded-3xl overflow-hidden shadow-2xl">
                <img
                  src={cultureHeroImage}
                  alt="Mediloop Culture"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="absolute -top-6 -right-6 w-72 h-72 bg-gradient-to-br from-teal-400/20 to-cyan-400/20 rounded-full blur-3xl -z-10"></div>
              <div className="absolute -bottom-6 -left-6 w-72 h-72 bg-gradient-to-tr from-purple-400/20 to-pink-400/20 rounded-full blur-3xl -z-10"></div>
            </div>
          </div>
        </div>
      </div>

      {/* Core Values Section */}
      <section className="py-20 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-4xl sm:text-5xl text-gray-900 mb-6">
              {t('culture.coreValuesTitle')}
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              {t('culture.coreValuesDescription')}
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-8">
            {coreValues.map((value, idx) => (
              <Card key={idx} className={`p-8 rounded-3xl border-2 hover:shadow-xl transition-all bg-gradient-to-br ${value.bgColor}`}>
                <div className={`inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br ${value.color} text-white mb-6`}>
                  {value.icon}
                </div>
                <h3 className="text-2xl text-gray-900 mb-4">{t(`culture.${value.titleKey}`)}</h3>
                <p className="text-gray-700 leading-relaxed">
                  {t(`culture.${value.descKey}`)}
                </p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Supporting Values Section */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 bg-gray-50">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-4xl sm:text-5xl text-gray-900 mb-6">
              {t('culture.supportingValuesTitle')}
            </h2>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {supportingValues.map((value, idx) => (
              <Card key={idx} className="p-6 rounded-2xl hover:shadow-lg transition-all">
                <div className="w-12 h-12 bg-teal-100 rounded-xl flex items-center justify-center text-teal-600 mb-4">
                  {value.icon}
                </div>
                <h3 className="text-lg text-gray-900 mb-2">{t(`culture.${value.titleKey}`)}</h3>
                <p className="text-sm text-gray-600 leading-relaxed">
                  {t(`culture.${value.descKey}`)}
                </p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Team Structure Section */}
      <section className="py-20 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-4xl sm:text-5xl text-gray-900 mb-6">
              {t('culture.teamStructureTitle')}
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              {t('culture.teamStructureDescription')}
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            {teamStructure.map((team, idx) => (
              <Card key={idx} className="p-8 rounded-3xl hover:shadow-xl transition-all">
                <div className={`inline-flex items-center justify-center w-14 h-14 rounded-2xl ${team.color} mb-6`}>
                  {team.icon}
                </div>
                <h3 className="text-2xl text-gray-900 mb-4">{t(`culture.${team.titleKey}`)}</h3>
                <p className="text-gray-600 leading-relaxed">
                  {t(`culture.${team.descKey}`)}
                </p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Work Environment Section */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 bg-gradient-to-br from-teal-50 to-cyan-50">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-4xl sm:text-5xl text-gray-900 mb-6">
              {t('culture.workEnvironmentTitle')}
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              {t('culture.workEnvironmentDescription')}
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            {workEnvironment.map((env, idx) => (
              <Card key={idx} className="p-8 rounded-3xl bg-white hover:shadow-xl transition-all">
                <div className={`inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-br ${env.gradient} text-white mb-6`}>
                  {env.icon}
                </div>
                <h3 className="text-xl text-gray-900 mb-4">{t(`culture.${env.titleKey}`)}</h3>
                <p className="text-gray-600 leading-relaxed">
                  {t(`culture.${env.descKey}`)}
                </p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Growth Opportunities Section */}
      <section className="py-20 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-4xl sm:text-5xl text-gray-900 mb-6">
              {t('culture.growthTitle')}
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              {t('culture.growthDescription')}
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {growthOpportunities.map((opportunity, idx) => (
              <Card key={idx} className="p-6 rounded-2xl hover:shadow-lg transition-all group">
                <div className="w-12 h-12 bg-gradient-to-br from-teal-100 to-cyan-100 rounded-xl flex items-center justify-center text-teal-600 mb-4 group-hover:scale-110 transition-transform">
                  {opportunity.icon}
                </div>
                <h3 className="text-lg text-gray-900 mb-2">{t(`culture.${opportunity.titleKey}`)}</h3>
                <p className="text-sm text-gray-600 leading-relaxed">
                  {t(`culture.${opportunity.descKey}`)}
                </p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Team Activities Section */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 bg-gray-50">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-4xl sm:text-5xl text-gray-900 mb-6">
              {t('culture.activitiesTitle')}
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              {t('culture.activitiesDescription')}
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            {teamActivities.map((activity, idx) => (
              <Card key={idx} className="rounded-3xl overflow-hidden hover:shadow-xl transition-all group">
                <div className="aspect-video overflow-hidden">
                  <img
                    src={activity.image}
                    alt={t(`culture.${activity.titleKey}`)}
                    className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                  />
                </div>
                <div className="p-6">
                  <div className="w-16 h-16 bg-gradient-to-br from-teal-100 to-cyan-100 rounded-2xl flex items-center justify-center text-teal-600 mb-4 mx-auto -mt-14 shadow-lg bg-white">
                    {activity.icon}
                  </div>
                  <h3 className="text-xl text-gray-900 mb-3 text-center">{t(`culture.${activity.titleKey}`)}</h3>
                  <p className="text-gray-600 text-center leading-relaxed">
                    {t(`culture.${activity.descKey}`)}
                  </p>
                </div>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Milestones Section */}
      <section className="py-20 px-4 sm:px-6 lg:px-8">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-4xl sm:text-5xl text-gray-900 mb-6">
              {t('culture.milestonesTitle')}
            </h2>
            <p className="text-xl text-gray-600">
              {t('culture.milestonesDescription')}
            </p>
          </div>

          <div className="space-y-8">
            {milestones.map((milestone, idx) => (
              <div key={idx} className="relative">
                <div className={`flex items-start gap-6 p-8 rounded-3xl border-2 ${
                  milestone.achieved ? 'bg-teal-50 border-teal-200' : 'bg-gray-50 border-gray-200'
                }`}>
                  <div className={`flex-shrink-0 w-20 h-20 rounded-2xl flex items-center justify-center text-white text-2xl ${
                    milestone.achieved 
                      ? 'bg-gradient-to-br from-teal-500 to-cyan-500' 
                      : 'bg-gradient-to-br from-gray-400 to-gray-500'
                  }`}>
                    {t(`culture.${milestone.yearKey}`)}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-3">
                      <h3 className="text-2xl text-gray-900">{t(`culture.${milestone.titleKey}`)}</h3>
                      {milestone.achieved && (
                        <Badge className="bg-teal-600 text-white">
                          <CheckCircle className="w-3 h-3 mr-1" />
                          Active
                        </Badge>
                      )}
                    </div>
                    <p className="text-gray-600 leading-relaxed">
                      {t(`culture.${milestone.descKey}`)}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 bg-gradient-to-br from-teal-600 to-cyan-600">
        <div className="max-w-4xl mx-auto text-center">
          <h2 className="text-4xl sm:text-5xl text-white mb-6">
            {t('culture.ctaTitle')}
          </h2>
          <p className="text-xl text-teal-50 mb-10">
            {t('culture.ctaDescription')}
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center pt-6">
            <Button 
              size="lg" 
              className="bg-white text-teal-600 hover:bg-gray-100 px-8 py-6 rounded-xl group"
              onClick={() => navigate('/careers')}
            >
              {t('culture.ctaButton1')}
              <ArrowRight className="w-5 h-5 ml-2 group-hover:translate-x-1 transition-transform" />
            </Button>
            <Button 
              size="lg" 
              variant="outline"
              className="border-2 border-white text-white hover:bg-white/10 px-8 py-6 rounded-xl"
              onClick={() => navigate('/careers')}
            >
              {t('culture.ctaButton2')}
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}