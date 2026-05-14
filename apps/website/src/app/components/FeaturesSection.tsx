import { Stethoscope, Truck, Shield, Clock, Heart, Smartphone, ArrowRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import expertConsultationImg from "figma:asset/d33536cc24f0882563c0f30ad4ab4a69b5630503.png";
import fastDeliveryImg from "figma:asset/1440a93d61a9bd7166b5f37a39b34cce42276f68.png";
import securePrivateImg from "figma:asset/be627305ff66f387d2c8407adaa235e73489d04d.png";
import supportImg from "figma:asset/9503a808e2da5276ed783ad6ae6eb90ace140a3f.png";
import personalizedCareImg from "figma:asset/58dc52aeac0664ec7f2a365138fd58b290662d87.png";
import digitalFirstImg from "figma:asset/eb1d7c14f0a180655bf6ebfbfce3493d24211e2a.png";
import { useLanguage } from "../contexts/LanguageContext";

export function FeaturesSection() {
  const { t } = useLanguage();
  const sectionRef = useRef<HTMLDivElement>(null);
  const [scrollProgress, setScrollProgress] = useState(0);

  const features = [
    {
      icon: Stethoscope,
      title: t('features.expertConsultations.title'),
      description: t('features.expertConsultations.description'),
      imageUrl: expertConsultationImg,
      gradient: "linear-gradient(to bottom right, rgb(45, 212, 191), rgb(6, 182, 212))",
      features: [t('features.expertConsultations.feature1'), t('features.expertConsultations.feature2')]
    },
    {
      icon: Truck,
      title: t('features.fastDelivery.title'),
      description: t('features.fastDelivery.description'),
      imageUrl: fastDeliveryImg,
      gradient: "linear-gradient(to bottom right, rgb(96, 165, 250), rgb(99, 102, 241))",
      features: [t('features.fastDelivery.feature1'), t('features.fastDelivery.feature2')]
    },
    {
      icon: Shield,
      title: t('features.securePrivate.title'),
      description: t('features.securePrivate.description'),
      imageUrl: securePrivateImg,
      gradient: "linear-gradient(to bottom right, rgb(52, 211, 153), rgb(20, 184, 166))",
      features: [t('features.securePrivate.feature1'), t('features.securePrivate.feature2')]
    },
    {
      icon: Clock,
      title: t('features.support247.title'),
      description: t('features.support247.description'),
      imageUrl: supportImg,
      gradient: "linear-gradient(to bottom right, rgb(192, 132, 252), rgb(236, 72, 153))",
      features: [t('features.support247.feature1'), t('features.support247.feature2')]
    },
    {
      icon: Heart,
      title: t('features.personalizedCare.title'),
      description: t('features.personalizedCare.description'),
      imageUrl: personalizedCareImg,
      gradient: "linear-gradient(to bottom right, rgb(251, 113, 133), rgb(251, 146, 60))",
      features: [t('features.personalizedCare.feature1'), t('features.personalizedCare.feature2')]
    },
    {
      icon: Smartphone,
      title: t('features.digitalFirst.title'),
      description: t('features.digitalFirst.description'),
      imageUrl: digitalFirstImg,
      gradient: "linear-gradient(to bottom right, rgb(129, 140, 248), rgb(167, 139, 250))",
      features: [t('features.digitalFirst.feature1'), t('features.digitalFirst.feature2')]
    }
  ];

  useEffect(() => {
    const handleScroll = () => {
      if (!sectionRef.current) return;

      const section = sectionRef.current;
      const sectionTop = section.offsetTop;
      const sectionHeight = section.offsetHeight;
      const windowHeight = window.innerHeight;
      const scrollY = window.scrollY;

      // Calculate scroll progress through the section
      // Keep positioning normal, animations will trigger separately
      const scrollStart = sectionTop;
      const scrollEnd = sectionTop + sectionHeight - windowHeight;

      if (scrollY >= scrollStart && scrollY <= scrollEnd) {
        const progress = (scrollY - scrollStart) / (scrollEnd - scrollStart);
        setScrollProgress(Math.min(Math.max(progress, 0), 1));
      } else if (scrollY < scrollStart) {
        setScrollProgress(0);
      } else {
        setScrollProgress(1);
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();

    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <section 
      ref={sectionRef}
      className="relative bg-gradient-to-br from-gray-50 via-white to-teal-50/30"
      style={{ height: `${(features.length - 0.5) * 100}vh` }}
    >
      {/* Sticky container - locks viewport */}
      <div className="sticky top-0 h-screen overflow-hidden">
        {/* Header - Always visible at top */}
        <div className="absolute top-0 left-0 right-0 z-10 py-12 sm:py-16 bg-white/95 backdrop-blur-sm">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center">
              <div className="inline-flex items-center space-x-2 bg-teal-100 rounded-full px-4 py-2 mb-4 sm:mb-6">
                <span className="text-sm text-teal-700">{t('features.badge')}</span>
              </div>
              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-gray-900 mb-4 sm:mb-6 px-4">
                {t('features.title')}
              </h2>
              <p className="text-lg sm:text-xl text-gray-600 max-w-3xl mx-auto leading-relaxed px-4">
                {t('features.description')}
              </p>
            </div>
          </div>
        </div>

        {/* Scrolling cards container */}
        <div className="h-full flex items-start pb-0 pt-80">
          <div 
            className="w-full transition-transform duration-200 ease-out will-change-transform"
            style={{ 
              transform: `translateY(-${scrollProgress * 500}vh)` 
            }}
          >
            {/* Feature Cards stack */}
            <div className="relative">
              {features.map((feature, index) => {
                const isEven = index % 2 === 0;
                const Icon = feature.icon;
                
                // Calculate which card is currently active
                const stepProgress = scrollProgress * features.length;
                const isActive = stepProgress >= index && stepProgress < index + 1;
                const cardProgress = isActive ? (stepProgress - index) : (stepProgress > index ? 1 : 0);
                
                return (
                  <div 
                    key={index} 
                    className="min-h-screen flex items-center py-20 bg-gradient-to-br from-gray-50 via-white to-teal-50/30"
                  >
                    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
                      <div 
                        className={`group flex flex-col ${isEven ? 'lg:flex-row' : 'lg:flex-row-reverse'} items-center gap-8 lg:gap-16`}
                      >
                        {/* Image Side */}
                        <div className="flex-1 relative w-full">
                          {/* Background blur effect */}
                          <div 
                            className="absolute inset-0 rounded-full transition-all duration-300 ease-out"
                            style={{ 
                              backgroundImage: feature.gradient,
                              filter: 'blur(60px)',
                              opacity: cardProgress > 0 ? 0.2 : 0,
                              transform: cardProgress > 0 ? 'scale(1.5)' : 'scale(0.8)'
                            }}
                          ></div>
                          
                          <div className="relative max-w-md mx-auto">
                            {/* Decorative Circle - Hidden on mobile */}
                            <div 
                              className="hidden sm:block absolute w-32 h-32 rounded-full transition-all duration-300 ease-out"
                              style={{ 
                                backgroundImage: feature.gradient,
                                [isEven ? 'right' : 'left']: '-2rem',
                                top: '-2rem',
                                opacity: cardProgress > 0.05 ? 0.1 : 0,
                                transform: cardProgress > 0.05 ? 'scale(1)' : 'scale(0)',
                                transitionDelay: '50ms'
                              }}
                            ></div>
                            
                            {/* Image Container */}
                            <div className="relative w-full" style={{ aspectRatio: '1 / 1' }}>
                              {/* Gradient background layer */}
                              <div 
                                className="absolute inset-0 rounded-2xl sm:rounded-3xl transition-all duration-300 ease-out group-hover:rotate-6"
                                style={{ 
                                  backgroundImage: feature.gradient,
                                  opacity: cardProgress > 0.1 ? 1 : 0,
                                  transform: `rotate(${cardProgress > 0.1 ? 3 : 0}deg) scale(${cardProgress > 0.1 ? 1 : 0.9})`,
                                  transitionDelay: '100ms'
                                }}
                              ></div>
                              
                              {/* White card with image */}
                              <div 
                                className="relative bg-white rounded-2xl sm:rounded-3xl p-3 sm:p-4 shadow-2xl transition-all duration-300 ease-out group-hover:rotate-0"
                                style={{
                                  opacity: cardProgress > 0.15 ? 1 : 0,
                                  transform: `rotate(${cardProgress > 0.15 ? -3 : 0}deg) scale(${cardProgress > 0.15 ? 1 : 0.95})`,
                                  transitionDelay: '150ms'
                                }}
                              >
                                <img 
                                  src={feature.imageUrl}
                                  alt={feature.title}
                                  className="w-full h-full object-cover rounded-xl sm:rounded-2xl"
                                />
                              </div>
                            </div>

                            {/* Floating Badge */}
                            <div 
                              className="absolute bg-white rounded-xl sm:rounded-2xl shadow-xl px-4 py-3 sm:px-6 sm:py-4 transition-all duration-300 ease-out hover:scale-105"
                              style={{
                                [isEven ? 'right' : 'left']: 0,
                                bottom: '1rem',
                                opacity: cardProgress > 0.2 ? 1 : 0,
                                transform: `translateY(${cardProgress > 0.2 ? 0 : 10}px) scale(${cardProgress > 0.2 ? 1 : 0.95})`,
                                transitionDelay: '200ms'
                              }}
                            >
                              <div className="flex items-center space-x-2 sm:space-x-3">
                                <div 
                                  className="w-10 h-10 sm:w-12 sm:h-12 rounded-lg sm:rounded-xl flex items-center justify-center flex-shrink-0"
                                  style={{ backgroundImage: feature.gradient }}
                                >
                                  <Icon className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
                                </div>
                                <div>
                                  <div className="text-xs text-gray-500">Feature #{index + 1}</div>
                                  <div className="font-bold text-gray-900 text-sm sm:text-base">{feature.title}</div>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Content Side */}
                        <div className="flex-1 space-y-4 sm:space-y-6 px-4 sm:px-0">
                          {/* Large Icon */}
                          <div 
                            className="inline-flex w-16 h-16 sm:w-20 sm:h-20 rounded-xl sm:rounded-2xl items-center justify-center shadow-xl transition-all duration-300 ease-out"
                            style={{ 
                              backgroundImage: feature.gradient,
                              opacity: cardProgress > 0.1 ? 1 : 0,
                              transform: `scale(${cardProgress > 0.1 ? 1 : 0}) rotate(${cardProgress > 0.1 ? 0 : -90}deg)`,
                              transitionDelay: '100ms'
                            }}
                          >
                            <Icon className="w-8 h-8 sm:w-10 sm:h-10 text-white" />
                          </div>

                          {/* Title */}
                          <div
                            className="transition-all duration-300 ease-out"
                            style={{
                              opacity: cardProgress > 0.15 ? 1 : 0,
                              transform: `translateX(${cardProgress > 0.15 ? 0 : (isEven ? -15 : 15)}px)`,
                              transitionDelay: '150ms'
                            }}
                          >
                            <h3 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-gray-900 mb-3 sm:mb-4">
                              {feature.title}
                            </h3>
                            <p className="text-base sm:text-lg text-gray-600 leading-relaxed">
                              {feature.description}
                            </p>
                          </div>

                          {/* Features List */}
                          <ul 
                            className="space-y-2 sm:space-y-3 transition-opacity duration-300 ease-out"
                            style={{
                              opacity: cardProgress > 0.2 ? 1 : 0,
                              transitionDelay: '200ms'
                            }}
                          >
                            {feature.features.map((feat, idx) => (
                              <li 
                                key={idx} 
                                className="flex items-center space-x-3 text-gray-700 transition-all duration-300 ease-out"
                                style={{
                                  opacity: cardProgress > 0.2 + (idx * 0.025) ? 1 : 0,
                                  transform: `translateX(${cardProgress > 0.2 + (idx * 0.025) ? 0 : (isEven ? -10 : 10)}px)`,
                                  transitionDelay: `${200 + (idx * 50)}ms`
                                }}
                              >
                                <div 
                                  className="w-2 h-2 rounded-full flex-shrink-0"
                                  style={{ backgroundImage: feature.gradient }}
                                ></div>
                                <span className="text-sm sm:text-base">{feat}</span>
                              </li>
                            ))}
                          </ul>

                          {/* CTA Button */}
                          <div
                            className="transition-all duration-300 ease-out"
                            style={{
                              opacity: cardProgress > 0.3 ? 1 : 0,
                              transform: `translateY(${cardProgress > 0.3 ? 0 : 10}px) scale(${cardProgress > 0.3 ? 1 : 0.95})`,
                              transitionDelay: '300ms'
                            }}
                          >
                            <button 
                              className="inline-flex items-center space-x-2 text-white px-5 py-2.5 sm:px-6 sm:py-3 rounded-xl hover:shadow-lg transition-all hover:scale-105 group text-sm sm:text-base"
                              style={{ backgroundImage: feature.gradient }}
                            >
                              <span>{t('common.learnMore')}</span>
                              <ArrowRight className="w-4 h-4 sm:w-5 sm:h-5 group-hover:translate-x-1 transition-transform" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Scroll Progress Indicator */}
      {scrollProgress > 0 && scrollProgress < 1 && (
        <div className="fixed right-8 top-[45%] z-20 hidden lg:block pointer-events-none">
          <div className="flex flex-col gap-3">
            {features.map((_, index) => {
              const stepProgress = scrollProgress * features.length;
              const isActive = stepProgress >= index && stepProgress < index + 1;
              const isPassed = stepProgress > index;
              
              return (
                <div 
                  key={index}
                  className="relative"
                >
                  <div 
                    className={`w-2 h-2 rounded-full transition-all duration-300 ${
                      isPassed ? 'bg-teal-600 scale-125' : 
                      isActive ? 'bg-teal-500 scale-150' : 
                      'bg-gray-300'
                    }`}
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}