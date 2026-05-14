import { useState, useEffect } from "react";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerDescription, DrawerFooter } from "./ui/drawer";
import { Button } from "./ui/button";
import { Switch } from "./ui/switch";
import { Label } from "./ui/label";
import { Shield, Zap, TrendingUp, Target } from "lucide-react";
import { useLanguage } from "../contexts/LanguageContext";

interface CookieSettingsProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSavePreferences: (preferences: CookiePreferences) => void;
}

export interface CookiePreferences {
  strictlyNecessary: boolean;
  functional: boolean;
  performance: boolean;
  marketing: boolean;
}

export function CookieSettings({ open, onOpenChange, onSavePreferences }: CookieSettingsProps) {
  const { t } = useLanguage();
  const [preferences, setPreferences] = useState<CookiePreferences>({
    strictlyNecessary: true, // Always true, cannot be disabled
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
      disabled: true
    },
    {
      id: 'functional',
      title: t('cookies.functional'),
      description: t('cookies.functionalDesc'),
      icon: Zap,
      color: 'text-purple-600',
      bgColor: 'bg-purple-50',
      disabled: false
    },
    {
      id: 'performance',
      title: t('cookies.performance'),
      description: t('cookies.performanceDesc'),
      icon: TrendingUp,
      color: 'text-blue-600',
      bgColor: 'bg-blue-50',
      disabled: false
    },
    {
      id: 'marketing',
      title: t('cookies.marketing'),
      description: t('cookies.marketingDesc'),
      icon: Target,
      color: 'text-orange-600',
      bgColor: 'bg-orange-50',
      disabled: false
    }
  ];

  // Load saved preferences when dialog opens
  useEffect(() => {
    if (open) {
      const saved = localStorage.getItem("mediloop_cookie_preferences");
      if (saved) {
        const parsed = JSON.parse(saved);
        setPreferences({
          strictlyNecessary: true, // Always true
          functional: parsed.functional ?? false,
          performance: parsed.performance ?? false,
          marketing: parsed.marketing ?? false
        });
      }
    }
  }, [open]);

  const handleSave = () => {
    localStorage.setItem("mediloop_cookie_preferences", JSON.stringify(preferences));
    onSavePreferences(preferences);
    onOpenChange(false);
  };

  const handleToggle = (key: keyof CookiePreferences, value: boolean) => {
    setPreferences(prev => ({ ...prev, [key]: value }));
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[85vh]">
        <div className="mx-auto w-full max-w-3xl">
          <DrawerHeader className="bg-gradient-to-br from-purple-50 to-blue-50 -mx-6 px-6 pb-6">
            <DrawerTitle className="text-2xl">{t('cookies.settingsTitle')}</DrawerTitle>
            <DrawerDescription className="text-gray-600 mt-2">
              {t('cookies.settingsDescription')}
            </DrawerDescription>
          </DrawerHeader>

          <div className="p-6 space-y-4 overflow-y-auto max-h-[50vh]">
            {cookieCategories.map((category) => {
              const Icon = category.icon;
              const key = category.id as keyof CookiePreferences;
              
              return (
                <div 
                  key={category.id}
                  className="border border-gray-200 rounded-xl p-5 hover:border-purple-200 transition-colors"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex gap-4 flex-1">
                      <div className={`w-12 h-12 rounded-lg ${category.bgColor} flex items-center justify-center flex-shrink-0`}>
                        <Icon className={`w-6 h-6 ${category.color}`} />
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <Label className="text-gray-900">{category.title}</Label>
                          {category.disabled && (
                            <span className="text-xs px-2 py-0.5 bg-gray-100 text-gray-600 rounded-full">
                              Always Active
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
                </div>
              );
            })}
          </div>

          <DrawerFooter className="bg-gray-50 border-t -mx-6 px-6 flex-row justify-between">
            <Button 
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="rounded-lg"
            >
              {t('common.cancel')}
            </Button>
            <Button 
              onClick={handleSave}
              className="bg-teal-600 hover:bg-teal-700 text-white px-8 rounded-lg"
            >
              {t('cookies.savePreferences')}
            </Button>
          </DrawerFooter>
        </div>
      </DrawerContent>
    </Drawer>
  );
}