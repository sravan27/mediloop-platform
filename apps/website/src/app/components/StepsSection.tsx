import { Button } from "./ui/button";
import { UserPlus, Stethoscope, Truck, ArrowRight } from "lucide-react";
import { useLanguage } from "../contexts/LanguageContext";

export function StepsSection() {
  const { t } = useLanguage();

  const steps = [
    {
      number: "01",
      icon: UserPlus,
      title: t('steps.step1.title'),
      description: t('steps.step1.description'),
      action: t('steps.step1.action'),
      gradient: "from-teal-500 to-cyan-500"
    },
    {
      number: "02", 
      icon: Stethoscope,
      title: t('steps.step2.title'),
      description: t('steps.step2.description'),
      action: t('steps.step2.action'),
      gradient: "from-blue-500 to-indigo-500"
    },
    {
      number: "03",
      icon: Truck,
      title: t('steps.step3.title'),
      description: t('steps.step3.description'),
      action: t('steps.step3.action'), 
      gradient: "from-purple-500 to-pink-500"
    }
  ];

  return (
    <section className="py-16 sm:py-24 bg-white relative overflow-hidden">
      {/* Background decoration */}
      <div className="absolute inset-0 bg-gradient-to-br from-gray-50 to-white"></div>
      <div className="absolute top-0 left-1/2 transform -translate-x-1/2 w-96 h-96 bg-gradient-to-br from-teal-100 to-cyan-100 rounded-full opacity-20 blur-3xl"></div>

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-12 sm:mb-20">
          <div className="inline-flex items-center space-x-2 bg-teal-100 rounded-full px-4 py-2 mb-4 sm:mb-6">
            <span className="text-sm font-medium text-teal-700">{t('steps.badge')}</span>
          </div>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-gray-900 mb-4 sm:mb-6">
            {t('steps.title')}
          </h2>
          <p className="text-lg sm:text-xl text-gray-600 max-w-3xl mx-auto px-4">
            {t('steps.description')}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 sm:gap-12">
          {steps.map((step, index) => (
            <div key={index} className="relative group">
              {/* Connecting line */}
              {index < steps.length - 1 && (
                <div className="hidden lg:block absolute top-16 left-8 right-0 h-0.5 bg-gradient-to-r from-gray-200 to-transparent z-0"></div>
              )}

              <div className="relative bg-white rounded-2xl sm:rounded-3xl p-6 sm:p-8 shadow-lg hover:shadow-2xl transition-all duration-500 hover:-translate-y-2 border border-gray-100 flex flex-col h-full">
                {/* Step number */}
                <div className="flex items-center justify-between mb-4 sm:mb-6">
                  <div className={`w-14 h-14 sm:w-16 sm:h-16 bg-gradient-to-r ${step.gradient} rounded-xl sm:rounded-2xl flex items-center justify-center shadow-lg`}>
                    <step.icon className="w-7 h-7 sm:w-8 sm:h-8 text-white" />
                  </div>
                  <div className={`text-5xl sm:text-6xl font-bold bg-gradient-to-r ${step.gradient} bg-clip-text text-transparent opacity-10`}>
                    {step.number}
                  </div>
                </div>

                {/* Content */}
                <div className="flex flex-col flex-1 space-y-4 sm:space-y-6">
                  <h3 className="text-xl sm:text-2xl font-bold text-gray-900">
                    {step.title}
                  </h3>
                  <p className="text-gray-600 leading-relaxed text-sm sm:text-base flex-1">
                    {step.description}
                  </p>
                  <Button 
                    className={`w-full bg-gradient-to-r ${step.gradient} hover:opacity-90 text-white rounded-xl group-hover:shadow-lg transition-all duration-300 text-sm sm:text-base`}
                  >
                    {step.action}
                    <ArrowRight className="w-4 h-4 ml-2 group-hover:translate-x-1 transition-transform" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* CTA Section */}
        <div className="text-center mt-12 sm:mt-20">
          <div className="bg-gradient-to-r from-teal-600 to-cyan-600 rounded-2xl sm:rounded-3xl p-8 sm:p-12 text-white">
            <h3 className="text-2xl sm:text-3xl font-bold mb-3 sm:mb-4">{t('cta.title')}</h3>
            <p className="text-lg sm:text-xl text-teal-100 mb-6 sm:mb-8 max-w-2xl mx-auto px-4">
              {t('cta.description')}
            </p>
            <Button size="lg" className="bg-white text-teal-600 hover:bg-gray-100 px-6 sm:px-8 py-3 sm:py-4 rounded-xl font-semibold">
              {t('common.getStarted')}
              <ArrowRight className="w-4 h-4 sm:w-5 sm:h-5 ml-2" />
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}