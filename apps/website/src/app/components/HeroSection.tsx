import { useState, useEffect, useMemo, lazy, Suspense } from "react";
import { Button } from "./ui/button";
import { ArrowRight, Play, CheckCircle, Calendar, Clock, Activity, Pill, Heart, Watch, Package, MapPin, Bell } from "lucide-react";
import { DeliveryJourneyMontage } from "./DeliveryJourneyMontage";
import { useLanguage } from "../contexts/LanguageContext";

// Lazy load the search widget to reduce initial bundle size
const ProviderSearchWidget = lazy(() => import("./ProviderSearchWidget").then(m => ({ default: m.ProviderSearchWidget })));

export function HeroSection() {
  const { t, currentLanguage } = useLanguage();
  const [currentSlide, setCurrentSlide] = useState(0);
  const [progress, setProgress] = useState(0);
  const [searchType, setSearchType] = useState<"doctor" | "pharmacy">("doctor");
  const [selectedCountry, setSelectedCountry] = useState("luxembourg");

  // Use useMemo to prevent recreating slides on every render
  const heroSlides = useMemo(() => [
    {
      id: 1,
      title: t('hero.slide1Title'),
      titleGradient: t('hero.slide1TitleGradient'),
      description: t('hero.slide1Description'),
      badge: t('hero.slide1Badge'),
      image: "https://images.unsplash.com/photo-1758691461935-202e2ef6b69f?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxkb2N0b3IlMjBwYXRpZW50JTIwY29uc3VsdGF0aW9uJTIwaGVhbHRoY2FyZXxlbnwxfHx8fDE3NTk3OTQ2NDN8MA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral",
      icon: Heart,
      colorScheme: {
        gradient: "from-teal-400 to-cyan-400",
        buttonBg: "bg-teal-600",
        buttonHover: "hover:bg-teal-700",
        cardGradient1: "from-teal-500 to-cyan-600",
        cardGradient2: "from-green-500 to-emerald-600"
      },
      stats: [
        { value: t('hero.slide1Stat1Value'), label: t('hero.slide1Stat1Label') },
        { value: t('hero.slide1Stat2Value'), label: t('hero.slide1Stat2Label') },
        { value: t('hero.slide1Stat3Value'), label: t('hero.slide1Stat3Label') }
      ],
      card1: {
        icon: Calendar,
        title: t('hero.slide1Card1Title'),
        subtitle: t('hero.slide1Card1Subtitle'),
        detail: t('hero.slide1Card1Detail'),
        badge: t('hero.slide1Card1Badge')
      },
      card2: {
        icon: Clock,
        title: t('hero.slide1Card2Title'),
        subtitle: t('hero.slide1Card2Subtitle'),
        detail: t('hero.slide1Card2Detail'),
        progress: 75
      }
    },
    {
      id: 2,
      title: t('hero.slide2Title'),
      titleGradient: t('hero.slide2TitleGradient'),
      description: t('hero.slide2Description'),
      badge: t('hero.slide2Badge'),
      image: "https://images.unsplash.com/photo-1622214658624-ae92b5efb5a8?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxhdGhsZXRlJTIwZml0bmVzcyUyMHRyYWNrZXIlMjBzbWFydHdhdGNoJTIwd29ya291dHxlbnwxfHx8fDE3NjAxNTU4MTF8MA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral",
      icon: Watch,
      colorScheme: {
        gradient: "from-blue-400 to-indigo-400",
        buttonBg: "bg-blue-600",
        buttonHover: "hover:bg-blue-700",
        cardGradient1: "from-blue-500 to-indigo-600",
        cardGradient2: "from-cyan-500 to-blue-600"
      },
      stats: [
        { value: t('hero.slide2Stat1Value'), label: t('hero.slide2Stat1Label') },
        { value: t('hero.slide2Stat2Value'), label: t('hero.slide2Stat2Label') },
        { value: t('hero.slide2Stat3Value'), label: t('hero.slide2Stat3Label') }
      ],
      card1: {
        icon: Activity,
        title: t('hero.slide2Card1Title'),
        subtitle: t('hero.slide2Card1Subtitle'),
        detail: t('hero.slide2Card1Detail'),
        badge: t('hero.slide2Card1Badge')
      },
      card2: {
        icon: Heart,
        title: t('hero.slide2Card2Title'),
        subtitle: t('hero.slide2Card2Subtitle'),
        detail: t('hero.slide2Card2Detail'),
        progress: 100
      }
    },
    {
      id: 3,
      title: t('hero.slide3Title'),
      titleGradient: t('hero.slide3TitleGradient'),
      description: t('hero.slide3Description'),
      badge: t('hero.slide3Badge'),
      image: "https://images.unsplash.com/photo-1758691031410-13bd745df928?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxoYXBweSUyMGVsZGVybHklMjBjb3VwbGUlMjBzbWlsaW5nJTIwaG9tZXxlbnwxfHx8fDE3NjAxNTU4MTJ8MA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral",
      icon: Pill,
      colorScheme: {
        gradient: "from-purple-400 to-pink-400",
        buttonBg: "bg-purple-600",
        buttonHover: "hover:bg-purple-700",
        cardGradient1: "from-purple-500 to-pink-600",
        cardGradient2: "from-fuchsia-500 to-purple-600"
      },
      stats: [
        { value: t('hero.slide3Stat1Value'), label: t('hero.slide3Stat1Label') },
        { value: t('hero.slide3Stat2Value'), label: t('hero.slide3Stat2Label') },
        { value: t('hero.slide3Stat3Value'), label: t('hero.slide3Stat3Label') }
      ],
      card1: {
        icon: Pill,
        title: t('hero.slide3Card1Title'),
        subtitle: t('hero.slide3Card1Subtitle'),
        detail: t('hero.slide3Card1Detail'),
        badge: t('hero.slide3Card1Badge')
      },
      card2: {
        icon: Bell,
        title: t('hero.slide3Card2Title'),
        subtitle: t('hero.slide3Card2Subtitle'),
        detail: t('hero.slide3Card2Detail'),
        progress: 60
      }
    },
    {
      id: 4,
      title: t('hero.slide4Title'),
      titleGradient: t('hero.slide4TitleGradient'),
      description: t('hero.slide4Description'),
      badge: t('hero.slide4Badge'),
      image: "https://images.unsplash.com/photo-1544187702-067d81860901?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxlbGRlcmx5JTIwcGVyc29uJTIwdmlkZW8lMjBjYWxsJTIwZG9jdG9yJTIwcnVyYWwlMjBob21lfGVufDF8fHx8MTc2NTExNTgyNnww&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral",
      icon: MapPin,
      colorScheme: {
        gradient: "from-indigo-400 to-violet-400",
        buttonBg: "bg-indigo-600",
        buttonHover: "hover:bg-indigo-700",
        cardGradient1: "from-indigo-500 to-violet-600",
        cardGradient2: "from-purple-500 to-indigo-600"
      },
      stats: [
        { value: t('hero.slide4Stat1Value'), label: t('hero.slide4Stat1Label') },
        { value: t('hero.slide4Stat2Value'), label: t('hero.slide4Stat2Label') },
        { value: t('hero.slide4Stat3Value'), label: t('hero.slide4Stat3Label') }
      ],
      card1: {
        icon: Activity,
        title: t('hero.slide4Card1Title'),
        subtitle: t('hero.slide4Card1Subtitle'),
        detail: t('hero.slide4Card1Detail'),
        badge: t('hero.slide4Card1Badge')
      },
      card2: {
        icon: Heart,
        title: t('hero.slide4Card2Title'),
        subtitle: t('hero.slide4Card2Subtitle'),
        detail: t('hero.slide4Card2Detail'),
        progress: 80
      }
    },
    {
      id: 5,
      title: t('hero.slide5Title'),
      titleGradient: t('hero.slide5TitleGradient'),
      description: t('hero.slide5Description'),
      badge: t('hero.slide5Badge'),
      image: "https://images.unsplash.com/photo-1607827448452-6fda561a18e5?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxwaGFybWFjeSUyMGRlbGl2ZXJ5JTIwYm94JTIwcGFja2FnZSUyMGRvb3J8ZW58MXx8fHwxNzYwMTU1ODEyfDA&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral",
      icon: Package,
      colorScheme: {
        gradient: "from-orange-400 to-red-400",
        buttonBg: "bg-orange-600",
        buttonHover: "hover:bg-orange-700",
        cardGradient1: "from-orange-500 to-red-600",
        cardGradient2: "from-yellow-500 to-orange-600"
      },
      stats: [
        { value: t('hero.slide5Stat1Value'), label: t('hero.slide5Stat1Label') },
        { value: t('hero.slide5Stat2Value'), label: t('hero.slide5Stat2Label') },
        { value: t('hero.slide5Stat3Value'), label: t('hero.slide5Stat3Label') }
      ],
      card1: {
        icon: Package,
        title: t('hero.slide5Card1Title'),
        subtitle: t('hero.slide5Card1Subtitle'),
        detail: t('hero.slide5Card1Detail'),
        badge: t('hero.slide5Card1Badge')
      },
      card2: {
        icon: MapPin,
        title: t('hero.slide5Card2Title'),
        subtitle: t('hero.slide5Card2Subtitle'),
        detail: t('hero.slide5Card2Detail'),
        progress: 100
      }
    }
  ], [t, currentLanguage]); // Recreate slides when language changes

  useEffect(() => {
    const interval = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          setCurrentSlide((current) => (current + 1) % heroSlides.length);
          return 0;
        }
        return prev + 1; // Increment by 1% every 100ms = 10 seconds total
      });
    }, 100);

    return () => clearInterval(interval);
  }, []);

  const goToSlide = (index: number) => {
    setCurrentSlide(index);
    setProgress(0);
  };

  const slide = heroSlides[currentSlide];
  const SlideIcon = slide.icon;

  return (
    <section className="relative overflow-visible h-[70vh] sm:h-[75vh] lg:h-[80vh] flex items-center mb-20 sm:mb-24 lg:mb-28">
      {/* Hero Background Image - Lower z-index */}
      <div className="absolute inset-0 z-0">
        {currentSlide === 4 ? (
          // For slide 5 (index 4), show montage instead of single image
          <div className="w-full h-full bg-gradient-to-br from-orange-50 via-amber-50 to-yellow-50">
            <DeliveryJourneyMontage />
          </div>
        ) : (
          <>
            <img 
              src={slide.image}
              alt={`${slide.title} ${slide.titleGradient}`}
              className="w-full h-full object-cover object-center transition-opacity duration-700"
              key={slide.id}
            />
            {/* Much lighter gradient - only covers text areas */}
            <div className="absolute inset-0 bg-gradient-to-r from-gray-900/60 via-gray-900/30 to-transparent"></div>
          </>
        )}
      </div>

      {/* Carousel Navigation - Top Center with Dots */}
      <div className="absolute top-6 md:top-8 left-1/2 transform -translate-x-1/2 z-40">
        {/* Backdrop for better visibility */}
        <div className="flex items-center space-x-2 carousel-dots-container">
          {heroSlides.map((_, index) => {
            const isActive = index === currentSlide;
            const slideProgress = isActive ? progress : (index < currentSlide ? 100 : 0);
            const isComplete = slideProgress >= 100;
            
            return (
              <button
                key={index}
                onClick={() => goToSlide(index)}
                className="relative group w-5 h-5 flex-shrink-0"
              >
                {/* Circular Progress Ring */}
                <svg className="absolute inset-0 w-5 h-5" viewBox="0 0 24 24">
                  {/* Outer shadow ring for depth */}
                  <circle
                    cx="12"
                    cy="12"
                    r="10"
                    fill="none"
                    stroke="rgba(0,0,0,0.3)"
                    strokeWidth="0.8"
                  />
                  {/* Background circle - more opaque white */}
                  <circle
                    cx="12"
                    cy="12"
                    r="9.5"
                    fill="none"
                    stroke="rgba(255,255,255,0.4)"
                    strokeWidth="1.5"
                  />
                  {/* Progress circle - teal green */}
                  <circle
                    cx="12"
                    cy="12"
                    r="9.5"
                    fill="none"
                    stroke="#14b8a6"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeDasharray={`${2 * Math.PI * 9.5}`}
                    strokeDashoffset={`${2 * Math.PI * 9.5 * (1 - slideProgress / 100)}`}
                    style={{ 
                      transition: 'stroke-dashoffset 0.1s linear'
                    }}
                  />
                </svg>
                
                {/* Dot indicator - centered */}
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className={`w-2.5 h-2.5 rounded-full transition-all duration-300 ${ 
                    isComplete 
                      ? 'bg-teal-500 shadow-lg shadow-teal-500/50' 
                      : 'bg-gray-400 group-hover:bg-gray-300'
                  }`}></div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Content Container */}
      <div className="relative z-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
        <div className="grid lg:grid-cols-2 gap-8 lg:gap-16 items-center">
          {/* Left Content */}
          <div className="space-y-6 sm:space-y-10 relative order-2 lg:order-1">
            {/* Subtle backdrop for better text readability */}
            <div className="absolute -inset-4 sm:-inset-8 bg-gray-900/20 backdrop-blur-md rounded-3xl"></div>
            
            <div className="relative space-y-6 sm:space-y-10 p-4 sm:p-8">
              {/* Badge */}
              <div className="inline-flex items-center space-x-2 bg-white/90 backdrop-blur-md rounded-full px-3 py-1.5 sm:px-4 sm:py-2 border border-white/30">
                <CheckCircle className="w-3 h-3 sm:w-4 sm:h-4 text-teal-600" />
                <span className="text-xs sm:text-sm font-medium text-gray-700">{slide.badge}</span>
              </div>

              <div className="space-y-4 sm:space-y-6">
                <h1 className="text-3xl sm:text-4xl lg:text-5xl xl:text-6xl font-bold text-white leading-[1.1] drop-shadow-lg">
                  {slide.title}
                  <span className={`block text-transparent bg-clip-text bg-gradient-to-r ${slide.colorScheme.gradient}`}>
                    {slide.titleGradient}
                  </span>
                </h1>
                <p className="text-sm sm:text-base lg:text-lg text-white max-w-lg leading-relaxed drop-shadow-md">
                  {slide.description}
                </p>
              </div>
              
              <div className="flex flex-col sm:flex-row gap-3 sm:gap-4">
                <Button size="lg" className={`${slide.colorScheme.buttonBg} text-white ${slide.colorScheme.buttonHover} px-6 sm:px-8 py-3 sm:py-4 rounded-xl font-semibold group shadow-lg`}>
                  {t('hero.cta')}
                  <ArrowRight className="w-4 h-4 sm:w-5 sm:h-5 ml-2 group-hover:translate-x-1 transition-transform" />
                </Button>
                <Button variant="outline" size="lg" className="border-white/70 text-gray-800 bg-white/90 hover:bg-white hover:text-gray-900 px-6 sm:px-8 py-3 sm:py-4 rounded-xl group backdrop-blur-sm">
                  <Play className="w-4 h-4 sm:w-5 sm:h-5 mr-2" />
                  {t('hero.secondaryCta')}
                </Button>
              </div>

              {/* Trust indicators */}
              <div className="flex items-center justify-between sm:justify-start sm:space-x-8 pt-4 sm:pt-8">
                {slide.stats.map((stat, index) => (
                  <div key={index} className="text-center">
                    <div className="font-bold text-lg sm:text-2xl text-white drop-shadow-md">{stat.value}</div>
                    <div className="text-xs sm:text-sm text-gray-200">{stat.label}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Side - Floating UI Elements - Hidden on mobile and tablet */}
          <div className="hidden xl:block relative order-1 lg:order-2 pb-8 lg:pb-0">
            {/* Card 1 */}
            <div className="bg-white/95 backdrop-blur-sm rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-2xl mb-6 sm:mb-8 transform rotate-1 hover:rotate-0 transition-transform duration-300">
              <div className="flex items-center space-x-3 sm:space-x-4 mb-3 sm:mb-4">
                <div className={`w-10 h-10 sm:w-12 sm:h-12 bg-gradient-to-br ${slide.colorScheme.cardGradient1} rounded-xl flex items-center justify-center flex-shrink-0`}>
                  <slide.card1.icon className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-semibold text-gray-900 text-sm sm:text-base truncate">{slide.card1.title}</h3>
                  <p className="text-xs sm:text-sm text-gray-600 truncate">{slide.card1.subtitle}</p>
                </div>
              </div>
              <div className="space-y-2 sm:space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-xs sm:text-sm text-gray-600">{slide.card1.detail}</span>
                  <span className={`text-xs px-2 py-1 rounded-full ${
                    slide.card1.badge === "Available" || slide.card1.badge.includes("/") 
                      ? "bg-green-100 text-green-700"
                      : "bg-orange-100 text-orange-700"
                  }`}>
                    {slide.card1.badge}
                  </span>
                </div>
                <Button className={`w-full ${slide.colorScheme.buttonBg} ${slide.colorScheme.buttonHover} text-white rounded-xl text-sm sm:text-base`}>
                  {slide.id === 1 ? "Book Now" : slide.id === 2 ? "View Details" : slide.id === 3 ? "Refill Now" : slide.id === 4 ? "Schedule Call" : "Track Order"}
                </Button>
              </div>
            </div>

            {/* Card 2 */}
            <div className="bg-white/95 backdrop-blur-sm rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-2xl transform -rotate-1 hover:rotate-0 transition-transform duration-300 sm:ml-8">
              <div className="flex items-center space-x-3 sm:space-x-4 mb-3 sm:mb-4">
                <div className={`w-10 h-10 sm:w-12 sm:h-12 bg-gradient-to-br ${slide.colorScheme.cardGradient2} rounded-xl flex items-center justify-center flex-shrink-0`}>
                  <slide.card2.icon className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-semibold text-gray-900 text-sm sm:text-base truncate">{slide.card2.title}</h3>
                  <p className="text-xs sm:text-sm text-gray-600 truncate">{slide.card2.subtitle}</p>
                </div>
              </div>
              <div className="space-y-2 sm:space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-xs sm:text-sm text-gray-600">{slide.card2.detail}</span>
                  <div className="w-2.5 h-2.5 sm:w-3 sm:h-3 bg-green-500 rounded-full animate-pulse"></div>
                </div>
                <div className="bg-gray-100 rounded-full h-2">
                  <div 
                    className={`bg-gradient-to-r ${slide.colorScheme.cardGradient2} h-2 rounded-full transition-all duration-500`}
                    style={{ width: `${slide.card2.progress}%` }}
                  ></div>
                </div>
              </div>
            </div>

            {/* Health Metrics Mini Card - Hidden on mobile for cleaner look */}
            <div className="hidden sm:block absolute top-16 right-0 bg-white/90 backdrop-blur-sm rounded-2xl p-4 shadow-lg transform rotate-2 hover:rotate-0 transition-transform duration-300">
              <div className="flex items-center space-x-3">
                <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-lg flex items-center justify-center">
                  <SlideIcon className="w-4 h-4 text-white" />
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-900">
                    {slide.id === 1 ? "Health Score" : slide.id === 2 ? "Daily Steps" : "Adherence"}
                  </p>
                  <p className="text-lg font-bold text-blue-600">
                    {slide.id === 1 ? "94%" : slide.id === 2 ? "8.2K" : "95%"}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Search Bar - Positioned at bottom overlapping carousel boundary */}
      <div className="absolute bottom-0 left-0 right-0 transform translate-y-1/2 z-40">
        <Suspense fallback={
          <div className="w-full max-w-7xl mx-auto px-4 sm:px-6">
            <div className="bg-white rounded-full p-3 text-center" style={{ boxShadow: '0 2px 12px rgba(0, 0, 0, 0.08)' }}>
              <p className="text-gray-600 py-2">Loading search...</p>
            </div>
          </div>
        }>
          <ProviderSearchWidget 
            searchType={searchType}
            setSearchType={setSearchType}
            selectedCountry={selectedCountry}
          />
        </Suspense>
      </div>
    </section>
  );
}