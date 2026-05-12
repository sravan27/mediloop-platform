import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "./ui/dialog";
import { Button } from "./ui/button";
import { RadioGroup, RadioGroupItem } from "./ui/radio-group";
import { Label } from "./ui/label";
import { Globe, Check } from "lucide-react";
import { useLanguage } from "../contexts/LanguageContext";
import { FlagIcon } from "./FlagIcon";

interface CountrySelectorProps {
  open: boolean;
  onCountrySelected: (country: string) => void;
  onOpenChange?: (open: boolean) => void;
}

export function CountrySelector({ open, onCountrySelected, onOpenChange }: CountrySelectorProps) {
  const { t } = useLanguage();
  const [selectedCountry, setSelectedCountry] = useState<string>("LU");

  const countries = [
    {
      code: "LU",
      name: t('countrySelector.luxembourg'),
      flag: "🇱🇺",
      description: t('countrySelector.luxembourgDesc')
    },
    {
      code: "FR",
      name: t('countrySelector.france'),
      flag: "🇫🇷",
      description: t('countrySelector.franceDesc')
    }
  ];

  // Load the current country from localStorage when dialog opens
  useEffect(() => {
    if (open) {
      const storedCountry = localStorage.getItem("mediloop_country");
      if (storedCountry) {
        setSelectedCountry(storedCountry);
      }
    }
  }, [open]);

  const handleSave = () => {
    localStorage.setItem("mediloop_country", selectedCountry);
    onCountrySelected(selectedCountry);
    onOpenChange?.(false);
  };

  const handleDialogOpenChange = (newOpen: boolean) => {
    // Only allow closing if onOpenChange is provided (means it's not the initial mandatory selection)
    if (onOpenChange) {
      onOpenChange(newOpen);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleDialogOpenChange}>
      <DialogContent 
        className="sm:max-w-[520px] rounded-3xl border-0 p-0 overflow-hidden"
        style={{
          background: 'linear-gradient(135deg, #f0fdfa 0%, #ecfeff 100%)',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)'
        }}
        onPointerDownOutside={(e) => !onOpenChange && e.preventDefault()}
        onEscapeKeyDown={(e) => !onOpenChange && e.preventDefault()}
      >
        {/* Header with gradient background */}
        <div className="relative px-8 pt-8 pb-6"
          style={{
            background: 'linear-gradient(135deg, #14b8a6 0%, #06b6d4 100%)'
          }}
        >
          <div className="flex items-center justify-center mb-4">
            <div className="w-16 h-16 rounded-2xl bg-white/20 backdrop-blur-sm flex items-center justify-center">
              <Globe className="w-8 h-8 text-white" />
            </div>
          </div>
          <DialogHeader>
            <DialogTitle className="text-center text-white text-2xl">
              {t('countrySelector.title')}
            </DialogTitle>
            <DialogDescription className="text-center text-teal-50 mt-2">
              {t('countrySelector.description')}
            </DialogDescription>
          </DialogHeader>
        </div>

        {/* Content area */}
        <div className="px-8 py-6">
          <RadioGroup value={selectedCountry} onValueChange={setSelectedCountry} className="space-y-3">
            {countries.map((country) => (
              <div
                key={country.code}
                className={`relative flex items-center space-x-4 p-5 rounded-2xl cursor-pointer transition-all duration-200 ${
                  selectedCountry === country.code
                    ? 'bg-white border-2 border-teal-500 shadow-lg'
                    : 'bg-white/60 border-2 border-transparent hover:border-teal-200 hover:bg-white'
                }`}
                onClick={() => setSelectedCountry(country.code)}
                style={{
                  boxShadow: selectedCountry === country.code 
                    ? '0 10px 25px -5px rgba(20, 184, 166, 0.2)' 
                    : '0 2px 8px rgba(0, 0, 0, 0.05)'
                }}
              >
                <div className="flex items-center gap-4 flex-1">
                  <div className="w-12 h-12 rounded-lg bg-gray-100 flex items-center justify-center overflow-hidden">
                    <FlagIcon code={country.code} className="w-10 h-8" />
                  </div>
                  <div className="flex-1">
                    <Label htmlFor={country.code} className="cursor-pointer block">
                      <div className="text-gray-900 mb-0.5">{country.name}</div>
                      <div className="text-sm text-gray-500">{country.description}</div>
                    </Label>
                  </div>
                </div>
                
                {selectedCountry === country.code && (
                  <div className="flex-shrink-0">
                    <div className="w-6 h-6 rounded-full bg-gradient-to-br from-teal-500 to-cyan-600 flex items-center justify-center">
                      <Check className="w-4 h-4 text-white" />
                    </div>
                  </div>
                )}
                
                <RadioGroupItem 
                  value={country.code} 
                  id={country.code} 
                  className="sr-only" 
                />
              </div>
            ))}
          </RadioGroup>
        </div>

        {/* Footer */}
        <div className="px-8 pb-8 flex justify-center">
          <Button 
            onClick={handleSave}
            className="w-full sm:w-auto px-12 py-6 text-white rounded-xl shadow-lg hover:shadow-xl transition-all duration-200"
            style={{
              background: 'linear-gradient(135deg, #14b8a6 0%, #06b6d4 100%)'
            }}
          >
            {t('countrySelector.confirmSelection')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}