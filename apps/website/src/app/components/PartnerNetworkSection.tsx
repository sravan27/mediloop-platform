import { ArrowRight, TrendingUp, Users, DollarSign, Handshake, Store, Smartphone, Heart } from "lucide-react";
import { Button } from "./ui/button";
import { useLanguage } from "../contexts/LanguageContext";

export function PartnerNetworkSection() {
  const { t } = useLanguage();
  
  const partnerBenefits = [
    {
      icon: TrendingUp,
      title: t('partner.benefit1Title'),
      description: t('partner.benefit1Desc')
    },
    {
      icon: Users,
      title: t('partner.benefit2Title'),
      description: t('partner.benefit2Desc')
    },
    {
      icon: DollarSign,
      title: t('partner.benefit3Title'),
      description: t('partner.benefit3Desc')
    }
  ];

  return (
    <section className="py-24 bg-white">
      <div className="max-w-7xl mx-auto px-6 lg:px-8">
        {/* Header */}
        <div className="text-center mb-20">
          <div className="inline-flex items-center space-x-2 bg-purple-100 rounded-full px-4 py-2 mb-6">
            <Handshake className="w-4 h-4 text-purple-600" />
            <span className="text-sm font-medium text-purple-700">{t('partner.badge')}</span>
          </div>
          <h2 className="text-4xl lg:text-5xl font-bold text-gray-900 mb-6">
            {t('partner.title')}
          </h2>
          <p className="text-xl text-gray-600 max-w-3xl mx-auto leading-relaxed">
            {t('partner.description')}
          </p>
        </div>

        {/* Partner Types */}
        <div className="bg-gradient-to-br from-purple-50 to-pink-50 rounded-3xl p-12 mb-20">
          <h3 className="text-3xl font-bold text-gray-900 text-center mb-12">{t('partner.whoCanPartner')}</h3>
          <div className="grid md:grid-cols-3 gap-8">
            <div className="text-center">
              <div className="w-16 h-16 bg-gradient-to-br from-purple-500 to-pink-600 rounded-2xl flex items-center justify-center mx-auto mb-4">
                <Store className="w-8 h-8 text-white" />
              </div>
              <h4 className="text-xl font-bold text-gray-900 mb-3">{t('partner.type1Title')}</h4>
              <p className="text-gray-600">{t('partner.type1Desc')}</p>
            </div>
            <div className="text-center">
              <div className="w-16 h-16 bg-gradient-to-br from-purple-500 to-pink-600 rounded-2xl flex items-center justify-center mx-auto mb-4">
                <Smartphone className="w-8 h-8 text-white" />
              </div>
              <h4 className="text-xl font-bold text-gray-900 mb-3">{t('partner.type2Title')}</h4>
              <p className="text-gray-600">{t('partner.type2Desc')}</p>
            </div>
            <div className="text-center">
              <div className="w-16 h-16 bg-gradient-to-br from-purple-500 to-pink-600 rounded-2xl flex items-center justify-center mx-auto mb-4">
                <Heart className="w-8 h-8 text-white" />
              </div>
              <h4 className="text-xl font-bold text-gray-900 mb-3">{t('partner.type3Title')}</h4>
              <p className="text-gray-600">{t('partner.type3Desc')}</p>
            </div>
          </div>
        </div>

        {/* Partner Benefits */}
        <div className="grid md:grid-cols-3 gap-8 mb-20">
          {partnerBenefits.map((benefit, index) => (
            <div key={index} className="text-center group">
              <div className="w-16 h-16 bg-gradient-to-br from-purple-100 to-pink-100 rounded-2xl flex items-center justify-center mx-auto mb-6 group-hover:scale-110 transition-transform duration-300">
                <benefit.icon className="w-8 h-8 text-purple-600" />
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-3">
                {benefit.title}
              </h3>
              <p className="text-gray-600 leading-relaxed">
                {benefit.description}
              </p>
            </div>
          ))}
        </div>



        {/* CTA Section */}
        <div className="bg-gradient-to-r from-purple-600 to-pink-600 rounded-3xl p-12 text-center text-white">
          <h3 className="text-3xl font-bold mb-4">
            {t('partner.ctaTitle')}
          </h3>
          <p className="text-xl text-purple-100 mb-8 max-w-2xl mx-auto">
            {t('partner.ctaDescription')}
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Button 
              size="lg" 
              className="bg-white text-purple-600 hover:bg-gray-100 px-8 py-4 rounded-xl font-semibold"
              onClick={() => window.location.href = "#/become-partner"}
            >
              {t('partner.becomePartner')}
              <ArrowRight className="w-5 h-5 ml-2" />
            </Button>
            <Button 
              variant="outline" 
              size="lg" 
              className="border-white bg-white/10 text-white hover:bg-white hover:text-purple-600 px-8 py-4 rounded-xl backdrop-blur-sm"
              onClick={() => window.location.href = "#/become-partner"}
            >
              {t('partner.learnMore')}
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}