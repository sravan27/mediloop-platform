import { useState, useEffect } from "react";
import { Link, useSearchParams, useLocation } from "react-router-dom";
import helpCenterHeroImage from "figma:asset/dfd96ac00eceb6d36e0bee0e99ca904bebf4645d.png";
import { projectId, publicAnonKey } from "../utils/supabase/client";
import { useLanguage } from "../contexts/LanguageContext";
import { Card } from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Badge } from "./ui/badge";
import { 
  Search,
  BookOpen,
  CreditCard,
  Video,
  Pill,
  Truck,
  Heart,
  Headphones,
  Gift,
  Users,
  Stethoscope,
  Building2,
  Shield,
  FileText,
  MessageCircle,
  HelpCircle,
  ArrowRight,
  Clock,
  CheckCircle
} from "lucide-react";
import { FAQSection } from "./FAQSection";

export function HelpCenterPage() {
  const { t, language } = useLanguage();
  const [searchQuery, setSearchQuery] = useState("");
  const [searchParams, setSearchParams] = useSearchParams();
  const [popularArticles, setPopularArticles] = useState<any[]>([]);
  const [filteredArticles, setFilteredArticles] = useState<any[]>([]);
  const [allArticles, setAllArticles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const selectedCategory = searchParams.get("category");
  const location = useLocation();
  const [scrollLoading, setScrollLoading] = useState(false);

  // Check if we're navigating with FAQ scroll intent
  useEffect(() => {
    const faqScrollLoading = sessionStorage.getItem('faqScrollLoading');
    if (faqScrollLoading === 'true') {
      setScrollLoading(true);
    }
  }, []);

  // Handle hash scroll
  useEffect(() => {
    if (location.hash && scrollLoading) {
      // Wait for the page to fully render before scrolling
      const scrollToFAQ = () => {
        const element = document.querySelector(location.hash);
        if (element) {
          // Use requestAnimationFrame to ensure layout is complete
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              const elementPosition = element.getBoundingClientRect().top;
              const offsetPosition = elementPosition + window.pageYOffset - 80; // 80px from top
              
              window.scrollTo({
                top: offsetPosition,
                behavior: 'auto' // instant scroll
              });

              // Verify scroll position and hide loading spinner
              requestAnimationFrame(() => {
                setScrollLoading(false);
                sessionStorage.removeItem('faqScrollLoading');
              });
            });
          });
        }
      };

      // Small delay to ensure DOM is ready
      const timer = setTimeout(scrollToFAQ, 150);
      return () => clearTimeout(timer);
    }
  }, [location.hash, scrollLoading]);

  // Fetch articles from backend
  useEffect(() => {
    const abortController = new AbortController();
    
    const fetchArticles = async () => {
      try {
        setLoading(true);
        const response = await fetch(
          `https://${projectId}.supabase.co/functions/v1/make-server-0d065801/help-articles`,
          {
            headers: {
              Authorization: `Bearer ${publicAnonKey}`,
            },
            signal: abortController.signal
          }
        );
        
        if (response.ok) {
          const data = await response.json();
          setAllArticles(data.articles || []);
          setPopularArticles(data.articles?.sort((a: any, b: any) => (b.helpful || 0) - (a.helpful || 0)).slice(0, 6) || []);
        }
      } catch (error: any) {
        // Silently ignore abort errors - they're expected during navigation
        if (error.name === 'AbortError') {
          return;
        }
        console.error("Error fetching help articles:", error);
      } finally {
        // Only update state if the request wasn't aborted
        if (!abortController.signal.aborted) {
          setLoading(false);
        }
      }
    };
    
    fetchArticles();
    
    // Cleanup: abort the request when component unmounts
    return () => {
      abortController.abort();
    };
  }, []);

  // Helper function to translate article data
  const translateArticle = (article: any) => {
    const translations = t('helpCenterPage') as any;
    const articles = translations?.articles || {};
    const excerpts = translations?.articleExcerpts || {};
    const categories = translations?.categoryTranslations || {};
    const readTimeFormat = translations?.readTimeFormat || 'min';
    
    // Get the translated title and excerpt, falling back to original if not found
    const translatedTitle = articles?.[article.id] || article.title;
    const translatedExcerpt = excerpts?.[article.id] || article.excerpt;
    const translatedCategory = categories?.[article.category] || article.category;
    
    return {
      ...article,
      title: translatedTitle,
      excerpt: translatedExcerpt,
      category: translatedCategory,
      readTime: article.readTime?.replace('min', readTimeFormat) || article.readTime,
    };
  };

  // Filter articles by category or search
  useEffect(() => {
    let filtered = allArticles;
    
    if (selectedCategory) {
      filtered = filtered.filter((article) => article.category === selectedCategory);
    }
    
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter((article) =>
        article.title.toLowerCase().includes(query) ||
        article.excerpt.toLowerCase().includes(query) ||
        article.tags.some((tag: string) => tag.toLowerCase().includes(query))
      );
    }
    
    setFilteredArticles(filtered.map(translateArticle));
  }, [selectedCategory, searchQuery, allArticles, language]);

  const stats = [
    { value: "< 2 hrs", label: t('helpCenterPage.stat1') },
    { value: "500+", label: t('helpCenterPage.stat2') },
    { value: "98%", label: t('helpCenterPage.stat3') },
    { value: "24/7", label: t('helpCenterPage.stat4') }
  ];

  const quickAccessCategories = [
    {
      icon: BookOpen,
      title: t('helpCenterPage.categoryGettingStarted'),
      description: t('helpCenterPage.categoryGettingStartedDesc'),
      color: "from-blue-500 to-cyan-500"
    },
    {
      icon: CreditCard,
      title: t('helpCenterPage.categoryAccount'),
      description: t('helpCenterPage.categoryAccountDesc'),
      color: "from-purple-500 to-pink-500"
    },
    {
      icon: Video,
      title: t('helpCenterPage.categoryConsultations'),
      description: t('helpCenterPage.categoryConsultationsDesc'),
      color: "from-teal-500 to-emerald-500"
    },
    {
      icon: Pill,
      title: t('helpCenterPage.categoryPrescriptions'),
      description: t('helpCenterPage.categoryPrescriptionsDesc'),
      color: "from-orange-500 to-red-500"
    },
    {
      icon: Truck,
      title: t('helpCenterPage.categoryPharmacy'),
      description: t('helpCenterPage.categoryPharmacyDesc'),
      color: "from-indigo-500 to-blue-500"
    },
    {
      icon: Heart,
      title: t('helpCenterPage.categoryChronicCare'),
      description: t('helpCenterPage.categoryChronicCareDesc'),
      color: "from-rose-500 to-pink-500"
    },
    {
      icon: Headphones,
      title: t('helpCenterPage.categoryTechnology'),
      description: t('helpCenterPage.categoryTechnologyDesc'),
      color: "from-gray-600 to-gray-800"
    },
    {
      icon: Gift,
      title: t('helpCenterPage.categoryRewards'),
      description: t('helpCenterPage.categoryRewardsDesc'),
      color: "from-amber-500 to-yellow-500"
    }
  ];

  const userTypeGuides = [
    {
      icon: Users,
      title: t('helpCenterPage.userGuidePatients'),
      description: t('helpCenterPage.userGuidePatientsDesc'),
      link: "/for-patients",
      topics: [
        t('helpCenterPage.patientTopic1'),
        t('helpCenterPage.patientTopic2'),
        t('helpCenterPage.patientTopic3'),
        t('helpCenterPage.patientTopic4')
      ]
    },
    {
      icon: Stethoscope,
      title: t('helpCenterPage.userGuideProviders'),
      description: t('helpCenterPage.userGuideProvidersDesc'),
      link: "/for-healthcare-providers",
      topics: [
        t('helpCenterPage.providerTopic1'),
        t('helpCenterPage.providerTopic2'),
        t('helpCenterPage.providerTopic3'),
        t('helpCenterPage.providerTopic4')
      ]
    },
    {
      icon: Building2,
      title: t('helpCenterPage.userGuidePharmacists'),
      description: t('helpCenterPage.userGuidePharmacistsDesc'),
      link: "/for-pharmacists",
      topics: [
        t('helpCenterPage.pharmacistTopic1'),
        t('helpCenterPage.pharmacistTopic2'),
        t('helpCenterPage.pharmacistTopic3'),
        t('helpCenterPage.pharmacistTopic4')
      ]
    }
  ];

  const quickLinks = [
    { icon: Shield, title: t('helpCenterPage.quickLinkSafety'), link: "/safety" },
    { icon: FileText, title: t('helpCenterPage.quickLinkGuidelines'), link: "/guidelines" },
    { icon: MessageCircle, title: t('helpCenterPage.quickLinkContact'), link: "/contact" },
    { icon: HelpCircle, title: t('helpCenterPage.quickLinkAbout'), link: "/about" }
  ];

  return (
    <div className="bg-white">
      {/* Loading Spinner Overlay */}
      {scrollLoading && (
        <div className="fixed inset-0 bg-white flex items-center justify-center z-50">
          <div className="flex flex-col items-center gap-6">
            <div className="relative w-24 h-24">
              {/* Spinning circle */}
              <svg className="animate-spin" viewBox="0 0 96 96">
                <circle
                  cx="48"
                  cy="48"
                  r="40"
                  fill="none"
                  stroke="#0d9488"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray="200"
                  strokeDashoffset="50"
                />
              </svg>
            </div>
            <p className="text-xl text-gray-700">{t('common.loadingFAQs')}</p>
          </div>
        </div>
      )}

      {/* Hero Section with Image and Stats */}
      <section className="relative bg-gradient-to-br from-teal-50 via-blue-50 to-violet-50 overflow-hidden">
        <div className="absolute inset-0 bg-grid-pattern opacity-5 pointer-events-none"></div>
        
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            {/* Left Content */}
            <div className="space-y-8">
              <Badge className="bg-teal-600 hover:bg-teal-600 text-white px-4 py-2 inline-flex items-center gap-2">
                <Headphones className="w-4 h-4" />
                {t('helpCenterPage.badge')}
              </Badge>
              
              <div className="space-y-6">
                <h1 className="text-5xl sm:text-6xl lg:text-7xl">
                  <span className="block text-gray-900">{t('helpCenterPage.hero1')}</span>
                  <span className="block text-transparent bg-clip-text bg-gradient-to-r from-teal-600 to-blue-600">
                    {t('helpCenterPage.hero2')}
                  </span>
                </h1>
                
                <p className="text-xl text-gray-600 max-w-xl">
                  {t('helpCenterPage.heroDesc')}
                </p>
              </div>

              {/* Search Bar */}
              <div className="relative max-w-2xl">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <Input
                  type="text"
                  placeholder={t('helpCenterPage.searchPlaceholder')}
                  className="pl-12 pr-4 py-6 text-lg rounded-2xl border-2 border-gray-200 focus:border-teal-500 focus:ring-teal-500"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>

              {/* Stats */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 pt-8">
                {stats.map((stat, index) => (
                  <div key={index} className="text-center lg:text-left">
                    <div className="text-3xl sm:text-4xl text-teal-600 mb-1">
                      {stat.value}
                    </div>
                    <div className="text-sm text-gray-600">
                      {stat.label}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Image */}
            <div className="relative hidden lg:block">
              <div className="relative rounded-3xl overflow-hidden shadow-2xl">
                <img
                  src={helpCenterHeroImage}
                  alt="Healthcare Support"
                  className="w-full h-auto"
                />
              </div>
              
              {/* Floating Card - Top Right */}
              <div className="absolute -top-6 -right-6 bg-white rounded-2xl shadow-xl p-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 bg-teal-100 rounded-full flex items-center justify-center">
                    <CheckCircle className="w-6 h-6 text-teal-600" />
                  </div>
                  <div>
                    <div className="text-sm text-gray-900">Support Team</div>
                    <div className="text-xs text-gray-500">Ready to assist you</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Quick Access Categories */}
      <section className="py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-4xl lg:text-5xl mb-6 text-gray-900">
              {t('helpCenterPage.browseTopics')}
            </h2>
            <p className="text-xl text-gray-600 max-w-2xl mx-auto">
              {t('helpCenterPage.browseTopicsDesc')}
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {quickAccessCategories.map((category, index) => (
              <Card 
                key={index}
                className="group p-6 hover:shadow-2xl transition-all duration-300 cursor-pointer border-2 hover:border-teal-500 rounded-2xl flex flex-col"
                onClick={() => {
                  setSearchParams({ category: category.title });
                  // Scroll to filtered section after a small delay to let it render
                  setTimeout(() => {
                    const filteredSection = document.getElementById('filtered-articles-section');
                    if (filteredSection) {
                      filteredSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }
                  }, 100);
                }}
              >
                <div className={`w-14 h-14 rounded-2xl bg-gradient-to-br ${category.color} flex items-center justify-center mb-4 group-hover:scale-110 transition-transform shadow-xl`}>
                  <category.icon className="w-7 h-7 text-white" />
                </div>
                <h3 className="text-xl mb-2 text-gray-900">
                  {category.title}
                </h3>
                <p className="text-gray-600 mb-4 text-sm leading-relaxed flex-1">
                  {category.description}
                </p>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-teal-600">
                    {allArticles.filter(a => a.category === category.title).length} articles
                  </span>
                  <ArrowRight className="w-4 h-4 text-gray-400 group-hover:text-teal-600 group-hover:translate-x-1 transition-all" />
                </div>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Filtered Articles Section */}
      {(selectedCategory || searchQuery) && (
        <section className="py-16 bg-gray-50" id="filtered-articles-section">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="mb-8 flex items-center justify-between">
              <div>
                <h2 className="text-3xl lg:text-4xl text-gray-900 mb-2">
                  {selectedCategory ? `${selectedCategory} Articles` : 'Search Results'}
                </h2>
                <p className="text-gray-600">
                  {filteredArticles.length} article{filteredArticles.length !== 1 ? 's' : ''} found
                </p>
              </div>
              {(selectedCategory || searchQuery) && (
                <Button
                  variant="outline"
                  onClick={() => {
                    setSearchParams({});
                    setSearchQuery('');
                  }}
                  className="rounded-xl"
                >
                  Clear Filters
                </Button>
              )}
            </div>

            {loading ? (
              <div className="text-center py-12">
                <div className="inline-block animate-spin rounded-full h-12 w-12 border-4 border-teal-600 border-t-transparent"></div>
                <p className="mt-4 text-gray-600">Loading articles...</p>
              </div>
            ) : filteredArticles.length === 0 ? (
              <Card className="p-12 text-center">
                <FileText className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                <h3 className="text-xl text-gray-900 mb-2">No articles found</h3>
                <p className="text-gray-600 mb-6">
                  Try adjusting your search or browse by category
                </p>
                <Button
                  onClick={() => {
                    setSearchParams({});
                    setSearchQuery('');
                  }}
                  className="bg-teal-600 hover:bg-teal-700 rounded-xl"
                >
                  View All Articles
                </Button>
              </Card>
            ) : (
              <div className="grid md:grid-cols-2 gap-6">
                {filteredArticles.map((article, index) => (
                  <Link key={index} to={`/help/${article.id}`}>
                    <Card className="group p-6 hover:shadow-lg transition-all cursor-pointer border hover:border-teal-500 rounded-2xl h-full">
                      <div className="flex gap-4 h-full">
                        {article.imageUrl && (
                          <div className="w-24 h-24 rounded-xl overflow-hidden flex-shrink-0 bg-gray-100">
                            <img 
                              src={article.imageUrl} 
                              alt={article.title}
                              className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                            />
                          </div>
                        )}
                        <div className="flex-1 flex flex-col">
                          <div className="flex-1">
                            <h3 className="text-lg mb-2 text-gray-900 group-hover:text-teal-600 transition-colors">
                              {article.title}
                            </h3>
                            <p className="text-sm text-gray-600 line-clamp-2 mb-3">
                              {article.excerpt}
                            </p>
                          </div>
                          <div className="flex items-center gap-4 text-sm text-gray-500">
                            <Badge variant="outline" className="text-xs">
                              {article.category}
                            </Badge>
                            <span className="flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {article.readTime}
                            </span>
                          </div>
                        </div>
                        <ArrowRight className="w-5 h-5 text-gray-400 group-hover:text-teal-600 group-hover:translate-x-1 transition-all flex-shrink-0 self-center" />
                      </div>
                    </Card>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Popular Articles */}
      <section className="py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-4xl lg:text-5xl mb-6 text-gray-900">
              {t('helpCenterPage.popularArticles')}
            </h2>
            <p className="text-xl text-gray-600 max-w-2xl mx-auto">
              {t('helpCenterPage.popularArticlesDesc')}
            </p>
          </div>

          <div className="max-w-4xl mx-auto">
            <div className="grid gap-4">
              {popularArticles.map((article, index) => {
                const translatedArticle = translateArticle(article);
                return (
                  <Link key={index} to={`/help/${article.id}`}>
                    <Card 
                      className="group p-6 hover:shadow-lg transition-all cursor-pointer border hover:border-teal-500 rounded-2xl"
                    >
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex items-start gap-4 flex-1">
                          <div className="w-10 h-10 bg-teal-100 rounded-full flex items-center justify-center flex-shrink-0 group-hover:bg-teal-200 transition-colors">
                            <FileText className="w-5 h-5 text-teal-600" />
                          </div>
                          <div className="flex-1">
                            <h3 className="text-lg mb-1 text-gray-900 group-hover:text-teal-600 transition-colors">
                              {translatedArticle.title}
                            </h3>
                            <div className="flex items-center gap-4 text-sm text-gray-500">
                              <span className="flex items-center gap-1">
                                <Badge variant="outline" className="text-xs">
                                  {translatedArticle.category}
                                </Badge>
                              </span>
                              <span className="flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {translatedArticle.readTime}
                              </span>
                            </div>
                          </div>
                        </div>
                        <ArrowRight className="w-5 h-5 text-gray-400 group-hover:text-teal-600 group-hover:translate-x-1 transition-all flex-shrink-0" />
                      </div>
                    </Card>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <FAQSection />

      {/* Quick Links */}
      <section className="py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-4xl lg:text-5xl mb-6 text-gray-900">
              {t('helpCenterPage.helpfulResources')}
            </h2>
            <p className="text-xl text-gray-600 max-w-2xl mx-auto">
              {t('helpCenterPage.helpfulResourcesDesc')}
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6 max-w-5xl mx-auto">
            {quickLinks.map((link, index) => (
              <Link to={link.link} key={index}>
                <Card className="group p-6 hover:shadow-lg transition-all cursor-pointer border-2 hover:border-teal-500 rounded-2xl text-center h-full">
                  <div className="w-12 h-12 bg-teal-100 rounded-xl flex items-center justify-center mx-auto mb-4 group-hover:bg-teal-200 transition-colors">
                    <link.icon className="w-6 h-6 text-teal-600" />
                  </div>
                  <h3 className="text-lg text-gray-900 group-hover:text-teal-600 transition-colors">
                    {link.title}
                  </h3>
                </Card>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Contact Support CTA */}
      <section className="py-24 bg-gradient-to-br from-teal-600 to-blue-600">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <div className="space-y-8">
            <div className="w-20 h-20 bg-white/20 backdrop-blur-sm rounded-full flex items-center justify-center mx-auto">
              <MessageCircle className="w-10 h-10 text-white" />
            </div>
            
            <div className="space-y-4">
              <h2 className="text-4xl lg:text-5xl text-white">
                {t('helpCenterPage.stillNeedHelp')}
              </h2>
              <p className="text-xl text-teal-100 max-w-2xl mx-auto">
                {t('helpCenterPage.stillNeedHelpDesc')}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-4 justify-center pt-4">
              <Link to="/contact">
                <Button 
                  size="lg"
                  className="bg-white text-teal-600 hover:bg-gray-100 px-8 py-6 text-lg rounded-xl"
                >
                  <MessageCircle className="w-5 h-5 mr-2" />
                  {t('helpCenterPage.contactSupport')}
                </Button>
              </Link>
              <a href="mailto:support@mediloop.com">
                <Button 
                  size="lg"
                  variant="outline"
                  className="bg-transparent border-2 border-white text-white hover:bg-white/10 px-8 py-6 text-lg rounded-xl"
                >
                  {t('helpCenterPage.emailUs')}
                </Button>
              </a>
            </div>

            <div className="pt-8 flex items-center justify-center gap-8 text-teal-100">
              <div className="flex items-center gap-2">
                <Clock className="w-5 h-5" />
                <span>{t('helpCenterPage.support247')}</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle className="w-5 h-5" />
                <span>{t('helpCenterPage.fastResponse')}</span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}