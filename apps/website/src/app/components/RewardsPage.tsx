import { Gift, TrendingUp, Star, Wallet, Award, Users, Shield, Sparkles, CheckCircle2, Target, Trophy, Crown, Zap, Heart, ArrowRight } from "lucide-react";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { ImageWithFallback } from "./figma/ImageWithFallback";
import rewardsHeroImage from "figma:asset/b61d8f660047bbbc831a1a2d901920499a84596d.png";
import { useLanguage } from "../contexts/LanguageContext";

export function RewardsPage() {
  const { t } = useLanguage();
  
  const benefits = [
    {
      icon: <Gift className="w-6 h-6" />,
      title: t('rewardsPage.benefit1Title'),
      description: t('rewardsPage.benefit1Desc')
    },
    {
      icon: <TrendingUp className="w-6 h-6" />,
      title: t('rewardsPage.benefit2Title'),
      description: t('rewardsPage.benefit2Desc')
    },
    {
      icon: <Wallet className="w-6 h-6" />,
      title: t('rewardsPage.benefit3Title'),
      description: t('rewardsPage.benefit3Desc')
    },
    {
      icon: <Shield className="w-6 h-6" />,
      title: t('rewardsPage.benefit4Title'),
      description: t('rewardsPage.benefit4Desc')
    }
  ];

  const userTypes = [
    { icon: <Users className="w-5 h-5" />, label: t('rewardsPage.userTypePatients') },
    { icon: <Award className="w-5 h-5" />, label: t('rewardsPage.userTypeProviders') },
    { icon: <Sparkles className="w-5 h-5" />, label: t('rewardsPage.userTypePharmacists') }
  ];

  const tiers = [
    {
      name: t('rewardsPage.tierBronze'),
      icon: <Target className="w-8 h-8" />,
      color: "from-amber-600 to-amber-700",
      bgColor: "from-amber-50 to-amber-100",
      points: t('rewardsPage.tierBronzePoints'),
      benefits: [
        t('rewardsPage.tierBronzeBenefit1'),
        t('rewardsPage.tierBronzeBenefit2'),
        t('rewardsPage.tierBronzeBenefit3'),
        t('rewardsPage.tierBronzeBenefit4')
      ]
    },
    {
      name: t('rewardsPage.tierSilver'),
      icon: <Trophy className="w-8 h-8" />,
      color: "from-gray-400 to-gray-600",
      bgColor: "from-gray-50 to-gray-100",
      points: t('rewardsPage.tierSilverPoints'),
      benefits: [
        t('rewardsPage.tierSilverBenefit1'),
        t('rewardsPage.tierSilverBenefit2'),
        t('rewardsPage.tierSilverBenefit3'),
        t('rewardsPage.tierSilverBenefit4'),
        t('rewardsPage.tierSilverBenefit5')
      ]
    },
    {
      name: t('rewardsPage.tierGold'),
      icon: <Crown className="w-8 h-8" />,
      color: "from-yellow-500 to-yellow-600",
      bgColor: "from-yellow-50 to-yellow-100",
      points: t('rewardsPage.tierGoldPoints'),
      benefits: [
        t('rewardsPage.tierGoldBenefit1'),
        t('rewardsPage.tierGoldBenefit2'),
        t('rewardsPage.tierGoldBenefit3'),
        t('rewardsPage.tierGoldBenefit4'),
        t('rewardsPage.tierGoldBenefit5'),
        t('rewardsPage.tierGoldBenefit6')
      ]
    }
  ];

  const earnWays = [
    {
      icon: <Users className="w-6 h-6" />,
      title: t('rewardsPage.earnWay1Title'),
      points: "100 points",
      description: t('rewardsPage.earnWay1Desc')
    },
    {
      icon: <Heart className="w-6 h-6" />,
      title: t('rewardsPage.earnWay2Title'),
      points: "50 points",
      description: t('rewardsPage.earnWay2Desc')
    },
    {
      icon: <Zap className="w-6 h-6" />,
      title: t('rewardsPage.earnWay3Title'),
      points: "10-25 points",
      description: t('rewardsPage.earnWay3Desc')
    },
    {
      icon: <Trophy className="w-6 h-6" />,
      title: t('rewardsPage.earnWay4Title'),
      points: "Monthly",
      description: t('rewardsPage.earnWay4Desc')
    }
  ];

  return (
    <>
      {/* Hero Section */}
      <section className="relative bg-gradient-to-br from-violet-50 via-white to-teal-50 overflow-hidden">
        <div className="absolute inset-0 bg-grid-pattern opacity-5 pointer-events-none"></div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-32">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div className="space-y-8">
              <Badge className="bg-gradient-to-r from-violet-600 to-teal-600 hover:from-violet-700 hover:to-teal-700 text-white px-4 py-2 inline-flex items-center gap-2">
                <Star className="w-4 h-4" />
                {t('rewardsPage.badge')}
              </Badge>
              
              <div className="space-y-6">
                <h1 className="text-5xl sm:text-6xl lg:text-7xl">
                  <span className="block text-gray-900">{t('rewardsPage.hero1')}</span>
                  <span className="block text-transparent bg-clip-text bg-gradient-to-r from-violet-600 to-teal-600">
                    {t('rewardsPage.hero2')}
                  </span>
                </h1>
                
                <p className="text-xl text-gray-600 max-w-xl leading-relaxed">
                  {t('rewardsPage.heroDesc')}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-4">
                <Button size="lg" className="bg-gradient-to-r from-violet-600 to-teal-600 hover:from-violet-700 hover:to-teal-700 text-white px-8 py-6 rounded-xl group">
                  {t('rewardsPage.joinNow')}
                  <ArrowRight className="w-5 h-5 ml-2 group-hover:translate-x-1 transition-transform" />
                </Button>
                <Button variant="outline" size="lg" className="border-gray-300 text-gray-700 hover:bg-gray-50 px-8 py-6 rounded-xl">
                  {t('rewardsPage.viewTiers')}
                </Button>
              </div>

              {/* Trust Stats */}
              <div className="grid grid-cols-3 gap-6 pt-8 border-t border-gray-200">
                <div>
                  <div className="text-3xl text-violet-600">3</div>
                  <div className="text-sm text-gray-600">{t('rewardsPage.stat1')}</div>
                </div>
                <div>
                  <div className="text-3xl text-teal-600">10+</div>
                  <div className="text-sm text-gray-600">{t('rewardsPage.stat2')}</div>
                </div>
                <div>
                  <div className="text-3xl text-blue-600">∞</div>
                  <div className="text-sm text-gray-600">{t('rewardsPage.stat3')}</div>
                </div>
              </div>
            </div>

            <div className="relative">
              <div className="relative rounded-3xl overflow-hidden shadow-2xl">
                <ImageWithFallback
                  src={rewardsHeroImage}
                  alt="Rewards Program"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-violet-900/20 to-transparent pointer-events-none"></div>
              </div>
              {/* Floating element */}
              <div className="absolute -top-6 -right-6 bg-white p-4 rounded-2xl shadow-xl hidden lg:block">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-gradient-to-br from-violet-100 to-teal-100 flex items-center justify-center">
                    <Trophy className="w-6 h-6 text-violet-600" />
                  </div>
                  <div>
                    <div className="text-sm text-gray-900">Earn & Redeem</div>
                    <div className="text-xs text-gray-500">Points on every visit</div>
                  </div>
                </div>
              </div>
              <div className="absolute -bottom-6 -right-6 w-32 h-32 bg-gradient-to-br from-violet-400 to-teal-400 rounded-full blur-3xl opacity-50"></div>
              <div className="absolute -top-6 -left-6 w-32 h-32 bg-gradient-to-br from-teal-400 to-blue-400 rounded-full blur-3xl opacity-50"></div>
            </div>
          </div>
        </div>
      </section>

      {/* Quick Benefits Overview */}
      <section className="py-16 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          {/* User Types */}
          <div className="flex flex-wrap justify-center gap-4 mb-12">
            {userTypes.map((type, index) => (
              <div 
                key={index}
                className="inline-flex items-center gap-2 px-6 py-3 bg-white border border-gray-200 rounded-full shadow-sm"
              >
                <div className="text-teal-600">
                  {type.icon}
                </div>
                <span className="text-gray-700">{type.label}</span>
              </div>
            ))}
          </div>

          {/* Benefits Grid */}
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {benefits.map((benefit, index) => (
              <div 
                key={index}
                className="bg-white rounded-3xl border border-gray-100 p-8 shadow-sm hover:shadow-lg transition-all duration-300 hover:-translate-y-1"
              >
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-violet-100 to-teal-100 flex items-center justify-center text-violet-600 mb-5">
                  {benefit.icon}
                </div>
                <h3 className="text-xl text-gray-900 mb-3">{benefit.title}</h3>
                <p className="text-gray-600 leading-relaxed">
                  {benefit.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="relative bg-white rounded-3xl p-8 sm:p-12 lg:p-16 shadow-xl border border-violet-100">
            {/* Decorative badge at the top */}
            <div className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2">
              <div className="bg-gradient-to-r from-violet-600 to-teal-600 text-white px-6 py-3 rounded-full shadow-lg">
                <Sparkles className="w-5 h-5 inline mr-2" />
                <span>{t('rewardsPage.howItWorksBadge')}</span>
              </div>
            </div>
            
            <div className="text-center space-y-6 mt-4">
              <h2 className="text-3xl sm:text-4xl text-gray-900">
                {t('rewardsPage.howItWorksTitle1')}{" "}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-violet-600 to-teal-600">
                  {t('rewardsPage.howItWorksTitle2')}
                </span>
              </h2>
              <p className="text-lg sm:text-xl text-gray-600 leading-relaxed max-w-3xl mx-auto">
                {t('rewardsPage.howItWorksDesc')}
              </p>
              
              {/* Three steps in a row */}
              <div className="grid md:grid-cols-3 gap-8 pt-8">
                <div className="text-center">
                  <div className="w-16 h-16 rounded-full bg-gradient-to-br from-violet-100 to-violet-200 text-violet-600 flex items-center justify-center mx-auto mb-4 text-2xl">
                    1
                  </div>
                  <h3 className="text-lg text-gray-900 mb-2">{t('rewardsPage.step1Title')}</h3>
                  <p className="text-gray-600">
                    {t('rewardsPage.step1Desc')}
                  </p>
                </div>
                <div className="text-center">
                  <div className="w-16 h-16 rounded-full bg-gradient-to-br from-teal-100 to-teal-200 text-teal-600 flex items-center justify-center mx-auto mb-4 text-2xl">
                    2
                  </div>
                  <h3 className="text-lg text-gray-900 mb-2">{t('rewardsPage.step2Title')}</h3>
                  <p className="text-gray-600">
                    {t('rewardsPage.step2Desc')}
                  </p>
                </div>
                <div className="text-center">
                  <div className="w-16 h-16 rounded-full bg-gradient-to-br from-blue-100 to-blue-200 text-blue-600 flex items-center justify-center mx-auto mb-4 text-2xl">
                    3
                  </div>
                  <h3 className="text-lg text-gray-900 mb-2">{t('rewardsPage.step3Title')}</h3>
                  <p className="text-gray-600">
                    {t('rewardsPage.step3Desc')}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap justify-center gap-4 pt-6">
                <div className="flex items-center gap-2 bg-violet-50 px-4 py-2 rounded-lg">
                  <CheckCircle2 className="w-5 h-5 text-violet-600" />
                  <span className="text-sm text-gray-700">{t('rewardsPage.feature1')}</span>
                </div>
                <div className="flex items-center gap-2 bg-teal-50 px-4 py-2 rounded-lg">
                  <CheckCircle2 className="w-5 h-5 text-teal-600" />
                  <span className="text-sm text-gray-700">{t('rewardsPage.feature2')}</span>
                </div>
                <div className="flex items-center gap-2 bg-blue-50 px-4 py-2 rounded-lg">
                  <CheckCircle2 className="w-5 h-5 text-blue-600" />
                  <span className="text-sm text-gray-700">{t('rewardsPage.feature3')}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Membership Tiers */}
      <section className="py-20 bg-gradient-to-br from-gray-50 via-white to-gray-100">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-16">
            <div className="inline-flex items-center space-x-2 bg-violet-100 rounded-full px-4 py-2 mb-6">
              <Trophy className="w-4 h-4 text-violet-600" />
              <span className="text-sm font-medium text-violet-700">{t('rewardsPage.tiersLabel')}</span>
            </div>
            <h2 className="text-4xl lg:text-5xl text-gray-900 mb-6">
              {t('rewardsPage.tiersTitle')}
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              {t('rewardsPage.tiersDesc')}
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            {tiers.map((tier, index) => (
              <div 
                key={index}
                className="bg-white rounded-3xl border border-gray-100 overflow-hidden shadow-lg hover:shadow-2xl transition-all duration-300 hover:-translate-y-2"
              >
                <div className={`bg-gradient-to-br ${tier.bgColor} p-8 text-center`}>
                  <div className={`w-20 h-20 rounded-full bg-gradient-to-br ${tier.color} flex items-center justify-center mx-auto mb-4 text-white shadow-lg`}>
                    {tier.icon}
                  </div>
                  <h3 className="text-2xl text-gray-900 mb-2">{tier.name}</h3>
                  <p className="text-sm text-gray-600">{tier.points}</p>
                </div>
                
                <div className="p-8">
                  <h4 className="text-lg text-gray-900 mb-4">Benefits Include:</h4>
                  <ul className="space-y-3">
                    {tier.benefits.map((benefit, benefitIndex) => (
                      <li key={benefitIndex} className="flex items-start gap-3">
                        <CheckCircle2 className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                        <span className="text-gray-600">{benefit}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Ways to Earn */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-16">
            <div className="inline-flex items-center space-x-2 bg-teal-100 rounded-full px-4 py-2 mb-6">
              <Star className="w-4 h-4 text-teal-600" />
              <span className="text-sm font-medium text-teal-700">{t('rewardsPage.earnBadge')}</span>
            </div>
            <h2 className="text-4xl lg:text-5xl text-gray-900 mb-6">
              {t('rewardsPage.earnTitle')}
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              {t('rewardsPage.earnDesc')}
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {earnWays.map((way, index) => (
              <div 
                key={index}
                className="bg-gradient-to-br from-white to-gray-50 rounded-3xl border border-gray-100 p-8 shadow-sm hover:shadow-lg transition-all duration-300"
              >
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-teal-100 to-cyan-100 flex items-center justify-center text-teal-600 mb-5">
                  {way.icon}
                </div>
                <h3 className="text-xl text-gray-900 mb-2">{way.title}</h3>
                <div className="inline-flex items-center gap-2 px-3 py-1 bg-teal-50 rounded-full mb-3">
                  <Star className="w-4 h-4 text-teal-600" />
                  <span className="text-sm text-teal-700">{way.points}</span>
                </div>
                <p className="text-gray-600">
                  {way.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 bg-gradient-to-br from-violet-50 via-teal-50 to-cyan-50">
        <div className="max-w-4xl mx-auto px-6 lg:px-8 text-center">
          <div className="bg-white rounded-3xl border border-gray-100 p-12 shadow-xl">
            <div className="w-20 h-20 rounded-full bg-gradient-to-br from-violet-600 to-teal-600 flex items-center justify-center mx-auto mb-6">
              <Gift className="w-10 h-10 text-white" />
            </div>
            <h2 className="text-3xl lg:text-4xl text-gray-900 mb-4">
              {t('rewardsPage.ctaTitle')}
            </h2>
            <p className="text-xl text-gray-600 mb-8">
              {t('rewardsPage.ctaSubtitle')}
            </p>
            <Button className="bg-gradient-to-r from-violet-600 to-teal-600 hover:from-violet-700 hover:to-teal-700 text-white px-10 py-6 text-lg rounded-xl shadow-xl">
              {t('rewardsPage.ctaButton')}
              <ArrowRight className="w-5 h-5 ml-2" />
            </Button>
            <p className="text-sm text-gray-500 mt-6">
              {t('rewardsPage.ctaFooter')}
            </p>
          </div>
        </div>
      </section>
    </>
  );
}