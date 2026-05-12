import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Card } from "./ui/card";
import { Button } from "./ui/button";
import { Switch } from "./ui/switch";
import { Label } from "./ui/label";
import { 
  Shield, 
  Zap, 
  TrendingUp, 
  Target, 
  Cookie,
  ArrowLeft,
  Save,
  RotateCcw,
  CheckCircle,
  Info,
  Eye,
  Trash2
} from "lucide-react";
import { useLanguage } from "../contexts/LanguageContext";
import { toast } from "sonner";
import { CookiePreferences } from "./CookieSettings";

export function CookieSettingsPage() {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [preferences, setPreferences] = useState<CookiePreferences>({
    strictlyNecessary: true,
    functional: false,
    performance: false,
    marketing: false
  });
  const [initialPreferences, setInitialPreferences] = useState<CookiePreferences>({
    strictlyNecessary: true,
    functional: false,
    performance: false,
    marketing: false
  });

  const cookieCategories = [
    {
      id: 'strictlyNecessary',
      title: t('cookies.strictlyNecessary'),
      description: t('cookies.strictlyNecessaryDesc'),
      icon: Shield,
      color: 'text-red-600',
      bgColor: 'bg-red-50',
      borderColor: 'border-red-200',
      disabled: true,
      examples: [
        t('cookieSettings.exampleAuth'),
        t('cookieSettings.exampleSecurity'),
        t('cookieSettings.exampleSession'),
        t('cookieSettings.exampleCsrf')
      ]
    },
    {
      id: 'functional',
      title: t('cookies.functional'),
      description: t('cookies.functionalDesc'),
      icon: Zap,
      color: 'text-purple-600',
      bgColor: 'bg-purple-50',
      borderColor: 'border-purple-200',
      disabled: false,
      examples: [
        t('cookieSettings.exampleLanguage'),
        t('cookieSettings.exampleRegion'),
        t('cookieSettings.exampleCustomization'),
        t('cookieSettings.exampleUi')
      ]
    },
    {
      id: 'performance',
      title: t('cookies.performance'),
      description: t('cookies.performanceDesc'),
      icon: TrendingUp,
      color: 'text-blue-600',
      bgColor: 'bg-blue-50',
      borderColor: 'border-blue-200',
      disabled: false,
      examples: [
        t('cookieSettings.exampleAnalytics'),
        t('cookieSettings.examplePageLoad'),
        t('cookieSettings.exampleErrors'),
        t('cookieSettings.exampleUsage')
      ]
    },
    {
      id: 'marketing',
      title: t('cookies.marketing'),
      description: t('cookies.marketingDesc'),
      icon: Target,
      color: 'text-orange-600',
      bgColor: 'bg-orange-50',
      borderColor: 'border-orange-200',
      disabled: false,
      examples: [
        t('cookieSettings.exampleAds'),
        t('cookieSettings.exampleCampaign'),
        t('cookieSettings.exampleSocial'),
        t('cookieSettings.exampleRetargeting')
      ]
    }
  ];

  // Load saved preferences on mount
  useEffect(() => {
    const saved = localStorage.getItem("mediloop_cookie_preferences");
    if (saved) {
      const parsed = JSON.parse(saved);
      const loadedPreferences = {
        strictlyNecessary: true,
        functional: parsed.functional ?? false,
        performance: parsed.performance ?? false,
        marketing: parsed.marketing ?? false
      };
      setPreferences(loadedPreferences);
      setInitialPreferences(loadedPreferences);
    }
  }, []);

  const handleToggle = (key: keyof CookiePreferences, value: boolean) => {
    setPreferences(prev => ({ ...prev, [key]: value }));
  };

  const handleSave = () => {
    localStorage.setItem("mediloop_cookie_preferences", JSON.stringify(preferences));
    localStorage.setItem("mediloop_cookie_choice", "custom");
    setInitialPreferences(preferences);
    toast.success('Cookie preferences saved!', {
      description: 'Your cookie settings have been updated successfully.'
    });
  };

  const handleAcceptAll = () => {
    const allAccepted: CookiePreferences = {
      strictlyNecessary: true,
      functional: true,
      performance: true,
      marketing: true
    };
    setPreferences(allAccepted);
    localStorage.setItem("mediloop_cookie_preferences", JSON.stringify(allAccepted));
    localStorage.setItem("mediloop_cookie_choice", "accepted");
    setInitialPreferences(allAccepted);
    toast.success('All cookies accepted!', {
      description: 'You have enabled all cookie categories.'
    });
  };

  const handleRejectAll = () => {
    const onlyNecessary: CookiePreferences = {
      strictlyNecessary: true,
      functional: false,
      performance: false,
      marketing: false
    };
    setPreferences(onlyNecessary);
    localStorage.setItem("mediloop_cookie_preferences", JSON.stringify(onlyNecessary));
    localStorage.setItem("mediloop_cookie_choice", "rejected");
    setInitialPreferences(onlyNecessary);
    toast.success('Optional cookies rejected!', {
      description: 'Only strictly necessary cookies are enabled.'
    });
  };

  const handleReset = () => {
    setPreferences(initialPreferences);
    toast.info('Settings reset', {
      description: 'Cookie preferences have been restored to saved values.'
    });
  };

  const handleClearAll = () => {
    localStorage.removeItem("mediloop_cookie_preferences");
    localStorage.removeItem("mediloop_cookie_choice");
    const defaultPreferences: CookiePreferences = {
      strictlyNecessary: true,
      functional: false,
      performance: false,
      marketing: false
    };
    setPreferences(defaultPreferences);
    setInitialPreferences(defaultPreferences);
    toast.success('Cookie data cleared!', {
      description: 'All cookie preferences have been reset to defaults.'
    });
  };

  const hasChanges = JSON.stringify(preferences) !== JSON.stringify(initialPreferences);
  const activeCount = Object.values(preferences).filter(Boolean).length;

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-teal-50/30">
      {/* Header */}
      <div className="bg-white border-b border-gray-200">
        <div className="container mx-auto px-4 py-6">
          <div className="flex items-center gap-4">
            <button
              onClick={() => navigate(-1)}
              className="flex items-center gap-2 text-gray-600 hover:text-teal-600 transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
              <span>{t('cookieSettings.back')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="container mx-auto px-4 py-12 max-w-5xl">
        {/* Hero Section */}
        <div className="text-center mb-12">
          <div className="inline-flex items-center justify-center w-20 h-20 bg-gradient-to-br from-teal-500 to-cyan-600 rounded-3xl mb-6 shadow-lg">
            <Cookie className="w-10 h-10 text-white" />
          </div>
          <h1 className="text-4xl text-gray-900 mb-4">{t('cookieSettings.title')}</h1>
          <p className="text-lg text-gray-600 max-w-2xl mx-auto">
            {t('cookieSettings.description')}</p>
          
          {/* Status Badge */}
          <div className="mt-6 inline-flex items-center gap-2 px-4 py-2 bg-teal-50 border border-teal-200 rounded-full">
            <CheckCircle className="w-4 h-4 text-teal-600" />
            <span className="text-sm text-teal-900">
              {activeCount} of {cookieCategories.length} {t('cookieSettings.categoriesEnabled')}
            </span>
          </div>
        </div>

        {/* Quick Actions */}
        <Card className="rounded-3xl border-gray-200 p-6 mb-8">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 bg-teal-100 rounded-xl flex items-center justify-center flex-shrink-0">
                <Info className="w-5 h-5 text-teal-600" />
              </div>
              <div>
                <h3 className="text-gray-900 mb-1">{t('cookieSettings.quickActions')}</h3>
                <p className="text-sm text-gray-600">
                  {t('cookieSettings.quickActionsDesc')}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button
                onClick={handleAcceptAll}
                className="bg-teal-600 hover:bg-teal-700 text-white rounded-xl"
              >
                {t('cookieSettings.acceptAll')}
              </Button>
              <Button
                onClick={handleRejectAll}
                variant="outline"
                className="border-gray-300 text-gray-700 hover:bg-gray-50 rounded-xl"
              >
                {t('cookieSettings.rejectOptional')}
              </Button>
            </div>
          </div>
        </Card>

        {/* Cookie Categories */}
        <div className="space-y-6 mb-8">
          <h2 className="text-2xl text-gray-900">{t('cookieSettings.cookieCategories')}</h2>
          
          {cookieCategories.map((category) => {
            const Icon = category.icon;
            const key = category.id as keyof CookiePreferences;
            const [showDetails, setShowDetails] = useState(false);
            
            return (
              <Card 
                key={category.id}
                className={`rounded-3xl border-2 ${
                  preferences[key] ? category.borderColor : 'border-gray-200'
                } transition-all duration-300`}
              >
                <div className="p-6">
                  {/* Header */}
                  <div className="flex items-start justify-between gap-4 mb-4">
                    <div className="flex gap-4 flex-1">
                      <div className={`w-14 h-14 rounded-2xl ${category.bgColor} flex items-center justify-center flex-shrink-0`}>
                        <Icon className={`w-7 h-7 ${category.color}`} />
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-2">
                          <h3 className="text-lg text-gray-900">{category.title}</h3>
                          {category.disabled && (
                            <span className="text-xs px-3 py-1 bg-gray-100 text-gray-600 rounded-full">
                              {t('cookieSettings.alwaysActive')}
                            </span>
                          )}
                          {preferences[key] && !category.disabled && (
                            <span className={`text-xs px-3 py-1 ${category.bgColor} ${category.color} rounded-full`}>
                              {t('cookieSettings.enabled')}
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-gray-600 leading-relaxed">
                          {category.description}
                        </p>
                      </div>
                    </div>
                    <Switch 
                      checked={preferences[key]} 
                      disabled={category.disabled}
                      onCheckedChange={(checked) => handleToggle(key, checked)}
                      className="data-[state=checked]:bg-teal-600 mt-1"
                    />
                  </div>

                  {/* Show Details Toggle */}
                  <button
                    onClick={() => setShowDetails(!showDetails)}
                    className="flex items-center gap-2 text-sm text-teal-600 hover:text-teal-700 transition-colors"
                  >
                    <Eye className="w-4 h-4" />
                    {showDetails ? t('cookieSettings.hideExamples') : t('cookieSettings.showExamples')}
                  </button>

                  {/* Details Section */}
                  {showDetails && (
                    <div className={`mt-4 p-4 ${category.bgColor} rounded-xl`}>
                      <h4 className={`text-sm ${category.color} mb-2`}>
                        Examples of {category.title.toLowerCase()}:
                      </h4>
                      <ul className="space-y-1">
                        {category.examples.map((example, idx) => (
                          <li key={idx} className="flex items-center gap-2 text-sm text-gray-700">
                            <div className={`w-1.5 h-1.5 rounded-full ${category.color.replace('text-', 'bg-')}`}></div>
                            {example}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>

        {/* Information Card */}
        <Card className="rounded-3xl border-gray-200 p-6 mb-8 bg-gradient-to-br from-teal-50 to-cyan-50">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center flex-shrink-0 shadow-sm">
              <Info className="w-6 h-6 text-teal-600" />
            </div>
            <div className="flex-1">
              <h3 className="text-lg text-gray-900 mb-2">{t('cookieSettings.aboutCookies')}</h3>
              <p className="text-sm text-gray-700 leading-relaxed mb-3">
                {t('cookieSettings.aboutCookiesDesc1')}
              </p>
              <p className="text-sm text-gray-700 leading-relaxed">
                {t('cookieSettings.aboutCookiesDesc2')}{' '}
                <a href="#/privacy" className="text-teal-600 hover:text-teal-700 underline">
                  {t('cookieSettings.privacyPolicy')}
                </a>.
              </p>
            </div>
          </div>
        </Card>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white rounded-3xl p-6 border border-gray-200">
          <div className="flex flex-wrap gap-3">
            <Button
              onClick={handleReset}
              variant="outline"
              disabled={!hasChanges}
              className="border-gray-300 text-gray-700 hover:bg-gray-50 rounded-xl"
            >
              <RotateCcw className="w-4 h-4 mr-2" />
              {t('cookieSettings.resetChanges')}
            </Button>
            <Button
              onClick={handleClearAll}
              variant="outline"
              className="border-red-300 text-red-700 hover:bg-red-50 rounded-xl"
            >
              <Trash2 className="w-4 h-4 mr-2" />
              {t('cookieSettings.clearAllData')}
            </Button>
          </div>
          
          <Button
            onClick={handleSave}
            disabled={!hasChanges}
            className="bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-700 hover:to-cyan-700 text-white rounded-xl px-8 shadow-lg shadow-teal-600/30"
          >
            <Save className="w-4 h-4 mr-2" />
            {t('cookieSettings.savePreferences')}
          </Button>
        </div>

        {/* Last Updated Info */}
        <div className="text-center mt-8">
          <p className="text-sm text-gray-500">
            {t('cookieSettings.lastUpdated')}: December 23, 2024
          </p>
        </div>
      </div>
    </div>
  );
}