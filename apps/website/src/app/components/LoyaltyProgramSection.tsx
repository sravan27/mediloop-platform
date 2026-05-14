import { Star, Users, Award, Sparkles, ArrowRight } from "lucide-react";
import { Button } from "./ui/button";
import { useLanguage } from "../contexts/LanguageContext";

export function LoyaltyProgramSection() {
  const { t } = useLanguage();
  
  const userTypes = [
    { icon: <Users className="w-5 h-5" />, label: "Patients" },
    { icon: <Award className="w-5 h-5" />, label: "Healthcare Providers" },
    { icon: <Sparkles className="w-5 h-5" />, label: "Pharmacists" }
  ];

  return (
    <section className="py-20 bg-gradient-to-br from-violet-50 via-white to-teal-50">
      <div className="max-w-7xl mx-auto px-6 lg:px-8">
        <div className="bg-white rounded-3xl border border-gray-100 p-8 sm:p-12 lg:p-16 shadow-xl text-center">
          {/* Header with Badge */}
          <div className="inline-flex items-center space-x-2 bg-gradient-to-r from-violet-100 to-teal-100 rounded-full px-4 py-2 mb-6">
            <Star className="w-4 h-4 text-violet-600" />
            <span className="text-sm font-medium text-violet-700">{t('loyalty.badge')}</span>
          </div>
          
          <h2 className="text-4xl lg:text-5xl text-gray-900 mb-6">
            {t('loyalty.title')}
          </h2>
          
          <p className="text-xl text-gray-600 mb-8 max-w-2xl mx-auto">
            {t('loyalty.description')}
          </p>

          {/* User Types */}
          <div className="flex flex-wrap justify-center gap-4 mb-10">
            {userTypes.map((type, index) => (
              <div 
                key={index}
                className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-br from-gray-50 to-white border border-gray-200 rounded-full shadow-sm"
              >
                <div className="text-teal-600">
                  {type.icon}
                </div>
                <span className="text-gray-700">{type.label}</span>
              </div>
            ))}
          </div>

          {/* Quick Benefits */}
          <div className="grid md:grid-cols-3 gap-6 mb-10 text-left">
            <div className="p-6 bg-gradient-to-br from-violet-50 to-white rounded-2xl border border-violet-100">
              <div className="text-2xl mb-2">🎁</div>
              <h3 className="text-lg text-gray-900 mb-1">{t('loyalty.benefit1Title')}</h3>
              <p className="text-sm text-gray-600">{t('loyalty.benefit1Desc')}</p>
            </div>
            <div className="p-6 bg-gradient-to-br from-teal-50 to-white rounded-2xl border border-teal-100">
              <div className="text-2xl mb-2">⭐</div>
              <h3 className="text-lg text-gray-900 mb-1">{t('loyalty.benefit2Title')}</h3>
              <p className="text-sm text-gray-600">{t('loyalty.benefit2Desc')}</p>
            </div>
            <div className="p-6 bg-gradient-to-br from-cyan-50 to-white rounded-2xl border border-cyan-100">
              <div className="text-2xl mb-2">👑</div>
              <h3 className="text-lg text-gray-900 mb-1">{t('loyalty.benefit3Title')}</h3>
              <p className="text-sm text-gray-600">{t('loyalty.benefit3Desc')}</p>
            </div>
          </div>

          {/* CTA */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Button 
              onClick={() => window.location.href = '#rewards'}
              className="bg-gradient-to-r from-violet-600 to-teal-600 hover:from-violet-700 hover:to-teal-700 text-white px-8 py-6 text-lg rounded-xl shadow-xl"
            >
              {t('loyalty.joinCta')}
              <ArrowRight className="w-5 h-5 ml-2" />
            </Button>
            <Button 
              variant="outline"
              className="px-8 py-6 text-lg rounded-xl border-2 border-gray-200 hover:border-violet-600 hover:text-violet-600"
            >
              {t('loyalty.joinNow')}
            </Button>
          </div>
          
          <p className="text-sm text-gray-500 mt-6">
            {t('loyalty.alreadyMember')}
          </p>
        </div>
      </div>
    </section>
  );
}