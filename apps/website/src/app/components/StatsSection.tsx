import { TrendingUp } from "lucide-react";
import { useLanguage } from "../contexts/LanguageContext";

export function StatsSection() {
  const { t } = useLanguage();

  const stats = [
    {
      label: t('stats.happyPatients'),
      value: "250K+",
      growth: "+23%",
      description: t('stats.happyPatientsDesc')
    },
    {
      label: t('stats.healthcareProviders'), 
      value: "3,500+",
      growth: "+15%",
      description: t('stats.healthcareProvidersDesc')
    },
    {
      label: t('stats.prescriptionsFilled'),
      value: "480K+", 
      growth: "+42%",
      description: t('stats.prescriptionsFilledDesc')
    },
    {
      label: t('stats.citiesCovered'),
      value: "150+",
      growth: "+35%",
      description: t('stats.citiesCoveredDesc')
    }
  ];

  return (
    <section className="py-20 bg-gradient-to-br from-teal-600 to-cyan-700 relative overflow-hidden">
      {/* Background decoration */}
      <div className="absolute inset-0 opacity-20">
        <div className="absolute top-20 right-20 w-64 h-64 bg-white rounded-full blur-3xl"></div>
        <div className="absolute bottom-20 left-20 w-80 h-80 bg-white/30 rounded-full blur-3xl"></div>
      </div>
      
      <div className="relative max-w-7xl mx-auto px-6 lg:px-8">
        <div className="text-center mb-16">
          <h2 className="text-4xl font-bold text-white mb-4">
            {t('stats.title')}
          </h2>
          <p className="text-xl text-teal-100 max-w-3xl mx-auto">
            {t('stats.description')}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
          {stats.map((stat, index) => (
            <div key={index} className="text-center group">
              <div className="bg-white/10 backdrop-blur-sm rounded-2xl p-8 hover:bg-white/20 transition-all duration-300 hover:scale-105">
                <div className="space-y-4">
                  <div className="text-4xl lg:text-5xl font-bold text-white">
                    {stat.value}
                  </div>
                  <div className="flex items-center justify-center space-x-2">
                    <TrendingUp className="w-4 h-4 text-green-300" />
                    <span className="text-green-300 font-medium">{stat.growth}</span>
                  </div>
                  <div className="space-y-1">
                    <p className="font-semibold text-white">
                      {stat.label}
                    </p>
                    <p className="text-sm text-teal-100">
                      {stat.description}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Healthcare Organizations Carousel */}
        <div className="mt-16 text-center">
          <p className="text-teal-100 mb-8">{t('stats.trustedByOrganizations')}</p>
          <div className="relative overflow-hidden">
            <div className="flex animate-scroll space-x-12 items-center">
              {/* Healthcare organization logos */}
              <div className="flex items-center justify-center w-32 h-16 bg-white/20 backdrop-blur-sm rounded-lg px-4">
                <span className="text-white/80 font-semibold">MediCare</span>
              </div>
              <div className="flex items-center justify-center w-32 h-16 bg-white/20 backdrop-blur-sm rounded-lg px-4">
                <span className="text-white/80 font-semibold">HealthPlus</span>
              </div>
              <div className="flex items-center justify-center w-32 h-16 bg-white/20 backdrop-blur-sm rounded-lg px-4">
                <span className="text-white/80 font-semibold">CareFirst</span>
              </div>
              <div className="flex items-center justify-center w-32 h-16 bg-white/20 backdrop-blur-sm rounded-lg px-4">
                <span className="text-white/80 font-semibold">WellCare</span>
              </div>
              <div className="flex items-center justify-center w-32 h-16 bg-white/20 backdrop-blur-sm rounded-lg px-4">
                <span className="text-white/80 font-semibold">LifeMed</span>
              </div>
              <div className="flex items-center justify-center w-32 h-16 bg-white/20 backdrop-blur-sm rounded-lg px-4">
                <span className="text-white/80 font-semibold">HealthNet</span>
              </div>
              {/* Duplicate for seamless loop */}
              <div className="flex items-center justify-center w-32 h-16 bg-white/20 backdrop-blur-sm rounded-lg px-4">
                <span className="text-white/80 font-semibold">MediCare</span>
              </div>
              <div className="flex items-center justify-center w-32 h-16 bg-white/20 backdrop-blur-sm rounded-lg px-4">
                <span className="text-white/80 font-semibold">HealthPlus</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}