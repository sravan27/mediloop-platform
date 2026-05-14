import { Button } from "./ui/button";
import { Cookie, X } from "lucide-react";
import { useState, useEffect } from "react";
import { CookieSettings, CookiePreferences } from "./CookieSettings";
import { useLanguage } from "../contexts/LanguageContext";

export function CookieBanner() {
  const { t } = useLanguage();
  const [isVisible, setIsVisible] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  useEffect(() => {
    // Check if user has already made a cookie choice
    const cookieChoice = localStorage.getItem("mediloop_cookie_choice");
    if (!cookieChoice) {
      setIsVisible(true);
    }
  }, []);

  const handleAcceptAll = () => {
    const allAccepted: CookiePreferences = {
      strictlyNecessary: true,
      functional: true,
      performance: true,
      marketing: true
    };
    localStorage.setItem("mediloop_cookie_preferences", JSON.stringify(allAccepted));
    localStorage.setItem("mediloop_cookie_choice", "accepted");
    setIsVisible(false);
  };

  const handleSavePreferences = (preferences: CookiePreferences) => {
    localStorage.setItem("mediloop_cookie_choice", "custom");
    setIsVisible(false);
  };

  if (!isVisible) return null;

  return (
    <>
      <div className="fixed bottom-6 left-6 right-6 lg:left-auto lg:right-6 lg:max-w-md bg-white shadow-2xl rounded-2xl border border-gray-200 p-6 z-[10000]">
        <div className="flex items-start space-x-4">
          <div className="w-10 h-10 bg-teal-100 rounded-xl flex items-center justify-center flex-shrink-0">
            <Cookie className="w-5 h-5 text-teal-600" />
          </div>
          <div className="flex-1 space-y-4">
            <div>
              <h3 className="font-semibold text-gray-900 mb-2">{t('cookies.title')}</h3>
              <p className="text-sm text-gray-600 leading-relaxed">
                {t('cookies.description')}
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <Button 
                size="sm" 
                className="bg-teal-600 hover:bg-teal-700 text-white rounded-lg"
                onClick={handleAcceptAll}
              >
                {t('cookies.acceptAll')}
              </Button>
              <Button 
                variant="outline" 
                size="sm" 
                className="border-gray-300 text-gray-700 hover:bg-gray-50 rounded-lg"
                onClick={() => setShowSettings(true)}
              >
                {t('cookies.managePreferences')}
              </Button>
            </div>
          </div>
          <button 
            onClick={() => setIsVisible(false)}
            className="text-gray-400 hover:text-gray-600 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      <CookieSettings 
        open={showSettings} 
        onOpenChange={setShowSettings}
        onSavePreferences={handleSavePreferences}
      />
    </>
  );
}